enum SourceType { direct, social, rss }

enum TaskStatus {
  queued,
  probing,
  downloading,
  paused,
  retrying,
  completed,
  failed
}

enum DownloadStrategy { singleStream, chunked, socialBridge }

enum EngineChannel { stable, nightly }

enum SearchEngineId { youtube, vimeo, dailymotion, soundcloud, archive }

class FormatOption {
  final String id;
  final String label;
  final String ext;
  final String resolution;
  final int filesizeBytes;
  final String mediaKind;
  final String? videoCodec;
  final String? audioCodec;

  const FormatOption({
    required this.id,
    required this.label,
    required this.ext,
    required this.resolution,
    this.filesizeBytes = 0,
    this.mediaKind = "media",
    this.videoCodec,
    this.audioCodec,
  });

  factory FormatOption.fromMap(Map<dynamic, dynamic> map) => FormatOption(
        id: map["id"]?.toString() ?? "best",
        label: map["label"]?.toString() ?? "Best MP4",
        ext: map["ext"]?.toString() ?? "mp4",
        resolution: map["resolution"]?.toString() ?? "auto",
        filesizeBytes: (map["filesize"] as num?)?.toInt() ?? 0,
        mediaKind: map["mediaKind"]?.toString() ?? "media",
        videoCodec: map["videoCodec"]?.toString(),
        audioCodec: map["audioCodec"]?.toString(),
      );
}

class ChunkSegment {
  final int index;
  final int startByte;
  final int endByte;
  int downloadedBytes;
  bool completed;

  ChunkSegment({
    required this.index,
    required this.startByte,
    required this.endByte,
    this.downloadedBytes = 0,
    this.completed = false,
  });

  int get length => endByte - startByte + 1;
}

class MetadataCacheEntry {
  final String videoId;
  final String inputUrl;
  final String canonicalUrl;
  final SourceType sourceType;
  final String platform;
  final String title;
  final String? thumbnail;
  final int totalBytes;
  final bool acceptRanges;
  final List<FormatOption> formats;
  final DateTime fetchedAt;

  const MetadataCacheEntry({
    required this.videoId,
    required this.inputUrl,
    required this.canonicalUrl,
    required this.sourceType,
    required this.platform,
    required this.title,
    this.thumbnail,
    required this.totalBytes,
    required this.acceptRanges,
    required this.formats,
    required this.fetchedAt,
  });

  bool get isExpired => DateTime.now().difference(fetchedAt).inMinutes >= 30;
}

class DownloadTask {
  final String id;
  final String title;
  final String url;
  final String canonicalUrl;
  final SourceType sourceType;
  final DownloadStrategy strategy;
  final String formatId;
  final String formatLabel;
  int totalBytes;
  int downloadedBytes;
  final int threads;
  List<ChunkSegment> chunks;
  TaskStatus status;
  double speedBytesPerSec;
  int etaSeconds;
  String? outputPath;
  String? sha256Checksum;
  String? errorCode;
  String? errorMessage;
  int retryCount;
  final DateTime createdAt;

  DownloadTask({
    required this.id,
    required this.title,
    required this.url,
    required this.canonicalUrl,
    required this.sourceType,
    required this.strategy,
    required this.formatId,
    required this.formatLabel,
    required this.totalBytes,
    this.downloadedBytes = 0,
    required this.threads,
    required this.chunks,
    this.status = TaskStatus.queued,
    this.speedBytesPerSec = 0,
    this.etaSeconds = 0,
    this.outputPath,
    this.sha256Checksum,
    this.errorCode,
    this.errorMessage,
    this.retryCount = 0,
    required this.createdAt,
  });

  double get progress =>
      totalBytes > 0 ? (downloadedBytes / totalBytes).clamp(0.0, 1.0) : 0.0;
}

class MediaItem {
  final String id;
  final String title;
  final String path;
  final String sourceUrl;
  final String format;
  final int sizeBytes;
  String? aiCategory;
  List<String> tags;
  List<String> summary;
  bool vaultLocked;
  final DateTime createdAt;

  MediaItem({
    required this.id,
    required this.title,
    required this.path,
    required this.sourceUrl,
    required this.format,
    required this.sizeBytes,
    this.aiCategory,
    this.tags = const [],
    this.summary = const [],
    this.vaultLocked = false,
    required this.createdAt,
  });

  Map<String, dynamic> toJson() => {
        "id": id,
        "title": title,
        "path": path,
        "sourceUrl": sourceUrl,
        "format": format,
        "sizeBytes": sizeBytes,
        "aiCategory": aiCategory,
        "tags": tags,
        "summary": summary,
        "vaultLocked": vaultLocked,
        "createdAt": createdAt.toIso8601String(),
      };

