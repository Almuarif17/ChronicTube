import "dart:convert";
import "package:shared_preferences/shared_preferences.dart";
import "../core/theme_packs.dart";
import "../domain/models.dart";

class StorageService {
  static const _kPrefsKey = "ct_download_prefs_v1";
  static const _kBookmarksKey = "ct_bookmarks_v1";
  static const _kMediaKey = "ct_media_items_v1";
  static const _kCustomPacksKey = "ct_custom_packs_v1";
  static const _kActivePackKey = "ct_active_pack_id_v1";
  static const _kRealPinKey = "ct_vault_real_pin_v1";
  static const _kDecoyPinKey = "ct_vault_decoy_pin_v1";

  final SharedPreferences _prefs;

  StorageService(this._prefs);

  static Future<StorageService> init() async {
    final prefs = await SharedPreferences.getInstance();
    return StorageService(prefs);
  }

  DownloadPrefs loadPrefs() {
    final raw = _prefs.getString(_kPrefsKey);
    if (raw == null) return DownloadPrefs();
    return DownloadPrefs.fromJson(jsonDecode(raw) as Map<String, dynamic>);
  }

  Future<void> savePrefs(DownloadPrefs prefs) async {
    await _prefs.setString(_kPrefsKey, jsonEncode(prefs.toJson()));
  }

  List<BookmarkSite> loadBookmarks() {
    final raw = _prefs.getString(_kBookmarksKey);
    if (raw == null) return List.of(kDefaultBookmarks);
    final list = jsonDecode(raw) as List<dynamic>;
    return list.map((e) => BookmarkSite.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<void> saveBookmarks(List<BookmarkSite> items) async {
    await _prefs.setString(_kBookmarksKey, jsonEncode(items.map((e) => e.toJson()).toList()));
  }

  List<MediaItem> loadMediaItems() {
    final raw = _prefs.getString(_kMediaKey);
    if (raw == null) return [];
    final list = jsonDecode(raw) as List<dynamic>;
    return list.map((e) => MediaItem.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<void> saveMediaItems(List<MediaItem> items) async {
    await _prefs.setString(_kMediaKey, jsonEncode(items.map((e) => e.toJson()).toList()));
  }

  List<LookPack> loadCustomPacks() {
    final raw = _prefs.getString(_kCustomPacksKey);
    if (raw == null) return [];
    final list = jsonDecode(raw) as List<dynamic>;
    return list.map((e) => LookPack.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<void> saveCustomPacks(List<LookPack> packs) async {
    await _prefs.setString(_kCustomPacksKey, jsonEncode(packs.map((e) => e.toJson()).toList()));
  }

  String loadActivePackId() => _prefs.getString(_kActivePackKey) ?? "studio-graphite";
  Future<void> saveActivePackId(String id) => _prefs.setString(_kActivePackKey, id);

  String loadRealPin() => _prefs.getString(_kRealPinKey) ?? "1234";
  String loadDecoyPin() => _prefs.getString(_kDecoyPinKey) ?? "9999";

  Future<void> savePins(String realPin, String decoyPin) async {
    await _prefs.setString(_kRealPinKey, realPin);
    await _prefs.setString(_kDecoyPinKey, decoyPin);
  }
}
