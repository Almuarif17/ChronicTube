import "package:flutter/material.dart";

class LookPack {
  final String id;
  final String name;
  final String tagline;
  final Color canvasBg;
  final Color surface;
  final Color surfaceAlt;
  final Color border;
  final Color accent;
  final double cornerRadius;
  final bool isBuiltIn;

  const LookPack({
    required this.id,
    required this.name,
    required this.tagline,
    required this.canvasBg,
    required this.surface,
    required this.surfaceAlt,
    required this.border,
    required this.accent,
    this.cornerRadius = 10,
    this.isBuiltIn = true,
  });

  Map<String, dynamic> toJson() => {
        "id": id,
        "name": name,
        "tagline": tagline,
        "canvasBg": canvasBg.value,
        "surface": surface.value,
        "surfaceAlt": surfaceAlt.value,
        "border": border.value,
        "accent": accent.value,
        "cornerRadius": cornerRadius,
        "isBuiltIn": isBuiltIn,
      };

  factory LookPack.fromJson(Map<String, dynamic> json) => LookPack(
        id: json["id"] as String,
        name: json["name"] as String,
        tagline: json["tagline"] as String? ?? "",
        canvasBg: Color(json["canvasBg"] as int),
        surface: Color(json["surface"] as int),
        surfaceAlt: Color(json["surfaceAlt"] as int),
        border: Color(json["border"] as int),
        accent: Color(json["accent"] as int),
        cornerRadius: (json["cornerRadius"] as num?)?.toDouble() ?? 10,
        isBuiltIn: json["isBuiltIn"] as bool? ?? false,
      );
}

const List<LookPack> kBuiltInLookPacks = [
  LookPack(
    id: "studio-graphite",
    name: "Studio Graphite",
    tagline: "Crisp matte dark surfaces with cobalt controls",
    canvasBg: Color(0xFF0B0D11),
    surface: Color(0xFF11141B),
    surfaceAlt: Color(0xFF151922),
    border: Color(0xFF232936),
    accent: Color(0xFF2563EB),
    cornerRadius: 10,
  ),
  LookPack(
    id: "neutral-pro",
    name: "Neutral Pro",
    tagline: "Low-fatigue slate palette for daily use",
    canvasBg: Color(0xFF0F1217),
    surface: Color(0xFF161A21),
    surfaceAlt: Color(0xFF1C212A),
    border: Color(0xFF2B3240),
    accent: Color(0xFF64748B),
    cornerRadius: 6,
  ),
  LookPack(
    id: "emerald-desk",
    name: "Emerald Desk",
    tagline: "Deep zinc chassis with restrained emerald accents",
    canvasBg: Color(0xFF09090B),
    surface: Color(0xFF121215),
    surfaceAlt: Color(0xFF18181C),
    border: Color(0xFF27272E),
    accent: Color(0xFF059669),
    cornerRadius: 10,
  ),
  LookPack(
    id: "broadcast-red",
    name: "Broadcast Red",
    tagline: "Video-first matte dark theme with crimson accents",
    canvasBg: Color(0xFF0B0D11),
    surface: Color(0xFF11141B),
    surfaceAlt: Color(0xFF151922),
    border: Color(0xFF232936),
    accent: Color(0xFFDC2626),
    cornerRadius: 12,
  ),
  LookPack(
    id: "navy-blueprint",
    name: "Navy Blueprint",
    tagline: "Deep navy workspace with crisp steel-sky accents",
    canvasBg: Color(0xFF090E16),
    surface: Color(0xFF101723),
    surfaceAlt: Color(0xFF151E2D),
    border: Color(0xFF223047),
    accent: Color(0xFF0284C7),
    cornerRadius: 6,
  ),
  LookPack(
    id: "solar-amber",
    name: "Solar Amber",
    tagline: "Warm amber accent for a bright, high-contrast workspace",
    canvasBg: Color(0xFF11100B),
    surface: Color(0xFF1A1710),
    surfaceAlt: Color(0xFF242015),
    border: Color(0xFF3A3322),
    accent: Color(0xFFD97706),
    cornerRadius: 14,
  ),
];

ThemeData buildChronicTubeTheme(
  LookPack pack, {
  Brightness brightness = Brightness.dark,
}) {
  final isLight = brightness == Brightness.light;
  final canvas = isLight ? const Color(0xFFF7F8FC) : pack.canvasBg;
  final surface = isLight ? Colors.white : pack.surface;
  final surfaceAlt = isLight ? const Color(0xFFFFF8EF) : pack.surfaceAlt;
  final border = isLight ? const Color(0xFFE3E7EF) : pack.border;
  final onSurface = isLight ? const Color(0xFF182230) : const Color(0xFFF1F5F9);
  final onSurfaceVariant =
      isLight ? const Color(0xFF596579) : const Color(0xFFADB7C7);
  final onAccent = pack.accent.computeLuminance() > 0.45
      ? const Color(0xFF1F2937)
      : Colors.white;

  return ThemeData(
    useMaterial3: true,
    brightness: brightness,
    scaffoldBackgroundColor: canvas,
    colorScheme: ColorScheme.fromSeed(
      seedColor: pack.accent,
      brightness: brightness,
    ).copyWith(
      surface: surface,
      primary: pack.accent,
      secondary: pack.accent,
      outline: border,
      onSurface: onSurface,
      onSurfaceVariant: onSurfaceVariant,
      onPrimary: onAccent,
    ),
    cardTheme: CardTheme(
      color: surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(pack.cornerRadius),
        side: BorderSide(color: border),
      ),
    ),
    dividerColor: border,
    appBarTheme: AppBarTheme(
      backgroundColor: canvas,
      foregroundColor: onSurface,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(
        color: onSurface,
        fontSize: 18,
        fontWeight: FontWeight.w700,
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: surface,
      indicatorColor: pack.accent.withOpacity(isLight ? 0.14 : 0.2),
      elevation: 0,
    ),
    snackBarTheme: SnackBarThemeData(
      backgroundColor: surface,
      contentTextStyle: TextStyle(color: onSurface),
      behavior: SnackBarBehavior.floating,
    ),
    textTheme: ThemeData(brightness: brightness).textTheme.apply(
          bodyColor: onSurface,
          displayColor: onSurface,
        ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: surfaceAlt,
      hintStyle: TextStyle(color: onSurfaceVariant),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(pack.cornerRadius),
        borderSide: BorderSide(color: border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(pack.cornerRadius),
        borderSide: BorderSide(color: border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(pack.cornerRadius),
        borderSide: BorderSide(color: pack.accent, width: 1.5),
      ),
    ),
  );
}
