import "dart:convert";
import "package:dio/dio.dart";
import "../core/feature_flags.dart";
import "../domain/models.dart";

class AiOrganizerResult {
  final String category;
  final List<String> tags;
  final List<String> summary;

  const AiOrganizerResult({
    required this.category,
    required this.tags,
    required this.summary,
  });
}

class AiOrganizerService {
  final Dio _dio = Dio(
    BaseOptions(
      connectTimeout: const Duration(seconds: 12),
      receiveTimeout: const Duration(seconds: 25),
    ),
  );

  /// Vault-locked media items are NEVER sent to cloud AI models.
  Future<AiOrganizerResult> organize(MediaItem item, {String notes = ""}) async {
    if (item.vaultLocked) {
      throw StateError("Vault-locked files are never transmitted to AI services.");
    }
    if (FeatureFlags.geminiApiKey.isEmpty) {
      throw StateError("Build with --dart-define=GEMINI_API_KEY=... to enable AI auto-organization.");
    }

    final prompt = """
Classify this media item into exactly one category (Lectures, Music, Tutorials, or Documents).
Filename: ${item.title}
Format: ${item.format}
Source: ${item.sourceUrl}
Notes: $notes

Respond ONLY with JSON: {"category":"...","tags":["..."],"summary":["...","...","..."]}
""";

    final res = await _dio.post<Map<String, dynamic>>(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${FeatureFlags.geminiApiKey}",
      data: {
        "contents": [
          {
            "parts": [
              {"text": prompt}
            ]
          }
        ],
        "generationConfig": {"responseMimeType": "application/json"},
      },
    );

    final text = res.data?["candidates"]?[0]?["content"]?["parts"]?[0]?["text"]?.toString() ?? "";
    final json = jsonDecode(text) as Map<String, dynamic>;
    return AiOrganizerResult(
      category: json["category"]?.toString() ?? "Documents",
      tags: (json["tags"] as List<dynamic>? ?? []).map((e) => e.toString()).toList(),
      summary: (json["summary"] as List<dynamic>? ?? []).map((e) => e.toString()).toList(),
    );
  }
}
