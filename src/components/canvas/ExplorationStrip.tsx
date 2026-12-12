"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Component, Dices, Layers, RefreshCw, RotateCcw, Sparkles } from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import { DomNodeRenderer } from "./DomNodeRenderer";
import { ensureGoogleFontsLoaded } from "@/lib/google-fonts";
import type { DesignDocument, PageDefinition } from "@/types/document";

const OPTION_LETTERS = ["Option A", "Option B", "Option C", "Option D"];
const DESKTOP_PREVIEW_WIDTH = 1040;
const CARD_PREVIEW_WIDTH = 476;
const PREVIEW_SCALE = CARD_PREVIEW_WIDTH / DESKTOP_PREVIEW_WIDTH;

interface ScaledVariationPreviewProps {
  nodeId: string;
  doc: DesignDocument;
  page?: PageDefinition;
}

function isCompactComponentNode(node: DesignDocument["nodes"][string] | undefined): boolean {
  if (!node) return false;
  if (node.sizing.widthMode === "hug") return true;
  if (node.sizing.widthMode === "fixed" && (node.sizing.width ?? 1000) <= 460) return true;
  if (node.sizing.maxWidth !== undefined && node.sizing.maxWidth <= 460) return true;
  return false;
}

const ScaledVariationPreview: React.FC<ScaledVariationPreviewProps> = ({
  nodeId,
  doc,
  page,
}) => {
  const innerRef = useRef<HTMLDivElement | null>(null);
  const rootNode = doc.nodes[nodeId];
  const isCompact = isCompactComponentNode(rootNode);
  const [scaledHeight, setScaledHeight] = useState(240);

  useLayoutEffect(() => {
    if (isCompact) return;
    const el = innerRef.current;
    if (!el) return;

    let rafId: number | null = null;

    const measure = () => {
      const naturalH = Math.max(el.offsetHeight, el.scrollHeight) || 400;
      const nextH = Math.max(180, Math.ceil(naturalH * PREVIEW_SCALE));
      setScaledHeight((prev) => (prev === nextH ? prev : nextH));
    };

    measure();
    rafId = requestAnimationFrame(measure);

    const ro = new ResizeObserver(() => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measure);
    });
    ro.observe(el);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [doc, nodeId, isCompact]);

  // Compact widgets (buttons, badges, inputs, toggles, toasts): render at crisp 1:1 native scale!
  // Note: pointer-events stay active (DomNodeRenderer is readOnly) so interactive FX & motion springs work live on hover!
  if (isCompact) {
    return (
      <div
        className="studio-doc-root relative mx-auto flex min-h-[172px] w-full items-center justify-center overflow-hidden rounded-xl border border-slate-900/10 bg-white p-7 select-none"
        style={{
          backgroundImage:
            "radial-gradient(rgba(15, 23, 42, 0.08) 1px, transparent 1px)",
          backgroundSize: "14px 14px",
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
    );
  }

  return (
    <div
      className="studio-doc-root relative mx-auto overflow-hidden rounded-xl border border-slate-900/10 bg-white select-none"
      style={{
        width: `${CARD_PREVIEW_WIDTH}px`,
        height: `${scaledHeight}px`,
      }}
    >
      <div
        ref={innerRef}
        className="select-none"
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

export interface ExplorationStripProps {
  filterSpace?: "pages" | "components";
  layout?: "row" | "stack";
}

export const ExplorationStrip: React.FC<ExplorationStripProps> = ({
  filterSpace,
  layout = "row",
}) => {
  const doc = useStudioStore((s) => s.doc);
  const isAiGenerating = useStudioStore((s) => s.isAiGenerating);
  const pickExplorationWinner = useStudioStore((s) => s.pickExplorationWinner);
  const keepAllExplorationOptions = useStudioStore((s) => s.keepAllExplorationOptions);
  const revertExploration = useStudioStore((s) => s.revertExploration);
  const setPendingAiPrompt = useStudioStore((s) => s.setPendingAiPrompt);

  const activeExplorations = doc.explorations.filter((e) => {
    if (e.status !== "active") return false;
    if (!filterSpace) return true;
    const expSpace =
      e.targetSpace === "build-component" || e.targetSpace === "edit-component"
        ? "components"
        : "pages";
    return expSpace === filterSpace;
  });

  // Load any custom Google Fonts authored by AI inside active exploration nodes
  useEffect(() => {
    if (activeExplorations.length === 0) return;
    const families = new Set<string>();
    const collect = (nodeId: string, seen = new Set<string>()) => {
      if (seen.has(nodeId)) return;
      seen.add(nodeId);
      const node = doc.nodes[nodeId];
      if (!node) return;
      if (node.text?.style.fontFamily) {
        families.add(node.text.style.fontFamily);
      }
      for (const childId of node.children) {
        collect(childId, seen);
      }
    };
    for (const exp of activeExplorations) {
      for (const opt of exp.options) {
        collect(opt.rootNodeId);
      }
    }
    if (families.size > 0) {
      ensureGoogleFontsLoaded(Array.from(families));
    }
  }, [activeExplorations, doc.nodes]);

  if (activeExplorations.length === 0) return null;

  return (
    <div className="mb-14 flex flex-col gap-6">
      {activeExplorations.map((exp) => {
        const isComponentTarget =
          exp.targetSpace === "build-component" || exp.targetSpace === "edit-component";
        const targetPage =
          doc.pages.find((p) => p.id === exp.targetPageId) ?? doc.pages[0];

        return (
          <section
            key={exp.id}
            data-exploration-strip={exp.id}
            className={`rounded-2xl border bg-white/95 p-5 shadow-[0_18px_50px_rgba(15,23,42,0.10)] backdrop-blur-xl ${
              isComponentTarget ? "border-purple-500/25" : "border-slate-900/12"
            } ${layout === "stack" ? "w-full max-w-[1120px] mx-auto" : ""}`}
            style={layout === "row" ? { width: "fit-content" } : undefined}
          >
            {/* Strip Header */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-4 border-b border-slate-900/10 pb-3.5">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-lg ring-1 ${
                    isComponentTarget
                      ? "bg-purple-50 text-purple-600 ring-purple-200"
                      : "bg-indigo-50 text-indigo-600 ring-indigo-200"
                  }`}
                >
                  {isComponentTarget ? (
                    <Component className="h-3.5 w-3.5" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                </div>
                <div className="flex flex-col">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold tracking-wide text-slate-900 uppercase">
                      AI Art-Direction Exploration
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums ${
                        isComponentTarget
                          ? "border border-purple-200 bg-purple-50 text-purple-700"
                          : "border border-indigo-200 bg-indigo-50 text-indigo-700"
                      }`}
                    >
                      {exp.options.length} Variations
                    </span>
                    {isComponentTarget ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] font-medium text-purple-700">
                        <span className="h-1.5 w-1.5 rounded-full bg-purple-600" />
                        Target: New Component
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700">
                        <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
                        Target: Page · {targetPage?.name ?? "Home"}
                      </span>
                    )}
                    {exp.seedCode && (
                      <span
                        title={`Random creative seed ${exp.seed ?? ""} — click Re-roll for 3 brand-new directions`}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-900/10 bg-[#f5f6f9] px-2 py-0.5 font-mono text-[10px] font-medium text-slate-600"
                      >
                        <Dices className="h-2.5 w-2.5 text-slate-500" />
                        {exp.seedCode}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 max-w-[780px] truncate text-[12px] text-slate-600">
                    “{exp.prompt}”
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isAiGenerating}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => {
                    const promptToReroll = exp.prompt;
                    revertExploration(exp.id);
                    setPendingAiPrompt(promptToReroll);
                  }}
                  title="Spin a new random seed and generate 3 completely fresh directions"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-900/12 bg-[#f5f6f9] px-3 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-purple-300 hover:bg-purple-50 hover:text-purple-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Dices className="h-3.5 w-3.5" />
                  Re-roll Seed
                </button>
                {!isComponentTarget && (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => keepAllExplorationOptions(exp.id)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-900/12 bg-[#f5f6f9] px-3 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-slate-900/20 hover:bg-slate-200/70 hover:text-slate-900"
                  >
                    <Layers className="h-3.5 w-3.5 text-slate-500" />
                    Keep All
                  </button>
                )}
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => revertExploration(exp.id)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-900/12 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Revert
                </button>
              </div>
            </div>

            {/* Side-by-Side (Canvas) or Clean Wrapping Grid (Components Space) */}
            <div
              className={
                layout === "stack"
                  ? "flex flex-wrap items-start justify-center gap-5"
                  : "flex items-start gap-5"
              }
            >
              {exp.options.map((opt, idx) => {
                const optionBadge = OPTION_LETTERS[idx] ?? `Option ${idx + 1}`;
                const rootNode = doc.nodes[opt.rootNodeId];
                const hasRoot = Boolean(rootNode);
                const isCompact = isCompactComponentNode(rootNode);

                return (
                  <div
                    key={opt.id}
                    className={`group flex shrink-0 flex-col overflow-hidden rounded-2xl border border-slate-900/12 bg-white shadow-[0_14px_38px_rgba(15,23,42,0.10)] transition-all ${
                      isCompact ? "w-[344px]" : "w-[500px]"
                    } ${
                      isComponentTarget
                        ? "hover:border-purple-500/45 hover:shadow-[0_18px_46px_rgba(147,51,234,0.12)]"
                        : "hover:border-indigo-500/45 hover:shadow-[0_18px_46px_rgba(79,70,229,0.12)]"
                    }`}
                  >
                    {/* Option Header with immediate 1-click Pick Winner / Save Component */}
                    <div className="flex items-center justify-between gap-2 border-b border-slate-900/8 bg-[#f5f6f9]/85 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap ${
                              isComponentTarget
                                ? "bg-purple-100 text-purple-700"
                                : "bg-indigo-100 text-indigo-700"
                            }`}
                          >
                            {optionBadge}
                          </span>
                          <span className="truncate text-[12px] font-semibold text-slate-900">
                            {opt.label}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          {opt.subtitle}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isAiGenerating}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => {
                            const letter = ["A", "B", "C"][idx] ?? String(idx + 1);
                            setPendingAiPrompt(
                              `Remake Option ${letter} cleanly while keeping the other options unchanged`
                            );
                          }}
                          title={`Regenerate ONLY ${optionBadge} without changing the other options`}
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-slate-900/12 bg-white text-slate-500 transition-colors hover:border-purple-300 hover:bg-purple-50 hover:text-purple-700 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => pickExplorationWinner(exp.id, opt.id)}
                          className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[11px] font-semibold text-white transition-all active:scale-[0.98] ${
                            isComponentTarget
                              ? "bg-[#9333ea] shadow-[0_4px_14px_rgba(147,51,234,0.28)] hover:bg-[#7e22ce]"
                              : "bg-[#4f46e5] shadow-[0_4px_14px_rgba(79,70,229,0.28)] hover:bg-[#4338ca]"
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          {exp.replaceComponentId
                            ? "Apply to Component"
                            : isComponentTarget
                              ? "Approve Component"
                              : "Approve & Add to Page"}
                        </button>
                      </div>
                    </div>

                    {/* Desktop-Proportioned Live DOM Preview (1040px scaled cleanly to 476px, zero scrollbars) */}
                    <div className="bg-[#f5f6f9] p-[11px]">
                      {hasRoot ? (
                        <ScaledVariationPreview
                          nodeId={opt.rootNodeId}
                          doc={doc}
                          page={targetPage}
                        />
                      ) : (
                        <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-900/12 bg-white text-[11px] text-slate-500">
                          Preview node unavailable
                        </div>
                      )}
                    </div>

                    {/* Card Footer with Rationale */}
                    <div className="flex items-center justify-between gap-3 border-t border-slate-900/8 bg-[#f8f9fb] px-3.5 py-2.5">
                      <p className="line-clamp-2 text-[11px] leading-snug text-slate-600">
                        {opt.rationale}
                      </p>
                      <span className="shrink-0 font-mono text-[9px] tracking-wider text-slate-400 uppercase">
                        {isCompact ? "1:1 · Auto Layout" : "1040px · Auto Layout"}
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
