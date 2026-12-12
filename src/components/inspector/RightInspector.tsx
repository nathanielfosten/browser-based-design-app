"use client";

import React, { useMemo, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowRight,
  Component,
  ExternalLink,
  Grid2x2,
  Italic,
  Layers,
  LayoutList,
  Link2,
  Lock,
  MousePointerClick,
  Pin,
  Plus,
  RotateCcw,
  Sparkles,
  Unlink,
  Unlock,
  Workflow,
  WrapText,
} from "lucide-react";
import type {
  InteractiveState,
  OpenTypeFeatures,
  SceneNode,
  SizingMode,
  StyleProps,
  TextStyleSpec,
  VariableAxes,
} from "@/types/document";
import { useStudioStore } from "@/store/studio-store";
import {
  hasBreakpointOverride,
  resolveNodeForBreakpoint,
} from "@/lib/breakpoint-resolver";
import {
  extractCssVarName,
  resolveTextStyle,
  resolveTokenDisplayValue,
} from "@/lib/css-compiler";
import { getComponentVariantRootId } from "@/lib/component-resolver";
import { ensureGoogleFontLoaded } from "@/lib/google-fonts";
import { TokenColorPicker } from "@/components/inspector/TokenColorPicker";
import { FontExplorer } from "@/components/inspector/FontExplorer";

export interface RightInspectorProps {
  vectorDialsSlot?: React.ReactNode;
  prototypeDialsSlot?: React.ReactNode;
}

const INTERACTIVE_STATES: Array<{
  id: InteractiveState;
  label: string;
  color: string;
}> = [
  { id: "default", label: "Default", color: "#5e72ff" },
  { id: "hover", label: ":hover", color: "#38bdf8" },
  { id: "active", label: ":active", color: "#a855f7" },
  { id: "focus", label: ":focus", color: "#22c55e" },
];

const ALIGN_MATRIX_ROWS: Array<"start" | "center" | "end"> = ["start", "center", "end"];
const ALIGN_MATRIX_COLS: Array<"start" | "center" | "end"> = ["start", "center", "end"];

function SectionHeader({
  title,
  badge,
  action,
}: {
  title: string;
  badge?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#9aa2b1]">
          {title}
        </span>
        {badge}
      </div>
      {action}
    </div>
  );
}

function parsePxNumber(val: string | undefined): number {
  if (!val) return 0;
  const n = parseFloat(val);
  return Number.isFinite(n) ? n : 0;
}

