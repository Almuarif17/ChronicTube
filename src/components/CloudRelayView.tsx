import { useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Cloud, Lock, ShieldAlert, ShieldCheck, XCircle } from "lucide-react";
import { HardSurfaceCard } from "./HardSurfaceCard";

interface CloudRelayViewProps {
  isPro: boolean;
  initialUrl?: string;
  onOpenPaywall: () => void;
}

interface ValidationResponse {
  allowed: boolean;
  provider: string;
  canonicalUrl?: string;
  checks: Array<{ name: string; status: "pass" | "fail"; detail: string }>;
  sessionPlan?: {
    chunkSizeMb: number;
    estimatedParts: number;
    uploadProtocol: string;
    oauthRequired: boolean;
    note: string;
  };
  error?: string;
}

const PROVIDERS = ["Google Drive", "Dropbox", "OneDrive"] as const;

const SSRF_TESTS = [
  { label: "Valid Public 1.8 GB Video", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4", size: 1840 },
  { label: "Cloud Metadata IP", url: "http://169.254.169.254/latest/meta-data/", size: 12 },
  { label: "Private LAN Range", url: "http://192.168.1.10/archive.zip", size: 250 },
  { label: "Local File Scheme", url: "file:///etc/passwd", size: 1 },
];

export function CloudRelayView({ isPro, initialUrl = "", onOpenPaywall }: CloudRelayViewProps) {
  const [url, setUrl] = useState(
    initialUrl || "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4"
  );
  const [provider, setProvider] = useState<(typeof PROVIDERS)[number]>("Google Drive");
  const [estimatedSizeMb, setEstimatedSizeMb] = useState<number>(1840);
  const [maxSizeMb, setMaxSizeMb] = useState<number>(5120);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ValidationResponse | null>(null);

  const runValidation = async (overrideUrl?: string, overrideSize?: number) => {
    const targetUrl = overrideUrl ?? url;
    const targetSize = overrideSize ?? estimatedSizeMb;
    if (overrideUrl) setUrl(overrideUrl);
    if (overrideSize) setEstimatedSizeMb(overrideSize);

    setLoading(true);
    try {
      const res = await fetch("/api/cloud/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: targetUrl,
          provider,
          maxSizeMb,
          estimatedSizeMb: targetSize,
        }),
      });
      const data = (await res.json()) as ValidationResponse;
      setResult(data);
    } catch {
      setResult({
        allowed: false,
        provider,
        checks: [{ name: "Relay Endpoint", status: "fail", detail: "Unable to reach /api/cloud/validate." }],
        error: "Network error communicating with relay validator.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#edf2fa]">
            Cloud-to-Cloud Stream Relay
          </h2>
          <p className="mt-1 text-sm text-[#9aa7bd]">
            Streams remote files over 1 GB directly into cloud storage with strict SSRF protection and zero device storage.
          </p>
        </div>

        {!isPro && (
          <button
            onClick={onOpenPaywall}
            className="machined-button-primary px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Unlock Cloud Relay (Pro)</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <HardSurfaceCard tilt={false} className="lg:col-span-7 p-6 space-y-5">
          <div>
            <label className="block text-xs text-[#9aa7bd] mb-2">Target Cloud Provider</label>
            <div className="grid grid-cols-3 gap-2">
              {PROVIDERS.map((p) => (
                <button
                  key={p}
                  onClick={() => setProvider(p)}
                  className={`py-2.5 px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    provider === p
                      ? "border-[#00e5ff]/60 bg-[#00e5ff]/10 text-[#edf2fa]"
                      : "border-[#1f2836] bg-[#0b0f16] text-[#9aa7bd] hover:text-white"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="cloud-url" className="block text-xs text-[#9aa7bd] mb-1.5">
              Source Media URL
            </label>
            <input
              id="cloud-url"
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/archive.mp4"
              className="w-full recessed-well rounded-lg px-3.5 py-2.5 text-xs font-mono-tech text-[#edf2fa] placeholder:text-[#4e5d75] focus:outline-none focus:ring-1 focus:ring-[#00e5ff]/60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between text-xs text-[#9aa7bd] mb-1.5">
                <span>Estimated Asset Size</span>
                <span className="font-mono-tech text-[#edf2fa]">{estimatedSizeMb} MB</span>
              </div>
              <input
                type="range"
                min={50}
                max={8000}
                step={50}
                value={estimatedSizeMb}
                onChange={(e) => setEstimatedSizeMb(Number(e.target.value))}
                className="w-full accent-[#00e5ff]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-[#9aa7bd] mb-1.5">
                <span>Worker Size Ceiling</span>
                <span className="font-mono-tech text-[#edf2fa]">{maxSizeMb} MB</span>
              </div>
              <input
                type="range"
                min={500}
                max={10000}
                step={500}
                value={maxSizeMb}
                onChange={(e) => setMaxSizeMb(Number(e.target.value))}
                className="w-full accent-[#10f0a0]"
              />
            </div>
          </div>

          <div>
            <div className="text-xs text-[#69778f] mb-2">Quick SSRF & Scheme Verification Tests</div>
            <div className="flex flex-wrap gap-2">
              {SSRF_TESTS.map((t) => (
                <button
                  key={t.label}
                  onClick={() => runValidation(t.url, t.size)}
                  className="machined-button-secondary px-3 py-1.5 rounded-lg text-xs whitespace-nowrap"
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <button
            disabled={loading}
            onClick={() => runValidation()}
            className="machined-button-primary px-5 py-2.5 rounded-lg text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Cloud className="w-4 h-4" />
            <span>{loading ? "Validating Route..." : "Validate & Plan Resumable Stream"}</span>
          </button>
        </HardSurfaceCard>

        {/* Right Result Inspector */}
        <HardSurfaceCard
          tilt={false}
          glowColor={result ? (result.allowed ? "emerald" : "crimson") : "none"}
          className="lg:col-span-5 p-6"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1f2836]">
            <h3 className="text-sm font-semibold text-[#edf2fa]">Worker Security Gate Output</h3>
            {result && (
              <span
                className={`text-xs font-mono-tech ${
                  result.allowed ? "text-[#10f0a0]" : "text-[#ff3b5c]"
                }`}
              >
                {result.allowed ? "PERMITTED" : "BLOCKED"}
              </span>
            )}
          </div>

          {!result ? (
            <div className="py-12 text-center text-xs text-[#69778f]">
              <ShieldCheck className="w-8 h-8 mx-auto text-[#33445e] mb-3" />
              Run a validation check to inspect real server-side SSRF filtering and the resumable upload plan.
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4 space-y-3"
            >
              {result.checks.map((c) => (
                <div key={c.name} className="recessed-well rounded-lg p-3 flex items-start gap-2.5 text-xs">
                  {c.status === "pass" ? (
                    <CheckCircle2 className="w-4 h-4 text-[#10f0a0] shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-[#ff3b5c] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-medium text-[#edf2fa]">{c.name}</div>
                    <p className="mt-0.5 text-[#9aa7bd]">{c.detail}</p>
                  </div>
                </div>
              ))}

              {result.sessionPlan && (
                <div className="mt-4 rounded-xl border border-[#10f0a0]/35 bg-[#10f0a0]/8 p-4 text-xs space-y-2">
                  <div className="font-semibold text-[#10f0a0]">Resumable Upload Plan Ready</div>
                  <div className="grid grid-cols-2 gap-2 font-mono-tech text-[#d7e0ec]">
                    <span>Block size: {result.sessionPlan.chunkSizeMb} MB</span>
                    <span>Total parts: {result.sessionPlan.estimatedParts}</span>
                  </div>
                  <div className="font-mono-tech text-[#9aa7bd]">
                    Protocol: {result.sessionPlan.uploadProtocol}
                  </div>
                  <p className="text-[#9aa7bd] leading-relaxed pt-1 border-t border-[#10f0a0]/20">
                    {result.sessionPlan.note}
                  </p>
                </div>
              )}

              {result.error && (
                <div className="rounded-lg border border-[#ff3b5c]/35 bg-[#ff3b5c]/10 p-3 flex items-start gap-2 text-xs text-[#ff9bb0]">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{result.error}</span>
                </div>
              )}
            </motion.div>
          )}
        </HardSurfaceCard>
      </div>
    </div>
  );
}
