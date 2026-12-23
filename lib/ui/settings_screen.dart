import "package:flutter/material.dart";
import "package:provider/provider.dart";
import "package:url_launcher/url_launcher.dart";
import "../core/feature_flags.dart";
import "../core/theme_packs.dart";
import "../domain/models.dart";
import "../state/app_controller.dart";

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  Future<void> _showCreatePackDialog(AppController controller) async {
    final nameCtrl = TextEditingController();
    final taglineCtrl = TextEditingController(text: "Custom matte look");
    var accentHex = 0xFF0EA5E9;
    var radius = 10.0;

    final palette = [
      0xFF2563EB,
      0xFF059669,
      0xFFDC2626,
      0xFFD97706,
      0xFF0EA5E9,
      0xFF64748B
    ];

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModal) => AlertDialog(
          backgroundColor: controller.activeLookPack.surface,
          title: const Text("Create Look Pack"),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                TextField(
                    controller: nameCtrl,
                    decoration: const InputDecoration(labelText: "Pack name")),
                const SizedBox(height: 10),
                TextField(
                    controller: taglineCtrl,
                    decoration:
                        const InputDecoration(labelText: "Description")),
                const SizedBox(height: 14),
                const Text("Accent color",
                    style: TextStyle(fontSize: 12, color: Color(0xFF94A3B8))),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  children: palette
                      .map(
                        (hex) => GestureDetector(
                          onTap: () => setModal(() => accentHex = hex),
                          child: Container(
                            width: 30,
                            height: 30,
                            decoration: BoxDecoration(
                              color: Color(hex),
                              shape: BoxShape.circle,
                              border: Border.all(
                                color: accentHex == hex
                                    ? Colors.white
                                    : Colors.transparent,
                                width: 2,
                              ),
                            ),
                          ),
                        ),
                      )
                      .toList(),
                ),
                const SizedBox(height: 14),
                Text("Corner radius: ${radius.round()}px",
                    style: const TextStyle(
                        fontSize: 12, color: Color(0xFF94A3B8))),
                Slider(
                  value: radius,
                  min: 2,
                  max: 18,
                  divisions: 8,
                  onChanged: (v) => setModal(() => radius = v),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
                onPressed: () => Navigator.of(ctx).pop(),
                child: const Text("Cancel")),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: Color(accentHex)),
              onPressed: () {
                final name = nameCtrl.text.trim();
                if (name.isEmpty) return;
                controller.addCustomLookPack(
                  LookPack(
                    id: "custom_${DateTime.now().microsecondsSinceEpoch}",
                    name: name,
                    tagline: taglineCtrl.text.trim(),
                    canvasBg: const Color(0xFF0B0D11),
                    surface: const Color(0xFF11141B),
                    surfaceAlt: const Color(0xFF151922),
                    border: const Color(0xFF232936),
                    accent: Color(accentHex),
                    cornerRadius: radius,
                    isBuiltIn: false,
                  ),
                );
                Navigator.of(ctx).pop();
              },
              child: const Text("Create"),
            ),
          ],
        ),
      ),
    );
  }

  Widget _sectionHeader(String title) {
    return Padding(
      padding: const EdgeInsets.only(top: 18, bottom: 8),
      child: Text(
        title.toUpperCase(),
        style: const TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.8,
          color: Color(0xFF64748B),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<AppController>();
    final prefs = controller.prefs;
    final pack = controller.activeLookPack;
    final status = controller.repoStatus;

    return SafeArea(
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 18, 16, 32),
        children: [
          const Text("Settings",
              style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700)),
          const SizedBox(height: 6),
          const Text(
            "Personalization, download engine, repository tracker, and app info.",
            style: TextStyle(fontSize: 12, color: Color(0xFF94A3B8)),
          ),

          // --- Look Packs & Themes ---
          _sectionHeader("Themes & Look Packs"),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Text("Installed Packs",
                          style: TextStyle(
                              fontSize: 14, fontWeight: FontWeight.w600)),
                      const Spacer(),
                      TextButton.icon(
                        onPressed: () => _showCreatePackDialog(controller),
                        icon: const Icon(Icons.add, size: 16),
                        label: const Text("New Pack",
                            style: TextStyle(fontSize: 12)),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  ...controller.allLookPacks.map((lp) {
                    final active = lp.id == pack.id;
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(lp.cornerRadius),
                        onTap: () => controller.selectLookPack(lp.id),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 12, vertical: 10),
                          decoration: BoxDecoration(
                            color: active
                                ? lp.accent.withOpacity(0.14)
                                : pack.surfaceAlt,
                            borderRadius:
                                BorderRadius.circular(lp.cornerRadius),
                            border: Border.all(
                                color: active ? lp.accent : pack.border),
                          ),
                          child: Row(
                            children: [
                              Container(
                                width: 16,
                                height: 16,
                                decoration: BoxDecoration(
                                    color: lp.accent, shape: BoxShape.circle),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(lp.name,
                                        style: const TextStyle(
                                            fontSize: 13,
                                            fontWeight: FontWeight.w600)),
                                    Text(lp.tagline,
                                        style: const TextStyle(
                                            fontSize: 11,
                                            color: Color(0xFF94A3B8))),
                                  ],
                                ),
                              ),
                              if (!lp.isBuiltIn)
                                IconButton(
                                  icon: const Icon(Icons.delete_outline,
                                      size: 18),
                                  onPressed: () =>
                                      controller.deleteCustomLookPack(lp.id),
                                )
                              else if (active)
                                Icon(Icons.check_circle,
                                    size: 18, color: lp.accent),
                            ],
                          ),
                        ),
                      ),
                    );
                  }),
                ],
              ),
            ),
          ),

          // --- Personalization ---
          _sectionHeader("Personalization"),
          Card(
            child: Column(
              children: [
                ListTile(
                  title: const Text("Default Search Engine"),
                  trailing: DropdownButton<SearchEngineId>(
                    value: prefs.defaultSearchEngine,
                    underline: const SizedBox.shrink(),
                    onChanged: (v) {
                      if (v != null) {
                        controller
                            .updatePrefs((p) => p.defaultSearchEngine = v);
                      }
                    },
                    items: SearchEngineId.values
                        .map((e) => DropdownMenuItem(
                            value: e, child: Text(e.name.toUpperCase())))
                        .toList(),
                  ),
                ),
                const Divider(height: 1),
                ListTile(
                  title: const Text("Appearance"),
                  subtitle: const Text("Choose light, dark, or follow device"),
                  trailing: DropdownButton<String>(
                    value: prefs.themeMode,
                    underline: const SizedBox.shrink(),
                    onChanged: (value) {
                      if (value != null) {
                        controller.updatePrefs((p) => p.themeMode = value);
                      }
                    },
                    items: const [
                      DropdownMenuItem(value: "system", child: Text("System")),
                      DropdownMenuItem(value: "light", child: Text("Light")),
                      DropdownMenuItem(value: "dark", child: Text("Dark")),
                    ],
                  ),
                ),
                const Divider(height: 1),
                ListTile(
                  title: const Text("Reset Home Bookmarks"),
                  subtitle: const Text("Restore default sites list"),
                  trailing: TextButton(
                    onPressed: controller.resetBookmarks,
                    child: const Text("Reset"),
                  ),
                ),
              ],
            ),
          ),

          // --- Downloads & Sourcing ---
          _sectionHeader("Downloads & Sourcing"),
          Card(
            child: Column(
              children: [
                ListTile(
                  title: const Text("Default Quality"),
                  trailing: DropdownButton<String>(
                    value: prefs.defaultQuality,
                    underline: const SizedBox.shrink(),
                    onChanged: (v) {
                      if (v != null) {
                        controller.updatePrefs((p) => p.defaultQuality = v);
                      }
                    },
                    items: const [
                      "2160p",
                      "1440p",
                      "1080p",
                      "720p",
                      "480p",
                      "Audio Only"
                    ]
                        .map((q) => DropdownMenuItem(value: q, child: Text(q)))
                        .toList(),
                  ),
                ),
                const Divider(height: 1),
                ListTile(
                  title: const Text("Container Format"),
                  trailing: DropdownButton<String>(
                    value: prefs.defaultContainer,
                    underline: const SizedBox.shrink(),
                    onChanged: (v) {
                      if (v != null) {
                        controller.updatePrefs((p) => p.defaultContainer = v);
                      }
                    },
                    items: const ["mp4", "mkv", "webm", "mp3", "m4a"]
                        .map((c) => DropdownMenuItem(
                            value: c, child: Text(c.toUpperCase())))
                        .toList(),
                  ),
                ),
                const Divider(height: 1),
                Padding(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text("Parallel Byte-Range Threads"),
                          Text("${prefs.defaultThreads}x",
                              style: const TextStyle(color: Color(0xFF94A3B8))),
                        ],
                      ),
                      Slider(
                        value: prefs.defaultThreads.toDouble(),
                        min: 1,
                        max: 16,
                        divisions: 15,
                        activeColor: pack.accent,
                        onChanged: (v) => controller
                            .updatePrefs((p) => p.defaultThreads = v.round()),
                      ),
                    ],
                  ),
                ),
                const Divider(height: 1),
                SwitchListTile(
                  title: const Text("Auto Popup on Copied Link"),
                  subtitle:
                      const Text("Inspect clipboard when returning to app"),
                  value: prefs.autoPopupOnCopy,
                  onChanged: (v) =>
                      controller.updatePrefs((p) => p.autoPopupOnCopy = v),
                ),
                const Divider(height: 1),
                SwitchListTile(
                  title: const Text("Browser TLS Impersonation"),
                  subtitle:
                      const Text("Use Chrome headers for strict social hosts"),
                  value: prefs.browserImpersonation,
                  onChanged: (v) =>
                      controller.updatePrefs((p) => p.browserImpersonation = v),
                ),
                const Divider(height: 1),
                SwitchListTile(
                  title: const Text("Smart Subfolders"),
                  subtitle:
                      const Text("Sort into Videos, Audio, Social, Documents"),
                  value: prefs.smartSubfolders,
                  onChanged: (v) =>
                      controller.updatePrefs((p) => p.smartSubfolders = v),
                ),
                const Divider(height: 1),
                SwitchListTile(
                  title: const Text("Auto SHA-256 Checksum"),
                  subtitle:
                      const Text("Verify integrity of completed downloads"),
                  value: prefs.autoVerifyChecksum,
                  onChanged: (v) =>
                      controller.updatePrefs((p) => p.autoVerifyChecksum = v),
                ),
                const Divider(height: 1),
                SwitchListTile(
                  title: const Text("Embed Metadata & Thumbnails"),
                  value: prefs.embedMetadata,
                  onChanged: (v) =>
                      controller.updatePrefs((p) => p.embedMetadata = v),
                ),
                const Divider(height: 1),
                SwitchListTile(
                  title: const Text("Auto-Fetch Subtitles"),
                  subtitle: Text("Language: ${prefs.subtitleLang}"),
                  value: prefs.autoFetchSubtitles,
                  onChanged: (v) =>
                      controller.updatePrefs((p) => p.autoFetchSubtitles = v),
                ),
                const Divider(height: 1),
                Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text("Native yt-dlp Extractor Engine",
                          style: TextStyle(fontWeight: FontWeight.w600)),
                      const SizedBox(height: 4),
                      Text(
                        "Current version: ${controller.engineVersion}",
                        style: const TextStyle(
                            fontSize: 12, color: Color(0xFF94A3B8)),
                      ),
                      if (controller.engineStatusMessage != null) ...[
                        const SizedBox(height: 4),
                        Text(controller.engineStatusMessage!,
                            style: const TextStyle(
                                fontSize: 11, color: Color(0xFFCBD5E1))),
                      ],
                      const SizedBox(height: 10),
                      Row(
                        children: [
                          FilledButton(
                            style: FilledButton.styleFrom(
                                backgroundColor: pack.accent),
                            onPressed: (!FeatureFlags.socialEngine ||
                                    controller.engineUpdating)
                                ? null
                                : () => controller
                                    .updateSocialEngine(EngineChannel.stable),
                            child: const Text("Update Stable"),
                          ),
                          const SizedBox(width: 8),
                          OutlinedButton(
                            style: OutlinedButton.styleFrom(
                                side: BorderSide(color: pack.border)),
                            onPressed: (!FeatureFlags.socialEngine ||
                                    controller.engineUpdating)
                                ? null
                                : () => controller
                                    .updateSocialEngine(EngineChannel.nightly),
                            child: const Text("Nightly"),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),

          // --- Repo Update Tracker ---
          _sectionHeader("Repository Updates"),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          "github.com/${prefs.repoOwner}/${prefs.repoName}",
                          style: const TextStyle(
                              fontWeight: FontWeight.w600, fontSize: 13),
                        ),
                      ),
                      FilledButton.tonal(
                        onPressed: controller.repoChecking
                            ? null
                            : () => controller.checkRepoUpdates(),
                        child: Text(controller.repoChecking
                            ? "Checking..."
                            : "Check Now"),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    "Installed: ${prefs.installedVersion}"
                    "${status?.latestRelease != null ? " • Latest: ${status!.latestRelease!.tagName}" : ""}",
                    style:
                        const TextStyle(fontSize: 12, color: Color(0xFF94A3B8)),
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text("Auto-Check on Launch"),
                    value: prefs.autoCheckUpdates,
                    onChanged: (v) =>
                        controller.updatePrefs((p) => p.autoCheckUpdates = v),
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text("Auto-Popup Release Updates"),
                    subtitle: const Text(
                        "Check on launch and resume (up to once every 6 hours) and show a verified APK update prompt"),
                    value: prefs.autoPreviewUpdates,
                    onChanged: (v) =>
                        controller.updatePrefs((p) => p.autoPreviewUpdates = v),
                  ),
                  if (controller.updateMessage != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text(
                        controller.updateMessage!,
                        style: const TextStyle(
                            fontSize: 11, color: Color(0xFF94A3B8)),
                      ),
                    ),
                  if (status?.ok == false && status?.error != null)
                    Text(status!.error!,
                        style: const TextStyle(
                            fontSize: 11, color: Color(0xFFF87171))),
                  if (status?.latestCommit != null) ...[
                    const Divider(),
                    Text(
                      "Latest Commit (${status!.latestCommit!.shortSha}): ${status.latestCommit!.message}",
                      style: const TextStyle(
                          fontSize: 12, color: Color(0xFFCBD5E1)),
                    ),
                    const SizedBox(height: 6),
                    TextButton(
                      onPressed: () => launchUrl(
                        Uri.parse(
                            "https://github.com/${prefs.repoOwner}/${prefs.repoName}"),
                        mode: LaunchMode.externalApplication,
                      ),
                      child: const Text("Open Repository ↗"),
                    ),
                  ],
                ],
              ),
            ),
          ),

          // --- About ---
          _sectionHeader("About ChronicTube"),
          const Card(
            child: Padding(
              padding: EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text("ChronicTube Native Android (Flutter + Kotlin)",
                      style: TextStyle(fontWeight: FontWeight.w600)),
                  SizedBox(height: 6),
                  Text(
                    "Build flavor: ${FeatureFlags.socialEngine ? "Direct Build (yt-dlp + FFmpeg + aria2c enabled)" : "Store Build (Direct HTTP, RSS & Open Repos only)"}",
                    style: TextStyle(fontSize: 12, color: Color(0xFF94A3B8)),
                  ),
                  SizedBox(height: 8),
                  Text(
                    "Features include unlimited downloads, multi-threaded byte-range chunking, clipboard and Android Share Intent link inspection, unlimited home bookmarks with YouTube search, native local media playback, private PIN + decoy Vault, customizable matte Look Packs, and live GitHub repository update tracking.",
                    style: TextStyle(
                        fontSize: 12, color: Color(0xFFCBD5E1), height: 1.4),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
