class FeatureFlags {
  /// Pass --dart-define=SOCIAL_ENGINE=false to produce a Store-compliant build
  /// (direct HTTP/HTTPS, RSS/podcasts, and open repositories only).
  static const bool socialEngine =
      bool.fromEnvironment("SOCIAL_ENGINE", defaultValue: true);

  /// Optional Gemini API key injected securely at build time for AI Organizer.
  static const String geminiApiKey =
      String.fromEnvironment("GEMINI_API_KEY", defaultValue: "");
}
