import "package:dio/dio.dart";
import "package:flutter/services.dart";
import "../core/feature_flags.dart";
import "../domain/models.dart";
import "engine_bridge.dart";
import "url_text_parser.dart";

class SmartClipboardService {
  final Dio _dio = Dio(
    BaseOptions(
      connectTimeout: const Duration(seconds: 6),
      receiveTimeout: const Duration(seconds: 6),
      followRedirects: true,
      maxRedirects: 5,
    ),
  );

  final Map<String, MetadataCacheEntry> _cache = {};
  final EngineBridge _bridge;

  SmartClipboardService(this._bridge);

  Future<String?> readClipboardUrl() async {
    final data = await Clipboard.getData(Clipboard.kTextPlain);
    return UrlTextParser.firstHttpUrl(data?.text ?? "");
  }

  SourceType classifySource(String rawUrl) {
    final uri = Uri.tryParse(rawUrl);
    if (uri == null) return SourceType.direct;
    final path = uri.path.toLowerCase();
    if (path.endsWith(".xml") ||
        path.endsWith(".rss") ||
        path.endsWith(".atom")) {
      return SourceType.rss;
    }
    const directExts = [
      ".mp4",
      ".mkv",
      ".webm",
      ".mp3",
      ".m4a",
      ".wav",
      ".flac",
      ".pdf",
      ".zip"
    ];
    if (directExts.any((ext) => path.endsWith(ext))) {
      return SourceType.direct;
    }
    return SourceType.social;
  }

  Future<MetadataCacheEntry> inspectUrl(String rawUrl,
      {bool impersonate = true}) async {
    final cached = _cache[rawUrl];
    if (cached != null && !cached.isExpired) return cached;

    final sourceType = classifySource(rawUrl);
    if (sourceType == SourceType.social) {
      if (!FeatureFlags.socialEngine) {
        throw UnsupportedError(
            "Social media inspection is disabled in this build.");
      }
      final entry = await _bridge.getInfo(rawUrl, impersonate: impersonate);
      _cache[rawUrl] = entry;
      return entry;
    }

    // Direct HTTP / RSS HEAD probe with redirect resolution
    var canonical = rawUrl;
    var totalBytes = 0;
    var acceptRanges = false;
    var ext = "mp4";
    try {
      final res = await _dio.head(rawUrl);
      canonical = res.realUri.toString();
      totalBytes =
          int.tryParse(res.headers.value("content-length") ?? "0") ?? 0;
      acceptRanges = (res.headers.value("accept-ranges") ?? "")
          .toLowerCase()
          .contains("bytes");
      final segments = Uri.tryParse(canonical)?.pathSegments ?? [];
      if (segments.isNotEmpty && segments.last.contains(".")) {
        ext = segments.last.split(".").last.toLowerCase();
      }
    } catch (_) {
      // Allow fallback classification if remote server rejects HEAD
    }

    final uri = Uri.tryParse(canonical);
    final rawTitle = uri?.pathSegments.isNotEmpty == true
        ? uri!.pathSegments.last
        : (uri?.host ?? "Media File");
    final entry = MetadataCacheEntry(
      videoId: rawUrl.hashCode.toString(),
      inputUrl: rawUrl,
      canonicalUrl: canonical,
      sourceType: sourceType,
      platform: uri?.host.replaceFirst("www.", "") ?? "Direct HTTP",
      title: Uri.decodeComponent(rawTitle),
      totalBytes: totalBytes,
      acceptRanges: acceptRanges,
      formats: [
        FormatOption(
          id: "original",
          label: "Original ${ext.toUpperCase()}",
          ext: ext,
          resolution: "source",
          filesizeBytes: totalBytes,
        ),
      ],
      fetchedAt: DateTime.now(),
    );
    _cache[rawUrl] = entry;
    return entry;
  }

  Future<void> cancelActiveInspection() => _bridge.cancelActiveInfo();

  void clearCache() => _cache.clear();
}
