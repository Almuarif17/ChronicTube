import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cloud,
  Download,
  ExternalLink,
  Eye,
  GitBranch,
  GitCommit,
  Info,
  Layers,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Tag,
  Trash2,
} from "lucide-react";
import {
  ACCENT_PALETTES,
  BUILT_IN_LOOK_PACKS,
  SURFACE_TONES,
  type CornerStyle,
  type CustomLookPack,
  type MotionLevel,
  type RepoTrackerConfig,
  type RepoUpdatePayload,
  type SurfaceTone,
  type ThemeSettings,
} from "../lib/themePacks";
import { SEARCH_ENGINES } from "../lib/bookmarks";
import type {
  BuildProfile,
  DownloadPreferences,
  EngineChannel,
  EngineStatus,
  ScheduledQueueItem,
  SearchEngineId,
} from "../types";
import type { UpdatePreviewTarget } from "./UpdatePreviewModal";
import { SocialEngineView } from "./SocialEngineView";
import { CloudRelayView } from "./CloudRelayView";
import { BlueprintView } from "./BlueprintView";
import { formatBytes } from "../lib/chunkEngine";

type SettingsCategory =
  | "personalization"
  | "packs"
  | "downloads"
  | "cloud"
  | "updates"
  | "about";

interface SettingsViewProps {
  theme: ThemeSettings;
  customPacks: CustomLookPack[];
  downloadPrefs: DownloadPreferences;
  repoConfig: RepoTrackerConfig;
  repoPayload: RepoUpdatePayload | null;
  repoLoading: boolean;
  engineStatus: EngineStatus;
  buildProfile: BuildProfile;
  isPro: boolean;
  threadPreset: number;
  autoPopupOnCopy: boolean;
  cacheCount: number;
  completedCount: number;
  bookmarkCount: number;
  scheduledQueues: ScheduledQueueItem[];
  onUpdateTheme: (patch: Partial<ThemeSettings>) => void;
  onUpdateDownloadPrefs: (patch: Partial<DownloadPreferences>) => void;
  onApplyLookPack: (pack: CustomLookPack) => void;
  onSaveCustomPack: (name: string, tagline: string) => void;
  onDeleteCustomPack: (id: string) => void;
  onUpdateRepoConfig: (patch: Partial<RepoTrackerConfig>) => void;
  onCheckRepoUpdates: (force?: boolean) => Promise<void>;
  onPreviewUpdate: (target: UpdatePreviewTarget) => void;
  onUpdateEngine: (channel: EngineChannel) => Promise<void>;
  onSwitchBuild: (profile: BuildProfile) => void;
  onChangeThreadPreset: (threads: number) => void;
  onToggleAutoPopup: () => void;
  onToggleScheduledQueue: (id: string) => void;
  onClearCache: () => void;
  onClearCompleted: () => void;
  onResetDefaults: () => void;
  onOpenPaywall: () => void;
  onInspectUrl: (url: string) => void;
}

const CATEGORIES: Array<{ id: SettingsCategory; label: string; icon: typeof Palette }> = [
  { id: "personalization", label: "Personalization", icon: Palette },
  { id: "packs", label: "Look Packs", icon: Layers },
  { id: "downloads", label: "Downloads & Sourcing", icon: Download },
  { id: "cloud", label: "Cloud & Storage", icon: Cloud },
  { id: "updates", label: "Repo Updates", icon: GitBranch },
  { id: "about", label: "About", icon: Info },
];

