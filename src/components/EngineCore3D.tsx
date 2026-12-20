import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";

export type MetalFinish = "obsidian" | "chrome" | "brass";
export type AccentOverride = "auto" | "cyan" | "emerald" | "amber" | "crimson";

export interface EngineCore3DProps {
  activeDownloads: number;
  threads: number; // 1, 4, 8, or 16
  mode: "nominal" | "turbo" | "stale" | "alert" | "complete";
  finish?: MetalFinish;
  accentOverride?: AccentOverride;
  exploded?: boolean;
  className?: string;
}

// Pre-allocated math helpers (zero GC inside animation loop)
const _targetAccent = new THREE.Color();
const _targetMetal = new THREE.Color();
const _targetBezel = new THREE.Color();
const _tempMatrix = new THREE.Matrix4();
const _tempPos = new THREE.Vector3();
const _tempQuat = new THREE.Quaternion();
const _tempScale = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createBrushedMetalMaps(): {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 256;
  const cAlbedo = document.createElement("canvas");
  const cRough = document.createElement("canvas");
  const cBump = document.createElement("canvas");
  cAlbedo.width = cRough.width = cBump.width = size;
  cAlbedo.height = cRough.height = cBump.height = size;

  const ctxA = cAlbedo.getContext("2d");
  const ctxR = cRough.getContext("2d");
  const ctxB = cBump.getContext("2d");

  if (ctxA && ctxR && ctxB) {
    ctxA.fillStyle = "#c8d0dc";
    ctxA.fillRect(0, 0, size, size);
    ctxR.fillStyle = "#484848";
    ctxR.fillRect(0, 0, size, size);
    ctxB.fillStyle = "#808080";
    ctxB.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y++) {
      const n = Math.random();
      const bright = Math.floor(175 + n * 58);
      ctxA.fillStyle = `rgb(${bright},${bright + 4},${Math.min(255, bright + 10)})`;
      ctxA.fillRect(0, y, size, 1);

      const roughVal = Math.floor(42 + n * 68);
      ctxR.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
      ctxR.fillRect(0, y, size, 1);

      const bumpVal = Math.floor(105 + n * 50);
      ctxB.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
      ctxB.fillRect(0, y, size, 1);
    }

    // CNC milled panel seam grooves
    ctxB.strokeStyle = "rgba(25,25,25,0.65)";
    ctxB.lineWidth = 2;
    ctxB.strokeRect(10, 10, size - 20, size - 20);
    ctxB.beginPath();
    ctxB.moveTo(0, size * 0.5);
    ctxB.lineTo(size, size * 0.5);
    ctxB.stroke();
  }

  const albedo = new THREE.CanvasTexture(cAlbedo);
  albedo.colorSpace = THREE.SRGBColorSpace;
  const roughness = new THREE.CanvasTexture(cRough);
  const bump = new THREE.CanvasTexture(cBump);

  [albedo, roughness, bump].forEach((t) => {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  });

  return { albedo, roughness, bump };
}

function createRadialContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.04,
      size / 2,
      size / 2,
      size * 0.49
    );
    grad.addColorStop(0, "rgba(0, 0, 0, 0.9)");
    grad.addColorStop(0.52, "rgba(0, 0, 0, 0.38)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getAccentHex(mode: EngineCore3DProps["mode"], override: AccentOverride): number {
  if (override === "cyan") return 0x00e5ff;
  if (override === "emerald") return 0x10f0a0;
  if (override === "amber") return 0xffaa00;
  if (override === "crimson") return 0xff3b5c;

  switch (mode) {
    case "turbo":
      return 0xffaa00;
    case "stale":
      return 0xffb703;
    case "alert":
      return 0xff3b5c;
    case "complete":
      return 0x10f0a0;
    default:
      return 0x00e5ff;
  }
}

function getFinishPalette(finish: MetalFinish): {
  primary: number;
  bezel: number;
  metalness: number;
  roughness: number;
} {
  if (finish === "chrome") {
    return { primary: 0x6f7c8f, bezel: 0x9fb0c7, metalness: 0.98, roughness: 0.14 };
  }
  if (finish === "brass") {
    return { primary: 0x3b3124, bezel: 0x8f7148, metalness: 0.94, roughness: 0.22 };
  }
  return { primary: 0x1b2330, bezel: 0x2f3e54, metalness: 0.92, roughness: 0.24 };
}

