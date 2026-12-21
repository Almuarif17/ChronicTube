import "dart:convert";
import "dart:io";

import "package:crypto/crypto.dart";
import "package:dio/dio.dart";
import "package:flutter/services.dart";
import "package:path_provider/path_provider.dart";

class InstalledAppInfo {
  final String packageName;
  final String versionName;
  final int versionCode;
  final List<String> supportedAbis;

  const InstalledAppInfo({
    required this.packageName,
    required this.versionName,
    required this.versionCode,
    required this.supportedAbis,
  });
}

class AppUpdateInfo {
  final String packageName;
  final String version;
  final int versionCode;
  final String tag;
  final String notes;
  final String apkName;
  final String abi;
  final String apkUrl;
  final String sha256;
  final int sizeBytes;

  const AppUpdateInfo({
    required this.packageName,
    required this.version,
    required this.versionCode,
    required this.tag,
    required this.notes,
    required this.apkName,
    required this.abi,
    required this.apkUrl,
    required this.sha256,
    required this.sizeBytes,
  });

  bool isNewerThan(InstalledAppInfo installed) =>
      versionCode > installed.versionCode;
}

class AppUpdateService {
  static const MethodChannel _channel =
      MethodChannel("com.almuarif17.chronictube/app_update");

  final Dio _dio;

  AppUpdateService({Dio? dio})
      : _dio = dio ??
            Dio(BaseOptions(
              connectTimeout: const Duration(seconds: 12),
              receiveTimeout: const Duration(seconds: 30),
              headers: {
                "Accept": "application/vnd.github+json",
                "User-Agent": "ChronicTube-Android",
                "X-GitHub-Api-Version": "2022-11-28",
              },
            ));

