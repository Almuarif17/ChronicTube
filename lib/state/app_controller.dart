import "dart:async";
import "package:flutter/material.dart";
import "package:flutter/services.dart";
import "../core/feature_flags.dart";
import "../core/storage_service.dart";
import "../core/theme_packs.dart";
import "../domain/models.dart";
import "../services/ai_organizer_service.dart";
import "../services/app_update_service.dart";
import "../services/chunk_planner.dart";
import "../services/download_coordinator.dart";
import "../services/engine_bridge.dart";
import "../services/repo_update_service.dart";
import "../services/smart_clipboard_service.dart";
import "../services/url_text_parser.dart";

class AppController extends ChangeNotifier {
  final StorageService storage;
  final EngineBridge engineBridge;
  final SmartClipboardService clipboardService;
  final DownloadCoordinator coordinator;
  final RepoUpdateService repoUpdateService;
  final AppUpdateService appUpdateService;
  final AiOrganizerService aiOrganizerService;

  late DownloadPrefs prefs;
  late List<BookmarkSite> bookmarks;
  late List<MediaItem> mediaItems;
  late List<LookPack> customPacks;
  late String activePackId;
  late String _realPin;
  late String _decoyPin;

  final List<DownloadTask> tasks = [];
  MediaItem? selectedMediaItem;
  String engineVersion = "checking...";
  bool engineUpdating = false;
  String? engineStatusMessage;

  RepoUpdateStatus? repoStatus;
  bool repoChecking = false;
  String? lastPreviewedKey;
  bool pendingAutoPreview = false;
  InstalledAppInfo? installedAppInfo;
  AppUpdateInfo? availableAppUpdate;
  bool updateDownloading = false;
  double updateDownloadProgress = 0;
  String? updateMessage;
  String? pendingInstallPath;
  DateTime? _lastAutomaticUpdateCheck;

  bool vaultUnlocked = false;
  bool vaultDecoyMode = false;
  String? lastClipboardUrl;
  bool inspectingUrl = false;
  String? inspectionStatus;
  String? inspectionError;
  String? inspectionUrl;
  MetadataCacheEntry? pendingSheetEntry;
  int _inspectionGeneration = 0;
  int currentTabIndex = 0;

  bool organizingMedia = false;
  String? aiOrganizerError;
  String? snackMessage;

  AppController._({
    required this.storage,
    required this.engineBridge,
    required this.clipboardService,
    required this.coordinator,
    required this.repoUpdateService,
    required this.appUpdateService,
    required this.aiOrganizerService,
  }) {
    prefs = storage.loadPrefs();
    bookmarks = storage.loadBookmarks();
    mediaItems = storage.loadMediaItems();
    customPacks = storage.loadCustomPacks();
    activePackId = storage.loadActivePackId();
    _realPin = storage.loadRealPin();
    _decoyPin = storage.loadDecoyPin();
    if (mediaItems.isNotEmpty) {
      selectedMediaItem = mediaItems.firstWhere(
        (m) => !m.vaultLocked,
        orElse: () => mediaItems.first,
      );
    }
  }

  static Future<AppController> bootstrap() async {
    final storage = await StorageService.init();
    final bridge = EngineBridge();
    final controller = AppController._(
      storage: storage,
      engineBridge: bridge,
      clipboardService: SmartClipboardService(bridge),
      coordinator: DownloadCoordinator(bridge),
      repoUpdateService: RepoUpdateService(),
      appUpdateService: AppUpdateService(),
      aiOrganizerService: AiOrganizerService(),
    );
    await controller._initRuntime();
    return controller;
  }

  Future<void> _initRuntime() async {
    coordinator.attachProgressListener((_) => notifyListeners());
    engineBridge.listenForSharedUrls((sharedText) {
      handleIncomingUrlText(sharedText);
    });

    engineVersion = await engineBridge.version();
    try {
      installedAppInfo = await appUpdateService.installedInfo();
      prefs.installedVersion = installedAppInfo!.versionName;
      await storage.savePrefs(prefs);
    } catch (_) {
      // Keep app startup available even if the update bridge cannot report package info.
    }
    notifyListeners();

    if (prefs.autoCheckUpdates) {
      unawaited(checkRepoUpdates(silent: true, force: true));
    }
  }

  List<LookPack> get allLookPacks => [...kBuiltInLookPacks, ...customPacks];

  LookPack get activeLookPack => allLookPacks.firstWhere(
        (p) => p.id == activePackId,
        orElse: () => kBuiltInLookPacks.first,
      );