export function EngineCore3D({
  activeDownloads,
  threads,
  mode,
  finish = "obsidian",
  accentOverride = "auto",
  exploded = false,
  className = "",
}: EngineCore3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({ activeDownloads, threads, mode, finish, accentOverride, exploded });

  useEffect(() => {
    stateRef.current = { activeDownloads, threads, mode, finish, accentOverride, exploded };
  }, [activeDownloads, threads, mode, finish, accentOverride, exploded]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || 460;
    const height = container.clientHeight || 340;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070a10);
    scene.fog = new THREE.FogExp2(0x070a10, 0.078);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 60);
    camera.position.set(0, 3.05, 7.35);
    camera.lookAt(0, 0.22, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: "high-performance",
        alpha: false,
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Procedural RoomEnvironment reflections for realistic machined metals
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const maps = createBrushedMetalMaps();
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    maps.albedo.anisotropy = maxAniso;
    maps.roughness.anisotropy = maxAniso;
    maps.bump.anisotropy = maxAniso;
    const shadowTex = createRadialContactShadowTexture();

    // ------------------------------------------------------------------
    // Lighting Rig: Warm Key, Cool Fill, Studio Softboxes & Tracking Rim
    // ------------------------------------------------------------------
    const hemiLight = new THREE.HemisphereLight(0x9ac4f5, 0x0a0f18, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff0d6, 2.4);
    keyLight.position.set(5.5, 7.8, 4.8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    // Dynamic accent rim lights that track mouse position slightly
    const rimLightA = new THREE.DirectionalLight(0x00e5ff, 2.1);
    rimLightA.position.set(-5.0, 2.8, -3.5);
    scene.add(rimLightA);

    const rimLightB = new THREE.PointLight(0x00e5ff, 3.2, 11, 1.4);
    rimLightB.position.set(0, 1.1, 1.6);
    scene.add(rimLightB);

    const coreLight = new THREE.PointLight(0x00e5ff, 3.6, 8, 1.6);
    coreLight.position.set(0, 0.9, 0);
    scene.add(coreLight);

    // Studio softbox panels for elongated metallic bevel reflections (GPU only)
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softboxTop = new THREE.RectAreaLight(0xd9f6ff, 2.8, 5.5, 1.8);
      softboxTop.position.set(0, 5.2, 2.4);
      softboxTop.lookAt(0, 0.6, 0);
      scene.add(softboxTop);

      const softboxSide = new THREE.RectAreaLight(0xffe8c2, 1.9, 2.2, 4.0);
      softboxSide.position.set(4.8, 2.2, -1.8);
      softboxSide.lookAt(0, 0.8, 0);
      scene.add(softboxSide);
    }

    // ------------------------------------------------------------------
    // Custom GLSL Metallic Fresnel + Scan-Sweep Extension (onBeforeCompile)
    // ------------------------------------------------------------------
    const metalUniforms = {
      uTime: { value: 0 },
      uAccent: { value: new THREE.Color(0x00e5ff) },
      uRimStrength: { value: 0.45 },
    };

    const enhanceMetallicShader = (mat: THREE.MeshPhysicalMaterial) => {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = metalUniforms.uTime;
        shader.uniforms.uAccent = metalUniforms.uAccent;
        shader.uniforms.uRimStrength = metalUniforms.uRimStrength;

        shader.vertexShader = shader.vertexShader
          .replace(
            "#include <common>",
            `#include <common>
             varying vec3 vWorldPosK;
             varying vec3 vWorldNormK;`
          )
          .replace(
            "#include <worldpos_vertex>",
            `#include <worldpos_vertex>
             vec4 wpK = modelMatrix * vec4(transformed, 1.0);
             vWorldPosK = wpK.xyz;
             vWorldNormK = normalize(mat3(modelMatrix) * objectNormal);`
          );

        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            `#include <common>
             uniform float uTime;
             uniform vec3 uAccent;
             uniform float uRimStrength;
             varying vec3 vWorldPosK;
             varying vec3 vWorldNormK;`
          )
          .replace(
            "#include <dithering_fragment>",
            `vec3 viewDirK = normalize(cameraPosition - vWorldPosK);
             float fresnelK = pow(1.0 - max(0.0, dot(viewDirK, normalize(vWorldNormK))), 3.4);
             float sweepBand = smoothstep(0.92, 1.0, sin(vWorldPosK.y * 5.0 - uTime * 2.1 + vWorldPosK.x * 1.4));
             gl_FragColor.rgb += uAccent * (fresnelK * uRimStrength + sweepBand * 0.14 * fresnelK);
             #include <dithering_fragment>`
          );
      };
      mat.customProgramCacheKey = () => "chronictube-metallic-fresnel-v1";
      return mat;
    };

    const matTitaniumDark = enhanceMetallicShader(
      new THREE.MeshPhysicalMaterial({
        color: 0x1b2330,
        metalness: 0.92,
        roughness: 0.24,
        anisotropy: isSoftwareGl ? 0 : 0.75,
        clearcoat: 0.45,
        clearcoatRoughness: 0.18,
        map: maps.albedo,
        roughnessMap: maps.roughness,
        bumpMap: maps.bump,
        bumpScale: 0.016,
      })
    );

    const matAnodizedBezel = enhanceMetallicShader(
      new THREE.MeshPhysicalMaterial({
        color: 0x2f3e54,
        metalness: 0.96,
        roughness: 0.16,
        anisotropy: isSoftwareGl ? 0 : 0.85,
        clearcoat: 0.85,
        clearcoatRoughness: 0.1,
      })
    );

    const matMatteChassis = new THREE.MeshStandardMaterial({
      color: 0x0c1017,
      metalness: 0.35,
      roughness: 0.68,
    });

    const matAccentEmissive = new THREE.MeshStandardMaterial({
      color: 0x00e5ff,
      emissive: 0x00e5ff,
      emissiveIntensity: 2.1,
      metalness: 0.2,
      roughness: 0.12,
    });

    const matGlassShroud = new THREE.MeshPhysicalMaterial({
      color: 0xb7f2ff,
      metalness: 0.05,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transmission: isSoftwareGl ? 0 : 0.72,
      thickness: 0.65,
      ior: 1.54,
      transparent: true,
      opacity: isSoftwareGl ? 0.32 : 0.92,
      depthWrite: false,
    });

    // Custom GLSL Volumetric Energy Core Shell Shader
    const coreShellMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0x00e5ff) },
      },
      vertexShader: `
        varying vec3 vNormalK;
        varying vec3 vViewPosK;
        varying vec2 vUvK;
        void main() {
          vUvK = uv;
          vNormalK = normalize(normalMatrix * normal);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPosK = -mvPos.xyz;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec3 vNormalK;
        varying vec3 vViewPosK;
        varying vec2 vUvK;
        void main() {
          vec3 vDir = normalize(vViewPosK);
          float fresnel = pow(1.0 - max(0.0, dot(vDir, normalize(vNormalK))), 2.6);
          float scan = 0.65 + 0.35 * sin(vUvK.y * 42.0 - uTime * 5.0);
          float alpha = clamp(fresnel * scan * 0.85, 0.0, 0.92);
          gl_FragColor = vec4(uColor * (1.2 + fresnel * 0.9), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    // Custom GLSL Holographic Floor Telemetry Ring Shader
    const radarFloorMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0x00e5ff) },
      },
      vertexShader: `
        varying vec2 vUvK;
        void main() {
          vUvK = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUvK;
        void main() {
          vec2 p = vUvK * 2.0 - 1.0;
          float dist = length(p);
          float angle = atan(p.y, p.x);
          float outerRing = smoothstep(0.012, 0.0, abs(dist - 0.86));
          float innerRing = smoothstep(0.008, 0.0, abs(dist - 0.68));
          float ticks = step(0.84, fract((angle + 3.14159) / 6.28318 * 36.0)) * smoothstep(0.035, 0.0, abs(dist - 0.77));
          float sweep = smoothstep(0.28, 0.0, abs(mod(angle - uTime * 1.4 + 3.14159, 6.28318) - 3.14159)) * smoothstep(0.92, 0.35, dist) * step(0.32, dist);
          float glow = (outerRing * 0.75 + innerRing * 0.45 + ticks * 0.8 + sweep * 0.32) * smoothstep(1.0, 0.92, dist);
          gl_FragColor = vec4(uColor, clamp(glow, 0.0, 0.85));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    // ------------------------------------------------------------------
    // Composite Multi-Part Hard-Surface Engine Assembly (10+ precision parts)
    // ------------------------------------------------------------------
    const assembly = new THREE.Group();
    assembly.position.set(0, -0.35, 0);
    scene.add(assembly);

    // 1. Contact shadow + holographic radar floor disc
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 7.2),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.72, depthWrite: false })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.02;
    assembly.add(shadowPlane);

    const radarPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), radarFloorMat);
    radarPlane.rotation.x = -Math.PI / 2;
    radarPlane.position.y = 0.015;
    assembly.add(radarPlane);

    // 2. Chamfered octagonal lower stator chassis (ExtrudeGeometry)
    const octShape = new THREE.Shape();
    const baseR = 1.98;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const x = Math.cos(a) * baseR;
      const y = Math.sin(a) * baseR;
      if (i === 0) octShape.moveTo(x, y);
      else octShape.lineTo(x, y);
    }
    octShape.closePath();

    const baseGeo = new THREE.ExtrudeGeometry(octShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.08,
      bevelSegments: 3,
    });
    baseGeo.rotateX(Math.PI / 2);
    const baseGroup = new THREE.Group();
    const baseMesh = new THREE.Mesh(baseGeo, matTitaniumDark);
    baseMesh.position.y = 0.28;
    baseMesh.castShadow = !isSoftwareGl;
    baseMesh.receiveShadow = !isSoftwareGl;
    baseGroup.add(baseMesh);

    const plinthMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.58, 1.74, 0.22, 8),
      matMatteChassis
    );
    plinthMesh.position.y = 0.42;
    plinthMesh.rotation.y = Math.PI / 8;
    baseGroup.add(plinthMesh);

    const haloMesh = new THREE.Mesh(
      new THREE.TorusGeometry(1.54, 0.03, 14, 72),
      matAccentEmissive
    );
    haloMesh.rotation.x = Math.PI / 2;
    haloMesh.position.y = 0.56;
    baseGroup.add(haloMesh);
    assembly.add(baseGroup);

    // 3. Counter-rotating precision turbine rotor (LatheGeometry + instanced blades)
    const rotorGroup = new THREE.Group();
    rotorGroup.position.y = 0.72;
    assembly.add(rotorGroup);

    const lathePts = [
      new THREE.Vector2(1.04, -0.14),
      new THREE.Vector2(1.42, -0.14),
      new THREE.Vector2(1.5, -0.05),
      new THREE.Vector2(1.5, 0.08),
      new THREE.Vector2(1.36, 0.16),
      new THREE.Vector2(1.08, 0.16),
      new THREE.Vector2(1.0, 0.04),
    ];
    const rotorMesh = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 40), matAnodizedBezel);
    rotorMesh.castShadow = !isSoftwareGl;
    rotorGroup.add(rotorMesh);

    const finCount = 24;
    const finInstanced = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.18, 0.12, 0.045),
      matTitaniumDark,
      finCount
    );
    for (let i = 0; i < finCount; i++) {
      const ang = (i / finCount) * Math.PI * 2;
      _tempPos.set(Math.cos(ang) * 1.19, 0.17, Math.sin(ang) * 1.19);
      _tempQuat.setFromAxisAngle(_upAxis, -ang + 0.35);
      _tempScale.set(1, 1, 1);
      _tempMatrix.compose(_tempPos, _tempQuat, _tempScale);
      finInstanced.setMatrixAt(i, _tempMatrix);
    }
    finInstanced.instanceMatrix.needsUpdate = true;
    finInstanced.computeBoundingSphere();
    rotorGroup.add(finInstanced);

    // 4. Core sapphire containment + GLSL volumetric energy shell
    const coreGroup = new THREE.Group();
    coreGroup.position.y = 1.05;
    assembly.add(coreGroup);

    const chamberCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.44, 1), matAccentEmissive);
    coreGroup.add(chamberCore);

    const energyShell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 2), coreShellMat);
    energyShell.renderOrder = 3;
    coreGroup.add(energyShell);

    const shroudMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.76, 0.9, 28),
      matGlassShroud
    );
    shroudMesh.renderOrder = 2;
    coreGroup.add(shroudMesh);

    // 5. Gyro gimbal ring with dual emissive trace
    const gimbalGroup = new THREE.Group();
    gimbalGroup.position.y = 1.05;
    assembly.add(gimbalGroup);

    const gimbalMesh = new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.048, 16, 72), matAnodizedBezel);
    gimbalMesh.rotation.x = Math.PI * 0.42;
    gimbalGroup.add(gimbalMesh);

    const innerRingMesh = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.017, 10, 72),
      matAccentEmissive
    );
    innerRingMesh.rotation.x = Math.PI * 0.42;
    gimbalGroup.add(innerRingMesh);

    // Secondary orthogonal precision arc
    const outerGimbal = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.025, 12, 72),
      matTitaniumDark
    );
    outerGimbal.rotation.y = Math.PI * 0.3;
    outerGimbal.rotation.x = Math.PI * 0.56;
    gimbalGroup.add(outerGimbal);

    // 6. Four machined structural stanchion brackets
    const stanchionGroup = new THREE.Group();
    const stanchionGeo = new THREE.BoxGeometry(0.18, 0.88, 0.24);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const stanchion = new THREE.Mesh(stanchionGeo, matTitaniumDark);
      stanchion.position.set(Math.cos(ang) * 1.62, 0.72, Math.sin(ang) * 1.62);
      stanchion.rotation.y = -ang;
      stanchion.rotation.z = 0.22;
      stanchionGroup.add(stanchion);
    }
    assembly.add(stanchionGroup);

    // 7. Top crown cap assembly with optical beacon ring
    const crownGroup = new THREE.Group();
    crownGroup.position.y = 1.56;
    const capMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.82, 0.17, 8),
      matTitaniumDark
    );
    capMesh.rotation.y = Math.PI / 8;
    crownGroup.add(capMesh);

    const crownLed = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.018, 10, 48),
      matAccentEmissive
    );
    crownLed.rotation.x = Math.PI / 2;
    crownLed.position.y = 0.095;
    crownGroup.add(crownLed);
    assembly.add(crownGroup);

    // 8. Orbiting Data-Chunk Conduit Nodes (1 / 4 / 8 / 16 active threads)
    const maxNodes = 16;
    const nodeInstanced = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.085, 0),
      matAccentEmissive,
      maxNodes
    );
    nodeInstanced.frustumCulled = false;
    assembly.add(nodeInstanced);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // ------------------------------------------------------------------
    // Responsive Window-Wide Mouse Tracking + Click-Drag Yaw + Double-Click Reset
    // ------------------------------------------------------------------
    let pointerX = 0;
    let pointerY = 0;
    let dragYawOffset = 0;
    let isDragging = false;
    let lastClientX = 0;

    const onWindowPointerMove = (e: PointerEvent) => {
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      pointerX = (e.clientX / vw - 0.5) * 2;
      pointerY = (e.clientY / vh - 0.5) * 2;
      if (isDragging) {
        dragYawOffset += (e.clientX - lastClientX) * 0.01;
        lastClientX = e.clientX;
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastClientX = e.clientX;
    };
    const onPointerUp = () => {
      isDragging = false;
    };
    const onDoubleClick = () => {
      dragYawOffset = 0;
    };

    window.addEventListener("pointermove", onWindowPointerMove);
    container.addEventListener("pointerdown", onPointerDown);
    container.addEventListener("dblclick", onDoubleClick);
    window.addEventListener("pointerup", onPointerUp);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(200, entry.contentRect.width);
        const h = Math.max(200, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();
    let rotorAngle = 0;
    let nodeAngle = 0;
    let currentSpeed = 0.65;
    let explodeAmount = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const {
        activeDownloads: active,
        threads: tCount,
        mode: curMode,
        finish: curFinish,
        accentOverride: curAccent,
        exploded: curExploded,
      } = stateRef.current;

      // Update GLSL uniforms
      metalUniforms.uTime.value = elapsed;
      coreShellMat.uniforms.uTime.value = elapsed;
      radarFloorMat.uniforms.uTime.value = elapsed;

      // Smoothly damp accent glow color across materials, shaders & lights
      _targetAccent.setHex(getAccentHex(curMode, curAccent));
      const lerpAmt = Math.min(1, delta * 5.2);
      matAccentEmissive.color.lerp(_targetAccent, lerpAmt);
      matAccentEmissive.emissive.lerp(_targetAccent, lerpAmt);
      metalUniforms.uAccent.value.lerp(_targetAccent, lerpAmt);
      coreShellMat.uniforms.uColor.value.lerp(_targetAccent, lerpAmt);
      radarFloorMat.uniforms.uColor.value.lerp(_targetAccent, lerpAmt);
      coreLight.color.lerp(_targetAccent, lerpAmt);
      rimLightA.color.lerp(_targetAccent, lerpAmt);
      rimLightB.color.lerp(_targetAccent, lerpAmt);

      // Smoothly damp metallic finish palette
      const fp = getFinishPalette(curFinish);
      _targetMetal.setHex(fp.primary);
      _targetBezel.setHex(fp.bezel);
      matTitaniumDark.color.lerp(_targetMetal, lerpAmt);
      matAnodizedBezel.color.lerp(_targetBezel, lerpAmt);
      matTitaniumDark.metalness = THREE.MathUtils.damp(matTitaniumDark.metalness, fp.metalness, 4, delta);
      matTitaniumDark.roughness = THREE.MathUtils.damp(matTitaniumDark.roughness, fp.roughness, 4, delta);
      matAnodizedBezel.metalness = THREE.MathUtils.damp(matAnodizedBezel.metalness, fp.metalness, 4, delta);
      matAnodizedBezel.roughness = THREE.MathUtils.damp(matAnodizedBezel.roughness, fp.roughness * 0.72, 4, delta);

      // Smoothly damp exploded view separation
      explodeAmount = THREE.MathUtils.damp(explodeAmount, curExploded ? 1 : 0, 5, delta);
      baseGroup.position.y = -explodeAmount * 0.34;
      rotorGroup.position.y = 0.72 - explodeAmount * 0.08;
      coreGroup.position.y = 1.05 + explodeAmount * 0.28;
      gimbalGroup.position.y = 1.05 + explodeAmount * 0.32;
      stanchionGroup.position.y = -explodeAmount * 0.14;
      crownGroup.position.y = 1.56 + explodeAmount * 0.78;

      // Rotor & orbital kinematics
      const desiredSpeed =
        active > 0
          ? 1.5 + (tCount >= 16 ? 1.65 : tCount >= 8 ? 0.95 : 0.4)
          : curMode === "turbo"
            ? 1.25
            : 0.48;
      currentSpeed = THREE.MathUtils.damp(currentSpeed, desiredSpeed, 3.2, delta);
      rotorAngle += delta * currentSpeed;
      nodeAngle += delta * (currentSpeed * 0.7);

      rotorGroup.rotation.y = rotorAngle;
      chamberCore.rotation.y = -rotorAngle * 1.45;
      chamberCore.rotation.x = elapsed * 0.55;
      energyShell.rotation.y = rotorAngle * 0.5;
      energyShell.rotation.z = -elapsed * 0.3;
      gimbalGroup.rotation.y = -rotorAngle * 0.38;
      gimbalGroup.rotation.z = Math.sin(elapsed * 0.85) * 0.16;

      // Conduit nodes matching exact thread tier (1, 4, 8, or 16)
      const visibleNodes = Math.max(1, Math.min(16, tCount));
      const orbitR = 2.02 + explodeAmount * 0.24 + (visibleNodes >= 16 ? 0.18 : 0);
      for (let i = 0; i < maxNodes; i++) {
        if (i < visibleNodes) {
          const ang = (i / visibleNodes) * Math.PI * 2 + nodeAngle;
          const waveY =
            0.9 +
            explodeAmount * 0.25 +
            Math.sin(elapsed * 2.8 + i * 0.55) * (active > 0 ? 0.18 : 0.06);
          _tempPos.set(Math.cos(ang) * orbitR, waveY, Math.sin(ang) * orbitR);
          _tempQuat.setFromAxisAngle(_upAxis, ang + elapsed);
          const s = active > 0 ? 1.08 + Math.sin(elapsed * 5 + i) * 0.16 : 0.84;
          _tempScale.set(s, s, s);
        } else {
          _tempPos.set(0, -10, 0);
          _tempQuat.identity();
          _tempScale.set(0.001, 0.001, 0.001);
        }
        _tempMatrix.compose(_tempPos, _tempQuat, _tempScale);
        nodeInstanced.setMatrixAt(i, _tempMatrix);
      }
      nodeInstanced.instanceMatrix.needsUpdate = true;

      // Dynamic mouse-tracking rotation & accent light tracking
      const targetRotY = dragYawOffset + pointerX * 0.48;
      const targetRotX = pointerY * 0.24;
      assembly.rotation.y = THREE.MathUtils.damp(assembly.rotation.y, targetRotY, 4.5, delta);
      assembly.rotation.x = THREE.MathUtils.damp(assembly.rotation.x, targetRotX, 4.5, delta);
      rimLightB.position.x = THREE.MathUtils.damp(rimLightB.position.x, pointerX * 3.8, 5, delta);
      rimLightB.position.y = THREE.MathUtils.damp(rimLightB.position.y, 1.3 - pointerY * 1.4, 5, delta);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener("pointermove", onWindowPointerMove);
      container.removeEventListener("pointerdown", onPointerDown);
      container.removeEventListener("dblclick", onDoubleClick);
      window.removeEventListener("pointerup", onPointerUp);

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      maps.albedo.dispose();
      maps.roughness.dispose();
      maps.bump.dispose();
      shadowTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className={`relative w-full h-full select-none cursor-grab active:cursor-grabbing ${className}`}
      aria-label="Interactive 3D hard-surface engine core with metallic shaders and mouse tracking"
    />
  );
}
