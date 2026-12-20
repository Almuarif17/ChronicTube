export type SourceType = "direct" | "social" | "rss";
export type BuildProfile = "direct" | "store";
export type EngineChannel = "stable" | "nightly";
export type TaskStatus = "queued" | "probing" | "downloading" | "paused" | "retrying" | "completed" | "failed";
export type DownloadStrategy = "single-stream" | "chunked" | "social-bridge" | "cloud-relay";
export type MediaCategory = "Lectures" | "Music" | "Tutorials" | "Documents";
export type EngineErrorCode =
  | "EXTRACTOR_OUTDATED"
  | "FORBIDDEN"
  | "GEO_BLOCKED"
  | "PRIVATE"
  | "NETWORK"
  | "SSRF_BLOCKED";

export interface FormatOption {
  id: string;
  label: string;
  ext: string;
  resolution: string;
  estimatedMb: number;
  requiresFfmpeg: boolean;
}

export interface ChunkSegment {
  index: number;
  startByte: number;
  endByte: number;
  downloadedBytes: number;
  status: "idle" | "active" | "paused" | "done" | "error";
  retries: number;
}

export interface DownloadTask {
  id: string;
  title: string;
  url: string;
  canonicalUrl: string;
  sourceType: SourceType;
  strategy: DownloadStrategy;
  totalBytes: number;
  downloadedBytes: number;
  threads: number;
  chunks: ChunkSegment[];
  mimeType: string;
  formatLabel: string;
  status: TaskStatus;
  speedBytesPerSec: number;
  etaSeconds: number;
  errorCode: EngineErrorCode | null;
  errorMessage: string | null;
  retryCount: number;
  priority: "normal" | "high";
  wifiOnly: boolean;
  modeId?: string;
  smartFolder?: string;
  sha256Checksum?: string;
  createdAt: number;
  completedAt: number | null;
}

export interface MetadataCacheEntry {
  videoId: string;
  inputUrl: string;
  canonicalUrl: string;
  redirectHops: number;
  sourceType: SourceType;
  platform: string;
  modeId?: string;
  isShortLink: boolean;
  title: string;
  mimeType: string;
  totalBytes: number | null;
  acceptRanges: boolean;
  httpStatus: number | null;
  resolvedIp: string | null;
  recommendedStrategy: DownloadStrategy;
  formats: FormatOption[];
  fetchedAt: number;
  ttlMinutes: number;
  latencyMs: number;
  probeNote: string;
}

export interface MediaItem {
  id: string;
  title: string;
  filename: string;
  sourceUrl: string;
  sourceType: SourceType;
  sizeBytes: number;
  durationSeconds: number;
  format: string;
  aiCategory: MediaCategory | null;
  tags: string[];
  summary: string[];
  transcript: string;
  confidenceNote?: string;
  vaultLocked: boolean;
  isDecoy?: boolean;
  createdAt: number;
}

export interface EngineStatus {
  ytdlpVersion: string;
  installedAt: string; // ISO date
  channel: EngineChannel;
  lastCheck: number;
  impersonationEnabled: boolean;
  warmProcessReady: boolean;
}

export interface ScheduledQueueItem {
  id: string;
  title: string;
  url: string;
  type: "rss" | "batch" | "playlist";
  scheduleLabel: string;
  wifiOnly: boolean;
  enabled: boolean;
  lastRunLabel: string;
}

export interface FeatureFlags {
  socialEngine: boolean;
  isPro: boolean;
}

export type AppView =
  | "command"
  | "downloads"
  | "social"
  | "cloud"
  | "ai"
  | "vault"
  | "blueprint";

export interface ProbeDiagnosticStep {
  step: number;
  name: string;
  status: "pending" | "running" | "success" | "failed" | "skipped";
  detail: string;
}