export function RightInspector({
  vectorDialsSlot,
  prototypeDialsSlot,
}: RightInspectorProps) {
  const doc = useStudioStore((s) => s.doc);
  const activeSpace = useStudioStore((s) => s.activeSpace);
  const activePageId = useStudioStore((s) => s.activePageId);
  const activeBreakpoint = useStudioStore((s) => s.activeBreakpoint);
  const activeInteractiveState = useStudioStore((s) => s.activeInteractiveState);
  const selectedNodeIds = useStudioStore((s) => s.selectedNodeIds);
  const rightTab = useStudioStore((s) => s.rightTab);

  const setRightTab = useStudioStore((s) => s.setRightTab);
  const setActiveSpace = useStudioStore((s) => s.setActiveSpace);
  const setActiveComponentId = useStudioStore((s) => s.setActiveComponentId);
  const setSelectedNodeIds = useStudioStore((s) => s.setSelectedNodeIds);
  const setActiveInteractiveState = useStudioStore((s) => s.setActiveInteractiveState);

  const updateNode = useStudioStore((s) => s.updateNode);
  const updateNodeForBreakpoint = useStudioStore((s) => s.updateNodeForBreakpoint);
  const resetBreakpointOverride = useStudioStore((s) => s.resetBreakpointOverride);
  const updateNodeStyle = useStudioStore((s) => s.updateNodeStyle);
  const updateNodeText = useStudioStore((s) => s.updateNodeText);
  const toggleAbsolutePosition = useStudioStore((s) => s.toggleAbsolutePosition);
  const wrapSelectionInStack = useStudioStore((s) => s.wrapSelectionInStack);
  const deleteSelected = useStudioStore((s) => s.deleteSelected);

  const createComponentFromNode = useStudioStore((s) => s.createComponentFromNode);
  const updateInstanceVariant = useStudioStore((s) => s.updateInstanceVariant);
  const updateInstanceProp = useStudioStore((s) => s.updateInstanceProp);
  const resetInstanceOverrides = useStudioStore((s) => s.resetInstanceOverrides);
  const detachInstance = useStudioStore((s) => s.detachInstance);
  const addNodeToInstanceSlot = useStudioStore((s) => s.addNodeToInstanceSlot);

  const updateColorToken = useStudioStore((s) => s.updateColorToken);
  const updateSpacingToken = useStudioStore((s) => s.updateSpacingToken);
  const updateRadiusToken = useStudioStore((s) => s.updateRadiusToken);
  const updateTypographyToken = useStudioStore((s) => s.updateTypographyToken);
  const showToast = useStudioStore((s) => s.showToast);

  const [splitPadding, setSplitPadding] = useState(false);

  const activePage = useMemo(
    () => doc.pages.find((p) => p.id === activePageId) ?? doc.pages[0],
    [doc.pages, activePageId]
  );

  const selectedNodes = useMemo(
    () =>
      selectedNodeIds
        .map((id) => doc.nodes[id])
        .filter((n): n is SceneNode => Boolean(n)),
    [selectedNodeIds, doc.nodes]
  );

  const baseNode = selectedNodes.length === 1 ? selectedNodes[0] : null;

  const resolvedNode = useMemo(() => {
    if (!baseNode) return null;
    if (activeSpace !== "pages") return baseNode;
    return resolveNodeForBreakpoint(baseNode, activePage, activeBreakpoint);
  }, [baseNode, activeSpace, activePage, activeBreakpoint]);

  const hasOverrideOnActiveBp = useMemo(() => {
    if (!baseNode || activeSpace !== "pages") return false;
    return hasBreakpointOverride(baseNode.id, activePage, activeBreakpoint);
  }, [baseNode, activeSpace, activePage, activeBreakpoint]);

  const allSelectedAreVectors =
    selectedNodes.length > 1 && selectedNodes.every((n) => n.type === "vector");

  const effectiveStyles: StyleProps = useMemo(() => {
    if (!resolvedNode) return {};
    if (activeInteractiveState !== "default") {
      return {
        ...resolvedNode.styles,
        ...(resolvedNode.stateStyles?.[activeInteractiveState] ?? {}),
      };
    }
    return resolvedNode.styles;
  }, [resolvedNode, activeInteractiveState]);

  const hasStateStylesForActiveState = Boolean(
    baseNode &&
      activeInteractiveState !== "default" &&
      baseNode.stateStyles?.[activeInteractiveState] &&
      Object.keys(baseNode.stateStyles[activeInteractiveState] ?? {}).length > 0
  );

  const handleStylePatch = (patch: Partial<StyleProps>) => {
    if (!baseNode) return;
    updateNodeStyle(baseNode.id, patch, activeInteractiveState);
  };

  const handleClearInteractiveState = () => {
    if (!baseNode || activeInteractiveState === "default") return;
    const nextStateStyles = { ...(baseNode.stateStyles ?? {}) };
    delete nextStateStyles[activeInteractiveState];
    updateNode(baseNode.id, { stateStyles: nextStateStyles }, true);
    showToast(`Cleared :${activeInteractiveState} overrides`);
  };

  const handleConvertContainer = (target: "stack" | "grid") => {
    if (!baseNode || !resolvedNode) return;
    if (baseNode.type === target) return;
    if (target === "grid") {
      const s = resolvedNode.stack;
      updateNode(baseNode.id, {
        type: "grid",
        grid: {
          columns: 2,
          gap: s?.gap ?? "var(--space-6)",
          paddingTop: s?.paddingTop ?? "0px",
          paddingRight: s?.paddingRight ?? "0px",
          paddingBottom: s?.paddingBottom ?? "0px",
          paddingLeft: s?.paddingLeft ?? "0px",
          align: s?.align === "baseline" ? "stretch" : s?.align ?? "stretch",
        },
        stack: undefined,
      });
    } else {
      const g = resolvedNode.grid;
      updateNode(baseNode.id, {
        type: "stack",
        stack: {
          direction: "col",
          gap: g?.gap ?? "var(--space-4)",
          paddingTop: g?.paddingTop ?? "0px",
          paddingRight: g?.paddingRight ?? "0px",
          paddingBottom: g?.paddingBottom ?? "0px",
          paddingLeft: g?.paddingLeft ?? "0px",
          align: g?.align ?? "stretch",
          justify: "start",
          wrap: false,
        },
        grid: undefined,
      });
    }
  };

  const handleUniformPadding = (val: string) => {
    if (!baseNode || !resolvedNode) return;
    if (resolvedNode.type === "stack") {
      updateNodeForBreakpoint(baseNode.id, {
        stack: {
          paddingTop: val,
          paddingRight: val,
          paddingBottom: val,
          paddingLeft: val,
        },
      });
    } else if (resolvedNode.type === "grid") {
      updateNodeForBreakpoint(baseNode.id, {
        grid: {
          paddingTop: val,
          paddingRight: val,
          paddingBottom: val,
          paddingLeft: val,
        },
      });
    }
  };

  const handleTextStylePatch = (patch: Partial<TextStyleSpec>) => {
    if (!baseNode) return;
    updateNodeText(baseNode.id, { style: patch });
  };

  const handleAddSlotChild = (
    instanceId: string,
    slotName: string,
    kind: "text" | "button"
  ) => {
    if (kind === "text") {
      addNodeToInstanceSlot(instanceId, slotName, {
        name: "Slot Note",
        type: "text",
        sizing: { widthMode: "fill", heightMode: "hug" },
        positioning: { mode: "flow" },
        styles: { color: "var(--color-text-muted)" },
        text: {
          content: "Custom slot content injected into this instance.",
          style: { typographyTokenId: "t-label", fontSize: 13 },
        },
      });
      showToast(`Added text into "${slotName}" slot`);
    } else {
      addNodeToInstanceSlot(instanceId, slotName, {
        name: "Slot Action",
        type: "stack",
        sizing: { widthMode: "hug", heightMode: "hug" },
        positioning: { mode: "flow" },
        stack: {
          direction: "row",
          gap: "8px",
          paddingTop: "8px",
          paddingRight: "14px",
          paddingBottom: "8px",
          paddingLeft: "14px",
          align: "center",
          justify: "center",
          wrap: false,
        },
        styles: {
          background: "var(--color-accent)",
          color: "var(--color-text)",
          borderRadius: "var(--radius-pill)",
          cursor: "pointer",
        },
      });
      showToast(`Added action chip into "${slotName}" slot`);
    }
  };

  const resolvedText = useMemo(() => {
    if (!resolvedNode || resolvedNode.type !== "text" || !resolvedNode.text) return null;
    return resolveTextStyle(resolvedNode.text.style, doc.tokens);
  }, [resolvedNode, doc.tokens]);

  const instanceComponent = useMemo(() => {
    if (!baseNode || baseNode.type !== "instance" || !baseNode.instance) return null;
    return doc.components[baseNode.instance.componentId] ?? null;
  }, [baseNode, doc.components]);

  return (
    <aside className="flex h-full w-[300px] shrink-0 flex-col border-l border-white/[0.08] bg-[#12141a] text-[#f2f4f8] select-none">
      {/* Top 3-Tab Bar */}
      <div className="flex h-10 shrink-0 items-center border-b border-white/[0.08] px-2">
        {(
          [
            { id: "design" as const, label: "Design" },
            { id: "prototype" as const, label: "Prototype" },
            { id: "tokens" as const, label: "Tokens" },
          ] as const
        ).map((tab) => {
          const active = rightTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRightTab(tab.id)}
              className={`relative flex h-full flex-1 items-center justify-center text-[11px] font-medium transition-colors ${
                active ? "text-[#f2f4f8]" : "text-[#666e7e] hover:text-[#9aa2b1]"
              }`}
            >
              {tab.label}
              {active && (
                <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-[#5e72ff]" />
              )}
            </button>
          );
        })}
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto">
        {/* ══════════════════════════════════════════════════════════════════ */}
        {/* DESIGN TAB                                                        */}
        {/* ══════════════════════════════════════════════════════════════════ */}
        {rightTab === "design" && (
          <>
            {/* Multi-Selection State */}
            {selectedNodes.length > 1 && (
              <div className="space-y-4 p-3">
                <div className="rounded-lg border border-white/[0.08] bg-[#181b23] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-[#f2f4f8]">
                      {selectedNodes.length} Layers Selected
                    </span>
                    <span className="rounded bg-[#5e72ff]/18 px-1.5 py-0.5 font-mono text-[9px] text-[#a5b4fc]">
                      MULTI
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#9aa2b1]">
                    Group layers into a CSS Flexbox Auto Layout container or run vector
                    booleans.
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => wrapSelectionInStack("row")}
                      className="flex items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#12141a] py-1.5 text-[11px] font-medium text-[#e5e9f2] hover:border-[#5e72ff]/60 hover:bg-[#5e72ff]/12"
                    >
                      <ArrowRight className="h-3 w-3 text-[#5e72ff]" />
                      Wrap Row
                    </button>
                    <button
                      type="button"
                      onClick={() => wrapSelectionInStack("col")}
                      className="flex items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#12141a] py-1.5 text-[11px] font-medium text-[#e5e9f2] hover:border-[#5e72ff]/60 hover:bg-[#5e72ff]/12"
                    >
                      <ArrowDown className="h-3 w-3 text-[#5e72ff]" />
                      Wrap Col
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={deleteSelected}
                    className="mt-2 w-full rounded-md border border-red-500/20 bg-red-500/10 py-1.5 text-[11px] font-medium text-red-300 hover:bg-red-500/20"
                  >
                    Delete Selected
                  </button>
                </div>

                {allSelectedAreVectors && vectorDialsSlot && (
                  <div className="border-t border-white/[0.08] pt-3">{vectorDialsSlot}</div>
                )}
              </div>
            )}

            {/* Empty Selection State */}
            {selectedNodes.length === 0 && (
              <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.08] bg-[#181b23]">
                  <MousePointerClick className="h-4 w-4 text-[#5e72ff]" />
                </div>
                <p className="text-[12px] font-medium text-[#e5e9f2]">
                  No layer selected
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-[#666e7e]">
                  Click any frame, text, vector, or component on the canvas to dial
                  Auto Layout, typography, tokens, and responsive overrides.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-1.5 text-[10px] text-[#9aa2b1]">
                  <span className="rounded border border-white/[0.08] bg-[#181b23] px-2 py-0.5 font-mono">
                    F Frame
                  </span>
                  <span className="rounded border border-white/[0.08] bg-[#181b23] px-2 py-0.5 font-mono">
                    T Text
                  </span>
                  <span className="rounded border border-white/[0.08] bg-[#181b23] px-2 py-0.5 font-mono">
                    P Pen
                  </span>
                </div>
              </div>
            )}

            {/* Single Selected Node Inspector */}
            {baseNode && resolvedNode && (
              <div className="divide-y divide-white/[0.08]">
                {/* ── 1. NODE HEADER ───────────────────────────────────────── */}
                <div className="space-y-2.5 p-3">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={baseNode.name}
                      onChange={(e) => updateNode(baseNode.id, { name: e.target.value }, false)}
                      className="h-7 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 text-[12px] font-semibold text-[#f2f4f8] outline-none hover:border-white/[0.08] hover:bg-[#181b23] focus:border-[#5e72ff] focus:bg-[#0b0c0f]"
                    />
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider ${
                        baseNode.type === "instance"
                          ? "bg-[#a855f7]/20 text-[#d8b4fe]"
                          : baseNode.type === "vector"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-[#181b23] text-[#9aa2b1]"
                      }`}
                    >
                      {baseNode.type}
                    </span>
                    <button
                      type="button"
                      title={baseNode.locked ? "Unlock layer" : "Lock layer"}
                      onClick={() => updateNode(baseNode.id, { locked: !baseNode.locked })}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-white/[0.06] bg-[#181b23] text-[#666e7e] hover:text-[#f2f4f8]"
                    >
                      {baseNode.locked ? (
                        <Lock className="h-3 w-3 text-[#f59e0b]" />
                      ) : (
                        <Unlock className="h-3 w-3" />
                      )}
                    </button>
                  </div>

                  {/* Active Breakpoint Badge + Reset Override + Create Component */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    {activeSpace === "pages" ? (
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium capitalize ${
                            activeBreakpoint === "desktop"
                              ? "border-white/[0.08] bg-[#181b23] text-[#9aa2b1]"
                              : "border-[#5e72ff]/40 bg-[#5e72ff]/12 text-[#a5b4fc]"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              activeBreakpoint === "desktop"
                                ? "bg-[#666e7e]"
                                : "bg-[#5e72ff]"
                            }`}
                          />
                          {activeBreakpoint}
                        </span>
                        {hasOverrideOnActiveBp && activeBreakpoint !== "desktop" && (
                          <button
                            type="button"
                            onClick={() =>
                              resetBreakpointOverride(baseNode.id, activeBreakpoint)
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 hover:bg-amber-500/20"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                            Reset Override
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#a855f7]/35 bg-[#a855f7]/12 px-2 py-0.5 text-[10px] font-medium text-[#d8b4fe]">
                        <Component className="h-2.5 w-2.5" />
                        Master Component
                      </span>
                    )}

                    {baseNode.type !== "instance" && baseNode.parentId !== null && (
                      <button
                        type="button"
                        onClick={() => createComponentFromNode(baseNode.id)}
                        title="Promote to Reusable Component (⌘⌥K)"
                        className="inline-flex items-center gap-1 rounded-md border border-[#a855f7]/30 bg-[#a855f7]/12 px-2 py-0.5 text-[10px] font-medium text-[#d8b4fe] transition-colors hover:border-[#a855f7]/60 hover:bg-[#a855f7]/22"
                      >
                        <Component className="h-3 w-3" />
                        Create Component
                        <span className="ml-0.5 font-mono text-[9px] opacity-70">⌘⌥K</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* ── 2. COMPONENT INSTANCE CONTROLS ───────────────────────── */}
                {baseNode.type === "instance" && baseNode.instance && instanceComponent && (
                  <div className="space-y-3 bg-[#a855f7]/[0.04] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#a855f7]/20 px-2 py-0.5 text-[11px] font-semibold text-[#d8b4fe]">
                          <Component className="h-3 w-3" />
                          {instanceComponent.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const masterRoot = getComponentVariantRootId(
                            instanceComponent,
                            baseNode.instance?.variantSelection
                          );
                          setActiveComponentId(instanceComponent.id);
                          setActiveSpace("components");
                          if (masterRoot) setSelectedNodeIds([masterRoot]);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[#a855f7]/35 bg-[#181b23] px-2 py-1 text-[10px] font-medium text-[#d8b4fe] hover:bg-[#a855f7]/20"
                      >
                        Go to Master
                        <ExternalLink className="h-2.5 w-2.5" />
                      </button>
                    </div>

                    {/* Variant Axes */}
                    {instanceComponent.variantAxes.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9aa2b1]">
                          Variants
                        </div>
                        {instanceComponent.variantAxes.map((axis) => {
                          const currentVal =
                            baseNode.instance?.variantSelection[axis.name] ??
                            instanceComponent.defaultVariant[axis.name] ??
                            axis.options[0];
                          return (
                            <div
                              key={axis.id}
                              className="grid grid-cols-[84px_1fr] items-center gap-2"
                            >
                              <span className="truncate text-[11px] text-[#9aa2b1]">
                                {axis.name}
                              </span>
                              <select
                                value={currentVal}
                                onChange={(e) =>
                                  updateInstanceVariant(
                                    baseNode.id,
                                    axis.name,
                                    e.target.value
                                  )
                                }
                                className="h-7 rounded-md border border-white/[0.08] bg-[#181b23] px-2 text-[11px] text-[#f2f4f8] outline-none focus:border-[#a855f7]"
                              >
                                {axis.options.map((opt) => (
                                  <option key={opt} value={opt} className="bg-[#12141a]">
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Exposed Props */}
                    {instanceComponent.props.length > 0 && (
                      <div className="space-y-2 border-t border-white/[0.06] pt-2.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9aa2b1]">
                          Component Props &amp; Slots
                        </div>
                        {instanceComponent.props.map((prop) => {
                          const currentVal =
                            prop.key in (baseNode.instance?.propOverrides ?? {})
                              ? baseNode.instance?.propOverrides[prop.key]
                              : prop.defaultValue;

                          if (prop.type === "slot") {
                            const slotCount =
                              baseNode.instance?.slotChildren[prop.key]?.length ?? 0;
                            return (
                              <div
                                key={prop.id}
                                className="rounded-lg border border-dashed border-[#a855f7]/35 bg-[#12141a] p-2"
                              >
                                <div className="flex items-center justify-between text-[10px]">
                                  <span className="font-medium text-[#d8b4fe]">
                                    Slot: {prop.label}
                                  </span>
                                  <span className="font-mono text-[#666e7e]">
                                    {slotCount} child{slotCount === 1 ? "" : "ren"}
                                  </span>
                                </div>
                                <div className="mt-1.5 grid grid-cols-2 gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleAddSlotChild(baseNode.id, prop.key, "text")
                                    }
                                    className="flex items-center justify-center gap-1 rounded border border-white/[0.08] bg-[#181b23] py-1 text-[10px] text-[#d4d9e3] hover:border-[#a855f7]/60 hover:text-white"
                                  >
                                    <Plus className="h-2.5 w-2.5" />
                                    Add Text
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleAddSlotChild(baseNode.id, prop.key, "button")
                                    }
                                    className="flex items-center justify-center gap-1 rounded border border-white/[0.08] bg-[#181b23] py-1 text-[10px] text-[#d4d9e3] hover:border-[#a855f7]/60 hover:text-white"
                                  >
                                    <Plus className="h-2.5 w-2.5" />
                                    Add Button
                                  </button>
                                </div>
                              </div>
                            );
                          }

                          if (prop.type === "boolean") {
                            const checked = Boolean(currentVal);
                            return (
                              <label
                                key={prop.id}
                                className="flex cursor-pointer items-center justify-between text-[11px]"
                              >
                                <span className="text-[#9aa2b1]">{prop.label}</span>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    updateInstanceProp(
                                      baseNode.id,
                                      prop.key,
                                      e.target.checked
                                    )
                                  }
                                  className="h-3.5 w-3.5 rounded accent-[#a855f7]"
                                />
                              </label>
                            );
                          }

                          return (
                            <div key={prop.id} className="space-y-1">
                              <span className="text-[10px] text-[#9aa2b1]">
                                {prop.label}
                              </span>
                              <input
                                type="text"
                                value={String(currentVal ?? "")}
                                onChange={(e) =>
                                  updateInstanceProp(
                                    baseNode.id,
                                    prop.key,
                                    e.target.value
                                  )
                                }
                                className="h-7 w-full rounded-md border border-white/[0.08] bg-[#0b0c0f] px-2 text-[11px] text-[#f2f4f8] outline-none focus:border-[#a855f7]"
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Reset & Detach */}
                    <div className="grid grid-cols-2 gap-1.5 border-t border-white/[0.06] pt-2">
                      <button
                        type="button"
                        onClick={() => resetInstanceOverrides(baseNode.id)}
                        className="flex items-center justify-center gap-1 rounded-md border border-white/[0.08] bg-[#181b23] py-1.5 text-[10px] font-medium text-[#c7cdd9] hover:border-white/[0.16] hover:text-white"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reset Overrides
                      </button>
                      <button
                        type="button"
                        onClick={() => detachInstance(baseNode.id)}
                        className="flex items-center justify-center gap-1 rounded-md border border-white/[0.08] bg-[#181b23] py-1.5 text-[10px] font-medium text-[#c7cdd9] hover:border-amber-500/40 hover:text-amber-200"
                      >
                        <Unlink className="h-3 w-3" />
                        Detach Instance
                      </button>
                    </div>
                  </div>
                )}

                {/* ── 3. INTERACTIVE STATE SELECTOR ────────────────────────── */}
                <div className="space-y-2 p-3">
                  <SectionHeader
                    title="Interactive State"
                    action={
                      hasStateStylesForActiveState ? (
                        <button
                          type="button"
                          onClick={handleClearInteractiveState}
                          className="text-[10px] text-amber-300 hover:underline"
                        >
                          Clear :{activeInteractiveState}
                        </button>
                      ) : null
                    }
                  />
                  <div className="grid grid-cols-4 gap-1 rounded-lg border border-white/[0.08] bg-[#0b0c0f] p-0.5">
                    {INTERACTIVE_STATES.map((st) => {
                      const active = activeInteractiveState === st.id;
                      const hasData =
                        st.id !== "default" &&
                        Boolean(
                          baseNode.stateStyles?.[st.id] &&
                            Object.keys(baseNode.stateStyles[st.id] ?? {}).length > 0
                        );
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setActiveInteractiveState(st.id)}
                          className={`relative flex h-6 items-center justify-center rounded-md font-mono text-[10px] font-medium transition-all ${
                            active
                              ? "bg-[#202430] text-white shadow-sm"
                              : "text-[#666e7e] hover:text-[#c7cdd9]"
                          }`}
                        >
                          {st.label}
                          {hasData && (
                            <span
                              className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: st.color }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {activeInteractiveState !== "default" && (
                    <div
                      className="flex items-center justify-between rounded-md border px-2 py-1.5 text-[10px]"
                      style={{
                        borderColor:
                          activeInteractiveState === "hover"
                            ? "rgba(56,189,248,0.35)"
                            : activeInteractiveState === "active"
                              ? "rgba(168,85,247,0.35)"
                              : "rgba(34,197,94,0.35)",
                        backgroundColor:
                          activeInteractiveState === "hover"
                            ? "rgba(56,189,248,0.10)"
                            : activeInteractiveState === "active"
                              ? "rgba(168,85,247,0.10)"
                              : "rgba(34,197,94,0.10)",
                      }}
                    >
                      <span className="font-medium text-[#e5e9f2]">
                        Dialing <code className="font-mono">:{activeInteractiveState}</code>{" "}
                        CSS state
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveInteractiveState("default")}
                        className="font-mono text-[9px] uppercase tracking-wider text-white/80 hover:text-white"
                      >
                        Done
                      </button>
                    </div>
                  )}
                </div>

                {/* ── 4. AUTO LAYOUT SECTION (STACK / GRID) ────────────────── */}
                {(resolvedNode.type === "stack" || resolvedNode.type === "grid") && (
                  <div className="space-y-3 p-3">
                    <SectionHeader
                      title="Auto Layout"
                      badge={
                        <span className="rounded bg-[#5e72ff]/15 px-1.5 py-0.5 font-mono text-[9px] text-[#8fa0ff]">
                          {resolvedNode.type === "stack" ? "FLEX" : "GRID"}
                        </span>
                      }
                      action={
                        <div className="flex rounded-md border border-white/[0.08] bg-[#0b0c0f] p-0.5 text-[10px]">
                          <button
                            type="button"
                            onClick={() => handleConvertContainer("stack")}
                            className={`flex items-center gap-1 rounded px-1.5 py-0.5 ${
                              resolvedNode.type === "stack"
                                ? "bg-[#202430] text-white"
                                : "text-[#666e7e] hover:text-[#9aa2b1]"
                            }`}
                          >
                            <LayoutList className="h-2.5 w-2.5" />
                            Stack
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConvertContainer("grid")}
                            className={`flex items-center gap-1 rounded px-1.5 py-0.5 ${
                              resolvedNode.type === "grid"
                                ? "bg-[#202430] text-white"
                                : "text-[#666e7e] hover:text-[#9aa2b1]"
                            }`}
                          >
                            <Grid2x2 className="h-2.5 w-2.5" />
                            Grid
                          </button>
                        </div>
                      }
                    />

                    {/* STACK CONTROLS */}
                    {resolvedNode.type === "stack" && resolvedNode.stack && (
                      <>
                        {/* Direction + Wrap */}
                        <div className="flex items-center gap-1.5">
                          <div className="grid flex-1 grid-cols-2 gap-1 rounded-md border border-white/[0.08] bg-[#0b0c0f] p-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateNodeForBreakpoint(baseNode.id, {
                                  stack: { direction: "row" },
                                })
                              }
                              className={`flex h-6 items-center justify-center gap-1 rounded text-[10px] font-medium ${
                                resolvedNode.stack.direction === "row"
                                  ? "bg-[#202430] text-white"
                                  : "text-[#666e7e] hover:text-[#c7cdd9]"
                              }`}
                            >
                              <ArrowRight className="h-3 w-3" />
                              Row
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateNodeForBreakpoint(baseNode.id, {
                                  stack: { direction: "col" },
                                })
                              }
                              className={`flex h-6 items-center justify-center gap-1 rounded text-[10px] font-medium ${
                                resolvedNode.stack.direction === "col"
                                  ? "bg-[#202430] text-white"
                                  : "text-[#666e7e] hover:text-[#c7cdd9]"
                              }`}
                            >
                              <ArrowDown className="h-3 w-3" />
                              Col
                            </button>
                          </div>

                          <button
                            type="button"
                            title="Toggle Flex Wrap"
                            onClick={() =>
                              updateNodeForBreakpoint(baseNode.id, {
                                stack: { wrap: !resolvedNode.stack?.wrap },
                              })
                            }
                            className={`flex h-7 items-center gap-1 rounded-md border px-2 text-[10px] font-medium transition-colors ${
                              resolvedNode.stack.wrap
                                ? "border-[#5e72ff]/60 bg-[#5e72ff]/18 text-[#a5b4fc]"
                                : "border-white/[0.08] bg-[#181b23] text-[#9aa2b1] hover:text-white"
                            }`}
                          >
                            <WrapText className="h-3 w-3" />
                            Wrap
                          </button>
                        </div>

                        {/* 3x3 Alignment Matrix + Justify Selector */}
                        <div className="grid grid-cols-[84px_1fr] gap-2.5">
                          <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/[0.08] bg-[#0b0c0f] p-1.5">
                            {ALIGN_MATRIX_ROWS.map((rowVal) =>
                              ALIGN_MATRIX_COLS.map((colVal) => {
                                const isRow = resolvedNode.stack?.direction === "row";
                                const targetJustify = isRow ? colVal : rowVal;
                                const targetAlign = isRow ? rowVal : colVal;
                                const isActive =
                                  resolvedNode.stack?.justify === targetJustify &&
                                  resolvedNode.stack?.align === targetAlign;
                                return (
                                  <button
                                    key={`${rowVal}-${colVal}`}
                                    type="button"
                                    title={`Align ${targetAlign} / Justify ${targetJustify}`}
                                    onClick={() =>
                                      updateNodeForBreakpoint(baseNode.id, {
                                        stack: {
                                          align: targetAlign,
                                          justify: targetJustify,
                                        },
                                      })
                                    }
                                    className={`flex h-4 w-4 items-center justify-center rounded-[3px] transition-colors ${
                                      isActive
                                        ? "bg-[#5e72ff]"
                                        : "bg-white/[0.06] hover:bg-white/[0.16]"
                                    }`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        isActive ? "bg-white" : "bg-[#666e7e]"
                                      }`}
                                    />
                                  </button>
                                );
                              })
                            )}
                          </div>

                          <div className="space-y-1.5">
                            <div>
                              <span className="mb-1 block text-[9px] uppercase tracking-wider text-[#666e7e]">
                                Justify
                              </span>
                              <select
                                value={resolvedNode.stack.justify}
                                onChange={(e) =>
                                  updateNodeForBreakpoint(baseNode.id, {
                                    stack: {
                                      justify: e.target.value as
                                        | "start"
                                        | "center"
                                        | "end"
                                        | "between"
                                        | "around",
                                    },
                                  })
                                }
                                className="h-7 w-full rounded-md border border-white/[0.08] bg-[#181b23] px-2 text-[11px] text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                              >
                                <option value="start" className="bg-[#12141a]">Start</option>
                                <option value="center" className="bg-[#12141a]">Center</option>
                                <option value="end" className="bg-[#12141a]">End</option>
                                <option value="between" className="bg-[#12141a]">
                                  Space Between
                                </option>
                                <option value="around" className="bg-[#12141a]">
                                  Space Around
                                </option>
                              </select>
                            </div>
                            <div>
                              <span className="mb-1 block text-[9px] uppercase tracking-wider text-[#666e7e]">
                                Align Items
                              </span>
                              <select
                                value={resolvedNode.stack.align}
                                onChange={(e) =>
                                  updateNodeForBreakpoint(baseNode.id, {
                                    stack: {
                                      align: e.target.value as
                                        | "start"
                                        | "center"
                                        | "end"
                                        | "stretch"
                                        | "baseline",
                                    },
                                  })
                                }
                                className="h-7 w-full rounded-md border border-white/[0.08] bg-[#181b23] px-2 text-[11px] text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                              >
                                <option value="start" className="bg-[#12141a]">Start</option>
                                <option value="center" className="bg-[#12141a]">Center</option>
                                <option value="end" className="bg-[#12141a]">End</option>
                                <option value="stretch" className="bg-[#12141a]">Stretch</option>
                                <option value="baseline" className="bg-[#12141a]">
                                  Baseline
                                </option>
                              </select>
                            </div>
                          </div>
                        </div>
                      </>
                    )}

                    {/* GRID CONTROLS */}
                    {resolvedNode.type === "grid" && resolvedNode.grid && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="mb-1 block text-[10px] text-[#9aa2b1]">
                            Columns
                          </span>
                          <div className="flex h-7 items-center rounded-md border border-white/[0.08] bg-[#181b23]">
                            <button
                              type="button"
                              onClick={() =>
                                updateNodeForBreakpoint(baseNode.id, {
                                  grid: {
                                    columns: Math.max(1, (resolvedNode.grid?.columns ?? 2) - 1),
                                  },
                                })
                              }
                              className="flex h-full w-7 items-center justify-center text-[#9aa2b1] hover:text-white"
                            >
                              −
                            </button>
                            <span className="flex-1 text-center font-mono text-[11px] tabular-nums text-[#f2f4f8]">
                              {resolvedNode.grid.columns}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateNodeForBreakpoint(baseNode.id, {
                                  grid: {
                                    columns: Math.min(12, (resolvedNode.grid?.columns ?? 2) + 1),
                                  },
                                })
                              }
                              className="flex h-full w-7 items-center justify-center text-[#9aa2b1] hover:text-white"
                            >
                              +
                            </button>
                          </div>
                        </div>
                        <div>
                          <span className="mb-1 block text-[10px] text-[#9aa2b1]">
                            Align
                          </span>
                          <select
                            value={resolvedNode.grid.align}
                            onChange={(e) =>
                              updateNodeForBreakpoint(baseNode.id, {
                                grid: {
                                  align: e.target.value as
                                    | "start"
                                    | "center"
                                    | "end"
                                    | "stretch",
                                },
                              })
                            }
                            className="h-7 w-full rounded-md border border-white/[0.08] bg-[#181b23] px-2 text-[11px] text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                          >
                            <option value="stretch" className="bg-[#12141a]">Stretch</option>
                            <option value="start" className="bg-[#12141a]">Start</option>
                            <option value="center" className="bg-[#12141a]">Center</option>
                            <option value="end" className="bg-[#12141a]">End</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {/* GAP + SPACING TOKEN CHIPS */}
                    {(() => {
                      const currentGap =
                        resolvedNode.type === "stack"
                          ? resolvedNode.stack?.gap ?? "0px"
                          : resolvedNode.grid?.gap ?? "0px";
                      const gapVar = extractCssVarName(currentGap);
                      return (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] text-[#9aa2b1]">Gap</span>
                            <div className="flex items-center gap-1">
                              {gapVar && (
                                <span className="rounded bg-[#5e72ff]/15 px-1.5 py-0.5 font-mono text-[9px] text-[#a5b4fc]">
                                  {gapVar}
                                </span>
                              )}
                              <input
                                type="text"
                                value={currentGap}
                                onChange={(e) => {
                                  const next = e.target.value;
                                  if (resolvedNode.type === "stack") {
                                    updateNodeForBreakpoint(baseNode.id, {
                                      stack: { gap: next },
                                    });
                                  } else {
                                    updateNodeForBreakpoint(baseNode.id, {
                                      grid: { gap: next },
                                    });
                                  }
                                }}
                                className="h-6 w-20 rounded border border-white/[0.08] bg-[#0b0c0f] px-1.5 text-right font-mono text-[10px] tabular-nums text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                              />
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {doc.tokens.spacing.slice(0, 6).map((sp) => {
                              const active = currentGap === `var(${sp.cssVar})`;
                              return (
                                <button
                                  key={sp.id}
                                  type="button"
                                  title={`${sp.cssVar}: ${sp.value}`}
                                  onClick={() => {
                                    const tokenVal = `var(${sp.cssVar})`;
                                    if (resolvedNode.type === "stack") {
                                      updateNodeForBreakpoint(baseNode.id, {
                                        stack: { gap: tokenVal },
                                      });
                                    } else {
                                      updateNodeForBreakpoint(baseNode.id, {
                                        grid: { gap: tokenVal },
                                      });
                                    }
                                  }}
                                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] tabular-nums transition-colors ${
                                    active
                                      ? "bg-[#5e72ff] text-white"
                                      : "border border-white/[0.06] bg-[#181b23] text-[#9aa2b1] hover:border-white/[0.16] hover:text-white"
                                  }`}
                                >
                                  {sp.value}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    {/* PADDING + SPACING TOKEN CHIPS */}
                    {(() => {
                      const padTop =
                        resolvedNode.type === "stack"
                          ? resolvedNode.stack?.paddingTop ?? "0px"
                          : resolvedNode.grid?.paddingTop ?? "0px";
                      const padRight =
                        resolvedNode.type === "stack"
                          ? resolvedNode.stack?.paddingRight ?? "0px"
                          : resolvedNode.grid?.paddingRight ?? "0px";
                      const padBottom =
                        resolvedNode.type === "stack"
                          ? resolvedNode.stack?.paddingBottom ?? "0px"
                          : resolvedNode.grid?.paddingBottom ?? "0px";
                      const padLeft =
                        resolvedNode.type === "stack"
                          ? resolvedNode.stack?.paddingLeft ?? "0px"
                          : resolvedNode.grid?.paddingLeft ?? "0px";

                      return (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] text-[#9aa2b1]">Padding</span>
                            <button
                              type="button"
                              onClick={() => setSplitPadding((s) => !s)}
                              className="text-[9px] font-medium text-[#8fa0ff] hover:underline"
                            >
                              {splitPadding ? "Uniform" : "4-sided"}
                            </button>
                          </div>

                          {!splitPadding ? (
                            <input
                              type="text"
                              value={padTop}
                              onChange={(e) => handleUniformPadding(e.target.value)}
                              className="h-7 w-full rounded-md border border-white/[0.08] bg-[#0b0c0f] px-2 font-mono text-[11px] tabular-nums text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                            />
                          ) : (
                            <div className="grid grid-cols-2 gap-1.5">
                              {(
                                [
                                  { key: "paddingTop", label: "T", val: padTop },
                                  { key: "paddingRight", label: "R", val: padRight },
                                  { key: "paddingBottom", label: "B", val: padBottom },
                                  { key: "paddingLeft", label: "L", val: padLeft },
                                ] as const
                              ).map((side) => (
                                <div
                                  key={side.key}
                                  className="flex h-7 items-center rounded-md border border-white/[0.08] bg-[#0b0c0f] px-1.5"
                                >
                                  <span className="mr-1.5 font-mono text-[9px] text-[#666e7e]">
                                    {side.label}
                                  </span>
                                  <input
                                    type="text"
                                    value={side.val}
                                    onChange={(e) => {
                                      const patch = { [side.key]: e.target.value };
                                      if (resolvedNode.type === "stack") {
                                        updateNodeForBreakpoint(baseNode.id, {
                                          stack: patch,
                                        });
                                      } else {
                                        updateNodeForBreakpoint(baseNode.id, {
                                          grid: patch,
                                        });
                                      }
                                    }}
                                    className="min-w-0 flex-1 bg-transparent font-mono text-[10px] tabular-nums text-[#f2f4f8] outline-none"
                                  />
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="flex flex-wrap gap-1">
                            <button
                              type="button"
                              onClick={() => handleUniformPadding("0px")}
                              className={`rounded px-1.5 py-0.5 font-mono text-[9px] ${
                                padTop === "0px"
                                  ? "bg-[#5e72ff] text-white"
                                  : "border border-white/[0.06] bg-[#181b23] text-[#9aa2b1] hover:text-white"
                              }`}
                            >
                              0
                            </button>
                            {doc.tokens.spacing.slice(1, 7).map((sp) => {
                              const active = padTop === `var(${sp.cssVar})`;
                              return (
                                <button
                                  key={sp.id}
                                  type="button"
                                  title={`${sp.cssVar}: ${sp.value}`}
                                  onClick={() =>
                                    handleUniformPadding(`var(${sp.cssVar})`)
                                  }
                                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] tabular-nums transition-colors ${
                                    active
                                      ? "bg-[#5e72ff] text-white"
                                      : "border border-white/[0.06] bg-[#181b23] text-[#9aa2b1] hover:border-white/[0.16] hover:text-white"
                                  }`}
                                >
                                  {sp.value}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* ── 5. SIZING SECTION ────────────────────────────────────── */}
                <div className="space-y-2.5 p-3">
                  <SectionHeader title="Sizing" />

                  {/* Width */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-[#9aa2b1]">
                      <span>Width</span>
                      <div className="flex rounded border border-white/[0.08] bg-[#0b0c0f] p-0.5">
                        {(["hug", "fill", "fixed"] as SizingMode[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() =>
                              updateNodeForBreakpoint(baseNode.id, {
                                sizing: {
                                  widthMode: m,
                                  width:
                                    m === "fixed"
                                      ? resolvedNode.sizing.width ?? 320
                                      : resolvedNode.sizing.width,
                                },
                              })
                            }
                            className={`rounded px-2 py-0.5 text-[9px] font-medium capitalize ${
                              resolvedNode.sizing.widthMode === m
                                ? "bg-[#202430] text-white"
                                : "text-[#666e7e] hover:text-[#c7cdd9]"
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>
                    {resolvedNode.sizing.widthMode === "fixed" && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          value={resolvedNode.sizing.width ?? 320}
                          onChange={(e) =>
                            updateNodeForBreakpoint(baseNode.id, {
                              sizing: { width: Math.max(1, Number(e.target.value)) },
                            })
                          }
                          className="h-7 flex-1 rounded-md border border-white/[0.08] bg-[#0b0c0f] px-2 font-mono text-[11px] tabular-nums text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                        />
                        <span className="font-mono text-[10px] text-[#666e7e]">px</span>
                      </div>
                    )}
                  </div>

                  {/* Height */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-[#9aa2b1]">
                      <span>Height</span>
                      <div className="flex rounded border border-white/[0.08] bg-[#0b0c0f] p-0.5">
                        {(["hug", "fill", "fixed"] as SizingMode[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() =>
                              updateNodeForBreakpoint(baseNode.id, {
                                sizing: {
                                  heightMode: m,
                                  height:
                                    m === "fixed"
                                      ? resolvedNode.sizing.height ?? 160
                                      : resolvedNode.sizing.height,
                                },
                              })
                            }
                            className={`rounded px-2 py-0.5 text-[9px] font-medium capitalize ${
                              resolvedNode.sizing.heightMode === m
                                ? "bg-[#202430] text-white"
                                : "text-[#666e7e] hover:text-[#c7cdd9]"
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>
                    {resolvedNode.sizing.heightMode === "fixed" && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          value={resolvedNode.sizing.height ?? 160}
                          onChange={(e) =>
                            updateNodeForBreakpoint(baseNode.id, {
                              sizing: { height: Math.max(1, Number(e.target.value)) },
                            })
                          }
                          className="h-7 flex-1 rounded-md border border-white/[0.08] bg-[#0b0c0f] px-2 font-mono text-[11px] tabular-nums text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                        />
                        <span className="font-mono text-[10px] text-[#666e7e]">px</span>
                      </div>
                    )}
                  </div>

                  {/* Optional Max Width */}
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <div>
                      <span className="mb-1 block text-[9px] uppercase tracking-wider text-[#666e7e]">
                        Max Width
                      </span>
                      <input
                        type="number"
                        placeholder="Auto"
                        value={resolvedNode.sizing.maxWidth ?? ""}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updateNodeForBreakpoint(baseNode.id, {
                            sizing: {
                              maxWidth: raw ? Math.max(0, Number(raw)) : undefined,
                            },
                          });
                        }}
                        className="h-7 w-full rounded-md border border-white/[0.08] bg-[#0b0c0f] px-2 font-mono text-[11px] tabular-nums text-[#f2f4f8] placeholder-[#666e7e] outline-none focus:border-[#5e72ff]"
                      />
                    </div>
                    <div>
                      <span className="mb-1 block text-[9px] uppercase tracking-wider text-[#666e7e]">
                        Min Height
                      </span>
                      <input
                        type="number"
                        placeholder="Auto"
                        value={resolvedNode.sizing.minHeight ?? ""}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updateNodeForBreakpoint(baseNode.id, {
                            sizing: {
                              minHeight: raw ? Math.max(0, Number(raw)) : undefined,
                            },
                          });
                        }}
                        className="h-7 w-full rounded-md border border-white/[0.08] bg-[#0b0c0f] px-2 font-mono text-[11px] tabular-nums text-[#f2f4f8] placeholder-[#666e7e] outline-none focus:border-[#5e72ff]"
                      />
                    </div>
                  </div>
                </div>

                {/* ── 6. POSITIONING (STRICT AUTO LAYOUT OPT-OUT) ─────────── */}
                <div className="space-y-2.5 p-3">
                  <SectionHeader
                    title="Positioning"
                    badge={
                      resolvedNode.positioning.mode !== "flow" ? (
                        <span className="rounded bg-[#f59e0b]/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-[#fbbf24]">
                          {resolvedNode.positioning.mode}
                        </span>
                      ) : null
                    }
                  />

                  {resolvedNode.positioning.mode === "flow" ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between rounded-lg border border-emerald-500/25 bg-emerald-500/[0.08] px-2.5 py-2">
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-emerald-400" />
                          <div>
                            <div className="text-[11px] font-medium text-emerald-200">
                              In Auto Layout Flow
                            </div>
                            <div className="text-[9px] text-emerald-300/70">
                              Strict HTML/CSS document flow
                            </div>
                          </div>
                        </div>
                      </div>

                      {baseNode.parentId !== null && (
                        <button
                          type="button"
                          onClick={() => toggleAbsolutePosition(baseNode.id)}
                          className="flex w-full items-center justify-between rounded-md border border-white/[0.08] bg-[#181b23] px-2.5 py-1.5 text-[10px] font-medium text-[#c7cdd9] transition-colors hover:border-[#f59e0b]/50 hover:bg-[#f59e0b]/10 hover:text-[#fcd34d]"
                        >
                          <span className="flex items-center gap-1.5">
                            <Pin className="h-3 w-3 text-[#f59e0b]" />
                            Detach to Absolute / Sticky
                          </span>
                          <span className="font-mono text-[9px] text-[#666e7e]">⇧⌥P</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2.5 rounded-lg border border-[#f59e0b]/40 bg-[#f59e0b]/[0.07] p-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex rounded border border-[#f59e0b]/30 bg-[#0b0c0f] p-0.5 text-[10px]">
                          {(["absolute", "sticky"] as const).map((pm) => (
                            <button
                              key={pm}
                              type="button"
                              onClick={() =>
                                updateNodeForBreakpoint(baseNode.id, {
                                  positioning: { mode: pm },
                                })
                              }
                              className={`rounded px-2 py-0.5 capitalize ${
                                resolvedNode.positioning.mode === pm
                                  ? "bg-[#f59e0b] font-semibold text-[#0b0c0f]"
                                  : "text-[#fcd34d]/70 hover:text-[#fcd34d]"
                              }`}
                            >
                              {pm}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleAbsolutePosition(baseNode.id)}
                          className="rounded border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300 hover:bg-emerald-500/25"
                        >
                          Return to Flow
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { key: "top", label: "Top" },
                            { key: "right", label: "Right" },
                            { key: "bottom", label: "Bottom" },
                            { key: "left", label: "Left" },
                          ] as const
                        ).map((pin) => (
                          <div
                            key={pin.key}
                            className="flex h-7 items-center rounded-md border border-[#f59e0b]/25 bg-[#0b0c0f] px-2"
                          >
                            <span className="mr-1.5 w-8 text-[9px] text-[#fcd34d]/80">
                              {pin.label}
                            </span>
                            <input
                              type="number"
                              placeholder="—"
                              value={resolvedNode.positioning[pin.key] ?? ""}
                              onChange={(e) => {
                                const raw = e.target.value.trim();
                                updateNodeForBreakpoint(baseNode.id, {
                                  positioning: {
                                    [pin.key]: raw === "" ? null : Number(raw),
                                  },
                                });
                              }}
                              className="min-w-0 flex-1 bg-transparent text-right font-mono text-[10px] tabular-nums text-[#f2f4f8] placeholder-[#666e7e] outline-none"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-[#fcd34d]/80">Z-Index</span>
                        <input
                          type="number"
                          value={resolvedNode.positioning.zIndex ?? 10}
                          onChange={(e) =>
                            updateNodeForBreakpoint(baseNode.id, {
                              positioning: { zIndex: Number(e.target.value) },
                            })
                          }
                          className="h-7 w-20 rounded-md border border-[#f59e0b]/25 bg-[#0b0c0f] px-2 text-right font-mono text-[10px] tabular-nums text-[#f2f4f8] outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* ── 7. TYPOGRAPHY SECTION (TEXT NODES) ───────────────────── */}
                {resolvedNode.type === "text" && resolvedNode.text && resolvedText && (
                  <div className="space-y-3 p-3">
                    <SectionHeader
                      title="Typography"
                      badge={
                        resolvedNode.text.style.typographyTokenId ? (
                          <span className="rounded bg-[#5e72ff]/15 px-1.5 py-0.5 font-mono text-[9px] text-[#a5b4fc]">
                            STYLE
                          </span>
                        ) : null
                      }
                    />

                    {/* Typography Token Selector */}
                    <div className="space-y-1">
                      <span className="text-[10px] text-[#9aa2b1]">Type Style Token</span>
                      <select
                        value={resolvedNode.text.style.typographyTokenId ?? ""}
                        onChange={(e) => {
                          const nextId = e.target.value || undefined;
                          const tok = doc.tokens.typography.find((t) => t.id === nextId);
                          if (tok) ensureGoogleFontLoaded(tok.fontFamily);
                          handleTextStylePatch({
                            typographyTokenId: nextId,
                            fontFamily: undefined,
                            fontSize: undefined,
                            fontWeight: undefined,
                            lineHeight: undefined,
                            letterSpacing: undefined,
                          });
                        }}
                        className="h-8 w-full rounded-md border border-white/[0.08] bg-[#181b23] px-2 text-[11px] text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                      >
                        <option value="" className="bg-[#12141a]">
                          Custom / Detached
                        </option>
                        {doc.tokens.typography.map((t) => (
                          <option key={t.id} value={t.id} className="bg-[#12141a]">
                            {t.name} · {t.fontFamily} {t.fontSize}px
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Live Google Fonts Explorer Popover */}
                    <FontExplorer
                      label="Font Family"
                      value={resolvedText.fontFamily}
                      typographyTokenId={null}
                      onSelect={(family) => handleTextStylePatch({ fontFamily: family })}
                      variableAxes={resolvedText.variableAxes}
                      onChangeVariableAxes={(axes: VariableAxes) =>
                        handleTextStylePatch({ variableAxes: axes })
                      }
                      openType={resolvedText.openType}
                      onChangeOpenType={(ot: OpenTypeFeatures) =>
                        handleTextStylePatch({ openType: ot })
                      }
                    />

                    {/* Size & Weight */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="mb-1 block text-[10px] text-[#9aa2b1]">
                          Size (px)
                        </span>
                        <input
                          type="number"
                          min={8}
                          max={240}
                          value={resolvedText.fontSize}
                          onChange={(e) =>
                            handleTextStylePatch({
                              fontSize: Math.max(8, Number(e.target.value)),
                            })
                          }
                          className="h-7 w-full rounded-md border border-white/[0.08] bg-[#0b0c0f] px-2 font-mono text-[11px] tabular-nums text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                        />
                      </div>
                      <div>
                        <span className="mb-1 block text-[10px] text-[#9aa2b1]">
                          Weight
                        </span>
                        <select
                          value={resolvedText.fontWeight}
                          onChange={(e) =>
                            handleTextStylePatch({ fontWeight: Number(e.target.value) })
                          }
                          className="h-7 w-full rounded-md border border-white/[0.08] bg-[#181b23] px-2 font-mono text-[11px] text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                        >
                          {[100, 200, 300, 400, 500, 600, 700, 800, 900].map((w) => (
                            <option key={w} value={w} className="bg-[#12141a]">
                              {w}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Line Height & Letter Spacing */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="mb-1 block text-[10px] text-[#9aa2b1]">
                          Line Height
                        </span>
                        <input
                          type="number"
                          step={0.05}
                          min={0.8}
                          max={3}
                          value={resolvedText.lineHeight}
                          onChange={(e) =>
                            handleTextStylePatch({ lineHeight: Number(e.target.value) })
                          }
                          className="h-7 w-full rounded-md border border-white/[0.08] bg-[#0b0c0f] px-2 font-mono text-[11px] tabular-nums text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                        />
                      </div>
                      <div>
                        <span className="mb-1 block text-[10px] text-[#9aa2b1]">
                          Tracking (em)
                        </span>
                        <input
                          type="number"
                          step={0.005}
                          min={-0.15}
                          max={0.4}
                          value={resolvedText.letterSpacing}
                          onChange={(e) =>
                            handleTextStylePatch({
                              letterSpacing: Number(e.target.value),
                            })
                          }
                          className="h-7 w-full rounded-md border border-white/[0.08] bg-[#0b0c0f] px-2 font-mono text-[11px] tabular-nums text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                        />
                      </div>
                    </div>

                    {/* Alignment, Case & Italic */}
                    <div className="flex items-center gap-1.5">
                      <div className="flex flex-1 rounded-md border border-white/[0.08] bg-[#0b0c0f] p-0.5">
                        {(
                          [
                            { id: "left" as const, icon: AlignLeft },
                            { id: "center" as const, icon: AlignCenter },
                            { id: "right" as const, icon: AlignRight },
                          ] as const
                        ).map((al) => {
                          const Icon = al.icon;
                          const active = (resolvedText.textAlign ?? "left") === al.id;
                          return (
                            <button
                              key={al.id}
                              type="button"
                              onClick={() => handleTextStylePatch({ textAlign: al.id })}
                              className={`flex h-6 flex-1 items-center justify-center rounded ${
                                active
                                  ? "bg-[#202430] text-white"
                                  : "text-[#666e7e] hover:text-[#c7cdd9]"
                              }`}
                            >
                              <Icon className="h-3 w-3" />
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex rounded-md border border-white/[0.08] bg-[#0b0c0f] p-0.5 text-[10px]">
                        {(
                          [
                            { id: "none" as const, label: "Aa" },
                            { id: "uppercase" as const, label: "AA" },
                            { id: "capitalize" as const, label: "Ab" },
                          ] as const
                        ).map((c) => {
                          const active = (resolvedText.textTransform ?? "none") === c.id;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() =>
                                handleTextStylePatch({ textTransform: c.id })
                              }
                              className={`h-6 rounded px-1.5 font-mono ${
                                active
                                  ? "bg-[#202430] text-white"
                                  : "text-[#666e7e] hover:text-[#c7cdd9]"
                              }`}
                            >
                              {c.label}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        title="Toggle Italic"
                        onClick={() =>
                          handleTextStylePatch({ italic: !resolvedText.italic })
                        }
                        className={`flex h-7 w-7 items-center justify-center rounded-md border ${
                          resolvedText.italic
                            ? "border-[#5e72ff]/60 bg-[#5e72ff]/20 text-white"
                            : "border-white/[0.08] bg-[#181b23] text-[#9aa2b1] hover:text-white"
                        }`}
                      >
                        <Italic className="h-3 w-3" />
                      </button>
                    </div>

                    {/* Quick OpenType Pills */}
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          { key: "tnum" as const, label: "tnum" },
                          { key: "liga" as const, label: "liga" },
                          { key: "ss01" as const, label: "ss01" },
                          { key: "smcp" as const, label: "smcp" },
                        ] as const
                      ).map((ot) => {
                        const active = Boolean(resolvedText.openType?.[ot.key]);
                        return (
                          <button
                            key={ot.key}
                            type="button"
                            onClick={() =>
                              handleTextStylePatch({
                                openType: {
                                  ...(resolvedText.openType ?? {}),
                                  [ot.key]: !active,
                                },
                              })
                            }
                            className={`rounded border px-1.5 py-0.5 font-mono text-[9px] transition-colors ${
                              active
                                ? "border-[#5e72ff]/70 bg-[#5e72ff]/20 text-[#c7d2fe]"
                                : "border-white/[0.08] bg-[#181b23] text-[#666e7e] hover:text-[#c7cdd9]"
                            }`}
                          >
                            {ot.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ── 8. VECTOR DIALS SLOT ─────────────────────────────────── */}
                {resolvedNode.type === "vector" && vectorDialsSlot && (
                  <div className="p-3">{vectorDialsSlot}</div>
                )}

                {/* ── 9. APPEARANCE SECTION ────────────────────────────────── */}
                <div className="space-y-3 p-3">
                  <SectionHeader
                    title="Appearance"
                    badge={
                      activeInteractiveState !== "default" ? (
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[9px] text-sky-300">
                          :{activeInteractiveState}
                        </span>
                      ) : null
                    }
                  />

                  {/* Fill & Text Color */}
                  <div className="space-y-2">
                    <TokenColorPicker
                      label="Fill / Background"
                      value={effectiveStyles.background}
                      gradient={effectiveStyles.backgroundGradient}
                      allowGradient
                      onChange={(val) => handleStylePatch({ background: val })}
                      onGradientChange={(grad) =>
                        handleStylePatch({ backgroundGradient: grad })
                      }
                      placeholder="Transparent"
                    />

                    <TokenColorPicker
                      label="Text Color"
                      value={effectiveStyles.color}
                      onChange={(val) => handleStylePatch({ color: val })}
                      placeholder="Inherit"
                    />
                  </div>

                  {/* Border */}
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-[#9aa2b1]">
                      Border
                    </span>
                    <div className="grid grid-cols-[64px_1fr] gap-1.5">
                      <div className="flex h-7 items-center rounded-md border border-white/[0.08] bg-[#0b0c0f] px-2">
                        <input
                          type="number"
                          min={0}
                          max={24}
                          value={effectiveStyles.borderWidth ?? 0}
                          onChange={(e) =>
                            handleStylePatch({
                              borderWidth: Math.max(0, Number(e.target.value)),
                            })
                          }
                          className="w-full bg-transparent font-mono text-[11px] tabular-nums text-[#f2f4f8] outline-none"
                        />
                        <span className="font-mono text-[9px] text-[#666e7e]">px</span>
                      </div>
                      <TokenColorPicker
                        compact
                        value={effectiveStyles.borderColor}
                        onChange={(val) => handleStylePatch({ borderColor: val })}
                        placeholder="Border color"
                      />
                    </div>
                  </div>

                  {/* Radius + Radius Token Chips */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-medium uppercase tracking-wider text-[#9aa2b1]">
                        Corner Radius
                      </span>
                      <input
                        type="text"
                        placeholder="0px"
                        value={effectiveStyles.borderRadius ?? ""}
                        onChange={(e) =>
                          handleStylePatch({
                            borderRadius: e.target.value || undefined,
                          })
                        }
                        className="h-6 w-24 rounded border border-white/[0.08] bg-[#0b0c0f] px-1.5 text-right font-mono text-[10px] tabular-nums text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => handleStylePatch({ borderRadius: "0px" })}
                        className={`rounded px-1.5 py-0.5 font-mono text-[9px] ${
                          !effectiveStyles.borderRadius ||
                          effectiveStyles.borderRadius === "0px"
                            ? "bg-[#5e72ff] text-white"
                            : "border border-white/[0.06] bg-[#181b23] text-[#9aa2b1] hover:text-white"
                        }`}
                      >
                        0
                      </button>
                      {doc.tokens.radii.map((r) => {
                        const active = effectiveStyles.borderRadius === `var(${r.cssVar})`;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            title={`${r.cssVar}: ${r.value}`}
                            onClick={() =>
                              handleStylePatch({ borderRadius: `var(${r.cssVar})` })
                            }
                            className={`rounded px-1.5 py-0.5 font-mono text-[9px] transition-colors ${
                              active
                                ? "bg-[#5e72ff] text-white"
                                : "border border-white/[0.06] bg-[#181b23] text-[#9aa2b1] hover:border-white/[0.16] hover:text-white"
                            }`}
                          >
                            {r.name.replace(/^Radius\s+/i, "")}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Shadow + Shadow Token Chips */}
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-[#9aa2b1]">
                      Elevation / Shadow
                    </span>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => handleStylePatch({ boxShadow: undefined })}
                        className={`rounded px-2 py-1 text-[10px] ${
                          !effectiveStyles.boxShadow
                            ? "bg-[#5e72ff] text-white"
                            : "border border-white/[0.06] bg-[#181b23] text-[#9aa2b1] hover:text-white"
                        }`}
                      >
                        None
                      </button>
                      {doc.tokens.shadows.map((sh) => {
                        const active = effectiveStyles.boxShadow === `var(${sh.cssVar})`;
                        return (
                          <button
                            key={sh.id}
                            type="button"
                            title={`${sh.cssVar}: ${sh.value}`}
                            onClick={() =>
                              handleStylePatch({ boxShadow: `var(${sh.cssVar})` })
                            }
                            className={`rounded px-2 py-1 text-[10px] transition-colors ${
                              active
                                ? "bg-[#5e72ff] text-white"
                                : "border border-white/[0.06] bg-[#181b23] text-[#9aa2b1] hover:border-white/[0.16] hover:text-white"
                            }`}
                          >
                            {sh.name.replace(/^Shadow\s+/i, "")}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Opacity & Backdrop Blur */}
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-[#9aa2b1]">Opacity</span>
                        <span className="font-mono tabular-nums text-[#e5e9f2]">
                          {Math.round((effectiveStyles.opacity ?? 1) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round((effectiveStyles.opacity ?? 1) * 100)}
                        onChange={(e) =>
                          handleStylePatch({ opacity: Number(e.target.value) / 100 })
                        }
                        className="h-1 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-[#5e72ff]"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-[#9aa2b1]">Glass Blur</span>
                        <span className="font-mono tabular-nums text-[#e5e9f2]">
                          {effectiveStyles.backdropBlur ?? 0}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={48}
                        value={effectiveStyles.backdropBlur ?? 0}
                        onChange={(e) =>
                          handleStylePatch({ backdropBlur: Number(e.target.value) })
                        }
                        className="h-1 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-[#5e72ff]"
                      />
                    </div>
                  </div>

                  {/* Overflow */}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] text-[#9aa2b1]">Overflow</span>
                    <div className="flex rounded border border-white/[0.08] bg-[#0b0c0f] p-0.5 text-[10px]">
                      {(["visible", "hidden", "auto"] as const).map((ov) => (
                        <button
                          key={ov}
                          type="button"
                          onClick={() => handleStylePatch({ overflow: ov })}
                          className={`rounded px-2 py-0.5 capitalize ${
                            (effectiveStyles.overflow ?? "visible") === ov
                              ? "bg-[#202430] text-white"
                              : "text-[#666e7e] hover:text-[#c7cdd9]"
                          }`}
                        >
                          {ov}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* ══════════════════════════════════════════════════════════════════ */}
        {/* PROTOTYPE TAB                                                     */}
        {/* ══════════════════════════════════════════════════════════════════ */}
        {rightTab === "prototype" && (
          <div className="p-3">
            {prototypeDialsSlot ? (
              prototypeDialsSlot
            ) : (
              <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#181b23]/60 px-4 py-10 text-center">
                <Workflow className="mb-2.5 h-5 w-5 text-[#5e72ff]" />
                <div className="text-[12px] font-medium text-[#f2f4f8]">
                  Prototype Interactions
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#666e7e]">
                  Select any button, card, or link to wire click navigation, scroll
                  targets, and interactive transitions.
                </p>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════ */}
        {/* TOKENS TAB (INLINE FLAT DESIGN TOKEN EDITOR)                      */}
        {/* ══════════════════════════════════════════════════════════════════ */}
        {rightTab === "tokens" && (
          <div className="space-y-4 p-3">
            <button
              type="button"
              onClick={() => setActiveSpace("tokens")}
              className="flex w-full items-center justify-between rounded-lg border border-[#5e72ff]/35 bg-[#5e72ff]/12 px-3 py-2 text-left transition-colors hover:bg-[#5e72ff]/20"
            >
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#c7d2fe]">
                  <Sparkles className="h-3.5 w-3.5 text-[#8fa0ff]" />
                  Open Design System Space
                </div>
                <div className="text-[10px] text-[#9aa2b1]">
                  Full token matrix &amp; Type Pairing Specimen Lab
                </div>
              </div>
              <ExternalLink className="h-3.5 w-3.5 text-[#8fa0ff]" />
            </button>

            {/* Quick Colors */}
            <div className="space-y-1.5">
              <SectionHeader
                title="Colors"
                badge={
                  <span className="font-mono text-[9px] text-[#666e7e]">
                    {doc.tokens.colors.length}
                  </span>
                }
              />
              <div className="space-y-1">
                {doc.tokens.colors.map((c) => {
                  const isHex = /^#[0-9a-fA-F]{6}$/.test(c.value);
                  return (
                    <div
                      key={c.id}
                      className="flex items-center gap-2 rounded-md border border-white/[0.06] bg-[#181b23] px-2 py-1.5"
                    >
                      <label className="relative h-5 w-5 shrink-0 cursor-pointer overflow-hidden rounded border border-white/15">
                        <span
                          className="absolute inset-0"
                          style={{ background: c.value }}
                        />
                        <input
                          type="color"
                          value={isHex ? c.value : "#5e72ff"}
                          onChange={(e) =>
                            updateColorToken(c.id, { value: e.target.value })
                          }
                          className="absolute inset-0 cursor-pointer opacity-0"
                        />
                      </label>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11px] font-medium text-[#e5e9f2]">
                          {c.name}
                        </div>
                        <div className="truncate font-mono text-[9px] text-[#666e7e]">
                          {c.cssVar}
                        </div>
                      </div>
                      <input
                        type="text"
                        value={c.value}
                        onChange={(e) =>
                          updateColorToken(c.id, { value: e.target.value })
                        }
                        className="h-6 w-[76px] rounded border border-white/[0.08] bg-[#0b0c0f] px-1.5 font-mono text-[10px] tabular-nums text-[#d4d9e3] outline-none focus:border-[#5e72ff]"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Quick Typography Scale */}
            <div className="space-y-1.5">
              <SectionHeader title="Type Scale" />
              <div className="space-y-1">
                {doc.tokens.typography.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-white/[0.06] bg-[#181b23] px-2.5 py-1.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-medium text-[#f2f4f8]">
                        {t.name}
                      </div>
                      <div
                        className="truncate text-[10px] text-[#9aa2b1]"
                        style={{ fontFamily: `"${t.fontFamily}", sans-serif` }}
                      >
                        {t.fontFamily} · {t.fontWeight}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={10}
                        max={140}
                        value={t.fontSize}
                        onChange={(e) =>
                          updateTypographyToken(t.id, {
                            fontSize: Math.max(10, Number(e.target.value)),
                          })
                        }
                        className="h-6 w-12 rounded border border-white/[0.08] bg-[#0b0c0f] px-1 text-right font-mono text-[10px] tabular-nums text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                      />
                      <span className="font-mono text-[9px] text-[#666e7e]">px</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick Spacing & Radii */}
            <div className="space-y-2">
              <SectionHeader title="Spacing & Radii" />
              <div className="space-y-1.5 rounded-lg border border-white/[0.06] bg-[#181b23] p-2.5">
                {doc.tokens.spacing.slice(0, 6).map((sp) => {
                  const num = parsePxNumber(sp.value);
                  return (
                    <div key={sp.id} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-mono text-[#9aa2b1]">{sp.cssVar}</span>
                        <span className="font-mono tabular-nums text-[#f2f4f8]">
                          {sp.value}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={96}
                        step={2}
                        value={num}
                        onChange={(e) =>
                          updateSpacingToken(sp.id, { value: `${e.target.value}px` })
                        }
                        className="h-1 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-[#5e72ff]"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1.5 rounded-lg border border-white/[0.06] bg-[#181b23] p-2.5">
                {doc.tokens.radii.map((r) => {
                  const num = Math.min(48, parsePxNumber(r.value));
                  const isPill = parsePxNumber(r.value) >= 100;
                  return (
                    <div key={r.id} className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-[#9aa2b1]">
                        {r.cssVar}
                      </span>
                      {isPill ? (
                        <span className="font-mono text-[10px] text-[#8fa0ff]">
                          {r.value}
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0}
                            max={48}
                            value={num}
                            onChange={(e) =>
                              updateRadiusToken(r.id, { value: `${e.target.value}px` })
                            }
                            className="h-1 w-20 cursor-pointer appearance-none rounded-full bg-white/10 accent-[#5e72ff]"
                          />
                          <span className="w-8 text-right font-mono text-[10px] tabular-nums text-[#f2f4f8]">
                            {r.value}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Token Live Info Footer */}
            <div className="flex items-center gap-1.5 rounded-lg border border-white/[0.06] bg-[#0b0c0f] px-2.5 py-2 text-[10px] text-[#666e7e]">
              <Link2 className="h-3 w-3 shrink-0 text-[#5e72ff]" />
              <span>
                All tokens compile live to <code className="text-[#9aa2b1]">:root</code>{" "}
                CSS variables across every page &amp; component.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Subtle Bottom Status Strip */}
      {resolvedNode && (
        <div className="flex h-7 shrink-0 items-center justify-between border-t border-white/[0.08] bg-[#0f1117] px-3 text-[10px] text-[#666e7e]">
          <span className="flex items-center gap-1.5 truncate">
            <Layers className="h-3 w-3 shrink-0 text-[#5e72ff]" />
            <span className="truncate font-mono">{resolvedNode.id}</span>
          </span>
          <span
            className={`font-mono tabular-nums ${
              resolvedNode.positioning.mode !== "flow"
                ? "text-[#f59e0b]"
                : "text-[#848c9d]"
            }`}
          >
            {resolvedNode.positioning.mode.toUpperCase()}
          </span>
        </div>
      )}
    </aside>
  );
}
