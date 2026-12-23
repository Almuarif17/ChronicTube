import "package:flutter_test/flutter_test.dart";
import "package:chronictube/domain/models.dart";
import "package:chronictube/services/search_url_builder.dart";

void main() {
  group("SearchUrlBuilder", () {
    test("uses the selected provider and safely encodes search text", () {
      final cases = <SearchEngineId, String>{
        SearchEngineId.youtube: "www.youtube.com",
        SearchEngineId.vimeo: "vimeo.com",
        SearchEngineId.dailymotion: "www.dailymotion.com",
        SearchEngineId.soundcloud: "soundcloud.com",
        SearchEngineId.archive: "archive.org",
      };

      for (final entry in cases.entries) {
        final uri = SearchUrlBuilder.build(entry.key, "blue sky & sea");
        expect(uri.host, entry.value);
        expect(uri.toString(),
            contains(Uri.encodeQueryComponent("blue sky & sea")));
        expect(uri.toString(), isNot(contains("blue sky & sea")));
      }
    });
  });

  test("theme selection survives preference serialization", () {
    final preferences = DownloadPrefs(themeMode: "light");
    final restored = DownloadPrefs.fromJson(preferences.toJson());
    expect(restored.themeMode, "light");
  });

  group("FormatOption", () {
    test("retains audio or video kind and codec metadata", () {
      final option = FormatOption.fromMap({
        "id": "audio-128",
        "label": "Audio • M4A",
        "ext": "m4a",
        "resolution": "audio",
        "filesize": 1024,
        "mediaKind": "audio",
        "videoCodec": "none",
        "audioCodec": "aac",
      });

      expect(option.mediaKind, "audio");
      expect(option.audioCodec, "aac");
      expect(option.videoCodec, "none");
      expect(option.filesizeBytes, 1024);
    });
  });
}
