import "package:flutter/material.dart";
import "package:flutter/services.dart";
import "package:provider/provider.dart";
import "package:url_launcher/url_launcher.dart";
import "package:webview_flutter/webview_flutter.dart";
import "../domain/models.dart";
import "../services/url_text_parser.dart";
import "../state/app_controller.dart";

class BrowserScreen extends StatefulWidget {
  final String initialUrl;

  const BrowserScreen({super.key, required this.initialUrl});

  @override
  State<BrowserScreen> createState() => _BrowserScreenState();
}

class _BrowserScreenState extends State<BrowserScreen> {
  late final WebViewController _webView;
  late final TextEditingController _addressController;
  String _currentUrl = "";
  String? _pageTitle;
  String? _error;
  int _progress = 0;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    final initialUri = _httpUri(widget.initialUrl);
    _currentUrl = initialUri?.toString() ?? "https://www.google.com";
    _addressController = TextEditingController(text: _currentUrl);
    _webView = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(Colors.white)
      ..setNavigationDelegate(
        NavigationDelegate(
          onProgress: (progress) {
            if (!mounted) return;
            setState(() {
              _progress = progress.clamp(0, 100);
              _loading = progress < 100;
            });
          },
          onPageStarted: (url) {
            if (!mounted) return;
            setState(() {
              _currentUrl = url;
              _addressController.text = url;
              _loading = true;
              _error = null;
            });
          },
          onPageFinished: (url) async {
            final title = await _webView.getTitle();
            if (!mounted) return;
            setState(() {
              _currentUrl = url;
              _addressController.text = url;
              _pageTitle = title?.trim().isNotEmpty == true ? title : null;
              _loading = false;
              _progress = 100;
            });
          },
          onWebResourceError: (error) {
            if (!mounted) return;
            setState(() {
              _loading = false;
              _error = "This page could not be loaded: ${error.description}";
            });
          },
          onNavigationRequest: (request) {
            final uri = Uri.tryParse(request.url);
            if (uri == null ||
                (uri.scheme != "https" && uri.scheme != "http")) {
              return NavigationDecision.prevent;
            }
            return NavigationDecision.navigate;
          },
        ),
      )
      ..loadRequest(initialUri ?? Uri.parse(_currentUrl));
  }

  @override
  void dispose() {
    _addressController.dispose();
    super.dispose();
  }

  Uri? _httpUri(String raw) {
    final trimmed = raw.trim();
    if (trimmed.isEmpty) return null;
    final candidate = trimmed.contains("://") ? trimmed : "https://$trimmed";
    final uri = Uri.tryParse(candidate);
    if (uri == null ||
        (uri.scheme != "http" && uri.scheme != "https") ||
        uri.host.isEmpty) {
      return null;
    }
    return uri;
  }

  Future<void> _navigateToAddress() async {
    var uri = _httpUri(_addressController.text);
    if (uri == null) {
      final app = context.read<AppController>();
      uri = Uri.parse(
        "https://www.google.com/search?q=${Uri.encodeQueryComponent(_addressController.text.trim())}",
      );
      if (_addressController.text.trim().isEmpty) {
        setState(() => _error = "Enter a search or valid http/https address.");
        return;
      }
      // Address-bar searches in the general browser use the selected engine.
      uri = _searchUri(
          app.prefs.defaultSearchEngine, _addressController.text.trim());
    }
    FocusScope.of(context).unfocus();
    await _webView.loadRequest(uri);
  }

  Uri _searchUri(SearchEngineId engine, String query) {
    final encoded = Uri.encodeQueryComponent(query);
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

  Future<void> _back() async {
    if (await _webView.canGoBack()) {
      await _webView.goBack();
    } else if (mounted) {
      Navigator.of(context).maybePop();
    }
  }

  Future<void> _addCurrentPage(AppController app) async {
    final uri = _httpUri(_currentUrl);
    if (uri == null) return;
    final alreadySaved =
        app.bookmarks.any((bookmark) => bookmark.url == uri.toString());
    if (alreadySaved) {
      app.showMessage("This page is already bookmarked.");
      return;
    }
    final title = _pageTitle?.trim();
    await app.addBookmark(
      BookmarkSite(
        id: "visit_${DateTime.now().microsecondsSinceEpoch}",
        name: title == null || title.isEmpty ? uri.host : title,
        url: uri.toString(),
        category: "Visited",
        description: uri.host,
      ),
    );
  }

  Future<void> _analyzeCurrentPage(AppController app) async {
    final url = UrlTextParser.firstHttpUrl(_currentUrl);
    if (url == null) {
      app.showMessage("This page does not have a downloadable web URL.");
      return;
    }
    await app.inspectAndPrompt(url);
  }

  Future<void> _copyCurrentPage() async {
    await Clipboard.setData(ClipboardData(text: _currentUrl));
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text("Page link copied")),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppController>();
    final colors = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          tooltip: "Back",
          onPressed: _back,
          icon: const Icon(Icons.arrow_back_rounded),
        ),
        title: Text(
          _pageTitle ?? Uri.tryParse(_currentUrl)?.host ?? "Browser",
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
        actions: [
          IconButton(
            tooltip: "Analyze this page for downloadable media",
            onPressed: () => _analyzeCurrentPage(app),
            icon: const Icon(Icons.download_for_offline_outlined),
          ),
          IconButton(
            tooltip: "Bookmark page",
            onPressed: () => _addCurrentPage(app),
            icon: const Icon(Icons.bookmark_add_outlined),
          ),
          PopupMenuButton<String>(
            onSelected: (value) {
              if (value == "copy") _copyCurrentPage();
              if (value == "external") {
                final uri = _httpUri(_currentUrl);
                if (uri != null) {
                  launchUrl(uri, mode: LaunchMode.externalApplication);
                }
              }
              if (value == "refresh") _webView.reload();
            },
            itemBuilder: (_) => const [
              PopupMenuItem(value: "copy", child: Text("Copy link")),
              PopupMenuItem(value: "refresh", child: Text("Reload")),
              PopupMenuItem(
                  value: "external", child: Text("Open in phone browser")),
            ],
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 4, 12, 8),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _addressController,
                    keyboardType: TextInputType.url,
                    textInputAction: TextInputAction.go,
                    onSubmitted: (_) => _navigateToAddress(),
                    decoration: InputDecoration(
                      hintText: "Search or enter a web address",
                      prefixIcon: const Icon(Icons.language_rounded, size: 19),
                      suffixIcon: IconButton(
                        tooltip: "Go",
                        onPressed: _navigateToAddress,
                        icon: const Icon(Icons.arrow_forward_rounded),
                      ),
                      isDense: true,
                      contentPadding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                  ),
                ),
              ],
            ),
          ),
          if (_loading)
            LinearProgressIndicator(
              value: _progress > 0 && _progress < 100 ? _progress / 100 : null,
              minHeight: 2,
              color: colors.primary,
            ),
          if (_error != null)
            MaterialBanner(
              content: Text(_error!),
              leading: Icon(Icons.wifi_off_rounded, color: colors.error),
              actions: [
                TextButton(
                    onPressed: _webView.reload, child: const Text("Retry")),
                TextButton(
                  onPressed: () => setState(() => _error = null),
                  child: const Text("Dismiss"),
                ),
              ],
            ),
          Expanded(child: WebViewWidget(controller: _webView)),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            color: colors.surfaceContainerHighest,
            child: Text(
              "Browsing is separate from downloading. Sites that require login or block extraction may open here, but ChronicTube won’t bypass their access controls.",
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: colors.onSurfaceVariant,
                    height: 1.25,
                  ),
            ),
          ),
        ],
      ),
    );
  }
}