  factory MediaItem.fromJson(Map<String, dynamic> json) => MediaItem(
        id: json["id"] as String,
        title: json["title"] as String,
        path: json["path"] as String,
        sourceUrl: json["sourceUrl"] as String? ?? "",
        format: json["format"] as String? ?? "MP4",
        sizeBytes: (json["sizeBytes"] as num?)?.toInt() ?? 0,
        aiCategory: json["aiCategory"] as String?,
        tags: (json["tags"] as List<dynamic>?)
                ?.map((e) => e.toString())
                .toList() ??
            [],
        summary: (json["summary"] as List<dynamic>?)
                ?.map((e) => e.toString())
                .toList() ??
            [],
        vaultLocked: json["vaultLocked"] as bool? ?? false,
        createdAt: DateTime.tryParse(json["createdAt"] as String? ?? "") ??
            DateTime.now(),
      );
}

class BookmarkSite {
  final String id;
  final String name;
  final String url;
  final String category;
  final String description;

  const BookmarkSite({
    required this.id,
    required this.name,
    required this.url,
    required this.category,
    required this.description,
  });

  Map<String, dynamic> toJson() => {
        "id": id,
        "name": name,
        "url": url,
        "category": category,
        "description": description,
      };

  factory BookmarkSite.fromJson(Map<String, dynamic> json) => BookmarkSite(
        id: json["id"] as String,
        name: json["name"] as String,
        url: json["url"] as String,
        category: json["category"] as String? ?? "Custom",
        description: json["description"] as String? ?? "",
      );
}

class DownloadPrefs {
  String defaultQuality;
  String defaultContainer;
  String audioBitrate;
  String subtitleLang;
  bool autoFetchSubtitles;
  bool embedMetadata;
  bool browserImpersonation;
  bool autoPopupOnCopy;
  bool smartSubfolders;
  bool autoVerifyChecksum;
  int defaultThreads;
  int maxRetries;
  String proxyUrl;
  SearchEngineId defaultSearchEngine;
  String themeMode;
  String repoOwner;
  String repoName;
  String repoBranch;
  bool autoCheckUpdates;
  bool autoPreviewUpdates;
  String? lastDismissedUpdateTag;
  String installedVersion;
  String? installedCommitSha;

  DownloadPrefs({
    this.defaultQuality = "1080p",
    this.defaultContainer = "mp4",
    this.audioBitrate = "192",
    this.subtitleLang = "en",
    this.autoFetchSubtitles = false,
    this.embedMetadata = true,
    this.browserImpersonation = true,
    this.autoPopupOnCopy = true,
    this.smartSubfolders = true,
    this.autoVerifyChecksum = true,
    this.defaultThreads = 8,
    this.maxRetries = 3,
    this.proxyUrl = "",
    this.defaultSearchEngine = SearchEngineId.youtube,
    this.themeMode = "system",
    this.repoOwner = "Almuarif17",
    this.repoName = "ChronicTube",
    this.repoBranch = "main",
    this.autoCheckUpdates = true,
    this.autoPreviewUpdates = true,
    this.lastDismissedUpdateTag,
    this.installedVersion = "v2.1.0",
    this.installedCommitSha,
  });

  Map<String, dynamic> toJson() => {
        "defaultQuality": defaultQuality,
        "defaultContainer": defaultContainer,
        "audioBitrate": audioBitrate,
        "subtitleLang": subtitleLang,
        "autoFetchSubtitles": autoFetchSubtitles,
        "embedMetadata": embedMetadata,
        "browserImpersonation": browserImpersonation,
        "autoPopupOnCopy": autoPopupOnCopy,
        "smartSubfolders": smartSubfolders,
        "autoVerifyChecksum": autoVerifyChecksum,
        "defaultThreads": defaultThreads,
        "maxRetries": maxRetries,
        "proxyUrl": proxyUrl,
        "defaultSearchEngine": defaultSearchEngine.name,
        "themeMode": themeMode,
        "repoOwner": repoOwner,
        "repoName": repoName,
        "repoBranch": repoBranch,
        "autoCheckUpdates": autoCheckUpdates,
        "autoPreviewUpdates": autoPreviewUpdates,
        "lastDismissedUpdateTag": lastDismissedUpdateTag,
        "installedVersion": installedVersion,
        "installedCommitSha": installedCommitSha,
      };

