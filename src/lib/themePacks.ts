import type { DownloadPreferences, SearchEngineId } from "../types";

export type SurfaceTone = "obsidian" | "graphite" | "carbon-navy" | "midnight-zinc";
export type MotionLevel = "full" | "subtle" | "reduced";
export type CornerStyle = "machined" | "sharp" | "rounded";

export interface ThemeSettings {
  accentHex: string;
  accentName: string;
  surfaceTone: SurfaceTone;
  showGrid: boolean;
  motionLevel: MotionLevel;
  cornerStyle: CornerStyle;
  compactMode: boolean;
  bookmarkColumns: 3 | 4 | 5;
  showBookmarkUrls: boolean;
  defaultSearchEngine: SearchEngineId;
  activePackId: string;
}

export interface CustomLookPack {
  id: string;
  name: string;
  tagline: string;
  isBuiltIn?: boolean;
  accentHex: string;
  accentName: string;
  surfaceTone: SurfaceTone;
  showGrid: boolean;
  cornerStyle: CornerStyle;
  swatchColors: [string, string, string];
}

export interface RepoRelease {
  id: number;
  tagName: string;
  name: string;
  body: string;
  publishedAt: string;
  prerelease: boolean;
  htmlUrl: string;
  assets: Array<{ name: string; size: number; downloadUrl: string }>;
}

export interface RepoCommit {
  sha: string;
  shortSha: string;
  message: string;
  fullMessage: string;
  authorName: string;
  date: string;
  htmlUrl: string;
}

export interface RepoUpdatePayload {
  ok: boolean;
  owner: string;
  repo: string;
  fullName?: string;
  description?: string;
  defaultBranch?: string;
  activeBranch?: string;
  stars?: number;
  forks?: number;
  openIssues?: number;
  language?: string;
  license?: string | null;
  pushedAt?: string;
  repoUrl: string;
  latestRelease?: RepoRelease | null;
  latestCommit?: RepoCommit | null;
  releases?: RepoRelease[];
  commits?: RepoCommit[];
  branches?: string[];
  rateRemaining?: number | null;
  checkedAt: number;
  fromCache?: boolean;
  error?: string;
  status?: number;
}

export interface RepoTrackerConfig {
  owner: string;
  repo: string;
  branch: string;
  autoCheck: boolean;
  autoPreview: boolean;
  checkIntervalMinutes: number;
  installedVersionLabel: string;
  installedCommitSha: string | null;
  lastCheckedAt: number | null;
}

export const SURFACE_TONES: Record<
  SurfaceTone,
  { label: string; canvasBg: string; chassis: string; panel: string; well: string; bezel: string }
> = {
  obsidian: {
    label: "Graphite Dark",
    canvasBg: "#0b0d11",
    chassis: "#11141b",
    panel: "#151922",
    well: "#0d1016",
    bezel: "#232936",
  },
  graphite: {
    label: "Neutral Slate",
    canvasBg: "#0f1217",
    chassis: "#161a21",
    panel: "#1c212a",
    well: "#11151c",
    bezel: "#2b3240",
  },
  "carbon-navy": {
    label: "Deep Navy",
    canvasBg: "#090e16",
    chassis: "#101723",
    panel: "#151e2d",
    well: "#0c111a",
    bezel: "#223047",
  },
  "midnight-zinc": {
    label: "Carbon Zinc",
    canvasBg: "#09090b",
    chassis: "#121215",
    panel: "#18181c",
    well: "#0e0e11",
    bezel: "#27272e",
  },
};

export const ACCENT_PALETTES: Array<{ name: string; hex: string }> = [
  { name: "Cobalt Blue", hex: "#2563eb" },
  { name: "Steel Sky", hex: "#0284c7" },
  { name: "Emerald", hex: "#059669" },
  { name: "Crimson", hex: "#dc2626" },
  { name: "Warm Amber", hex: "#d97706" },
  { name: "Slate Graphite", hex: "#64748b" },
];

