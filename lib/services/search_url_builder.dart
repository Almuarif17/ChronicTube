import "../domain/models.dart";

class SearchUrlBuilder {
  static String label(SearchEngineId engine) => switch (engine) {
        SearchEngineId.youtube => "YouTube",
        SearchEngineId.vimeo => "Vimeo",
        SearchEngineId.dailymotion => "Dailymotion",
        SearchEngineId.soundcloud => "SoundCloud",
        SearchEngineId.archive => "Internet Archive",
      };

  static Uri build(SearchEngineId engine, String query) {
    final encoded = Uri.encodeQueryComponent(query.trim());
    return switch (engine) {
      SearchEngineId.youtube =>
        Uri.parse("https://www.youtube.com/results?search_query=$encoded"),
      SearchEngineId.vimeo => Uri.parse("https://vimeo.com/search?q=$encoded"),
      SearchEngineId.dailymotion =>
        Uri.parse("https://www.dailymotion.com/search/$encoded"),
      SearchEngineId.soundcloud =>
        Uri.parse("https://soundcloud.com/search?q=$encoded"),
      SearchEngineId.archive =>
        Uri.parse("https://archive.org/search?query=$encoded"),
    };
  }
}