  ThemeMode get materialThemeMode => switch (prefs.themeMode) {
        "light" => ThemeMode.light,
        "dark" => ThemeMode.dark,
        _ => ThemeMode.system,
      };

  ThemeData themeFor(Brightness brightness) =>
      buildChronicTubeTheme(activeLookPack, brightness: brightness);

  ThemeData get themeData => themeFor(
        prefs.themeMode == "light" ? Brightness.light : Brightness.dark,
      );

  void setTab(int index) {
    currentTabIndex = index;
    notifyListeners();
  }

  String? consumeSnack() {
    final msg = snackMessage;
    snackMessage = null;
    return msg;
  }

  void _toast(String msg) {
    snackMessage = msg;
    notifyListeners();
  }

  void showMessage(String message) => _toast(message);

  // --- Personalization & Look Packs ---
  Future<void> selectLookPack(String packId) async {
    activePackId = packId;
    await storage.saveActivePackId(packId);
    notifyListeners();
  }

  Future<void> addCustomLookPack(LookPack pack) async {
    customPacks = [...customPacks, pack];
    activePackId = pack.id;
    await storage.saveCustomPacks(customPacks);
    await storage.saveActivePackId(pack.id);
    _toast("Created look pack \"${pack.name}\".");
  }

  Future<void> deleteCustomLookPack(String packId) async {
    customPacks = customPacks.where((p) => p.id != packId).toList();
    if (activePackId == packId) {
      activePackId = kBuiltInLookPacks.first.id;
      await storage.saveActivePackId(activePackId);
    }
    await storage.saveCustomPacks(customPacks);
    notifyListeners();
  }

  // --- Preferences ---
  Future<void> updatePrefs(void Function(DownloadPrefs p) mutate) async {
    mutate(prefs);
    await storage.savePrefs(prefs);
    notifyListeners();
  }

  // --- Unlimited Bookmarks ---
  Future<void> addBookmark(BookmarkSite site) async {
    bookmarks = [...bookmarks, site];
    await storage.saveBookmarks(bookmarks);
    _toast("Added bookmark ${site.name}.");
  }

  Future<void> removeBookmark(String id) async {
    bookmarks = bookmarks.where((b) => b.id != id).toList();
    await storage.saveBookmarks(bookmarks);
    notifyListeners();
  }

  Future<void> resetBookmarks() async {
    bookmarks = List.of(kDefaultBookmarks);
    await storage.saveBookmarks(bookmarks);
    _toast("Restored default bookmarks.");
  }

  // --- Clipboard & URL Inspection ---
  Future<void> checkClipboardAndPrompt({bool force = false}) async {
    if (!force && !prefs.autoPopupOnCopy) return;
    try {
      final url = await clipboardService.readClipboardUrl();
      if (url == null || url.isEmpty) {
        if (force) _toast("No HTTP(S) link found in the clipboard.");
        return;
      }
      if (!force && url == lastClipboardUrl) return;
      lastClipboardUrl = url;
      await inspectAndPrompt(url);
    } catch (e) {
      _toast("Could not read clipboard: $e");
    }
  }

  Future<void> handleIncomingUrlText(String text) async {
    final url = UrlTextParser.firstHttpUrl(text);
    if (url == null) {
      _toast("No valid HTTP(S) link was found in the shared text.");
      return;
    }
    await inspectAndPrompt(url);
  }

  Future<void> inspectAndPrompt(String rawUrl) async {
    final url = UrlTextParser.firstHttpUrl(rawUrl);
    if (url == null) {
      _toast("Paste a valid http:// or https:// media link.");
      return;
    }
    final generation = ++_inspectionGeneration;
    if (inspectingUrl) {
      await clipboardService.cancelActiveInspection();
    }
    inspectingUrl = true;
    pendingSheetEntry = null;
    inspectionError = null;
    inspectionUrl = url;
    inspectionStatus = "Identifying source and checking available media…";
    snackMessage = null;
    notifyListeners();
    try {
      final entry = await clipboardService
          .inspectUrl(url, impersonate: prefs.browserImpersonation)
          .timeout(const Duration(seconds: 52));
      if (generation != _inspectionGeneration) return;
      pendingSheetEntry = entry;
      inspectionStatus = null;
      snackMessage = null;
    } catch (e) {
      if (generation != _inspectionGeneration) return;
      inspectionStatus = null;
      inspectionError = _inspectionErrorMessage(e);
      _toast(inspectionError!);
    } finally {
      if (generation == _inspectionGeneration) {
        inspectingUrl = false;
        notifyListeners();
      }
    }
  }