export function SettingsView({
  theme,
  customPacks,
  downloadPrefs,
  repoConfig,
  repoPayload,
  repoLoading,
  engineStatus,
  buildProfile,
  isPro,
  threadPreset,
  autoPopupOnCopy,
  cacheCount,
  completedCount,
  bookmarkCount,
  scheduledQueues,
  onUpdateTheme,
  onUpdateDownloadPrefs,
  onApplyLookPack,
  onSaveCustomPack,
  onDeleteCustomPack,
  onUpdateRepoConfig,
  onCheckRepoUpdates,
  onPreviewUpdate,
  onUpdateEngine,
  onSwitchBuild,
  onChangeThreadPreset,
  onToggleAutoPopup,
  onToggleScheduledQueue,
  onClearCache,
  onClearCompleted,
  onResetDefaults,
  onOpenPaywall,
  onInspectUrl,
}: SettingsViewProps) {
  const [category, setCategory] = useState<SettingsCategory>("downloads");
  const [packName, setPackName] = useState("");
  const [packTagline, setPackTagline] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [showBlueprint, setShowBlueprint] = useState(false);
  const [showEngineConsole, setShowEngineConsole] = useState(false);

  const allPacks = [...BUILT_IN_LOOK_PACKS, ...customPacks];

  const storageBytes = (() => {
    try {
      const raw = localStorage.getItem("kinetik_workstation_v2") || "";
      return new Blob([raw]).size;
    } catch {
      return 0;
    }
  })();

  const hasNewCommit =
    Boolean(repoPayload?.ok && repoPayload.latestCommit?.sha) &&
    repoPayload?.latestCommit?.sha !== repoConfig.installedCommitSha;

  const hasNewRelease =
    Boolean(repoPayload?.ok && repoPayload.latestRelease?.tagName) &&
    repoPayload?.latestRelease?.tagName !== repoConfig.installedVersionLabel;

  const handleExportSettings = () => {
    const blob = new Blob(
      [JSON.stringify({ theme, customPacks, downloadPrefs, repoConfig, buildProfile }, null, 2)],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "chronictube-settings.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#f1f5f9]">Settings</h1>
        <p className="mt-1 text-sm text-[#9aa4b2]">
          Configure personalization, download &amp; sourcing rules, cloud storage, updates, and app details.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Category Rail */}
        <aside className="lg:col-span-3 chassis-surface p-2 space-y-0.5">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = category === cat.id;
            const showNew = cat.id === "updates" && (hasNewRelease || hasNewCommit);
            return (
              <button
                key={cat.id}
                onClick={() => setCategory(cat.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-[#1b2230] text-[#f1f5f9]"
                    : "text-[#9aa4b2] hover:text-[#f1f5f9] hover:bg-white/[0.03]"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className="w-4 h-4 shrink-0"
                    style={active ? { color: "var(--accent-primary)" } : undefined}
                  />
                  <span>{cat.label}</span>
                </span>
                {showNew && (
                  <span className="text-[11px] font-mono-tech text-[#10b981]">New</span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Active Panel */}
        <div className="lg:col-span-9 space-y-5">
          {/* 1. PERSONALIZATION */}
          {category === "personalization" && (
            <div className="chassis-surface p-6 space-y-6">
              <div>
                <h2 className="text-base font-semibold text-[#f1f5f9]">Accent Color</h2>
                <p className="mt-0.5 text-xs text-[#9aa4b2]">
                  Clean matte accent applied across buttons, active controls, and links.
                </p>
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {ACCENT_PALETTES.map((p) => {
                    const selected = theme.accentHex.toLowerCase() === p.hex.toLowerCase();
                    return (
                      <button
                        key={p.hex}
                        onClick={() =>
                          onUpdateTheme({
                            accentHex: p.hex,
                            accentName: p.name,
                            activePackId: "custom",
                          })
                        }
                        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-md border text-xs font-medium transition-colors ${
                          selected
                            ? "border-[#f1f5f9]/40 bg-white/[0.06] text-[#f1f5f9]"
                            : "border-[var(--border-bezel)] bg-[var(--surface-well)] text-[#9aa4b2] hover:border-[#394559]"
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <span
                            className="w-3.5 h-3.5 rounded-full shrink-0"
                            style={{ backgroundColor: p.hex }}
                          />
                          <span className="whitespace-nowrap">{p.name}</span>
                        </span>
                        {selected && <Check className="w-3.5 h-3.5 text-[#f1f5f9]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-5 border-t border-[var(--border-bezel)]">
                <h2 className="text-base font-semibold text-[#f1f5f9]">Surface Tone</h2>
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(Object.keys(SURFACE_TONES) as SurfaceTone[]).map((toneKey) => {
                    const tone = SURFACE_TONES[toneKey];
                    const selected = theme.surfaceTone === toneKey;
                    return (
                      <button
                        key={toneKey}
                        onClick={() =>
                          onUpdateTheme({ surfaceTone: toneKey, activePackId: "custom" })
                        }
                        className={`p-3 rounded-md border text-left transition-colors ${
                          selected
                            ? "border-[var(--accent-primary)] bg-white/[0.04]"
                            : "border-[var(--border-bezel)] bg-[var(--surface-well)] hover:border-[#394559]"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 mb-2">
                          <span
                            className="w-4 h-4 rounded border border-white/10"
                            style={{ backgroundColor: tone.canvasBg }}
                          />
                          <span
                            className="w-4 h-4 rounded border border-white/10"
                            style={{ backgroundColor: tone.panel }}
                          />
                          <span
                            className="w-4 h-4 rounded border border-white/10"
                            style={{ backgroundColor: tone.bezel }}
                          />
                        </div>
                        <div className="text-xs font-medium text-[#f1f5f9]">{tone.label}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-5 border-t border-[var(--border-bezel)] grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#f1f5f9] mb-2">
                    Default Home Search Engine
                  </label>
                  <select
                    value={theme.defaultSearchEngine}
                    onChange={(e) => {
                      const eng = e.target.value as SearchEngineId;
                      onUpdateTheme({ defaultSearchEngine: eng });
                      onUpdateDownloadPrefs({ defaultSearchEngine: eng });
                    }}
                    className="w-full recessed-well rounded-md px-3 py-2 text-xs text-[#f1f5f9] focus:outline-none"
                  >
                    {SEARCH_ENGINES.map((eng) => (
                      <option key={eng.id} value={eng.id}>
                        {eng.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="text-xs font-medium text-[#f1f5f9] mb-2">Corner Radius</div>
                  <div className="grid grid-cols-3 gap-1 recessed-well p-1 rounded-md">
                    {(["sharp", "machined", "rounded"] as CornerStyle[]).map((style) => (
                      <button
                        key={style}
                        onClick={() =>
                          onUpdateTheme({ cornerStyle: style, activePackId: "custom" })
                        }
                        className={`py-1.5 rounded text-xs capitalize transition-colors ${
                          theme.cornerStyle === style
                            ? "bg-[#232b3b] text-[#f1f5f9]"
                            : "text-[#667085] hover:text-[#f1f5f9]"
                        }`}
                      >
                        {style}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-[#f1f5f9] mb-2">
                    Home Bookmark Grid Columns
                  </div>
                  <div className="grid grid-cols-3 gap-1 recessed-well p-1 rounded-md">
                    {([3, 4, 5] as const).map((cols) => (
                      <button
                        key={cols}
                        onClick={() => onUpdateTheme({ bookmarkColumns: cols })}
                        className={`py-1.5 rounded text-xs font-mono-tech transition-colors ${
                          theme.bookmarkColumns === cols
                            ? "bg-[#232b3b] text-[#f1f5f9]"
                            : "text-[#667085] hover:text-[#f1f5f9]"
                        }`}
                      >
                        {cols} cols
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-[#f1f5f9] mb-2">Motion Level</div>
                  <div className="grid grid-cols-3 gap-1 recessed-well p-1 rounded-md">
                    {(["full", "subtle", "reduced"] as MotionLevel[]).map((m) => (
                      <button
                        key={m}
                        onClick={() => onUpdateTheme({ motionLevel: m })}
                        className={`py-1.5 rounded text-xs capitalize transition-colors ${
                          theme.motionLevel === m
                            ? "bg-[#232b3b] text-[#f1f5f9]"
                            : "text-[#667085] hover:text-[#f1f5f9]"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="recessed-well rounded-md px-4 py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-[#f1f5f9]">Show Bookmark Domains</div>
                    <div className="text-[11px] text-[#667085]">Display hostnames on Home tiles</div>
                  </div>
                  <button
                    onClick={() => onUpdateTheme({ showBookmarkUrls: !theme.showBookmarkUrls })}
                    className={`px-3 py-1 rounded text-xs font-medium border ${
                      theme.showBookmarkUrls
                        ? "border-[#10b981]/50 bg-[#10b981]/10 text-[#10b981]"
                        : "border-[var(--border-bezel)] text-[#9aa4b2]"
                    }`}
                  >
                    {theme.showBookmarkUrls ? "On" : "Off"}
                  </button>
                </div>

                <div className="recessed-well rounded-md px-4 py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-[#f1f5f9]">Background Hairline Grid</div>
                    <div className="text-[11px] text-[#667085]">Subtle flat architectural grid</div>
                  </div>
                  <button
                    onClick={() =>
                      onUpdateTheme({ showGrid: !theme.showGrid, activePackId: "custom" })
                    }
                    className={`px-3 py-1 rounded text-xs font-medium border ${
                      theme.showGrid
                        ? "border-[#10b981]/50 bg-[#10b981]/10 text-[#10b981]"
                        : "border-[var(--border-bezel)] text-[#9aa4b2]"
                    }`}
                  >
                    {theme.showGrid ? "Shown" : "Hidden"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 2. LOOK PACKS */}
          {category === "packs" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {allPacks.map((pack) => {
                  const active = theme.activePackId === pack.id;
                  return (
                    <div
                      key={pack.id}
                      className={`chassis-surface p-5 flex flex-col justify-between ${
                        active ? "border-[var(--accent-primary)]" : ""
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            {pack.swatchColors.map((hex, idx) => (
                              <span
                                key={idx}
                                className="w-5 h-5 rounded border border-white/10"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                          <span className="text-[11px] font-mono-tech text-[#667085]">
                            {pack.cornerStyle}
                          </span>
                        </div>
                        <h3 className="mt-3 text-base font-semibold text-[#f1f5f9]">{pack.name}</h3>
                        <p className="mt-1 text-xs text-[#9aa4b2]">{pack.tagline}</p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-[var(--border-bezel)] flex items-center justify-between gap-2">
                        <button
                          onClick={() => onApplyLookPack(pack)}
                          className={`px-4 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
                            active ? "machined-button-primary" : "machined-button-secondary"
                          }`}
                        >
                          {active ? "Active" : "Apply Pack"}
                        </button>
                        {!pack.isBuiltIn && (
                          <button
                            onClick={() => onDeleteCustomPack(pack.id)}
                            aria-label={`Delete ${pack.name}`}
                            className="p-2 rounded text-[#9aa4b2] hover:text-[#ef4444]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="chassis-surface p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#f1f5f9]">
                  <Save className="w-4 h-4 text-[#9aa4b2]" />
                  <span>Save Current Appearance as Custom Pack</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={packName}
                    onChange={(e) => setPackName(e.target.value)}
                    placeholder="Pack name (e.g. Clean Midnight)"
                    className="recessed-well rounded-md px-3.5 py-2 text-xs text-[#f1f5f9] placeholder:text-[#667085] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={packTagline}
                    onChange={(e) => setPackTagline(e.target.value)}
                    placeholder="Short description"
                    className="recessed-well rounded-md px-3.5 py-2 text-xs text-[#f1f5f9] placeholder:text-[#667085] focus:outline-none"
                  />
                </div>
                <button
                  disabled={!packName.trim()}
                  onClick={() => {
                    onSaveCustomPack(packName.trim(), packTagline.trim() || "Custom matte theme preset");
                    setPackName("");
                    setPackTagline("");
                  }}
                  className="machined-button-primary px-4 py-2 rounded-md text-xs font-semibold disabled:opacity-40"
                >
                  Save Look Pack
                </button>
              </div>
            </div>
          )}

          {/* 3. DOWNLOADS & SOURCING */}
          {category === "downloads" && (
            <div className="space-y-5">
              {/* Format & File Output */}
              <div className="chassis-surface p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[#f1f5f9]">Format &amp; Output Rules</h2>
                    <p className="mt-0.5 text-xs text-[#9aa4b2]">
                      Unlimited downloads across any public website, video platform, audio feed, or direct URL.
                    </p>
                  </div>
                  <span className="text-xs font-mono-tech text-[#10b981]">Unlimited sources</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#667085] mb-1">Default Quality</label>
                    <select
                      value={downloadPrefs.defaultQuality}
                      onChange={(e) =>
                        onUpdateDownloadPrefs({
                          defaultQuality: e.target.value as DownloadPreferences["defaultQuality"],
                        })
                      }
                      className="w-full recessed-well rounded-md px-3 py-2 text-xs text-[#f1f5f9] focus:outline-none"
                    >
                      <option value="2160p">4K Ultra HD (2160p)</option>
                      <option value="1440p">QHD (1440p)</option>
                      <option value="1080p">Full HD (1080p)</option>
                      <option value="720p">HD Compact (720p)</option>
                      <option value="audio">Audio Only</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#667085] mb-1">Preferred Container</label>
                    <select
                      value={downloadPrefs.defaultContainer}
                      onChange={(e) =>
                        onUpdateDownloadPrefs({
                          defaultContainer: e.target.value as DownloadPreferences["defaultContainer"],
                        })
                      }
                      className="w-full recessed-well rounded-md px-3 py-2 text-xs text-[#f1f5f9] focus:outline-none"
                    >
                      <option value="mp4">MP4 (Universal)</option>
                      <option value="mkv">MKV (Lossless Mux)</option>
                      <option value="webm">WebM</option>
                      <option value="m4a">M4A / AAC Audio</option>
                      <option value="mp3">MP3 Audio</option>
                      <option value="flac">FLAC Audio</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#667085] mb-1">Audio Bitrate</label>
                    <select
                      value={downloadPrefs.audioBitrate}
                      onChange={(e) =>
                        onUpdateDownloadPrefs({
                          audioBitrate: e.target.value as DownloadPreferences["audioBitrate"],
                        })
                      }
                      className="w-full recessed-well rounded-md px-3 py-2 text-xs font-mono-tech text-[#f1f5f9] focus:outline-none"
                    >
                      <option value="128">128 kbps</option>
                      <option value="192">192 kbps</option>
                      <option value="256">256 kbps</option>
                      <option value="320">320 kbps</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#667085] mb-1">Default Save Folder</label>
                    <input
                      type="text"
                      value={downloadPrefs.defaultSaveFolder}
                      onChange={(e) =>
                        onUpdateDownloadPrefs({ defaultSaveFolder: e.target.value })
                      }
                      className="w-full recessed-well rounded-md px-3 py-2 text-xs font-mono-tech text-[#f1f5f9] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#667085] mb-1">Filename Template</label>
                    <input
                      type="text"
                      value={downloadPrefs.filenameTemplate}
                      onChange={(e) =>
                        onUpdateDownloadPrefs({ filenameTemplate: e.target.value })
                      }
                      className="w-full recessed-well rounded-md px-3 py-2 text-xs font-mono-tech text-[#f1f5f9] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <ToggleRow
                    title="Smart Subfolders by Source"
                    desc="Sort downloads into Video/, Audio/, LinkedIn/, Releases/, and Podcasts/"
                    value={downloadPrefs.smartSubfolders}
                    onToggle={() =>
                      onUpdateDownloadPrefs({ smartSubfolders: !downloadPrefs.smartSubfolders })
                    }
                  />
                  <ToggleRow
                    title="Prefer Zero-Remux Streams"
                    desc="Pick ready MP4 directly to skip unnecessary conversion time"
                    value={downloadPrefs.preferZeroRemux}
                    onToggle={() =>
                      onUpdateDownloadPrefs({ preferZeroRemux: !downloadPrefs.preferZeroRemux })
                    }
                  />
                  <ToggleRow
                    title="Embed Thumbnails"
                    desc="Write cover art into compatible MP4, M4A, and MP3 outputs"
                    value={downloadPrefs.embedThumbnails}
                    onToggle={() =>
                      onUpdateDownloadPrefs({ embedThumbnails: !downloadPrefs.embedThumbnails })
                    }
                  />
                  <ToggleRow
                    title="Embed Metadata Tags"
                    desc="Save title, creator, source URL, and date tags"
                    value={downloadPrefs.embedMetadata}
                    onToggle={() =>
                      onUpdateDownloadPrefs({ embedMetadata: !downloadPrefs.embedMetadata })
                    }
                  />
                  <ToggleRow
                    title="Auto-Fetch Subtitles"
                    desc={`Download captions automatically (${downloadPrefs.subtitleLanguage})`}
                    value={downloadPrefs.autoFetchSubtitles}
                    onToggle={() =>
                      onUpdateDownloadPrefs({
                        autoFetchSubtitles: !downloadPrefs.autoFetchSubtitles,
                      })
                    }
                  />
                  <div>
                    <label className="block text-[11px] text-[#667085] mb-1">Subtitle Language</label>
                    <input
                      type="text"
                      value={downloadPrefs.subtitleLanguage}
                      onChange={(e) =>
                        onUpdateDownloadPrefs({ subtitleLanguage: e.target.value })
                      }
                      placeholder="en, es, fr, id..."
                      className="w-full recessed-well rounded-md px-3 py-2 text-xs font-mono-tech text-[#f1f5f9] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Performance & Queue Controls */}
              <div className="chassis-surface p-6 space-y-4">
                <h2 className="text-base font-semibold text-[#f1f5f9]">
                  Concurrency, Speed &amp; Reliability
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="recessed-well rounded-md px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-[#f1f5f9]">Max Concurrent Downloads</div>
                      <div className="text-[11px] text-[#667085]">0 means unlimited queue slots</div>
                    </div>
                    <select
                      value={downloadPrefs.maxConcurrent}
                      onChange={(e) =>
                        onUpdateDownloadPrefs({ maxConcurrent: Number(e.target.value) })
                      }
                      className="bg-[var(--surface-panel)] border border-[var(--border-bezel)] rounded px-2.5 py-1 text-xs font-mono-tech text-[#f1f5f9]"
                    >
                      <option value={0}>Unlimited</option>
                      <option value={3}>3</option>
                      <option value={6}>6</option>
                      <option value={10}>10</option>
                      <option value={20}>20</option>
                    </select>
                  </div>

                  <div className="recessed-well rounded-md px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-[#f1f5f9]">Parallel Threads per File</div>
                      <div className="text-[11px] text-[#667085]">Range chunking speed preset</div>
                    </div>
                    <div className="flex gap-1">
                      {[1, 4, 8, 16].map((t) => {
                        const locked = t > 4 && !isPro;
                        return (
                          <button
                            key={t}
                            onClick={() => (locked ? onOpenPaywall() : onChangeThreadPreset(t))}
                            className={`px-2 py-1 rounded text-xs font-mono-tech border ${
                              threadPreset === t
                                ? "border-[var(--accent-primary)] bg-white/[0.06] text-[#f1f5f9]"
                                : "border-[var(--border-bezel)] text-[#9aa4b2]"
                            }`}
                          >
                            {t}x
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="recessed-well rounded-md px-4 py-3 space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#f1f5f9] font-medium">Bandwidth Limit</span>
                      <span className="font-mono-tech text-[#9aa4b2]">
                        {downloadPrefs.bandwidthLimitMbps === 0
                          ? "Unlimited"
                          : `${downloadPrefs.bandwidthLimitMbps} MB/s`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={downloadPrefs.bandwidthLimitMbps}
                      onChange={(e) =>
                        onUpdateDownloadPrefs({ bandwidthLimitMbps: Number(e.target.value) })
                      }
                      className="w-full"
                      style={{ accentColor: "var(--accent-primary)" }}
                    />
                  </div>

                  <div className="recessed-well rounded-md px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-[#f1f5f9]">Auto-Retry Attempts</div>
                      <div className="text-[11px] text-[#667085]">Exponential backoff recovery</div>
                    </div>
                    <select
                      value={downloadPrefs.autoRetryCount}
                      onChange={(e) =>
                        onUpdateDownloadPrefs({ autoRetryCount: Number(e.target.value) })
                      }
                      className="bg-[var(--surface-panel)] border border-[var(--border-bezel)] rounded px-2.5 py-1 text-xs font-mono-tech text-[#f1f5f9]"
                    >
                      <option value={0}>Off</option>
                      <option value={2}>2 retries</option>
                      <option value={3}>3 retries</option>
                      <option value={5}>5 retries</option>
                      <option value={10}>10 retries</option>
                    </select>
                  </div>

                  <ToggleRow
                    title="Auto-Popup on Link Copy"
                    desc="Open download options immediately when copying or pasting a link"
                    value={autoPopupOnCopy}
                    onToggle={onToggleAutoPopup}
                  />
                  <ToggleRow
                    title="Skip Duplicate Links"
                    desc="Warn instead of re-adding URLs already in queue"
                    value={downloadPrefs.skipDuplicates}
                    onToggle={() =>
                      onUpdateDownloadPrefs({ skipDuplicates: !downloadPrefs.skipDuplicates })
                    }
                  />
                  <ToggleRow
                    title="Auto-Verify SHA-256 Checksum"
                    desc="Verify file integrity on transfer completion"
                    value={downloadPrefs.autoVerifyChecksum}
                    onToggle={() =>
                      onUpdateDownloadPrefs({
                        autoVerifyChecksum: !downloadPrefs.autoVerifyChecksum,
                      })
                    }
                  />
                  <ToggleRow
                    title="Wi-Fi Only Scheduled Sync"
                    desc="Pause scheduled RSS and playlist queues on metered networks"
                    value={downloadPrefs.wifiOnlyScheduled}
                    onToggle={() =>
                      onUpdateDownloadPrefs({
                        wifiOnlyScheduled: !downloadPrefs.wifiOnlyScheduled,
                      })
                    }
                  />
                </div>
              </div>

              {/* Sourcing & Network Setup */}
              <div className="chassis-surface p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[#f1f5f9]">
                      Sourcing, Proxy &amp; Extraction Engine
                    </h2>
                    <p className="mt-0.5 text-xs text-[#9aa4b2]">
                      Fine-tune link resolution, browser TLS impersonation, custom headers, and runtime extractors.
                    </p>
                  </div>
                  <button
                    onClick={() => setShowEngineConsole((v) => !v)}
                    className="machined-button-secondary px-3 py-1.5 rounded-md text-xs font-medium"
                  >
                    {showEngineConsole ? "Hide Engine Manager" : "Manage Extractor Engine"}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <ToggleRow
                    title="Auto-Unwrap Short Links"
                    desc="Resolve redirect hops (youtu.be, lnkd.in, vm.tiktok, t.co) before fetch"
                    value={downloadPrefs.autoUnwrapRedirects}
                    onToggle={() =>
                      onUpdateDownloadPrefs({
                        autoUnwrapRedirects: !downloadPrefs.autoUnwrapRedirects,
                      })
                    }
                  />
                  <ToggleRow
                    title="Browser TLS Impersonation"
                    desc="Use curl-cffi Chrome profile fallback for HTTP 403 responses"
                    value={downloadPrefs.browserImpersonation}
                    onToggle={() =>
                      onUpdateDownloadPrefs({
                        browserImpersonation: !downloadPrefs.browserImpersonation,
                      })
                    }
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#667085] mb-1">
                      HTTP / SOCKS5 Proxy (Optional)
                    </label>
                    <input
                      type="text"
                      value={downloadPrefs.proxyUrl}
                      onChange={(e) => onUpdateDownloadPrefs({ proxyUrl: e.target.value })}
                      placeholder="http://proxy.example.com:8080"
                      className="w-full recessed-well rounded-md px-3 py-2 text-xs font-mono-tech text-[#f1f5f9] placeholder:text-[#667085] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#667085] mb-1">Custom User-Agent</label>
                    <input
                      type="text"
                      value={downloadPrefs.customUserAgent}
                      onChange={(e) => onUpdateDownloadPrefs({ customUserAgent: e.target.value })}
                      className="w-full recessed-well rounded-md px-3 py-2 text-xs font-mono-tech text-[#f1f5f9] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Scheduled RSS & Playlist Feeds */}
                <div className="pt-4 border-t border-[var(--border-bezel)] space-y-2.5">
                  <div className="text-xs font-medium text-[#f1f5f9]">
                    Scheduled RSS &amp; Playlist Sources
                  </div>
                  {scheduledQueues.map((q) => (
                    <div
                      key={q.id}
                      className="recessed-well rounded-md px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#f1f5f9] truncate">{q.title}</div>
                        <div className="text-[11px] font-mono-tech text-[#667085]">
                          {q.scheduleLabel} · Last run: {q.lastRunLabel}
                        </div>
                      </div>
                      <button
                        onClick={() => onToggleScheduledQueue(q.id)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium border whitespace-nowrap ${
                          q.enabled
                            ? "border-[#10b981]/50 bg-[#10b981]/10 text-[#10b981]"
                            : "border-[var(--border-bezel)] text-[#9aa4b2]"
                        }`}
                      >
                        {q.enabled ? "Active" : "Paused"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {showEngineConsole && (
                <SocialEngineView
                  enabled={buildProfile === "direct"}
                  isPro={isPro}
                  engineStatus={engineStatus}
                  onUpdateEngine={onUpdateEngine}
                  onSwitchBuild={onSwitchBuild}
                  onOpenPaywall={onOpenPaywall}
                  onRunProbe={onInspectUrl}
                />
              )}
            </div>
          )}

          {/* 4. CLOUD & STORAGE */}
          {category === "cloud" && (
            <div className="space-y-5">
              <div className="chassis-surface p-6 space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-[#f1f5f9]">Local Storage &amp; Backup</h2>
                  <p className="mt-0.5 text-xs text-[#9aa4b2]">
                    Manage cached metadata, completed queue entries, and saved settings.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <StatBox label="Saved State" value={formatBytes(storageBytes)} />
                  <StatBox label="Bookmarks" value={String(bookmarkCount)} />
                  <StatBox label="Cached Probes" value={String(cacheCount)} />
                  <StatBox label="Completed" value={String(completedCount)} />
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    onClick={onClearCache}
                    className="machined-button-secondary px-4 py-2 rounded-md text-xs font-medium"
                  >
                    Clear Metadata Cache
                  </button>
                  <button
                    onClick={onClearCompleted}
                    className="machined-button-secondary px-4 py-2 rounded-md text-xs font-medium"
                  >
                    Clear Completed Queue
                  </button>
                  <button
                    onClick={handleExportSettings}
                    className="machined-button-secondary px-4 py-2 rounded-md text-xs font-medium"
                  >
                    Export Settings JSON
                  </button>
                </div>

                <div className="pt-4 border-t border-[var(--border-bezel)]">
                  {!confirmReset ? (
                    <button
                      onClick={() => setConfirmReset(true)}
                      className="px-4 py-2 rounded-md text-xs font-medium border border-[#ef4444]/40 bg-[#ef4444]/10 text-[#fca5a5] hover:bg-[#ef4444]/15 inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Defaults</span>
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-[#fca5a5]">
                        Reset themes, bookmarks, preferences, cache, and queue?
                      </span>
                      <button
                        onClick={() => {
                          onResetDefaults();
                          setConfirmReset(false);
                        }}
                        className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[#dc2626] text-white"
                      >
                        Confirm Reset
                      </button>
                      <button
                        onClick={() => setConfirmReset(false)}
                        className="machined-button-secondary px-3 py-1.5 rounded-md text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <CloudRelayView
                isPro={isPro}
                initialUrl=""
                onOpenPaywall={onOpenPaywall}
              />
            </div>
          )}

          {/* 5. REPO UPDATES */}
          {category === "updates" && (
            <div className="space-y-5">
              <div className="chassis-surface p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-[#f1f5f9]">
                      Repository Update Tracker
                    </h2>
                    <p className="mt-0.5 text-xs text-[#9aa4b2]">
                      Track releases and commits from GitHub and automatically preview new updates.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={`https://github.com/${repoConfig.owner}/${repoConfig.repo}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="machined-button-secondary px-3 py-2 rounded-md text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Repo</span>
                    </a>
                    <button
                      disabled={repoLoading}
                      onClick={() => onCheckRepoUpdates(true)}
                      className="machined-button-primary px-4 py-2 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${repoLoading ? "animate-spin" : ""}`} />
                      <span>{repoLoading ? "Checking..." : "Check Now"}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#667085] mb-1">Owner</label>
                    <input
                      type="text"
                      value={repoConfig.owner}
                      onChange={(e) => onUpdateRepoConfig({ owner: e.target.value.trim() })}
                      className="w-full recessed-well rounded-md px-3 py-2 text-xs font-mono-tech text-[#f1f5f9] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#667085] mb-1">Repository</label>
                    <input
                      type="text"
                      value={repoConfig.repo}
                      onChange={(e) => onUpdateRepoConfig({ repo: e.target.value.trim() })}
                      className="w-full recessed-well rounded-md px-3 py-2 text-xs font-mono-tech text-[#f1f5f9] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#667085] mb-1">Tracked Branch</label>
                    <input
                      type="text"
                      value={repoConfig.branch}
                      onChange={(e) => onUpdateRepoConfig({ branch: e.target.value.trim() })}
                      className="w-full recessed-well rounded-md px-3 py-2 text-xs font-mono-tech text-[#f1f5f9] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <ToggleRow
                    title="Auto-Check"
                    desc="Poll repository periodically"
                    value={repoConfig.autoCheck}
                    onToggle={() => onUpdateRepoConfig({ autoCheck: !repoConfig.autoCheck })}
                  />
                  <ToggleRow
                    title="Auto-Preview Updates"
                    desc="Open preview modal on new release"
                    value={repoConfig.autoPreview}
                    onToggle={() => onUpdateRepoConfig({ autoPreview: !repoConfig.autoPreview })}
                  />
                  <select
                    value={repoConfig.checkIntervalMinutes}
                    onChange={(e) =>
                      onUpdateRepoConfig({ checkIntervalMinutes: Number(e.target.value) })
                    }
                    className="recessed-well rounded-md px-3 py-2 text-xs font-mono-tech text-[#f1f5f9] focus:outline-none"
                  >
                    <option value={15}>Every 15 minutes</option>
                    <option value={60}>Every 1 hour</option>
                    <option value={360}>Every 6 hours</option>
                    <option value={1440}>Every 24 hours</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tech text-[#667085] pt-2 border-t border-[var(--border-bezel)]">
                  <span>
                    Installed: {repoConfig.installedVersionLabel}
                    {repoConfig.installedCommitSha ? ` (${repoConfig.installedCommitSha.slice(0, 7)})` : ""}
                  </span>
                  <span>
                    {repoConfig.lastCheckedAt
                      ? `Last checked: ${new Date(repoConfig.lastCheckedAt).toLocaleTimeString()}`
                      : "Not checked yet"}
                  </span>
                </div>
              </div>

              {repoPayload && !repoPayload.ok && (
                <div className="chassis-surface p-5 border-[#f59e0b]/40">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-[#f59e0b] shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <div className="font-semibold text-[#f1f5f9]">
                        Unable to fetch repository updates
                      </div>
                      <p className="mt-1 text-[#fcd34d] leading-relaxed">{repoPayload.error}</p>
                      <p className="mt-1.5 text-[#9aa4b2]">
                        Ensure <span className="font-mono-tech">{repoConfig.owner}/{repoConfig.repo}</span> is public on GitHub and contains at least one commit or release.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {repoPayload && repoPayload.ok && (
                <div className="space-y-4">
                  <div className="chassis-surface p-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-mono-tech">
                        {hasNewRelease || hasNewCommit ? (
                          <span className="text-[#10b981] inline-flex items-center gap-1">
                            <Download className="w-3.5 h-3.5" /> Update available
                          </span>
                        ) : (
                          <span className="text-[#9aa4b2] inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Up to date
                          </span>
                        )}
                        <span className="text-[#475569]">·</span>
                        <span className="text-[#f1f5f9]">{repoPayload.fullName}</span>
                      </div>
                      <p className="mt-1 text-xs text-[#9aa4b2]">{repoPayload.description}</p>
                    </div>
                    <div className="flex items-center gap-4 text-xs font-mono-tech text-[#9aa4b2]">
                      <span>{repoPayload.stars ?? 0} stars</span>
                      <span>{repoPayload.forks ?? 0} forks</span>
                      <span>{repoPayload.openIssues ?? 0} issues</span>
                    </div>
                  </div>

                  {repoPayload.releases && repoPayload.releases.length > 0 && (
                    <div className="chassis-surface p-5">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#f1f5f9] pb-3 border-b border-[var(--border-bezel)]">
                        <Tag className="w-4 h-4 text-[#9aa4b2]" />
                        <span>Releases</span>
                      </div>
                      <div className="mt-2 divide-y divide-[var(--border-subtle)]">
                        {repoPayload.releases.map((rel) => (
                          <div key={rel.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-[#f1f5f9]">
                                {rel.name}{" "}
                                <span className="text-xs font-mono-tech text-[#9aa4b2]">
                                  {rel.tagName}
                                </span>
                              </div>
                              <div className="mt-0.5 text-xs font-mono-tech text-[#667085]">
                                {rel.publishedAt ? new Date(rel.publishedAt).toLocaleDateString() : "Recently"} · {rel.assets.length} asset{rel.assets.length === 1 ? "" : "s"}
                              </div>
                            </div>
                            <button
                              onClick={() =>
                                onPreviewUpdate({
                                  kind: "release",
                                  repoFullName: repoPayload.fullName || `${repoConfig.owner}/${repoConfig.repo}`,
                                  installedVersion: repoConfig.installedVersionLabel,
                                  installedSha: repoConfig.installedCommitSha,
                                  release: rel,
                                })
                              }
                              className="machined-button-secondary px-3 py-1.5 rounded-md text-xs inline-flex items-center gap-1.5"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Preview</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {repoPayload.commits && repoPayload.commits.length > 0 && (
                    <div className="chassis-surface p-5">
                      <div className="flex items-center justify-between pb-3 border-b border-[var(--border-bezel)]">
                        <div className="flex items-center gap-2 text-sm font-semibold text-[#f1f5f9]">
                          <GitCommit className="w-4 h-4 text-[#9aa4b2]" />
                          <span>Recent Commits ({repoPayload.activeBranch})</span>
                        </div>
                        <span className="text-xs font-mono-tech text-[#667085]">
                          {repoPayload.commits.length} shown
                        </span>
                      </div>
                      <div className="mt-2 divide-y divide-[var(--border-subtle)]">
                        {repoPayload.commits.map((c) => (
                          <div key={c.sha} className="py-2.5 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-[#f1f5f9] truncate">{c.message}</div>
                              <div className="mt-0.5 text-[11px] font-mono-tech text-[#667085]">
                                {c.shortSha} · {c.authorName} · {c.date ? new Date(c.date).toLocaleDateString() : ""}
                              </div>
                            </div>
                            <button
                              onClick={() =>
                                onPreviewUpdate({
                                  kind: "commit",
                                  repoFullName: repoPayload.fullName || `${repoConfig.owner}/${repoConfig.repo}`,
                                  installedVersion: repoConfig.installedVersionLabel,
                                  installedSha: repoConfig.installedCommitSha,
                                  commit: c,
                                })
                              }
                              className="machined-button-secondary px-2.5 py-1 rounded text-[11px] inline-flex items-center gap-1 shrink-0"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Preview</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 6. ABOUT (All capability & usage details live cleanly here) */}
          {category === "about" && (
            <div className="space-y-5">
              <div className="chassis-surface p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#f1f5f9]">
                      ChronicTube
                    </h2>
                    <p className="mt-1 text-sm text-[#9aa4b2] max-w-2xl leading-relaxed">
                      A fast, privacy-respecting media discovery, downloader, player, and local archive workspace built for unlimited public websites and direct files.
                    </p>
                  </div>
                  <span className="text-xs font-mono-tech text-[#667085]">
                    {repoConfig.installedVersionLabel}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-bezel)] text-xs">
                  <div className="recessed-well rounded-md p-4 space-y-1.5">
                    <div className="font-semibold text-[#f1f5f9]">Unlimited Downloads &amp; Sources</div>
                    <p className="text-[#9aa4b2] leading-relaxed">
                      Supports unlimited bookmarked websites, direct HTTP/HTTPS files, YouTube, LinkedIn, TikTok, Vimeo, Instagram, X, Reddit, SoundCloud, Twitch, GitHub releases, Internet Archive, RSS/podcast feeds, and universal public web media.
                    </p>
                  </div>
                  <div className="recessed-well rounded-md p-4 space-y-1.5">
                    <div className="font-semibold text-[#f1f5f9]">Fast Multi-Threaded Engine</div>
                    <p className="text-[#9aa4b2] leading-relaxed">
                      Single-stream routing for small files under 20 MB, parallel byte-range chunking (4–16 threads) for larger assets, pause/resume from offsets, exponential backoff recovery, and automatic SHA-256 checksum verification.
                    </p>
                  </div>
                  <div className="recessed-well rounded-md p-4 space-y-1.5">
                    <div className="font-semibold text-[#f1f5f9]">Built-in Player &amp; AI Organizer</div>
                    <p className="text-[#9aa4b2] leading-relaxed">
                      Play YouTube search results and direct video/audio streams with speed and loop controls. Organize unlocked library items with Gemini AI into Lectures, Music, Tutorials, or Documents with tags and summaries.
                    </p>
                  </div>
                  <div className="recessed-well rounded-md p-4 space-y-1.5">
                    <div className="font-semibold text-[#f1f5f9]">Privacy, Vault &amp; SSRF Protection</div>
                    <p className="text-[#9aa4b2] leading-relaxed">
                      PIN-protected Vault items (with optional decoy PIN) are never sent to cloud AI models. Server probes and cloud relays block private IP ranges, loopback hosts, and non-HTTP schemes.
                    </p>
                  </div>
                </div>

                {/* Build Profile & Compliance */}
                <div className="pt-4 border-t border-[var(--border-bezel)] flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-2.5 text-xs text-[#9aa4b2] max-w-lg">
                    <ShieldCheck className="w-4 h-4 text-[#10b981] shrink-0 mt-0.5" />
                    <span>
                      Distribution Profile:{" "}
                      <strong className="text-[#f1f5f9]">
                        {buildProfile === "direct" ? "Direct Build" : "Store Build"}
                      </strong>
                      . Store build limits sources to direct HTTP, RSS/podcasts, and cloud shares for app store compliance. Use only for content you own or have permission to save.
                    </span>
                  </div>

                  <div className="recessed-well rounded-md p-1 flex gap-1">
                    {(["direct", "store"] as const).map((p) => (
                      <button
                        key={p}
                        onClick={() => onSwitchBuild(p)}
                        className={`px-3 py-1 rounded text-xs font-medium capitalize ${
                          buildProfile === p
                            ? "bg-[#232b3b] text-[#f1f5f9]"
                            : "text-[#667085] hover:text-[#f1f5f9]"
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-[var(--border-bezel)] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#9aa4b2]">
                    <a
                      href={`https://github.com/${repoConfig.owner}/${repoConfig.repo}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:text-[#f1f5f9]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>github.com/{repoConfig.owner}/{repoConfig.repo}</span>
                    </a>
                    <span className="text-[#475569]">·</span>
                    <button
                      onClick={onOpenPaywall}
                      className="hover:text-[#f1f5f9]"
                    >
                      Plans &amp; Pro License
                    </button>
                  </div>

                  <button
                    onClick={() => setShowBlueprint((v) => !v)}
                    className="machined-button-secondary px-3 py-1.5 rounded-md text-xs font-medium"
                  >
                    {showBlueprint ? "Hide Technical Notes" : "View Technical Notes"}
                  </button>
                </div>
              </div>

              {showBlueprint && <BlueprintView />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  title,
  desc,
  value,
  onToggle,
}: {
  title: string;
  desc: string;
  value: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="recessed-well rounded-md px-4 py-3 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-xs font-medium text-[#f1f5f9]">{title}</div>
        <div className="text-[11px] text-[#667085]">{desc}</div>
      </div>
      <button
        onClick={onToggle}
        className={`px-3 py-1 rounded text-xs font-medium border shrink-0 ${
          value
            ? "border-[#10b981]/50 bg-[#10b981]/10 text-[#10b981]"
            : "border-[var(--border-bezel)] text-[#9aa4b2]"
        }`}
      >
        {value ? "On" : "Off"}
      </button>
    </div>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="recessed-well rounded-md p-3.5">
      <div className="text-xs text-[#667085]">{label}</div>
      <div className="mt-1 text-lg font-semibold font-mono-tech text-[#f1f5f9]">{value}</div>
    </div>
  );
}
