import "dart:io";
import "dart:math";
import "package:crypto/crypto.dart";
import "../domain/models.dart";

class ChunkPlanner {
  static const int chunkThresholdBytes = 20 * 1024 * 1024; // 20 MB

  static DownloadStrategy selectStrategy({
    required int totalBytes,
    required bool acceptRanges,
    required SourceType sourceType,
  }) {
    if (sourceType == SourceType.social) return DownloadStrategy.socialBridge;
    if (totalBytes >= chunkThresholdBytes && acceptRanges) {
      return DownloadStrategy.chunked;
    }
    return DownloadStrategy.singleStream;
  }

  /// Splits [totalBytes] into contiguous, non-overlapping inclusive byte ranges.
  static List<ChunkSegment> planByteChunks(int totalBytes, int requestedThreads) {
    if (totalBytes <= 0) return [];
    final threads = max(1, min(16, requestedThreads));
    if (threads == 1 || totalBytes < chunkThresholdBytes) {
      return [ChunkSegment(index: 0, startByte: 0, endByte: totalBytes - 1)];
    }

    final chunkSize = (totalBytes / threads).ceil();
    final segments = <ChunkSegment>[];
    for (var i = 0; i < threads; i++) {
      final start = i * chunkSize;
      if (start >= totalBytes) break;
      final end = min(totalBytes - 1, start + chunkSize - 1);
      segments.add(ChunkSegment(index: i, startByte: start, endByte: end));
    }
    return segments;
  }

  /// Exponential backoff delay in milliseconds (max 3 attempts by default).
  static int computeBackoffMs(int attemptIndex) {
    return (1000 * pow(2, attemptIndex.clamp(0, 5))).toInt();
  }

  static Future<String> computeFileSha256(File file) async {
    final digest = await sha256.bind(file.openRead()).first;
    return digest.toString();
  }

  static String formatBytes(int bytes) {
    if (bytes <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB", "TB"];
    var value = bytes.toDouble();
    var idx = 0;
    while (value >= 1024 && idx < units.length - 1) {
      value /= 1024;
      idx++;
    }
    return "${value.toStringAsFixed(idx == 0 ? 0 : 1)} ${units[idx]}";
  }

  static String sanitizeFilename(String raw, String ext) {
    final cleaned = raw
        .replaceAll(RegExp(r'[<>:"/\\|?*\x00-\x1F]'), "_")
        .replaceAll(RegExp(r"\s+"), " ")
        .trim();
    final base = cleaned.isEmpty ? "chronictube_media" : cleaned;
    final truncated = base.length > 80 ? base.substring(0, 80) : base;
    return "$truncated.$ext";
  }
}
