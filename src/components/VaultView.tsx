import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AudioLines,
  Delete,
  KeyRound,
  Lock,
  LockOpen,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import type { MediaItem } from "../types";
import { formatBytes, formatDuration } from "../lib/chunkEngine";
import { HardSurfaceCard } from "./HardSurfaceCard";

interface VaultViewProps {
  items: MediaItem[];
  realPin: string;
  decoyPin: string;
  onUpdatePins: (realPin: string, decoyPin: string) => void;
  onToggleVaultLock: (itemId: string) => void;
}

const FORMAT_PROFILES = [
  { id: "ready-mp4", label: "Ready MP4 (No Remux)", bitrate: "Source", note: "Zero FFmpeg overhead — fastest pipeline." },
  { id: "aac-192", label: "Audio Extract (AAC)", bitrate: "192 kbps", note: "Local extraction for podcasts and lectures." },
  { id: "mp3-320", label: "Audio Extract (MP3)", bitrate: "320 kbps", note: "Universal compatibility across players." },
  { id: "wav-lossless", label: "Studio WAV", bitrate: "1411 kbps", note: "Uncompressed PCM for editing workflows." },
];

export function VaultView({
  items,
  realPin,
  decoyPin,
  onUpdatePins,
  onToggleVaultLock,
}: VaultViewProps) {
  const [vaultState, setVaultState] = useState<"locked" | "real" | "decoy">("locked");
  const [pinEntry, setPinEntry] = useState("");
  const [pinError, setPinError] = useState("");
  const [showPinConfig, setShowPinConfig] = useState(false);
  const [draftRealPin, setDraftRealPin] = useState(realPin);
  const [draftDecoyPin, setDraftDecoyPin] = useState(decoyPin);
  const [selectedProfile, setSelectedProfile] = useState("ready-mp4");
  const [convertFeedback, setConvertFeedback] = useState<string | null>(null);

  const visibleVaultItems =
    vaultState === "real"
      ? items.filter((i) => i.vaultLocked && !i.isDecoy)
      : vaultState === "decoy"
        ? items.filter((i) => i.isDecoy)
        : [];

  const pressDigit = (d: string) => {
    setPinError("");
    if (pinEntry.length >= 4) return;
    const next = pinEntry + d;
    setPinEntry(next);
    if (next.length === 4) {
      if (next === realPin) {
        setVaultState("real");
        setPinEntry("");
      } else if (next === decoyPin) {
        setVaultState("decoy");
        setPinEntry("");
      } else {
        setPinError("Incorrect PIN. Try again.");
        setTimeout(() => setPinEntry(""), 380);
      }
    }
  };

  const handleSavePins = () => {
    if (!/^\d{4}$/.test(draftRealPin) || !/^\d{4}$/.test(draftDecoyPin)) return;
    if (draftRealPin === draftDecoyPin) return;
    onUpdatePins(draftRealPin, draftDecoyPin);
    setShowPinConfig(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#edf2fa]">
            AI Vault & Format Converter
          </h2>
          <p className="mt-1 text-sm text-[#9aa7bd]">
            PIN-gated local storage with Decoy PIN support and zero-remux audio extraction profiles.
          </p>
        </div>

        <button
          onClick={() => setShowPinConfig((v) => !v)}
          className="machined-button-secondary px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <KeyRound className="w-3.5 h-3.5 text-[#00e5ff]" />
          <span>Configure PINs</span>
        </button>
      </div>

      {/* PIN Config drawer */}
      <AnimatePresence>
        {showPinConfig && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="chassis-surface rounded-xl p-5 flex flex-wrap items-end gap-4"
          >
            <div>
              <label className="block text-xs text-[#9aa7bd] mb-1">Primary Vault PIN (4 digits)</label>
              <input
                type="text"
                maxLength={4}
                value={draftRealPin}
                onChange={(e) => setDraftRealPin(e.target.value.replace(/\D/g, ""))}
                className="recessed-well rounded-lg px-3 py-2 text-sm font-mono-tech text-[#edf2fa] w-32 focus:outline-none focus:ring-1 focus:ring-[#00e5ff]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9aa7bd] mb-1">Decoy PIN (4 digits)</label>
              <input
                type="text"
                maxLength={4}
                value={draftDecoyPin}
                onChange={(e) => setDraftDecoyPin(e.target.value.replace(/\D/g, ""))}
                className="recessed-well rounded-lg px-3 py-2 text-sm font-mono-tech text-[#edf2fa] w-32 focus:outline-none focus:ring-1 focus:ring-[#ffaa00]"
              />
            </div>
            <button
              onClick={handleSavePins}
              className="machined-button-primary px-4 py-2 rounded-lg text-xs font-semibold"
            >
              Save PINs
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Vault Keypad or Unlocked Items */}
        <HardSurfaceCard
          tilt={false}
          glowColor={vaultState === "real" ? "emerald" : vaultState === "decoy" ? "amber" : "cyan"}
          className="lg:col-span-6 p-6"
        >
          <div className="flex items-center justify-between pb-4 border-b border-[#1f2836]">
            <div className="flex items-center gap-2">
              {vaultState === "locked" ? (
                <Lock className="w-4 h-4 text-[#00e5ff]" />
              ) : (
                <LockOpen className="w-4 h-4 text-[#10f0a0]" />
              )}
              <h3 className="text-base font-semibold text-[#edf2fa]">
                {vaultState === "locked"
                  ? "Vault Locked"
                  : vaultState === "real"
                    ? "Primary Vault Unlocked"
                    : "Vault Space Unlocked"}
              </h3>
            </div>
            {vaultState !== "locked" && (
              <button
                onClick={() => setVaultState("locked")}
                className="machined-button-secondary px-3 py-1.5 rounded-lg text-xs inline-flex items-center gap-1.5"
              >
                <Lock className="w-3 h-3" /> Lock Now
              </button>
            )}
          </div>

          {vaultState === "locked" ? (
            <div className="mt-6 max-w-xs mx-auto text-center">
              <div className="flex items-center justify-center gap-3 mb-4">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className={`w-4 h-4 rounded-full border transition-all ${
                      idx < pinEntry.length
                        ? "bg-[var(--accent-primary)] border-[var(--accent-primary)]"
                        : "bg-[#0d1016] border-[#2b3240]"
                    }`}
                  />
                ))}
              </div>
              <div className="h-5 text-xs text-[#ff3b5c] font-medium">{pinError}</div>

              <div className="mt-2 grid grid-cols-3 gap-2.5">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                  <button
                    key={d}
                    onClick={() => pressDigit(d)}
                    className="machined-button-secondary h-13 rounded-xl font-mono-tech text-lg font-semibold text-[#edf2fa]"
                  >
                    {d}
                  </button>
                ))}
                <button
                  onClick={() => setPinEntry("")}
                  className="machined-button-secondary h-13 rounded-xl text-xs font-medium text-[#9aa7bd]"
                >
                  Clear
                </button>
                <button
                  onClick={() => pressDigit("0")}
                  className="machined-button-secondary h-13 rounded-xl font-mono-tech text-lg font-semibold text-[#edf2fa]"
                >
                  0
                </button>
                <button
                  onClick={() => setPinEntry((p) => p.slice(0, -1))}
                  aria-label="Backspace"
                  className="machined-button-secondary h-13 rounded-xl flex items-center justify-center text-[#9aa7bd]"
                >
                  <Delete className="w-4 h-4" />
                </button>
              </div>

              <p className="mt-5 text-[11px] font-mono-tech text-[#69778f]">
                Default primary PIN: {realPin} · Decoy PIN: {decoyPin}
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {visibleVaultItems.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#69778f]">
                  No files assigned to this vault container.
                </p>
              ) : (
                visibleVaultItems.map((item) => (
                  <div key={item.id} className="recessed-well rounded-xl p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#edf2fa] truncate">
                          {item.title}
                        </div>
                        <div className="mt-1 text-xs font-mono-tech text-[#9aa7bd]">
                          {item.format} · {formatBytes(item.sizeBytes)} ·{" "}
                          {formatDuration(item.durationSeconds)}
                        </div>
                      </div>
                      {!item.isDecoy && (
                        <button
                          onClick={() => onToggleVaultLock(item.id)}
                          className="machined-button-secondary px-2.5 py-1.5 rounded-lg text-[11px] inline-flex items-center gap-1 shrink-0"
                        >
                          <Unlock className="w-3 h-3" /> Unlock
                        </button>
                      )}
                    </div>
                    {item.summary[0] && (
                      <p className="mt-2 text-xs text-[#9aa7bd]">{item.summary[0]}</p>
                    )}
                  </div>
                ))
              )}
              <div className="pt-2 flex items-center gap-2 text-[11px] text-[#69778f]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#10f0a0]" />
                <span>Vault items are strictly excluded from cloud AI analysis requests.</span>
              </div>
            </div>
          )}
        </HardSurfaceCard>

        {/* Right: Local Audio / Format Converter */}
        <HardSurfaceCard tilt={false} className="lg:col-span-6 p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#1f2836]">
            <AudioLines className="w-4 h-4 text-[#00e5ff]" />
            <h3 className="text-base font-semibold text-[#edf2fa]">
              Local Format & Audio Extractor
            </h3>
          </div>
          <p className="text-xs text-[#9aa7bd]">
            Section 4 speed optimization: select Ready MP4 to avoid unnecessary FFmpeg remux, or extract audio locally for offline listening.
          </p>

          <div className="space-y-2">
            {FORMAT_PROFILES.map((profile) => {
              const active = selectedProfile === profile.id;
              return (
                <button
                  key={profile.id}
                  onClick={() => {
                    setSelectedProfile(profile.id);
                    setConvertFeedback(null);
                  }}
                  className={`w-full text-left rounded-lg px-4 py-3 border transition-colors ${
                    active
                      ? "border-[#00e5ff]/60 bg-[#00e5ff]/10"
                      : "border-[#1f2836] bg-[#0b0f16] hover:border-[#2e3d54]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#edf2fa]">{profile.label}</span>
                    <span className="text-xs font-mono-tech text-[#00e5ff]">{profile.bitrate}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#9aa7bd]">{profile.note}</p>
                </button>
              );
            })}
          </div>

          <button
            onClick={() => {
              const p = FORMAT_PROFILES.find((f) => f.id === selectedProfile);
              setConvertFeedback(
                p?.id === "ready-mp4"
                  ? "Direct container passthrough configured — FFmpeg remux skipped for instant completion."
                  : `Queued local extraction profile: ${p?.label} (${p?.bitrate}).`
              );
            }}
            className="w-full machined-button-primary py-2.5 rounded-lg text-sm font-semibold"
          >
            Apply Default Conversion Profile
          </button>

          {convertFeedback && (
            <div className="recessed-well rounded-lg p-3 text-xs text-[#10f0a0]">
              {convertFeedback}
            </div>
          )}
        </HardSurfaceCard>
      </div>
    </div>
  );
}
