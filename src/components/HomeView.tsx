import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookmarkPlus,
  ClipboardPaste,
  Download,
  ExternalLink,
  Pencil,
  Play,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type {
  BookmarkSite,
  PlayerMediaSelection,
  SearchEngineId,
  SearchResultItem,
} from "../types";
import { SEARCH_ENGINES } from "../lib/bookmarks";

interface HomeViewProps {
  bookmarks: BookmarkSite[];
  defaultEngine: SearchEngineId;
  bookmarkColumns: 3 | 4 | 5;
  showBookmarkUrls: boolean;
  probing: boolean;
  probeError: string | null;
  onChangeDefaultEngine: (engine: SearchEngineId) => void;
  onInspectUrl: (url: string, label?: string) => void;
  onPlayMedia: (media: PlayerMediaSelection) => void;
  onAddBookmark: (site: Omit<BookmarkSite, "id">) => void;
  onUpdateBookmark: (id: string, patch: Partial<Omit<BookmarkSite, "id">>) => void;
  onDeleteBookmark: (id: string) => void;
  onClearProbeError: () => void;
  onShowToast: (msg: string) => void;
}

const CATEGORIES: Array<"All" | BookmarkSite["category"]> = [
  "All",
  "Video",
  "Social",
  "Audio",
  "Open Web",
  "Docs",
  "Custom",
];

const BOOKMARK_COLORS = [
  "#2563eb",
  "#dc2626",
  "#059669",
  "#0284c7",
  "#ea580c",
  "#7c3aed",
  "#db2777",
  "#475569",
];

function isProbableUrl(input: string): boolean {
  const trimmed = input.trim();
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(trimmed) && !trimmed.includes(" ")) {
    return true;
  }
  return false;
}

function formatDisplayHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function HomeView({
  bookmarks,
  defaultEngine,
  bookmarkColumns,
  showBookmarkUrls,
  probing,
  probeError,
  onChangeDefaultEngine,
  onInspectUrl,
  onPlayMedia,
  onAddBookmark,
  onUpdateBookmark,
  onDeleteBookmark,
  onClearProbeError,
  onShowToast,
}: HomeViewProps) {
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<"All" | BookmarkSite["category"]>("All");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [searchNotice, setSearchNotice] = useState<{ text: string; url: string } | null>(null);
  const [lastSearchedQuery, setLastSearchedQuery] = useState("");

  // Bookmark editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [bmName, setBmName] = useState("");
  const [bmUrl, setBmUrl] = useState("");
  const [bmCategory, setBmCategory] = useState<BookmarkSite["category"]>("Custom");
  const [bmDescription, setBmDescription] = useState("");
  const [bmColor, setBmColor] = useState(BOOKMARK_COLORS[0]);

  const inputRef = useRef<HTMLInputElement>(null);
  const engineMeta = SEARCH_ENGINES.find((e) => e.id === defaultEngine) || SEARCH_ENGINES[0];

  const filteredBookmarks = useMemo(() => {
    if (activeCategory === "All") return bookmarks;
    return bookmarks.filter((b) => b.category === activeCategory);
  }, [bookmarks, activeCategory]);

  const gridColsClass =
    bookmarkColumns === 3
      ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
      : bookmarkColumns === 5
        ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
        : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";

  const handleSubmitSearch = async (raw?: string) => {
    const value = (raw ?? query).trim();
    if (!value) {
      inputRef.current?.focus();
      return;
    }

    onClearProbeError();
    setSearchNotice(null);

    if (isProbableUrl(value)) {
      const normalized = /^https?:\/\//i.test(value) ? value : `https://${value}`;
      onInspectUrl(normalized);
      return;
    }

    setSearching(true);
    setLastSearchedQuery(value);
    setSearchResults([]);

    try {
      const res = await fetch(
        `/api/search?q=${encodeURIComponent(value)}&engine=${encodeURIComponent(defaultEngine)}`
      );
      const data = (await res.json()) as {
        ok: boolean;
        results?: SearchResultItem[];
        fallbackUrl?: string;
        error?: string;
        note?: string;
      };

      const fallbackUrl = data.fallbackUrl || engineMeta.searchUrl(value);

      if (data.ok && Array.isArray(data.results) && data.results.length > 0) {
        setSearchResults(data.results);
      } else {
        setSearchNotice({
          text:
            data.error ||
            data.note ||
            `Search ready on ${engineMeta.label}. Open results directly below.`,
          url: fallbackUrl,
        });
      }
    } catch {
      setSearchNotice({
        text: `Unable to reach the search endpoint right now. Open ${engineMeta.label} directly below.`,
        url: engineMeta.searchUrl(value),
      });
    } finally {
      setSearching(false);
    }
  };

  const handlePaste = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        onShowToast("Clipboard is empty.");
        return;
      }
      setQuery(text);
      if (isProbableUrl(text)) {
        const normalized = /^https?:\/\//i.test(text) ? text : `https://${text}`;
        onInspectUrl(normalized, "Clipboard link");
      } else {
        handleSubmitSearch(text);
      }
    } catch {
      onShowToast("Clipboard access unavailable — paste into the search bar.");
      inputRef.current?.focus();
    }
  };

  const openAddBookmark = () => {
    setEditingId(null);
    setBmName("");
    setBmUrl("");
    setBmCategory("Custom");
    setBmDescription("");
    setBmColor(BOOKMARK_COLORS[0]);
    setEditorOpen(true);
  };

  const openEditBookmark = (site: BookmarkSite) => {
    setEditingId(site.id);
    setBmName(site.name);
    setBmUrl(site.url);
    setBmCategory(site.category);
    setBmDescription(site.description);
    setBmColor(site.accentHex);
    setEditorOpen(true);
  };

  const saveBookmark = () => {
    const cleanName = bmName.trim();
    const rawUrl = bmUrl.trim();
    if (!cleanName || !rawUrl) return;
    const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    const payload = {
      name: cleanName,
      url: normalizedUrl,
      category: bmCategory,
      description: bmDescription.trim() || formatDisplayHost(normalizedUrl),
      accentHex: bmColor,
    };

    if (editingId) {
      onUpdateBookmark(editingId, payload);
      onShowToast(`Updated bookmark "${cleanName}".`);
    } else {
      onAddBookmark(payload);
      onShowToast(`Added "${cleanName}" to bookmarks.`);
    }
    setEditorOpen(false);
  };

  const inputLooksLikeUrl = isProbableUrl(query);

  return (
    <div className="space-y-8">
      {/* Clean Search Center */}
      <section className="pt-4 sm:pt-8 pb-2 max-w-3xl mx-auto w-full">
        <div className="text-center mb-5">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#f1f5f9] tracking-tight">
            Search &amp; Bookmarks
          </h1>
          <p className="mt-1.5 text-sm text-[#9aa4b2]">
            Default search on {engineMeta.label}, or paste any link to inspect download options.
          </p>
        </div>

        {/* Search Input Shell */}
        <div className="chassis-surface p-1.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5">
          <div className="relative flex-1 flex items-center min-w-0">
            <Search className="w-4 h-4 text-[#667085] ml-3 shrink-0 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (probeError) onClearProbeError();
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSubmitSearch();
              }}
              placeholder={engineMeta.placeholder}
              className="w-full bg-transparent px-3 py-2.5 text-sm text-[#f1f5f9] placeholder:text-[#667085] focus:outline-none min-w-0"
            />
            {query && (
              <button
                onClick={() => {
                  setQuery("");
                  setSearchResults([]);
                  setSearchNotice(null);
                }}
                aria-label="Clear search"
                className="p-1.5 mr-1 text-[#667085] hover:text-[#f1f5f9] rounded"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <select
              aria-label="Select default search engine"
              value={defaultEngine}
              onChange={(e) => onChangeDefaultEngine(e.target.value as SearchEngineId)}
              className="recessed-well rounded-md px-2.5 py-2 text-xs font-medium text-[#e2e8f0] focus:outline-none"
            >
              {SEARCH_ENGINES.map((eng) => (
                <option key={eng.id} value={eng.id}>
                  {eng.label}
                </option>
              ))}
            </select>

            <button
              onClick={handlePaste}
              title="Paste from clipboard"
              className="machined-button-secondary px-3 py-2 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Paste</span>
            </button>

            <button
              disabled={searching || probing}
              onClick={() => handleSubmitSearch()}
              className="machined-button-primary px-4 py-2 rounded-md text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              {searching || probing
                ? "Loading..."
                : inputLooksLikeUrl
                  ? "Inspect"
                  : "Search"}
            </button>
          </div>
        </div>

        {/* Engine quick switch row */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
          {SEARCH_ENGINES.map((eng) => {
            const active = eng.id === defaultEngine;
            return (
              <button
                key={eng.id}
                onClick={() => onChangeDefaultEngine(eng.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-[#1c2330] text-[#f1f5f9] border border-[#313b4f]"
                    : "text-[#667085] hover:text-[#cbd5e1]"
                }`}
              >
                {eng.label}
              </button>
            );
          })}
        </div>

        {probeError && (
          <div className="mt-3 rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/10 px-3.5 py-2.5 text-xs text-[#fca5a5]">
            {probeError}
          </div>
        )}

        {searchNotice && (
          <div className="mt-3 chassis-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-[#9aa4b2]">{searchNotice.text}</span>
            <a
              href={searchNotice.url}
              target="_blank"
              rel="noopener noreferrer"
              className="machined-button-secondary px-3 py-1.5 rounded-md font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open on {engineMeta.label}</span>
            </a>
          </div>
        )}
      </section>

      {/* Live Search Results Section */}
      {searchResults.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4 border-b border-[var(--border-bezel)] pb-3">
            <div>
              <h2 className="text-base font-semibold text-[#f1f5f9]">
                Results for &ldquo;{lastSearchedQuery}&rdquo;
              </h2>
              <p className="text-xs text-[#9aa4b2] mt-0.5">
                {searchResults.length} videos from {engineMeta.label}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={engineMeta.searchUrl(lastSearchedQuery)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-[#9aa4b2] hover:text-[#f1f5f9] inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>Open on {engineMeta.label}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <button
                onClick={() => setSearchResults([])}
                className="text-xs text-[#667085] hover:text-[#f1f5f9]"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {searchResults.map((item) => (
              <div
                key={item.id}
                className="chassis-surface overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative aspect-video bg-[#0d1016] overflow-hidden">
                    <img
                      src={item.thumbnail}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    {item.duration && (
                      <span className="absolute bottom-2 right-2 bg-black/80 text-white text-[11px] font-mono-tech px-1.5 py-0.5 rounded">
                        {item.duration}
                      </span>
                    )}
                  </div>
                  <div className="p-3.5">
                    <h3 className="text-sm font-medium text-[#f1f5f9] line-clamp-2 leading-snug">
                      {item.title}
                    </h3>
                    <div className="mt-1.5 text-xs text-[#9aa4b2] truncate">
                      {item.channel}
                      {item.views ? ` · ${item.views}` : ""}
                    </div>
                  </div>
                </div>

                <div className="px-3.5 pb-3.5 flex items-center gap-2">
                  <button
                    onClick={() =>
                      onPlayMedia({
                        id: item.id,
                        title: item.title,
                        url: item.url,
                        kind: "youtube",
                        channel: item.channel,
                        duration: item.duration,
                        thumbnail: item.thumbnail,
                      })
                    }
                    className="flex-1 machined-button-secondary py-1.5 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Play</span>
                  </button>
                  <button
                    onClick={() => onInspectUrl(item.url, item.title)}
                    className="flex-1 machined-button-primary py-1.5 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Bookmarked Websites Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-bezel)] pb-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-semibold text-[#f1f5f9]">Bookmarked Websites</h2>
            <span className="text-xs font-mono-tech text-[#667085]">
              {bookmarks.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-0.5 rounded-md recessed-well overflow-x-auto max-w-full">
              {CATEGORIES.map((cat) => {
                const active = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    onClick={() => setActiveCategory(cat)}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? "bg-[#1e2533] text-[#f1f5f9]"
                        : "text-[#667085] hover:text-[#cbd5e1]"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <button
              onClick={openAddBookmark}
              className="machined-button-secondary px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Add Bookmark</span>
            </button>
          </div>
        </div>

        {filteredBookmarks.length === 0 ? (
          <div className="chassis-surface p-10 text-center">
            <p className="text-sm text-[#9aa4b2]">No bookmarks in this category yet.</p>
            <button
              onClick={openAddBookmark}
              className="mt-3 machined-button-primary px-4 py-2 rounded-md text-xs font-semibold"
            >
              Add Bookmark
            </button>
          </div>
        ) : (
          <div className={`grid gap-3 ${gridColsClass}`}>
            {filteredBookmarks.map((site) => {
              const host = formatDisplayHost(site.url);
              const initial = site.name.trim().charAt(0).toUpperCase() || "W";
              return (
                <div
                  key={site.id}
                  className="group chassis-surface-interactive p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-sm font-semibold text-white shrink-0"
                        style={{ backgroundColor: site.accentHex }}
                      >
                        {initial}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#f1f5f9] truncate">
                          {site.name}
                        </div>
                        {showBookmarkUrls && (
                          <div className="text-xs font-mono-tech text-[#667085] truncate">
                            {host}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                      <button
                        onClick={() => openEditBookmark(site)}
                        aria-label={`Edit ${site.name}`}
                        className="p-1.5 rounded text-[#667085] hover:text-[#f1f5f9] hover:bg-white/[0.05]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDeleteBookmark(site.id)}
                        aria-label={`Remove ${site.name}`}
                        className="p-1.5 rounded text-[#667085] hover:text-[#ef4444] hover:bg-white/[0.05]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-[#9aa4b2] line-clamp-1">{site.description}</p>

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-subtle)]">
                    <span className="text-[11px] text-[#667085]">{site.category}</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onInspectUrl(site.url, site.name)}
                        className="text-xs font-medium text-[#cbd5e1] hover:text-white inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <Download className="w-3 h-3" />
                        <span>Fetch</span>
                      </button>
                      <a
                        href={site.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap"
                        style={{ color: "var(--accent-primary)" }}
                      >
                        <span>Open</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add / Edit Bookmark Modal */}
      <AnimatePresence>
        {editorOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditorOpen(false)}
              className="absolute inset-0 bg-black/70"
            />
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.16 }}
              className="relative z-10 w-full max-w-md chassis-surface p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#f1f5f9]">
                  {editingId ? "Edit Bookmark" : "Add Bookmark"}
                </h3>
                <button
                  onClick={() => setEditorOpen(false)}
                  aria-label="Close modal"
                  className="p-1 text-[#667085] hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs text-[#9aa4b2] mb-1">Website Name</label>
                  <input
                    type="text"
                    value={bmName}
                    onChange={(e) => setBmName(e.target.value)}
                    placeholder="e.g. Khan Academy"
                    className="w-full recessed-well rounded-md px-3 py-2 text-sm text-[#f1f5f9] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#9aa4b2] mb-1">URL</label>
                  <input
                    type="text"
                    value={bmUrl}
                    onChange={(e) => setBmUrl(e.target.value)}
                    placeholder="https://example.com"
                    className="w-full recessed-well rounded-md px-3 py-2 text-sm font-mono-tech text-[#f1f5f9] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#9aa4b2] mb-1">Category</label>
                    <select
                      value={bmCategory}
                      onChange={(e) => setBmCategory(e.target.value as BookmarkSite["category"])}
                      className="w-full recessed-well rounded-md px-3 py-2 text-xs text-[#f1f5f9] focus:outline-none"
                    >
                      {CATEGORIES.filter((c) => c !== "All").map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[#9aa4b2] mb-1">Tile Color</label>
                    <div className="flex items-center gap-1.5 pt-1.5 flex-wrap">
                      {BOOKMARK_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setBmColor(hex)}
                          className={`w-5 h-5 rounded-full border ${
                            bmColor === hex ? "border-white scale-110" : "border-transparent"
                          }`}
                          style={{ backgroundColor: hex }}
                          aria-label={`Color ${hex}`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[#9aa4b2] mb-1">Short Note (optional)</label>
                  <input
                    type="text"
                    value={bmDescription}
                    onChange={(e) => setBmDescription(e.target.value)}
                    placeholder="e.g. Lectures and playlists"
                    className="w-full recessed-well rounded-md px-3 py-2 text-xs text-[#f1f5f9] focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  onClick={() => setEditorOpen(false)}
                  className="machined-button-secondary px-4 py-2 rounded-md text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  disabled={!bmName.trim() || !bmUrl.trim()}
                  onClick={saveBookmark}
                  className="machined-button-primary px-4 py-2 rounded-md text-xs font-semibold disabled:opacity-40"
                >
                  {editingId ? "Save Changes" : "Add Bookmark"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
