"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Component,
  Layers,
  MousePointerClick,
  Plus,
  Sparkles,
  SquarePlus,
} from "lucide-react";
import type {
  ComponentDefinition,
  DesignDocument,
  InteractiveState,
  SceneNode,
} from "@/types/document";
import { useStudioStore } from "@/store/studio-store";
import {
  compileInteractiveStateCss,
  compileNodeToReactStyle,
  compileTokensToCssVariables,
} from "@/lib/css-compiler";
import {
  getAllComponentInstances,
  getComponentVariantRootId,
  resolveMasterNodeForInstance,
  serializeVariantKey,
} from "@/lib/component-resolver";
import { ensureGoogleFontsLoaded } from "@/lib/google-fonts";
import { ExplorationStrip } from "@/components/canvas/ExplorationStrip";

const CATEGORY_ORDER = ["Actions", "Indicators", "Surfaces", "Data", "Custom"];

const PREVIEW_STATES: Array<{ id: InteractiveState; label: string }> = [
  { id: "default", label: "Default" },
  { id: "hover", label: ":hover" },
  { id: "active", label: ":active" },
  { id: "focus", label: ":focus" },
];

interface MasterNodeViewProps {
  nodeId: string;
  doc: DesignDocument;
  parentDirection: "row" | "col" | "grid" | null;
  selectedNodeIds: string[];
  onSelectNode: (nodeId: string) => void;
  forcedState: InteractiveState;
  previewFontFamily: string | null;
  previewTypographyTokenId: string | null;
  depth?: number;
}

