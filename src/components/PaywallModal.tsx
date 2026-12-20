import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Crown, ShieldCheck, X } from "lucide-react";
import { PRICING_CURRENCIES } from "../lib/blueprintData";

interface PaywallModalProps {
  open: boolean;
  isPro: boolean;
  buildProfile: "direct" | "store";
  onClose: () => void;
  onTogglePro: (next: boolean) => void;
}

type CurrencyCode = keyof typeof PRICING_CURRENCIES;

export function PaywallModal({
  open,
  isPro,
  buildProfile,
  onClose,
  onTogglePro,
}: PaywallModalProps) {
  const [currency, setCurrency] = useState<CurrencyCode>("USD");
  const price = PRICING_CURRENCIES[currency];

  const comparison = [
    { module: "Download Engine", free: "4 threads, pause/resume", pro: "16x Turbo, bandwidth limit, priority" },
    { module: "Cloud-to-Cloud", free: "Not included", pro: "Drive / Dropbox / OneDrive (>1 GB)" },
    { module: "AI Processing", free: "Local audio extract", pro: "Gemini summaries, auto-tag, transcripts" },
    { module: "Social Engine (Direct)", free: "Single video, stable channel", pro: "Playlists, subtitles, nightly channel" },
    { module: "Vault & Security", free: "PIN folder", pro: "Biometric lock, decoy PIN, sync" },
  ];

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#040609]/82"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-3xl rounded-2xl chassis-surface overflow-hidden max-h-[90vh] overflow-y-auto"
          >
            <div className="h-0.5 w-full bg-gradient-to-r from-transparent via-[#ffaa00] to-transparent glow-line-amber" />

            <div className="p-6 sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-mono-tech text-[#ffaa00]">
                    <Crown className="w-3.5 h-3.5" />
                    <span>ChronicTube Pro & Lifetime Tier</span>
                  </div>
                  <h2 className="mt-1.5 text-2xl font-semibold text-[#edf2fa]">
                    Unlock Turbo throughput, cloud streaming, and AI organization
                  </h2>
                  <p className="mt-1 text-sm text-[#9aa7bd]">
                    Basic direct downloads always stay free with zero full-screen ad walls.
                  </p>
                </div>
                <button
                  onClick={onClose}
                  aria-label="Close pricing modal"
                  className="p-2 rounded-lg text-[#9aa7bd] hover:text-white hover:bg-white/5 shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Currency switcher */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 rounded-lg recessed-well">
                  {(Object.keys(PRICING_CURRENCIES) as CurrencyCode[]).map((code) => (
                    <button
                      key={code}
                      onClick={() => setCurrency(code)}
                      className={`px-3 py-1.5 text-xs font-mono-tech rounded-md transition-colors whitespace-nowrap ${
                        currency === code
                          ? "bg-[#1c2636] text-[#edf2fa] border border-[#2f3f59]"
                          : "text-[#9aa7bd] hover:text-white"
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-[#69778f]">{price.note}</span>
              </div>

              {/* 3 Pricing Tiers */}
              <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="recessed-well rounded-xl p-4 flex flex-col justify-between">
                  <div>
                    <div className="text-xs text-[#9aa7bd]">Monthly</div>
                    <div className="mt-1.5 text-2xl font-semibold font-mono-tech text-[#edf2fa]">
                      {price.symbol}{price.month}
                      <span className="text-xs font-normal text-[#69778f]"> / mo</span>
                    </div>
                    <p className="mt-2 text-xs text-[#9aa7bd]">
                      Flexible access for occasional large archives and AI summaries.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl p-4 border border-[#ffaa00]/55 bg-gradient-to-b from-[#ffaa00]/12 to-[#0d121a] flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-medium text-[#ffcf6e]">Annual · Best Value</div>
                    <div className="mt-1.5 text-2xl font-semibold font-mono-tech text-[#edf2fa]">
                      {price.symbol}{price.year}
                      <span className="text-xs font-normal text-[#9aa7bd]"> / yr</span>
                    </div>
                    <p className="mt-2 text-xs text-[#d6dee9]">
                      Includes 7-day free trial. Full 16-thread Turbo and cloud relay access.
                    </p>
                  </div>
                </div>

                <div className="recessed-well rounded-xl p-4 flex flex-col justify-between">
                  <div>
                    <div className="text-xs text-[#9aa7bd]">Lifetime License</div>
                    <div className="mt-1.5 text-2xl font-semibold font-mono-tech text-[#edf2fa]">
                      {price.symbol}{price.lifetime}
                      <span className="text-xs font-normal text-[#69778f]"> once</span>
                    </div>
                    <p className="mt-2 text-xs text-[#9aa7bd]">
                      One-time purchase with all future extractor updates and vault features.
                    </p>
                  </div>
                </div>
              </div>

              {/* Feature matrix */}
              <div className="mt-6 rounded-xl border border-[#1f2836] overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0b0f16] text-[#69778f] border-b border-[#1f2836]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Module</th>
                      <th className="px-4 py-2.5 font-medium">Free Tier</th>
                      <th className="px-4 py-2.5 font-medium text-[#ffcf6e]">Pro Tier</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#18202c]">
                    {comparison.map((row) => (
                      <tr key={row.module} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-2.5 font-medium text-[#edf2fa]">{row.module}</td>
                        <td className="px-4 py-2.5 text-[#9aa7bd]">{row.free}</td>
                        <td className="px-4 py-2.5 text-[#e8eef7]">{row.pro}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Compliance note & interactive demo toggle */}
              <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-[#1f2836]">
                <div className="flex items-start gap-2 text-xs text-[#9aa7bd] max-w-md">
                  <ShieldCheck className="w-4 h-4 text-[#10f0a0] shrink-0 mt-0.5" />
                  <span>
                    {buildProfile === "direct"
                      ? "Direct build billing routes through web checkout / licence keys rather than Play Billing."
                      : "Store build billing validates receipts securely via RevenueCat."}
                  </span>
                </div>

                <button
                  onClick={() => {
                    onTogglePro(!isPro);
                    onClose();
                  }}
                  className="machined-button-primary px-5 py-2.5 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Check className="w-4 h-4" />
                  <span>{isPro ? "Switch to Free Tier" : "Preview Pro Tier"}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