  String _inspectionErrorMessage(Object error) {
    if (error is TimeoutException) {
      return "Inspection timed out. The source may be slow, login-protected, or blocking requests. Try opening it in the browser.";
    }
    if (error is PlatformException) {
      final code = error.code.toUpperCase();
      final detail = error.message?.trim();
      final suffix =
          detail == null || detail.isEmpty ? "" : " Details: $detail";
      switch (code) {
        case "AUTH_REQUIRED":
          return "This source requires sign-in. Open it in a browser where you are signed in; ChronicTube will not bypass login.$suffix";
        case "ACCESS_BLOCKED":
        case "FORBIDDEN":
          return "The source is blocking automated inspection. No access controls were bypassed.$suffix";
        case "GEO_BLOCKED":
          return "This media is not available from the current region.$suffix";
        case "PRIVATE":
          return "This media is private, removed, or unavailable to this source.$suffix";
        case "NO_FORMATS":
          return "The page was reached, but no downloadable audio or video formats were exposed.$suffix";
        case "EXTRACTOR_OUTDATED":
          return "The site's extractor may be outdated. Update the engine and try again.$suffix";
        case "UNSUPPORTED":
          return "This link is not supported for media inspection. You can still open it in the browser.$suffix";
        default:
          return "Could not inspect this source. Check the link or open it in the browser.$suffix";
      }
    }
    if (error is UnsupportedError) {
      return "Media inspection is disabled in this build; you can still open the link in the browser.";
    }
    return "Could not inspect this source. Check the link or open it in the browser.";
  }

  void clearPendingSheet() {
    pendingSheetEntry = null;
    notifyListeners();
  }

  void clearInspectionError() {
    inspectionError = null;
    notifyListeners();
  }

  // --- Unlimited Download Queue ---
  Future<void> enqueueFromMetadata({
    required MetadataCacheEntry entry,
    required FormatOption format,
    int? threadsOverride,
  }) async {
    final threads = (threadsOverride ?? prefs.defaultThreads).clamp(1, 16);
    final totalBytes =
        format.filesizeBytes > 0 ? format.filesizeBytes : entry.totalBytes;
    final strategy = ChunkPlanner.selectStrategy(
      totalBytes: totalBytes,
      acceptRanges: entry.acceptRanges,
      sourceType: entry.sourceType,
    );
    final chunks = strategy == DownloadStrategy.chunked
        ? ChunkPlanner.planByteChunks(totalBytes, threads)
        : <ChunkSegment>[];

    final task = DownloadTask(
      id: "task_${DateTime.now().microsecondsSinceEpoch}",
      title: entry.title,
      url: entry.inputUrl,
      canonicalUrl: entry.canonicalUrl,
      sourceType: entry.sourceType,
      strategy: strategy,
      formatId: format.id,
      formatLabel: format.label,
      totalBytes: totalBytes,
      threads: strategy == DownloadStrategy.chunked
          ? chunks.length
          : strategy == DownloadStrategy.socialBridge
              ? threads
              : 1,
      chunks: chunks,
      createdAt: DateTime.now(),
    );

    tasks.insert(0, task);
    pendingSheetEntry = null;
    _toast("Queued \"${task.title}\" (${format.label}).");

    unawaited(
      coordinator.startTask(
        task: task,
        prefs: prefs,
        formatExt: format.ext,
        onUpdate: (_) => notifyListeners(),
        onComplete: (doneTask, mediaItem) async {
          mediaItems = [mediaItem, ...mediaItems];
          selectedMediaItem ??= mediaItem;
          await storage.saveMediaItems(mediaItems);
          _toast("Saved \"${doneTask.title}\".");
        },
      ),
    );
  }

  Future<void> enqueueBatchUrls(String multilineText) async {
    final urls = multilineText
        .split(RegExp(r"[\r\n\s]+"))
        .map((e) => e.trim())
        .where((e) => e.startsWith("http://") || e.startsWith("https://"))
        .toList();
    if (urls.isEmpty) {
      _toast("No valid URLs found in batch input.");
      return;
    }
    var queued = 0;
    for (final u in urls) {
      try {
        final entry = await clipboardService.inspectUrl(
          u,
          impersonate: prefs.browserImpersonation,
        );
        await enqueueFromMetadata(entry: entry, format: entry.formats.first);
        queued++;
      } catch (_) {}
    }
    _toast("Queued $queued of ${urls.length} batch URLs.");
  }

