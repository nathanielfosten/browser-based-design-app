"use client";

import React, { useLayoutEffect, useRef, useState } from "react";
import { Check, Layers, RotateCcw, Sparkles } from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import { DomNodeRenderer } from "./DomNodeRenderer";
import type { DesignDocument, PageDefinition } from "@/types/document";

const OPTION_LETTERS = ["Option A", "Option B", "Option C", "Option D"];
const DESKTOP_PREVIEW_WIDTH = 1080;
const CARD_PREVIEW_WIDTH = 492;
const PREVIEW_SCALE = CARD_PREVIEW_WIDTH / DESKTOP_PREVIEW_WIDTH;

interface ScaledVariationPreviewProps {
  nodeId: string;
  doc: DesignDocument;
  page?: PageDefinition;
}

const ScaledVariationPreview: React.FC<ScaledVariationPreviewProps> = ({
  nodeId,
  doc,
  page,
}) => {
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [scaledHeight, setScaledHeight] = useState(280);

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const measure = () => {
      const naturalH = el.scrollHeight || 560;
      setScaledHeight(Math.max(180, Math.min(460, Math.ceil(naturalH * PREVIEW_SCALE))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [doc, nodeId]);

  return (
    <div
      className="studio-doc-root relative w-full overflow-x-hidden overflow-y-auto rounded-lg border border-white/[0.06] bg-[#0b0c10]"
      style={{ height: `${scaledHeight}px` }}
    >
      <div
        ref={innerRef}
        style={{
          width: `${DESKTOP_PREVIEW_WIDTH}px`,
          transform: `scale(${PREVIEW_SCALE})`,
          transformOrigin: "top left",
        }}
      >
        <DomNodeRenderer
          nodeId={nodeId}
          doc={doc}
          page={page}
          breakpoint="desktop"
          readOnly={true}
        />
      </div>
    </div>
  );
};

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

            {/* Side-by-Side Desktop-Proportioned Variation Cards */}
            <div className="flex items-start gap-5">
              {exp.options.map((opt, idx) => {
                const optionBadge = OPTION_LETTERS[idx] ?? `Option ${idx + 1}`;
                const hasRoot = Boolean(doc.nodes[opt.rootNodeId]);

                return (
                  <div
                    key={opt.id}
                    className="group flex w-[516px] shrink-0 flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#161922] transition-all hover:border-[#5e72ff]/45 hover:shadow-[0_0_0_1px_rgba(94,114,255,0.22)]"
                  >
                    {/* Option Header with immediate 1-click Pick Winner */}
                    <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] bg-[#181b23]/90 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-[#5e72ff]/18 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#a5b4fc] whitespace-nowrap">
                            {optionBadge}
                          </span>
                          <span className="truncate text-[12px] font-semibold text-[#f2f4f8]">
                            {opt.label}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-[#9aa2b1]">
                          {opt.subtitle}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => pickExplorationWinner(exp.id, opt.id)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[#5e72ff] px-3 py-1.5 text-[11px] font-semibold text-white shadow-[0_4px_14px_rgba(94,114,255,0.35)] transition-all hover:bg-[#4e62f5] active:scale-[0.98]"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Pick Winner
                      </button>
                    </div>

                    {/* Desktop-Proportioned Live DOM Preview (1080px scaled cleanly to 492px) */}
                    <div className="p-3 bg-[#0b0c10]">
                      {hasRoot ? (
                        <ScaledVariationPreview
                          nodeId={opt.rootNodeId}
                          doc={doc}
                          page={targetPage}
                        />
                      ) : (
                        <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-white/[0.08] text-[11px] text-[#666e7e]">
                          Preview node unavailable
                        </div>
                      )}
                    </div>

                    {/* Card Footer with Rationale */}
                    <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] bg-[#141720] px-3.5 py-2">
                      <p className="line-clamp-2 text-[11px] leading-snug text-[#9aa2b1]">
                        {opt.rationale}
                      </p>
                      <span className="shrink-0 font-mono text-[9px] uppercase tracking-wider text-[#666e7e]">
                        1080px · Auto Layout
                      </span>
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
