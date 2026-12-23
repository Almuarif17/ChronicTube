import "package:flutter/material.dart";
import "package:provider/provider.dart";
import "../domain/models.dart";
import "../services/search_url_builder.dart";
import "../services/url_text_parser.dart";
import "../state/app_controller.dart";
import "browser_screen.dart";

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final TextEditingController _inputCtrl = TextEditingController();
  bool _bookmarksExpanded = false;

  @override
  void dispose() {
    _inputCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit(AppController app) async {
    final value = _inputCtrl.text.trim();
    if (value.isEmpty) return;
    final sharedOrPastedUrl = UrlTextParser.firstHttpUrl(value);
    if (sharedOrPastedUrl != null) {
      await app.inspectAndPrompt(sharedOrPastedUrl);
      return;
    }
    final uri = SearchUrlBuilder.build(app.prefs.defaultSearchEngine, value);
    if (!mounted) return;
    await Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => BrowserScreen(initialUrl: uri.toString()),
    ));
  }

  Future<void> _openBookmark(BookmarkSite site) async {
    await Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => BrowserScreen(initialUrl: site.url),
    ));
  }

  Future<void> _showAddBookmarkDialog(AppController app) async {
    final nameCtrl = TextEditingController();
    final urlCtrl = TextEditingController(text: "https://");
    final catCtrl = TextEditingController(text: "Custom");
    final descCtrl = TextEditingController();
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text("Add bookmark"),
        content: SingleChildScrollView(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(
                controller: nameCtrl,
                decoration: const InputDecoration(labelText: "Name")),
            const SizedBox(height: 10),
            TextField(
                controller: urlCtrl,
                keyboardType: TextInputType.url,
                decoration: const InputDecoration(labelText: "Website URL")),
            const SizedBox(height: 10),
            TextField(
                controller: catCtrl,
                decoration: const InputDecoration(labelText: "Category")),
            const SizedBox(height: 10),
            TextField(
                controller: descCtrl,
                decoration:
                    const InputDecoration(labelText: "Note (optional)")),
          ]),
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text("Cancel")),
          FilledButton(
            onPressed: () {
              final name = nameCtrl.text.trim();
              var rawUrl = urlCtrl.text.trim();
              if (!rawUrl.contains("://")) rawUrl = "https://$rawUrl";
              final uri = Uri.tryParse(rawUrl);
              if (name.isEmpty ||
                  uri == null ||
                  !["http", "https"].contains(uri.scheme) ||
                  uri.host.isEmpty) return;
              app.addBookmark(BookmarkSite(
                id: "bm_${DateTime.now().microsecondsSinceEpoch}",
                name: name,
                url: uri.toString(),
                category: catCtrl.text.trim().isEmpty
                    ? "Custom"
                    : catCtrl.text.trim(),
                description: descCtrl.text.trim(),
              ));
              Navigator.of(ctx).pop();
            },
            child: const Text("Save bookmark"),
          ),
        ],
      ),
    );
    nameCtrl.dispose();
    urlCtrl.dispose();
    catCtrl.dispose();
    descCtrl.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppController>();
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final engine = app.prefs.defaultSearchEngine;
    final bookmarks = app.bookmarks;
    final shortList = bookmarks.take(4).toList();

    return SafeArea(
      child: GestureDetector(
        onVerticalDragEnd: (details) {
          final velocity = details.primaryVelocity ?? 0;
          if (velocity < -120) setState(() => _bookmarksExpanded = true);
          if (velocity > 120) setState(() => _bookmarksExpanded = false);
        },
        child: CustomScrollView(
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          slivers: [
            SliverFillRemaining(
              hasScrollBody: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 18, 20, 10),
                child: Column(
                  children: [
                    Row(children: [
                      Container(
                        width: 42,
                        height: 42,
                        decoration: BoxDecoration(
                            color: scheme.primaryContainer,
                            borderRadius: BorderRadius.circular(14)),
                        child: Icon(Icons.movie_creation_outlined,
                            color: scheme.onPrimaryContainer),
                      ),
                      const SizedBox(width: 12),
                      Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text("ChronicTube",
                                style: theme.textTheme.titleLarge?.copyWith(
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: -0.5)),
                            Text("Search, browse, and save media",
                                style: theme.textTheme.bodySmall
                                    ?.copyWith(color: scheme.onSurfaceVariant)),
                          ]),
                      const Spacer(),
                      IconButton.filledTonal(
                        tooltip: "Paste shared or copied link",
                        onPressed: () =>
                            app.checkClipboardAndPrompt(force: true),
                        icon: const Icon(Icons.content_paste_go_rounded),
                      ),
                    ]),
                    const Spacer(flex: 3),
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 620),
                      child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Center(
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 12, vertical: 7),
                                decoration: BoxDecoration(
                                    color: scheme.tertiaryContainer
                                        .withOpacity(.72),
                                    borderRadius: BorderRadius.circular(30)),
                                child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Icon(Icons.explore_rounded,
                                          size: 15,
                                          color: scheme.onTertiaryContainer),
                                      const SizedBox(width: 6),
                                      Text("QUICK SEARCH",
                                          style: theme.textTheme.labelSmall
                                              ?.copyWith(
                                                  letterSpacing: 1.0,
                                                  fontWeight: FontWeight.w800,
                                                  color: scheme
                                                      .onTertiaryContainer)),
                                    ]),
                              ),
                            ),
                            const SizedBox(height: 15),
                            Text("What would you like to find?",
                                textAlign: TextAlign.center,
                                style: theme.textTheme.headlineSmall?.copyWith(
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: -0.6)),
                            const SizedBox(height: 8),
                            Text(
                                "Search the selected service, or paste a link to inspect its available formats.",
                                textAlign: TextAlign.center,
                                style: theme.textTheme.bodyMedium
                                    ?.copyWith(color: scheme.onSurfaceVariant)),
                            const SizedBox(height: 22),
                            Card(
                              child: Padding(
                                padding: const EdgeInsets.all(8),
                                child: Row(children: [
                                  Expanded(
                                    child: TextField(
                                      controller: _inputCtrl,
                                      textInputAction: TextInputAction.search,
                                      onSubmitted: (_) => _submit(app),
                                      decoration: InputDecoration(
                                        hintText:
                                            "Search ${SearchUrlBuilder.label(engine)} or paste a link",
                                        prefixIcon:
                                            const Icon(Icons.search_rounded),
                                        border: InputBorder.none,
                                        enabledBorder: InputBorder.none,
                                        focusedBorder: InputBorder.none,
                                        filled: false,
                                        contentPadding:
                                            const EdgeInsets.symmetric(
                                                vertical: 14),
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 6),
                                  FilledButton.icon(
                                    onPressed: app.inspectingUrl
                                        ? null
                                        : () => _submit(app),
                                    icon: app.inspectingUrl
                                        ? const SizedBox(
                                            width: 17,
                                            height: 17,
                                            child: CircularProgressIndicator(
                                                strokeWidth: 2))
                                        : const Icon(
                                            Icons.arrow_forward_rounded,
                                            size: 18),
                                    label: Text(app.inspectingUrl
                                        ? "Checking"
                                        : "Search"),
                                    style: FilledButton.styleFrom(
                                        minimumSize: const Size(104, 50),
                                        shape: RoundedRectangleBorder(
                                            borderRadius:
                                                BorderRadius.circular(14))),
                                  ),
                                ]),
                              ),
                            ),
                            const SizedBox(height: 12),
                            Row(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Text("Search with",
                                      style: theme.textTheme.bodySmall
                                          ?.copyWith(
                                              color: scheme.onSurfaceVariant)),
                                  const SizedBox(width: 6),
                                  DropdownButton<SearchEngineId>(
                                    value: engine,
                                    underline: const SizedBox.shrink(),
                                    borderRadius: BorderRadius.circular(16),
                                    onChanged: (value) {
                                      if (value != null) {
                                        app.updatePrefs((p) =>
                                            p.defaultSearchEngine = value);
                                      }
                                    },
                                    items: SearchEngineId.values
                                        .map((item) => DropdownMenuItem(
                                            value: item,
                                            child: Text(
                                                SearchUrlBuilder.label(item))))
                                        .toList(),
                                  ),
                                  const SizedBox(width: 8),
                                  Text("·",
                                      style: TextStyle(
                                          color: scheme.onSurfaceVariant)),
                                  const SizedBox(width: 8),
                                  TextButton.icon(
                                    onPressed: () => Navigator.of(context).push(
                                        MaterialPageRoute<void>(
                                            builder: (_) => const BrowserScreen(
                                                initialUrl:
                                                    "https://www.google.com"))),
                                    icon: const Icon(Icons.language_rounded,
                                        size: 17),
                                    label: const Text("Open browser"),
                                  ),
                                ]),
                            if (app.inspectingUrl) ...[
                              const SizedBox(height: 14),
                              ClipRRect(
                                  borderRadius: BorderRadius.circular(5),
                                  child: const LinearProgressIndicator(
                                      minHeight: 4)),
                              const SizedBox(height: 7),
                              Row(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    const Icon(Icons.travel_explore_rounded,
                                        size: 16),
                                    const SizedBox(width: 6),
                                    Flexible(
                                        child: Text(
                                            app.inspectionStatus ??
                                                "Checking source and available formats…",
                                            textAlign: TextAlign.center,
                                            style: theme.textTheme.bodySmall
                                                ?.copyWith(
                                                    color: scheme
                                                        .onSurfaceVariant))),
                                  ]),
                            ],
                            if (app.inspectionError != null) ...[
                              const SizedBox(height: 12),
                              Container(
                                padding: const EdgeInsets.all(12),
                                decoration: BoxDecoration(
                                    color:
                                        scheme.errorContainer.withOpacity(.55),
                                    borderRadius: BorderRadius.circular(14),
                                    border: Border.all(
                                        color: scheme.error.withOpacity(.3))),
                                child: Row(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Icon(Icons.info_outline_rounded,
                                          color: scheme.error, size: 19),
                                      const SizedBox(width: 9),
                                      Expanded(
                                          child: Text(app.inspectionError!,
                                              style: theme.textTheme.bodySmall
                                                  ?.copyWith(
                                                      color: scheme
                                                          .onErrorContainer,
                                                      height: 1.35))),
                                      IconButton(
                                        tooltip: "Open link in browser",
                                        visualDensity: VisualDensity.compact,
                                        onPressed: app.inspectionUrl == null
                                            ? null
                                            : () => Navigator.of(context).push(
                                                MaterialPageRoute<void>(
                                                    builder: (_) => BrowserScreen(
                                                        initialUrl: app
                                                            .inspectionUrl!))),
                                        icon: const Icon(
                                            Icons.open_in_browser_rounded,
                                            size: 19),
                                      ),
                                      IconButton(
                                        tooltip: "Dismiss",
                                        visualDensity: VisualDensity.compact,
                                        onPressed: app.clearInspectionError,
                                        icon: const Icon(Icons.close_rounded,
                                            size: 18),
                                      ),
                                    ]),
                              ),
                            ],
                          ]),
                    ),
                    const Spacer(flex: 2),
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 700),
                      child: Card(
                        child: Column(children: [
                          InkWell(
                            onTap: () => setState(
                                () => _bookmarksExpanded = !_bookmarksExpanded),
                            borderRadius: BorderRadius.circular(18),
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 14, vertical: 12),
                              child: Row(children: [
                                Container(
                                    width: 34,
                                    height: 34,
                                    decoration: BoxDecoration(
                                        color: scheme.secondaryContainer,
                                        borderRadius:
                                            BorderRadius.circular(11)),
                                    child: Icon(Icons.bookmarks_rounded,
                                        size: 19,
                                        color: scheme.onSecondaryContainer)),
                                const SizedBox(width: 10),
                                Expanded(
                                    child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                      Text("Bookmarks",
                                          style: theme.textTheme.titleSmall
                                              ?.copyWith(
                                                  fontWeight: FontWeight.w700)),
                                      Text(
                                          "${bookmarks.length} saved sites · swipe up to expand",
                                          style: theme.textTheme.bodySmall
                                              ?.copyWith(
                                                  color:
                                                      scheme.onSurfaceVariant)),
                                    ])),
                                IconButton(
                                    tooltip: "Add bookmark",
                                    onPressed: () =>
                                        _showAddBookmarkDialog(app),
                                    icon: const Icon(
                                        Icons.add_circle_outline_rounded)),
                                AnimatedRotation(
                                    turns: _bookmarksExpanded ? .5 : 0,
                                    duration: const Duration(milliseconds: 220),
                                    child: const Icon(
                                        Icons.keyboard_arrow_up_rounded)),
                              ]),
                            ),
                          ),
                          AnimatedSize(
                            duration: const Duration(milliseconds: 260),
                            curve: Curves.easeInOut,
                            child: _bookmarksExpanded
                                ? Padding(
                                    padding: const EdgeInsets.fromLTRB(
                                        12, 0, 12, 12),
                                    child: Column(
                                        children: bookmarks.isEmpty
                                            ? [
                                                Padding(
                                                    padding:
                                                        const EdgeInsets.all(
                                                            18),
                                                    child: Text(
                                                        "No bookmarks yet. Add a site, or save one from the browser.",
                                                        textAlign:
                                                            TextAlign.center,
                                                        style: theme.textTheme
                                                            .bodyMedium
                                                            ?.copyWith(
                                                                color: scheme
                                                                    .onSurfaceVariant)))
                                              ]
                                            : bookmarks
                                                .map((site) => ListTile(
                                                      dense: true,
                                                      contentPadding:
                                                          const EdgeInsets
                                                              .symmetric(
                                                              horizontal: 6),
                                                      leading: CircleAvatar(
                                                          radius: 17,
                                                          backgroundColor: scheme
                                                              .primaryContainer,
                                                          child: Icon(
                                                              Icons
                                                                  .public_rounded,
                                                              size: 17,
                                                              color: scheme
                                                                  .onPrimaryContainer)),
                                                      title: Text(site.name,
                                                          maxLines: 1,
                                                          overflow: TextOverflow
                                                              .ellipsis),
                                                      subtitle: Text(
                                                          site.description
                                                                  .isEmpty
                                                              ? Uri.tryParse(site
                                                                          .url)
                                                                      ?.host ??
                                                                  site.url
                                                              : site
                                                                  .description,
                                                          maxLines: 1,
                                                          overflow: TextOverflow
                                                              .ellipsis),
                                                      trailing: IconButton(
                                                          tooltip:
                                                              "Remove bookmark",
                                                          icon: const Icon(
                                                              Icons
                                                                  .close_rounded,
                                                              size: 18),
                                                          onPressed: () => app
                                                              .removeBookmark(
                                                                  site.id)),
                                                      onTap: () =>
                                                          _openBookmark(site),
                                                    ))
                                                .toList()),
                                  )
                                : SizedBox(
                                    height: shortList.isEmpty ? 54 : 68,
                                    child: shortList.isEmpty
                                        ? Center(
                                            child: Text(
                                                "Save websites here for quick access",
                                                style: theme.textTheme.bodySmall
                                                    ?.copyWith(
                                                        color: scheme
                                                            .onSurfaceVariant)))
                                        : ListView.separated(
                                            padding: const EdgeInsets.fromLTRB(
                                                12, 0, 12, 10),
                                            scrollDirection: Axis.horizontal,
                                            itemCount: shortList.length,
                                            separatorBuilder: (_, __) =>
                                                const SizedBox(width: 8),
                                            itemBuilder: (context, index) {
                                              final site = shortList[index];
                                              return ActionChip(
                                                avatar: Icon(
                                                    Icons.public_rounded,
                                                    size: 16,
                                                    color: scheme.primary),
                                                label: ConstrainedBox(
                                                    constraints:
                                                        const BoxConstraints(
                                                            maxWidth: 110),
                                                    child: Text(site.name,
                                                        maxLines: 1,
                                                        overflow: TextOverflow
                                                            .ellipsis)),
                                                onPressed: () =>
                                                    _openBookmark(site),
                                              );
                                            },
                                          ),
                                  ),
                          ),
                        ]),
                      ),
                    ),
                    const SizedBox(height: 6),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
