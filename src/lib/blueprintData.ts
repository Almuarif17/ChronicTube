export const SPEED_PLAN_ROWS = [
  { stage: "Detect", problem: "User taps, then waits for extraction", optimization: "Pre-fetch metadata on clipboard detection; cache by video ID for 30 min." },
  { stage: "Resolve", problem: "Short links add redirects", optimization: "Resolve once via HEAD follow and store the canonical URL." },
  { stage: "Extract", problem: "Python start-up and extractor load", optimization: "Keep engine process warm in Application.onCreate; lazy-extractor build." },
  { stage: "Download", problem: "Over-engineering small files", optimization: "Single stream under ~20 MB; range-chunk engine (4–16 threads) for large files." },
  { stage: "Post-process", problem: "Needless FFmpeg remux", optimization: "Pick a ready MP4 format; run FFmpeg only for audio extraction or merging." },
  { stage: "Resilience", problem: "Slow retries", optimization: "Exponential back-off, max 3 tries, then surface the engine update button." },
];

export const TIKTOK_DIAGNOSTIC_MATRIX = [
  {
    code: "EXTRACTOR_OUTDATED" as const,
    symptom: '"Unable to extract webpage video data" / "universal data for rehydration"',
    mechanism: "Extractor parses JSON embedded in page; site layout changed.",
    fix: "Update yt-dlp (stable, then nightly) via one-tap in-app updater.",
  },
  {
    code: "FORBIDDEN" as const,
    symptom: "HTTP 403 right away",
    mechanism: "Target checks the TLS/browser fingerprint of the HTTP client.",
    fix: "Enable curl-cffi browser impersonation (--impersonate chrome) and keep target current.",
  },
  {
    code: "GEO_BLOCKED" as const,
    symptom: "HTTP 451 / 403 only in some regions",
    mechanism: "Regional geo-blocking on upstream CDN edge.",
    fix: "Optional user proxy setting with a plain, honest error message.",
  },
  {
    code: "NETWORK" as const,
    symptom: "vm. / vt.tiktok.com short links fail",
    mechanism: "Short share links must resolve redirects to the video page first.",
    fix: "Follow redirects via HEAD before extraction and cache canonical URL.",
  },
  {
    code: "PRIVATE" as const,
    symptom: "Private or removed video",
    mechanism: "No public media payload available.",
    fix: "Detect error text and render a clear message without retry loops.",
  },
];

export const DEV_PHASES = [
  { phase: "Phase 1", days: "Days 1–2", title: "Architecture & Schemas", detail: "Clean Architecture, Riverpod, Isar/Drift schema including engine_version, metadata_cache, and source_type." },
  { phase: "Phase 2", days: "Days 3–6", title: "Hybrid Download Engine", detail: "Range-chunk engine + foreground service; fast single-stream path for files under 20 MB." },
  { phase: "Phase 3", days: "Days 7–10", title: "Clipboard Pre-Fetch UX", detail: "Clipboard detector with 30-min metadata pre-fetch and one-tap Material 3 bottom sheet." },
  { phase: "Phase 3b", days: "Days 11–13", title: "Social-Video Engine Bridge", detail: "youtubedl-android bridge, runtime updater, error mapping, and 14-day health badge." },
  { phase: "Phase 4", days: "Days 14–18", title: "FFmpeg & AI Layer", detail: "Audio extraction conversion and Gemini / Whisper summaries with auto-categorization." },
  { phase: "Phase 5", days: "Days 19–23", title: "Cloud Relay & Monetization", detail: "Cloud-to-cloud streaming worker, SSRF guard, and RevenueCat / direct licence paywall." },
];

