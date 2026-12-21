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
];

ThemeData buildChronicTubeTheme(LookPack pack) {
  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    scaffoldBackgroundColor: pack.canvasBg,
    colorScheme: ColorScheme.dark(
      surface: pack.surface,
      primary: pack.accent,
      secondary: pack.accent,
      outline: pack.border,
      onSurface: const Color(0xFFF1F5F9),
      onPrimary: Colors.white,
    ),
    cardTheme: CardTheme(
      color: pack.surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(pack.cornerRadius),
        side: BorderSide(color: pack.border),
      ),
    ),
    dividerColor: pack.border,
    appBarTheme: AppBarTheme(
      backgroundColor: pack.canvasBg,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: const TextStyle(
        color: Color(0xFFF1F5F9),
        fontSize: 18,
        fontWeight: FontWeight.w600,
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: pack.surface,
      indicatorColor: pack.accent.withOpacity(0.18),
      elevation: 0,
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: pack.surfaceAlt,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(pack.cornerRadius),
        borderSide: BorderSide(color: pack.border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(pack.cornerRadius),
        borderSide: BorderSide(color: pack.border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(pack.cornerRadius),
        borderSide: BorderSide(color: pack.accent),
      ),
    ),
  );
}
