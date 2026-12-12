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
  PaperShaderKind,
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
  findHoverGroupAncestor,
  resolveTextStyle,
} from "@/lib/css-compiler";
import { getComponentVariantRootId } from "@/lib/component-resolver";
import { ensureGoogleFontLoaded } from "@/lib/google-fonts";
import { TokenColorPicker } from "@/components/inspector/TokenColorPicker";
import { FontExplorer } from "@/components/inspector/FontExplorer";
import { DialKitPanel } from "@/components/inspector/DialKitPanel";

export interface RightInspectorProps {
  layersSlot?: React.ReactNode;
  vectorDialsSlot?: React.ReactNode;
  prototypeDialsSlot?: React.ReactNode;
}

const INTERACTIVE_STATES: Array<{
  id: InteractiveState;
  label: string;
  dotColor: string;
  activePillClass: string;
}> = [
  {
    id: "default",
    label: "Default",
    dotColor: "#4f46e5",
    activePillClass: "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-900/10",
  },
  {
    id: "hover",
    label: ":hover",
    dotColor: "#e11d48",
    activePillClass: "bg-rose-50 text-rose-700 shadow-xs ring-1 ring-rose-300",
  },
  {
    id: "active",
    label: ":active",
    dotColor: "#4f46e5",
    activePillClass: "bg-indigo-50 text-indigo-700 shadow-xs ring-1 ring-indigo-300",
  },
  {
    id: "focus",
    label: ":focus",
    dotColor: "#059669",
    activePillClass: "bg-emerald-50 text-emerald-700 shadow-xs ring-1 ring-emerald-300",
  },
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
        <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">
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
  layersSlot,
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
          color: "#FFFFFF",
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
    <aside className="flex h-full w-[300px] shrink-0 flex-col border-l border-slate-900/10 bg-white text-slate-900 select-none">
      {/* Top 5-Tab Bar: Design | Dials | Layers | Prototype | Tokens */}
      <div className="flex h-10 shrink-0 items-center border-b border-slate-900/10 bg-white px-1">
        {(
          [
            { id: "design" as const, label: "Design" },
            { id: "dials" as const, label: "Dials" },
            { id: "layers" as const, label: "Layers" },
            { id: "prototype" as const, label: "Proto" },
            { id: "tokens" as const, label: "Tokens" },
          ] as const
        ).map((tab) => {
          const active = rightTab === tab.id;
          const hasLiveDials =
            tab.id === "dials" &&
            Boolean(
              baseNode?.shader ||
                baseNode?.fx ||
                baseNode?.widget ||
                baseNode?.motion ||
                (baseNode?.dials && baseNode.dials.length > 0)
            );
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRightTab(tab.id)}
              className={`relative flex h-full flex-1 items-center justify-center gap-1 text-[10.5px] font-semibold transition-colors cursor-pointer ${
                active ? "text-slate-900" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {tab.label}
              {hasLiveDials && (
                <span className="h-1.5 w-1.5 rounded-full bg-purple-600" />
              )}
              {active && (
                <span className="absolute bottom-0 left-1.5 right-1.5 h-[2px] rounded-full bg-indigo-600" />
              )}
            </button>
          );
        })}
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto flex flex-col">
        {/* ══════════════════════════════════════════════════════════════════ */}
        {/* DIALKIT LIVE PARAMETERS TAB                                       */}
        {/* ══════════════════════════════════════════════════════════════════ */}
        {rightTab === "dials" && <DialKitPanel />}

        {/* ══════════════════════════════════════════════════════════════════ */}
        {/* LAYERS & PAGES TAB                                                */}
        {/* ══════════════════════════════════════════════════════════════════ */}
        {rightTab === "layers" && (
          <div className="flex-1 flex flex-col min-h-0">
            {layersSlot}
          </div>
        )}
        {/* ══════════════════════════════════════════════════════════════════ */}
        {/* DESIGN TAB                                                        */}
        {/* ══════════════════════════════════════════════════════════════════ */}
        {rightTab === "design" && (
          <>
            {/* Multi-Selection State */}
            {selectedNodes.length > 1 && (
              <div className="space-y-4 p-3">
                <div className="rounded-lg border border-slate-900/10 bg-[#F8F9FB] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-slate-900">
                      {selectedNodes.length} Layers Selected
                    </span>
                    <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-indigo-700">
                      MULTI
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Group layers into a CSS Flexbox Auto Layout container or run vector
                    booleans.
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => wrapSelectionInStack("row")}
                      className="flex items-center justify-center gap-1.5 rounded-md border border-slate-900/10 bg-white py-1.5 text-[11px] font-medium text-slate-800 shadow-xs hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      <ArrowRight className="h-3 w-3 text-indigo-600" />
                      Wrap Row
                    </button>
                    <button
                      type="button"
                      onClick={() => wrapSelectionInStack("col")}
                      className="flex items-center justify-center gap-1.5 rounded-md border border-slate-900/10 bg-white py-1.5 text-[11px] font-medium text-slate-800 shadow-xs hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      <ArrowDown className="h-3 w-3 text-indigo-600" />
                      Wrap Col
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={deleteSelected}
                    className="mt-2 w-full rounded-md border border-rose-200 bg-rose-50 py-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                  >
                    Delete Selected
                  </button>
                </div>

                {allSelectedAreVectors && vectorDialsSlot && (
                  <div className="border-t border-slate-900/8 pt-3">{vectorDialsSlot}</div>
                )}
              </div>
            )}

            {/* Empty Selection State */}
            {selectedNodes.length === 0 && (
              <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-slate-900/10 bg-[#F4F5F8]">
                  <MousePointerClick className="h-4 w-4 text-indigo-600" />
                </div>
                <p className="text-[12px] font-semibold text-slate-900">
                  No layer selected
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  Click any frame, text, vector, or component on the canvas to dial
                  Auto Layout, typography, tokens, and responsive overrides.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-1.5 text-[10px] text-slate-600">
                  <span className="rounded border border-slate-900/10 bg-[#F4F5F8] px-2 py-0.5 font-mono">
                    F Frame
                  </span>
                  <span className="rounded border border-slate-900/10 bg-[#F4F5F8] px-2 py-0.5 font-mono">
                    T Text
                  </span>
                  <span className="rounded border border-slate-900/10 bg-[#F4F5F8] px-2 py-0.5 font-mono">
                    P Pen
                  </span>
                </div>
              </div>
            )}

            {/* Single Selected Node Inspector */}
            {baseNode && resolvedNode && (
              <div className="divide-y divide-slate-900/8">
                {/* ── 1. NODE HEADER ───────────────────────────────────────── */}
                <div className="space-y-2.5 p-3">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={baseNode.name}
                      onChange={(e) => updateNode(baseNode.id, { name: e.target.value }, false)}
                      className="h-7 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 text-[12px] font-semibold text-slate-900 outline-none hover:border-slate-900/10 hover:bg-[#F4F5F8] focus:border-indigo-500 focus:bg-white"
                    />
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider ${
                        baseNode.type === "instance"
                          ? "border-purple-200 bg-purple-50 text-purple-700"
                          : baseNode.type === "vector"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-slate-900/10 bg-[#F4F5F8] text-slate-600"
                      }`}
                    >
                      {baseNode.type}
                    </span>
                    <button
                      type="button"
                      title={baseNode.locked ? "Unlock layer" : "Lock layer"}
                      onClick={() => updateNode(baseNode.id, { locked: !baseNode.locked })}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-900/10 bg-[#F4F5F8] text-slate-500 hover:bg-[#EBEDF3] hover:text-slate-900"
                    >
                      {baseNode.locked ? (
                        <Lock className="h-3 w-3 text-amber-600" />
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
                              ? "border-slate-900/10 bg-[#F4F5F8] text-slate-600"
                              : "border-indigo-200 bg-indigo-50 text-indigo-700"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              activeBreakpoint === "desktop"
                                ? "bg-slate-400"
                                : "bg-indigo-600"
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
                            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                            Reset Override
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-700">
                        <Component className="h-2.5 w-2.5" />
                        Master Component
                      </span>
                    )}

                    {baseNode.type !== "instance" && baseNode.parentId !== null && (
                      <button
                        type="button"
                        onClick={() => createComponentFromNode(baseNode.id)}
                        title="Promote to Reusable Component (⌘⌥K)"
                        className="inline-flex items-center gap-1 rounded-md border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-700 transition-colors hover:border-purple-300 hover:bg-purple-100"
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
                  <div className="space-y-3 bg-purple-50/45 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-md border border-purple-200 bg-purple-100/80 px-2 py-0.5 text-[11px] font-semibold text-purple-800">
                          <Component className="h-3 w-3 text-purple-600" />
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
                          setActiveSpace("edit-component");
                          if (masterRoot) setSelectedNodeIds([masterRoot]);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-purple-200 bg-white px-2 py-1 text-[10px] font-semibold text-purple-700 shadow-xs hover:bg-purple-50"
                      >
                        Go to Master
                        <ExternalLink className="h-2.5 w-2.5" />
                      </button>
                    </div>

                    {/* Variant Axes */}
                    {instanceComponent.variantAxes.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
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
                              <span className="truncate text-[11px] font-medium text-slate-600">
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
                                className="h-7 rounded-md border border-purple-200 bg-white px-2 text-[11px] font-medium text-slate-900 outline-none focus:border-purple-500"
                              >
                                {axis.options.map((opt) => (
                                  <option key={opt} value={opt} className="bg-white text-slate-900">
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
                      <div className="space-y-2 border-t border-purple-200/70 pt-2.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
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
                                className="rounded-lg border border-dashed border-purple-300 bg-white p-2"
                              >
                                <div className="flex items-center justify-between text-[10px]">
                                  <span className="font-semibold text-purple-700">
                                    Slot: {prop.label}
                                  </span>
                                  <span className="font-mono text-slate-500">
                                    {slotCount} child{slotCount === 1 ? "" : "ren"}
                                  </span>
                                </div>
                                <div className="mt-1.5 grid grid-cols-2 gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleAddSlotChild(baseNode.id, prop.key, "text")
                                    }
                                    className="flex items-center justify-center gap-1 rounded border border-slate-900/10 bg-[#F4F5F8] py-1 text-[10px] font-medium text-slate-700 hover:border-purple-300 hover:bg-purple-50 hover:text-purple-700"
                                  >
                                    <Plus className="h-2.5 w-2.5" />
                                    Add Text
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleAddSlotChild(baseNode.id, prop.key, "button")
                                    }
                                    className="flex items-center justify-center gap-1 rounded border border-slate-900/10 bg-[#F4F5F8] py-1 text-[10px] font-medium text-slate-700 hover:border-purple-300 hover:bg-purple-50 hover:text-purple-700"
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
                                <span className="font-medium text-slate-700">{prop.label}</span>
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
                                  className="h-3.5 w-3.5 rounded accent-purple-600"
                                />
                              </label>
                            );
                          }

                          return (
                            <div key={prop.id} className="space-y-1">
                              <span className="text-[10px] font-medium text-slate-600">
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
                                className="h-7 w-full rounded-md border border-purple-200 bg-white px-2 text-[11px] text-slate-900 outline-none focus:border-purple-500"
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Reset & Detach */}
                    <div className="grid grid-cols-2 gap-1.5 border-t border-purple-200/70 pt-2">
                      <button
                        type="button"
                        onClick={() => resetInstanceOverrides(baseNode.id)}
                        className="flex items-center justify-center gap-1 rounded-md border border-slate-900/10 bg-white py-1.5 text-[10px] font-medium text-slate-700 shadow-xs hover:bg-[#F4F5F8] hover:text-slate-900"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reset Overrides
                      </button>
                      <button
                        type="button"
                        onClick={() => detachInstance(baseNode.id)}
                        className="flex items-center justify-center gap-1 rounded-md border border-slate-900/10 bg-white py-1.5 text-[10px] font-medium text-slate-700 shadow-xs hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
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
                          className="text-[10px] font-semibold text-amber-700 hover:underline"
                        >
                          Clear :{activeInteractiveState}
                        </button>
                      ) : null
                    }
                  />
                  <div className="grid grid-cols-4 gap-1 rounded-lg border border-slate-900/10 bg-[#F4F5F8] p-0.5">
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
                          className={`relative flex h-6 items-center justify-center rounded-md font-mono text-[10px] font-semibold transition-all ${
                            active
                              ? st.activePillClass
                              : "text-slate-500 hover:text-slate-900"
                          }`}
                        >
                          {st.label}
                          {hasData && (
                            <span
                              className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: st.dotColor }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {activeInteractiveState !== "default" && (
                    <div className="space-y-1.5">
                      <div
                        className={`flex items-center justify-between rounded-md border px-2 py-1.5 text-[10px] ${
                          activeInteractiveState === "hover"
                            ? "border-rose-200 bg-rose-50 text-rose-800"
                            : activeInteractiveState === "active"
                              ? "border-indigo-200 bg-indigo-50 text-indigo-800"
                              : "border-emerald-200 bg-emerald-50 text-emerald-800"
                        }`}
                      >
                        <span className="font-medium">
                          Dialing <code className="font-mono font-semibold">:{activeInteractiveState}</code>{" "}
                          CSS state
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveInteractiveState("default")}
                          className="font-mono text-[9px] font-semibold uppercase tracking-wider opacity-80 hover:opacity-100 hover:underline"
                        >
                          Done
                        </button>
                      </div>

                      {activeInteractiveState === "hover" &&
                        (() => {
                          const groupParent = findHoverGroupAncestor(baseNode, doc.nodes);
                          if (!groupParent) return null;
                          const isGroup = baseNode.hoverTrigger !== "self";
                          return (
                            <div className="flex items-center justify-between gap-2 rounded-md border border-slate-900/10 bg-[#F8F9FB] px-2 py-1.5 text-[10px]">
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-800">
                                  {isGroup ? "Group Hover" : "Self Hover Only"}
                                </div>
                                <div className="truncate text-[9px] text-slate-500">
                                  {isGroup
                                    ? `Triggers when "${groupParent.name}" is hovered`
                                    : `Only triggers when "${baseNode.name}" is hovered`}
                                </div>
                              </div>
                              <div className="flex shrink-0 rounded border border-slate-900/10 bg-white p-0.5 text-[9px] font-semibold">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateNode(baseNode.id, { hoverTrigger: "group" }, true)
                                  }
                                  className={`cursor-pointer rounded px-1.5 py-0.5 ${
                                    isGroup
                                      ? "bg-rose-600 text-white"
                                      : "text-slate-500 hover:text-slate-900"
                                  }`}
                                >
                                  Group
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateNode(baseNode.id, { hoverTrigger: "self" }, true)
                                  }
                                  className={`cursor-pointer rounded px-1.5 py-0.5 ${
                                    !isGroup
                                      ? "bg-slate-800 text-white"
                                      : "text-slate-500 hover:text-slate-900"
                                  }`}
                                >
                                  Self
                                </button>
                              </div>
                            </div>
                          );
                        })()}
                    </div>
                  )}
                </div>

                {/* ── 4. AUTO LAYOUT SECTION (STACK / GRID) ────────────────── */}
                {(resolvedNode.type === "stack" || resolvedNode.type === "grid") && (
                  <div className="space-y-3 p-3">
                    <SectionHeader
                      title="Auto Layout"
                      badge={
                        <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-indigo-700">
                          {resolvedNode.type === "stack" ? "FLEX" : "GRID"}
                        </span>
                      }
                      action={
                        <div className="flex rounded-md border border-slate-900/10 bg-[#F4F5F8] p-0.5 text-[10px]">
                          <button
                            type="button"
                            onClick={() => handleConvertContainer("stack")}
                            className={`flex items-center gap-1 rounded px-1.5 py-0.5 font-medium ${
                              resolvedNode.type === "stack"
                                ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-900/10"
                                : "text-slate-500 hover:text-slate-800"
                            }`}
                          >
                            <LayoutList className="h-2.5 w-2.5" />
                            Stack
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConvertContainer("grid")}
                            className={`flex items-center gap-1 rounded px-1.5 py-0.5 font-medium ${
                              resolvedNode.type === "grid"
                                ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-900/10"
                                : "text-slate-500 hover:text-slate-800"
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
                          <div className="grid flex-1 grid-cols-2 gap-1 rounded-md border border-slate-900/10 bg-[#F4F5F8] p-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateNodeForBreakpoint(baseNode.id, {
                                  stack: { direction: "row" },
                                })
                              }
                              className={`flex h-6 items-center justify-center gap-1 rounded text-[10px] font-semibold ${
                                resolvedNode.stack.direction === "row"
                                  ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-900/10"
                                  : "text-slate-500 hover:text-slate-900"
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
                              className={`flex h-6 items-center justify-center gap-1 rounded text-[10px] font-semibold ${
                                resolvedNode.stack.direction === "col"
                                  ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-900/10"
                                  : "text-slate-500 hover:text-slate-900"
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
                            className={`flex h-7 items-center gap-1 rounded-md border px-2 text-[10px] font-semibold transition-colors ${
                              resolvedNode.stack.wrap
                                ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                                : "border-slate-900/10 bg-[#F4F5F8] text-slate-600 hover:bg-[#EBEDF3] hover:text-slate-900"
                            }`}
                          >
                            <WrapText className="h-3 w-3" />
                            Wrap
                          </button>
                        </div>

                        {/* 3x3 Alignment Matrix + Justify Selector */}
                        <div className="grid grid-cols-[84px_1fr] gap-2.5">
                          <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-900/10 bg-[#F4F5F8] p-1.5">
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
                                        ? "bg-indigo-600 shadow-xs"
                                        : "bg-slate-900/6 hover:bg-slate-900/15"
                                    }`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        isActive ? "bg-white" : "bg-slate-400"
                                      }`}
                                    />
                                  </button>
                                );
                              })
                            )}
                          </div>

                          <div className="space-y-1.5">
                            <div>
                              <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wider text-slate-500">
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
                                className="h-7 w-full rounded-md border border-slate-900/10 bg-[#F4F5F8] px-2 text-[11px] text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                              >
                                <option value="start" className="bg-white text-slate-900">Start</option>
                                <option value="center" className="bg-white text-slate-900">Center</option>
                                <option value="end" className="bg-white text-slate-900">End</option>
                                <option value="between" className="bg-white text-slate-900">
                                  Space Between
                                </option>
                                <option value="around" className="bg-white text-slate-900">
                                  Space Around
                                </option>
                              </select>
                            </div>
                            <div>
                              <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wider text-slate-500">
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
                                className="h-7 w-full rounded-md border border-slate-900/10 bg-[#F4F5F8] px-2 text-[11px] text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                              >
                                <option value="start" className="bg-white text-slate-900">Start</option>
                                <option value="center" className="bg-white text-slate-900">Center</option>
                                <option value="end" className="bg-white text-slate-900">End</option>
                                <option value="stretch" className="bg-white text-slate-900">Stretch</option>
                                <option value="baseline" className="bg-white text-slate-900">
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
                          <span className="mb-1 block text-[10px] font-medium text-slate-600">
                            Columns
                          </span>
                          <div className="flex h-7 items-center rounded-md border border-slate-900/10 bg-[#F4F5F8]">
                            <button
                              type="button"
                              onClick={() =>
                                updateNodeForBreakpoint(baseNode.id, {
                                  grid: {
                                    columns: Math.max(1, (resolvedNode.grid?.columns ?? 2) - 1),
                                  },
                                })
                              }
                              className="flex h-full w-7 items-center justify-center text-slate-600 hover:text-slate-900"
                            >
                              −
                            </button>
                            <span className="flex-1 text-center font-mono text-[11px] font-semibold tabular-nums text-slate-900">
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
                              className="flex h-full w-7 items-center justify-center text-slate-600 hover:text-slate-900"
                            >
                              +
                            </button>
                          </div>
                        </div>
                        <div>
                          <span className="mb-1 block text-[10px] font-medium text-slate-600">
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
                            className="h-7 w-full rounded-md border border-slate-900/10 bg-[#F4F5F8] px-2 text-[11px] text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                          >
                            <option value="stretch" className="bg-white text-slate-900">Stretch</option>
                            <option value="start" className="bg-white text-slate-900">Start</option>
                            <option value="center" className="bg-white text-slate-900">Center</option>
                            <option value="end" className="bg-white text-slate-900">End</option>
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
                            <span className="text-[10px] font-medium text-slate-600">Gap</span>
                            <div className="flex items-center gap-1">
                              {gapVar && (
                                <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-mono text-[9px] font-medium text-indigo-700">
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
                                className="h-6 w-20 rounded border border-slate-900/10 bg-[#F4F5F8] px-1.5 text-right font-mono text-[10px] tabular-nums text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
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
                                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-medium tabular-nums transition-colors ${
                                    active
                                      ? "bg-indigo-600 text-white shadow-xs"
                                      : "border border-slate-900/10 bg-[#F4F5F8] text-slate-600 hover:border-slate-900/20 hover:bg-[#EBEDF3] hover:text-slate-900"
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
                            <span className="text-[10px] font-medium text-slate-600">Padding</span>
                            <button
                              type="button"
                              onClick={() => setSplitPadding((s) => !s)}
                              className="text-[9px] font-semibold text-indigo-600 hover:underline"
                            >
                              {splitPadding ? "Uniform" : "4-sided"}
                            </button>
                          </div>

                          {!splitPadding ? (
                            <input
                              type="text"
                              value={padTop}
                              onChange={(e) => handleUniformPadding(e.target.value)}
                              className="h-7 w-full rounded-md border border-slate-900/10 bg-[#F4F5F8] px-2 font-mono text-[11px] tabular-nums text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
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
                                  className="flex h-7 items-center rounded-md border border-slate-900/10 bg-[#F4F5F8] px-1.5 focus-within:border-indigo-500 focus-within:bg-white"
                                >
                                  <span className="mr-1.5 font-mono text-[9px] font-semibold text-slate-400">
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
                                    className="min-w-0 flex-1 bg-transparent font-mono text-[10px] tabular-nums text-slate-900 outline-none"
                                  />
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="flex flex-wrap gap-1">
                            <button
                              type="button"
                              onClick={() => handleUniformPadding("0px")}
                              className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-medium ${
                                padTop === "0px"
                                  ? "bg-indigo-600 text-white shadow-xs"
                                  : "border border-slate-900/10 bg-[#F4F5F8] text-slate-600 hover:bg-[#EBEDF3] hover:text-slate-900"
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
                                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-medium tabular-nums transition-colors ${
                                    active
                                      ? "bg-indigo-600 text-white shadow-xs"
                                      : "border border-slate-900/10 bg-[#F4F5F8] text-slate-600 hover:border-slate-900/20 hover:bg-[#EBEDF3] hover:text-slate-900"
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
                    <div className="flex items-center justify-between text-[10px] font-medium text-slate-600">
                      <span>Width</span>
                      <div className="flex rounded border border-slate-900/10 bg-[#F4F5F8] p-0.5">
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
                            className={`rounded px-2 py-0.5 text-[9px] font-semibold capitalize transition-colors ${
                              resolvedNode.sizing.widthMode === m
                                ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-900/10"
                                : "text-slate-500 hover:text-slate-900"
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
                          className="h-7 flex-1 rounded-md border border-slate-900/10 bg-[#F4F5F8] px-2 font-mono text-[11px] tabular-nums text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                        />
                        <span className="font-mono text-[10px] text-slate-500">px</span>
                      </div>
                    )}
                  </div>

                  {/* Height */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-medium text-slate-600">
                      <span>Height</span>
                      <div className="flex rounded border border-slate-900/10 bg-[#F4F5F8] p-0.5">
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
                            className={`rounded px-2 py-0.5 text-[9px] font-semibold capitalize transition-colors ${
                              resolvedNode.sizing.heightMode === m
                                ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-900/10"
                                : "text-slate-500 hover:text-slate-900"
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
                          className="h-7 flex-1 rounded-md border border-slate-900/10 bg-[#F4F5F8] px-2 font-mono text-[11px] tabular-nums text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                        />
                        <span className="font-mono text-[10px] text-slate-500">px</span>
                      </div>
                    )}
                  </div>

                  {/* Optional Max Width */}
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <div>
                      <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wider text-slate-500">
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
                        className="h-7 w-full rounded-md border border-slate-900/10 bg-[#F4F5F8] px-2 font-mono text-[11px] tabular-nums text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:bg-white"
                      />
                    </div>
                    <div>
                      <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wider text-slate-500">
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
                        className="h-7 w-full rounded-md border border-slate-900/10 bg-[#F4F5F8] px-2 font-mono text-[11px] tabular-nums text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:bg-white"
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
                        <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-amber-800">
                          {resolvedNode.positioning.mode}
                        </span>
                      ) : null
                    }
                  />

                  {resolvedNode.positioning.mode === "flow" ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between rounded-lg border border-indigo-200 bg-indigo-50/75 px-2.5 py-2">
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-indigo-600" />
                          <div>
                            <div className="text-[11px] font-semibold text-indigo-800">
                              In Auto Layout Flow
                            </div>
                            <div className="text-[9px] text-indigo-600/85">
                              Strict HTML/CSS document flow
                            </div>
                          </div>
                        </div>
                      </div>

                      {baseNode.parentId !== null && (
                        <button
                          type="button"
                          onClick={() => toggleAbsolutePosition(baseNode.id)}
                          className="flex w-full items-center justify-between rounded-md border border-slate-900/10 bg-[#F4F5F8] px-2.5 py-1.5 text-[10px] font-medium text-slate-700 transition-colors hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
                        >
                          <span className="flex items-center gap-1.5">
                            <Pin className="h-3 w-3 text-amber-600" />
                            Detach to Absolute / Sticky
                          </span>
                          <span className="font-mono text-[9px] text-slate-400">⇧⌥P</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2.5 rounded-lg border border-amber-300 bg-amber-50/80 p-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex rounded border border-amber-300/80 bg-white p-0.5 text-[10px]">
                          {(["absolute", "sticky"] as const).map((pm) => (
                            <button
                              key={pm}
                              type="button"
                              onClick={() =>
                                updateNodeForBreakpoint(baseNode.id, {
                                  positioning: { mode: pm },
                                })
                              }
                              className={`rounded px-2 py-0.5 capitalize transition-colors ${
                                resolvedNode.positioning.mode === pm
                                  ? "bg-amber-500 font-semibold text-white shadow-xs"
                                  : "text-amber-800 hover:bg-amber-50"
                              }`}
                            >
                              {pm}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleAbsolutePosition(baseNode.id)}
                          className="rounded border border-indigo-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-50"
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
                            className="flex h-7 items-center rounded-md border border-amber-300/70 bg-white px-2 focus-within:border-amber-500"
                          >
                            <span className="mr-1.5 w-8 text-[9px] font-semibold text-amber-800">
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
                              className="min-w-0 flex-1 bg-transparent text-right font-mono text-[10px] tabular-nums text-slate-900 placeholder-slate-400 outline-none"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold text-amber-800">Z-Index</span>
                        <input
                          type="number"
                          value={resolvedNode.positioning.zIndex ?? 10}
                          onChange={(e) =>
                            updateNodeForBreakpoint(baseNode.id, {
                              positioning: { zIndex: Number(e.target.value) },
                            })
                          }
                          className="h-7 w-20 rounded-md border border-amber-300/70 bg-white px-2 text-right font-mono text-[10px] tabular-nums text-slate-900 outline-none focus:border-amber-500"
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
                          <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-indigo-700">
                            STYLE
                          </span>
                        ) : null
                      }
                    />

                    {/* Typography Token Selector */}
                    <div className="space-y-1">
                      <span className="text-[10px] font-medium text-slate-600">Type Style Token</span>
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
                        className="h-8 w-full rounded-md border border-slate-900/10 bg-[#F4F5F8] px-2 text-[11px] text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                      >
                        <option value="" className="bg-white text-slate-900">
                          Custom / Detached
                        </option>
                        {doc.tokens.typography.map((t) => (
                          <option key={t.id} value={t.id} className="bg-white text-slate-900">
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
                        <span className="mb-1 block text-[10px] font-medium text-slate-600">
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
                          className="h-7 w-full rounded-md border border-slate-900/10 bg-[#F4F5F8] px-2 font-mono text-[11px] tabular-nums text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                        />
                      </div>
                      <div>
                        <span className="mb-1 block text-[10px] font-medium text-slate-600">
                          Weight
                        </span>
                        <select
                          value={resolvedText.fontWeight}
                          onChange={(e) =>
                            handleTextStylePatch({ fontWeight: Number(e.target.value) })
                          }
                          className="h-7 w-full rounded-md border border-slate-900/10 bg-[#F4F5F8] px-2 font-mono text-[11px] text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                        >
                          {[100, 200, 300, 400, 500, 600, 700, 800, 900].map((w) => (
                            <option key={w} value={w} className="bg-white text-slate-900">
                              {w}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Line Height & Letter Spacing */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="mb-1 block text-[10px] font-medium text-slate-600">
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
                          className="h-7 w-full rounded-md border border-slate-900/10 bg-[#F4F5F8] px-2 font-mono text-[11px] tabular-nums text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                        />
                      </div>
                      <div>
                        <span className="mb-1 block text-[10px] font-medium text-slate-600">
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
                          className="h-7 w-full rounded-md border border-slate-900/10 bg-[#F4F5F8] px-2 font-mono text-[11px] tabular-nums text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                        />
                      </div>
                    </div>

                    {/* Alignment, Case & Italic */}
                    <div className="flex items-center gap-1.5">
                      <div className="flex flex-1 rounded-md border border-slate-900/10 bg-[#F4F5F8] p-0.5">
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
                                  ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-900/10"
                                  : "text-slate-500 hover:text-slate-900"
                              }`}
                            >
                              <Icon className="h-3 w-3" />
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex rounded-md border border-slate-900/10 bg-[#F4F5F8] p-0.5 text-[10px]">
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
                              className={`h-6 rounded px-1.5 font-mono font-medium ${
                                active
                                  ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-900/10"
                                  : "text-slate-500 hover:text-slate-900"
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
                            ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                            : "border-slate-900/10 bg-[#F4F5F8] text-slate-600 hover:bg-[#EBEDF3] hover:text-slate-900"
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
                            className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-medium transition-colors ${
                              active
                                ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                                : "border-slate-900/10 bg-[#F4F5F8] text-slate-500 hover:text-slate-900"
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
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                            activeInteractiveState === "hover"
                              ? "border-rose-200 bg-rose-50 text-rose-700"
                              : activeInteractiveState === "active"
                                ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700"
                          }`}
                        >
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
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Border
                    </span>
                    <div className="grid grid-cols-[64px_1fr] gap-1.5">
                      <div className="flex h-7 items-center rounded-md border border-slate-900/10 bg-[#F4F5F8] px-2 focus-within:border-indigo-500 focus-within:bg-white">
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
                          className="w-full bg-transparent font-mono text-[11px] tabular-nums text-slate-900 outline-none"
                        />
                        <span className="font-mono text-[9px] text-slate-400">px</span>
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
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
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
                        className="h-6 w-24 rounded border border-slate-900/10 bg-[#F4F5F8] px-1.5 text-right font-mono text-[10px] tabular-nums text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:bg-white"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => handleStylePatch({ borderRadius: "0px" })}
                        className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-medium ${
                          !effectiveStyles.borderRadius ||
                          effectiveStyles.borderRadius === "0px"
                            ? "bg-indigo-600 text-white shadow-xs"
                            : "border border-slate-900/10 bg-[#F4F5F8] text-slate-600 hover:bg-[#EBEDF3] hover:text-slate-900"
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
                            className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-medium transition-colors ${
                              active
                                ? "bg-indigo-600 text-white shadow-xs"
                                : "border border-slate-900/10 bg-[#F4F5F8] text-slate-600 hover:border-slate-900/20 hover:bg-[#EBEDF3] hover:text-slate-900"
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
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Elevation / Shadow
                    </span>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => handleStylePatch({ boxShadow: undefined })}
                        className={`rounded px-2 py-1 text-[10px] font-medium ${
                          !effectiveStyles.boxShadow
                            ? "bg-indigo-600 text-white shadow-xs"
                            : "border border-slate-900/10 bg-[#F4F5F8] text-slate-600 hover:bg-[#EBEDF3] hover:text-slate-900"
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
                            className={`rounded px-2 py-1 text-[10px] font-medium transition-colors ${
                              active
                                ? "bg-indigo-600 text-white shadow-xs"
                                : "border border-slate-900/10 bg-[#F4F5F8] text-slate-600 hover:border-slate-900/20 hover:bg-[#EBEDF3] hover:text-slate-900"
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
                        <span className="font-medium text-slate-600">Opacity</span>
                        <span className="font-mono tabular-nums text-slate-900">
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
                        className="h-1 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-indigo-600"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-medium text-slate-600">Glass Blur</span>
                        <span className="font-mono tabular-nums text-slate-900">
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
                        className="h-1 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-indigo-600"
                      />
                    </div>
                  </div>

                  {/* Overflow */}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-medium text-slate-600">Overflow</span>
                    <div className="flex rounded border border-slate-900/10 bg-[#F4F5F8] p-0.5 text-[10px]">
                      {(["visible", "hidden", "auto"] as const).map((ov) => (
                        <button
                          key={ov}
                          type="button"
                          onClick={() => handleStylePatch({ overflow: ov })}
                          className={`rounded px-2 py-0.5 font-medium capitalize ${
                            (effectiveStyles.overflow ?? "visible") === ov
                              ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-900/10"
                              : "text-slate-500 hover:text-slate-900"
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

            {/* Paper Shaders (WebGL), Studio FX & Motion (motion/react) */}
            {baseNode &&
              (baseNode.type === "stack" ||
                baseNode.type === "grid" ||
                baseNode.type === "instance") && (
              <div className="border-b border-slate-900/10 px-3 py-3">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Shaders, FX & Motion
                  </span>
                  <span className="rounded bg-purple-50 px-1.5 py-0.5 font-mono text-[9px] font-medium text-purple-700">
                    paper · fx · motion
                  </span>
                </div>

                {/* Paper Shaders (@paper-design/shaders-react) directly in Design sidebar */}
                {(baseNode.type === "stack" || baseNode.type === "grid") && (
                  <div className="space-y-2 pb-3 mb-2.5 border-b border-slate-900/8">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-medium text-slate-600">Paper Shader</span>
                      <select
                        value={baseNode.shader?.kind ?? "none"}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === "none") {
                            updateNode(baseNode.id, { shader: null }, true);
                          } else {
                            const accentHex =
                              doc.tokens.colors.find((c) => c.cssVar === "--color-accent")?.value ??
                              "#4F46E5";
                            updateNode(
                              baseNode.id,
                              {
                                shader: {
                                  kind: val as PaperShaderKind,
                                  colors: baseNode.shader?.colors ?? [
                                    accentHex,
                                    "#9333EA",
                                    "#0F172A",
                                    "#38BDF8",
                                  ],
                                  colorBack: baseNode.shader?.colorBack ?? "#0F172A",
                                  speed: baseNode.shader?.speed ?? 0.85,
                                  scale: baseNode.shader?.scale ?? 1,
                                  distortion: baseNode.shader?.distortion ?? 0.65,
                                  swirl: baseNode.shader?.swirl ?? 0.25,
                                  opacity: baseNode.shader?.opacity ?? 1,
                                },
                              },
                              true
                            );
                          }
                        }}
                        className="rounded border border-slate-900/12 bg-white px-2 py-1 text-[10px] font-medium text-slate-800 outline-none focus:border-purple-500"
                      >
                        <option value="none">None</option>
                        <option value="mesh-gradient">Mesh Gradient</option>
                        <option value="grain-gradient">Grain Gradient</option>
                        <option value="dithering">Dithering</option>
                        <option value="dot-orbit">Dot Orbit</option>
                        <option value="dot-grid">Dot Grid</option>
                        <option value="warp">Warp</option>
                        <option value="neuro-noise">Neuro Noise</option>
                        <option value="liquid-metal">Liquid Metal</option>
                        <option value="god-rays">God Rays</option>
                        <option value="smoke-ring">Smoke Ring</option>
                        <option value="metaballs">Metaballs</option>
                        <option value="pulsing-border">Pulsing Border</option>
                      </select>
                    </div>

                    {baseNode.shader && (
                      <div className="space-y-2 rounded-lg border border-purple-200/70 bg-purple-50/35 p-2">
                        {/* Palette Swatches */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            {(
                              baseNode.shader.colors ?? ["#4F46E5", "#9333EA", "#0F172A", "#38BDF8"]
                            ).map((col, idx) => (
                              <label
                                key={idx}
                                className="relative h-4 w-4 cursor-pointer overflow-hidden rounded border border-slate-900/15 shadow-xs"
                                style={{ background: col }}
                                title={`Shader color ${idx + 1}: ${col}`}
                              >
                                <input
                                  type="color"
                                  value={/^#[0-9a-f]{6}$/i.test(col) ? col : "#4F46E5"}
                                  onChange={(e) => {
                                    const next = [
                                      ...(baseNode.shader?.colors ?? [
                                        "#4F46E5",
                                        "#9333EA",
                                        "#0F172A",
                                        "#38BDF8",
                                      ]),
                                    ];
                                    next[idx] = e.target.value;
                                    updateNode(
                                      baseNode.id,
                                      { shader: { ...baseNode.shader!, colors: next } },
                                      false
                                    );
                                  }}
                                  className="absolute inset-0 cursor-pointer opacity-0"
                                />
                              </label>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const acc =
                                doc.tokens.colors.find((c) => c.cssVar === "--color-accent")
                                  ?.value ?? "#4F46E5";
                              updateNode(
                                baseNode.id,
                                {
                                  shader: {
                                    ...baseNode.shader!,
                                    colors: [acc, "#9333EA", "#0F172A", "#38BDF8"],
                                  },
                                },
                                true
                              );
                            }}
                            className="cursor-pointer font-mono text-[9px] font-semibold text-purple-700 hover:underline"
                          >
                            Sync Token
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[9px] text-slate-600">
                              <span>Speed</span>
                              <span className="font-mono">
                                {(baseNode.shader.speed ?? 0.85).toFixed(2)}×
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={3}
                              step={0.05}
                              value={baseNode.shader.speed ?? 0.85}
                              onChange={(e) =>
                                updateNode(
                                  baseNode.id,
                                  {
                                    shader: {
                                      ...baseNode.shader!,
                                      speed: Number(e.target.value),
                                    },
                                  },
                                  false
                                )
                              }
                              className="h-1 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-purple-600"
                            />
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[9px] text-slate-600">
                              <span>Scale</span>
                              <span className="font-mono">
                                {(baseNode.shader.scale ?? 1).toFixed(2)}×
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0.2}
                              max={3}
                              step={0.05}
                              value={baseNode.shader.scale ?? 1}
                              onChange={(e) =>
                                updateNode(
                                  baseNode.id,
                                  {
                                    shader: {
                                      ...baseNode.shader!,
                                      scale: Number(e.target.value),
                                    },
                                  },
                                  false
                                )
                              }
                              className="h-1 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-purple-600"
                            />
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[9px] text-slate-600">
                              <span>Distortion</span>
                              <span className="font-mono">
                                {(baseNode.shader.distortion ?? 0.65).toFixed(2)}
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={1.5}
                              step={0.05}
                              value={baseNode.shader.distortion ?? 0.65}
                              onChange={(e) =>
                                updateNode(
                                  baseNode.id,
                                  {
                                    shader: {
                                      ...baseNode.shader!,
                                      distortion: Number(e.target.value),
                                    },
                                  },
                                  false
                                )
                              }
                              className="h-1 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-purple-600"
                            />
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[9px] text-slate-600">
                              <span>Opacity</span>
                              <span className="font-mono">
                                {Math.round((baseNode.shader.opacity ?? 1) * 100)}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={10}
                              max={100}
                              step={1}
                              value={Math.round((baseNode.shader.opacity ?? 1) * 100)}
                              onChange={(e) =>
                                updateNode(
                                  baseNode.id,
                                  {
                                    shader: {
                                      ...baseNode.shader!,
                                      opacity: Number(e.target.value) / 100,
                                    },
                                  },
                                  false
                                )
                              }
                              className="h-1 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-purple-600"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Surface Interactive Canvas FX */}
                {(baseNode.type === "stack" || baseNode.type === "grid") && (
                  <div className="space-y-2 pb-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-medium text-slate-600">Surface FX</span>
                      <select
                        value={baseNode.fx?.kind ?? "none"}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === "none") {
                            updateNode(baseNode.id, { fx: null }, true);
                          } else {
                            updateNode(
                              baseNode.id,
                              {
                                fx: {
                                  kind: val as NonNullable<typeof baseNode.fx>["kind"],
                                  cellSize: baseNode.fx?.cellSize ?? 18,
                                  intensity: baseNode.fx?.intensity ?? 0.85,
                                  speed: baseNode.fx?.speed ?? 1.0,
                                  interactive: true,
                                },
                              },
                              true
                            );
                          }
                        }}
                        className="rounded border border-slate-900/12 bg-white px-2 py-1 text-[10px] font-medium text-slate-800 outline-none focus:border-indigo-500"
                      >
                        <option value="none">None</option>
                        <option value="pixel-grid">Pixel Grid (Cursor)</option>
                        <option value="dot-matrix">Dot Matrix (Cursor)</option>
                        <option value="spotlight">Cursor Spotlight</option>
                        <option value="gradient-mesh">Gradient Mesh</option>
                        <option value="grid-ripple">Grid Ripple</option>
                        <option value="particles">Floating Particles</option>
                      </select>
                    </div>

                    {baseNode.fx && (
                      <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-900/8 bg-[#F8F9FB] p-2">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[9px] text-slate-600">
                            <span>Intensity</span>
                            <span className="font-mono">{Math.round((baseNode.fx.intensity ?? 0.85) * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min={10}
                            max={100}
                            value={Math.round((baseNode.fx.intensity ?? 0.85) * 100)}
                            onChange={(e) =>
                              updateNode(
                                baseNode.id,
                                { fx: { ...baseNode.fx!, intensity: Number(e.target.value) / 100 } },
                                false
                              )
                            }
                            className="h-1 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-indigo-600"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[9px] text-slate-600">
                            <span>Cell Size</span>
                            <span className="font-mono">{baseNode.fx.cellSize ?? 18}px</span>
                          </div>
                          <input
                            type="range"
                            min={10}
                            max={40}
                            value={baseNode.fx.cellSize ?? 18}
                            onChange={(e) =>
                              updateNode(
                                baseNode.id,
                                { fx: { ...baseNode.fx!, cellSize: Number(e.target.value) } },
                                false
                              )
                            }
                            className="h-1 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-indigo-600"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Motion (motion/react) */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <span className="text-[9px] font-medium text-slate-500">Motion Preset</span>
                    <select
                      value={baseNode.motion?.preset ?? "none"}
                      onChange={(e) =>
                        updateNode(
                          baseNode.id,
                          {
                            motion: {
                              ...(baseNode.motion ?? {}),
                              preset: e.target.value as NonNullable<typeof baseNode.motion>["preset"],
                            },
                          },
                          true
                        )
                      }
                      className="w-full rounded border border-slate-900/12 bg-white px-1.5 py-1 text-[10px] font-medium text-slate-800 outline-none focus:border-indigo-500"
                    >
                      <option value="none">None</option>
                      <option value="fade-up">Fade Up</option>
                      <option value="scale-in">Scale In</option>
                      <option value="float">Float Loop</option>
                      <option value="pulse">Pulse Loop</option>
                      <option value="shimmer">Shimmer</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[9px] font-medium text-slate-500">Hover Physics</span>
                    <select
                      value={baseNode.motion?.hoverEffect ?? "none"}
                      onChange={(e) =>
                        updateNode(
                          baseNode.id,
                          {
                            motion: {
                              ...(baseNode.motion ?? {}),
                              hoverEffect: e.target.value as NonNullable<typeof baseNode.motion>["hoverEffect"],
                              tapEffect: e.target.value === "none" ? "none" : (baseNode.motion?.tapEffect ?? "press"),
                            },
                          },
                          true
                        )
                      }
                      className="w-full rounded border border-slate-900/12 bg-white px-1.5 py-1 text-[10px] font-medium text-slate-800 outline-none focus:border-indigo-500"
                    >
                      <option value="none">None</option>
                      <option value="lift">Spring Lift</option>
                      <option value="scale">Spring Scale</option>
                      <option value="glow">Glow Lift</option>
                      <option value="tilt">Micro Tilt</option>
                    </select>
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
              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-900/10 bg-[#F8F9FB] px-4 py-10 text-center">
                <Workflow className="mb-2.5 h-5 w-5 text-indigo-600" />
                <div className="text-[12px] font-semibold text-slate-900">
                  Prototype Interactions
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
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
              className="flex w-full items-center justify-between rounded-lg border border-indigo-200 bg-indigo-50/80 px-3 py-2 text-left transition-colors hover:bg-indigo-100/80"
            >
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-800">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                  Open Design System Space
                </div>
                <div className="text-[10px] text-indigo-700/80">
                  Full token matrix &amp; Type Pairing Specimen Lab
                </div>
              </div>
              <ExternalLink className="h-3.5 w-3.5 text-indigo-600" />
            </button>

            {/* Quick Colors */}
            <div className="space-y-1.5">
              <SectionHeader
                title="Colors"
                badge={
                  <span className="font-mono text-[9px] text-slate-400">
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
                      className="flex items-center gap-2 rounded-md border border-slate-900/8 bg-[#F8F9FB] px-2 py-1.5"
                    >
                      <label className="relative h-5 w-5 shrink-0 cursor-pointer overflow-hidden rounded ring-1 ring-slate-900/15">
                        <span
                          className="absolute inset-0"
                          style={{ background: c.value }}
                        />
                        <input
                          type="color"
                          value={isHex ? c.value : "#4f46e5"}
                          onChange={(e) =>
                            updateColorToken(c.id, { value: e.target.value })
                          }
                          className="absolute inset-0 cursor-pointer opacity-0"
                        />
                      </label>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11px] font-medium text-slate-900">
                          {c.name}
                        </div>
                        <div className="truncate font-mono text-[9px] text-slate-500">
                          {c.cssVar}
                        </div>
                      </div>
                      <input
                        type="text"
                        value={c.value}
                        onChange={(e) =>
                          updateColorToken(c.id, { value: e.target.value })
                        }
                        className="h-6 w-[76px] rounded border border-slate-900/10 bg-white px-1.5 font-mono text-[10px] tabular-nums text-slate-900 outline-none focus:border-indigo-500"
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
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-900/8 bg-[#F8F9FB] px-2.5 py-1.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-semibold text-slate-900">
                        {t.name}
                      </div>
                      <div
                        className="truncate text-[10px] text-slate-500"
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
                        className="h-6 w-12 rounded border border-slate-900/10 bg-white px-1 text-right font-mono text-[10px] tabular-nums text-slate-900 outline-none focus:border-indigo-500"
                      />
                      <span className="font-mono text-[9px] text-slate-400">px</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick Spacing & Radii */}
            <div className="space-y-2">
              <SectionHeader title="Spacing & Radii" />
              <div className="space-y-1.5 rounded-lg border border-slate-900/8 bg-[#F8F9FB] p-2.5">
                {doc.tokens.spacing.slice(0, 6).map((sp) => {
                  const num = parsePxNumber(sp.value);
                  return (
                    <div key={sp.id} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-mono text-slate-600">{sp.cssVar}</span>
                        <span className="font-mono tabular-nums font-medium text-slate-900">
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
                        className="h-1 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-indigo-600"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1.5 rounded-lg border border-slate-900/8 bg-[#F8F9FB] p-2.5">
                {doc.tokens.radii.map((r) => {
                  const num = Math.min(48, parsePxNumber(r.value));
                  const isPill = parsePxNumber(r.value) >= 100;
                  return (
                    <div key={r.id} className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-slate-600">
                        {r.cssVar}
                      </span>
                      {isPill ? (
                        <span className="font-mono text-[10px] font-semibold text-indigo-600">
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
                            className="h-1 w-20 cursor-pointer appearance-none rounded-full bg-slate-200 accent-indigo-600"
                          />
                          <span className="w-8 text-right font-mono text-[10px] tabular-nums font-medium text-slate-900">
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
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-900/8 bg-[#F8F9FB] px-2.5 py-2 text-[10px] text-slate-500">
              <Link2 className="h-3 w-3 shrink-0 text-indigo-600" />
              <span>
                All tokens compile live to <code className="font-mono text-slate-700">:root</code>{" "}
                CSS variables across every page &amp; component.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Subtle Bottom Status Strip */}
      {resolvedNode && (
        <div className="flex h-7 shrink-0 items-center justify-between border-t border-slate-900/8 bg-[#F8F9FB] px-3 text-[10px] text-slate-500">
          <span className="flex items-center gap-1.5 truncate">
            <Layers className="h-3 w-3 shrink-0 text-indigo-600" />
            <span className="truncate font-mono">{resolvedNode.id}</span>
          </span>
          <span
            className={`font-mono tabular-nums ${
              resolvedNode.positioning.mode !== "flow"
                ? "font-semibold text-amber-700"
                : "text-slate-500"
            }`}
          >
            {resolvedNode.positioning.mode.toUpperCase()}
          </span>
        </div>
      )}
    </aside>
  );
}
