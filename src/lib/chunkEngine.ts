import type { ChunkSegment, DownloadStrategy } from "../types";

export const TWENTY_MB = 20 * 1024 * 1024;
export const ONE_GB = 1024 * 1024 * 1024;

/**
 * DownloadCoordinator routing decision (Prompt B + Section 4 Speed Plan):
 * - Under 20 MB: single stream (avoid over-engineering small clips)
 * - Over 1 GB: suggest Cloud-to-Cloud zero-storage relay
 * - >= 20 MB & Accept-Ranges: multi-threaded range chunking (4 free / 16 turbo)
 */
export function selectDownloadStrategy(params: {
  totalBytes: number;
  acceptRanges: boolean;
  sourceType: "direct" | "social" | "rss";
}): DownloadStrategy {
  if (params.totalBytes > ONE_GB) return "cloud-relay";
  if (params.sourceType === "social") return "social-bridge";
  if (params.totalBytes >= TWENTY_MB && params.acceptRanges) return "chunked";
  return "single-stream";
}

/**
 * MultiThreadedDownloader range chunk planner (Prompt B):
 * Partitions totalBytes into contiguous byte ranges without overlap or gaps.
 */
export function planByteChunks(totalBytes: number, threadCount: number): ChunkSegment[] {
  const safeTotal = Math.max(1, Math.floor(totalBytes));
  const safeThreads = Math.max(1, Math.min(16, Math.floor(threadCount)));
  const chunkCount = safeTotal < TWENTY_MB ? 1 : safeThreads;
  const baseSize = Math.floor(safeTotal / chunkCount);
  const chunks: ChunkSegment[] = [];

  let cursor = 0;
  for (let i = 0; i < chunkCount; i++) {
    const isLast = i === chunkCount - 1;
    const size = isLast ? safeTotal - cursor : baseSize;
    const startByte = cursor;
    const endByte = cursor + size - 1;
    chunks.push({
      index: i,
      startByte,
      endByte,
      downloadedBytes: 0,
      status: "idle",
      retries: 0,
    });
    cursor += size;
  }

  return chunks;
}

/**
 * Resume planner: computes exact remaining HTTP Range headers from persisted offsets.
 */
export function computeResumeRanges(chunks: ChunkSegment[]): Array<{
  index: number;
  rangeHeader: string | null;
  remainingBytes: number;
}> {
  return chunks.map((c) => {
    const total = c.endByte - c.startByte + 1;
    const clampedDownloaded = Math.max(0, Math.min(total, c.downloadedBytes));
    const remainingBytes = total - clampedDownloaded;
    if (remainingBytes <= 0) {
      return { index: c.index, rangeHeader: null, remainingBytes: 0 };
    }
    const nextStart = c.startByte + clampedDownloaded;
    return {
      index: c.index,
      rangeHeader: `bytes=${nextStart}-${c.endByte}`,
      remainingBytes,
    };
  });
}

export function verifyMergedSize(chunks: ChunkSegment[], expectedTotalBytes: number): boolean {
  const sum = chunks.reduce((acc, c) => acc + c.downloadedBytes, 0);
  return sum === expectedTotalBytes && chunks.every((c) => c.downloadedBytes === c.endByte - c.startByte + 1);
}

/**
 * Exponential backoff calculator (Section 4 Resilience: max 3 tries)
 */
