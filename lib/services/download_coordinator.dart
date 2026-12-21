import "dart:async";
import "dart:io";
import "package:dio/dio.dart";
import "package:flutter/services.dart";
import "package:path_provider/path_provider.dart";
import "../core/feature_flags.dart";
import "../domain/models.dart";
import "chunk_planner.dart";
import "engine_bridge.dart";
import "multi_threaded_downloader.dart";

typedef TaskUpdateCallback = void Function(DownloadTask task);
typedef TaskCompleteCallback = void Function(DownloadTask task, MediaItem item);

class DownloadCoordinator {
  final EngineBridge _bridge;
  final MultiThreadedDownloader _httpDownloader;
  final Map<String, CancelToken> _tokens = {};
  final Map<String, DownloadTask> _activeTasks = {};
  StreamSubscription<EngineProgressEvent>? _progressSub;

  DownloadCoordinator(this._bridge, {MultiThreadedDownloader? httpDownloader})
      : _httpDownloader = httpDownloader ?? MultiThreadedDownloader();

  void attachProgressListener(TaskUpdateCallback onUpdate) {
    _progressSub?.cancel();
    if (!FeatureFlags.socialEngine) return;
    _progressSub = _bridge.progressStream.listen((event) {
      final task = _activeTasks[event.taskId];
      if (task == null) return;
      task.status = TaskStatus.downloading;
      if (task.totalBytes > 0) {
        task.downloadedBytes =
            ((event.progress / 100.0) * task.totalBytes).round();
      } else {
        // Store synthetic percentage in totalBytes=100 when upstream omits Content-Length
        task.totalBytes = 100;
        task.downloadedBytes = event.progress.round().clamp(0, 100);
      }
      task.etaSeconds = event.etaSeconds;
      onUpdate(task);
    });
  }

  Future<Directory> _resolveOutputDir({
    required bool smartSubfolders,
    required SourceType sourceType,
    required String formatExt,
  }) async {
    Directory base;
    try {
      base = (await getExternalStorageDirectory()) ??
          await getApplicationDocumentsDirectory();
    } catch (_) {
      base = await getApplicationDocumentsDirectory();
    }

    var dirPath = "${base.path}/ChronicTube";
    if (smartSubfolders) {
      final lowerExt = formatExt.toLowerCase();
      if (["mp3", "m4a", "wav", "flac", "ogg", "opus"].contains(lowerExt)) {
        dirPath = "$dirPath/Audio";
      } else if (["pdf", "zip", "epub", "doc", "docx"].contains(lowerExt)) {
        dirPath = "$dirPath/Documents";
      } else if (sourceType == SourceType.social) {
        dirPath = "$dirPath/Social";
      } else {
        dirPath = "$dirPath/Videos";
      }
    }

    final dir = Directory(dirPath);
    await dir.create(recursive: true);
    return dir;
  }

