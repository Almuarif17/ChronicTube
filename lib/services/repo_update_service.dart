import "dart:convert";
import "package:dio/dio.dart";
import "../domain/models.dart";

class RepoUpdateService {
  final Dio _dio = Dio(
    BaseOptions(
      connectTimeout: const Duration(seconds: 8),
      receiveTimeout: const Duration(seconds: 8),
      headers: {
        "Accept": "application/vnd.github+json",
        "User-Agent": "ChronicTube-Android/2.1",
      },
    ),
  );

  Future<RepoUpdateStatus> checkUpdates({
    required String owner,
    required String repo,
    String branch = "main",
  }) async {
    final fullName = "$owner/$repo";
    final base = "https://api.github.com/repos/$owner/$repo";

    try {
      final repoRes = await _dio.get<Map<String, dynamic>>(base);
      final repoData = repoRes.data ?? {};
      final activeBranch = branch.isNotEmpty ? branch : (repoData["default_branch"]?.toString() ?? "main");

      final results = await Future.wait([
        _dio.get<List<dynamic>>("$base/releases?per_page=5").catchError(
              (_) => Response<List<dynamic>>(requestOptions: RequestOptions(), data: const []),
            ),
        _dio.get<List<dynamic>>("$base/commits?sha=$activeBranch&per_page=10").catchError(
              (_) => Response<List<dynamic>>(requestOptions: RequestOptions(), data: const []),
            ),
      ]);

      final releases = (results[0].data ?? []).map((e) {
        final m = e as Map<String, dynamic>;
        return RepoReleaseInfo(
          tagName: m["tag_name"]?.toString() ?? "",
          name: m["name"]?.toString() ?? m["tag_name"]?.toString() ?? "Release",
          body: m["body"]?.toString() ?? "No release notes provided.",
          publishedAt: m["published_at"]?.toString() ?? "",
          htmlUrl: m["html_url"]?.toString() ?? "https://github.com/$fullName",
        );
      }).toList();

      final commits = (results[1].data ?? []).map((e) {
        final m = e as Map<String, dynamic>;
        final commitObj = (m["commit"] as Map<String, dynamic>?) ?? {};
        final authorObj = (commitObj["author"] as Map<String, dynamic>?) ?? {};
        final sha = m["sha"]?.toString() ?? "";
        return RepoCommitInfo(
          sha: sha,
          shortSha: sha.length >= 7 ? sha.substring(0, 7) : sha,
          message: (commitObj["message"]?.toString() ?? "").split("\n").first,
          author: authorObj["name"]?.toString() ?? "Contributor",
          date: authorObj["date"]?.toString() ?? "",
          htmlUrl: m["html_url"]?.toString() ?? "https://github.com/$fullName",
        );
      }).toList();

      return RepoUpdateStatus(
        ok: true,
        fullName: repoData["full_name"]?.toString() ?? fullName,
        description: repoData["description"]?.toString() ?? "",
        stars: (repoData["stargazers_count"] as num?)?.toInt() ?? 0,
        forks: (repoData["forks_count"] as num?)?.toInt() ?? 0,
        latestRelease: releases.isNotEmpty ? releases.first : null,
        latestCommit: commits.isNotEmpty ? commits.first : null,
        releases: releases,
        commits: commits,
      );
    } on DioException catch (e) {
      final code = e.response?.statusCode;
      final msg = code == 404
          ? "Repository github.com/$fullName was not found or is private."
          : code == 403
              ? "GitHub API rate limit reached. Try again later."
              : (e.message ?? "Unable to reach GitHub API.");
      return RepoUpdateStatus(ok: false, fullName: fullName, error: msg);
    } catch (e) {
      return RepoUpdateStatus(ok: false, fullName: fullName, error: jsonEncode(e.toString()));
    }
  }
}
