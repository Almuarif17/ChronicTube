import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowUp,
  CheckCircle2,
  FlaskConical,
  FolderOpen,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Wifi,
  Zap,
} from "lucide-react";
import type { DownloadTask } from "../types";
import {
  formatBytes,
  formatDuration,
  runChunkEngineUnitTests,
  type UnitTestResult,
} from "../lib/chunkEngine";
import { HardSurfaceCard } from "./HardSurfaceCard";

interface DownloadQueueViewProps {
  tasks: DownloadTask[];
  isPro: boolean;
  threadPreset: number;
  speedHistory: number[]; // MB/s samples
  onChangeThreadPreset: (threads: number) => void;
  onTogglePause: (id: string) => void;
  onStartAll: () => void;
  onPauseAll: () => void;
  onClearCompleted: () => void;
  onSimulateDrop: (id: string) => void;
  onRetryTask: (id: string) => void;
  onRemoveTask: (id: string) => void;
  onTogglePriority: (id: string) => void;
  onEnqueueBatch: (urls: string[]) => void;
  onOpenPaywall: () => void;
}

const THREAD_OPTIONS = [1, 4, 8, 16] as const;

export function DownloadQueueView({
  tasks,
  isPro,
  threadPreset,
  speedHistory,
  onChangeThreadPreset,
  onTogglePause,
  onStartAll,
  onPauseAll,
  onClearCompleted,
  onSimulateDrop,
  onRetryTask,
  onRemoveTask,
  onTogglePriority,
  onEnqueueBatch,
  onOpenPaywall,
}: DownloadQueueViewProps) {
  const [selectedTaskId, setSelectedTaskId] = useState<string>(tasks[0]?.id || "");
  const [batchText, setBatchText] = useState("");
  const [testResults, setTestResults] = useState<UnitTestResult[] | null>(null);
  const [bandwidthLimit, setBandwidthLimit] = useState<number>(isPro ? 0 : 12);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? tasks[0] ?? null,
    [tasks, selectedTaskId]
  );

  const sortedTasks = useMemo(() => {
    return [...tasks].sort((a, b) => {
      if (a.priority === "high" && b.priority !== "high") return -1;
      if (b.priority === "high" && a.priority !== "high") return 1;
      return b.createdAt - a.createdAt;
    });
  }, [tasks]);

  const sparklinePath = useMemo(() => {
    const data = speedHistory.length > 1 ? speedHistory : [0, 0, 0, 0];
    const max = Math.max(25, ...data);
    const w = 240;
    const h = 44;
    return data
      .map((v, i) => {
        const x = (i / Math.max(1, data.length - 1)) * w;
        const y = h - (v / max) * (h - 6) - 3;
        return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");
  }, [speedHistory]);

  const currentMbPerSec = speedHistory[speedHistory.length - 1] ?? 0;

  const handleBatchSubmit = () => {
    if (!isPro) {
      onOpenPaywall();
      return;
    }
    const urls = batchText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^https?:\/\//i.test(l));
    if (urls.length === 0) return;
    onEnqueueBatch(urls);
    setBatchText("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#edf2fa]">
            Fast Download Engine
          </h2>
          <p className="mt-1 text-sm text-[#9aa7bd]">
            Single-stream routing under 20 MB; multi-threaded range chunking with SHA-256 verification and smart folders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="recessed-well rounded-lg p-1 flex items-center gap-1">
            {THREAD_OPTIONS.map((t) => {
              const locked = t > 4 && !isPro;
              const active = threadPreset === t;
              return (
                <button
                  key={t}
                  onClick={() => {
                    if (locked) {
                      onOpenPaywall();
                      return;
                    }
                    onChangeThreadPreset(t);
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono-tech transition-colors whitespace-nowrap ${
                    active
                      ? "bg-[#1a2636] text-[#00e5ff] border border-[#00e5ff]/45"
                      : "text-[#9aa7bd] hover:text-white"
                  }`}
                >
                  {t}x{locked ? " Pro" : ""}
                </button>
              );
            })}
          </div>

          <button
            onClick={() => setTestResults(runChunkEngineUnitTests())}
            className="machined-button-secondary px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap"
          >
            <FlaskConical className="w-3.5 h-3.5 text-[#10f0a0]" />
            <span>Unit Tests</span>
          </button>
        </div>
      </div>

      {/* Live Throughput Sparkline + Queue Actions */}
      <HardSurfaceCard tilt={false} className="p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-5">
          <div>
            <div className="text-[11px] font-mono-tech text-[#69778f] flex items-center gap-1.5">
              <Zap className="w-3 h-3 text-[#00e5ff]" />
              <span>Aggregate Throughput</span>
            </div>
            <div className="mt-0.5 text-xl font-semibold font-mono-tech text-[#edf2fa]">
              {currentMbPerSec.toFixed(1)} MB/s
            </div>
          </div>

          <svg width="240" height="44" viewBox="0 0 240 44" className="hidden sm:block overflow-visible">
            <path
              d={sparklinePath}
              fill="none"
              stroke={threadPreset >= 16 ? "#ffaa00" : "#00e5ff"}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onStartAll}
            className="machined-button-secondary px-3 py-1.5 rounded-lg text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 text-[#10f0a0]" />
            <span>Start All</span>
          </button>
          <button
            onClick={onPauseAll}
            className="machined-button-secondary px-3 py-1.5 rounded-lg text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Pause className="w-3.5 h-3.5 text-[#ffaa00]" />
            <span>Pause All</span>
          </button>
          <button
            onClick={onClearCompleted}
            className="machined-button-secondary px-3 py-1.5 rounded-lg text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5 text-[#9aa7bd]" />
            <span>Clear Done</span>
          </button>
        </div>
      </HardSurfaceCard>

      {/* Live Chunk Engine Unit Test Runner Output */}
      {testResults && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-xl chassis-surface p-5"
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#1f2836]">
            <div className="flex items-center gap-2 text-sm font-medium text-[#edf2fa]">
              <CheckCircle2 className="w-4 h-4 text-[#10f0a0]" />
              <span>
                Prompt B Chunk Planner Verification ·{" "}
                {testResults.filter((r) => r.passed).length}/{testResults.length} Passed
              </span>
            </div>
            <button
              onClick={() => setTestResults(null)}
              className="text-xs text-[#9aa7bd] hover:text-white"
            >
              Dismiss
            </button>
          </div>
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {testResults.map((res) => (
              <div key={res.name} className="recessed-well rounded-lg p-3 text-xs">
                <div className={`font-medium ${res.passed ? "text-[#10f0a0]" : "text-[#ff3b5c]"}`}>
                  {res.passed ? "PASS" : "FAIL"} · {res.name}
                </div>
                <p className="mt-1 text-[#9aa7bd]">{res.detail}</p>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Main Split: Task Queue + Chunk Offset Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-3">
          {sortedTasks.length === 0 ? (
            <HardSurfaceCard tilt={false} className="p-8 text-center">
              <p className="text-sm text-[#9aa7bd]">No downloads in the queue yet.</p>
              <p className="mt-1 text-xs text-[#69778f]">
                Copy or probe any supported link (LinkedIn, YouTube, TikTok, Direct MP4) to enqueue a fast transfer.
              </p>
            </HardSurfaceCard>
          ) : (
            sortedTasks.map((task) => {
              const pct = task.totalBytes > 0 ? Math.min(100, (task.downloadedBytes / task.totalBytes) * 100) : 0;
              const isSelected = selectedTask?.id === task.id;
              const accentColor =
                task.status === "completed"
                  ? "bg-[#10f0a0]"
                  : task.status === "failed" || task.status === "retrying"
                    ? "bg-[#ffaa00]"
                    : task.status === "downloading"
                      ? "bg-[#00e5ff]"
                      : "bg-[#5c7291]";

              return (
                <HardSurfaceCard
                  key={task.id}
                  tilt={false}
                  glowColor={
                    task.status === "completed"
                      ? "emerald"
                      : task.status === "failed"
                        ? "crimson"
                        : task.status === "downloading"
                          ? "cyan"
                          : "none"
                  }
                  onClick={() => setSelectedTaskId(task.id)}
                  className={`p-4 transition-all ${
                    isSelected ? "ring-1 ring-[#00e5ff]/55" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono-tech text-[#9aa7bd]">
                        <span
                          className={
                            task.status === "completed"
                              ? "text-[#10f0a0]"
                              : task.status === "failed"
                                ? "text-[#ff3b5c]"
                                : task.status === "retrying"
                                  ? "text-[#ffaa00]"
                                  : task.status === "downloading"
                                    ? "text-[#00e5ff]"
                                    : "text-[#9aa7bd]"
                          }
                        >
                          {task.status.toUpperCase()}
                        </span>
                        <span>·</span>
                        <span>{task.strategy}</span>
                        <span>·</span>
                        <span>{task.threads}T</span>
                        {task.smartFolder && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 text-[#c5d0e1]">
                              <FolderOpen className="w-3 h-3" /> {task.smartFolder}
                            </span>
                          </>
                        )}
                        {task.priority === "high" && (
                          <>
                            <span>·</span>
                            <span className="text-[#ffaa00]">Priority</span>
                          </>
                        )}
                      </div>
                      <h3 className="mt-1 text-base font-medium text-[#edf2fa] truncate">
                        {task.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      {task.status !== "completed" && (
                        <button
                          onClick={() => onTogglePause(task.id)}
                          aria-label={task.status === "downloading" ? "Pause download" : "Resume download"}
                          className="p-2 rounded-lg machined-button-secondary text-[#edf2fa]"
                        >
                          {task.status === "downloading" ? (
                            <Pause className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      {task.status === "downloading" && (
                        <button
                          onClick={() => onSimulateDrop(task.id)}
                          title="Test network-drop exponential backoff recovery"
                          className="p-2 rounded-lg machined-button-secondary text-[#ffaa00]"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {task.status === "failed" && (
                        <button
                          onClick={() => onRetryTask(task.id)}
                          title="Retry download"
                          className="p-2 rounded-lg machined-button-secondary text-[#00e5ff]"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => onTogglePriority(task.id)}
                        title="Toggle priority"
                        className={`p-2 rounded-lg machined-button-secondary ${
                          task.priority === "high" ? "text-[#ffaa00]" : "text-[#9aa7bd]"
                        }`}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onRemoveTask(task.id)}
                        aria-label="Remove download"
                        className="p-2 rounded-lg machined-button-secondary text-[#9aa7bd] hover:text-[#ff3b5c]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Progress Rail */}
                  <div className="mt-3.5 h-2 rounded-full recessed-well overflow-hidden">
                    <motion.div
                      initial={false}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.2 }}
                      className={`h-full ${accentColor} ${
                        task.status === "downloading" ? "glow-line-cyan" : ""
                      }`}
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tech text-[#9aa7bd]">
                    <span>
                      {formatBytes(task.downloadedBytes)} / {formatBytes(task.totalBytes)} ({pct.toFixed(1)}%)
                    </span>
                    <div className="flex items-center gap-3">
                      {task.sha256Checksum && (
                        <span className="inline-flex items-center gap-1 text-[#10f0a0]">
                          <ShieldCheck className="w-3 h-3" />
                          SHA {task.sha256Checksum.slice(0, 8)}
                        </span>
                      )}
                      {task.wifiOnly && (
                        <span className="inline-flex items-center gap-1 text-[#69778f]">
                          <Wifi className="w-3 h-3" /> Wi-Fi
                        </span>
                      )}
                      <span>
                        {task.status === "downloading"
                          ? `${formatBytes(task.speedBytesPerSec)}/s · ETA ${formatDuration(task.etaSeconds)}`
                          : task.retryCount > 0
                            ? `Retries: ${task.retryCount}/3`
                            : task.formatLabel}
                      </span>
                    </div>
                  </div>

                  {task.errorMessage && (
                    <div className="mt-2.5 text-xs text-[#ffcf6e] rounded-lg bg-[#ffaa00]/10 border border-[#ffaa00]/30 px-3 py-2">
                      {task.errorCode ? `${task.errorCode}: ` : ""}
                      {task.errorMessage}
                    </div>
                  )}
                </HardSurfaceCard>
              );
            })
          )}
        </div>

        {/* Right Inspector: Stored Chunk Offsets & Batch Queue */}
        <div className="lg:col-span-5 space-y-4">
          {selectedTask && (
            <HardSurfaceCard tilt={false} className="p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#edf2fa]">
                  Stored Chunk Offset Map
                </h3>
                <span className="text-xs font-mono-tech text-[#00e5ff]">
                  {selectedTask.chunks.length} segment{selectedTask.chunks.length === 1 ? "" : "s"}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#9aa7bd] truncate">
                {selectedTask.title}
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2 max-h-[280px] overflow-y-auto pr-1">
                {selectedTask.chunks.map((chunk) => {
                  const total = chunk.endByte - chunk.startByte + 1;
                  const pct = Math.min(100, (chunk.downloadedBytes / total) * 100);
                  return (
                    <div key={chunk.index} className="recessed-well rounded-lg p-2.5">
                      <div className="flex items-center justify-between text-[11px] font-mono-tech">
                        <span className="text-[#9aa7bd]">Part #{String(chunk.index + 1).padStart(2, "0")}</span>
                        <span
                          className={
                            chunk.status === "done"
                              ? "text-[#10f0a0]"
                              : chunk.status === "active"
                                ? "text-[#00e5ff]"
                                : chunk.status === "error"
                                  ? "text-[#ff3b5c]"
                                  : "text-[#69778f]"
                          }
                        >
                          {pct.toFixed(0)}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full bg-[#151c27] overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full transition-all duration-150 ${
                            chunk.status === "done"
                              ? "bg-[#10f0a0]"
                              : chunk.status === "active"
                                ? "bg-[#00e5ff]"
                                : chunk.status === "error"
                                  ? "bg-[#ff3b5c]"
                                  : "bg-[#4f627e]"
                          }`}
                        />
                      </div>
                      <div className="mt-1 text-[10px] font-mono-tech text-[#69778f] truncate">
                        {formatBytes(chunk.startByte)}–{formatBytes(chunk.endByte)}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 pt-4 border-t border-[#1f2836]">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#9aa7bd]">Bandwidth Limiter</span>
                  <span className="font-mono-tech text-[#edf2fa]">
                    {bandwidthLimit === 0 ? "Unlimited" : `${bandwidthLimit} MB/s`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  step={2}
                  value={bandwidthLimit}
                  onChange={(e) => {
                    if (!isPro) {
                      onOpenPaywall();
                      return;
                    }
                    setBandwidthLimit(Number(e.target.value));
                  }}
                  className="mt-2 w-full accent-[#00e5ff]"
                />
                {!isPro && (
                  <p className="mt-1 text-[11px] text-[#69778f]">
                    Adjusting bandwidth caps requires ChronicTube Pro.
                  </p>
                )}
              </div>
            </HardSurfaceCard>
          )}

          <HardSurfaceCard tilt={false} className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#edf2fa]">Batch URL Queue</h3>
              <span className="text-[11px] font-mono-tech text-[#ffaa00]">
                {isPro ? "Unlocked" : "Pro Tier"}
              </span>
            </div>
            <textarea
              value={batchText}
              onChange={(e) => setBatchText(e.target.value)}
              rows={3}
              placeholder={"https://www.linkedin.com/posts/...\nhttps://youtu.be/..."}
              className="mt-3 w-full recessed-well rounded-lg px-3 py-2 text-xs font-mono-tech text-[#edf2fa] placeholder:text-[#4e5d75] focus:outline-none focus:ring-1 focus:ring-[#00e5ff]/60 resize-none"
            />
            <button
              onClick={handleBatchSubmit}
              className="mt-3 w-full machined-button-secondary py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 text-[#00e5ff]" />
              <span>{isPro ? "Parse & Enqueue URLs" : "Unlock Batch Parsing (Pro)"}</span>
            </button>
          </HardSurfaceCard>
        </div>
      </div>
    </div>
  );
}