export const BUILT_IN_LOOK_PACKS: CustomLookPack[] = [
  {
    id: "studio-graphite",
    name: "Studio Graphite",
    tagline: "Balanced matte dark surfaces with crisp cobalt controls",
    isBuiltIn: true,
    accentHex: "#2563eb",
    accentName: "Cobalt Blue",
    surfaceTone: "obsidian",
    showGrid: false,
    cornerStyle: "machined",
    swatchColors: ["#0b0d11", "#232936", "#2563eb"],
  },
  {
    id: "neutral-pro",
    name: "Neutral Pro",
    tagline: "Low-fatigue slate palette built for long sessions",
    isBuiltIn: true,
    accentHex: "#64748b",
    accentName: "Slate Graphite",
    surfaceTone: "graphite",
    showGrid: false,
    cornerStyle: "sharp",
    swatchColors: ["#0f1217", "#2b3240", "#64748b"],
  },
  {
    id: "emerald-desk",
    name: "Emerald Desk",
    tagline: "Deep zinc chassis paired with restrained emerald accents",
    isBuiltIn: true,
    accentHex: "#059669",
    accentName: "Emerald",
    surfaceTone: "midnight-zinc",
    showGrid: false,
    cornerStyle: "machined",
    swatchColors: ["#09090b", "#27272e", "#059669"],
  },
  {
    id: "broadcast-red",
    name: "Broadcast Red",
    tagline: "Video-first matte styling with classic crimson highlights",
    isBuiltIn: true,
    accentHex: "#dc2626",
    accentName: "Crimson",
    surfaceTone: "obsidian",
    showGrid: false,
    cornerStyle: "rounded",
    swatchColors: ["#0b0d11", "#232936", "#dc2626"],
  },
  {
    id: "navy-blueprint",
    name: "Navy Blueprint",
    tagline: "Crisp navy surfaces with subtle architectural hairlines",
    isBuiltIn: true,
    accentHex: "#0284c7",
    accentName: "Steel Sky",
    surfaceTone: "carbon-navy",
    showGrid: true,
    cornerStyle: "sharp",
    swatchColors: ["#090e16", "#223047", "#0284c7"],
  },
];

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  accentHex: "#2563eb",
  accentName: "Cobalt Blue",
  surfaceTone: "obsidian",
  showGrid: false,
  motionLevel: "subtle",
  cornerStyle: "machined",
  compactMode: false,
  bookmarkColumns: 4,
  showBookmarkUrls: true,
  defaultSearchEngine: "youtube",
  activePackId: "studio-graphite",
};

export const DEFAULT_DOWNLOAD_PREFS: DownloadPreferences = {
  defaultQuality: "1080p",
  defaultContainer: "mp4",
  audioBitrate: "192",
  defaultSaveFolder: "Downloads/ChronicTube",
  smartSubfolders: true,
  autoFetchSubtitles: false,
  subtitleLanguage: "en",
  embedThumbnails: true,
  embedMetadata: true,
  filenameTemplate: "{title} [{resolution}].{ext}",
  maxConcurrent: 0, // 0 = Unlimited
  autoRetryCount: 3,
  retryBackoffSec: 2,
  bandwidthLimitMbps: 0, // 0 = Unlimited
  autoUnwrapRedirects: true,
  browserImpersonation: true,
  proxyUrl: "",
  customUserAgent: "ChronicTube-Media/2.1",
  preferZeroRemux: true,
  wifiOnlyScheduled: false,
  autoVerifyChecksum: true,
  skipDuplicates: true,
  defaultSearchEngine: "youtube",
};

export const DEFAULT_REPO_CONFIG: RepoTrackerConfig = {
  owner: "Almuarif17",
  repo: "ChronicTube",
  branch: "main",
  autoCheck: true,
  autoPreview: true,
  checkIntervalMinutes: 60,
  installedVersionLabel: "v2.1.0",
  installedCommitSha: null,
  lastCheckedAt: null,
};

export function applyThemeToDocument(theme: ThemeSettings): void {
  const root = document.documentElement;
  const tone = SURFACE_TONES[theme.surfaceTone] || SURFACE_TONES.obsidian;

  root.style.setProperty("--canvas-bg", tone.canvasBg);
  root.style.setProperty("--surface-chassis", tone.chassis);
  root.style.setProperty("--surface-panel", tone.panel);
  root.style.setProperty("--surface-well", tone.well);
  root.style.setProperty("--border-bezel", tone.bezel);
  root.style.setProperty("--accent-primary", theme.accentHex);
  root.style.setProperty("--grid-opacity", theme.showGrid ? "0.03" : "0");
  root.style.setProperty(
    "--card-radius",
    theme.cornerStyle === "sharp" ? "6px" : theme.cornerStyle === "rounded" ? "14px" : "10px"
  );

  const cleanHex = theme.accentHex.replace("#", "");
  if (cleanHex.length === 6) {
    const r = parseInt(cleanHex.slice(0, 2), 16);
    const g = parseInt(cleanHex.slice(2, 4), 16);
    const b = parseInt(cleanHex.slice(4, 6), 16);
    root.style.setProperty("--accent-rgb", `${r}, ${g}, ${b}`);
  }

  root.dataset.motion = theme.motionLevel;
  root.dataset.compact = theme.compactMode ? "true" : "false";
}
