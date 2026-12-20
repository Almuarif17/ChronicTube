import { useState } from "react";
import { motion } from "framer-motion";
import { Brain, CheckCircle2, Lock, ShieldAlert, Sparkles } from "lucide-react";
import type { MediaCategory, MediaItem } from "../types";
import { formatBytes, formatDuration } from "../lib/chunkEngine";
import { HardSurfaceCard } from "./HardSurfaceCard";

interface AiOrganizerViewProps {
  items: MediaItem[];
  onItemOrganized: (
    itemId: string,
    payload: {
      aiCategory: MediaCategory;
      tags: string[];
      summary: string[];
      confidenceNote: string;
    }
  ) => void;
  onAddOrganizedItem: (item: MediaItem) => void;
}

interface OrganizeApiResult {
  model: string;
  result: {
    category: MediaCategory;
    tags: string[];
    summary: string[];
    recommendedFormat: string;
    confidenceNote: string;
  };
  organizedAt: number;
}

export function AiOrganizerView({
  items,
  onItemOrganized,
  onAddOrganizedItem,
}: AiOrganizerViewProps) {
  const [selectedItemId, setSelectedItemId] = useState<string>(items[0]?.id ?? "");
  const [customFilename, setCustomFilename] = useState("rust-async-internals-workshop.mp4");
  const [customNotes, setCustomNotes] = useState(
    "Hands-on tutorial covering Tokio work-stealing executors, Pin/Unpin safety, and avoiding lock contention across await points."
  );
  const [customMode, setCustomMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastOutput, setLastOutput] = useState<OrganizeApiResult | null>(null);

  const activeItem = items.find((i) => i.id === selectedItemId) ?? items[0] ?? null;

  const runOrganize = async (target: {
    id?: string;
    filename: string;
    sourceUrl?: string;
    transcriptOrNotes?: string;
    durationSeconds?: number;
    vaultLocked?: boolean;
  }) => {
    setLoading(true);
    setError(null);
    setLastOutput(null);

    try {
      const res = await fetch("/api/ai/organize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: target.filename,
          sourceUrl: target.sourceUrl,
          transcriptOrNotes: target.transcriptOrNotes,
          durationSeconds: target.durationSeconds,
          vaultLocked: Boolean(target.vaultLocked),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || `Request failed with status ${res.status}`);
        return;
      }

      const typed = data as OrganizeApiResult;
      setLastOutput(typed);

      if (target.id) {
        onItemOrganized(target.id, {
          aiCategory: typed.result.category,
          tags: typed.result.tags,
          summary: typed.result.summary,
          confidenceNote: typed.result.confidenceNote,
        });
      } else {
        onAddOrganizedItem({
          id: `media-${Date.now()}`,
          title: target.filename.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[-_]+/g, " "),
          filename: target.filename,
          sourceUrl: target.sourceUrl || "https://local.chronictube.vault/imported",
          sourceType: "direct",
          sizeBytes: 48 * 1024 * 1024,
          durationSeconds: 1840,
          format: typed.result.recommendedFormat,
          aiCategory: typed.result.category,
          tags: typed.result.tags,
          summary: typed.result.summary,
          transcript: target.transcriptOrNotes || "",
          confidenceNote: typed.result.confidenceNote,
          vaultLocked: false,
          createdAt: Date.now(),
        });
      }
    } catch {
      setError("Network error while reaching the server-side Gemini endpoint.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#edf2fa]">
            AI Auto-Organizer
          </h2>
          <p className="mt-1 text-sm text-[#9aa7bd]">
            Classifies media into Lectures, Music, Tutorials, or Documents with 3-bullet summaries. Vault-locked files are never uploaded.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg recessed-well">
          <button
            onClick={() => setCustomMode(false)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              !customMode
                ? "bg-[#1b2434] text-[#edf2fa] border border-[#2d3c54]"
                : "text-[#9aa7bd] hover:text-white"
            }`}
          >
            Library Item
          </button>
          <button
            onClick={() => setCustomMode(true)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              customMode
                ? "bg-[#1b2434] text-[#edf2fa] border border-[#2d3c54]"
                : "text-[#9aa7bd] hover:text-white"
            }`}
          >
            Custom Input
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Input Panel */}
        <HardSurfaceCard tilt={false} className="lg:col-span-6 p-6 space-y-4">
          {!customMode ? (
            <>
              <div className="text-xs text-[#9aa7bd]">Select a media item to analyze</div>
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {items.filter((i) => !i.isDecoy).map((item) => {
                  const selected = item.id === activeItem?.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setSelectedItemId(item.id);
                        setError(null);
                      }}
                      className={`w-full text-left rounded-lg p-3.5 border transition-colors ${
                        selected
                          ? "border-[#00e5ff]/60 bg-[#00e5ff]/10"
                          : "border-[#1f2836] bg-[#0b0f16] hover:border-[#2e3d54]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-[#edf2fa] truncate">
                          {item.title}
                        </span>
                        {item.vaultLocked && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono-tech text-[#ffaa00] shrink-0">
                            <Lock className="w-3 h-3" /> Vault Locked
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-[#9aa7bd] font-mono-tech">
                        {item.aiCategory || "Unclassified"} · {formatBytes(item.sizeBytes)} ·{" "}
                        {formatDuration(item.durationSeconds)}
                      </div>
                    </button>
                  );
                })}
              </div>

              {activeItem && (
                <button
                  disabled={loading}
                  onClick={() =>
                    runOrganize({
                      id: activeItem.id,
                      filename: activeItem.filename,
                      sourceUrl: activeItem.sourceUrl,
                      transcriptOrNotes: activeItem.transcript,
                      durationSeconds: activeItem.durationSeconds,
                      vaultLocked: activeItem.vaultLocked,
                    })
                  }
                  className="w-full machined-button-primary py-2.5 px-4 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {loading
                      ? "Organizing with Gemini..."
                      : activeItem.vaultLocked
                        ? "Test Vault-Lock Guard"
                        : "Analyze & Tag Item"}
                  </span>
                </button>
              )}
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs text-[#9aa7bd] mb-1.5">Filename</label>
                <input
                  type="text"
                  value={customFilename}
                  onChange={(e) => setCustomFilename(e.target.value)}
                  className="w-full recessed-well rounded-lg px-3.5 py-2.5 text-xs font-mono-tech text-[#edf2fa] focus:outline-none focus:ring-1 focus:ring-[#00e5ff]/60"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9aa7bd] mb-1.5">
                  Transcript or Notes (optional)
                </label>
                <textarea
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  rows={5}
                  className="w-full recessed-well rounded-lg px-3.5 py-2.5 text-xs text-[#edf2fa] leading-relaxed focus:outline-none focus:ring-1 focus:ring-[#00e5ff]/60 resize-none"
                />
              </div>
              <button
                disabled={loading || !customFilename.trim()}
                onClick={() =>
                  runOrganize({
                    filename: customFilename.trim(),
                    transcriptOrNotes: customNotes.trim(),
                    vaultLocked: false,
                  })
                }
                className="w-full machined-button-primary py-2.5 px-4 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Brain className="w-4 h-4" />
                <span>{loading ? "Organizing with Gemini..." : "Classify & Save to Library"}</span>
              </button>
            </>
          )}
        </HardSurfaceCard>

        {/* Right Structured JSON Output */}
        <HardSurfaceCard
          tilt={false}
          glowColor={error ? "crimson" : lastOutput ? "emerald" : "cyan"}
          className="lg:col-span-6 p-6"
        >
          <div className="flex items-center justify-between pb-3 border-b border-[#1f2836]">
            <h3 className="text-sm font-semibold text-[#edf2fa]">Structured Organization Output</h3>
            <span className="text-xs font-mono-tech text-[#69778f]">
              {lastOutput ? lastOutput.model : "JSON Schema"}
            </span>
          </div>

          {error && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4 rounded-xl border border-[#ff3b5c]/40 bg-[#ff3b5c]/10 p-4 flex items-start gap-3 text-xs text-[#ff9bb0]"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#ff3b5c]" />
              <div>
                <div className="font-semibold text-[#edf2fa]">Request Blocked / Failed</div>
                <p className="mt-1 leading-relaxed">{error}</p>
              </div>
            </motion.div>
          )}

          {lastOutput ? (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4 space-y-4"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <CheckCircle2 className="w-4 h-4 text-[#10f0a0]" />
                <span className="font-semibold text-[#edf2fa]">
                  Category: {lastOutput.result.category}
                </span>
                <span className="text-[#4a5a73]">·</span>
                <span className="font-mono-tech text-[#9aa7bd]">
                  {lastOutput.result.recommendedFormat}
                </span>
              </div>

              <div className="recessed-well rounded-lg p-3.5">
                <div className="text-[11px] font-mono-tech text-[#69778f] mb-2">
                  3-Bullet Summary
                </div>
                <ul className="space-y-2 text-xs text-[#e3eaf5] leading-relaxed">
                  {lastOutput.result.summary.map((line, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-[#00e5ff] font-mono-tech">{i + 1}.</span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <div className="text-[11px] font-mono-tech text-[#69778f] mb-1.5">Tags</div>
                <div className="text-xs font-mono-tech text-[#00e5ff]">
                  {lastOutput.result.tags.join(" · ")}
                </div>
              </div>

              <p className="text-xs text-[#9aa7bd] border-t border-[#1f2836] pt-3">
                {lastOutput.result.confidenceNote}
              </p>
            </motion.div>
          ) : !error && activeItem && !customMode ? (
            <div className="mt-4 space-y-3">
              <div className="text-xs text-[#9aa7bd]">
                Current stored record for <span className="text-[#edf2fa]">{activeItem.title}</span>:
              </div>
              <div className="recessed-well rounded-lg p-3.5 text-xs space-y-2">
                <div className="font-mono-tech text-[#00e5ff]">
                  {activeItem.aiCategory || "Unclassified"} · {activeItem.tags.join(" · ")}
                </div>
                {activeItem.summary.map((s, idx) => (
                  <p key={idx} className="text-[#d3dce9]">
                    {idx + 1}. {s}
                  </p>
                ))}
              </div>
              <p className="text-[11px] text-[#69778f]">
                Click Analyze & Tag Item to run a fresh server-side Gemini categorization pass.
              </p>
            </div>
          ) : (
            !error && (
              <div className="py-12 text-center text-xs text-[#69778f]">
                <Brain className="w-8 h-8 mx-auto text-[#33445e] mb-3" />
                Submit a media item to run Gemini AI auto-categorization, tag extraction, and 3-bullet summarization.
              </div>
            )
          )}
        </HardSurfaceCard>
      </div>
    </div>
  );
}
