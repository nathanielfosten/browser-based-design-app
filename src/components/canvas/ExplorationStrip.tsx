"use client";

import React from "react";
import { Check, Layers, RotateCcw, Sparkles } from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import { DomNodeRenderer } from "./DomNodeRenderer";

const OPTION_LETTERS = ["Option A", "Option B", "Option C", "Option D"];

export const ExplorationStrip: React.FC = () => {
  const doc = useStudioStore((s) => s.doc);
  const pickExplorationWinner = useStudioStore((s) => s.pickExplorationWinner);
  const keepAllExplorationOptions = useStudioStore((s) => s.keepAllExplorationOptions);
  const revertExploration = useStudioStore((s) => s.revertExploration);

  const activeExplorations = doc.explorations.filter((e) => e.status === "active");
  if (activeExplorations.length === 0) return null;

  return (
    <div
      className="mb-14 flex flex-col gap-6"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {activeExplorations.map((exp) => {
        const targetPage =
          doc.pages.find((p) => p.id === exp.targetPageId) ?? doc.pages[0];

        return (
          <section
            key={exp.id}
            className="rounded-2xl border border-white/[0.08] bg-[#12141a]/95 p-5 shadow-[0_28px_90px_rgba(0,0,0,0.68)] backdrop-blur-xl"
            style={{ width: "fit-content" }}
          >
            {/* Strip Header */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-3.5">
              <div className="flex items-center gap-3">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#5e72ff]/15 text-[#818cf8] ring-1 ring-[#5e72ff]/30">
                  <Sparkles className="h-3.5 w-3.5" />
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold tracking-wide text-[#f2f4f8] uppercase">
                      AI Art-Direction Exploration
                    </span>
                    <span className="rounded-full bg-[#5e72ff]/15 px-2 py-0.5 font-mono text-[10px] font-medium text-[#a5b4fc] tabular-nums">
                      {exp.options.length} Variations
                    </span>
                    {targetPage && (
                      <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] text-[#9aa2b1]">
                        Target: {targetPage.name}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 max-w-[780px] truncate text-[12px] text-[#9aa2b1]">
                    “{exp.prompt}”
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => keepAllExplorationOptions(exp.id)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#181b23] px-3 py-1.5 text-[11px] font-medium text-[#f2f4f8] transition-colors hover:border-white/[0.16] hover:bg-[#202430]"
                >
                  <Layers className="h-3.5 w-3.5 text-[#9aa2b1]" />
                  Keep All
                </button>
                <button
                  type="button"
                  onClick={() => revertExploration(exp.id)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.08] bg-transparent px-3 py-1.5 text-[11px] font-medium text-[#9aa2b1] transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Revert
                </button>
              </div>
            </div>

            {/* Side-by-Side Variation Cards */}
            <div className="flex items-stretch gap-5">
              {exp.options.map((opt, idx) => {
                const optionBadge = OPTION_LETTERS[idx] ?? `Option ${idx + 1}`;
                const hasRoot = Boolean(doc.nodes[opt.rootNodeId]);

                return (
                  <div
                    key={opt.id}
                    className="group flex w-[440px] shrink-0 flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#161922] transition-all hover:border-[#5e72ff]/45 hover:shadow-[0_0_0_1px_rgba(94,114,255,0.22)]"
                  >
                    {/* Option Header */}
                    <div className="flex items-start justify-between gap-2 border-b border-white/[0.06] bg-[#181b23]/80 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-[#5e72ff]/18 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#a5b4fc]">
                            {optionBadge}
                          </span>
                          <span className="truncate text-[12px] font-semibold text-[#f2f4f8]">
                            {opt.label}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-[11px] text-[#9aa2b1]">
                          {opt.subtitle}
                        </p>
                      </div>
                      <span
                        className="shrink-0 rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[10px] font-medium text-[#9aa2b1]"
                        title={opt.rationale}
                      >
                        Direction {idx + 1}
                      </span>
                    </div>

                    {/* Live Rendered DOM Preview */}
                    <div className="studio-doc-root relative flex-1 overflow-hidden bg-[#0b0c10] p-3">
                      {hasRoot ? (
                        <div className="w-full overflow-hidden rounded-lg border border-white/[0.06]">
                          <DomNodeRenderer
                            nodeId={opt.rootNodeId}
                            doc={doc}
                            page={targetPage}
                            breakpoint="desktop"
                            readOnly={true}
                          />
                        </div>
                      ) : (
                        <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-white/[0.08] text-[11px] text-[#666e7e]">
                          Preview node unavailable
                        </div>
                      )}
                    </div>

                    {/* Card Footer with Rationale & Pick Winner CTA */}
                    <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] bg-[#141720] px-3.5 py-2.5">
                      <p className="line-clamp-2 text-[11px] leading-snug text-[#9aa2b1]">
                        {opt.rationale}
                      </p>
                      <button
                        type="button"
                        onClick={() => pickExplorationWinner(exp.id, opt.id)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[#5e72ff] px-3 py-1.5 text-[11px] font-semibold text-white shadow-[0_4px_14px_rgba(94,114,255,0.35)] transition-all hover:bg-[#4e62f5] active:scale-[0.98]"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Pick Winner
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
};
