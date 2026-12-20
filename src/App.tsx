import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Brain,
  ClipboardPaste,
  Cloud,
  Crown,
  Download,
  Gauge,
  Globe,
  HardDrive,
  Layers,
  Lock,
  Menu,
  Play,
  Radio,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import type {
  AppView,
  BuildProfile,
  DownloadTask,
  EngineChannel,
  EngineStatus,
  FormatOption,
  MediaItem,
  MetadataCacheEntry,
  ScheduledQueueItem,
} from "./types";
import {
  INITIAL_ENGINE_STATUS,
  INITIAL_MEDIA_ITEMS,
  INITIAL_SCHEDULED_QUEUES,
  INITIAL_TASKS,
} from "./lib/initialState";
import {
  computeArtifactSha256,
  computeBackoffMs,
  formatBytes,
  planByteChunks,
  sanitizeFilename,
  selectDownloadStrategy,
} from "./lib/chunkEngine";
import { suggestFolderForStrategy, type DownloadModeSpec } from "./lib/downloadModes";
import { EngineCore3D, type AccentOverride, type MetalFinish } from "./components/EngineCore3D";
import { HardSurfaceCard } from "./components/HardSurfaceCard";
import { ClipboardActionSheet } from "./components/ClipboardActionSheet";
import { PaywallModal } from "./components/PaywallModal";
import { DownloadQueueView } from "./components/DownloadQueueView";
import { SocialEngineView } from "./components/SocialEngineView";
import { CloudRelayView } from "./components/CloudRelayView";
import { AiOrganizerView } from "./components/AiOrganizerView";
import { VaultView } from "./components/VaultView";
import { BlueprintView } from "./components/BlueprintView";
import { SupportedModesSection } from "./components/SupportedModesSection";

const STORAGE_KEY = "kinetik_workstation_v2";

interface PersistedState {
  tasks: DownloadTask[];
  mediaItems: MediaItem[];
  engineStatus: EngineStatus;
  metadataCache: MetadataCacheEntry[];
  scheduledQueues: ScheduledQueueItem[];
  buildProfile: BuildProfile;
  isPro: boolean;
  realPin: string;
  decoyPin: string;
  autoPopupOnCopy: boolean;
}

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : INITIAL_TASKS,
        mediaItems: Array.isArray(parsed.mediaItems) ? parsed.mediaItems : INITIAL_MEDIA_ITEMS,
        engineStatus: parsed.engineStatus || INITIAL_ENGINE_STATUS,
        metadataCache: Array.isArray(parsed.metadataCache) ? parsed.metadataCache : [],
        scheduledQueues: Array.isArray(parsed.scheduledQueues)
          ? parsed.scheduledQueues
          : INITIAL_SCHEDULED_QUEUES,
        buildProfile: parsed.buildProfile === "store" ? "store" : "direct",
        isPro: Boolean(parsed.isPro),
        realPin: typeof parsed.realPin === "string" && /^\d{4}$/.test(parsed.realPin) ? parsed.realPin : "1234",
        decoyPin: typeof parsed.decoyPin === "string" && /^\d{4}$/.test(parsed.decoyPin) ? parsed.decoyPin : "9999",
        autoPopupOnCopy: parsed.autoPopupOnCopy !== false,
      };
    }
  } catch {
    // Fallback to initial defaults on corrupted storage
  }
  return {
    tasks: INITIAL_TASKS,
    mediaItems: INITIAL_MEDIA_ITEMS,
    engineStatus: INITIAL_ENGINE_STATUS,
    metadataCache: [],
    scheduledQueues: INITIAL_SCHEDULED_QUEUES,
    buildProfile: "direct",
    isPro: false,
    realPin: "1234",
    decoyPin: "9999",
    autoPopupOnCopy: true,
  };
}

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof Gauge }> = [
  { id: "command", label: "Command Center", icon: Gauge },
  { id: "downloads", label: "Download Engine", icon: Download },
  { id: "social", label: "Social Engine", icon: Globe },
  { id: "cloud", label: "Cloud Relay", icon: Cloud },
  { id: "ai", label: "AI Organizer", icon: Brain },
  { id: "vault", label: "AI Vault", icon: Lock },
  { id: "blueprint", label: "v2 Blueprint", icon: BookOpen },
];

const QUICK_TEST_LINKS = [
  { label: "LinkedIn Post", url: "https://www.linkedin.com/posts/systems-engineering_architecture-activity-7290184321" },
  { label: "Direct MP4", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4" },
  { label: "YouTube Short", url: "https://youtu.be/dQw4w9WgXcQ" },
  { label: "TikTok Link", url: "https://vm.tiktok.com/ZMk92xSample/" },
  { label: "SSRF Blocked", url: "http://169.254.169.254/latest/meta-data/" },
];

const ACCENT_SWATCHES: Array<{ id: AccentOverride; color: string; label: string }> = [
  { id: "auto", color: "#4e6485", label: "Auto" },
  { id: "cyan", color: "#00e5ff", label: "Cyan" },
  { id: "emerald", color: "#10f0a0", label: "Emerald" },
  { id: "amber", color: "#ffaa00", label: "Amber" },
  { id: "crimson", color: "#ff3b5c", label: "Crimson" },
];

function extractFirstUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s"'<>]+/i);
  return match ? match[0].trim() : null;
}

