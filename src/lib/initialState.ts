import { planByteChunks } from "./chunkEngine";
import type { DownloadTask, EngineStatus, MediaItem, ScheduledQueueItem } from "../types";

export const INITIAL_ENGINE_STATUS: EngineStatus = {
  ytdlpVersion: "2026.11.29",
  installedAt: new Date(Date.now() - 21 * 24 * 60 * 60 * 1000).toISOString(), // 21 days old -> triggers 14-day health banner
  channel: "stable",
  lastCheck: Date.now() - 3 * 60 * 60 * 1000,
  impersonationEnabled: true,
  warmProcessReady: true,
};

export const INITIAL_TASKS: DownloadTask[] = (() => {
  const sizeA = 148 * 1024 * 1024;
  const chunksA = planByteChunks(sizeA, 4).map((c, idx) => {
    const segLen = c.endByte - c.startByte + 1;
    const ratio = idx === 0 ? 1 : idx === 1 ? 0.72 : idx === 2 ? 0.56 : 0.34;
    return {
      ...c,
      downloadedBytes: Math.floor(segLen * ratio),
      status: ratio === 1 ? ("done" as const) : ("paused" as const),
    };
  });
  const dlA = chunksA.reduce((acc, c) => acc + c.downloadedBytes, 0);

  const sizeB = 12.4 * 1024 * 1024;
  const chunksB = planByteChunks(sizeB, 4).map((c) => ({
    ...c,
    downloadedBytes: c.endByte - c.startByte + 1,
    status: "done" as const,
  }));

  return [
    {
      id: "task-lecture-01",
      title: "Systems Design Keynote 2026 (1080p)",
      url: "https://media.example.org/keynotes/systems-design-2026.mp4",
      canonicalUrl: "https://media.example.org/keynotes/systems-design-2026.mp4",
      sourceType: "direct",
      strategy: "chunked",
      totalBytes: sizeA,
      downloadedBytes: dlA,
      threads: 4,
      chunks: chunksA,
      mimeType: "video/mp4",
      formatLabel: "Original MP4",
      status: "paused",
      speedBytesPerSec: 0,
      etaSeconds: 0,
      errorCode: null,
      errorMessage: null,
      retryCount: 0,
      priority: "high",
      wifiOnly: true,
      createdAt: Date.now() - 42 * 60 * 1000,
      completedAt: null,
    },
    {
      id: "task-clip-02",
      title: "Machined Titanium Sound Design Clip",
      url: "https://vm.tiktok.com/ZMk92xSample/",
      canonicalUrl: "https://www.tiktok.com/@audiofoundry/video/745018293104",
      sourceType: "social",
      strategy: "single-stream",
      totalBytes: Math.round(sizeB),
      downloadedBytes: Math.round(sizeB),
      threads: 1,
      chunks: chunksB,
      mimeType: "video/mp4",
      formatLabel: "Ready MP4 (No Remux)",
      status: "completed",
      speedBytesPerSec: 0,
      etaSeconds: 0,
      errorCode: null,
      errorMessage: null,
      retryCount: 0,
      priority: "normal",
      wifiOnly: false,
      createdAt: Date.now() - 3 * 60 * 60 * 1000,
      completedAt: Date.now() - 2.9 * 60 * 60 * 1000,
    },
  ];
})();

