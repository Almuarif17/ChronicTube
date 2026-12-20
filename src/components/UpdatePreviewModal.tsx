import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Download, ExternalLink, GitCommit, Tag, X } from "lucide-react";
import type { RepoCommit, RepoRelease } from "../lib/themePacks";
import { formatBytes } from "../lib/chunkEngine";

export interface UpdatePreviewTarget {
  kind: "release" | "commit";
  repoFullName: string;
  installedVersion: string;
  installedSha: string | null;
  release?: RepoRelease;
  commit?: RepoCommit;
}

interface UpdatePreviewModalProps {
  preview: UpdatePreviewTarget | null;
  onClose: () => void;
  onApplyCheckpoint: (label: string, sha: string | null) => void;
}

export function UpdatePreviewModal({
  preview,
  onClose,
  onApplyCheckpoint,
}: UpdatePreviewModalProps) {
  return (
    <AnimatePresence>
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#040609]/80"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 360, damping: 32 }}
            className="relative z-10 w-full max-w-2xl chassis-surface overflow-hidden max-h-[88vh] flex flex-col"
          >
            <div
              aria-hidden="true"
              className="h-0.5 w-full"
              style={{
                background:
                  "linear-gradient(90deg, transparent, var(--accent-primary), transparent)",
              }}
            />

            <div className="p-6 overflow-y-auto space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-mono-tech text-[#10f0a0]">
                    {preview.kind === "release" ? (
                      <Tag className="w-3.5 h-3.5" />
                    ) : (
                      <GitCommit className="w-3.5 h-3.5" />
                    )}
                    <span>Repository Update Auto-Preview</span>
                    <span className="text-[#4a5a73]">·</span>
                    <span className="text-[#9aa7bd] truncate">{preview.repoFullName}</span>
                  </div>

                  <h3 className="mt-1.5 text-xl font-semibold text-[#edf2fa]">
                    {preview.kind === "release"
                      ? preview.release?.name || preview.release?.tagName
                      : preview.commit?.message}
                  </h3>

                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-mono-tech text-[#9aa7bd]">
                    <span>
                      Current: {preview.installedVersion}
                      {preview.installedSha ? ` (${preview.installedSha.slice(0, 7)})` : ""}
                    </span>
                    <span className="text-[#4a5a73]">→</span>
                    <span className="text-[#00e5ff]">
                      Target:{" "}
                      {preview.kind === "release"
                        ? preview.release?.tagName
                        : preview.commit?.shortSha}
                    </span>
                  </div>
                </div>

                <button
                  onClick={onClose}
                  aria-label="Close update preview"
                  className="p-2 rounded-lg text-[#9aa7bd] hover:text-white hover:bg-white/5 shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Changelog / Commit Body */}
              <div className="recessed-well rounded-xl p-4">
                <div className="text-[11px] font-mono-tech text-[#69778f] mb-2">
                  {preview.kind === "release" ? "Release Notes" : "Commit Details"}
                </div>
                <pre className="text-xs font-mono-tech text-[#d5deeb] whitespace-pre-wrap leading-relaxed max-h-[240px] overflow-y-auto">
                  {preview.kind === "release"
                    ? preview.release?.body || "No release notes attached."
                    : `${preview.commit?.fullMessage || ""}\n\nAuthor: ${preview.commit?.authorName || "Unknown"}\nDate: ${
                        preview.commit?.date
                          ? new Date(preview.commit.date).toLocaleString()
                          : "Unknown"
                      }`}
                </pre>
              </div>

              {/* Attached Release Assets */}
              {preview.kind === "release" &&
                preview.release?.assets &&
                preview.release.assets.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs text-[#9aa7bd]">Attached Release Builds</div>
                    <div className="space-y-1.5">
                      {preview.release.assets.map((asset) => (
                        <a
                          key={asset.name}
                          href={asset.downloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="recessed-well rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs hover:border-[#00e5ff]/40 transition-colors"
                        >
                          <span className="font-mono-tech text-[#edf2fa] truncate">{asset.name}</span>
                          <span className="flex items-center gap-2 text-[#00e5ff] shrink-0">
                            <span className="font-mono-tech text-[#9aa7bd]">
                              {formatBytes(asset.size)}
                            </span>
                            <Download className="w-3.5 h-3.5" />
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

              {/* Actions */}
              <div className="pt-4 border-t border-[#1f2836] flex flex-wrap items-center justify-between gap-3">
                <a
                  href={
                    preview.kind === "release"
                      ? preview.release?.htmlUrl
                      : preview.commit?.htmlUrl
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="machined-button-secondary px-4 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Inspect on GitHub</span>
                </a>

                <button
                  onClick={() => {
                    onApplyCheckpoint(
                      preview.kind === "release"
                        ? preview.release?.tagName || "latest"
                        : `commit-${preview.commit?.shortSha || "head"}`,
                      preview.kind === "commit" ? preview.commit?.sha || null : null
                    );
                    onClose();
                  }}
                  className="machined-button-primary px-5 py-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Save as Installed Checkpoint</span>
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
