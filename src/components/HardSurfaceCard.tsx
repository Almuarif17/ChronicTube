import React, { useRef, useState } from "react";

interface HardSurfaceCardProps {
  children: React.ReactNode;
  className?: string;
  glowColor?: "cyan" | "emerald" | "amber" | "crimson" | "none";
  tilt?: boolean;
  onClick?: () => void;
}

export function HardSurfaceCard({
  children,
  className = "",
  glowColor = "cyan",
  tilt = true,
  onClick,
}: HardSurfaceCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [glint, setGlint] = useState({ x: 50, y: 0, active: false, rx: 0, ry: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!tilt || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 6;
    const rx = (0.5 - py) * 5;
    setGlint({ x: px * 100, y: py * 100, active: true, rx, ry });
  };

  const handleMouseLeave = () => {
    setGlint((prev) => ({ ...prev, active: false, rx: 0, ry: 0 }));
  };

  const glowRgb =
    glowColor === "emerald"
      ? "16, 240, 160"
      : glowColor === "amber"
        ? "255, 170, 0"
        : glowColor === "crimson"
          ? "255, 59, 92"
          : "0, 229, 255";

  return (
    <div
      ref={cardRef}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transform: tilt
          ? `perspective(1000px) rotateX(${glint.rx}deg) rotateY(${glint.ry}deg)`
          : undefined,
        transition: glint.active
          ? "transform 80ms ease-out"
          : "transform 360ms cubic-bezier(0.16, 1, 0.3, 1)",
      }}
      className={`relative rounded-xl overflow-hidden chassis-surface ${
        onClick ? "cursor-pointer" : ""
      } ${className}`}
    >
      {/* Top machined specular hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px opacity-80"
        style={{
          background:
            glowColor === "none"
              ? "linear-gradient(90deg, transparent 5%, rgba(255,255,255,0.14) 50%, transparent 95%)"
              : `linear-gradient(90deg, transparent 5%, rgba(${glowRgb}, 0.45) 50%, transparent 95%)`,
        }}
      />

      {/* Pointer specular reflection overlay */}
      {tilt && glowColor !== "none" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{
            opacity: glint.active ? 1 : 0,
            background: `radial-gradient(360px circle at ${glint.x}% ${glint.y}%, rgba(${glowRgb}, 0.11), transparent 55%)`,
          }}
        />
      )}

      <div className="relative z-10">{children}</div>
    </div>
  );
}
