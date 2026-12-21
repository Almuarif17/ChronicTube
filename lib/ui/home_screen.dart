import "package:flutter/material.dart";
import "package:provider/provider.dart";
import "package:url_launcher/url_launcher.dart";
import "../domain/models.dart";
import "../state/app_controller.dart";
import "../services/url_text_parser.dart";

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final TextEditingController _inputCtrl = TextEditingController();

  @override
  void dispose() {
    _inputCtrl.dispose();
    super.dispose();
  }

  String _searchUrlFor(SearchEngineId engine, String query) {
    final encoded = Uri.encodeQueryComponent(query);
    switch (engine) {
      case SearchEngineId.youtube:
        return "https://www.youtube.com/results?search_query=$encoded";
      case SearchEngineId.vimeo:
        return "https://vimeo.com/search?q=$encoded";
      case SearchEngineId.dailymotion:
        return "https://www.dailymotion.com/search/$encoded";
      case SearchEngineId.soundcloud:
        return "https://soundcloud.com/search?q=$encoded";
      case SearchEngineId.archive:
        return "https://archive.org/search?query=$encoded";
    }
  }

  String _engineLabel(SearchEngineId engine) {
    switch (engine) {
      case SearchEngineId.youtube:
        return "YouTube";
      case SearchEngineId.vimeo:
        return "Vimeo";
      case SearchEngineId.dailymotion:
        return "Dailymotion";
      case SearchEngineId.soundcloud:
        return "SoundCloud";
      case SearchEngineId.archive:
        return "Archive.org";
    }
  }

  Future<void> _handleSubmit(AppController controller) async {
    final value = _inputCtrl.text.trim();
    if (value.isEmpty) return;

    final pastedUrl = UrlTextParser.firstHttpUrl(value);
    if (pastedUrl != null) {
      await controller.inspectAndPrompt(pastedUrl);
      return;
    }

    final uri =
        Uri.parse(_searchUrlFor(controller.prefs.defaultSearchEngine, value));
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  Future<void> _showAddBookmarkDialog(AppController controller) async {
    final nameCtrl = TextEditingController();
    final urlCtrl = TextEditingController(text: "https://");
    final catCtrl = TextEditingController(text: "Custom");
    final descCtrl = TextEditingController();

    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: controller.activeLookPack.surface,
        title: const Text("Add Bookmark"),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                  controller: nameCtrl,
                  decoration: const InputDecoration(labelText: "Name")),
              const SizedBox(height: 10),
              TextField(
                  controller: urlCtrl,
                  decoration: const InputDecoration(labelText: "URL")),
              const SizedBox(height: 10),
              TextField(
                  controller: catCtrl,
                  decoration: const InputDecoration(labelText: "Category")),
              const SizedBox(height: 10),
              TextField(
                  controller: descCtrl,
                  decoration: const InputDecoration(
                      labelText: "Description (optional)")),
            ],
          ),
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text("Cancel")),
          FilledButton(
            style: FilledButton.styleFrom(
                backgroundColor: controller.activeLookPack.accent),
            onPressed: () {
              final name = nameCtrl.text.trim();
              final url = urlCtrl.text.trim();
              if (name.isEmpty ||
                  (!url.startsWith("http://") && !url.startsWith("https://"))) {
                return;
              }
              controller.addBookmark(
                BookmarkSite(
                  id: "bm_${DateTime.now().microsecondsSinceEpoch}",
                  name: name,
                  url: url,
                  category: catCtrl.text.trim().isEmpty
                      ? "Custom"
                      : catCtrl.text.trim(),
                  description: descCtrl.text.trim(),
                ),
              );
              Navigator.of(ctx).pop();
            },
            child: const Text("Save"),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<AppController>();
    final pack = controller.activeLookPack;
    final activeEngine = controller.prefs.defaultSearchEngine;

    return SafeArea(
      child: CustomScrollView(
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 18, 16, 12),
            sliver: SliverToBoxAdapter(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(12),
                        child: Image.asset(
                          "assets/brand/chronictube_logo.png",
                          width: 42,
                          height: 42,
                          fit: BoxFit.cover,
                          semanticLabel: "ChronicTube TV robot download logo",
                        ),
                      ),
                      const SizedBox(width: 10),
                      const Text(
                        "ChronicTube",
                        style: TextStyle(
                            fontSize: 22,
                            fontWeight: FontWeight.w700,
                            letterSpacing: -0.3),
                      ),
                      const Spacer(),
                      OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(
                          side: BorderSide(color: pack.border),
                          foregroundColor: const Color(0xFFE2E8F0),
                          visualDensity: VisualDensity.compact,
                        ),
                        onPressed: () =>
                            controller.checkClipboardAndPrompt(force: true),
                        icon: const Icon(Icons.content_paste_go, size: 16),
                        label: const Text("Paste Link",
                            style: TextStyle(fontSize: 12)),
                      ),
                    ],
                  ),
                  const SizedBox(height: 18),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Text(
                                "Search ${_engineLabel(activeEngine)} or paste media URL",
                                style: const TextStyle(
                                    fontSize: 12, color: Color(0xFF94A3B8)),
                              ),
                              const Spacer(),
                              PopupMenuButton<SearchEngineId>(
                                initialValue: activeEngine,
                                onSelected: (engine) => controller.updatePrefs(
                                    (p) => p.defaultSearchEngine = engine),
                                itemBuilder: (_) => SearchEngineId.values
                                    .map((e) => PopupMenuItem(
                                        value: e, child: Text(_engineLabel(e))))
                                    .toList(),
                                child: Row(
                                  children: [
                                    Text(
                                      _engineLabel(activeEngine),
                                      style: TextStyle(
                                          fontSize: 12,
                                          color: pack.accent,
                                          fontWeight: FontWeight.w600),
                                    ),
                                    Icon(Icons.arrow_drop_down,
                                        size: 18, color: pack.accent),
                                  ],
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              Expanded(
                                child: TextField(
                                  controller: _inputCtrl,
                                  textInputAction: TextInputAction.search,
                                  onSubmitted: (_) => _handleSubmit(controller),
                                  decoration: const InputDecoration(
                                    hintText:
                                        "Search YouTube or paste https://...",
                                    prefixIcon: Icon(Icons.search, size: 20),
                                    contentPadding: EdgeInsets.symmetric(
                                        horizontal: 12, vertical: 12),
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              FilledButton(
                                style: FilledButton.styleFrom(
                                  backgroundColor: pack.accent,
                                  foregroundColor: Colors.white,
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 16, vertical: 14),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(
                                        pack.cornerRadius),
                                  ),
                                ),
                                onPressed: controller.inspectingUrl
                                    ? null
                                    : () => _handleSubmit(controller),
                                child: controller.inspectingUrl
                                    ? const SizedBox(
                                        width: 18,
                                        height: 18,
                                        child: CircularProgressIndicator(
                                            strokeWidth: 2,
                                            color: Colors.white),
                                      )
                                    : const Text("Go"),
                              ),
                            ],
                          ),
                          if (controller.inspectingUrl) ...[
                            const SizedBox(height: 10),
                            const LinearProgressIndicator(minHeight: 2),
                            const SizedBox(height: 4),
                            const Text(
                              "Inspecting link… please wait",
                              style: TextStyle(
                                  fontSize: 11, color: Color(0xFF94A3B8)),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 22),
                  Row(
                    children: [
                      const Text(
                        "Bookmarked Sites",
                        style: TextStyle(
                            fontSize: 15, fontWeight: FontWeight.w600),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        "${controller.bookmarks.length}",
                        style: const TextStyle(
                            fontSize: 12, color: Color(0xFF64748B)),
                      ),
                      const Spacer(),
                      TextButton.icon(
                        onPressed: () => _showAddBookmarkDialog(controller),
                        icon: const Icon(Icons.add, size: 16),
                        label: const Text("Add Site",
                            style: TextStyle(fontSize: 12)),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
            sliver: SliverGrid(
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 2,
                mainAxisSpacing: 10,
                crossAxisSpacing: 10,
                childAspectRatio: 1.48,
              ),
              delegate: SliverChildBuilderDelegate(
                (context, index) {
                  final site = controller.bookmarks[index];
                  return Card(
                    child: InkWell(
                      borderRadius: BorderRadius.circular(pack.cornerRadius),
                      onTap: () => launchUrl(
                        Uri.parse(site.url),
                        mode: LaunchMode.externalApplication,
                      ),
                      onLongPress: () => controller.removeBookmark(site.id),
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    site.name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.w600),
                                  ),
                                ),
                                Text(
                                  site.category,
                                  style: const TextStyle(
                                      fontSize: 10, color: Color(0xFF64748B)),
                                ),
                              ],
                            ),
                            const SizedBox(height: 6),
                            Expanded(
                              child: Text(
                                site.description.isEmpty
                                    ? site.url
                                    : site.description,
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                    fontSize: 11,
                                    color: Color(0xFF94A3B8),
                                    height: 1.3),
                              ),
                            ),
                            Align(
                              alignment: Alignment.bottomRight,
                              child: Text(
                                "Open ↗",
                                style: TextStyle(
                                    fontSize: 11,
                                    color: pack.accent,
                                    fontWeight: FontWeight.w500),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                },
                childCount: controller.bookmarks.length,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