  Future<void> pauseTask(DownloadTask task) async {
    await coordinator.pauseOrCancelTask(task);
    notifyListeners();
  }

  Future<void> resumeOrRetryTask(DownloadTask task) async {
    final extMatch = task.formatLabel.toLowerCase().contains("mp3")
        ? "mp3"
        : (task.formatLabel.toLowerCase().contains("pdf")
            ? "pdf"
            : prefs.defaultContainer);
    task.retryCount++;
    unawaited(
      coordinator.startTask(
        task: task,
        prefs: prefs,
        formatExt: extMatch,
        onUpdate: (_) => notifyListeners(),
        onComplete: (doneTask, mediaItem) async {
          mediaItems = [mediaItem, ...mediaItems];
          selectedMediaItem ??= mediaItem;
          await storage.saveMediaItems(mediaItems);
          _toast("Saved \"${doneTask.title}\".");
        },
      ),
    );
  }

  Future<void> removeTask(String taskId) async {
    final match = tasks.where((t) => t.id == taskId).toList();
    if (match.isNotEmpty) {
      await coordinator.pauseOrCancelTask(match.first);
    }
    tasks.removeWhere((t) => t.id == taskId);
    notifyListeners();
  }

  // --- Engine Maintenance (yt-dlp) ---
  Future<void> updateSocialEngine(EngineChannel channel) async {
    if (!FeatureFlags.socialEngine) {
      engineStatusMessage = "Social engine disabled in Store Build.";
      notifyListeners();
      return;
    }
    engineUpdating = true;
    engineStatusMessage = "Updating yt-dlp (${channel.name})...";
    notifyListeners();
    try {
      final result = await engineBridge.updateEngine(channel);
      engineVersion = result["version"] ?? engineVersion;
      engineStatusMessage =
          "Engine status: ${result["status"]} ($engineVersion)";
    } catch (e) {
      engineStatusMessage = "Update failed: $e";
    } finally {
      engineUpdating = false;
      notifyListeners();
    }
  }

  // --- GitHub Releases and in-app updates ---
  bool get hasRepoUpdate => hasAppUpdate;

  bool get hasAppUpdate {
    final installed = installedAppInfo;
    final release = availableAppUpdate;
    return installed != null &&
        release != null &&
        release.isNewerThan(installed);
  }

  Future<void> checkRepoUpdates(
      {bool silent = false, bool force = false}) async {
    if (repoChecking) return;
    final lastCheck = _lastAutomaticUpdateCheck;
    if (!force &&
        silent &&
        lastCheck != null &&
        DateTime.now().difference(lastCheck) < const Duration(hours: 6)) {
      return;
    }
    repoChecking = true;
    _lastAutomaticUpdateCheck = DateTime.now();
    if (!silent) notifyListeners();
    try {
      installedAppInfo ??= await appUpdateService.installedInfo();
      final results = await Future.wait([
        repoUpdateService.checkUpdates(
          owner: prefs.repoOwner,
          repo: prefs.repoName,
          branch: prefs.repoBranch,
        ),
        appUpdateService.latestRelease(
            owner: prefs.repoOwner, repo: prefs.repoName),
      ]);
      repoStatus = results[0] as RepoUpdateStatus;
      availableAppUpdate = results[1] as AppUpdateInfo;
      updateMessage = null;
      if (hasAppUpdate) {
        final key = availableAppUpdate!.tag;
        final shouldPrompt = !silent ||
            (prefs.autoPreviewUpdates && key != prefs.lastDismissedUpdateTag);
        if (shouldPrompt &&
            key.isNotEmpty &&
            (key != lastPreviewedKey || !silent)) {
          lastPreviewedKey = key;
          pendingAutoPreview = true;
        }
      }
    } catch (e) {
      updateMessage = "Could not check GitHub Releases: $e";
      if (!silent) _toast(updateMessage!);
    } finally {
      repoChecking = false;
      notifyListeners();
    }
  }

