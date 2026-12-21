/// Extracts the first HTTP(S) URL from text shared by apps or pasted from a
/// clipboard. Share payloads often include a title or punctuation around it.
class UrlTextParser {
  static final RegExp _urlPattern = RegExp(
    r'''https?://[^\s<>"']+''',
    caseSensitive: false,
  );

  static String? firstHttpUrl(String text) {
    final match = _urlPattern.firstMatch(text);
    if (match == null) return null;

    var candidate = match.group(0)!.trim();
    // Strip common punctuation added by prose, while preserving punctuation
    // that can legitimately occur inside a URL.
    while (candidate.isNotEmpty &&
        '.,;:!?'.contains(candidate[candidate.length - 1])) {
      candidate = candidate.substring(0, candidate.length - 1);
    }
    while (candidate.endsWith(')') &&
        '('.allMatches(candidate).length < ')'.allMatches(candidate).length) {
      candidate = candidate.substring(0, candidate.length - 1);
    }
    while (candidate.endsWith(']') &&
        '['.allMatches(candidate).length < ']'.allMatches(candidate).length) {
      candidate = candidate.substring(0, candidate.length - 1);
    }

    final uri = Uri.tryParse(candidate);
    if (uri == null ||
        (uri.scheme != 'http' && uri.scheme != 'https') ||
        uri.host.isEmpty) {
      return null;
    }
    return uri.toString();
  }
}