  Future<void> startTask({
    required DownloadTask task,
    required DownloadPrefs prefs,
    required String formatExt,
    required TaskUpdateCallback onUpdate,
    required TaskCompleteCallback onComplete,
  }) async {
    _activeTasks[task.id] = task;
    final token = CancelToken();
    _tokens[task.id] = token;

    task.status = TaskStatus.downloading;
    task.errorCode = null;
    task.errorMessage = null;
    onUpdate(task);

    try {
      final outDir = await _resolveOutputDir(
        smartSubfolders: prefs.smartSubfolders,
        sourceType: task.sourceType,
        formatExt: formatExt,
      );

      final safeName = ChunkPlanner.sanitizeFilename(task.title, formatExt);
      final targetPath = "${outDir.path}/$safeName";

      if (task.strategy == DownloadStrategy.socialBridge &&
          FeatureFlags.socialEngine) {
        await _bridge.download(
          taskId: task.id,
          url: task.canonicalUrl,
          formatId: task.formatId,
          outputDir: outDir.path,
          threads: task.threads,
          proxyUrl:
              prefs.proxyUrl.trim().isEmpty ? null : prefs.proxyUrl.trim(),
          impersonate: prefs.browserImpersonation,
          embedMetadata: prefs.embedMetadata,
          subtitles: prefs.autoFetchSubtitles,
          subtitleLang: prefs.subtitleLang,
        );

        final resolvedFile = _findNewestFile(outDir, fallbackPath: targetPath);
        final sizeBytes = resolvedFile != null && await resolvedFile.exists()
            ? await resolvedFile.length()
            : task.totalBytes;

        task.outputPath = resolvedFile?.path ?? targetPath;
        task.totalBytes = sizeBytes > 0
            ? sizeBytes
            : (task.totalBytes > 0 ? task.totalBytes : 100);
        task.downloadedBytes = task.totalBytes;
        task.etaSeconds = 0;

        if (prefs.autoVerifyChecksum &&
            resolvedFile != null &&
            await resolvedFile.exists()) {
          task.sha256Checksum =
              await ChunkPlanner.computeFileSha256(resolvedFile);
        }

        task.status = TaskStatus.completed;
        onUpdate(task);
        onComplete(
          task,
          MediaItem(
            id: "media_${task.id}",
            title: task.title,
            path: task.outputPath!,
            sourceUrl: task.url,
            format: formatExt.toUpperCase(),
            sizeBytes: sizeBytes,
            createdAt: DateTime.now(),
          ),
        );
      } else {
        final file = await _httpDownloader.downloadTask(
          task: task,
          targetPath: targetPath,
          maxRetries: prefs.maxRetries,
          cancelToken: token,
          onProgress: (downloaded, speed) {
            task.downloadedBytes = downloaded;
            task.speedBytesPerSec = speed;
            if (speed > 0 && task.totalBytes > downloaded) {
              task.etaSeconds = ((task.totalBytes - downloaded) / speed).ceil();
            } else {
              task.etaSeconds = 0;
            }
            onUpdate(task);
          },
        );

        final finalSize = await file.length();
        task.outputPath = file.path;
        task.totalBytes = finalSize;
        task.downloadedBytes = finalSize;
        task.speedBytesPerSec = 0;
        task.etaSeconds = 0;

        if (prefs.autoVerifyChecksum) {
          task.sha256Checksum = await ChunkPlanner.computeFileSha256(file);
        }

        task.status = TaskStatus.completed;
        onUpdate(task);
        onComplete(
          task,
          MediaItem(
            id: "media_${task.id}",
            title: task.title,
            path: file.path,
            sourceUrl: task.url,
            format: formatExt.toUpperCase(),
            sizeBytes: finalSize,
            createdAt: DateTime.now(),
          ),
        );
      }
    } on DioException catch (e) {
      if (CancelToken.isCancel(e)) {
        task.status = TaskStatus.paused;
      } else {
        task.status = TaskStatus.failed;
        task.errorCode = e.response?.statusCode?.toString() ?? "NETWORK_ERROR";
        task.errorMessage = e.message ?? "HTTP transfer failed.";
      }
      onUpdate(task);
    } on PlatformException catch (e) {
      if (e.code == "CANCELLED") {
        task.status = TaskStatus.paused;
      } else {
        task.status = TaskStatus.failed;
        task.errorCode = e.code;
        task.errorMessage = e.message ?? "Native extractor error.";
      }
      onUpdate(task);
    } catch (e) {
      task.status = TaskStatus.failed;
      task.errorCode = "TRANSFER_ERROR";
      task.errorMessage = e.toString();
      onUpdate(task);
    } finally {
      _tokens.remove(task.id);
      _activeTasks.remove(task.id);
    }
  }

  Future<void> pauseOrCancelTask(DownloadTask task) async {
    final token = _tokens[task.id];
    if (token != null && !token.isCancelled) {
      token.cancel("Paused by user");
    }
    if (task.strategy == DownloadStrategy.socialBridge &&
        FeatureFlags.socialEngine) {
      try {
        await _bridge.cancel(task.id);
      } catch (_) {}
    }
    task.status = TaskStatus.paused;
    task.speedBytesPerSec = 0;
  }

  File? _findNewestFile(Directory dir, {required String fallbackPath}) {
    final direct = File(fallbackPath);
    if (direct.existsSync()) return direct;
    final entities = dir.listSync().whereType<File>().where((f) {
      final p = f.path.toLowerCase();
      return !p.endsWith(".part") &&
          !p.endsWith(".tmp") &&
          !p.endsWith(".ytdl");
    }).toList();
    if (entities.isEmpty) return null;
    entities
        .sort((a, b) => b.lastModifiedSync().compareTo(a.lastModifiedSync()));
    return entities.first;
  }

  void dispose() {
    _progressSub?.cancel();
    for (final token in _tokens.values) {
      if (!token.isCancelled) token.cancel("Disposed");
    }
    _tokens.clear();
    _activeTasks.clear();
  }
}
