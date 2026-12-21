import "package:chronictube/domain/models.dart";
import "package:chronictube/services/chunk_planner.dart";
import "package:flutter_test/flutter_test.dart";

void main() {
  group("ChunkPlanner", () {
    test("selects singleStream below 20 MB threshold", () {
      final strategy = ChunkPlanner.selectStrategy(
        totalBytes: 5 * 1024 * 1024,
        acceptRanges: true,
        sourceType: SourceType.direct,
      );
      expect(strategy, DownloadStrategy.singleStream);
    });

    test("selects chunked at or above 20 MB when Accept-Ranges is true", () {
      final strategy = ChunkPlanner.selectStrategy(
        totalBytes: ChunkPlanner.chunkThresholdBytes,
        acceptRanges: true,
        sourceType: SourceType.direct,
      );
      expect(strategy, DownloadStrategy.chunked);
    });

    test("selects singleStream when server lacks Accept-Ranges support", () {
      final strategy = ChunkPlanner.selectStrategy(
        totalBytes: 50 * 1024 * 1024,
        acceptRanges: false,
        sourceType: SourceType.direct,
      );
      expect(strategy, DownloadStrategy.singleStream);
    });

    test("selects socialBridge for social media URLs", () {
      final strategy = ChunkPlanner.selectStrategy(
        totalBytes: 0,
        acceptRanges: false,
        sourceType: SourceType.social,
      );
      expect(strategy, DownloadStrategy.socialBridge);
    });

    test("produces contiguous non-overlapping byte ranges", () {
      const total = 100 * 1024 * 1024 + 13;
      final chunks = ChunkPlanner.planByteChunks(total, 8);
      expect(chunks.length, 8);
      expect(chunks.first.startByte, 0);
      expect(chunks.last.endByte, total - 1);

      var covered = 0;
      for (var i = 0; i < chunks.length; i++) {
        if (i > 0) {
          expect(chunks[i].startByte, chunks[i - 1].endByte + 1);
        }
        covered += chunks[i].length;
      }
      expect(covered, total);
    });

    test("clamps thread count between 1 and 16", () {
      const total = 100 * 1024 * 1024;
      expect(ChunkPlanner.planByteChunks(total, 0).length, 1);
      expect(ChunkPlanner.planByteChunks(total, 64).length, 16);
    });

    test("computes bounded exponential backoff delays", () {
      expect(ChunkPlanner.computeBackoffMs(0), 1000);
      expect(ChunkPlanner.computeBackoffMs(1), 2000);
      expect(ChunkPlanner.computeBackoffMs(2), 4000);
      expect(ChunkPlanner.computeBackoffMs(9), 32000);
    });

    test("sanitizes invalid filename characters cleanly", () {
      final name = ChunkPlanner.sanitizeFilename('Demo: Video / *? "Test"', "mp4");
      expect(name.endsWith(".mp4"), isTrue);
      expect(name.contains(":"), isFalse);
      expect(name.contains("/"), isFalse);
      expect(name.contains("*"), isFalse);
      expect(name.contains("?"), isFalse);
      expect(name.contains('"'), isFalse);
    });
  });
}
