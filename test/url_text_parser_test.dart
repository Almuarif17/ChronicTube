import "package:flutter_test/flutter_test.dart";
import "package:chronictube/services/url_text_parser.dart";

void main() {
  group("UrlTextParser.firstHttpUrl", () {
    test("keeps a plain video URL", () {
      expect(
        UrlTextParser.firstHttpUrl("https://youtu.be/abc123?t=17"),
        "https://youtu.be/abc123?t=17",
      );
    });

    test("extracts a URL from a share caption and strips sentence punctuation",
        () {
      expect(
        UrlTextParser.firstHttpUrl(
            "Watch this clip: https://www.youtube.com/watch?v=abc123."),
        "https://www.youtube.com/watch?v=abc123",
      );
    });

    test("strips an unmatched closing parenthesis", () {
      expect(
        UrlTextParser.firstHttpUrl(
            "Video (https://www.tiktok.com/@user/video/12345)"),
        "https://www.tiktok.com/@user/video/12345",
      );
    });

    test("rejects non-web and malformed text", () {
      expect(UrlTextParser.firstHttpUrl("ftp://example.com/video.mp4"), isNull);
      expect(UrlTextParser.firstHttpUrl("just a title"), isNull);
      expect(UrlTextParser.firstHttpUrl("https:///missing-host"), isNull);
    });
  });
}
