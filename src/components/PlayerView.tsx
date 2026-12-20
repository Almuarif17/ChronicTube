import { useMemo, useRef, useState } from "react";
import {
  Brain,
  Download,
  ExternalLink,
  Film,
  Lock,
  Music,
  Play,
  Repeat,
  Search,
} from "lucide-react";
import type { MediaItem, PlayerMediaSelection } from "../types";
import { formatBytes, formatDuration } from "../lib/chunkEngine";
import { AiOrganizerView } from "./AiOrganizerView";

interface PlayerViewProps {
  items: MediaItem[];
  currentMedia: PlayerMediaSelection | null;
  onSelectMedia: (media: PlayerMediaSelection | null) => void;
  onInspectUrl: (url: string, label?: string) => void;
  onItemOrganized: (
    itemId: string,
    payload: Pick<MediaItem, "aiCategory" | "tags" | "summary" | "confidenceNote">
  ) => void;
  onAddOrganizedItem: (item: MediaItem) => void;
}

function extractYouTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) {
      const id = u.pathname.replace("/", "").trim();
      return id || null;
    }
    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v) return v;
      const parts = u.pathname.split("/").filter(Boolean);
      if (parts[0] === "shorts" || parts[0] === "embed") return parts[1] || null;
    }
  } catch {
    return null;
  }
  return null;
}

