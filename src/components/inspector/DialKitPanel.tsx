"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  GalleryHorizontalEnd,
  PanelBottomOpen,
  Play,
  Sliders,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import type {
  DialControlDef,
  InteractiveFxKind,
  PaperShaderKind,
  SceneNode,
} from "@/types/document";
import { useStudioStore } from "@/store/studio-store";
import { getComponentVariantRootId } from "@/lib/component-resolver";

const SHADER_OPTIONS: Array<{ value: PaperShaderKind; label: string }> = [
  { value: "mesh-gradient", label: "Mesh Gradient" },
  { value: "grain-gradient", label: "Grain Gradient" },
  { value: "dithering", label: "Dithering" },
  { value: "dot-orbit", label: "Dot Orbit" },
  { value: "dot-grid", label: "Dot Grid" },
  { value: "warp", label: "Warp" },
  { value: "neuro-noise", label: "Neuro Noise" },
  { value: "liquid-metal", label: "Liquid Metal" },
  { value: "god-rays", label: "God Rays" },
  { value: "smoke-ring", label: "Smoke Ring" },
  { value: "metaballs", label: "Metaballs" },
  { value: "pulsing-border", label: "Pulsing Border" },
];

const FX_OPTIONS: Array<{ value: InteractiveFxKind; label: string }> = [
  { value: "pixel-grid", label: "Pixel Grid (Cursor)" },
  { value: "dot-matrix", label: "Dot Matrix (Cursor)" },
  { value: "spotlight", label: "Cursor Spotlight" },
  { value: "gradient-mesh", label: "Gradient Mesh" },
  { value: "grid-ripple", label: "Grid Ripple" },
  { value: "particles", label: "Floating Particles" },
];

/**
 * Signature DialKit tactile fill-bar scrubber:
 * Click or drag anywhere horizontally across the track for smooth live parameter tuning.
 */
function DialScrubber({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  accent = "indigo",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  accent?: "indigo" | "purple" | "rose" | "emerald" | "amber";
  onChange: (next: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const clamped = Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
  const pct = max > min ? ((clamped - min) / (max - min)) * 100 : 0;
  const display =
    step >= 1 ? String(Math.round(clamped)) : clamped.toFixed(step < 0.1 ? 2 : 1);

  const fillClass =
    accent === "purple"
      ? "bg-purple-500/18"
      : accent === "rose"
        ? "bg-rose-500/16"
        : accent === "emerald"
          ? "bg-emerald-500/16"
          : accent === "amber"
            ? "bg-amber-500/18"
            : "bg-indigo-500/16";

  const barEdgeClass =
    accent === "purple"
      ? "bg-purple-600"
      : accent === "rose"
        ? "bg-rose-600"
        : accent === "emerald"
          ? "bg-emerald-600"
          : accent === "amber"
            ? "bg-amber-600"
            : "bg-indigo-600";

  const updateFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const raw = min + ratio * (max - min);
    const snapped = Math.round(raw / step) * step;
    const bounded = Math.max(min, Math.min(max, Number(snapped.toFixed(4))));
    onChange(bounded);
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={clamped}
      tabIndex={0}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (e.buttons === 1) {
          updateFromClientX(e.clientX);
        }
      }}
      className="group relative flex h-7 w-full cursor-ew-resize items-center justify-between overflow-hidden rounded-lg border border-slate-900/10 bg-[#F4F5F8] px-2.5 select-none transition-colors hover:border-slate-900/20"
    >
      <div
        className={`pointer-events-none absolute inset-y-0 left-0 ${fillClass}`}
        style={{ width: `${pct}%` }}
      />
      <div
        className={`pointer-events-none absolute inset-y-1 w-[2px] rounded-full opacity-75 ${barEdgeClass}`}
        style={{ left: `calc(${pct}% - 1px)` }}
      />
      <span className="relative z-10 text-[10.5px] font-medium text-slate-700">{label}</span>
      <span className="relative z-10 font-mono text-[10px] font-semibold tabular-nums text-slate-900">
        {display}
        {unit}
      </span>
    </div>
  );
}

function DialToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex h-7 w-full cursor-pointer items-center justify-between rounded-lg border border-slate-900/10 bg-[#F4F5F8] px-2.5 text-[10.5px] font-medium text-slate-700 transition-colors hover:border-slate-900/20"
    >
      <span>{label}</span>
      <span
        className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
          checked ? "bg-indigo-600" : "bg-slate-300"
        }`}
      >
        <span
          className={`h-3 w-3 rounded-full bg-white shadow-xs transition-transform ${
            checked ? "translate-x-3" : "translate-x-0"
          }`}
        />
      </span>
    </button>
  );
}

/**
 * Live Spring Physics Response Curve SVG (visualizing Snappy / Smooth / Bouncy feel)
 */
function SpringCurvePreview({ spring }: { spring: "snappy" | "smooth" | "bouncy" }) {
  const path =
    spring === "bouncy"
      ? "M 4 34 C 18 34, 24 4, 38 4 C 48 4, 52 21, 64 16 C 74 12, 82 18, 96 16 L 136 16"
      : spring === "smooth"
        ? "M 4 34 C 28 34, 48 16, 86 16 L 136 16"
        : "M 4 34 C 18 34, 28 11, 48 15 C 62 17, 76 16, 136 16";

  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-900/8 bg-[#F8F9FB] px-2.5 py-1.5">
      <div className="flex flex-col">
        <span className="font-mono text-[9px] font-semibold uppercase tracking-wider text-slate-500">
          Spring Curve
        </span>
        <span className="font-mono text-[9.5px] text-rose-600">
          {spring === "bouncy"
            ? "k:420 · d:16"
            : spring === "smooth"
              ? "k:220 · d:26"
              : "k:360 · d:24"}
        </span>
      </div>
      <svg width="116" height="32" viewBox="0 0 140 40" className="overflow-visible">
        <line
          x1="4"
          y1="16"
          x2="136"
          y2="16"
          stroke="rgba(15,23,42,0.12)"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <path
          d={path}
          fill="none"
          stroke="#e11d48"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

function DialFolder({
  title,
  badge,
  defaultOpen = true,
  children,
}: {
  title: string;
  badge?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="overflow-hidden rounded-xl border border-slate-900/10 bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full cursor-pointer items-center justify-between bg-[#F8F9FB] px-2.5 py-2 text-left transition-colors hover:bg-[#F1F3F7]"
      >
        <div className="flex items-center gap-1.5">
          {open ? (
            <ChevronDown className="h-3 w-3 text-slate-400" />
          ) : (
            <ChevronRight className="h-3 w-3 text-slate-400" />
          )}
          <span className="text-[10.5px] font-semibold text-slate-800">{title}</span>
        </div>
        {badge && (
          <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-500 ring-1 ring-slate-900/8">
            {badge}
          </span>
        )}
      </button>
      {open && <div className="space-y-2 border-t border-slate-900/8 p-2.5">{children}</div>}
    </div>
  );
}

function parsePx(val?: string, fallback = 0): number {
  if (!val) return fallback;
  const n = parseFloat(val);
  return Number.isFinite(n) ? n : fallback;
}

function readNodeDotPath(node: SceneNode, path: string): unknown {
  const parts = path.split(".");
  let cur: unknown = node;
  for (const p of parts) {
    if (cur && typeof cur === "object" && p in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[p];
    } else {
      return undefined;
    }
  }
  return cur;
}

/**
 * Cohesive Component-Level DialKit Panel in the Right-Hand Sidebar.
 * Automatically synthesizes unified live scrubbers for Layout & Geometry,
 * Motion & Spring Physics (with live Replay), Paper Shaders, Cursor FX,
 * Vaul Drawers, Embla Carousels, and custom component dials — zero duplicate node clutter.
 */
export function DialKitPanel() {
  const doc = useStudioStore((s) => s.doc);
  const activeSpace = useStudioStore((s) => s.activeSpace);
  const activeComponentId = useStudioStore((s) => s.activeComponentId);
  const selectedNodeIds = useStudioStore((s) => s.selectedNodeIds);
  const setSelectedNodeIds = useStudioStore((s) => s.setSelectedNodeIds);
  const updateNode = useStudioStore((s) => s.updateNode);
  const replayMotion = useStudioStore((s) => s.replayMotion);
  const showToast = useStudioStore((s) => s.showToast);

  const selectedNode = selectedNodeIds[0] ? doc.nodes[selectedNodeIds[0]] ?? null : null;

  // Component root scope
  const activeComp = useMemo(() => {
    if (activeSpace === "edit-component") {
      return (
        (activeComponentId ? doc.components[activeComponentId] : null) ??
        Object.values(doc.components)[0] ??
        null
      );
    }
    return null;
  }, [activeSpace, activeComponentId, doc.components]);

  const scopeRootId = useMemo(() => {
    if (activeComp) {
      return getComponentVariantRootId(activeComp, activeComp.defaultVariant);
    }
    return selectedNode?.id ?? null;
  }, [activeComp, selectedNode?.id]);

  // Walk entire component subtree once and group capabilities cleanly
  const analysis = useMemo(() => {
    const allNodes: SceneNode[] = [];
    const seen = new Set<string>();
    const walk = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      const n = doc.nodes[id];
      if (!n) return;
      allNodes.push(n);
      for (const cid of n.children) walk(cid);
    };
    if (scopeRootId) walk(scopeRootId);
    else if (selectedNode) walk(selectedNode.id);

    const rootNode = scopeRootId ? doc.nodes[scopeRootId] ?? null : selectedNode;
    const primaryGrid = allNodes.find((n) => n.type === "grid") ?? null;

    // Identify repeated sibling cards (e.g. Testimonial 1..4, Feature cards, Pricing tiers)
    const cardGroupParent =
      primaryGrid ??
      allNodes.find(
        (n) =>
          n.type === "stack" &&
          n.children.length >= 2 &&
          n.children.every((cid) => doc.nodes[cid]?.type === "stack")
      ) ??
      null;
    const cardNodes = cardGroupParent
      ? cardGroupParent.children
          .map((cid) => doc.nodes[cid])
          .filter((n): n is SceneNode => Boolean(n && n.type === "stack"))
      : [];

    const animatedNodes = allNodes.filter(
      (n) =>
        n.motion &&
        ((n.motion.preset && n.motion.preset !== "none") ||
          (n.motion.hoverEffect && n.motion.hoverEffect !== "none") ||
          (n.motion.tapEffect && n.motion.tapEffect !== "none"))
    );
    const shaderNodes = allNodes.filter((n) => Boolean(n.shader));
    const fxNodes = allNodes.filter((n) => Boolean(n.fx));
    const widgetNodes = allNodes.filter((n) => Boolean(n.widget));
    const customDialPairs = allNodes.flatMap((n) =>
      (n.dials ?? []).map((dial) => ({ node: n, dial }))
    );

    return {
      rootNode,
      primaryGrid,
      cardGroupParent,
      cardNodes,
      animatedNodes,
      shaderNodes,
      fxNodes,
      widgetNodes,
      customDialPairs,
    };
  }, [doc.nodes, scopeRootId, selectedNode]);

  const targetContainer =
    (selectedNode && (selectedNode.type === "stack" || selectedNode.type === "grid")
      ? selectedNode
      : null) ??
    (analysis.rootNode &&
    (analysis.rootNode.type === "stack" || analysis.rootNode.type === "grid")
      ? analysis.rootNode
      : null);

  const accentHex =
    doc.tokens.colors.find((c) => c.cssVar === "--color-accent")?.value ?? "#4F46E5";

  // Unified motion targets (prefer sibling cards if animated, else all animated nodes, else targetContainer)
  const motionTargets =
    analysis.animatedNodes.length > 0
      ? analysis.animatedNodes
      : analysis.cardNodes.length > 0
        ? analysis.cardNodes
        : targetContainer
          ? [targetContainer]
          : [];
  const leadMotionNode =
    analysis.animatedNodes.find((n) => n.type === "stack") ??
    analysis.animatedNodes[0] ??
    motionTargets[0] ??
    null;

  const activeShaderNode =
    (selectedNode?.shader ? selectedNode : null) ?? analysis.shaderNodes[0] ?? null;
  const activeFxNode =
    (selectedNode?.fx ? selectedNode : null) ?? analysis.fxNodes[0] ?? null;
  const activeWidgetNode =
    (selectedNode?.widget ? selectedNode : null) ?? analysis.widgetNodes[0] ?? null;

  const updateAllMotion = (patch: Partial<NonNullable<SceneNode["motion"]>>, recordHistory = true) => {
    for (const n of motionTargets) {
      updateNode(n.id, { motion: { ...(n.motion ?? {}), ...patch } }, recordHistory);
    }
  };

  const applyCustomDial = (
    node: SceneNode,
    dial: DialControlDef,
    val: number | string | boolean
  ) => {
    const [rootKey, propKey] = dial.target.split(".");
    if (!rootKey || !propKey) return;
    if (rootKey === "shader" && node.shader) {
      updateNode(node.id, { shader: { ...node.shader, [propKey]: val } }, false);
    } else if (rootKey === "fx" && node.fx) {
      updateNode(node.id, { fx: { ...node.fx, [propKey]: val } }, false);
    } else if (rootKey === "motion") {
      updateNode(node.id, { motion: { ...(node.motion ?? {}), [propKey]: val } }, false);
    } else if (rootKey === "widget" && node.widget) {
      updateNode(
        node.id,
        { widget: { ...node.widget, [propKey]: val } as SceneNode["widget"] },
        false
      );
    } else if (rootKey === "styles") {
      const formatted = typeof val === "number" && dial.unit ? `${val}${dial.unit}` : val;
      updateNode(node.id, { styles: { ...node.styles, [propKey]: formatted } }, false);
    } else if (rootKey === "stack" && node.stack) {
      const formatted = typeof val === "number" && dial.unit ? `${val}${dial.unit}` : `${val}px`;
      updateNode(node.id, { stack: { ...node.stack, [propKey]: formatted } }, false);
    }
  };

  const handleCopyConfig = () => {
    const summary = {
      component: activeComp?.name ?? analysis.rootNode?.name ?? "Selection",
      layout: {
        padding: analysis.rootNode?.stack?.paddingTop ?? analysis.rootNode?.grid?.paddingTop,
        gridColumns: analysis.primaryGrid?.grid?.columns,
        cardGap: analysis.cardGroupParent?.grid?.gap ?? analysis.cardGroupParent?.stack?.gap,
        cardRadius: analysis.cardNodes[0]?.styles.borderRadius,
      },
      motion: leadMotionNode?.motion ?? null,
      shader: activeShaderNode?.shader ?? null,
      fx: activeFxNode?.fx ?? null,
      widget: activeWidgetNode?.widget ?? null,
    };
    void navigator.clipboard?.writeText(JSON.stringify(summary, null, 2));
    showToast("Copied DialKit config JSON");
  };

  return (
    <div className="flex flex-col gap-2.5 p-2.5">
      {/* Top DialKit Header with Live Replay & Copy Config */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-900/10 bg-[#111827] px-3 py-2 text-white shadow-xs">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-500 text-white">
            <Sliders className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[11px] font-semibold">
              {activeComp?.name ?? analysis.rootNode?.name ?? "DialKit"}
            </div>
            <div className="font-mono text-[9px] text-slate-400">Live Component Dials</div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              replayMotion();
              showToast("Replayed component motion");
            }}
            title="Replay entrance animations live on canvas"
            className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-white/12 px-2 py-1 text-[10px] font-semibold text-white transition-colors hover:bg-white/20"
          >
            <Play className="h-2.5 w-2.5 fill-current" />
            Replay
          </button>
          <button
            type="button"
            onClick={handleCopyConfig}
            title="Copy live DialKit JSON"
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md bg-white/10 text-slate-300 transition-colors hover:bg-white/20 hover:text-white"
          >
            <Copy className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* 1. LAYOUT & GEOMETRY DIALS (Unified Component Controls) */}
      {analysis.rootNode && (
        <DialFolder
          title="Layout & Geometry"
          badge={
            analysis.cardNodes.length > 0
              ? `${analysis.cardNodes.length} cards`
              : analysis.rootNode.type
          }
          defaultOpen={true}
        >
          {/* Root Padding */}
          {(analysis.rootNode.stack || analysis.rootNode.grid) && (
            <DialScrubber
              label="Padding"
              value={parsePx(
                analysis.rootNode.stack?.paddingTop ?? analysis.rootNode.grid?.paddingTop,
                24
              )}
              min={0}
              max={96}
              step={2}
              unit="px"
              onChange={(px) => {
                const val = `${px}px`;
                if (analysis.rootNode?.stack) {
                  updateNode(
                    analysis.rootNode.id,
                    {
                      stack: {
                        ...analysis.rootNode.stack,
                        paddingTop: val,
                        paddingRight: val,
                        paddingBottom: val,
                        paddingLeft: val,
                      },
                    },
                    false
                  );
                } else if (analysis.rootNode?.grid) {
                  updateNode(
                    analysis.rootNode.id,
                    {
                      grid: {
                        ...analysis.rootNode.grid,
                        paddingTop: val,
                        paddingRight: val,
                        paddingBottom: val,
                        paddingLeft: val,
                      },
                    },
                    false
                  );
                }
              }}
            />
          )}

          {/* Grid Columns */}
          {analysis.primaryGrid?.grid && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] text-slate-600">
                <span className="font-medium">Grid Columns</span>
                <span className="font-mono text-[9.5px] font-semibold text-slate-800">
                  {analysis.primaryGrid.grid.columns} cols
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1 rounded-lg border border-slate-900/10 bg-[#F4F5F8] p-0.5">
                {[1, 2, 3, 4].map((cols) => (
                  <button
                    key={cols}
                    type="button"
                    onClick={() =>
                      updateNode(
                        analysis.primaryGrid!.id,
                        { grid: { ...analysis.primaryGrid!.grid!, columns: cols } },
                        true
                      )
                    }
                    className={`cursor-pointer rounded-md py-1 font-mono text-[10px] font-semibold transition-all ${
                      analysis.primaryGrid!.grid!.columns === cols
                        ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-900/10"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {cols}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Card / Section Gap */}
          {analysis.cardGroupParent && (analysis.cardGroupParent.grid || analysis.cardGroupParent.stack) && (
            <DialScrubber
              label="Card Gap"
              value={parsePx(
                analysis.cardGroupParent.grid?.gap ?? analysis.cardGroupParent.stack?.gap,
                16
              )}
              min={0}
              max={48}
              step={2}
              unit="px"
              onChange={(px) => {
                const val = `${px}px`;
                if (analysis.cardGroupParent?.grid) {
                  updateNode(
                    analysis.cardGroupParent.id,
                    { grid: { ...analysis.cardGroupParent.grid, gap: val } },
                    false
                  );
                } else if (analysis.cardGroupParent?.stack) {
                  updateNode(
                    analysis.cardGroupParent.id,
                    { stack: { ...analysis.cardGroupParent.stack, gap: val } },
                    false
                  );
                }
              }}
            />
          )}

          {/* Unified Card Radius (updates all sibling cards in lockstep!) */}
          {(analysis.cardNodes.length > 0 || analysis.rootNode) && (
            <DialScrubber
              label={analysis.cardNodes.length > 0 ? "Card Radius" : "Corner Radius"}
              value={parsePx(
                analysis.cardNodes[0]?.styles.borderRadius ??
                  analysis.rootNode.styles.borderRadius,
                8
              )}
              min={0}
              max={32}
              step={1}
              unit="px"
              onChange={(px) => {
                const targets =
                  analysis.cardNodes.length > 0 ? analysis.cardNodes : [analysis.rootNode!];
                for (const t of targets) {
                  updateNode(
                    t.id,
                    { styles: { ...t.styles, borderRadius: `${px}px` } },
                    false
                  );
                }
              }}
            />
          )}
        </DialFolder>
      )}

      {/* 2. MOTION & SPRING PHYSICS (Unified Across Animated Layers) */}
      {motionTargets.length > 0 && (
        <DialFolder
          title="Motion & Spring"
          badge={`${motionTargets.length} ${motionTargets.length === 1 ? "layer" : "layers"}`}
          defaultOpen={true}
        >
          <SpringCurvePreview spring={leadMotionNode?.motion?.spring ?? "snappy"} />

          <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-900/10 bg-[#F4F5F8] p-0.5 text-[10px]">
            {(["snappy", "smooth", "bouncy"] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => updateAllMotion({ spring: sp }, true)}
                className={`cursor-pointer rounded-md py-1 font-semibold capitalize transition-all ${
                  (leadMotionNode?.motion?.spring ?? "snappy") === sp
                    ? "bg-white text-rose-600 shadow-xs ring-1 ring-slate-900/10"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {sp}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div className="space-y-1">
              <span className="text-[9.5px] font-medium text-slate-500">Entrance</span>
              <select
                value={leadMotionNode?.motion?.preset ?? "none"}
                onChange={(e) => {
                  updateAllMotion(
                    { preset: e.target.value as NonNullable<SceneNode["motion"]>["preset"] },
                    true
                  );
                  replayMotion();
                }}
                className="w-full rounded-lg border border-slate-900/12 bg-white px-2 py-1.5 text-[10px] font-medium text-slate-800 outline-none focus:border-rose-500"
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
              <span className="text-[9.5px] font-medium text-slate-500">Card Hover</span>
              <select
                value={leadMotionNode?.motion?.hoverEffect ?? "none"}
                onChange={(e) =>
                  updateAllMotion(
                    {
                      hoverEffect: e.target.value as NonNullable<
                        SceneNode["motion"]
                      >["hoverEffect"],
                      tapEffect: e.target.value === "none" ? "none" : "press",
                    },
                    true
                  )
                }
                className="w-full rounded-lg border border-slate-900/12 bg-white px-2 py-1.5 text-[10px] font-medium text-slate-800 outline-none focus:border-rose-500"
              >
                <option value="none">None</option>
                <option value="lift">Spring Lift</option>
                <option value="scale">Spring Scale</option>
                <option value="glow">Glow Lift</option>
                <option value="tilt">Micro Tilt</option>
              </select>
            </div>
          </div>

          <DialScrubber
            label="Duration"
            value={leadMotionNode?.motion?.duration ?? 0.55}
            min={0.15}
            max={2.4}
            step={0.05}
            unit="s"
            accent="rose"
            onChange={(duration) => updateAllMotion({ duration }, false)}
          />
        </DialFolder>
      )}

      {/* 3. SHADER & CURSOR FX (Live GPU & Canvas Parameters) */}
      <DialFolder
        title="Shader & Surface FX"
        badge={
          activeShaderNode?.shader
            ? activeShaderNode.shader.kind
            : activeFxNode?.fx
              ? activeFxNode.fx.kind
              : "off"
        }
        defaultOpen={Boolean(activeShaderNode || activeFxNode)}
      >
        {!activeShaderNode && !activeFxNode && targetContainer && (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                updateNode(
                  targetContainer.id,
                  {
                    shader: {
                      kind: "mesh-gradient",
                      colors: [accentHex, "#9333EA", "#0F172A", "#38BDF8"],
                      colorBack: "#0F172A",
                      speed: 0.85,
                      scale: 1,
                      distortion: 0.65,
                      swirl: 0.25,
                      opacity: 1,
                    },
                  },
                  true
                );
                showToast(`Attached Paper Shader to "${targetContainer.name}"`);
              }}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50/70 py-1.5 text-[10px] font-semibold text-purple-700 hover:bg-purple-100"
            >
              <Sparkles className="h-3 w-3" />
              + Paper Shader
            </button>
            <button
              type="button"
              onClick={() => {
                updateNode(
                  targetContainer.id,
                  {
                    fx: {
                      kind: "pixel-grid",
                      cellSize: 18,
                      intensity: 0.85,
                      speed: 1,
                      interactive: true,
                    },
                  },
                  true
                );
                showToast(`Attached Cursor FX to "${targetContainer.name}"`);
              }}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 py-1.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Wand2 className="h-3 w-3" />
              + Cursor FX
            </button>
          </div>
        )}

        {activeShaderNode?.shader && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedNodeIds([activeShaderNode.id])}
                className="truncate text-[10px] font-semibold text-purple-800 hover:underline"
              >
                {activeShaderNode.name} · Shader
              </button>
              <div className="flex items-center gap-1">
                <select
                  value={activeShaderNode.shader.kind}
                  onChange={(e) =>
                    updateNode(
                      activeShaderNode.id,
                      {
                        shader: {
                          ...activeShaderNode.shader!,
                          kind: e.target.value as PaperShaderKind,
                        },
                      },
                      true
                    )
                  }
                  className="rounded border border-purple-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-800"
                >
                  {SHADER_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => updateNode(activeShaderNode.id, { shader: null }, true)}
                  className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
            <DialScrubber
              label="Speed"
              value={activeShaderNode.shader.speed ?? 0.85}
              min={0}
              max={3}
              step={0.05}
              unit="×"
              accent="purple"
              onChange={(speed) =>
                updateNode(
                  activeShaderNode.id,
                  { shader: { ...activeShaderNode.shader!, speed } },
                  false
                )
              }
            />
            <DialScrubber
              label="Scale"
              value={activeShaderNode.shader.scale ?? 1}
              min={0.2}
              max={3}
              step={0.05}
              unit="×"
              accent="purple"
              onChange={(scale) =>
                updateNode(
                  activeShaderNode.id,
                  { shader: { ...activeShaderNode.shader!, scale } },
                  false
                )
              }
            />
            <DialScrubber
              label="Distortion"
              value={activeShaderNode.shader.distortion ?? 0.65}
              min={0}
              max={1.5}
              step={0.05}
              accent="purple"
              onChange={(distortion) =>
                updateNode(
                  activeShaderNode.id,
                  { shader: { ...activeShaderNode.shader!, distortion } },
                  false
                )
              }
            />
            <DialScrubber
              label="Swirl"
              value={activeShaderNode.shader.swirl ?? 0.25}
              min={0}
              max={1.5}
              step={0.05}
              accent="purple"
              onChange={(swirl) =>
                updateNode(
                  activeShaderNode.id,
                  { shader: { ...activeShaderNode.shader!, swirl } },
                  false
                )
              }
            />
          </div>
        )}

        {activeFxNode?.fx && (
          <div className="space-y-2 border-t border-slate-900/8 pt-2">
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedNodeIds([activeFxNode.id])}
                className="truncate text-[10px] font-semibold text-indigo-800 hover:underline"
              >
                {activeFxNode.name} · FX
              </button>
              <div className="flex items-center gap-1">
                <select
                  value={activeFxNode.fx.kind}
                  onChange={(e) =>
                    updateNode(
                      activeFxNode.id,
                      { fx: { ...activeFxNode.fx!, kind: e.target.value as InteractiveFxKind } },
                      true
                    )
                  }
                  className="rounded border border-indigo-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-800"
                >
                  {FX_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => updateNode(activeFxNode.id, { fx: null }, true)}
                  className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
            <DialScrubber
              label="Intensity"
              value={Math.round((activeFxNode.fx.intensity ?? 0.85) * 100)}
              min={10}
              max={100}
              step={1}
              unit="%"
              onChange={(pct) =>
                updateNode(
                  activeFxNode.id,
                  { fx: { ...activeFxNode.fx!, intensity: pct / 100 } },
                  false
                )
              }
            />
            <DialScrubber
              label="Cell Size"
              value={activeFxNode.fx.cellSize ?? 18}
              min={8}
              max={44}
              step={1}
              unit="px"
              onChange={(cellSize) =>
                updateNode(activeFxNode.id, { fx: { ...activeFxNode.fx!, cellSize } }, false)
              }
            />
          </div>
        )}
      </DialFolder>

      {/* 4. INTERACTIVE WIDGETS (Vaul Drawer / Embla Carousel) */}
      <DialFolder
        title="Interactive Widgets"
        badge={
          activeWidgetNode?.widget
            ? activeWidgetNode.widget.kind === "vaul-drawer"
              ? "vaul"
              : "embla"
            : "ready"
        }
        defaultOpen={Boolean(activeWidgetNode)}
      >
        {!activeWidgetNode && (
          <div className="grid grid-cols-2 gap-1.5">
            {(analysis.cardGroupParent ?? targetContainer) && (
              <button
                type="button"
                onClick={() => {
                  const host = analysis.cardGroupParent ?? targetContainer!;
                  updateNode(
                    host.id,
                    {
                      widget: {
                        kind: "carousel",
                        slidesPerView: Math.min(2, Math.max(1, host.children.length - 1)),
                        gap: 16,
                        loop: true,
                        autoplay: false,
                        showArrows: true,
                        showDots: true,
                        dragFree: false,
                      },
                    },
                    true
                  );
                  showToast(`Turned "${host.name}" into an Embla Carousel`);
                }}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 py-1.5 text-[10px] font-semibold text-amber-800 hover:bg-amber-100"
              >
                <GalleryHorizontalEnd className="h-3 w-3" />
                Make Carousel
              </button>
            )}
            {targetContainer && (
              <button
                type="button"
                onClick={() => {
                  updateNode(
                    targetContainer.id,
                    {
                      widget: {
                        kind: "vaul-drawer",
                        direction: "bottom",
                        triggerLabel: "Open Drawer",
                        title: targetContainer.name,
                        showHandle: true,
                        dismissible: true,
                        defaultOpen: false,
                      },
                    },
                    true
                  );
                  showToast(`Wrapped "${targetContainer.name}" in a Vaul Drawer`);
                }}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 py-1.5 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <PanelBottomOpen className="h-3 w-3" />
                Vaul Drawer
              </button>
            )}
          </div>
        )}

        {activeWidgetNode?.widget?.kind === "carousel" && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-amber-900">
                Embla Carousel · {activeWidgetNode.name}
              </span>
              <button
                type="button"
                onClick={() => updateNode(activeWidgetNode.id, { widget: null }, true)}
                className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
            <DialScrubber
              label="Slides / View"
              value={activeWidgetNode.widget.slidesPerView ?? 1}
              min={1}
              max={4}
              step={1}
              accent="amber"
              onChange={(slidesPerView) =>
                updateNode(
                  activeWidgetNode.id,
                  {
                    widget: {
                      ...(activeWidgetNode.widget as Extract<
                        NonNullable<SceneNode["widget"]>,
                        { kind: "carousel" }
                      >),
                      slidesPerView,
                    },
                  },
                  true
                )
              }
            />
            <DialScrubber
              label="Slide Gap"
              value={activeWidgetNode.widget.gap ?? 16}
              min={0}
              max={48}
              step={2}
              unit="px"
              accent="amber"
              onChange={(gap) =>
                updateNode(
                  activeWidgetNode.id,
                  {
                    widget: {
                      ...(activeWidgetNode.widget as Extract<
                        NonNullable<SceneNode["widget"]>,
                        { kind: "carousel" }
                      >),
                      gap,
                    },
                  },
                  false
                )
              }
            />
            <div className="grid grid-cols-2 gap-1.5">
              <DialToggle
                label="Loop"
                checked={activeWidgetNode.widget.loop !== false}
                onChange={(loop) =>
                  updateNode(
                    activeWidgetNode.id,
                    {
                      widget: {
                        ...(activeWidgetNode.widget as Extract<
                          NonNullable<SceneNode["widget"]>,
                          { kind: "carousel" }
                        >),
                        loop,
                      },
                    },
                    true
                  )
                }
              />
              <DialToggle
                label="Autoplay"
                checked={Boolean(activeWidgetNode.widget.autoplay)}
                onChange={(autoplay) =>
                  updateNode(
                    activeWidgetNode.id,
                    {
                      widget: {
                        ...(activeWidgetNode.widget as Extract<
                          NonNullable<SceneNode["widget"]>,
                          { kind: "carousel" }
                        >),
                        autoplay,
                      },
                    },
                    true
                  )
                }
              />
            </div>
          </div>
        )}

        {activeWidgetNode?.widget?.kind === "vaul-drawer" && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-emerald-900">
                Vaul Drawer · {activeWidgetNode.name}
              </span>
              <button
                type="button"
                onClick={() => updateNode(activeWidgetNode.id, { widget: null }, true)}
                className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-900/10 bg-[#F4F5F8] p-0.5 text-[10px]">
              {(["bottom", "right", "left"] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() =>
                    updateNode(
                      activeWidgetNode.id,
                      {
                        widget: {
                          ...(activeWidgetNode.widget as Extract<
                            NonNullable<SceneNode["widget"]>,
                            { kind: "vaul-drawer" }
                          >),
                          direction: dir,
                        },
                      },
                      true
                    )
                  }
                  className={`cursor-pointer rounded-md py-1 font-semibold capitalize ${
                    (activeWidgetNode.widget?.kind === "vaul-drawer"
                      ? activeWidgetNode.widget.direction ?? "bottom"
                      : "bottom") === dir
                      ? "bg-white text-emerald-700 shadow-xs ring-1 ring-slate-900/10"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  {dir}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                const cur = activeWidgetNode.widget as Extract<
                  NonNullable<SceneNode["widget"]>,
                  { kind: "vaul-drawer" }
                >;
                updateNode(
                  activeWidgetNode.id,
                  { widget: { ...cur, defaultOpen: !cur.defaultOpen } },
                  false
                );
              }}
              className="w-full cursor-pointer rounded-lg bg-emerald-600 py-1.5 text-[10.5px] font-semibold text-white hover:bg-emerald-700"
            >
              {activeWidgetNode.widget.defaultOpen ? "Close Live Drawer" : "Preview Live Drawer"}
            </button>
          </div>
        )}
      </DialFolder>

      {/* 5. CUSTOM AI-DEFINED DIALS (if present) */}
      {analysis.customDialPairs.length > 0 && (
        <DialFolder
          title="Custom Dials"
          badge={`${analysis.customDialPairs.length}`}
          defaultOpen={true}
        >
          {analysis.customDialPairs.map(({ node, dial }) => {
            const curVal = readNodeDotPath(node, dial.target);
            if (dial.type === "number") {
              const numVal =
                typeof curVal === "number"
                  ? curVal
                  : parseFloat(String(curVal ?? dial.min ?? 0)) || 0;
              return (
                <DialScrubber
                  key={`${node.id}-${dial.id}`}
                  label={dial.label}
                  value={numVal}
                  min={dial.min ?? 0}
                  max={dial.max ?? 100}
                  step={dial.step ?? 1}
                  unit={dial.unit ?? ""}
                  onChange={(v) => applyCustomDial(node, dial, v)}
                />
              );
            }
            if (dial.type === "boolean") {
              return (
                <DialToggle
                  key={`${node.id}-${dial.id}`}
                  label={dial.label}
                  checked={Boolean(curVal)}
                  onChange={(v) => applyCustomDial(node, dial, v)}
                />
              );
            }
            return null;
          })}
        </DialFolder>
      )}
    </div>
  );
}