export const PROMPT_LIBRARY = [
  {
    id: "prompt-a",
    label: "Prompt A",
    title: "Master Blueprint & Folder Architecture",
    content: `Act as a Principal Mobile Architect. I am building a Flutter app: a Smart Media Downloader, Format Converter and AI File Vault, with an OPTIONAL Android-only "social video engine" module. Use Clean Architecture + Riverpod. Output the directory tree first, then complete Dart models for Isar/Drift:
1. DownloadTask: url, canonicalUrl, sourceType (direct|social), totalBytes, downloadedBytes, chunkOffsets, status, mimeType, errorCode, retryCount.
2. MetadataCache: videoId, title, thumbnail, formats, fetchedAt (30 min TTL).
3. MediaItem: localPath, aiCategory, transcript, summary, vaultLocked.
4. EngineStatus: ytdlpVersion, installedAt, channel (stable|nightly), lastCheck.
5. ScheduledQueue.
Add a feature flag layer (FeatureFlags.socialEngine) so the Store build compiles without the engine. Explain the folder boundaries that make that possible.`,
  },
  {
    id: "prompt-b",
    label: "Prompt B",
    title: "Smart Clipboard, Coordinator & Chunk Downloader",
    content: `Using the architecture from Prompt A, write production-ready Dart for:
1. SmartClipboardService: on app resume, read the clipboard; classify as direct media URL (MP4, MP3, MKV, PDF, ZIP) or supported video-page link; resolve short links by following redirects (HEAD); IMMEDIATELY start a metadata pre-fetch (size, MIME, title, thumbnail) and cache it by video ID; expose a Riverpod stream that triggers a one-tap bottom sheet with the data ready.
2. DownloadCoordinator: choose strategy by size - under 20 MB use a single Dio stream; above that check Accept-Ranges and use MultiThreadedDownloader.
3. MultiThreadedDownloader: Dio + Isolates, 4 chunks (16 in Turbo), temp part files, throttled progress updates, pause/resume from stored offsets, verify total size, merge cleanly, retry each chunk 3 times with back-off.
Include unit tests for chunk planning and resume.`,
  },
  {
    id: "prompt-c",
    label: "Prompt C",
    title: "Cloud-to-Cloud Worker & AI Auto-Organizer",
    content: `Build the Pro differentiators:
1. Cloudflare Worker (JavaScript): accept an authenticated request with a direct media URL and the user's Google Drive OAuth token; stream the source into Drive using resumable upload without touching the phone. Validate the URL scheme, block private IP ranges (SSRF), enforce a size limit, and refresh tokens safely. Return progress and a Drive file ID.
2. Flutter AiOrganizerService: send filename and extracted audio (or a transcript from on-device Whisper) to the Gemini API; return JSON {category: Lectures|Music|Tutorials|Documents, tags[], summary: 3 bullets}. Handle rate limits, offline queueing, and never upload vault-locked files.`,
  },
  {
    id: "prompt-d",
    label: "Prompt D",
    title: "Social-Video Engine Bridge (Android Direct Build)",
    content: `Prompt D (new) - Social video engine bridge (Android, Direct build only). Write a Kotlin plugin for Flutter using youtubedl-android (with its ffmpeg and aria2c modules) exposing a MethodChannel + EventChannel:
getInfo(url) -> JSON {id, title, thumbnail, duration, formats[]}
download(url, formatId, outputDir) -> progress events (percent, speed, eta)
cancel(taskId), version(), updateEngine(channel: stable|nightly)
Requirements: initialise the engine in Application.onCreate so it is warm; run on a background dispatcher; enable browser impersonation when available; map errors to codes (EXTRACTOR_OUTDATED, FORBIDDEN, GEO_BLOCKED, PRIVATE, NETWORK); on EXTRACTOR_OUTDATED auto-run updateEngine then retry once; set extractNativeLibs=true and ABI filters in Gradle. Provide the Dart wrapper, and a Riverpod provider that shows an "Update engine" banner when the installed version is older than 14 days.`,
  },
];

export const PRICING_CURRENCIES = {
  USD: { symbol: "$", month: "3.99", year: "24.99", lifetime: "49.99", note: "Global baseline" },
  NGN: { symbol: "₦", month: "2,900", year: "19,500", lifetime: "39,000", note: "Localized emerging-market pricing" },
  EUR: { symbol: "€", month: "3.99", year: "24.99", lifetime: "49.99", note: "EU localized pricing" },
  GBP: { symbol: "£", month: "3.49", year: "21.99", lifetime: "42.99", note: "UK localized pricing" },
} as const;