  Future<InstalledAppInfo> installedInfo() async {
    final raw =
        await _channel.invokeMapMethod<String, dynamic>("installedInfo");
    if (raw == null) {
      throw StateError("Android did not return app version information.");
    }
    return InstalledAppInfo(
      packageName: raw["packageName"]?.toString() ?? "",
      versionName: raw["versionName"]?.toString() ?? "",
      versionCode: (raw["versionCode"] as num?)?.toInt() ?? 0,
      supportedAbis: (raw["supportedAbis"] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList(),
    );
  }

  Future<AppUpdateInfo> latestRelease({
    required String owner,
    required String repo,
  }) async {
    final safeOwner = _validRepoPart(owner);
    final safeRepo = _validRepoPart(repo);
    final base = "https://api.github.com/repos/$safeOwner/$safeRepo";
    final releaseResponse =
        await _dio.get<Map<String, dynamic>>("$base/releases/latest");
    final release = releaseResponse.data;
    if (release == null ||
        release["draft"] == true ||
        release["prerelease"] == true) {
      throw const FormatException(
          "No stable published GitHub Release was found.");
    }
    final tag = release["tag_name"]?.toString() ?? "";
    final releaseUrl = Uri.tryParse(release["html_url"]?.toString() ?? "");
    if (tag.isEmpty || releaseUrl == null || releaseUrl.host != "github.com") {
      throw const FormatException("GitHub Release metadata is invalid.");
    }

    final assets = (release["assets"] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>();
    final metadataAsset = assets.cast<Map<String, dynamic>?>().firstWhere(
          (asset) => asset?["name"] == "release.json",
          orElse: () => null,
        );
    if (metadataAsset == null) {
      throw const FormatException(
          "This release is missing its required release.json asset.");
    }
    final metadataUrl = _trustedReleaseAssetUrl(
        metadataAsset["browser_download_url"]?.toString(), tag);
    final metadataResponse = await _dio.get<String>(
      metadataUrl.toString(),
      options: Options(
          responseType: ResponseType.plain,
          headers: {"Accept": "application/octet-stream"}),
    );
    final decoded =
        jsonDecode(metadataResponse.data ?? "") as Map<String, dynamic>;
    final version = decoded["version"]?.toString() ?? "";
    final versionCode = (decoded["versionCode"] as num?)?.toInt() ?? 0;
    final metadataTag = decoded["tag"]?.toString() ?? "";
    final packageName = decoded["packageName"]?.toString() ?? "";
    if (version.isEmpty ||
        versionCode <= 0 ||
        metadataTag != tag ||
        packageName != "com.almuarif17.chronictube") {
      throw const FormatException(
          "Release version, package identity, or tag did not validate.");
    }

    final supported = (decoded["assets"] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .where((asset) => asset["abi"] == "arm64-v8a")
        .toList();
    if (supported.isEmpty) {
      throw const FormatException(
          "This release has no APK for this app's ARM64 build.");
    }
    final asset = supported.first;
    final apkUrl = _trustedReleaseAssetUrl(asset["url"]?.toString(), tag);
    final apkName = asset["name"]?.toString() ?? "";
    final checksum = asset["sha256"]?.toString().toLowerCase() ?? "";
    if (!apkName.endsWith(".apk") ||
        !RegExp(r"^[a-f0-9]{64}$").hasMatch(checksum)) {
      throw const FormatException(
          "Release APK name or SHA-256 checksum is invalid.");
    }
    final apiAsset = assets.cast<Map<String, dynamic>?>().firstWhere(
          (candidate) => candidate?["name"] == apkName,
          orElse: () => null,
        );
    if (apiAsset == null) {
      throw const FormatException(
          "Release metadata APK is not attached to the GitHub Release.");
    }
    final apiAssetUrl =
        Uri.tryParse(apiAsset["browser_download_url"]?.toString() ?? "");
    if (apiAssetUrl == null || apiAssetUrl.toString() != apkUrl.toString()) {
      throw const FormatException(
          "Release metadata APK URL does not match the attached release asset.");
    }
    final declaredSize = (apiAsset["size"] as num?)?.toInt() ?? 0;
    return AppUpdateInfo(
      packageName: packageName,
      version: version,
      versionCode: versionCode,
      tag: tag,
      notes: decoded["notes"]?.toString().trim().isNotEmpty == true
          ? decoded["notes"].toString()
          : (release["body"]?.toString() ?? "Release notes were not provided."),
      apkName: apkName,
      abi: "arm64-v8a",
      apkUrl: apkUrl.toString(),
      sha256: checksum,
      sizeBytes: declaredSize,
    );
  }

  Future<File> downloadAndVerify(
    AppUpdateInfo update, {
    required void Function(int received, int total) onProgress,
    CancelToken? cancelToken,
  }) async {
    final uri = Uri.tryParse(update.apkUrl);
    if (uri == null || uri.scheme != "https" || uri.host != "github.com") {
      throw const FormatException("Refusing an untrusted APK download URL.");
    }
    final directory = await getTemporaryDirectory();
    final tempFile = File("${directory.path}/${update.apkName}.partial");
    final finalFile = File("${directory.path}/${update.apkName}");
    if (await tempFile.exists()) await tempFile.delete();
    try {
      await _dio.download(
        uri.toString(),
        tempFile.path,
        cancelToken: cancelToken,
        onReceiveProgress: onProgress,
        options: Options(
          followRedirects: true,
          maxRedirects: 5,
          headers: {"Accept": "application/octet-stream"},
          receiveTimeout: const Duration(minutes: 20),
        ),
      );
      final size = await tempFile.length();
      if (size <= 0 ||
          size > 300 * 1024 * 1024 ||
          (update.sizeBytes > 0 && size != update.sizeBytes)) {
        throw const FormatException(
            "Downloaded APK size did not match the release asset.");
      }
      final digest = await sha256.bind(tempFile.openRead()).first;
      if (digest.toString() != update.sha256) {
        throw const FormatException(
            "APK SHA-256 verification failed. The downloaded file was rejected.");
      }
      if (await finalFile.exists()) await finalFile.delete();
      return await tempFile.rename(finalFile.path);
    } catch (_) {
      if (await tempFile.exists()) await tempFile.delete();
      rethrow;
    }
  }

  Future<String> installApk(String path) async =>
      await _channel.invokeMethod<String>("installApk", {"path": path}) ??
      "failed";

  static String _validRepoPart(String value) {
    if (!RegExp(r"^[A-Za-z0-9_.-]+$").hasMatch(value)) {
      throw const FormatException("GitHub repository owner/name is invalid.");
    }
    return value;
  }

  static Uri _trustedReleaseAssetUrl(String? raw, String tag) {
    final uri = Uri.tryParse(raw ?? "");
    if (uri == null ||
        uri.scheme != "https" ||
        uri.host != "github.com" ||
        !uri.path.contains("/releases/download/$tag/")) {
      throw const FormatException(
          "Release asset URL is not a GitHub HTTPS release download.");
    }
    return uri;
  }
}
