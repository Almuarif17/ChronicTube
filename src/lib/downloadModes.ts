import type { DownloadStrategy, FormatOption, SourceType } from "../types";

export interface DownloadModeSpec {
  id:
    | "direct-http"
    | "linkedin"
    | "youtube"
    | "tiktok"
    | "instagram"
    | "x-twitter"
    | "vimeo"
    | "github"
    | "cloud-share"
    | "rss-podcast"
    | "universal";
  name: string;
  shortLabel: string;
  category: "direct" | "social" | "cloud" | "feed";
  sourceType: SourceType;
  sampleUrl: string;
  domains: string[];
  formatsSummary: string;
  maxThreads: number;
  engineLabel: string;
  accentHex: string;
  highlights: string[];
  storeCompliant: boolean;
}

export const SUPPORTED_DOWNLOAD_MODES: DownloadModeSpec[] = [
  {
    id: "linkedin",
    name: "LinkedIn Media & Docs",
    shortLabel: "LinkedIn",
    category: "social",
    sourceType: "social",
    sampleUrl: "https://www.linkedin.com/posts/systems-engineering_architecture-activity-7290184321",
    domains: ["linkedin.com", "lnkd.in"],
    formatsSummary: "Native MP4 · Slide Deck PDF · AAC Audio",
    maxThreads: 8,
    engineLabel: "Redirect Resolver + Social Bridge",
    accentHex: "#0a84ff",
    highlights: ["Unwraps lnkd.in short links", "Extracts video posts & PDF carousels", "Zero-remux MP4 option"],
    storeCompliant: false,
  },
  {
    id: "direct-http",
    name: "Direct HTTP/HTTPS Stream",
    shortLabel: "Direct HTTP",
    category: "direct",
    sourceType: "direct",
    sampleUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    domains: ["*.mp4", "*.mkv", "*.pdf", "*.zip", "*.mp3"],
    formatsSummary: "Original Container · Resume · SHA-256",
    maxThreads: 16,
    engineLabel: "Multi-Threaded Range Chunking",
    accentHex: "#00e5ff",
    highlights: ["Single stream under 20 MB", "4–16 parallel byte-range chunks", "Pause & resume from offsets"],
    storeCompliant: true,
  },
  {
    id: "youtube",
    name: "YouTube Video & Audio",
    shortLabel: "YouTube",
    category: "social",
    sourceType: "social",
    sampleUrl: "https://youtu.be/dQw4w9WgXcQ",
    domains: ["youtube.com", "youtu.be"],
    formatsSummary: "4K/1080p MP4 · M4A · MP3 · Subtitles",
    maxThreads: 16,
    engineLabel: "yt-dlp Bridge + FFmpeg Merge",
    accentHex: "#ff3b5c",
    highlights: ["Shorts & long-form support", "SRT subtitle track export", "Playlists & audio-only"],
    storeCompliant: false,
  },
  {
    id: "tiktok",
    name: "TikTok Short Video",
    shortLabel: "TikTok",
    category: "social",
    sourceType: "social",
    sampleUrl: "https://vm.tiktok.com/ZMk92xSample/",
    domains: ["tiktok.com", "vm.tiktok.com", "vt.tiktok.com"],
    formatsSummary: "Ready MP4 · Audio Extract · Fast Probe",
    maxThreads: 4,
    engineLabel: "yt-dlp + curl-cffi Impersonation",
    accentHex: "#10f0a0",
    highlights: ["Auto-resolves vm./vt. share links", "Chrome TLS impersonation on 403", "14-day engine staleness guard"],
    storeCompliant: false,
  },
  {
    id: "instagram",
    name: "Instagram Reels & Posts",
    shortLabel: "Instagram",
    category: "social",
    sourceType: "social",
    sampleUrl: "https://www.instagram.com/reel/C9xSampleReel/",
    domains: ["instagram.com", "instagr.am"],
    formatsSummary: "HD MP4 Reel · AAC Audio",
    maxThreads: 4,
    engineLabel: "Warm Social Extractor",
    accentHex: "#f472b6",
    highlights: ["Public Reels & video posts", "Clean MP4 container selection", "Instant metadata pre-fetch"],
    storeCompliant: false,
  },
  {
    id: "x-twitter",
    name: "X (Twitter) Video",
    shortLabel: "X / Twitter",
    category: "social",
    sourceType: "social",
    sampleUrl: "https://x.com/engineers/status/184290184210",
    domains: ["x.com", "twitter.com", "t.co"],
    formatsSummary: "Multi-Bitrate MP4 · GIF-to-MP4",
    maxThreads: 4,
    engineLabel: "Redirect Resolver + HLS/MP4",
    accentHex: "#94a3b8",
    highlights: ["Unwraps t.co share links", "Picks highest progressive bitrate", "Low-latency single stream"],
    storeCompliant: false,
  },
  {
    id: "vimeo",
    name: "Vimeo Studio Streams",
    shortLabel: "Vimeo",
    category: "social",
    sourceType: "social",
    sampleUrl: "https://vimeo.com/76979871",
    domains: ["vimeo.com", "player.vimeo.com"],
    formatsSummary: "1080p/4K MP4 · AAC Audio",
    maxThreads: 8,
    engineLabel: "Progressive Range Bridge",
    accentHex: "#38bdf8",
    highlights: ["High-bitrate creative masters", "Optional chapter/note extraction", "Ready MP4 passthrough"],
    storeCompliant: false,
  },
  {
    id: "github",
    name: "GitHub Releases & Assets",
    shortLabel: "GitHub",
    category: "direct",
    sourceType: "direct",
    sampleUrl: "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp",
    domains: ["github.com", "raw.githubusercontent.com"],
    formatsSummary: "Binaries · ZIP · Tarball · Docs",
    maxThreads: 16,
    engineLabel: "Range Chunk + Checksum Verify",
    accentHex: "#c084fc",
    highlights: ["SHA-256 integrity verification", "Fast 16-thread release fetch", "Store-build policy compliant"],
    storeCompliant: true,
  },
  {
    id: "cloud-share",
    name: "Cloud Storage Share Links",
    shortLabel: "Cloud Share",
    category: "cloud",
    sourceType: "direct",
    sampleUrl: "https://drive.google.com/file/d/1SampleAssetId/view",
    domains: ["drive.google.com", "dropbox.com", "1drv.ms"],
    formatsSummary: "Direct Relay · >1 GB Cloud Stream",
    maxThreads: 16,
    engineLabel: "Cloud-to-Cloud SSRF Worker",
    accentHex: "#ffaa00",
    highlights: ["Bypasses device storage for >1 GB", "Strict RFC-1918 SSRF guard", "Resumable 8 MB transfer blocks"],
    storeCompliant: true,
  },
  {
    id: "rss-podcast",
    name: "RSS & Podcast Feeds",
    shortLabel: "RSS / Podcast",
    category: "feed",
    sourceType: "rss",
    sampleUrl: "https://feeds.example.org/engineering-digest.xml",
    domains: ["*.xml", "*.rss", "*.atom", "/feed"],
    formatsSummary: "MP3/M4A Enclosures · Auto-Sync",
    maxThreads: 4,
    engineLabel: "Scheduled Wi-Fi Enclosure Sync",
    accentHex: "#fbbf24",
    highlights: ["Auto-queues new episodes", "Wi-Fi-only scheduled sync", "AI summary & smart tagging"],
    storeCompliant: true,
  },
  {
    id: "universal",
    name: "Universal Web & Media Extractor",
    shortLabel: "Any Website",
    category: "social",
    sourceType: "social",
    sampleUrl: "https://www.reddit.com/r/videos/",
    domains: ["reddit.com", "twitch.tv", "soundcloud.com", "facebook.com", "dailymotion.com", "pinterest.com", "bandcamp.com", "*"],
    formatsSummary: "MP4 · WebM · MP3 · M4A · Original",
    maxThreads: 16,
    engineLabel: "Adaptive Universal Bridge",
    accentHex: "#64748b",
    highlights: ["No fixed platform limit", "Auto-detects direct streams & embeds", "Supports thousands of public sites"],
    storeCompliant: false,
  },
];