  Future<void> downloadAndInstallUpdate() async {
    final release = availableAppUpdate;
    if (release == null || !hasAppUpdate) {
      _toast("There is no newer compatible ChronicTube release.");
      return;
    }
    updateDownloading = true;
    updateDownloadProgress = 0;
    updateMessage = "Downloading and verifying ${release.version}…";
    notifyListeners();
    try {
      final apk = await appUpdateService.downloadAndVerify(
        release,
        onProgress: (received, total) {
          updateDownloadProgress = total > 0 ? received / total : 0;
          notifyListeners();
        },
      );
      pendingInstallPath = apk.path;
      updateMessage =
          "APK verified. Android will ask you to allow ChronicTube to install updates if this is your first update.";
      final result = await appUpdateService.installApk(apk.path);
      if (result == "permission_required") {
        updateMessage =
            "Allow installs from ChronicTube in Android Settings, return here, then tap Continue install.";
        _toast(updateMessage!);
      } else if (result == "installer_started") {
        updateMessage =
            "Android's installer is open. Confirm the update there to finish.";
        _toast(updateMessage!);
      } else {
        updateMessage =
            "Android could not open the installer. Tap Continue install to try again.";
      }
    } catch (e) {
      updateMessage = "Update failed: $e";
      _toast(updateMessage!);
    } finally {
      updateDownloading = false;
      notifyListeners();
    }
  }

  Future<void> continuePendingInstall() async {
    final path = pendingInstallPath;
    if (path == null) return downloadAndInstallUpdate();
    try {
      final result = await appUpdateService.installApk(path);
      updateMessage = result == "installer_started"
          ? "Android's installer is open. Confirm the update there to finish."
          : "Allow installs from ChronicTube in Android Settings, return, then tap Continue install.";
      _toast(updateMessage!);
    } catch (e) {
      updateMessage = "Could not start the installer: $e";
      _toast(updateMessage!);
    }
    notifyListeners();
  }

  void dismissAutoPreview() {
    pendingAutoPreview = false;
    final tag = availableAppUpdate?.tag;
    if (tag != null && tag.isNotEmpty) {
      prefs.lastDismissedUpdateTag = tag;
      unawaited(storage.savePrefs(prefs));
    }
    notifyListeners();
  }

  // --- Player & Library ---
  void selectMediaForPlayback(MediaItem item) {
    selectedMediaItem = item;
    currentTabIndex = 2; // Player tab
    notifyListeners();
  }

  Future<void> deleteMediaItem(String id) async {
    mediaItems = mediaItems.where((m) => m.id != id).toList();
    if (selectedMediaItem?.id == id) {
      selectedMediaItem = mediaItems.isNotEmpty ? mediaItems.first : null;
    }
    await storage.saveMediaItems(mediaItems);
    notifyListeners();
  }

  Future<void> organizeMediaWithAi(MediaItem item) async {
    organizingMedia = true;
    aiOrganizerError = null;
    notifyListeners();
    try {
      final res = await aiOrganizerService.organize(item);
      item.aiCategory = res.category;
      item.tags = res.tags;
      item.summary = res.summary;
      await storage.saveMediaItems(mediaItems);
      _toast("Organized into ${res.category}.");
    } catch (e) {
      aiOrganizerError = e.toString();
    } finally {
      organizingMedia = false;
      notifyListeners();
    }
  }

  // --- Vault (PIN + Decoy PIN) ---
  List<MediaItem> get visibleLibraryItems =>
      mediaItems.where((m) => !m.vaultLocked).toList();

  List<MediaItem> get vaultLockedItems {
    if (!vaultUnlocked || vaultDecoyMode) return const [];
    return mediaItems.where((m) => m.vaultLocked).toList();
  }

  bool submitVaultPin(String pin) {
    if (pin == _realPin) {
      vaultUnlocked = true;
      vaultDecoyMode = false;
      notifyListeners();
      return true;
    }
    if (pin == _decoyPin) {
      vaultUnlocked = true;
      vaultDecoyMode = true;
      notifyListeners();
      return true;
    }
    return false;
  }

  void lockVault() {
    vaultUnlocked = false;
    vaultDecoyMode = false;
    notifyListeners();
  }

  Future<void> toggleVaultLock(MediaItem item) async {
    item.vaultLocked = !item.vaultLocked;
    if (item.vaultLocked && selectedMediaItem?.id == item.id) {
      selectedMediaItem =
          visibleLibraryItems.isNotEmpty ? visibleLibraryItems.first : null;
    }
    await storage.saveMediaItems(mediaItems);
    _toast(item.vaultLocked
        ? "Moved \"${item.title}\" to Vault."
        : "Unlocked \"${item.title}\".");
  }

  Future<bool> updateVaultPins(
      {required String realPin, required String decoyPin}) async {
    if (realPin.length != 4 || decoyPin.length != 4 || realPin == decoyPin) {
      return false;
    }
    _realPin = realPin;
    _decoyPin = decoyPin;
    await storage.savePins(realPin, decoyPin);
    _toast("Updated Vault primary and decoy PINs.");
    return true;
  }

  @override
  void dispose() {
    coordinator.dispose();
    super.dispose();
  }
}