  factory DownloadPrefs.fromJson(Map<String, dynamic> json) => DownloadPrefs(
        defaultQuality: json["defaultQuality"] as String? ?? "1080p",
        defaultContainer: json["defaultContainer"] as String? ?? "mp4",
        audioBitrate: json["audioBitrate"] as String? ?? "192",
        subtitleLang: json["subtitleLang"] as String? ?? "en",
        autoFetchSubtitles: json["autoFetchSubtitles"] as bool? ?? false,
        embedMetadata: json["embedMetadata"] as bool? ?? true,
        browserImpersonation: json["browserImpersonation"] as bool? ?? true,
        autoPopupOnCopy: json["autoPopupOnCopy"] as bool? ?? true,
        smartSubfolders: json["smartSubfolders"] as bool? ?? true,
        autoVerifyChecksum: json["autoVerifyChecksum"] as bool? ?? true,
        defaultThreads: (json["defaultThreads"] as num?)?.toInt() ?? 8,
        maxRetries: (json["maxRetries"] as num?)?.toInt() ?? 3,
        proxyUrl: json["proxyUrl"] as String? ?? "",
        defaultSearchEngine: SearchEngineId.values.firstWhere(
          (e) => e.name == json["defaultSearchEngine"],
          orElse: () => SearchEngineId.youtube,
        ),
        themeMode: ["system", "light", "dark"].contains(json["themeMode"])
            ? json["themeMode"] as String
            : "system",
        repoOwner: json["repoOwner"] as String? ?? "Almuarif17",
        repoName: json["repoName"] as String? ?? "ChronicTube",
        repoBranch: json["repoBranch"] as String? ?? "main",
        autoCheckUpdates: json["autoCheckUpdates"] as bool? ?? true,
        autoPreviewUpdates: json["autoPreviewUpdates"] as bool? ?? true,
        lastDismissedUpdateTag: json["lastDismissedUpdateTag"] as String?,
        installedVersion: json["installedVersion"] as String? ?? "v2.1.0",
        installedCommitSha: json["installedCommitSha"] as String?,
      );
}

class RepoReleaseInfo {
  final String tagName;
  final String name;
  final String body;
  final String publishedAt;
  final String htmlUrl;

  const RepoReleaseInfo({
    required this.tagName,
    required this.name,
    required this.body,
    required this.publishedAt,
    required this.htmlUrl,
  });
}

class RepoCommitInfo {
  final String sha;
  final String shortSha;
  final String message;
  final String author;
  final String date;
  final String htmlUrl;

  const RepoCommitInfo({
    required this.sha,
    required this.shortSha,
    required this.message,
    required this.author,
    required this.date,
    required this.htmlUrl,
  });
}

class RepoUpdateStatus {
  final bool ok;
  final String fullName;
  final String description;
  final int stars;
  final int forks;
  final RepoReleaseInfo? latestRelease;
  final RepoCommitInfo? latestCommit;
  final List<RepoReleaseInfo> releases;
  final List<RepoCommitInfo> commits;
  final String? error;

  const RepoUpdateStatus({
    required this.ok,
    required this.fullName,
    this.description = "",
    this.stars = 0,
    this.forks = 0,
    this.latestRelease,
    this.latestCommit,
    this.releases = const [],
    this.commits = const [],
    this.error,
  });
}

const List<BookmarkSite> kDefaultBookmarks = [
  BookmarkSite(
      id: "yt",
      name: "YouTube",
      url: "https://www.youtube.com",
      category: "Video",
      description: "Videos, Shorts, music, and playlists"),
  BookmarkSite(
      id: "li",
      name: "LinkedIn",
      url: "https://www.linkedin.com",
      category: "Social",
      description: "Video posts and slide deck PDFs"),
  BookmarkSite(
      id: "vm",
      name: "Vimeo",
      url: "https://vimeo.com",
      category: "Video",
      description: "High-bitrate creator films"),
  BookmarkSite(
      id: "tt",
      name: "TikTok",
      url: "https://www.tiktok.com",
      category: "Social",
      description: "Short-form clips and audio"),
  BookmarkSite(
      id: "gh",
      name: "GitHub",
      url: "https://github.com",
      category: "Docs",
      description: "Releases and open-source assets"),
  BookmarkSite(
      id: "sc",
      name: "SoundCloud",
      url: "https://soundcloud.com",
      category: "Audio",
      description: "Tracks, mixes, and podcasts"),
  BookmarkSite(
      id: "rd",
      name: "Reddit",
      url: "https://www.reddit.com",
      category: "Social",
      description: "Community videos and threads"),
  BookmarkSite(
      id: "ia",
      name: "Internet Archive",
      url: "https://archive.org",
      category: "Open Web",
      description: "Public domain films, audio, and books"),
];