export const INITIAL_MEDIA_ITEMS: MediaItem[] = [
  {
    id: "media-01",
    title: "Distributed Caching & Range Chunking Architecture",
    filename: "distributed-caching-lecture.mp4",
    sourceUrl: "https://media.example.org/lectures/distributed-caching.mp4",
    sourceType: "direct",
    sizeBytes: 214 * 1024 * 1024,
    durationSeconds: 3120,
    format: "MP4 · 1080p",
    aiCategory: "Lectures",
    tags: ["architecture", "http-range", "caching", "performance"],
    summary: [
      "Breaks down HTTP Accept-Ranges partitioning with zero-overlap temp part merging.",
      "Demonstrates why single-stream transfers outperform multi-threading below 20 MB.",
      "Covers exponential back-off retries and disk integrity checks after network drops.",
    ],
    transcript:
      "Today we cover how modern media downloaders cut time-to-first-byte. For clips under twenty megabytes, opening four sockets hurts more than it helps because TLS negotiation and parse latency dominate. Above twenty megabytes, range chunking across four to sixteen isolates saturates available bandwidth while storing resume offsets after every flush.",
    confidenceNote: "Structured engineering walkthrough covering caching and range-chunk strategies.",
    vaultLocked: false,
    createdAt: Date.now() - 2 * 24 * 60 * 60 * 1000,
  },
  {
    id: "media-02",
    title: "Analog Synth Ambient Sketch — Nocturne 04",
    filename: "nocturne-04-master.m4a",
    sourceUrl: "https://media.example.org/audio/nocturne-04-master.m4a",
    sourceType: "direct",
    sizeBytes: 18 * 1024 * 1024,
    durationSeconds: 294,
    format: "AAC · 256k",
    aiCategory: "Music",
    tags: ["ambient", "synth", "audio", "mastering"],
    summary: [
      "Extracted cleanly to AAC 256 kbps without transcoding loss or redundant remux.",
      "Features slow analog low-pass filter sweeps layered over subtle tape hiss.",
      "Tagged automatically for offline background playback and PiP listening.",
    ],
    transcript: "Instrumental ambient synthesizer recording with warm analog bass pads and sparse arpeggios.",
    confidenceNote: "Audio container with instrumental ambient track description.",
    vaultLocked: false,
    createdAt: Date.now() - 4 * 24 * 60 * 60 * 1000,
  },
  {
    id: "media-03",
    title: "Field Recording — Private Contract Briefing",
    filename: "contract-briefing-2026.m4a",
    sourceUrl: "https://media.example.org/private/contract-briefing.m4a",
    sourceType: "direct",
    sizeBytes: 26 * 1024 * 1024,
    durationSeconds: 840,
    format: "M4A · Vault",
    aiCategory: "Documents",
    tags: ["confidential", "vault"],
    summary: [
      "Locked inside the local AI Vault container.",
      "Excluded from all external cloud AI summarization calls.",
      "Requires primary PIN verification before export or inspection.",
    ],
    transcript: "Confidential briefing stored locally in the encrypted vault.",
    vaultLocked: true,
    createdAt: Date.now() - 6 * 24 * 60 * 60 * 1000,
  },
  {
    id: "media-04",
    title: "Public Travel Postcards Compilation",
    filename: "travel-postcards-2026.mp4",
    sourceUrl: "https://media.example.org/clips/travel-postcards.mp4",
    sourceType: "direct",
    sizeBytes: 42 * 1024 * 1024,
    durationSeconds: 185,
    format: "MP4 · 720p",
    aiCategory: "Tutorials",
    tags: ["travel", "camera", "clips"],
    summary: [
      "Short weekend reel with handheld city footage and color-grade notes.",
      "Decoy vault item shown when the alternate PIN is entered.",
      "Ready for offline playback.",
    ],
    transcript: "Quick clips from a weekend trip along the coast.",
    vaultLocked: true,
    isDecoy: true,
    createdAt: Date.now() - 9 * 24 * 60 * 60 * 1000,
  },
];

export const INITIAL_SCHEDULED_QUEUES: ScheduledQueueItem[] = [
  {
    id: "sched-01",
    title: "Hardware Engineering Podcast RSS",
    url: "https://feeds.example.org/hardware-eng.xml",
    type: "rss",
    scheduleLabel: "Every 6 hours",
    wifiOnly: true,
    enabled: true,
    lastRunLabel: "2 hours ago",
  },
  {
    id: "sched-02",
    title: "Saved Technical Talks Batch",
    url: "https://media.example.org/playlists/talks-2026",
    type: "playlist",
    scheduleLabel: "Nightly · 02:00",
    wifiOnly: true,
    enabled: false,
    lastRunLabel: "Yesterday",
  },
];

export const SAMPLE_PROBE_PRESETS = [
  {
    label: "Direct MP4 (Range)",
    url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
  },
  {
    label: "Short TikTok Link",
    url: "https://vm.tiktok.com/ZMk92xSample/",
  },
  {
    label: "Podcast RSS Feed",
    url: "https://feeds.example.org/engineering-digest.xml",
  },
  {
    label: "SSRF Blocked Test",
    url: "http://169.254.169.254/latest/meta-data/",
  },
];