export function PlayerView({
  items,
  currentMedia,
  onSelectMedia,
  onInspectUrl,
  onItemOrganized,
  onAddOrganizedItem,
}: PlayerViewProps) {
  const [subTab, setSubTab] = useState<"library" | "organize">("library");
  const [mediaUrlInput, setMediaUrlInput] = useState("");
  const [libraryFilter, setLibraryFilter] = useState<"All" | "Lectures" | "Music" | "Tutorials" | "Documents">("All");
  const [libraryQuery, setLibraryQuery] = useState("");
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [loop, setLoop] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  const unlockedItems = useMemo(() => items.filter((m) => !m.vaultLocked), [items]);
  const lockedCount = items.length - unlockedItems.length;

  const filteredItems = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase();
    return unlockedItems.filter((item) => {
      const catMatch = libraryFilter === "All" || item.aiCategory === libraryFilter;
      const textMatch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q)) ||
        item.filename.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [unlockedItems, libraryFilter, libraryQuery]);

  const ytId = currentMedia?.kind === "youtube" ? extractYouTubeId(currentMedia.url) : null;

  const handleLoadUrl = () => {
    const raw = mediaUrlInput.trim();
    if (!raw) return;
    const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const detectedYt = extractYouTubeId(url);
    if (detectedYt) {
      onSelectMedia({
        id: detectedYt,
        title: `YouTube Video (${detectedYt})`,
        url,
        kind: "youtube",
      });
    } else if (/\.(mp3|m4a|wav|ogg|flac)(\?|$)/i.test(url)) {
      onSelectMedia({
        id: `aud-${Date.now()}`,
        title: url.split("/").pop()?.split("?")[0] || "Audio Stream",
        url,
        kind: "audio",
      });
    } else {
      onSelectMedia({
        id: `vid-${Date.now()}`,
        title: url.split("/").pop()?.split("?")[0] || "Video Stream",
        url,
        kind: "video",
      });
    }
    setMediaUrlInput("");
  };

  const applyRate = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) videoRef.current.playbackRate = rate;
    if (audioRef.current) audioRef.current.playbackRate = rate;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#f1f5f9]">
            Media Player
          </h1>
          <p className="mt-1 text-sm text-[#9aa4b2]">
            Play YouTube videos, direct audio/video streams, and manage your saved library.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-md recessed-well">
            <button
              onClick={() => setSubTab("library")}
              className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap ${
                subTab === "library"
                  ? "bg-[#1e2533] text-[#f1f5f9]"
                  : "text-[#667085] hover:text-[#cbd5e1]"
              }`}
            >
              Library ({unlockedItems.length})
            </button>
            <button
              onClick={() => setSubTab("organize")}
              className={`px-3 py-1.5 rounded text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
                subTab === "organize"
                  ? "bg-[#1e2533] text-[#f1f5f9]"
                  : "text-[#667085] hover:text-[#cbd5e1]"
              }`}
            >
              <Brain className="w-3.5 h-3.5" />
              <span>AI Organize</span>
            </button>
          </div>
        </div>
      </div>

      {/* Quick Stream Loader */}
      <div className="chassis-surface p-2 flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={mediaUrlInput}
          onChange={(e) => setMediaUrlInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleLoadUrl();
          }}
          placeholder="Paste a YouTube link or direct .mp4 / .mp3 / .webm URL to play..."
          className="flex-1 bg-transparent px-3 py-2 text-sm font-mono-tech text-[#f1f5f9] placeholder:text-[#667085] focus:outline-none"
        />
        <button
          onClick={handleLoadUrl}
          className="machined-button-primary px-4 py-2 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          <Play className="w-3.5 h-3.5" />
          <span>Load in Player</span>
        </button>
      </div>

      {/* Active Player Stage */}
      <div className="chassis-surface overflow-hidden">
        <div className="aspect-video w-full bg-[#07090d] flex items-center justify-center relative">
          {!currentMedia ? (
            <div className="text-center px-6 py-12 max-w-md">
              <Film className="w-10 h-10 text-[#334155] mx-auto mb-3" />
              <h2 className="text-base font-medium text-[#e2e8f0]">Nothing playing right now</h2>
              <p className="mt-1 text-xs text-[#667085]">
                Search YouTube on Home and click Play, paste a stream URL above, or select an item from your Library below.
              </p>
            </div>
          ) : currentMedia.kind === "youtube" && ytId ? (
            <iframe
              key={ytId}
              src={`https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0`}
              title={currentMedia.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0"
            />
          ) : currentMedia.kind === "audio" ? (
            <div className="w-full max-w-lg px-6 py-10 text-center space-y-4">
              <div className="w-16 h-16 rounded-xl bg-[#151a24] border border-[#232936] flex items-center justify-center mx-auto">
                <Music className="w-8 h-8 text-[#9aa4b2]" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-[#f1f5f9] truncate">
                  {currentMedia.title}
                </h2>
                <p className="text-xs font-mono-tech text-[#667085] mt-1 truncate">
                  {currentMedia.url}
                </p>
              </div>
              <audio
                ref={audioRef}
                key={currentMedia.url}
                src={currentMedia.url}
                controls
                loop={loop}
                className="w-full"
              />
            </div>
          ) : (
            <video
              ref={videoRef}
              key={currentMedia.url}
              src={currentMedia.url}
              controls
              loop={loop}
              className="w-full h-full bg-black"
            />
          )}
        </div>

        {/* Player Controls Bar */}
        {currentMedia && (
          <div className="px-4 py-3 border-t border-[var(--border-bezel)] flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-medium text-[#f1f5f9] truncate">
                {currentMedia.title}
              </div>
              <div className="text-xs text-[#667085] truncate">
                {currentMedia.channel || currentMedia.kind.toUpperCase()}
                {currentMedia.duration ? ` · ${currentMedia.duration}` : ""}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {currentMedia.kind !== "youtube" && (
                <>
                  <div className="flex items-center gap-0.5 p-0.5 rounded recessed-well">
                    {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                      <button
                        key={r}
                        onClick={() => applyRate(r)}
                        className={`px-2 py-1 text-[11px] font-mono-tech rounded ${
                          playbackRate === r
                            ? "bg-[#232936] text-white"
                            : "text-[#667085] hover:text-[#cbd5e1]"
                        }`}
                      >
                        {r}x
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => setLoop((l) => !l)}
                    className={`px-2.5 py-1.5 rounded-md text-xs border inline-flex items-center gap-1 ${
                      loop
                        ? "border-[var(--accent-primary)] text-white bg-white/[0.06]"
                        : "border-[var(--border-bezel)] text-[#9aa4b2]"
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    <span>Loop</span>
                  </button>
                </>
              )}

              <button
                onClick={() => onInspectUrl(currentMedia.url, currentMedia.title)}
                className="machined-button-secondary px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>

              <a
                href={currentMedia.url}
                target="_blank"
                rel="noopener noreferrer"
                className="machined-button-secondary px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Source</span>
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Sub-view: Saved Library vs AI Organizer */}
      {subTab === "library" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-0.5 rounded-md recessed-well overflow-x-auto max-w-full">
              {(["All", "Lectures", "Music", "Tutorials", "Documents"] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setLibraryFilter(cat)}
                  className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap ${
                    libraryFilter === cat
                      ? "bg-[#1e2533] text-[#f1f5f9]"
                      : "text-[#667085] hover:text-[#cbd5e1]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={libraryQuery}
                onChange={(e) => setLibraryQuery(e.target.value)}
                placeholder="Filter saved library..."
                className="w-full recessed-well rounded-md pl-8 pr-3 py-1.5 text-xs text-[#f1f5f9] placeholder:text-[#667085] focus:outline-none"
              />
            </div>
          </div>

          {lockedCount > 0 && (
            <div className="text-xs text-[#667085] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>{lockedCount} item(s) hidden inside your PIN-protected Vault.</span>
            </div>
          )}

          {filteredItems.length === 0 ? (
            <div className="chassis-surface p-8 text-center text-xs text-[#667085]">
              No matching library items. Downloaded or organized files appear here.
            </div>
          ) : (
            <div className="chassis-surface divide-y divide-[var(--border-subtle)] overflow-hidden">
              {filteredItems.map((item) => {
                const isAudio =
                  item.format.toLowerCase().includes("mp3") ||
                  item.format.toLowerCase().includes("aac") ||
                  item.format.toLowerCase().includes("m4a");
                const isYt = Boolean(extractYouTubeId(item.sourceUrl));

                return (
                  <div
                    key={item.id}
                    className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-[#f1f5f9] truncate">
                        {item.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#667085] font-mono-tech">
                        <span>{item.aiCategory || "Uncategorized"}</span>
                        <span>·</span>
                        <span>{item.format}</span>
                        <span>·</span>
                        <span>{formatBytes(item.sizeBytes)}</span>
                        <span>·</span>
                        <span>{formatDuration(item.durationSeconds)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() =>
                          onSelectMedia({
                            id: item.id,
                            title: item.title,
                            url: item.sourceUrl,
                            kind: isYt ? "youtube" : isAudio ? "audio" : "video",
                            duration: formatDuration(item.durationSeconds),
                          })
                        }
                        className="machined-button-secondary px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <Play className="w-3 h-3" />
                        <span>Play</span>
                      </button>
                      <button
                        onClick={() => onInspectUrl(item.sourceUrl, item.title)}
                        className="machined-button-secondary px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3 h-3" />
                        <span>Save Copy</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <AiOrganizerView
          items={items}
          onItemOrganized={onItemOrganized}
          onAddOrganizedItem={onAddOrganizedItem}
        />
      )}
    </div>
  );
}
