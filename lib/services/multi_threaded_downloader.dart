import "dart:async";
import "dart:io";
import "package:dio/dio.dart";
import "../domain/models.dart";
import "chunk_planner.dart";

typedef ProgressCallback = void Function(
    int downloadedBytes, double speedBytesPerSec);

class _RangeUnsupportedException implements Exception {
  const _RangeUnsupportedException();
}

class MultiThreadedDownloader {
  final Dio _dio;

  MultiThreadedDownloader({Dio? dio})
      : _dio = dio ??
            Dio(
              BaseOptions(
                connectTimeout: const Duration(seconds: 15),
                receiveTimeout: const Duration(minutes: 5),
                followRedirects: true,
              ),
            );

  Future<File> downloadTask({
    required DownloadTask task,
    required String targetPath,
    required int maxRetries,
    required CancelToken cancelToken,
    required ProgressCallback onProgress,
  }) async {
    final outFile = File(targetPath);
    await outFile.parent.create(recursive: true);

    if (task.strategy == DownloadStrategy.singleStream ||
        task.chunks.length <= 1) {
      return _downloadSingleStream(
        task: task,
        outFile: outFile,
        cancelToken: cancelToken,
        onProgress: onProgress,
      );
    }

    final partDir = Directory("${outFile.path}.parts");
    await partDir.create(recursive: true);

    final startedAt = DateTime.now();

    Future<void> runChunk(ChunkSegment chunk) async {
      final partFile = File("${partDir.path}/part_${chunk.index}.tmp");
      var existingLen = await partFile.exists() ? await partFile.length() : 0;
      // A stale or oversized segment is unsafe to append to or merge.
      if (existingLen > chunk.length) {
        await partFile.delete();
        existingLen = 0;
      }
      chunk.downloadedBytes = existingLen;
      if (existingLen == chunk.length) {
        chunk.completed = true;
        return;
      }

      var attempt = 0;
      while (true) {
        try {
          final start = chunk.startByte + chunk.downloadedBytes;
          final response = await _dio.get<ResponseBody>(
            task.canonicalUrl,
            options: Options(
              responseType: ResponseType.stream,
              headers: {"Range": "bytes=$start-${chunk.endByte}"},
            ),
            cancelToken: cancelToken,
          );

          final expectedRange = "bytes $start-${chunk.endByte}/";
          final contentRange =
              response.headers.value("content-range")?.toLowerCase();
          if (response.statusCode != HttpStatus.partialContent ||
              contentRange == null ||
              !contentRange.startsWith(expectedRange)) {
            final responseStream = response.data?.stream;
            if (responseStream != null) {
              await responseStream.listen((_) {}).cancel();
            }
            throw const _RangeUnsupportedException();
          }

          final sink = partFile.openWrite(mode: FileMode.append);
          try {
            final stream = response.data?.stream;
            if (stream == null) {
              throw StateError(
                  "Empty response stream for chunk ${chunk.index}.");
            }
            await for (final data in stream) {
              sink.add(data);
              chunk.downloadedBytes += data.length;
              final totalDl =
                  task.chunks.fold<int>(0, (s, c) => s + c.downloadedBytes);
              final elapsedSec = DateTime.now()
                      .difference(startedAt)
                      .inMilliseconds
                      .clamp(1, 1 << 30) /
                  1000.0;
              onProgress(totalDl, totalDl / elapsedSec);
            }
            await sink.flush();
          } finally {
            await sink.close();
          }
          chunk.completed = true;
          return;
        } on _RangeUnsupportedException {
          rethrow;
        } on DioException catch (e) {
          if (CancelToken.isCancel(e)) {
            rethrow;
          }
          attempt++;
          if (attempt > maxRetries) rethrow;
          await Future.delayed(Duration(
              milliseconds: ChunkPlanner.computeBackoffMs(attempt - 1)));
        } catch (_) {
          attempt++;
          if (attempt > maxRetries) rethrow;
          await Future.delayed(Duration(
              milliseconds: ChunkPlanner.computeBackoffMs(attempt - 1)));
        }
      }
    }

    try {
      await Future.wait(task.chunks.map(runChunk));
    } on _RangeUnsupportedException {
      // Some hosts advertise byte ranges but ignore them on GET. Never merge
      // such responses as if they were segments; safely restart as one stream.
      if (await partDir.exists()) await partDir.delete(recursive: true);
      for (final chunk in task.chunks) {
        chunk.downloadedBytes = 0;
        chunk.completed = false;
      }
      task.downloadedBytes = 0;
      return _downloadSingleStream(
        task: task,
        outFile: outFile,
        cancelToken: cancelToken,
        onProgress: onProgress,
      );
    }

    // Verify that each saved segment is exactly its declared byte range.
    for (final chunk in task.chunks) {
      final partFile = File("${partDir.path}/part_${chunk.index}.tmp");
      if (!await partFile.exists() || await partFile.length() != chunk.length) {
        throw StateError(
            "Downloaded byte-range segment ${chunk.index} is incomplete.");
      }
    }

    // Merge verified byte-range parts cleanly in index order
    final mergedSink = outFile.openWrite(mode: FileMode.write);
    for (final chunk in task.chunks) {
      final partFile = File("${partDir.path}/part_${chunk.index}.tmp");
      await mergedSink.addStream(partFile.openRead());
    }
    await mergedSink.flush();
    await mergedSink.close();

    // Verify final merged byte length before removing temp parts
    final finalSize = await outFile.length();
    if (task.totalBytes > 0 && finalSize != task.totalBytes) {
      throw StateError(
          "Merged file size mismatch: expected ${task.totalBytes}, got $finalSize.");
    }
    await partDir.delete(recursive: true);
    return outFile;
  }

  Future<File> _downloadSingleStream({
    required DownloadTask task,
    required File outFile,
    required CancelToken cancelToken,
    required ProgressCallback onProgress,
  }) async {
    final startedAt = DateTime.now();
    await _dio.download(
      task.canonicalUrl,
      outFile.path,
      cancelToken: cancelToken,
      onReceiveProgress: (received, total) {
        final elapsedSec = DateTime.now()
                .difference(startedAt)
                .inMilliseconds
                .clamp(1, 1 << 30) /
            1000.0;
        onProgress(received, received / elapsedSec);
      },
    );
    return outFile;
  }
}
