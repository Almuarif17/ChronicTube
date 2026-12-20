import { useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Play,
  RefreshCw,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import type { EngineChannel, EngineStatus, ProbeDiagnosticStep } from "../types";
import { TIKTOK_DIAGNOSTIC_MATRIX } from "../lib/blueprintData";
import { HardSurfaceCard } from "./HardSurfaceCard";

interface SocialEngineViewProps {
  enabled: boolean;
  isPro: boolean;
  engineStatus: EngineStatus;
  onUpdateEngine: (channel: EngineChannel) => Promise<void>;
  onSwitchBuild: (profile: "direct" | "store") => void;
  onOpenPaywall: () => void;
  onRunProbe: (url: string) => void;
}

export function SocialEngineView({
  enabled,
  isPro,
  engineStatus,
  onUpdateEngine,
  onSwitchBuild,
  onOpenPaywall,
  onRunProbe,
}: SocialEngineViewProps) {
  const [updating, setUpdating] = useState(false);
  const [selectedErrorCode, setSelectedErrorCode] = useState<string>("EXTRACTOR_OUTDATED");
  const [fallbackSteps, setFallbackSteps] = useState<ProbeDiagnosticStep[]>([
    { step: 1, name: "yt-dlp getInfo", status: "pending", detail: "Resolve short URL and extract JSON metadata." },
    { step: 2, name: "Forced Engine Update", status: "pending", detail: "Auto-triggered only on EXTRACTOR_OUTDATED." },
    { step: 3, name: "Browser Impersonation", status: "pending", detail: "Retry with curl-cffi (--impersonate chrome) on HTTP 403." },
    { step: 4, name: "Final Outcome", status: "pending", detail: "Deliver ready MP4 stream or honest error with update CTA." },
  ]);
  const [fallbackRunning, setFallbackRunning] = useState(false);

  const daysSinceInstall = Math.max(
    0,
    Math.floor((Date.now() - new Date(engineStatus.installedAt).getTime()) / (24 * 60 * 60 * 1000))
  );
  const isStale = daysSinceInstall > 14;

  const triggerUpdate = async (channel: EngineChannel) => {
    if (channel === "nightly" && !isPro) {
      onOpenPaywall();
      return;
    }
    setUpdating(true);
    try {
      await onUpdateEngine(channel);
    } finally {
      setUpdating(false);
    }
  };

  const runFallbackSimulation = async () => {
    setFallbackRunning(true);
    const updateStep = (index: number, status: ProbeDiagnosticStep["status"], detail: string) => {
      setFallbackSteps((prev) =>
        prev.map((s, i) => (i === index ? { ...s, status, detail } : s))
      );
    };

    setFallbackSteps([
      { step: 1, name: "yt-dlp getInfo", status: "running", detail: "Resolving HEAD redirect & parsing webpage JSON..." },
      { step: 2, name: "Forced Engine Update", status: "pending", detail: "Standing by..." },
      { step: 3, name: "Browser Impersonation", status: "pending", detail: "Standing by..." },
      { step: 4, name: "Final Outcome", status: "pending", detail: "Standing by..." },
    ]);

    await new Promise((r) => setTimeout(r, 650));

    if (selectedErrorCode === "EXTRACTOR_OUTDATED") {
      updateStep(0, "failed", "EXTRACTOR_OUTDATED: universal data for rehydration missing.");
      updateStep(1, "running", "Fetching latest yt-dlp extractor bundle...");
      await new Promise((r) => setTimeout(r, 850));
      updateStep(1, "success", "Engine updated to latest stable build; retrying getInfo().");
      updateStep(2, "skipped", "Not needed after extractor refresh.");
      updateStep(3, "success", "Ready MP4 (1080p) stream resolved without FFmpeg remux.");
    } else if (selectedErrorCode === "FORBIDDEN") {
      updateStep(0, "failed", "FORBIDDEN: Upstream returned HTTP 403 TLS mismatch.");
      updateStep(1, "skipped", "Engine is not outdated; trying fingerprint impersonation.");
      updateStep(2, "running", "Switching HTTP client to curl-cffi (--impersonate chrome)...");
      await new Promise((r) => setTimeout(r, 800));
      updateStep(2, "success", "Chrome TLS fingerprint accepted (HTTP 200).");
      updateStep(3, "success", "Metadata ready — cached for 30 min.");
    } else {
      updateStep(0, "failed", `${selectedErrorCode}: Target cannot be fetched publicly.`);
      updateStep(1, "skipped", "Update skipped — error is upstream policy or network.");
      updateStep(2, "skipped", "Impersonation cannot bypass private/geo restrictions.");
      updateStep(3, "failed", "Honest failure message shown with no wasted retry loop.");
    }
    setFallbackRunning(false);
  };

  if (!enabled) {
    return (
      <HardSurfaceCard tilt={false} className="p-10 text-center max-w-2xl mx-auto">
        <ShieldCheck className="w-10 h-10 text-[#10f0a0] mx-auto" />
        <h2 className="mt-4 text-2xl font-semibold text-[#edf2fa]">
          Store Build Active — Social Engine Excluded
        </h2>
        <p className="mt-2 text-sm text-[#9aa7bd]">
          With <span className="font-mono-tech text-[#edf2fa]">FeatureFlags.socialEngine = false</span>,
          ChronicTube compiles strictly for direct HTTP/HTTPS downloads, RSS podcasts, open repositories,
          and user-owned cloud files to stay fully compliant with app-store policies.
        </p>
        <button
          onClick={() => onSwitchBuild("direct")}
          className="mt-6 machined-button-primary px-5 py-2.5 rounded-lg text-sm font-semibold"
        >
          Switch to Direct Build Profile
        </button>
      </HardSurfaceCard>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#edf2fa]">
            Social-Video Engine Bridge
          </h2>
          <p className="mt-1 text-sm text-[#9aa7bd]">
            Android Direct Build module wrapping yt-dlp, FFmpeg, aria2c, and curl-cffi impersonation.
          </p>
        </div>

        <button
          onClick={() => onRunProbe("https://vm.tiktok.com/ZMk92xSample/")}
          className="machined-button-secondary px-4 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap"
        >
          <Terminal className="w-3.5 h-3.5 text-[#00e5ff]" />
          <span>Probe Sample Short Link</span>
        </button>
      </div>

      {/* 14-Day Engine Staleness Health Banner */}
      <HardSurfaceCard
        tilt={false}
        glowColor={isStale ? "amber" : "emerald"}
        className="p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {isStale ? (
              <AlertTriangle className="w-5 h-5 text-[#ffaa00] shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-[#10f0a0] shrink-0 mt-0.5" />
            )}
            <div>
              <div className="text-sm font-semibold text-[#edf2fa]">
                {isStale
                  ? `Engine is ${daysSinceInstall} days old — Update recommended`
                  : `Engine healthy · Updated ${daysSinceInstall === 0 ? "today" : `${daysSinceInstall}d ago`}`}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono-tech text-[#9aa7bd]">
                <span>yt-dlp {engineStatus.ytdlpVersion}</span>
                <span>·</span>
                <span>Channel: {engineStatus.channel}</span>
                <span>·</span>
                <span>Warm process ready</span>
                <span>·</span>
                <span>curl-cffi impersonation on</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              disabled={updating}
              onClick={() => triggerUpdate("stable")}
              className="machined-button-primary px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${updating ? "animate-spin" : ""}`} />
              <span>{updating ? "Updating..." : "Update Stable"}</span>
            </button>
            <button
              disabled={updating}
              onClick={() => triggerUpdate("nightly")}
              className="machined-button-secondary px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap disabled:opacity-50"
            >
              {isPro ? "Nightly Channel" : "Nightly (Pro)"}
            </button>
          </div>
        </div>
      </HardSurfaceCard>

      {/* Interactive Fallback Chain Runner */}
      <HardSurfaceCard tilt={false} className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-[#edf2fa]">
              Extraction Fallback Sequence
            </h3>
            <p className="mt-0.5 text-xs text-[#9aa7bd]">
              Test how the MethodChannel bridge recovers across blueprint error codes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedErrorCode}
              onChange={(e) => setSelectedErrorCode(e.target.value)}
              className="recessed-well rounded-lg px-3 py-2 text-xs font-mono-tech text-[#edf2fa] focus:outline-none focus:ring-1 focus:ring-[#00e5ff]/60"
            >
              {TIKTOK_DIAGNOSTIC_MATRIX.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.code}
                </option>
              ))}
            </select>
            <button
              disabled={fallbackRunning}
              onClick={runFallbackSimulation}
              className="machined-button-secondary px-4 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 text-[#00e5ff]" />
              <span>{fallbackRunning ? "Tracing..." : "Run Trace"}</span>
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {fallbackSteps.map((s) => (
            <motion.div
              key={s.step}
              layout
              className={`recessed-well rounded-xl p-3.5 border transition-colors ${
                s.status === "success"
                  ? "border-[#10f0a0]/40"
                  : s.status === "failed"
                    ? "border-[#ff3b5c]/45"
                    : s.status === "running"
                      ? "border-[#00e5ff]/50"
                      : "border-[#18202d]"
              }`}
            >
              <div className="flex items-center justify-between text-xs font-mono-tech">
                <span className="text-[#69778f]">Step {s.step}</span>
                <span
                  className={
                    s.status === "success"
                      ? "text-[#10f0a0]"
                      : s.status === "failed"
                        ? "text-[#ff3b5c]"
                        : s.status === "running"
                          ? "text-[#00e5ff]"
                          : "text-[#69778f]"
                  }
                >
                  {s.status.toUpperCase()}
                </span>
              </div>
              <div className="mt-1.5 text-sm font-medium text-[#edf2fa]">{s.name}</div>
              <p className="mt-1 text-xs text-[#9aa7bd] leading-relaxed">{s.detail}</p>
            </motion.div>
          ))}
        </div>
      </HardSurfaceCard>

      {/* Diagnostic Matrix */}
      <HardSurfaceCard tilt={false} className="overflow-hidden">
        <div className="px-6 py-4 border-b border-[#1f2836]">
          <h3 className="text-base font-semibold text-[#edf2fa]">
            Failure Symptom & Recovery Matrix
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0a0e15] text-[#69778f] border-b border-[#1f2836]">
              <tr>
                <th className="px-5 py-3 font-medium">Error Code</th>
                <th className="px-5 py-3 font-medium">Observed Symptom</th>
                <th className="px-5 py-3 font-medium">Mechanism</th>
                <th className="px-5 py-3 font-medium">Architecture Fix</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#18202c]">
              {TIKTOK_DIAGNOSTIC_MATRIX.map((row) => (
                <tr key={row.code} className="hover:bg-white/[0.02]">
                  <td className="px-5 py-3 font-mono-tech text-[#00e5ff] whitespace-nowrap">
                    {row.code}
                  </td>
                  <td className="px-5 py-3 text-[#edf2fa]">{row.symptom}</td>
                  <td className="px-5 py-3 text-[#9aa7bd]">{row.mechanism}</td>
                  <td className="px-5 py-3 text-[#d7e0ec]">{row.fix}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-6 py-3 bg-[#090d13] border-t border-[#1f2836] text-xs text-[#69778f]">
          Compliance notice: Use this engine only for media you own or have explicit permission to save.
          Engine extraction availability varies by upstream site changes and is never guaranteed.
        </div>
      </HardSurfaceCard>
    </div>
  );
}