export function getModeSpecById(id?: string): DownloadModeSpec {
  return SUPPORTED_DOWNLOAD_MODES.find((m) => m.id === id) ?? SUPPORTED_DOWNLOAD_MODES[1];
}

export function getDefaultFormatsForMode(modeId: DownloadModeSpec["id"]): FormatOption[] {
  if (modeId === "linkedin") {
    return [
      { id: "li-mp4-1080", label: "LinkedIn Native MP4", ext: "mp4", resolution: "1080p", estimatedMb: 28.4, requiresFfmpeg: false },
      { id: "li-pdf-doc", label: "Carousel / Document PDF", ext: "pdf", resolution: "Vector", estimatedMb: 6.2, requiresFfmpeg: false },
      { id: "li-audio-aac", label: "Audio Extract (AAC)", ext: "m4a", resolution: "192 kbps", estimatedMb: 4.1, requiresFfmpeg: true },
      { id: "li-mp4-720", label: "LinkedIn Compact MP4", ext: "mp4", resolution: "720p", estimatedMb: 14.0, requiresFfmpeg: false },
    ];
  }
  if (modeId === "youtube") {
    return [
      { id: "yt-mp4-1080", label: "Full HD MP4", ext: "mp4", resolution: "1080p", estimatedMb: 64.5, requiresFfmpeg: false },
      { id: "yt-mp4-4k", label: "Ultra HD Master", ext: "mp4", resolution: "2160p", estimatedMb: 248.0, requiresFfmpeg: true },
      { id: "yt-audio-m4a", label: "Audio Only (M4A)", ext: "m4a", resolution: "192 kbps", estimatedMb: 8.6, requiresFfmpeg: true },
      { id: "yt-srt", label: "Subtitles + Audio", ext: "srt", resolution: "UTF-8", estimatedMb: 0.4, requiresFfmpeg: false },
    ];
  }
  if (modeId === "rss-podcast") {
    return [
      { id: "rss-mp3", label: "Episode MP3", ext: "mp3", resolution: "192 kbps", estimatedMb: 42.0, requiresFfmpeg: false },
      { id: "rss-m4a", label: "Chaptered AAC", ext: "m4a", resolution: "128 kbps", estimatedMb: 28.0, requiresFfmpeg: true },
    ];
  }
  return [
    { id: "best-mp4", label: "Ready MP4 (No Remux)", ext: "mp4", resolution: "1080p", estimatedMb: 18.5, requiresFfmpeg: false },
    { id: "hd-720", label: "Compact MP4", ext: "mp4", resolution: "720p", estimatedMb: 9.2, requiresFfmpeg: false },
    { id: "audio-aac", label: "Audio Only (AAC)", ext: "m4a", resolution: "192 kbps", estimatedMb: 3.1, requiresFfmpeg: true },
    { id: "audio-mp3", label: "Extract MP3", ext: "mp3", resolution: "320 kbps", estimatedMb: 4.8, requiresFfmpeg: true },
  ];
}

export function suggestFolderForStrategy(strategy: DownloadStrategy, modeId?: string): string {
  if (modeId === "linkedin") return "LinkedIn/";
  if (modeId === "rss-podcast") return "Podcasts/";
  if (modeId === "github") return "Releases/";
  if (strategy === "cloud-relay") return "CloudRelay/";
  return "Downloads/";
}
