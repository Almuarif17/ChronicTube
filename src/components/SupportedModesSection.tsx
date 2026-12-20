import { useState } from "react";
import { ArrowUpRight, Copy, Check, ShieldCheck } from "lucide-react";
import { SUPPORTED_DOWNLOAD_MODES, type DownloadModeSpec } from "../lib/downloadModes";
import { HardSurfaceCard } from "./HardSurfaceCard";

interface SupportedModesSectionProps {
  socialEngineEnabled: boolean;
  onCopyAndPopup: (mode: DownloadModeSpec) => void;
  onInspectUrl: (url: string) => void;
}

export function SupportedModesSection({
  socialEngineEnabled,
  onCopyAndPopup,
  onInspectUrl,
}: SupportedModesSectionProps) {
  const [filter, setFilter] = useState<"all" | "direct" | "social" | "cloud" | "feed">("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const visibleModes =
    filter === "all"
      ? SUPPORTED_DOWNLOAD_MODES
      : SUPPORTED_DOWNLOAD_MODES.filter((m) => m.category === filter);

  const handleCopyDemo = async (mode: DownloadModeSpec) => {
    try {
      await navigator.clipboard.writeText(mode.sampleUrl);
    } catch {
      // Clipboard write may be restricted in iframe; still trigger copy-popup handler
    }
    setCopiedId(mode.id);
    setTimeout(() => setCopiedId((cur) => (cur === mode.id ? null : cur)), 1500);
    onCopyAndPopup(mode);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#edf2fa]">
            10 Supported Download Modes
          </h2>
          <p className="mt-0.5 text-xs text-[#9aa7bd]">
            Copy any supported link (including LinkedIn, YouTube, TikTok, GitHub, and RSS) to trigger instant download options.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg recessed-well">
          {(
            [
              { id: "all", label: "All (10)" },
              { id: "direct", label: "Direct" },
              { id: "social", label: "Social" },
              { id: "cloud", label: "Cloud" },
              { id: "feed", label: "RSS" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? "bg-[#1b2434] text-[#edf2fa] border border-[#2d3c54]"
                  : "text-[#9aa7bd] hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
        {visibleModes.map((mode) => {
          const disabledInStore = !socialEngineEnabled && !mode.storeCompliant;
          return (
            <HardSurfaceCard
              key={mode.id}
              tilt={true}
              glowColor={disabledInStore ? "none" : "cyan"}
              className={`p-4 flex flex-col justify-between ${
                disabledInStore ? "opacity-60" : ""
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-xs font-mono-tech font-semibold whitespace-nowrap"
                    style={{ color: disabledInStore ? "#69778f" : mode.accentHex }}
                  >
                    {mode.shortLabel}
                  </span>
                  {mode.storeCompliant && (
                    <ShieldCheck
                      className="w-3.5 h-3.5 text-[#10f0a0] shrink-0"
                      aria-label="Store-build compliant"
                    />
                  )}
                </div>

                <h3 className="mt-1.5 text-sm font-semibold text-[#edf2fa] leading-snug">
                  {mode.name}
                </h3>

                <div className="mt-1 text-[11px] font-mono-tech text-[#9aa7bd]">
                  {mode.formatsSummary}
                </div>

                <div className="mt-2.5 text-[11px] text-[#69778f] space-y-1">
                  {mode.highlights.slice(0, 2).map((h) => (
                    <div key={h} className="truncate">
                      · {h}
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#18202c] flex items-center justify-between gap-2">
                <button
                  onClick={() => handleCopyDemo(mode)}
                  className="machined-button-secondary px-2.5 py-1.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap"
                  title="Copy sample link & pop up download options"
                >
                  {copiedId === mode.id ? (
                    <>
                      <Check className="w-3 h-3 text-[#10f0a0]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy & Pop</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => onInspectUrl(mode.sampleUrl)}
                  aria-label={`Inspect ${mode.shortLabel} sample`}
                  className="p-1.5 rounded-md text-[#9aa7bd] hover:text-[#00e5ff] hover:bg-white/[0.04] transition-colors"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </HardSurfaceCard>
          );
        })}
      </div>
    </div>
  );
}
