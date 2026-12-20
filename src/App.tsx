import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Crown,
  Download,
  Home,
  Lock,
  Menu,
  PlayCircle,
  Settings,
  X,
} from "lucide-react";
import type {
  AppView,
  BookmarkSite,
  BuildProfile,
  DownloadPreferences,
  DownloadTask,
  EngineChannel,
  EngineStatus,
  FormatOption,
  MediaItem,
  MetadataCacheEntry,
  PlayerMediaSelection,
  ScheduledQueueItem,
} from "./types";
import {
  INITIAL_ENGINE_STATUS,
  INITIAL_MEDIA_ITEMS,
  INITIAL_SCHEDULED_QUEUES,
  INITIAL_TASKS,
} from "./lib/initialState";
import { DEFAULT_BOOKMARKS } from "./lib/bookmarks";
import {
  computeArtifactSha256,
  computeBackoffMs,
  planByteChunks,
  sanitizeFilename,
  selectDownloadStrategy,
} from "./lib/chunkEngine";
import { suggestFolderForStrategy } from "./lib/downloadModes";
import {
  applyThemeToDocument,
  DEFAULT_DOWNLOAD_PREFS,
  DEFAULT_REPO_CONFIG,
  DEFAULT_THEME_SETTINGS,
  type CustomLookPack,
  type RepoTrackerConfig,
  type RepoUpdatePayload,
  type ThemeSettings,
} from "./lib/themePacks";
import { ClipboardActionSheet } from "./components/ClipboardActionSheet";
import { PaywallModal } from "./components/PaywallModal";
import { HomeView } from "./components/HomeView";
import { DownloadQueueView } from "./components/DownloadQueueView";
import { PlayerView } from "./components/PlayerView";
import { VaultView } from "./components/VaultView";
import { SettingsView } from "./components/SettingsView";
import {
  UpdatePreviewModal,
  type UpdatePreviewTarget,
} from "./components/UpdatePreviewModal";

const STORAGE_KEY = "kinetik_workstation_v2";

interface PersistedState {
  tasks: DownloadTask[];
  mediaItems: MediaItem[];
  bookmarks: BookmarkSite[];
  engineStatus: EngineStatus;
  metadataCache: MetadataCacheEntry[];
  scheduledQueues: ScheduledQueueItem[];
  buildProfile: BuildProfile;
  isPro: boolean;
  realPin: string;
  decoyPin: string;
  autoPopupOnCopy: boolean;
  theme: ThemeSettings;
  downloadPrefs: DownloadPreferences;
  customPacks: CustomLookPack[];
  repoConfig: RepoTrackerConfig;
}

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : INITIAL_TASKS,
        mediaItems: Array.isArray(parsed.mediaItems) ? parsed.mediaItems : INITIAL_MEDIA_ITEMS,
        bookmarks:
          Array.isArray(parsed.bookmarks) && parsed.bookmarks.length > 0
            ? parsed.bookmarks
            : DEFAULT_BOOKMARKS,
        engineStatus: parsed.engineStatus || INITIAL_ENGINE_STATUS,
        metadataCache: Array.isArray(parsed.metadataCache) ? parsed.metadataCache : [],
        scheduledQueues: Array.isArray(parsed.scheduledQueues)
          ? parsed.scheduledQueues
          : INITIAL_SCHEDULED_QUEUES,
        buildProfile: parsed.buildProfile === "store" ? "store" : "direct",
        isPro: Boolean(parsed.isPro),
        realPin:
          typeof parsed.realPin === "string" && /^\d{4}$/.test(parsed.realPin)
            ? parsed.realPin
            : "1234",
        decoyPin:
          typeof parsed.decoyPin === "string" && /^\d{4}$/.test(parsed.decoyPin)
            ? parsed.decoyPin
            : "9999",
        autoPopupOnCopy: parsed.autoPopupOnCopy !== false,
        theme: { ...DEFAULT_THEME_SETTINGS, ...(parsed.theme || {}) },
        downloadPrefs: { ...DEFAULT_DOWNLOAD_PREFS, ...(parsed.downloadPrefs || {}) },
        customPacks: Array.isArray(parsed.customPacks) ? parsed.customPacks : [],
        repoConfig: { ...DEFAULT_REPO_CONFIG, ...(parsed.repoConfig || {}) },
      };
    }
  } catch {
    // Fallback to clean defaults on corrupted storage
  }
  return {
    tasks: INITIAL_TASKS,
    mediaItems: INITIAL_MEDIA_ITEMS,
    bookmarks: DEFAULT_BOOKMARKS,
    engineStatus: INITIAL_ENGINE_STATUS,
    metadataCache: [],
    scheduledQueues: INITIAL_SCHEDULED_QUEUES,
    buildProfile: "direct",
    isPro: false,
    realPin: "1234",
    decoyPin: "9999",
    autoPopupOnCopy: true,
    theme: DEFAULT_THEME_SETTINGS,
    downloadPrefs: DEFAULT_DOWNLOAD_PREFS,
    customPacks: [],
    repoConfig: DEFAULT_REPO_CONFIG,
  };
}

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof Home }> = [
  { id: "home", label: "Home", icon: Home },
  { id: "downloads", label: "Downloads", icon: Download },
  { id: "player", label: "Player", icon: PlayCircle },
  { id: "vault", label: "Vault", icon: Lock },
  { id: "settings", label: "Settings", icon: Settings },
];

function extractFirstUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s"'<>]+/i);
  return match ? match[0].trim() : null;
}

export default function App() {
  const [persisted, setPersisted] = useState<PersistedState>(() => loadState());
  const [view, setView] = useState<AppView>("home");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [threadPreset, setThreadPreset] = useState<number>(persisted.isPro ? 16 : 4);
  const [speedHistory, setSpeedHistory] = useState<number[]>([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

  const [probing, setProbing] = useState(false);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [activeSheetEntry, setActiveSheetEntry] = useState<MetadataCacheEntry | null>(null);
  const [playerMedia, setPlayerMedia] = useState<PlayerMediaSelection | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [repoPayload, setRepoPayload] = useState<RepoUpdatePayload | null>(null);
  const [repoLoading, setRepoLoading] = useState(false);
  const [updatePreview, setUpdatePreview] = useState<UpdatePreviewTarget | null>(null);

  const lastAutoSeenUrlRef = useRef<string>("");
  const lastAutoPreviewKeyRef = useRef<string>("");

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((cur) => (cur === msg ? null : cur)), 3000);
  }, []);

  useEffect(() => {
    applyThemeToDocument(persisted.theme);
  }, [persisted.theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    } catch {
      // Ignore quota errors
    }
  }, [persisted]);

  const checkRepoUpdates = useCallback(
    async (force = false, silent = false) => {
      const { owner, repo, branch, autoPreview, installedVersionLabel, installedCommitSha } =
        persisted.repoConfig;
      if (!owner || !repo) return;

      setRepoLoading(true);
      try {
        const qs = new URLSearchParams({
          owner,
          repo,
          ...(branch ? { branch } : {}),
          ...(force ? { refresh: "1" } : {}),
        });
        const res = await fetch(`/api/repo/updates?${qs.toString()}`);
        const data = (await res.json()) as RepoUpdatePayload;
        setRepoPayload(data);
        setPersisted((prev) => ({
          ...prev,
          repoConfig: { ...prev.repoConfig, lastCheckedAt: Date.now() },
        }));

        if (data.ok && autoPreview) {
          const releaseKey = data.latestRelease?.tagName
            ? `rel:${data.latestRelease.tagName}`
            : null;
          const commitKey = data.latestCommit?.sha ? `sha:${data.latestCommit.sha}` : null;
          const isNewRelease =
            data.latestRelease && data.latestRelease.tagName !== installedVersionLabel;
          const isNewCommit =
            !isNewRelease &&
            data.latestCommit &&
            installedCommitSha !== null &&
            data.latestCommit.sha !== installedCommitSha;

          if (isNewRelease && releaseKey && lastAutoPreviewKeyRef.current !== releaseKey) {
            lastAutoPreviewKeyRef.current = releaseKey;
            setUpdatePreview({
              kind: "release",
              repoFullName: data.fullName || `${owner}/${repo}`,
              installedVersion: installedVersionLabel,
              installedSha: installedCommitSha,
              release: data.latestRelease || undefined,
            });
          } else if (isNewCommit && commitKey && lastAutoPreviewKeyRef.current !== commitKey) {
            lastAutoPreviewKeyRef.current = commitKey;
            setUpdatePreview({
              kind: "commit",
              repoFullName: data.fullName || `${owner}/${repo}`,
              installedVersion: installedVersionLabel,
              installedSha: installedCommitSha,
              commit: data.latestCommit || undefined,
            });
          } else if (!silent && data.ok) {
            showToast(`Synced ${data.fullName} (${data.activeBranch}).`);
          }
        } else if (!silent && !data.ok) {
          showToast(data.error || "Could not check repository updates.");
        }
      } catch {
        if (!silent) showToast("Network error checking GitHub repository.");
      } finally {
        setRepoLoading(false);
      }
    },
    [persisted.repoConfig, showToast]
  );

  useEffect(() => {
    if (!persisted.repoConfig.autoCheck) return;
    checkRepoUpdates(false, true);
    const intervalMs = Math.max(5, persisted.repoConfig.checkIntervalMinutes) * 60 * 1000;
    const id = window.setInterval(() => checkRepoUpdates(false, true), intervalMs);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    persisted.repoConfig.autoCheck,
    persisted.repoConfig.checkIntervalMinutes,
    persisted.repoConfig.owner,
    persisted.repoConfig.repo,
  ]);

  const socialEngineEnabled = persisted.buildProfile === "direct";
  const effectiveThreadCeiling = persisted.isPro ? threadPreset : Math.min(4, threadPreset);

  const activeDownloads = useMemo(
    () => persisted.tasks.filter((t) => t.status === "downloading"),
    [persisted.tasks]
  );

  const repoHasUpdate = Boolean(
    repoPayload?.ok &&
      ((repoPayload.latestRelease?.tagName &&
        repoPayload.latestRelease.tagName !== persisted.repoConfig.installedVersionLabel) ||
        (repoPayload.latestCommit?.sha &&
          persisted.repoConfig.installedCommitSha &&
          repoPayload.latestCommit.sha !== persisted.repoConfig.installedCommitSha))
  );

  // Download progress tick & optional SHA-256 verification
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
            const nextDl = Math.min(
              len,
              c.downloadedBytes + Math.floor(perActiveChunk * (0.72 + Math.random() * 0.56))
            );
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
            if (prev.downloadPrefs.autoVerifyChecksum) {
              completedForHash.push({
                id: task.id,
                seed: `${task.canonicalUrl}:${task.totalBytes}:${task.id}`,
              });
            }
            newlyCompleted.push({
              id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              title: task.title,
              filename: sanitizeFilename(
                task.title,
                task.mimeType.includes("audio")
                  ? "m4a"
                  : task.mimeType.includes("pdf")
                    ? "pdf"
                    : "mp4"
              ),
              sourceUrl: task.canonicalUrl,
              sourceType: task.sourceType,
              sizeBytes: task.totalBytes,
              durationSeconds: 320,
              format: task.formatLabel,
              aiCategory: null,
              tags: ["downloaded", task.modeId || task.sourceType],
              summary: [
                "Transfer completed successfully.",
                prev.downloadPrefs.autoVerifyChecksum
                  ? "SHA-256 checksum generated on completion."
                  : "Saved directly to local library.",
                `Destination: ${task.smartFolder || prev.downloadPrefs.defaultSaveFolder}`,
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
          mediaItems:
            newlyCompleted.length > 0 ? [...newlyCompleted, ...prev.mediaItems] : prev.mediaItems,
        };
      });

      setSpeedHistory((prev) => [...prev.slice(-23), Number(tickMbPerSec.toFixed(1))]);

      completedForHash.forEach(async (item) => {
        const hash = await computeArtifactSha256(item.seed);
        setPersisted((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === item.id ? { ...t, sha256Checksum: hash } : t)),
        }));
      });
    }, 350);

    return () => clearInterval(timer);
  }, [activeDownloads.length]);

  const runProbe = useCallback(
    async (rawUrl: string, sourceLabel?: string) => {
      const target = rawUrl.trim();
      if (!target) {
        setProbeError("Enter or paste a URL to inspect download options.");
        return;
      }
      setProbeError(null);

      const cached = persisted.metadataCache.find(
        (c) =>
          (c.inputUrl === target || c.canonicalUrl === target) &&
          Date.now() - c.fetchedAt < c.ttlMinutes * 60 * 1000
      );
      if (cached) {
        setActiveSheetEntry(cached);
        if (sourceLabel) showToast(`${sourceLabel} — options ready.`);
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
          metadataCache: [entry, ...prev.metadataCache.filter((c) => c.videoId !== entry.videoId)],
        }));
        setActiveSheetEntry(entry);
        if (sourceLabel) showToast(`${sourceLabel} — ${entry.platform} options ready.`);
      } catch {
        setProbeError("Unable to reach server probe endpoint.");
      } finally {
        setProbing(false);
      }
    },
    [persisted.metadataCache, showToast]
  );

  // Auto-popup download options when user copies/pastes a URL anywhere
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

  const handleStartDownload = (
    entry: MetadataCacheEntry,
    format: FormatOption,
    requestedThreads: number
  ) => {
    if (persisted.downloadPrefs.skipDuplicates) {
      const dup = persisted.tasks.find(
        (t) => t.canonicalUrl === entry.canonicalUrl && t.status !== "failed"
      );
      if (dup) {
        showToast(`Already in queue: "${dup.title}" (${dup.status}).`);
        setView("downloads");
        return;
      }
    }

    const estBytes = entry.totalBytes ?? Math.round(Math.max(4, format.estimatedMb) * 1024 * 1024);
    const strategy = selectDownloadStrategy({
      totalBytes: estBytes,
      acceptRanges: entry.acceptRanges || estBytes >= 20 * 1024 * 1024,
      sourceType: entry.sourceType,
    });
    const threads =
      strategy === "single-stream" ? 1 : Math.max(effectiveThreadCeiling, requestedThreads);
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
      wifiOnly: persisted.downloadPrefs.wifiOnlyScheduled,
      modeId: entry.modeId,
      smartFolder: persisted.downloadPrefs.smartSubfolders
        ? suggestFolderForStrategy(strategy, entry.modeId)
        : persisted.downloadPrefs.defaultSaveFolder,
      createdAt: Date.now(),
      completedAt: null,
    };

    setPersisted((prev) => ({
      ...prev,
      tasks: [task, ...prev.tasks],
    }));
    setView("downloads");
    showToast(`Queued ${entry.title}.`);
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

  const handleSimulateDrop = (id: string) => {
    const task = persisted.tasks.find((t) => t.id === id);
    if (!task) return;
    const maxRetries = Math.max(1, persisted.downloadPrefs.autoRetryCount || 3);
    const nextRetry = task.retryCount + 1;
    if (nextRetry > maxRetries) {
      setPersisted((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === id
            ? {
                ...t,
                status: "failed",
                speedBytesPerSec: 0,
                retryCount: maxRetries,
                errorCode: "NETWORK",
                errorMessage: `Max ${maxRetries} retries reached. Check connection or retry manually.`,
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
              errorMessage: `Connection interrupted — retrying ${nextRetry}/${maxRetries} in ${delayMs}ms.`,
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
    showToast(`Extractor engine updated to ${version} (${channel}).`);
  };

  const handleApplyLookPack = (pack: CustomLookPack) => {
    setPersisted((prev) => ({
      ...prev,
      theme: {
        ...prev.theme,
        accentHex: pack.accentHex,
        accentName: pack.accentName,
        surfaceTone: pack.surfaceTone,
        showGrid: pack.showGrid,
        cornerStyle: pack.cornerStyle,
        activePackId: pack.id,
      },
    }));
    showToast(`Applied "${pack.name}".`);
  };

  const handleSaveCustomPack = (name: string, tagline: string) => {
    const newPack: CustomLookPack = {
      id: `pack-${Date.now()}`,
      name,
      tagline,
      accentHex: persisted.theme.accentHex,
      accentName: persisted.theme.accentName,
      surfaceTone: persisted.theme.surfaceTone,
      showGrid: persisted.theme.showGrid,
      cornerStyle: persisted.theme.cornerStyle,
      swatchColors: [
        persisted.theme.surfaceTone === "obsidian" ? "#0b0d11" : "#151922",
        "#2b3240",
        persisted.theme.accentHex,
      ],
    };
    setPersisted((prev) => ({
      ...prev,
      customPacks: [...prev.customPacks, newPack],
      theme: { ...prev.theme, activePackId: newPack.id },
    }));
    showToast(`Saved "${name}".`);
  };

  const currentNavLabel = NAV_ITEMS.find((n) => n.id === view)?.label ?? "Home";

  return (
    <div className="min-h-screen flex text-[#f1f5f9] precision-grid-bg">
      {/* Desktop Matte Sidebar */}
      <aside className="hidden lg:flex w-[236px] shrink-0 flex-col border-r border-[var(--border-bezel)] bg-[var(--surface-chassis)]">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-[var(--border-subtle)]">
          <div
            className="w-6 h-6 rounded-md flex items-center justify-center shrink-0"
            style={{ backgroundColor: "var(--accent-primary)" }}
          >
            <div className="w-2.5 h-2.5 rotate-45 bg-white" />
          </div>
          <span className="font-display text-lg font-semibold tracking-tight text-[#f1f5f9] whitespace-nowrap">
            ChronicTube
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            const badgeText =
              item.id === "downloads" && activeDownloads.length > 0
                ? String(activeDownloads.length)
                : item.id === "settings" && repoHasUpdate
                  ? "New"
                  : null;
            return (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                className={`relative w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-[#1a212e] text-[#f1f5f9]"
                    : "text-[#9aa4b2] hover:text-[#f1f5f9] hover:bg-white/[0.03]"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className="w-4 h-4 shrink-0"
                    style={active ? { color: "var(--accent-primary)" } : { color: "#667085" }}
                  />
                  <span>{item.label}</span>
                </span>
                {badgeText && (
                  <span
                    className={`font-mono-tech text-[11px] font-medium ${
                      badgeText === "New" ? "text-[#10b981]" : "text-[#9aa4b2]"
                    }`}
                  >
                    {badgeText}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--border-subtle)]">
          <button
            onClick={() => setPaywallOpen(true)}
            className="w-full machined-button-secondary px-3 py-2 rounded-md text-xs font-medium flex items-center justify-between gap-2 whitespace-nowrap"
          >
            <span className="flex items-center gap-2">
              <Crown className={`w-3.5 h-3.5 ${persisted.isPro ? "text-[#f59e0b]" : "text-[#9aa4b2]"}`} />
              <span>{persisted.isPro ? "Pro Active" : "ChronicTube Pro"}</span>
            </span>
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
              className="absolute inset-0 bg-black/70"
            />
            <motion.div
              initial={{ x: -250 }}
              animate={{ x: 0 }}
              exit={{ x: -250 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-[250px] h-full bg-[var(--surface-chassis)] border-r border-[var(--border-bezel)] flex flex-col p-3"
            >
              <div className="flex items-center justify-between px-3 py-3 border-b border-[var(--border-subtle)]">
                <span className="font-display text-lg font-semibold">ChronicTube</span>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-[#9aa4b2]"
                  aria-label="Close navigation"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="mt-3 space-y-0.5 flex-1">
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
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md text-sm ${
                        active ? "bg-[#1a212e] text-[#f1f5f9]" : "text-[#9aa4b2]"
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
                className="machined-button-secondary py-2 rounded-md text-xs font-medium"
              >
                {persisted.isPro ? "Manage Pro" : "ChronicTube Pro"}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-8 border-b border-[var(--border-subtle)] bg-[var(--canvas-bg)] flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-md machined-button-secondary"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-[#667085] hidden sm:inline">ChronicTube</span>
              <span className="text-[#334155] hidden sm:inline">/</span>
              <span className="font-medium text-[#f1f5f9] truncate">{currentNavLabel}</span>
            </div>
          </div>

          <button
            onClick={() => setView("downloads")}
            className="machined-button-primary px-4 py-2 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              Downloads{activeDownloads.length > 0 ? ` (${activeDownloads.length})` : ""}
            </span>
          </button>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8 max-w-[1280px] w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {view === "home" && (
                <HomeView
                  bookmarks={persisted.bookmarks}
                  defaultEngine={persisted.theme.defaultSearchEngine}
                  bookmarkColumns={persisted.theme.bookmarkColumns}
                  showBookmarkUrls={persisted.theme.showBookmarkUrls}
                  probing={probing}
                  probeError={probeError}
                  onChangeDefaultEngine={(eng) =>
                    setPersisted((prev) => ({
                      ...prev,
                      theme: { ...prev.theme, defaultSearchEngine: eng },
                      downloadPrefs: { ...prev.downloadPrefs, defaultSearchEngine: eng },
                    }))
                  }
                  onInspectUrl={runProbe}
                  onPlayMedia={(media) => {
                    setPlayerMedia(media);
                    setView("player");
                  }}
                  onAddBookmark={(site) =>
                    setPersisted((prev) => ({
                      ...prev,
                      bookmarks: [...prev.bookmarks, { ...site, id: `bm-${Date.now()}` }],
                    }))
                  }
                  onUpdateBookmark={(id, patch) =>
                    setPersisted((prev) => ({
                      ...prev,
                      bookmarks: prev.bookmarks.map((b) => (b.id === id ? { ...b, ...patch } : b)),
                    }))
                  }
                  onDeleteBookmark={(id) => {
                    setPersisted((prev) => ({
                      ...prev,
                      bookmarks: prev.bookmarks.filter((b) => b.id !== id),
                    }));
                    showToast("Bookmark removed.");
                  }}
                  onClearProbeError={() => setProbeError(null)}
                  onShowToast={showToast}
                />
              )}

              {view === "downloads" && (
                <DownloadQueueView
                  tasks={persisted.tasks}
                  isPro={persisted.isPro}
                  threadPreset={effectiveThreadCeiling}
                  speedHistory={speedHistory}
                  onChangeThreadPreset={(t) => {
                    setThreadPreset(t);
                    showToast(`Thread count set to ${t}x.`);
                  }}
                  onTogglePause={handleTogglePause}
                  onStartAll={() =>
                    setPersisted((prev) => ({
                      ...prev,
                      tasks: prev.tasks.map((t) =>
                        t.status === "paused" || t.status === "queued"
                          ? {
                              ...t,
                              status: "downloading",
                              chunks: t.chunks.map((c) =>
                                c.status === "done" ? c : { ...c, status: "active" }
                              ),
                            }
                          : t
                      ),
                    }))
                  }
                  onPauseAll={() =>
                    setPersisted((prev) => ({
                      ...prev,
                      tasks: prev.tasks.map((t) =>
                        t.status === "downloading"
                          ? {
                              ...t,
                              status: "paused",
                              speedBytesPerSec: 0,
                              chunks: t.chunks.map((c) =>
                                c.status === "done" ? c : { ...c, status: "paused" }
                              ),
                            }
                          : t
                      ),
                    }))
                  }
                  onClearCompleted={() => {
                    setPersisted((prev) => ({
                      ...prev,
                      tasks: prev.tasks.filter((t) => t.status !== "completed"),
                    }));
                    showToast("Cleared completed downloads.");
                  }}
                  onSimulateDrop={handleSimulateDrop}
                  onRetryTask={(id) =>
                    setPersisted((prev) => ({
                      ...prev,
                      tasks: prev.tasks.map((t) =>
                        t.id === id
                          ? {
                              ...t,
                              status: "downloading",
                              retryCount: 0,
                              errorCode: null,
                              errorMessage: null,
                            }
                          : t
                      ),
                    }))
                  }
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
                        title: u.split("/").pop() || `Media Item ${idx + 1}`,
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
                        wifiOnly: persisted.downloadPrefs.wifiOnlyScheduled,
                        smartFolder: persisted.downloadPrefs.defaultSaveFolder,
                        createdAt: Date.now() + idx,
                        completedAt: null,
                      };
                    });
                    setPersisted((prev) => ({
                      ...prev,
                      tasks: [...batchTasks, ...prev.tasks],
                    }));
                    showToast(`Added ${batchTasks.length} URL(s) to queue.`);
                  }}
                  onOpenPaywall={() => setPaywallOpen(true)}
                />
              )}

              {view === "player" && (
                <PlayerView
                  items={persisted.mediaItems}
                  currentMedia={playerMedia}
                  onSelectMedia={setPlayerMedia}
                  onInspectUrl={runProbe}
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
                    showToast("Vault PINs updated.");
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

              {view === "settings" && (
                <SettingsView
                  theme={persisted.theme}
                  customPacks={persisted.customPacks}
                  downloadPrefs={persisted.downloadPrefs}
                  repoConfig={persisted.repoConfig}
                  repoPayload={repoPayload}
                  repoLoading={repoLoading}
                  engineStatus={persisted.engineStatus}
                  buildProfile={persisted.buildProfile}
                  isPro={persisted.isPro}
                  threadPreset={effectiveThreadCeiling}
                  autoPopupOnCopy={persisted.autoPopupOnCopy}
                  cacheCount={persisted.metadataCache.length}
                  completedCount={persisted.tasks.filter((t) => t.status === "completed").length}
                  bookmarkCount={persisted.bookmarks.length}
                  scheduledQueues={persisted.scheduledQueues}
                  onUpdateTheme={(patch) =>
                    setPersisted((prev) => ({
                      ...prev,
                      theme: { ...prev.theme, ...patch },
                    }))
                  }
                  onUpdateDownloadPrefs={(patch) =>
                    setPersisted((prev) => ({
                      ...prev,
                      downloadPrefs: { ...prev.downloadPrefs, ...patch },
                    }))
                  }
                  onApplyLookPack={handleApplyLookPack}
                  onSaveCustomPack={handleSaveCustomPack}
                  onDeleteCustomPack={(id) => {
                    setPersisted((prev) => ({
                      ...prev,
                      customPacks: prev.customPacks.filter((p) => p.id !== id),
                    }));
                    showToast("Deleted custom pack.");
                  }}
                  onUpdateRepoConfig={(patch) =>
                    setPersisted((prev) => ({
                      ...prev,
                      repoConfig: { ...prev.repoConfig, ...patch },
                    }))
                  }
                  onCheckRepoUpdates={(force) => checkRepoUpdates(force, false)}
                  onPreviewUpdate={(target) => setUpdatePreview(target)}
                  onUpdateEngine={handleUpdateEngine}
                  onSwitchBuild={(profile) =>
                    setPersisted((prev) => ({ ...prev, buildProfile: profile }))
                  }
                  onChangeThreadPreset={(t) => {
                    setThreadPreset(t);
                    showToast(`Thread count set to ${t}x.`);
                  }}
                  onToggleAutoPopup={() =>
                    setPersisted((prev) => ({
                      ...prev,
                      autoPopupOnCopy: !prev.autoPopupOnCopy,
                    }))
                  }
                  onToggleScheduledQueue={(id) =>
                    setPersisted((prev) => ({
                      ...prev,
                      scheduledQueues: prev.scheduledQueues.map((q) =>
                        q.id === id ? { ...q, enabled: !q.enabled } : q
                      ),
                    }))
                  }
                  onClearCache={() => {
                    setPersisted((prev) => ({ ...prev, metadataCache: [] }));
                    showToast("Metadata cache cleared.");
                  }}
                  onClearCompleted={() => {
                    setPersisted((prev) => ({
                      ...prev,
                      tasks: prev.tasks.filter((t) => t.status !== "completed"),
                    }));
                    showToast("Completed downloads cleared.");
                  }}
                  onResetDefaults={() => {
                    localStorage.removeItem(STORAGE_KEY);
                    setPersisted({
                      tasks: INITIAL_TASKS,
                      mediaItems: INITIAL_MEDIA_ITEMS,
                      bookmarks: DEFAULT_BOOKMARKS,
                      engineStatus: INITIAL_ENGINE_STATUS,
                      metadataCache: [],
                      scheduledQueues: INITIAL_SCHEDULED_QUEUES,
                      buildProfile: "direct",
                      isPro: false,
                      realPin: "1234",
                      decoyPin: "9999",
                      autoPopupOnCopy: true,
                      theme: DEFAULT_THEME_SETTINGS,
                      downloadPrefs: DEFAULT_DOWNLOAD_PREFS,
                      customPacks: [],
                      repoConfig: DEFAULT_REPO_CONFIG,
                    });
                    showToast("Reset to default settings.");
                  }}
                  onOpenPaywall={() => setPaywallOpen(true)}
                  onInspectUrl={(u) => {
                    setView("home");
                    runProbe(u);
                  }}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Download Options Popup Sheet */}
      <ClipboardActionSheet
        entry={activeSheetEntry}
        socialEngineEnabled={socialEngineEnabled}
        isPro={persisted.isPro}
        onClose={() => setActiveSheetEntry(null)}
        onStartDownload={handleStartDownload}
        onSendToCloud={() => {
          setView("settings");
          showToast("Open Cloud & Storage in Settings to configure cloud relays.");
        }}
        onOpenPaywall={() => setPaywallOpen(true)}
      />

      {/* GitHub Repo Update Auto-Preview Modal */}
      <UpdatePreviewModal
        preview={updatePreview}
        onClose={() => setUpdatePreview(null)}
        onApplyCheckpoint={(label, sha) => {
          setPersisted((prev) => ({
            ...prev,
            repoConfig: {
              ...prev.repoConfig,
              installedVersionLabel: label,
              installedCommitSha: sha,
            },
          }));
          showToast(`Saved installed checkpoint: ${label}.`);
        }}
      />

      {/* Pro Modal */}
      <PaywallModal
        open={paywallOpen}
        isPro={persisted.isPro}
        buildProfile={persisted.buildProfile}
        onClose={() => setPaywallOpen(false)}
        onTogglePro={(next) => {
          setPersisted((prev) => ({ ...prev, isPro: next }));
          setThreadPreset(next ? 16 : 4);
          showToast(next ? "Pro preview enabled." : "Switched to Free tier.");
        }}
      />

      {/* Crisp Flat Toast */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.16 }}
            className="fixed bottom-5 right-5 z-50 chassis-surface rounded-md px-4 py-2.5 text-xs font-medium text-[#f1f5f9] border border-[#334155]"
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
