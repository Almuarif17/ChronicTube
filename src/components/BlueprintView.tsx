import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { DEV_PHASES, PROMPT_LIBRARY, SPEED_PLAN_ROWS } from "../lib/blueprintData";
import { HardSurfaceCard } from "./HardSurfaceCard";

export function BlueprintView() {
  const [activeTab, setActiveTab] = useState<"speed" | "phases" | "prompts">("prompts");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Fallback ignored if clipboard permissions restricted
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#edf2fa]">
            v2 Engineering Blueprint
          </h2>
          <p className="mt-1 text-sm text-[#9aa7bd]">
            Speed plan optimizations, 5-phase roadmap, and copyable AI Studio prompts A–D from the process note.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg recessed-well">
          {(
            [
              { id: "prompts", label: "Prompts A–D" },
              { id: "speed", label: "Speed Plan" },
              { id: "phases", label: "Workflow Phases" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === t.id
                  ? "bg-[#1b2434] text-[#edf2fa] border border-[#2d3c54]"
                  : "text-[#9aa7bd] hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "prompts" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {PROMPT_LIBRARY.map((prompt) => (
            <HardSurfaceCard key={prompt.id} tilt={false} className="p-5 flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-mono-tech text-[#00e5ff]">{prompt.label}</div>
                  <h3 className="mt-0.5 text-base font-semibold text-[#edf2fa]">
                    {prompt.title}
                  </h3>
                </div>
                <button
                  onClick={() => copyText(prompt.id, prompt.content)}
                  className="machined-button-secondary px-3 py-1.5 rounded-lg text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  {copiedId === prompt.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#10f0a0]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="mt-3 recessed-well rounded-lg p-3.5 text-[11px] font-mono-tech text-[#c5d0e1] whitespace-pre-wrap leading-relaxed flex-1 overflow-x-auto">
                {prompt.content}
              </pre>
            </HardSurfaceCard>
          ))}
        </div>
      )}

      {activeTab === "speed" && (
        <HardSurfaceCard tilt={false} className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0a0e15] text-[#69778f] border-b border-[#1f2836]">
                <tr>
                  <th className="px-5 py-3 font-medium">Stage</th>
                  <th className="px-5 py-3 font-medium">Bottleneck</th>
                  <th className="px-5 py-3 font-medium">v2 Optimization</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#18202c]">
                {SPEED_PLAN_ROWS.map((row) => (
                  <tr key={row.stage} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3.5 font-mono-tech text-[#00e5ff] whitespace-nowrap">
                      {row.stage}
                    </td>
                    <td className="px-5 py-3.5 text-[#edf2fa]">{row.problem}</td>
                    <td className="px-5 py-3.5 text-[#c5d0e1]">{row.optimization}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </HardSurfaceCard>
      )}

      {activeTab === "phases" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {DEV_PHASES.map((p) => (
            <HardSurfaceCard key={p.phase} tilt={false} className="p-5">
              <div className="flex items-center justify-between text-xs font-mono-tech">
                <span className="text-[#00e5ff]">{p.phase}</span>
                <span className="text-[#69778f]">{p.days}</span>
              </div>
              <h3 className="mt-2 text-base font-semibold text-[#edf2fa]">{p.title}</h3>
              <p className="mt-1.5 text-xs text-[#9aa7bd] leading-relaxed">{p.detail}</p>
            </HardSurfaceCard>
          ))}
        </div>
      )}
    </div>
  );
}
