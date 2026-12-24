import "dart:io";
import "dart:typed_data";

import "package:crypto/crypto.dart";
import "package:dio/dio.dart";
import "package:flutter_test/flutter_test.dart";
import "package:chronictube/domain/models.dart";
import "package:chronictube/services/chunk_planner.dart";
import "package:chronictube/services/multi_threaded_downloader.dart";

void main() {
  group("MultiThreadedDownloader local HTTP integration", () {
    late HttpServer server;
    late Uint8List payload;
    late Directory tempDir;
    late int rangedRequests;
    final attemptsByRange = <String, int>{};
    var ignoreRange = false;
    var malformedContentRange = false;
    var failEachRangeOnce = false;

    setUp(() async {
      payload = Uint8List.fromList(List<int>.generate(
        ChunkPlanner.chunkThresholdBytes + 73,
        (index) => (index * 31 + 7) % 251,
        growable: false,
      ));
      rangedRequests = 0;
      attemptsByRange.clear();
      ignoreRange = false;
      malformedContentRange = false;
      failEachRangeOnce = false;
      tempDir = await Directory.systemTemp.createTemp("chronictube-http-");
      server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
      server.listen((request) async {
        if (request.method == "HEAD") {
          request.response.statusCode = HttpStatus.ok;
          request.response.headers.set(HttpHeaders.acceptRangesHeader, "bytes");
          request.response.headers.contentType = ContentType.binary;
          request.response.contentLength = payload.length;
          await request.response.close();
          return;
        }
        final range = request.headers.value(HttpHeaders.rangeHeader);
        if (range == null) {
          request.response.statusCode = HttpStatus.ok;
          request.response.contentLength = payload.length;
          request.response.add(payload);
          await request.response.close();
          return;
        }

        rangedRequests++;
        final match = RegExp(r"^bytes=(\d+)-(\d+)$").firstMatch(range);
        if (match == null) {
          request.response.statusCode = HttpStatus.badRequest;
          await request.response.close();
          return;
        }
        final start = int.parse(match.group(1)!);
        final end = int.parse(match.group(2)!);
        if (start < 0 || end >= payload.length || start > end) {
          request.response.statusCode = HttpStatus.requestedRangeNotSatisfiable;
          await request.response.close();
          return;
        }

        if (ignoreRange) {
          request.response.statusCode = HttpStatus.ok;
          request.response.contentLength = payload.length;
          request.response.add(payload);
          await request.response.close();
          return;
        }

        final key = "$start-$end";
        final attempt = (attemptsByRange[key] ?? 0) + 1;
        attemptsByRange[key] = attempt;
        if (failEachRangeOnce && attempt == 1) {
          request.response.statusCode = HttpStatus.serviceUnavailable;
          await request.response.close();
          return;
        }

        final body = payload.sublist(start, end + 1);
        request.response.statusCode = HttpStatus.partialContent;
        request.response.headers.set(
          HttpHeaders.contentRangeHeader,
          malformedContentRange
              ? "bytes 0-${body.length - 1}/${payload.length}"
              : "bytes $start-$end/${payload.length}",
        );
        request.response.contentLength = body.length;
        request.response.add(body);
        await request.response.close();
      });
    });

    tearDown(() async {
      await server.close(force: true);
      if (await tempDir.exists()) await tempDir.delete(recursive: true);
    });

    DownloadTask taskFor(String path, {int threads = 4}) {
      final url = "http://${server.address.address}:${server.port}/$path";
      final chunks = ChunkPlanner.planByteChunks(payload.length, threads);
      return DownloadTask(
        id: "test-$path",
        title: "Fixture",
        url: url,
        canonicalUrl: url,
        sourceType: SourceType.direct,
        strategy: DownloadStrategy.chunked,
        formatId: "fixture",
        formatLabel: "binary",
        totalBytes: payload.length,
        threads: threads,
        chunks: chunks,
        createdAt: DateTime.now(),
      );
    }

    Future<File> run(DownloadTask task, String name) =>
        MultiThreadedDownloader().downloadTask(
          task: task,
          targetPath: "${tempDir.path}/$name.bin",
          maxRetries: 1,
          cancelToken: CancelToken(),
          onProgress: (_, __) {},
        );

    Future<void> expectPayload(File output) async {
      expect(await output.length(), payload.length);
      final got = await sha256.bind(output.openRead()).first;
      expect(got, sha256.convert(payload));
    }

    test("downloads and merges valid parallel byte ranges", () async {
      final task = taskFor("valid");
      final output = await run(task, "valid");
      await expectPayload(output);
      expect(rangedRequests, 4);
      expect(await Directory("${output.path}.parts").exists(), isFalse);
    });

    test("falls back to one stream when server ignores Range", () async {
      ignoreRange = true;
      final task = taskFor("ignore-range");
      final output = await run(task, "fallback");
      await expectPayload(output);
      expect(rangedRequests, greaterThan(0));
      expect(await Directory("${output.path}.parts").exists(), isFalse);
    });

    test("falls back when Content-Range does not match the request", () async {
      malformedContentRange = true;
      final task = taskFor("malformed-content-range");
      final output = await run(task, "malformed-content-range");
      await expectPayload(output);
      expect(rangedRequests, greaterThan(0));
      expect(await Directory("${output.path}.parts").exists(), isFalse);
    });

    test("retries transient 503 responses per chunk", () async {
      failEachRangeOnce = true;
      final task = taskFor("retry");
      final output = await run(task, "retry");
      await expectPayload(output);
      expect(attemptsByRange.length, 4);
      expect(attemptsByRange.values.every((count) => count == 2), isTrue);
    });

    test("resumes a partially saved first chunk", () async {
      final task = taskFor("resume");
      final output = File("${tempDir.path}/resume.bin");
      final firstChunk = task.chunks.first;
      final partDir = Directory("${output.path}.parts");
      await partDir.create(recursive: true);
      const prefixLength = 4096;
      final prefix = File("${partDir.path}/part_0.tmp");
      await prefix.writeAsBytes(payload.sublist(0, prefixLength));

      final result = await MultiThreadedDownloader().downloadTask(
        task: task,
        targetPath: output.path,
        maxRetries: 1,
        cancelToken: CancelToken(),
        onProgress: (_, __) {},
      );
      await expectPayload(result);
      expect(firstChunk.downloadedBytes, firstChunk.length);
      expect(
        attemptsByRange.keys.any((range) => range.startsWith("$prefixLength-")),
        isTrue,
      );
      expect(await partDir.exists(), isFalse);
    });

    test("uses one-stream path for a small direct file", () async {
      final small = payload.sublist(0, 256 * 1024);
      final smallServer =
          await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
      try {
        smallServer.listen((request) async {
          request.response.statusCode = HttpStatus.ok;
          request.response.contentLength = small.length;
          request.response.add(small);
          await request.response.close();
        });
        final url =
            "http://${smallServer.address.address}:${smallServer.port}/small";
        final smallTask = DownloadTask(
          id: "small",
          title: "Small fixture",
          url: url,
          canonicalUrl: url,
          sourceType: SourceType.direct,
          strategy: DownloadStrategy.singleStream,
          formatId: "fixture",
          formatLabel: "binary",
          totalBytes: small.length,
          threads: 1,
          chunks: ChunkPlanner.planByteChunks(small.length, 1),
          createdAt: DateTime.now(),
        );
        final out = await MultiThreadedDownloader().downloadTask(
          task: smallTask,
          targetPath: "${tempDir.path}/small.bin",
          maxRetries: 0,
          cancelToken: CancelToken(),
          onProgress: (_, __) {},
        );
        expect(await out.length(), small.length);
        final digest = await sha256.bind(out.openRead()).first;
        expect(digest, sha256.convert(small));
      } finally {
        await smallServer.close(force: true);
      }
    });
  });
}