function MasterNodeView({
  nodeId,
  doc,
  parentDirection,
  selectedNodeIds,
  onSelectNode,
  forcedState,
  previewFontFamily,
  previewTypographyTokenId,
  depth = 0,
}: MasterNodeViewProps) {
  const node = doc.nodes[nodeId];
  if (!node || node.hidden || depth > 14) return null;

  const isSelected = selectedNodeIds.includes(node.id);
  const reactStyle = compileNodeToReactStyle(node, {
    tokens: doc.tokens,
    parentDirection,
    previewFontFamily,
    previewTypographyTokenId,
    forcedState,
  });

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelectNode(node.id);
  };

  const selectionStyle: React.CSSProperties = isSelected
    ? {
        outline: "2px solid #9333ea",
        outlineOffset: "2px",
      }
    : {};

  // Nested component instance inside a master component
  if (node.type === "instance" && node.instance) {
    const comp = doc.components[node.instance.componentId];
    const variantRoot = comp
      ? getComponentVariantRootId(comp, node.instance.variantSelection)
      : null;
    const masterRoot = variantRoot ? doc.nodes[variantRoot] : null;
    if (!masterRoot) return null;

    const resolvedRoot = resolveMasterNodeForInstance(masterRoot, node.instance);
    const mergedStyle = compileNodeToReactStyle(resolvedRoot.node, {
      tokens: doc.tokens,
      parentDirection,
      previewFontFamily,
      previewTypographyTokenId,
      forcedState,
    });

    return (
      <div
        data-state-source={masterRoot.id}
        onClick={handleClick}
        style={{ ...mergedStyle, ...selectionStyle }}
      >
        {resolvedRoot.node.children.map((childId) => {
          const child = doc.nodes[childId];
          if (!child) return null;
          const resolvedChild = resolveMasterNodeForInstance(child, node.instance!);
          if (resolvedChild.node.type === "text" && resolvedChild.node.text) {
            const childCss = compileNodeToReactStyle(resolvedChild.node, {
              tokens: doc.tokens,
              parentDirection:
                resolvedRoot.node.type === "stack"
                  ? resolvedRoot.node.stack?.direction ?? "col"
                  : resolvedRoot.node.type === "grid"
                    ? "grid"
                    : null,
              previewFontFamily,
              previewTypographyTokenId,
              forcedState,
            });
            return (
              <div key={childId} style={childCss}>
                {resolvedChild.node.text.content}
              </div>
            );
          }
          return (
            <MasterNodeView
              key={childId}
              nodeId={childId}
              doc={doc}
              parentDirection={
                resolvedRoot.node.type === "stack"
                  ? resolvedRoot.node.stack?.direction ?? "col"
                  : resolvedRoot.node.type === "grid"
                    ? "grid"
                    : null
              }
              selectedNodeIds={selectedNodeIds}
              onSelectNode={onSelectNode}
              forcedState={forcedState}
              previewFontFamily={previewFontFamily}
              previewTypographyTokenId={previewTypographyTokenId}
              depth={depth + 1}
            />
          );
        })}
      </div>
    );
  }

  // Slot placeholder inside Master Component
  if (node.type === "slot") {
    return (
      <div
        onClick={handleClick}
        style={{ ...reactStyle, ...selectionStyle }}
        className="rounded-lg border border-dashed border-purple-400 bg-purple-50 px-3 py-2 text-center"
      >
        <span className="font-mono text-[10px] font-semibold text-purple-700">
          Slot: {node.slot?.slotName ?? "children"}
        </span>
      </div>
    );
  }

  // Vector node
  if (node.type === "vector" && node.vector) {
    const vb = node.vector.viewBox;
    return (
      <div
        data-state-source={node.id}
        onClick={handleClick}
        style={{ ...reactStyle, ...selectionStyle, display: "inline-flex" }}
      >
        <svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${vb.width} ${vb.height}`}
          fill="none"
          style={{ display: "block", overflow: "visible" }}
        >
          {node.vector.rawSvgInner ? (
            <g dangerouslySetInnerHTML={{ __html: node.vector.rawSvgInner }} />
          ) : (
            <path
              d={node.vector.pathData}
              fill={node.vector.fill}
              stroke={node.vector.stroke}
              strokeWidth={node.vector.strokeWidth}
              strokeDasharray={node.vector.strokeDasharray}
              strokeLinecap={node.vector.strokeLinecap}
              strokeLinejoin={node.vector.strokeLinejoin}
            />
          )}
        </svg>
      </div>
    );
  }

  // Image node
  if (node.type === "image" && node.image) {
    return (
      <div
        data-state-source={node.id}
        onClick={handleClick}
        style={{ ...reactStyle, ...selectionStyle, overflow: "hidden" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={node.image.src}
          alt={node.image.alt}
          style={{
            width: "100%",
            height: "100%",
            objectFit: node.image.objectFit,
            display: "block",
          }}
        />
      </div>
    );
  }

  // Text node
  if (node.type === "text" && node.text) {
    return (
      <div
        data-state-source={node.id}
        onClick={handleClick}
        style={{ ...reactStyle, ...selectionStyle }}
      >
        {node.text.content}
      </div>
    );
  }

  // Container node (Stack / Grid)
  const nextParentDir: "row" | "col" | "grid" | null =
    node.type === "stack"
      ? node.stack?.direction ?? "col"
      : node.type === "grid"
        ? "grid"
        : null;

  return (
    <div
      data-state-source={node.id}
      onClick={handleClick}
      style={{ ...reactStyle, ...selectionStyle }}
    >
      {node.children.map((childId) => (
        <MasterNodeView
          key={childId}
          nodeId={childId}
          doc={doc}
          parentDirection={nextParentDir}
          selectedNodeIds={selectedNodeIds}
          onSelectNode={onSelectNode}
          forcedState={forcedState}
          previewFontFamily={previewFontFamily}
          previewTypographyTokenId={previewTypographyTokenId}
          depth={depth + 1}
        />
      ))}
    </div>
  );
}

export function ComponentsSpace() {
  const doc = useStudioStore((s) => s.doc);
  const activeComponentId = useStudioStore((s) => s.activeComponentId);
  const selectedNodeIds = useStudioStore((s) => s.selectedNodeIds);
  const activeInteractiveState = useStudioStore((s) => s.activeInteractiveState);
  const previewFontFamily = useStudioStore((s) => s.previewFontFamily);
  const previewTypographyTokenId = useStudioStore((s) => s.previewTypographyTokenId);

  const setActiveComponentId = useStudioStore((s) => s.setActiveComponentId);
  const setSelectedNodeIds = useStudioStore((s) => s.setSelectedNodeIds);
  const setActiveSpace = useStudioStore((s) => s.setActiveSpace);
  const setActiveInteractiveState = useStudioStore((s) => s.setActiveInteractiveState);
  const addComponentVariant = useStudioStore((s) => s.addComponentVariant);
  const instantiateComponent = useStudioStore((s) => s.instantiateComponent);
  const commitHistory = useStudioStore((s) => s.commitHistory);
  const persistNow = useStudioStore((s) => s.persistNow);
  const showToast = useStudioStore((s) => s.showToast);

  const [addingVariant, setAddingVariant] = useState(false);
  const [newVariantName, setNewVariantName] = useState("");
  const [targetAxisName, setTargetAxisName] = useState<string>("");

  const componentList = useMemo(() => Object.values(doc.components), [doc.components]);

  const activeComponent: ComponentDefinition | null = useMemo(() => {
    if (activeComponentId && doc.components[activeComponentId]) {
      return doc.components[activeComponentId];
    }
    return componentList[0] ?? null;
  }, [activeComponentId, doc.components, componentList]);

  useEffect(() => {
    const fams = doc.tokens.typography.map((t) => t.fontFamily);
    ensureGoogleFontsLoaded(fams);
  }, [doc.tokens.typography]);

  useEffect(() => {
    if (activeComponent?.variantAxes[0]) {
      setTargetAxisName(activeComponent.variantAxes[0].name);
    }
  }, [activeComponent?.id, activeComponent?.variantAxes]);

  // Group components by category
  const groupedComponents = useMemo(() => {
    const map = new Map<string, ComponentDefinition[]>();
    for (const cat of CATEGORY_ORDER) {
      map.set(cat, []);
    }
    for (const comp of componentList) {
      const cat = comp.category || "Custom";
      const list = map.get(cat) ?? [];
      list.push(comp);
      map.set(cat, list);
    }
    return Array.from(map.entries()).filter(([, items]) => items.length > 0);
  }, [componentList]);

  const activeInstanceCount = useMemo(() => {
    if (!activeComponent) return 0;
    return getAllComponentInstances(doc, activeComponent.id).length;
  }, [doc, activeComponent]);

  const compiledCss = useMemo(() => {
    const vars = compileTokensToCssVariables(doc.tokens, ".studio-doc-root");
    const states = compileInteractiveStateCss(doc.nodes, ".studio-doc-root");
    return `${vars}\n\n${states}`;
  }, [doc.tokens, doc.nodes]);

  const handleCreateNewComponent = () => {
    commitHistory();
    const stamp = Math.random().toString(36).slice(2, 7);
    const compId = `cmp_custom_${stamp}`;
    const rootId = `m_${stamp}_root`;
    const titleId = `m_${stamp}_title`;
    const subId = `m_${stamp}_sub`;

    const newRoot: SceneNode = {
      id: rootId,
      name: "Studio Card / Default",
      type: "stack",
      parentId: null,
      children: [titleId, subId],
      sizing: { widthMode: "fixed", heightMode: "hug", width: 280 },
      positioning: { mode: "flow" },
      stack: {
        direction: "col",
        gap: "var(--space-2)",
        paddingTop: "var(--space-6)",
        paddingRight: "var(--space-6)",
        paddingBottom: "var(--space-6)",
        paddingLeft: "var(--space-6)",
        align: "start",
        justify: "start",
        wrap: false,
      },
      styles: {
        background: "var(--color-surface)",
        borderRadius: "var(--radius-md)",
        borderWidth: 1,
        borderColor: "var(--color-border)",
        boxShadow: "var(--shadow-sm)",
      },
      stateStyles: {
        hover: {
          borderColor: "rgba(79, 70, 229, 0.45)",
          boxShadow: "var(--shadow-card)",
        },
      },
    };

    const newTitle: SceneNode = {
      id: titleId,
      name: "Heading",
      type: "text",
      parentId: rootId,
      children: [],
      boundPropKey: "title",
      sizing: { widthMode: "fill", heightMode: "hug" },
      positioning: { mode: "flow" },
      styles: { color: "var(--color-text)" },
      text: {
        content: "New Component",
        style: { typographyTokenId: "t-h2", fontSize: 18 },
      },
    };

    const newSub: SceneNode = {
      id: subId,
      name: "Body",
      type: "text",
      parentId: rootId,
      children: [],
      boundPropKey: "subtitle",
      sizing: { widthMode: "fill", heightMode: "hug" },
      positioning: { mode: "flow" },
      styles: { color: "var(--color-text-muted)" },
      text: {
        content: "Edit in the Right Inspector — changes sync to every instance.",
        style: { typographyTokenId: "t-body", fontSize: 13 },
      },
    };

    const compDef: ComponentDefinition = {
      id: compId,
      name: `Studio Card ${componentList.length + 1}`,
      category: "Custom",
      description: "Reusable Auto Layout component with live hover elevation.",
      variantAxes: [{ id: `ax_${stamp}`, name: "Variant", options: ["Default"] }],
      variants: { "Variant=Default": rootId },
      defaultVariant: { Variant: "Default" },
      props: [
        {
          id: `p_${stamp}_1`,
          key: "title",
          label: "Title",
          type: "text",
          defaultValue: "New Component",
        },
        {
          id: `p_${stamp}_2`,
          key: "subtitle",
          label: "Subtitle",
          type: "text",
          defaultValue: "Edit in the Right Inspector — changes sync to every instance.",
        },
      ],
    };

    useStudioStore.setState((s) => {
      s.doc.nodes[rootId] = newRoot;
      s.doc.nodes[titleId] = newTitle;
      s.doc.nodes[subId] = newSub;
      s.doc.components[compId] = compDef;
      s.activeComponentId = compId;
      s.selectedNodeIds = [rootId];
    });
    void persistNow();
    showToast(`Created component "${compDef.name}"`);
  };

  const handleCommitVariant = () => {
    if (!activeComponent) return;
    const clean = newVariantName.trim();
    const axis = targetAxisName || activeComponent.variantAxes[0]?.name;
    if (!clean || !axis) return;
    addComponentVariant(activeComponent.id, axis, clean);
    setNewVariantName("");
    setAddingVariant(false);
  };

  const handleInsertOnPage = () => {
    if (!activeComponent) return;
    instantiateComponent(activeComponent.id);
    setActiveSpace("pages");
  };

  // Determine matrix structure (2-axis table vs 1-axis responsive grid)
  const axisRow = activeComponent?.variantAxes[0] ?? null;
  const axisCol = activeComponent?.variantAxes[1] ?? null;
  const hasComponentExplorations = doc.explorations.some(
    (e) => e.status === "active" && e.targetSpace === "components"
  );

  return (
    <div className="flex h-full flex-1 flex-col overflow-hidden bg-[#ECEAF4] text-slate-900">
      <style dangerouslySetInnerHTML={{ __html: compiledCss }} />

      {/* ── CLEAN HORIZONTAL COMPONENT LIBRARY STRIP (No redundant sidebar!) ── */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-purple-500/15 bg-white px-4 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-purple-200 bg-purple-50 px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-purple-700">
            <Component className="h-3 w-3 text-purple-600" />
            Components
            <span className="rounded bg-white/80 px-1 text-[9px] tabular-nums text-purple-800">
              {componentList.length}
            </span>
          </span>

          <div className="h-4 w-[1px] shrink-0 bg-slate-900/10" />

          {componentList.length === 0 ? (
            <span className="text-[11px] text-slate-400">
              No saved components yet — prompt the AI chat on the left or click + New
            </span>
          ) : (
            <div className="flex items-center gap-1.5">
              {componentList.map((comp) => {
                const isSelected = activeComponent?.id === comp.id;
                const count = getAllComponentInstances(doc, comp.id).length;
                const variantCount = Object.keys(comp.variants).length;
                return (
                  <button
                    key={comp.id}
                    type="button"
                    onClick={() => {
                      setActiveComponentId(comp.id);
                      const rootId = getComponentVariantRootId(comp, comp.defaultVariant);
                      if (rootId) setSelectedNodeIds([rootId]);
                    }}
                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-all ${
                      isSelected
                        ? "border-purple-400 bg-purple-50 text-purple-900 shadow-xs"
                        : "border-slate-900/10 bg-[#F7F8FA] text-slate-700 hover:border-purple-300 hover:bg-purple-50/40 hover:text-slate-900"
                    }`}
                  >
                    <Component
                      className={`h-3 w-3 shrink-0 ${
                        isSelected ? "text-purple-600" : "text-purple-500/70"
                      }`}
                    />
                    <span>{comp.name}</span>
                    <span className="font-mono text-[9.5px] text-slate-400">
                      {variantCount}v
                    </span>
                    {count > 0 && (
                      <span className="rounded-full bg-white px-1.5 py-0.2 font-mono text-[9px] tabular-nums text-purple-700 ring-1 ring-purple-200">
                        {count}×
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleCreateNewComponent}
          className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-purple-200 bg-purple-50 px-2.5 text-[11px] font-semibold text-purple-700 transition-colors hover:bg-purple-100"
        >
          <Plus className="h-3.5 w-3.5" />
          New Component
        </button>
      </div>

      {/* ── MAIN STAGE: AI COMPONENT EXPLORATIONS + LIVE VARIANT MATRIX ── */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {!activeComponent ? (
          <div
            className="flex-1 overflow-auto p-6"
            style={{
              backgroundColor: "#ECEAF4",
              backgroundImage:
                "radial-gradient(rgba(126, 34, 206, 0.13) 1px, transparent 1px)",
              backgroundSize: "20px 20px",
            }}
          >
            {hasComponentExplorations ? (
              <div className="pb-8">
                <ExplorationStrip filterSpace="components" layout="stack" />
              </div>
            ) : (
              <div className="flex h-full min-h-[380px] flex-col items-center justify-center p-10 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-purple-200 bg-white shadow-sm">
                  <Component className="h-6 w-6 text-purple-600" />
                </div>
                <h2 className="text-[14px] font-semibold text-slate-900">No Components Yet</h2>
                <p className="mt-1 max-w-md text-[12px] text-slate-600">
                  Ask the AI chat on the left to create a reusable component (e.g.{" "}
                  <span className="font-medium text-purple-700">&ldquo;Create a pricing card component&rdquo;</span>
                  ), click <strong>+ New Component</strong> above, or promote any frame with ⌘⌥K.
                </p>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Top Toolbar for Selected Component */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-500/15 bg-white/95 px-5 py-2.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-semibold tracking-tight text-slate-900">
                    {activeComponent.name}
                  </span>
                  <span className="rounded-full border border-slate-900/10 bg-[#F4F5F8] px-2.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-600">
                    Used {activeInstanceCount}× across pages
                  </span>
                  <span className="rounded border border-slate-900/8 bg-[#F8F9FB] px-2 py-0.5 font-mono text-[10px] text-slate-500">
                    {activeComponent.variantAxes
                      .map((a) => `${a.name} (${a.options.length})`)
                      .join(" × ")}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {activeComponent.description}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Interactive State Preview Switcher */}
                <div className="flex items-center gap-0.5 rounded-lg border border-slate-900/10 bg-[#F4F5F8] p-0.5">
                  {PREVIEW_STATES.map((st) => {
                    const active = activeInteractiveState === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setActiveInteractiveState(st.id)}
                        className={`rounded-md px-2 py-1 font-mono text-[10px] font-semibold transition-colors ${
                          active
                            ? "bg-white text-purple-700 shadow-xs ring-1 ring-slate-900/10"
                            : "text-slate-500 hover:text-slate-900"
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>

                {/* + Add Variant */}
                <button
                  type="button"
                  onClick={() => setAddingVariant((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-[11px] font-semibold text-purple-700 transition-colors hover:bg-purple-100"
                >
                  <Plus className="h-3.5 w-3.5 text-purple-600" />
                  Add Variant
                </button>

                {/* Insert Instance on Active Page */}
                <button
                  type="button"
                  onClick={handleInsertOnPage}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Insert Instance on Active Page
                </button>
              </div>
            </div>

            {/* Inline Add Variant Bar */}
            {addingVariant && (
              <div className="flex flex-wrap items-center gap-2 border-b border-purple-200 bg-purple-50/80 px-5 py-2.5">
                <span className="text-[11px] font-semibold text-purple-800">
                  Add option to axis:
                </span>
                <select
                  value={targetAxisName}
                  onChange={(e) => setTargetAxisName(e.target.value)}
                  className="h-7 rounded-md border border-purple-200 bg-white px-2 text-[11px] font-medium text-slate-900 outline-none focus:border-purple-500"
                >
                  {activeComponent.variantAxes.map((ax) => (
                    <option key={ax.id} value={ax.name}>
                      {ax.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  autoFocus
                  placeholder="Variant name (e.g. Destructive, Outline, XL)"
                  value={newVariantName}
                  onChange={(e) => setNewVariantName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCommitVariant();
                    if (e.key === "Escape") setAddingVariant(false);
                  }}
                  className="h-7 min-w-[240px] rounded-md border border-purple-200 bg-white px-2.5 text-[11px] text-slate-900 placeholder-slate-400 outline-none focus:border-purple-500"
                />
                <button
                  type="button"
                  onClick={handleCommitVariant}
                  className="h-7 rounded-md bg-purple-600 px-3 text-[11px] font-semibold text-white shadow-xs hover:bg-purple-700"
                >
                  Create Variant
                </button>
                <button
                  type="button"
                  onClick={() => setAddingVariant(false)}
                  className="h-7 rounded-md border border-slate-900/10 bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:bg-[#F4F5F8] hover:text-slate-900"
                >
                  Cancel
                </button>
              </div>
            )}

            {/* Live Variant Matrix Canvas (Distinct Lavender-Gray Studio Mat) */}
            <div
              className="flex-1 overflow-auto p-4 xl:p-7"
              style={{
                backgroundColor: "#ECEAF4",
                backgroundImage:
                  "radial-gradient(rgba(126, 34, 206, 0.13) 1px, transparent 1px)",
                backgroundSize: "20px 20px",
              }}
            >
              {hasComponentExplorations && (
                <div className="mb-6">
                  <ExplorationStrip filterSpace="components" layout="stack" />
                </div>
              )}

              <div className="studio-doc-root mx-auto max-w-[1160px] space-y-4">
                {/* Helper Hint */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-500/20 bg-white/92 px-3.5 py-2 text-[11px] text-slate-600 shadow-xs backdrop-blur">
                  <span className="flex items-center gap-2">
                    <MousePointerClick className="h-3.5 w-3.5 shrink-0 text-purple-600" />
                    <span>
                      Click any variant tile to dial its CSS properties — propagates live to{" "}
                      <strong className="font-semibold text-slate-900">
                        {activeInstanceCount}
                      </strong>{" "}
                      instances.
                    </span>
                  </span>
                  <span className="font-mono text-[10px] text-purple-700 whitespace-nowrap">
                    Live :hover / :active / :focus
                  </span>
                </div>

                {/* 2-AXIS MATRIX (e.g. Button: Variant x Size) */}
                {axisRow && axisCol ? (
                  <div className="overflow-x-auto rounded-2xl border border-purple-500/25 bg-white p-4 xl:p-6 shadow-lg">
                    <div
                      className="grid gap-3"
                      style={{
                        gridTemplateColumns: `80px repeat(${axisCol.options.length}, minmax(118px, 1fr))`,
                      }}
                    >
                      {/* Top-Left Corner Axis Label */}
                      <div className="flex items-end pb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {axisRow.name} \ {axisCol.name}
                      </div>

                      {/* Column Headers */}
                      {axisCol.options.map((colOpt) => (
                        <div
                          key={colOpt}
                          className="flex items-center justify-center rounded-lg border border-slate-900/8 bg-[#F7F8FA] py-1.5 font-mono text-[11px] font-semibold text-slate-700"
                        >
                          {axisCol.name}={colOpt}
                        </div>
                      ))}

                      {/* Matrix Rows */}
                      {axisRow.options.map((rowOpt) => (
                        <React.Fragment key={rowOpt}>
                          <div className="flex items-center font-mono text-[11px] font-semibold text-purple-700">
                            {rowOpt}
                          </div>

                          {axisCol.options.map((colOpt) => {
                            const selection = {
                              ...activeComponent.defaultVariant,
                              [axisRow.name]: rowOpt,
                              [axisCol.name]: colOpt,
                            };
                            const key = serializeVariantKey(selection, activeComponent);
                            const rootId = activeComponent.variants[key];
                            const isTileSelected =
                              Boolean(rootId) && selectedNodeIds.includes(rootId);

                            return (
                              <div
                                key={`${rowOpt}-${colOpt}`}
                                onClick={() => {
                                  if (rootId) setSelectedNodeIds([rootId]);
                                }}
                                className={`group relative flex min-h-[118px] cursor-pointer flex-col items-center justify-center rounded-xl border p-5 transition-all ${
                                  isTileSelected
                                    ? "border-purple-500 bg-purple-50/60 shadow-[0_0_0_1px_rgba(147,51,234,0.3)]"
                                    : "border-slate-900/10 bg-[#F7F8FA] hover:border-purple-300 hover:bg-purple-50/25"
                                }`}
                              >
                                {rootId && doc.nodes[rootId] ? (
                                  <MasterNodeView
                                    nodeId={rootId}
                                    doc={doc}
                                    parentDirection={null}
                                    selectedNodeIds={selectedNodeIds}
                                    onSelectNode={(id) => setSelectedNodeIds([id])}
                                    forcedState={activeInteractiveState}
                                    previewFontFamily={previewFontFamily}
                                    previewTypographyTokenId={previewTypographyTokenId}
                                  />
                                ) : (
                                  <span className="font-mono text-[10px] text-slate-400">
                                    Fallback variant
                                  </span>
                                )}
                                <span className="pointer-events-none absolute bottom-2 right-2.5 font-mono text-[9px] text-slate-400 opacity-0 transition-opacity group-hover:opacity-100">
                                  {rowOpt} / {colOpt}
                                </span>
                              </div>
                            );
                          })}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                ) : (
                  /* 1-AXIS VARIANT GRID (e.g. Badge, Feature Card, Metric Tile, AI Components) */
                  (() => {
                    const variantEntries = Object.entries(activeComponent.variants);
                    const hasFullWidthRoot = variantEntries.some(
                      ([, rid]) => doc.nodes[rid]?.sizing.widthMode === "fill"
                    );
                    const gridClass =
                      variantEntries.length <= 1 || hasFullWidthRoot
                        ? "grid grid-cols-1 gap-5"
                        : variantEntries.length === 2
                          ? "grid grid-cols-1 gap-5 lg:grid-cols-2"
                          : "grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-3";

                    return (
                      <div className="rounded-2xl border border-purple-500/25 bg-white p-5 shadow-lg">
                        <div className={gridClass}>
                          {variantEntries.map(([variantKey, rootId]) => {
                            const isTileSelected = selectedNodeIds.includes(rootId);
                            const rootNode = doc.nodes[rootId];
                            const isFillWidth = rootNode?.sizing.widthMode === "fill";
                            const displayLabel = variantKey
                              .split("|")
                              .map((seg) => seg.split("=")[1] ?? seg)
                              .join(" · ");

                            return (
                              <div
                                key={variantKey}
                                onClick={() => setSelectedNodeIds([rootId])}
                                className={`flex cursor-pointer flex-col overflow-hidden rounded-xl border transition-all ${
                                  isTileSelected
                                    ? "border-purple-500 bg-purple-50/60 shadow-[0_0_0_1px_rgba(147,51,234,0.35)]"
                                    : "border-slate-900/10 bg-[#F7F8FA] hover:border-purple-300"
                                }`}
                              >
                                <div className="flex items-center justify-between border-b border-slate-900/8 bg-white px-3.5 py-2">
                                  <span className="font-mono text-[10px] font-semibold text-purple-700">
                                    {displayLabel}
                                  </span>
                                  <span className="font-mono text-[9px] text-slate-400">
                                    {variantKey}
                                  </span>
                                </div>

                                <div
                                  className={`flex flex-1 p-5 overflow-x-auto ${
                                    isFillWidth
                                      ? "flex-col items-stretch justify-start"
                                      : "items-center justify-center"
                                  }`}
                                >
                                  {rootNode ? (
                                    <div className={isFillWidth ? "w-full min-w-0" : ""}>
                                      <MasterNodeView
                                        nodeId={rootId}
                                        doc={doc}
                                        parentDirection="col"
                                        selectedNodeIds={selectedNodeIds}
                                        onSelectNode={(id) => setSelectedNodeIds([id])}
                                        forcedState={activeInteractiveState}
                                        previewFontFamily={previewFontFamily}
                                        previewTypographyTokenId={previewTypographyTokenId}
                                      />
                                    </div>
                                  ) : (
                                    <span className="font-mono text-[10px] text-slate-400">
                                      Missing root node
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()
                )}

                {/* Exposed Component Props Summary Card */}
                {activeComponent.props.length > 0 && (
                  <div className="rounded-xl border border-slate-900/10 bg-white p-4 shadow-xs">
                    <div className="mb-2.5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <Layers className="h-3.5 w-3.5 text-purple-600" />
                      Exposed Instance Props &amp; Slots ({activeComponent.props.length})
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {activeComponent.props.map((prop) => (
                        <div
                          key={prop.id}
                          className="rounded-lg border border-slate-900/8 bg-[#F8F9FB] px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-900">
                              {prop.label}
                            </span>
                            <span
                              className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase ${
                                prop.type === "slot"
                                  ? "border-purple-200 bg-purple-50 text-purple-700"
                                  : "border-indigo-200 bg-indigo-50 text-indigo-700"
                              }`}
                            >
                              {prop.type}
                            </span>
                          </div>
                          <div className="mt-1 truncate font-mono text-[10px] text-slate-500">
                            key: {prop.key}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
