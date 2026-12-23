import "package:flutter/material.dart";
import "package:provider/provider.dart";
import "../state/app_controller.dart";
import "downloads_screen.dart";
import "home_screen.dart";
import "player_screen.dart";
import "settings_screen.dart";
import "vault_screen.dart";
import "widgets/download_options_sheet.dart";
import "widgets/update_preview_dialog.dart";

class AppShell extends StatefulWidget {
  const AppShell({super.key});

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> with WidgetsBindingObserver {
  bool _sheetOpen = false;
  bool _previewOpen = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      final controller = context.read<AppController>();
      controller.checkClipboardAndPrompt();
      if (controller.prefs.autoCheckUpdates) {
        controller.checkRepoUpdates(silent: true);
      }
    }
  }

  void _syncOverlays(AppController controller) {
    final snack = controller.consumeSnack();
    if (snack != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(snack),
            behavior: SnackBarBehavior.floating,
            backgroundColor: Theme.of(context).colorScheme.surface,
          ),
        );
      });
    }

    final pendingEntry = controller.pendingSheetEntry;
    if (pendingEntry != null && !_sheetOpen) {
      _sheetOpen = true;
      WidgetsBinding.instance.addPostFrameCallback((_) async {
        if (!mounted) return;
        await showModalBottomSheet<void>(
          context: context,
          isScrollControlled: true,
          backgroundColor: Colors.transparent,
          builder: (_) => DownloadOptionsSheet(
            entry: pendingEntry,
            pack: controller.activeLookPack,
            defaultThreads: controller.prefs.defaultThreads,
            onConfirm: (format, threads) {
              controller.enqueueFromMetadata(
                entry: pendingEntry,
                format: format,
                threadsOverride: threads,
              );
              controller.setTab(1);
            },
          ),
        );
        _sheetOpen = false;
        if (mounted) controller.clearPendingSheet();
      });
    }

    if (controller.pendingAutoPreview &&
        controller.availableAppUpdate != null &&
        !_previewOpen) {
      _previewOpen = true;
      WidgetsBinding.instance.addPostFrameCallback((_) async {
        if (!mounted) return;
        await showDialog<void>(
          context: context,
          barrierDismissible: false,
          builder: (_) => AnimatedBuilder(
            animation: controller,
            builder: (context, _) => UpdatePreviewDialog(
              update: controller.availableAppUpdate!,
              installed: controller.installedAppInfo,
              pack: controller.activeLookPack,
              downloading: controller.updateDownloading,
              downloadProgress: controller.updateDownloadProgress,
              hasDownloadedApk: controller.pendingInstallPath != null,
              statusMessage: controller.updateMessage,
              onInstall: controller.pendingInstallPath != null
                  ? controller.continuePendingInstall
                  : controller.downloadAndInstallUpdate,
              onDismiss: () {
                controller.dismissAutoPreview();
                Navigator.of(context).pop();
              },
            ),
          ),
        );
        _previewOpen = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<AppController>();
    _syncOverlays(controller);

    final activeCount = controller.tasks
        .where(
            (t) => t.status.name == "downloading" || t.status.name == "queued")
        .length;

    const screens = [
      HomeScreen(),
      DownloadsScreen(),
      PlayerScreen(),
      VaultScreen(),
      SettingsScreen(),
    ];

    return Scaffold(
      body: IndexedStack(
        index: controller.currentTabIndex,
        children: screens,
      ),
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          border: Border(
            top: BorderSide(color: Theme.of(context).colorScheme.outline),
          ),
        ),
        child: NavigationBar(
          selectedIndex: controller.currentTabIndex,
          onDestinationSelected: controller.setTab,
          labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
          destinations: [
            const NavigationDestination(
              icon: Icon(Icons.home_outlined),
              selectedIcon: Icon(Icons.home),
              label: "Home",
            ),
            NavigationDestination(
              icon: Badge(
                isLabelVisible: activeCount > 0,
                label: Text("$activeCount"),
                child: const Icon(Icons.download_outlined),
              ),
              selectedIcon: Badge(
                isLabelVisible: activeCount > 0,
                label: Text("$activeCount"),
                child: const Icon(Icons.download),
              ),
              label: "Downloads",
            ),
            const NavigationDestination(
              icon: Icon(Icons.play_circle_outline),
              selectedIcon: Icon(Icons.play_circle),
              label: "Player",
            ),
            const NavigationDestination(
              icon: Icon(Icons.lock_outline),
              selectedIcon: Icon(Icons.lock),
              label: "Vault",
            ),
            NavigationDestination(
              icon: Badge(
                isLabelVisible: controller.hasRepoUpdate,
                smallSize: 8,
                child: const Icon(Icons.settings_outlined),
              ),
              selectedIcon: Badge(
                isLabelVisible: controller.hasRepoUpdate,
                smallSize: 8,
                child: const Icon(Icons.settings),
              ),
              label: "Settings",
            ),
          ],
        ),
      ),
    );
  }
}
