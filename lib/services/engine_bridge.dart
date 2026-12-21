import "dart:async";
import "package:flutter/services.dart";
import "../core/feature_flags.dart";
import "../domain/models.dart";

class EngineProgressEvent {
  final String taskId;
  final double progress; // 0..100
  final int etaSeconds;
  final String line;

  const EngineProgressEvent({
    required this.taskId,
    required this.progress,
    required this.etaSeconds,
    required this.line,
  });
}

class EngineBridge {
  static const MethodChannel _method =
      MethodChannel("com.almuarif17.chronictube/engine");
  static const EventChannel _events =
      EventChannel("com.almuarif17.chronictube/engine_events");
  static const MethodChannel _shareChannel =
      MethodChannel("com.almuarif17.chronictube/share_intent");

  Stream<EngineProgressEvent>? _eventStream;

  Stream<EngineProgressEvent> get progressStream {
    _eventStream ??= _events.receiveBroadcastStream().map((raw) {
      final map = raw as Map<dynamic, dynamic>;
      return EngineProgressEvent(
        taskId: map["taskId"]?.toString() ?? "",
        progress: (map["progress"] as num?)?.toDouble() ?? 0.0,
        etaSeconds: (map["etaSeconds"] as num?)?.toInt() ?? 0,
        line: map["line"]?.toString() ?? "",
      );
    });
    return _eventStream!;
  }

  void listenForSharedUrls(void Function(String sharedText) onUrl) {
    // Install the Dart handler before asking Android for the cold-start share.
    // This avoids losing ACTION_SEND when ChronicTube is launched from a
    // stopped state (the original native code dispatched too early).
    _shareChannel.setMethodCallHandler((call) async {
      if (call.method == "onSharedUrl" && call.arguments is String) {
        onUrl(call.arguments as String);
      }
    });
    unawaited(() async {
      try {
        final initialText =
            await _shareChannel.invokeMethod<String>("registerShareListener");
        if (initialText != null && initialText.isNotEmpty) onUrl(initialText);
      } on PlatformException {
        // Sharing remains available for warm launches; keep app startup safe
        // on Android builds that do not expose the native share bridge.
      } on MissingPluginException {
        // See above.
      }
    }());
  }

  Future<String> version() async {
    if (!FeatureFlags.socialEngine) return "disabled (Store Build)";
    try {
      return await _method.invokeMethod<String>("version") ?? "unknown";
    } on PlatformException {
      return "unavailable";
    }
  }

  Future<Map<String, String>> updateEngine(EngineChannel channel) async {
    if (!FeatureFlags.socialEngine) {
      throw UnsupportedError("Social engine is disabled in Store Build.");
    }
    final res = await _method.invokeMethod<Map<dynamic, dynamic>>(
      "updateEngine",
      {"channel": channel.name},
    );
    return {
      "status": res?["status"]?.toString() ?? "DONE",
      "version": res?["version"]?.toString() ?? "unknown",
    };
  }

  Future<MetadataCacheEntry> getInfo(String url,
      {bool impersonate = true}) async {
    if (!FeatureFlags.socialEngine) {
      throw UnsupportedError("Social extraction is disabled in Store Build.");
    }
    final map = await _method.invokeMethod<Map<dynamic, dynamic>>(
      "getInfo",
      {"url": url, "impersonate": impersonate},
    );
    if (map == null) {
      throw StateError("Empty metadata response from native engine.");
    }
    final formatsRaw = (map["formats"] as List<dynamic>? ?? []);
    final formats = formatsRaw
        .map((e) => FormatOption.fromMap(e as Map<dynamic, dynamic>))
        .toList();

    return MetadataCacheEntry(
      videoId: map["id"]?.toString() ?? url.hashCode.toString(),
      inputUrl: url,
      canonicalUrl: map["webpageUrl"]?.toString() ?? url,
      sourceType: SourceType.social,
      platform: map["extractor"]?.toString() ?? "Web Media",
      title: map["title"]?.toString() ?? "Media Clip",
      thumbnail: map["thumbnail"]?.toString(),
      totalBytes: formats.isNotEmpty ? formats.first.filesizeBytes : 0,
      acceptRanges: false,
      formats: formats.isNotEmpty
          ? formats
          : const [
              FormatOption(
                  id: "best[ext=mp4]/best",
                  label: "Best MP4",
                  ext: "mp4",
                  resolution: "auto")
            ],
      fetchedAt: DateTime.now(),
    );
  }

  Future<void> download({
    required String taskId,
    required String url,
    required String formatId,
    required String outputDir,
    int threads = 8,
    String? proxyUrl,
    bool impersonate = true,
    bool embedMetadata = true,
    bool subtitles = false,
    String subtitleLang = "en",
  }) async {
    await _method.invokeMethod("download", {
      "taskId": taskId,
      "url": url,
      "formatId": formatId,
      "outputDir": outputDir,
      "threads": threads.clamp(1, 16).toInt(),
      "proxyUrl": proxyUrl,
      "impersonate": impersonate,
      "embedMetadata": embedMetadata,
      "subtitles": subtitles,
      "subtitleLang": subtitleLang,
    });
  }

  Future<bool> cancel(String taskId) async {
    return await _method.invokeMethod<bool>("cancel", {"taskId": taskId}) ??
        false;
  }
}
