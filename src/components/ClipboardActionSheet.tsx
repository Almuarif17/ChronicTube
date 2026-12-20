import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  Cloud,
  Download,
  ExternalLink,
  Layers,
  ShieldAlert,
  X,
  Zap,
} from "lucide-react";
import type { FormatOption, MetadataCacheEntry } from "../types";
import { formatBytes } from "../lib/chunkEngine";

interface ClipboardActionSheetProps {
  entry: MetadataCacheEntry | null;
  socialEngineEnabled: boolean;
  isPro: boolean;
  onClose: () => void;
  onStartDownload: (entry: MetadataCacheEntry, format: FormatOption, threads: number) => void;
  onSendToCloud: (url: string) => void;
  onOpenPaywall: () => void;
}

export function ClipboardActionSheet({
  entry,
  socialEngineEnabled,
  isPro,
  onClose,
  onStartDownload,
  onSendToCloud,
  onOpenPaywall,
}: ClipboardActionSheetProps) {
  const [selectedFormatId, setSelectedFormatId] = useState<string>("");

  const activeFormat =
    entry?.formats.find((f) => f.id === selectedFormatId) ?? entry?.formats[0];

  const isSocialBlocked = entry?.sourceType === "social" && !socialEngineEnabled;
  const strategyLabel =
    entry?.recommendedStrategy === "cloud-relay"
      ? "Cloud-to-Cloud (>1 GB)"
      : entry?.recommendedStrategy === "chunked"
        ? `Multi-Threaded (${isPro ? 16 : 4} threads)`
        : entry?.recommendedStrategy === "social-bridge"
          ? "Direct Build yt-dlp Bridge"
          : "Single Stream (<20 MB)";

  return (
    <AnimatePresence>
      {entry && activeFormat && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#040609]/78"
          />

          <motion.div
            initial={{ y: 72, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 56, opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 360, damping: 32 }}
            className="relative z-10 w-full max-w-2xl rounded-2xl chassis-surface overflow-hidden"
          >
            {/* Top optical accent bar */}
            <div
              aria-hidden="true"
              className="h-0.5 w-full bg-gradient-to-r from-transparent via-[#00e5ff] to-transparent glow-line-cyan"
            />

            <div className="p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-mono-tech text-[#00e5ff]">
                    <span>Metadata Pre-Fetched</span>
                    <span className="text-[#4a5a73]">·</span>
                    <span className="text-[#9aa7bd]">Cache TTL 30m</span>
                    <span className="text-[#4a5a73]">·</span>
                    <span className="text-[#9aa7bd]">{entry.latencyMs} ms</span>
                  </div>
                  <h3 className="mt-1.5 text-xl font-semibold text-[#edf2fa] truncate">
                    {entry.title}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#9aa7bd]">
                    <span>{entry.platform}</span>
                    <span>·</span>
                    <span className="font-mono-tech">{entry.mimeType}</span>
                    <span>·</span>
                    <span className="font-mono-tech">
                      {entry.totalBytes ? formatBytes(entry.totalBytes) : "Size on stream"}
                    </span>
                    {entry.redirectHops > 0 && (
                      <>
                        <span>·</span>
                        <span className="text-[#10f0a0]">Redirect resolved</span>
                      </>
                    )}
                    {entry.modeId === "linkedin" && (
                      <>
                        <span>·</span>
                        <span className="text-[#0a84ff] font-medium">LinkedIn Adapter</span>
                      </>
                    )}
                  </div>
                </div>

                <button
                  onClick={onClose}
                  aria-label="Close action sheet"
                  className="p-2 rounded-lg text-[#9aa7bd] hover:text-white hover:bg-white/5 transition-colors shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Canonical URL Well */}
              <div className="mt-4 recessed-well rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3">
                <span className="font-mono-tech text-xs text-[#9aa7bd] truncate">
                  {entry.canonicalUrl}
                </span>
                <span className="text-[11px] font-mono-tech text-[#10f0a0] whitespace-nowrap shrink-0">
                  {entry.videoId}
                </span>
              </div>

              {/* Routing Engine Summary */}
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="recessed-well rounded-lg p-3">
                  <div className="text-[#69778f] flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#00e5ff]" />
                    <span>Selected Engine Path</span>
                  </div>
                  <div className="mt-1 text-sm font-medium text-[#edf2fa]">
                    {strategyLabel}
                  </div>
                </div>
                <div className="recessed-well rounded-lg p-3">
                  <div className="text-[#69778f] flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-[#10f0a0]" />
                    <span>Range Support</span>
                  </div>
                  <div className="mt-1 text-sm font-medium text-[#edf2fa]">
                    {entry.acceptRanges ? "Accept-Ranges: bytes" : "Single sequential stream"}
                  </div>
                </div>
              </div>

              {/* Store Build Compliance Gate */}
              {isSocialBlocked && (
                <div className="mt-4 rounded-lg border border-[#ffaa00]/40 bg-[#ffaa00]/10 p-3.5 flex items-start gap-3 text-xs text-[#ffcf6e]">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#ffaa00]" />
                  <div>
                    <p className="font-medium text-[#edf2fa]">
                      Social-video engine disabled in Store Build
                    </p>
                    <p className="mt-0.5 text-[#c7b387]">
                      Switch the workspace profile to Direct Build to enable the optional yt-dlp extraction module.
                    </p>
                  </div>
                </div>
              )}

              {/* Format Selection */}
              <div className="mt-5">
                <div className="text-xs text-[#9aa7bd] mb-2">Choose output container</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {entry.formats.map((fmt) => {
                    const selected = fmt.id === activeFormat.id;
                    return (
                      <button
                        key={fmt.id}
                        onClick={() => setSelectedFormatId(fmt.id)}
                        className={`text-left rounded-lg px-3.5 py-2.5 border transition-all ${
                          selected
                            ? "border-[#00e5ff]/60 bg-[#00e5ff]/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
                            : "border-[#1f2836] bg-[#0b0f16] hover:border-[#2e3d54]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-[#edf2fa] whitespace-nowrap">
                            {fmt.label}
                          </span>
                          {selected && <Check className="w-4 h-4 text-[#00e5ff] shrink-0" />}
                        </div>
                        <div className="mt-0.5 text-xs text-[#9aa7bd] font-mono-tech">
                          {fmt.resolution} · ~{fmt.estimatedMb} MB ·{" "}
                          {fmt.requiresFfmpeg ? "FFmpeg extract" : "Zero remux"}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Actions */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#1f2836]">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      if (!isPro) {
                        onOpenPaywall();
                        return;
                      }
                      onSendToCloud(entry.canonicalUrl);
                      onClose();
                    }}
                    className="machined-button-secondary px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <Cloud className="w-3.5 h-3.5 text-[#00e5ff]" />
                    <span>{isPro ? "Stream to Cloud" : "Cloud Relay (Pro)"}</span>
                  </button>
                  {entry.sourceType === "direct" && (
                    <a
                      href={`/api/download?url=${encodeURIComponent(entry.canonicalUrl)}&filename=${encodeURIComponent(
                        entry.title.replace(/\s+/g, "-").toLowerCase() + "." + activeFormat.ext
                      )}`}
                      className="machined-button-secondary px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Direct Proxy</span>
                    </a>
                  )}
                </div>

                <button
                  disabled={isSocialBlocked}
                  onClick={() => {
                    onStartDownload(
                      entry,
                      activeFormat,
                      entry.recommendedStrategy === "single-stream" ? 1 : isPro ? 16 : 4
                    );
                    onClose();
                  }}
                  className="machined-button-primary px-5 py-2.5 rounded-lg text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Download className="w-4 h-4" />
                  <span>Start Download</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