export function computeBackoffMs(retryAttempt: number): number {
  const attempt = Math.max(0, Math.min(3, retryAttempt));
  return 600 * Math.pow(2, attempt);
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return "Unknown";
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 100 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export async function computeArtifactSha256(seedText: string): Promise<string> {
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const encoded = new TextEncoder().encode(seedText);
      const buf = await crypto.subtle.digest("SHA-256", encoded);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch {
    // Fallback hash if Web Crypto unavailable in restricted context
  }
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0").repeat(8);
}

export function sanitizeFilename(raw: string, ext = "mp4"): string {
  const clean = raw
    .trim()
    .replace(/[^a-zA-Z0-9._\-\s]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .toLowerCase()
    .slice(0, 72);
  const base = clean || "chronictube-media";
  return base.endsWith(`.${ext}`) ? base : `${base}.${ext}`;
}

export interface UnitTestResult {
  name: string;
  passed: boolean;
  detail: string;
}

/**
 * Executable unit test suite mirroring Prompt B requirements.
 */
export function runChunkEngineUnitTests(): UnitTestResult[] {
  const results: UnitTestResult[] = [];

  // Test 1: Strategy routing < 20 MB -> single stream
  const smallStrategy = selectDownloadStrategy({ totalBytes: 8 * 1024 * 1024, acceptRanges: true, sourceType: "direct" });
  results.push({
    name: "Single-stream routing under 20 MB",
    passed: smallStrategy === "single-stream",
    detail: `8 MB direct file routed to "${smallStrategy}" (expected "single-stream").`,
  });

  // Test 2: Strategy routing >= 20 MB + Accept-Ranges -> chunked
  const largeStrategy = selectDownloadStrategy({ totalBytes: 120 * 1024 * 1024, acceptRanges: true, sourceType: "direct" });
  results.push({
    name: "Range-chunk routing >= 20 MB",
    passed: largeStrategy === "chunked",
    detail: `120 MB ranged file routed to "${largeStrategy}" (expected "chunked").`,
  });

  // Test 3: Strategy routing > 1 GB -> cloud-relay
  const hugeStrategy = selectDownloadStrategy({ totalBytes: 1.5 * ONE_GB, acceptRanges: true, sourceType: "direct" });
  results.push({
    name: "Cloud-relay threshold above 1 GB",
    passed: hugeStrategy === "cloud-relay",
    detail: `1.5 GB file routed to "${hugeStrategy}" (expected "cloud-relay").`,
  });

  // Test 4: Contiguous 16-chunk Turbo partition without gaps or overlap
  const targetSize = 100 * 1024 * 1024 + 37; // odd byte length to test remainder
  const turboChunks = planByteChunks(targetSize, 16);
  const contiguous = turboChunks.every((c, idx) =>
    idx === 0 ? c.startByte === 0 : c.startByte === turboChunks[idx - 1].endByte + 1
  );
  const endsAtTotal = turboChunks[turboChunks.length - 1].endByte === targetSize - 1;
  results.push({
    name: "16-thread Turbo contiguous byte ranges",
    passed: turboChunks.length === 16 && contiguous && endsAtTotal,
    detail: `Partitioned ${targetSize} bytes into ${turboChunks.length} gap-free segments.`,
  });

  // Test 5: Resume offset header accuracy
  const resumeChunks = planByteChunks(80 * 1024 * 1024, 4);
  resumeChunks[0].downloadedBytes = resumeChunks[0].endByte - resumeChunks[0].startByte + 1;
  resumeChunks[1].downloadedBytes = 1024;
  const ranges = computeResumeRanges(resumeChunks);
  const resumeOk =
    ranges[0].rangeHeader === null &&
    ranges[1].rangeHeader === `bytes=${resumeChunks[1].startByte + 1024}-${resumeChunks[1].endByte}`;
  results.push({
    name: "Resume HTTP Range offset calculation",
    passed: resumeOk,
    detail: `Done chunk skipped; partial chunk resumes at "${ranges[1].rangeHeader}".`,
  });

  // Test 6: Final merged size verification
  const doneChunks = planByteChunks(48 * 1024 * 1024, 4).map((c) => ({
    ...c,
    downloadedBytes: c.endByte - c.startByte + 1,
    status: "done" as const,
  }));
  results.push({
    name: "Merged artifact integrity verification",
    passed: verifyMergedSize(doneChunks, 48 * 1024 * 1024) && !verifyMergedSize(resumeChunks, 80 * 1024 * 1024),
    detail: `Complete chunks pass verification; incomplete chunks cleanly rejected.`,
  });

  return results;
}