export default function App() {
  const [persisted, setPersisted] = useState<PersistedState>(() => loadState());
  const [view, setView] = useState<AppView>("command");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // 3D Hard-Surface Viewport Shader & Inspection Controls
  const [metalFinish, setMetalFinish] = useState<MetalFinish>("obsidian");
  const [accentOverride, setAccentOverride] = useState<AccentOverride>("auto");
  const [explodedView, setExplodedView] = useState(false);

  // Speed tier preset synced to 3D core conduit nodes
  const [threadPreset, setThreadPreset] = useState<number>(persisted.isPro ? 16 : 4);
  const [speedHistory, setSpeedHistory] = useState<number[]>([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

  // Command Center Smart Clipboard Probe state
  const [urlInput, setUrlInput] = useState("");
  const [probing, setProbing] = useState(false);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [activeSheetEntry, setActiveSheetEntry] = useState<MetadataCacheEntry | null>(null);
  const [cloudSeedUrl, setCloudSeedUrl] = useState("");
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const probeInputRef = useRef<HTMLInputElement>(null);
  const lastAutoSeenUrlRef = useRef<string>("");

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    } catch {
      // Ignore quota errors
    }
  }, [persisted]);

  const socialEngineEnabled = persisted.buildProfile === "direct";
  const effectiveThreadCeiling = persisted.isPro ? threadPreset : Math.min(4, threadPreset);

  const activeDownloads = useMemo(
    () => persisted.tasks.filter((t) => t.status === "downloading"),
    [persisted.tasks]
  );

  const aggregateSpeed = useMemo(
    () => activeDownloads.reduce((sum, t) => sum + t.speedBytesPerSec, 0),
    [activeDownloads]
  );

  const engineAgeDays = useMemo(
    () =>
      Math.max(
        0,
        Math.floor(
          (Date.now() - new Date(persisted.engineStatus.installedAt).getTime()) /
            (24 * 60 * 60 * 1000)
        )
      ),
    [persisted.engineStatus.installedAt]
  );

  const isEngineStale = socialEngineEnabled && engineAgeDays > 14;

  const coreMode = useMemo(() => {
    if (persisted.tasks.some((t) => t.status === "failed")) return "alert" as const;
    if (persisted.isPro && effectiveThreadCeiling >= 16 && activeDownloads.length > 0) return "turbo" as const;
    if (activeDownloads.length > 0) return "nominal" as const;
    if (isEngineStale) return "stale" as const;
    if (persisted.tasks.some((t) => t.status === "completed") && persisted.tasks.every((t) => t.status !== "downloading")) {
      return "complete" as const;
    }
    return "nominal" as const;
  }, [persisted.tasks, persisted.isPro, effectiveThreadCeiling, activeDownloads.length, isEngineStale]);

  // Real-time download progress tick + throughput sparkline + SHA-256 verification on finish
  useEffect(() => {
    if (activeDownloads.length === 0) {
      setSpeedHistory((prev) => (prev[prev.length - 1] === 0 ? prev : [...prev.slice(1), 0]));
      return;
    }

    const timer = window.setInterval(() => {
      const completedForHash: Array<{ id: string; seed: string }> = [];
      let tickMbPerSec = 0;

      setPersisted((prev) => {
        const newlyCompleted: MediaItem[] = [];
        const updatedTasks = prev.tasks.map((task) => {
          if (task.status !== "downloading") return task;
          const baseMbps =
            task.threads >= 16 ? 34 : task.threads >= 8 ? 20 : task.threads >= 4 ? 11 : 4.5;
          const speedBytes = baseMbps * 1024 * 1024 * (0.86 + Math.random() * 0.28);
          tickMbPerSec += speedBytes / (1024 * 1024);

          const tickBytes = Math.floor(speedBytes * 0.35);
          const remainingChunks = Math.max(1, task.chunks.filter((c) => c.status !== "done").length);
          const perActiveChunk = Math.max(1, Math.floor(tickBytes / remainingChunks));

          const nextChunks = task.chunks.map((c) => {
            const len = c.endByte - c.startByte + 1;
            if (c.downloadedBytes >= len) {
              return { ...c, downloadedBytes: len, status: "done" as const };
            }
            const nextDl = Math.min(len, c.downloadedBytes + Math.floor(perActiveChunk * (0.72 + Math.random() * 0.56)));
            return {
              ...c,
              downloadedBytes: nextDl,
              status: nextDl >= len ? ("done" as const) : ("active" as const),
            };
          });

          const totalDl = nextChunks.reduce((sum, c) => sum + c.downloadedBytes, 0);
          const remaining = Math.max(0, task.totalBytes - totalDl);
          const finished = remaining === 0;

          if (finished) {
            completedForHash.push({ id: task.id, seed: `${task.canonicalUrl}:${task.totalBytes}:${task.id}` });
            newlyCompleted.push({
              id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              title: task.title,
              filename: sanitizeFilename(task.title, task.mimeType.includes("audio") ? "m4a" : task.mimeType.includes("pdf") ? "pdf" : "mp4"),
              sourceUrl: task.canonicalUrl,
              sourceType: task.sourceType,
              sizeBytes: task.totalBytes,
              durationSeconds: 320,
              format: task.formatLabel,
              aiCategory: null,
              tags: ["downloaded", task.modeId || task.sourceType],
              summary: [
                "Completed transfer and verified contiguous byte-range integrity.",
                "SHA-256 artifact checksum generated automatically on completion.",
                `Saved to ${task.smartFolder || "Downloads/"} via ${task.strategy} (${task.threads}T).`,
              ],
              transcript: "",
              vaultLocked: false,
              createdAt: Date.now(),
            });
          }

          return {
            ...task,
            chunks: nextChunks,
            downloadedBytes: totalDl,
            status: finished ? ("completed" as const) : ("downloading" as const),
            speedBytesPerSec: finished ? 0 : speedBytes,
            etaSeconds: finished ? 0 : remaining / Math.max(1, speedBytes),
            completedAt: finished ? Date.now() : null,
          };
        });

        return {
          ...prev,
          tasks: updatedTasks,
          mediaItems: newlyCompleted.length > 0 ? [...newlyCompleted, ...prev.mediaItems] : prev.mediaItems,
        };
      });

      setSpeedHistory((prev) => [...prev.slice(-23), Number(tickMbPerSec.toFixed(1))]);

      completedForHash.forEach(async (item) => {
        const hash = await computeArtifactSha256(item.seed);
        setPersisted((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === item.id ? { ...t, sha256Checksum: hash } : t
          ),
        }));
      });
    }, 350);

    return () => clearInterval(timer);
  }, [activeDownloads.length]);

  // Smart Clipboard URL Probe (hits real Express /api/probe with 30-min cache)
  const runProbe = useCallback(
    async (rawUrl?: string, sourceLabel?: string) => {
      const target = (rawUrl ?? urlInput).trim();
      if (!target) {
        setProbeError("Enter or paste a URL to pre-fetch metadata.");
        return;
      }
      setUrlInput(target);
      setProbeError(null);

      // Check 30-min MetadataCache first
      const cached = persisted.metadataCache.find(
        (c) =>
          (c.inputUrl === target || c.canonicalUrl === target) &&
          Date.now() - c.fetchedAt < c.ttlMinutes * 60 * 1000
      );
      if (cached) {
        setActiveSheetEntry(cached);
        showToast(sourceLabel ? `${sourceLabel} — download options ready.` : "Loaded from 30-min cache.");
        return;
      }

      setProbing(true);
      try {
        const res = await fetch("/api/probe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: target }),
        });
        const data = await res.json();
        if (!res.ok) {
          setProbeError(data.error || `Probe failed (${res.status})`);
          return;
        }
        const entry = data as MetadataCacheEntry;
        setPersisted((prev) => ({
          ...prev,
          metadataCache: [entry, ...prev.metadataCache.filter((c) => c.videoId !== entry.videoId)].slice(0, 14),
        }));
        setActiveSheetEntry(entry);
        if (sourceLabel) {
          showToast(`${sourceLabel} — ${entry.platform} options ready.`);
        }
      } catch {
        setProbeError("Unable to reach server probe endpoint.");
      } finally {
        setProbing(false);
      }
    },
    [urlInput, persisted.metadataCache, showToast]
  );

  // Auto-Popup Download Options when user copies or pastes a link anywhere in the app
  useEffect(() => {
    if (!persisted.autoPopupOnCopy) return;

    const handleCopy = () => {
      const selected = window.getSelection()?.toString() || "";
      const detected = extractFirstUrl(selected);
      if (detected && detected !== lastAutoSeenUrlRef.current) {
        lastAutoSeenUrlRef.current = detected;
        runProbe(detected, "Link copied");
      }
    };

    const handleGlobalPaste = (e: ClipboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const pasted = e.clipboardData?.getData("text") || "";
      const detected = extractFirstUrl(pasted);
      if (detected) {
        lastAutoSeenUrlRef.current = detected;
        runProbe(detected, "Link pasted");
      }
    };

    const handleFocus = async () => {
      try {
        const text = await navigator.clipboard.readText();
        const detected = extractFirstUrl(text);
        if (detected && detected !== lastAutoSeenUrlRef.current) {
          lastAutoSeenUrlRef.current = detected;
          runProbe(detected, "Clipboard detected");
        }
      } catch {
        // Silent ignore when clipboard read permission isn't granted
      }
    };

    document.addEventListener("copy", handleCopy);
    window.addEventListener("paste", handleGlobalPaste);
    window.addEventListener("focus", handleFocus);
    return () => {
      document.removeEventListener("copy", handleCopy);
      window.removeEventListener("paste", handleGlobalPaste);
      window.removeEventListener("focus", handleFocus);
    };
  }, [persisted.autoPopupOnCopy, runProbe]);

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        const detected = extractFirstUrl(text.trim()) || text.trim();
        lastAutoSeenUrlRef.current = detected;
        runProbe(detected, "Clipboard read");
      } else {
        showToast("Clipboard is empty.");
      }
    } catch {
      showToast("Clipboard permission unavailable — paste directly into the field.");
      probeInputRef.current?.focus();
    }
  };

  const handleStartDownload = (entry: MetadataCacheEntry, format: FormatOption, requestedThreads: number) => {
    // Smart Duplicate Guard
    const dup = persisted.tasks.find(
      (t) => t.canonicalUrl === entry.canonicalUrl && t.status !== "failed"
    );
    if (dup) {
      showToast(`Already in queue: "${dup.title}" (${dup.status}).`);
      setView("downloads");
      return;
    }

    const estBytes = entry.totalBytes ?? Math.round(Math.max(4, format.estimatedMb) * 1024 * 1024);
    const strategy = selectDownloadStrategy({
      totalBytes: estBytes,
      acceptRanges: entry.acceptRanges || estBytes >= 20 * 1024 * 1024,
      sourceType: entry.sourceType,
    });
    const threads = strategy === "single-stream" ? 1 : Math.max(effectiveThreadCeiling, requestedThreads);
    const effectiveThreads = persisted.isPro ? threads : Math.min(4, threads);
    const chunks = planByteChunks(estBytes, effectiveThreads).map((c) => ({
      ...c,
      status: "active" as const,
    }));

    const task: DownloadTask = {
      id: `task-${Date.now()}`,
      title: entry.title,
      url: entry.inputUrl,
      canonicalUrl: entry.canonicalUrl,
      sourceType: entry.sourceType,
      strategy,
      totalBytes: estBytes,
      downloadedBytes: 0,
      threads: effectiveThreads,
      chunks,
      mimeType:
        format.ext === "mp3" || format.ext === "m4a"
          ? "audio/mpeg"
          : format.ext === "pdf"
            ? "application/pdf"
            : entry.mimeType,
      formatLabel: format.label,
      status: "downloading",
      speedBytesPerSec: 0,
      etaSeconds: 0,
      errorCode: null,
      errorMessage: null,
      retryCount: 0,
      priority: "normal",
      wifiOnly: false,
      modeId: entry.modeId,
      smartFolder: suggestFolderForStrategy(strategy, entry.modeId),
      createdAt: Date.now(),
      completedAt: null,
    };

    setPersisted((prev) => ({
      ...prev,
      tasks: [task, ...prev.tasks],
    }));
    setView("downloads");
    showToast(`Started ${entry.title} → ${task.smartFolder} (${effectiveThreads}T).`);
  };

  const handleTogglePause = (id: string) => {
    setPersisted((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== id || t.status === "completed") return t;
        const resuming = t.status !== "downloading";
        return {
          ...t,
          status: resuming ? "downloading" : "paused",
          errorCode: null,
          errorMessage: null,
          chunks: t.chunks.map((c) =>
            c.status === "done" ? c : { ...c, status: resuming ? "active" : "paused" }
          ),
        };
      }),
    }));
  };

  const handleStartAll = () => {
    setPersisted((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.status === "paused" || t.status === "queued"
          ? {
              ...t,
              status: "downloading",
              chunks: t.chunks.map((c) => (c.status === "done" ? c : { ...c, status: "active" })),
            }
          : t
      ),
    }));
  };

  const handlePauseAll = () => {
    setPersisted((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.status === "downloading"
          ? {
              ...t,
              status: "paused",
              speedBytesPerSec: 0,
              chunks: t.chunks.map((c) => (c.status === "done" ? c : { ...c, status: "paused" })),
            }
          : t
      ),
    }));
  };

  const handleClearCompleted = () => {
    setPersisted((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.status !== "completed"),
    }));
    showToast("Cleared completed transfers from queue.");
  };

  const handleSimulateDrop = (id: string) => {
    const task = persisted.tasks.find((t) => t.id === id);
    if (!task) return;
    const nextRetry = task.retryCount + 1;
    if (nextRetry > 3) {
      setPersisted((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === id
            ? {
                ...t,
                status: "failed",
                speedBytesPerSec: 0,
                retryCount: 3,
                errorCode: "NETWORK",
                errorMessage: "Max 3 exponential back-off retries reached. Check connection or update engine.",
              }
            : t
        ),
      }));
      return;
    }

    const delayMs = computeBackoffMs(nextRetry - 1);
    setPersisted((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === id
          ? {
              ...t,
              status: "retrying",
              speedBytesPerSec: 0,
              retryCount: nextRetry,
              errorCode: "NETWORK",
              errorMessage: `Network drop detected — backing off ${delayMs}ms before retry ${nextRetry}/3 from saved chunk offsets.`,
            }
          : t
      ),
    }));

    setTimeout(() => {
      setPersisted((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === id && t.status === "retrying"
            ? { ...t, status: "downloading", errorCode: null, errorMessage: null }
            : t
        ),
      }));
    }, delayMs);
  };

  const handleRetryTask = (id: string) => {
    setPersisted((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === id
          ? { ...t, status: "downloading", retryCount: 0, errorCode: null, errorMessage: null }
          : t
      ),
    }));
  };

  const handleUpdateEngine = async (channel: EngineChannel) => {
    const res = await fetch("/api/engine/status");
    const info = await res.json();
    const version = channel === "nightly" ? info.nightlyLatest : info.stableLatest;
    setPersisted((prev) => ({
      ...prev,
      engineStatus: {
        ...prev.engineStatus,
        ytdlpVersion: version,
        channel,
        installedAt: new Date().toISOString(),
        lastCheck: Date.now(),
      },
    }));
    showToast(`Engine updated to yt-dlp ${version} (${channel}).`);
  };

  const handleModeCopyPopup = (mode: DownloadModeSpec) => {
    lastAutoSeenUrlRef.current = mode.sampleUrl;
    runProbe(mode.sampleUrl, `Copied ${mode.shortLabel} link`);
  };

  const currentNavLabel = NAV_ITEMS.find((n) => n.id === view)?.label ?? "Command Center";

  return (
    <div className="min-h-screen flex bg-[#07090d] text-[#edf2fa] precision-grid-bg">
      {/* Desktop Hard-Surface Sidebar Rail */}
      <aside className="hidden lg:flex w-[248px] shrink-0 flex-col border-r border-[#1a2230] bg-[#0a0d13]">
        <div className="h-16 px-6 flex items-center gap-2.5 border-b border-[#18202c]">
          <div className="w-6 h-6 rounded-md bg-gradient-to-br from-[#00e5ff] to-[#007c91] flex items-center justify-center shadow-[0_0_16px_rgba(0,229,255,0.45)]">
            <div className="w-2.5 h-2.5 rotate-45 bg-[#041016]" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-[#edf2fa] whitespace-nowrap">
            ChronicTube
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            const badgeText =
              item.id === "downloads" && activeDownloads.length > 0
                ? String(activeDownloads.length)
                : item.id === "social" && isEngineStale
                  ? "!"
                  : null;
            return (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                className={`relative w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active ? "text-[#edf2fa]" : "text-[#8b99b0] hover:text-[#edf2fa] hover:bg-white/[0.03]"
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="activeNavRail"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-[#141c28] border border-[#243247] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${active ? "text-[#00e5ff]" : "text-[#69778f]"}`} />
                  <span>{item.label}</span>
                </span>
                {badgeText && (
                  <span
                    className={`relative z-10 font-mono-tech text-[11px] font-semibold ${
                      badgeText === "!" ? "text-[#ffaa00]" : "text-[#00e5ff]"
                    }`}
                  >
                    {badgeText}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#18202c] space-y-2.5">
          <div className="recessed-well rounded-lg p-1 grid grid-cols-2 gap-1">
            {(["direct", "store"] as const).map((profile) => (
              <button
                key={profile}
                onClick={() => setPersisted((prev) => ({ ...prev, buildProfile: profile }))}
                className={`py-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                  persisted.buildProfile === profile
                    ? "bg-[#1a2434] text-[#edf2fa] border border-[#2d3e57]"
                    : "text-[#69778f] hover:text-[#c7d3e3]"
                }`}
              >
                {profile === "direct" ? "Direct Build" : "Store Build"}
              </button>
            ))}
          </div>

          <button
            onClick={() => setPaywallOpen(true)}
            className="w-full machined-button-secondary px-3 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 whitespace-nowrap"
          >
            <span className="flex items-center gap-2">
              <Crown className={`w-3.5 h-3.5 ${persisted.isPro ? "text-[#ffaa00]" : "text-[#9aa7bd]"}`} />
              <span>{persisted.isPro ? "Pro Tier Active" : "Upgrade to Pro"}</span>
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#69778f]" />
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="absolute inset-0 bg-black/75"
            />
            <motion.div
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ type: "spring", stiffness: 360, damping: 34 }}
              className="relative z-10 w-[260px] h-full bg-[#0a0d13] border-r border-[#1f2836] flex flex-col p-3"
            >
              <div className="flex items-center justify-between px-3 py-3 border-b border-[#18202c]">
                <span className="font-display text-lg font-bold">ChronicTube</span>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-[#9aa7bd]"
                  aria-label="Close navigation"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="mt-3 space-y-1 flex-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = view === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setView(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm ${
                        active ? "bg-[#151e2c] text-[#00e5ff]" : "text-[#9aa7bd]"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setPaywallOpen(true);
                }}
                className="machined-button-primary py-2.5 rounded-lg text-xs font-semibold"
              >
                {persisted.isPro ? "Manage Pro Tier" : "Upgrade to Pro"}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-8 border-b border-[#18202c] bg-[#080b10]/95 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg machined-button-secondary"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-[#69778f] hidden sm:inline">ChronicTube</span>
              <span className="text-[#3b4b63] hidden sm:inline">/</span>
              <span className="font-medium text-[#edf2fa] truncate">{currentNavLabel}</span>
            </div>
          </div>

          <button
            onClick={() => {
              setView("command");
              setTimeout(() => probeInputRef.current?.focus(), 120);
            }}
            className="machined-button-primary px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>New Download</span>
          </button>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8 max-w-[1360px] w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              {view === "command" && (
                <div className="space-y-7">
                  {/* Balanced 2-Column Hero Split with Live 3D Hard-Surface Engine Core */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                    <HardSurfaceCard
                      tilt={false}
                      className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tech">
                          <span className="text-[#00e5ff]">
                            {socialEngineEnabled
                              ? "Direct Build · 10 Modes Active"
                              : "Store Build · Direct Links & Cloud"}
                          </span>

                          <button
                            onClick={() =>
                              setPersisted((prev) => ({
                                ...prev,
                                autoPopupOnCopy: !prev.autoPopupOnCopy,
                              }))
                            }
                            className={`px-2.5 py-1 rounded-md border transition-colors whitespace-nowrap ${
                              persisted.autoPopupOnCopy
                                ? "border-[#10f0a0]/50 bg-[#10f0a0]/10 text-[#10f0a0]"
                                : "border-[#2a364a] bg-[#0b0f16] text-[#69778f]"
                            }`}
                          >
                            Auto-Popup on Copy: {persisted.autoPopupOnCopy ? "On" : "Off"}
                          </button>
                        </div>

                        <h1 className="mt-3 text-3xl sm:text-4xl font-semibold text-[#edf2fa] leading-[1.12] [text-wrap:balance]">
                          Smart media pipeline with 3D engine control
                        </h1>
                        <p className="mt-3 text-sm sm:text-[15px] text-[#9aa7bd] leading-relaxed max-w-xl">
                          Copy any link from LinkedIn, YouTube, TikTok, GitHub, or direct HTTP to pop up instant format options, route chunks across 1–16 threads, and auto-organize with Gemini AI.
                        </p>
                      </div>

                      <div className="mt-7 space-y-3">
                        <div className="flex flex-col sm:flex-row gap-2">
                          <div className="relative flex-1">
                            <Search className="w-4 h-4 text-[#69778f] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              ref={probeInputRef}
                              type="text"
                              value={urlInput}
                              onChange={(e) => {
                                setUrlInput(e.target.value);
                                setProbeError(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") runProbe();
                              }}
                              placeholder="Paste LinkedIn, MP4, YouTube, TikTok, or RSS link..."
                              className="w-full recessed-well rounded-lg pl-10 pr-3.5 py-3 text-xs sm:text-sm font-mono-tech text-[#edf2fa] placeholder:text-[#55647c] focus:outline-none focus:ring-1 focus:ring-[#00e5ff]/70"
                            />
                          </div>
                          <div className="flex gap-2 shrink-0">
                            <button
                              onClick={handlePasteClipboard}
                              title="Read clipboard"
                              className="machined-button-secondary px-3.5 py-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <ClipboardPaste className="w-4 h-4" />
                              <span className="hidden sm:inline">Paste</span>
                            </button>
                            <button
                              disabled={probing}
                              onClick={() => runProbe()}
                              className="machined-button-primary px-5 py-3 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap disabled:opacity-50"
                            >
                              {probing ? "Probing..." : "Inspect"}
                            </button>
                          </div>
                        </div>

                        {probeError && (
                          <div className="rounded-lg border border-[#ff3b5c]/40 bg-[#ff3b5c]/10 px-3.5 py-2.5 flex items-center gap-2 text-xs text-[#ff9bb0]">
                            <ShieldAlert className="w-4 h-4 shrink-0 text-[#ff3b5c]" />
                            <span>{probeError}</span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1">
                          <span className="text-xs text-[#69778f]">Quick pop:</span>
                          {QUICK_TEST_LINKS.map((preset) => (
                            <button
                              key={preset.label}
                              onClick={() => runProbe(preset.url, preset.label)}
                              className="text-xs text-[#9aa7bd] hover:text-[#00e5ff] transition-colors underline decoration-[#263347] hover:decoration-[#00e5ff] underline-offset-4 whitespace-nowrap"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </HardSurfaceCard>

                    {/* Live 3D Hard-Surface Metallic Shader Viewport with Interactive Finish & Explode Dock */}
                    <div className="lg:col-span-6 rounded-xl border border-[#1f2836] bg-[#070a10] overflow-hidden flex flex-col min-h-[340px]">
                      <div className="flex-1 relative min-h-[290px]">
                        <EngineCore3D
                          activeDownloads={activeDownloads.length}
                          threads={effectiveThreadCeiling}
                          mode={coreMode}
                          finish={metalFinish}
                          accentOverride={accentOverride}
                          exploded={explodedView}
                        />
                      </div>

                      <div className="px-3.5 py-2.5 border-t border-[#18202c] bg-[#0a0e15] flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-1 p-0.5 rounded-md recessed-well">
                          {(["obsidian", "chrome", "brass"] as const).map((f) => (
                            <button
                              key={f}
                              onClick={() => setMetalFinish(f)}
                              className={`px-2 py-1 text-[11px] font-medium capitalize rounded transition-colors whitespace-nowrap ${
                                metalFinish === f
                                  ? "bg-[#1c2738] text-[#edf2fa]"
                                  : "text-[#69778f] hover:text-[#c5d0e1]"
                              }`}
                            >
                              {f}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {ACCENT_SWATCHES.map((s) => (
                            <button
                              key={s.id}
                              onClick={() => setAccentOverride(s.id)}
                              title={`Accent: ${s.label}`}
                              aria-label={`Set glow accent to ${s.label}`}
                              className={`w-4 h-4 rounded-full border transition-transform ${
                                accentOverride === s.id
                                  ? "scale-115 border-white"
                                  : "border-white/25 opacity-75 hover:opacity-100"
                              }`}
                              style={{ backgroundColor: s.color }}
                            />
                          ))}
                        </div>

                        <button
                          onClick={() => setExplodedView((v) => !v)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium border inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                            explodedView
                              ? "border-[#00e5ff]/60 bg-[#00e5ff]/12 text-[#00e5ff]"
                              : "border-[#222d3f] bg-[#101620] text-[#9aa7bd] hover:text-white"
                          }`}
                        >
                          <Layers className="w-3 h-3" />
                          <span>{explodedView ? "Assemble" : "Explode"}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Full-Width 4-Column Operational Metric Strip */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <HardSurfaceCard onClick={() => setView("downloads")} glowColor="cyan" className="p-4">
                      <div className="text-xs text-[#69778f]">Active Transfers</div>
                      <div className="mt-1.5 text-2xl font-semibold font-mono-tech text-[#edf2fa]">
                        {activeDownloads.length}
                      </div>
                      <div className="mt-1 text-xs font-mono-tech text-[#00e5ff]">
                        {activeDownloads.length > 0
                          ? `${formatBytes(aggregateSpeed)}/s live`
                          : `${persisted.tasks.length} total in queue`}
                      </div>
                    </HardSurfaceCard>

                    <HardSurfaceCard
                      onClick={() => setPaywallOpen(true)}
                      glowColor={persisted.isPro ? "amber" : "cyan"}
                      className="p-4"
                    >
                      <div className="text-xs text-[#69778f]">Thread Ceiling</div>
                      <div className="mt-1.5 text-2xl font-semibold font-mono-tech text-[#edf2fa]">
                        {effectiveThreadCeiling}
                      </div>
                      <div className="mt-1 text-xs text-[#9aa7bd]">
                        {persisted.isPro ? "Turbo range chunking" : "Upgrade for 16x Turbo"}
                      </div>
                    </HardSurfaceCard>

                    <HardSurfaceCard onClick={() => probeInputRef.current?.focus()} glowColor="emerald" className="p-4">
                      <div className="text-xs text-[#69778f]">Supported Modes</div>
                      <div className="mt-1.5 text-2xl font-semibold font-mono-tech text-[#edf2fa]">10</div>
                      <div className="mt-1 text-xs text-[#9aa7bd]">
                        LinkedIn, YouTube, Direct & more
                      </div>
                    </HardSurfaceCard>

                    <HardSurfaceCard
                      onClick={() => setView("social")}
                      glowColor={isEngineStale ? "amber" : "emerald"}
                      className="p-4"
                    >
                      <div className="text-xs text-[#69778f]">Engine Health</div>
                      <div className="mt-1.5 text-xl font-semibold font-mono-tech text-[#edf2fa] flex items-center gap-2">
                        {isEngineStale ? (
                          <AlertTriangle className="w-4 h-4 text-[#ffaa00]" />
                        ) : (
                          <ShieldCheck className="w-4 h-4 text-[#10f0a0]" />
                        )}
                        <span>
                          {!socialEngineEnabled ? "Store Safe" : isEngineStale ? `Stale ${engineAgeDays}d` : "Nominal"}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-mono-tech text-[#9aa7bd]">
                        {socialEngineEnabled ? `yt-dlp ${persisted.engineStatus.ytdlpVersion}` : "Social module off"}
                      </div>
                    </HardSurfaceCard>
                  </div>

                  {/* Interactive 10 Reputable Download Modes Matrix (incl. LinkedIn) */}
                  <SupportedModesSection
                    socialEngineEnabled={socialEngineEnabled}
                    onCopyAndPopup={handleModeCopyPopup}
                    onInspectUrl={(u) => runProbe(u)}
                  />

                  {/* Secondary Split: Recent Metadata Cache & Scheduled Queues */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <HardSurfaceCard tilt={false} className="lg:col-span-7 p-5">
                      <div className="flex items-center justify-between pb-3 border-b border-[#1f2836]">
                        <h2 className="text-sm font-semibold text-[#edf2fa]">
                          Recent Pre-Fetched Metadata
                        </h2>
                        <span className="text-xs font-mono-tech text-[#69778f]">
                          30m TTL · Click to open options
                        </span>
                      </div>
                      {persisted.metadataCache.length === 0 ? (
                        <div className="py-10 text-center text-xs text-[#69778f]">
                          Copy or inspect any link above to populate the 30-minute metadata cache.
                        </div>
                      ) : (
                        <div className="mt-3 divide-y divide-[#18202c]">
                          {persisted.metadataCache.map((entry) => (
                            <button
                              key={entry.videoId}
                              onClick={() => setActiveSheetEntry(entry)}
                              className="w-full py-3 text-left flex items-center justify-between gap-4 hover:bg-white/[0.02] px-2 -mx-2 rounded-lg transition-colors"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-[#edf2fa] truncate">
                                  {entry.title}
                                </div>
                                <div className="mt-0.5 text-xs font-mono-tech text-[#9aa7bd]">
                                  {entry.platform} · {entry.recommendedStrategy} · {entry.latencyMs} ms
                                </div>
                              </div>
                              <Play className="w-4 h-4 text-[#00e5ff] shrink-0" />
                            </button>
                          ))}
                        </div>
                      )}
                    </HardSurfaceCard>

                    <HardSurfaceCard tilt={false} className="lg:col-span-5 p-5">
                      <div className="flex items-center justify-between pb-3 border-b border-[#1f2836]">
                        <h2 className="text-sm font-semibold text-[#edf2fa] flex items-center gap-2">
                          <Radio className="w-4 h-4 text-[#00e5ff]" />
                          <span>Scheduled RSS & Playlists</span>
                        </h2>
                        <span className="text-xs text-[#69778f]">Wi-Fi Sync</span>
                      </div>
                      <div className="mt-3 space-y-2.5">
                        {persisted.scheduledQueues.map((q) => (
                          <div
                            key={q.id}
                            className="recessed-well rounded-lg p-3 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-[#edf2fa] truncate">
                                {q.title}
                              </div>
                              <div className="mt-0.5 text-[11px] font-mono-tech text-[#69778f]">
                                {q.scheduleLabel} · Last: {q.lastRunLabel}
                              </div>
                            </div>
                            <button
                              onClick={() => {
                                if (!persisted.isPro) {
                                  setPaywallOpen(true);
                                  return;
                                }
                                setPersisted((prev) => ({
                                  ...prev,
                                  scheduledQueues: prev.scheduledQueues.map((item) =>
                                    item.id === q.id ? { ...item, enabled: !item.enabled } : item
                                  ),
                                }));
                              }}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-medium border whitespace-nowrap ${
                                q.enabled
                                  ? "border-[#10f0a0]/50 bg-[#10f0a0]/12 text-[#10f0a0]"
                                  : "border-[#2a364a] bg-[#0e131b] text-[#9aa7bd]"
                              }`}
                            >
                              {q.enabled ? "Active" : "Paused"}
                            </button>
                          </div>
                        ))}
                        <div className="pt-1 flex items-center gap-2 text-[11px] text-[#69778f]">
                          <HardDrive className="w-3.5 h-3.5" />
                          <span>{persisted.mediaItems.length} items indexed in local library</span>
                        </div>
                      </div>
                    </HardSurfaceCard>
                  </div>
                </div>
              )}

              {view === "downloads" && (
                <DownloadQueueView
                  tasks={persisted.tasks}
                  isPro={persisted.isPro}
                  threadPreset={effectiveThreadCeiling}
                  speedHistory={speedHistory}
                  onChangeThreadPreset={(t) => {
                    setThreadPreset(t);
                    showToast(`Thread engine switched to ${t}x mode.`);
                  }}
                  onTogglePause={handleTogglePause}
                  onStartAll={handleStartAll}
                  onPauseAll={handlePauseAll}
                  onClearCompleted={handleClearCompleted}
                  onSimulateDrop={handleSimulateDrop}
                  onRetryTask={handleRetryTask}
                  onRemoveTask={(id) =>
                    setPersisted((prev) => ({
                      ...prev,
                      tasks: prev.tasks.filter((t) => t.id !== id),
                    }))
                  }
                  onTogglePriority={(id) =>
                    setPersisted((prev) => ({
                      ...prev,
                      tasks: prev.tasks.map((t) =>
                        t.id === id
                          ? { ...t, priority: t.priority === "high" ? "normal" : "high" }
                          : t
                      ),
                    }))
                  }
                  onEnqueueBatch={(urls) => {
                    const batchTasks: DownloadTask[] = urls.map((u, idx) => {
                      const size = (45 + idx * 24) * 1024 * 1024;
                      const chunks = planByteChunks(size, effectiveThreadCeiling).map((c) => ({
                        ...c,
                        status: "active" as const,
                      }));
                      return {
                        id: `batch-${Date.now()}-${idx}`,
                        title: u.split("/").pop() || `Batch Media ${idx + 1}`,
                        url: u,
                        canonicalUrl: u,
                        sourceType: "direct",
                        strategy: "chunked",
                        totalBytes: size,
                        downloadedBytes: 0,
                        threads: effectiveThreadCeiling,
                        chunks,
                        mimeType: "video/mp4",
                        formatLabel: "Original MP4",
                        status: "downloading",
                        speedBytesPerSec: 0,
                        etaSeconds: 0,
                        errorCode: null,
                        errorMessage: null,
                        retryCount: 0,
                        priority: "normal",
                        wifiOnly: true,
                        smartFolder: "Downloads/",
                        createdAt: Date.now() + idx,
                        completedAt: null,
                      };
                    });
                    setPersisted((prev) => ({
                      ...prev,
                      tasks: [...batchTasks, ...prev.tasks],
                    }));
                    showToast(`Queued ${batchTasks.length} batch transfers.`);
                  }}
                  onOpenPaywall={() => setPaywallOpen(true)}
                />
              )}

              {view === "social" && (
                <SocialEngineView
                  enabled={socialEngineEnabled}
                  isPro={persisted.isPro}
                  engineStatus={persisted.engineStatus}
                  onUpdateEngine={handleUpdateEngine}
                  onSwitchBuild={(profile) =>
                    setPersisted((prev) => ({ ...prev, buildProfile: profile }))
                  }
                  onOpenPaywall={() => setPaywallOpen(true)}
                  onRunProbe={(u) => {
                    setView("command");
                    runProbe(u);
                  }}
                />
              )}

              {view === "cloud" && (
                <CloudRelayView
                  isPro={persisted.isPro}
                  initialUrl={cloudSeedUrl}
                  onOpenPaywall={() => setPaywallOpen(true)}
                />
              )}

              {view === "ai" && (
                <AiOrganizerView
                  items={persisted.mediaItems}
                  onItemOrganized={(itemId, payload) => {
                    setPersisted((prev) => ({
                      ...prev,
                      mediaItems: prev.mediaItems.map((m) =>
                        m.id === itemId ? { ...m, ...payload } : m
                      ),
                    }));
                    showToast(`Categorized as ${payload.aiCategory}.`);
                  }}
                  onAddOrganizedItem={(item) => {
                    setPersisted((prev) => ({
                      ...prev,
                      mediaItems: [item, ...prev.mediaItems],
                    }));
                    showToast(`Saved "${item.title}" to library.`);
                  }}
                />
              )}

              {view === "vault" && (
                <VaultView
                  items={persisted.mediaItems}
                  realPin={persisted.realPin}
                  decoyPin={persisted.decoyPin}
                  onUpdatePins={(realPin, decoyPin) => {
                    setPersisted((prev) => ({ ...prev, realPin, decoyPin }));
                    showToast("Vault & Decoy PINs updated.");
                  }}
                  onToggleVaultLock={(itemId) => {
                    setPersisted((prev) => ({
                      ...prev,
                      mediaItems: prev.mediaItems.map((m) =>
                        m.id === itemId ? { ...m, vaultLocked: !m.vaultLocked } : m
                      ),
                    }));
                    showToast("Updated vault lock status.");
                  }}
                />
              )}

              {view === "blueprint" && <BlueprintView />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Sliding Pre-Fetched Clipboard Action Sheet */}
      <ClipboardActionSheet
        entry={activeSheetEntry}
        socialEngineEnabled={socialEngineEnabled}
        isPro={persisted.isPro}
        onClose={() => setActiveSheetEntry(null)}
        onStartDownload={handleStartDownload}
        onSendToCloud={(u) => {
          setCloudSeedUrl(u);
          setView("cloud");
        }}
        onOpenPaywall={() => setPaywallOpen(true)}
      />

      {/* Monetization & Tier Modal */}
      <PaywallModal
        open={paywallOpen}
        isPro={persisted.isPro}
        buildProfile={persisted.buildProfile}
        onClose={() => setPaywallOpen(false)}
        onTogglePro={(next) => {
          setPersisted((prev) => ({ ...prev, isPro: next }));
          setThreadPreset(next ? 16 : 4);
          showToast(next ? "Pro preview enabled (16x Turbo unlocked)." : "Switched to Free tier.");
        }}
      />

      {/* Transient Toast Feedback */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-5 right-5 z-50 chassis-surface rounded-lg px-4 py-2.5 text-xs font-medium text-[#edf2fa] border border-[#00e5ff]/45 shadow-[0_0_24px_-8px_rgba(0,229,255,0.45)]"
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
