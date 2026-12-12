"use client";

import React, { useMemo } from "react";
import {
  Code2,
  Minus,
  PenTool,
  Plus,
  Sparkles,
  Spline,
} from "lucide-react";
import type { ColorToken, SceneNode, VectorSpec } from "@/types/document";
import { useStudioStore } from "@/store/studio-store";
import { extractCssVarName, resolveTokenDisplayValue } from "@/lib/css-compiler";
import {
  createVectorPreset,
  regenerateParametricVector,
  runVectorBooleanOp,
  type BooleanPathInput,
  type VectorBooleanOp,
} from "@/lib/vector-engine";

export interface VectorDialsProps {
  selectedNodes?: SceneNode[];
}

function BooleanIcon({ op }: { op: VectorBooleanOp }) {
  switch (op) {
    case "unite":
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none">
          <path
            d="M2.5 2.5h7v4h4v7h-7v-4h-4v-7z"
            fill="currentColor"
            fillOpacity={0.22}
            stroke="currentColor"
            strokeWidth={1.3}
            strokeLinejoin="round"
          />
        </svg>
      );
    case "subtract":
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none">
          <path
            d="M2.5 2.5h7v4h-3v3h-4v-7z"
            fill="currentColor"
            fillOpacity={0.25}
            stroke="currentColor"
            strokeWidth={1.3}
            strokeLinejoin="round"
          />
          <rect
            x="6.5"
            y="6.5"
            width="7"
            height="7"
            stroke="currentColor"
            strokeOpacity={0.55}
            strokeWidth={1.2}
            strokeDasharray="2 1.5"
          />
        </svg>
      );
    case "intersect":
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none">
          <rect
            x="2.5"
            y="2.5"
            width="7"
            height="7"
            stroke="currentColor"
            strokeOpacity={0.45}
            strokeWidth={1.2}
          />
          <rect
            x="6.5"
            y="6.5"
            width="7"
            height="7"
            stroke="currentColor"
            strokeOpacity={0.45}
            strokeWidth={1.2}
          />
          <rect
            x="6.5"
            y="6.5"
            width="3"
            height="3"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth={1.2}
          />
        </svg>
      );
    case "exclude":
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none">
          <path
            d="M2.5 2.5h7v4h-3v3h-4v-7zM9.5 6.5h4v7h-7v-4h3v-3z"
            fill="currentColor"
            fillOpacity={0.22}
            stroke="currentColor"
            strokeWidth={1.25}
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

interface PaintPickerProps {
  label: string;
  value: string;
  tokens: ColorToken[];
  onChange: (next: string) => void;
}

function TokenPaintPicker({ label, value, tokens, onChange }: PaintPickerProps) {
  const isNone = !value || value === "none" || value === "transparent";
  const activeVar = extractCssVarName(value);
  const activeToken = activeVar ? tokens.find((t) => t.cssVar === activeVar) : null;
  const resolvedHex = useMemo(() => {
    if (isNone) return "#0f172a";
    if (activeToken) {
      return activeToken.value.startsWith("#") ? activeToken.value : "#4f46e5";
    }
    if (value.startsWith("#") && (value.length === 7 || value.length === 4)) {
      return value;
    }
    return "#4f46e5";
  }, [activeToken, isNone, value]);

  const selectableTokens = useMemo(
    () => tokens.filter((t) => !t.value.startsWith("rgba(") || t.group !== "border"),
    [tokens]
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-slate-600">{label}</span>
        <span className="font-mono text-[10px] text-slate-400">
          {isNone ? "none" : activeToken ? activeToken.name : value}
        </span>
      </div>

      {/* Swatch + Hex Input Row */}
      <div className="flex items-center gap-1.5">
        <label className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-md border border-slate-900/12 bg-[#F4F5F8]">
          {isNone ? (
            <span className="h-[1.5px] w-7 -rotate-45 bg-rose-500/80" />
          ) : (
            <span
              className="h-4 w-4 rounded-[3px] ring-1 ring-slate-900/15"
              style={{ backgroundColor: activeToken ? activeToken.value : value }}
            />
          )}
          <input
            type="color"
            value={resolvedHex}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
            title={`Pick custom ${label.toLowerCase()} color`}
          />
        </label>

        <input
          type="text"
          value={isNone ? "none" : value}
          onChange={(e) => onChange(e.target.value.trim() || "none")}
          className="h-7 min-w-0 flex-1 rounded-md border border-slate-900/10 bg-[#F4F5F8] px-2 font-mono text-[11px] text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:bg-white"
          placeholder="none or #hex"
        />

        <button
          type="button"
          onClick={() => onChange("none")}
          className={`h-7 rounded-md border px-2 text-[10px] font-medium transition-colors ${
            isNone
              ? "border-indigo-300 bg-indigo-50 text-indigo-700"
              : "border-slate-900/10 bg-[#F4F5F8] text-slate-600 hover:bg-[#EBEDF3] hover:text-slate-900"
          }`}
        >
          None
        </button>
      </div>

      {/* Design Token Chips */}
      <div className="flex flex-wrap items-center gap-1">
        {selectableTokens.map((tok) => {
          const cssRef = `var(${tok.cssVar})`;
          const selected = value === cssRef;
          return (
            <button
              key={tok.id}
              type="button"
              onClick={() => onChange(cssRef)}
              title={`${tok.name} (${tok.cssVar}: ${tok.value})`}
              className={`group flex h-5 items-center gap-1 rounded border px-1.5 text-[10px] font-medium transition-all ${
                selected
                  ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                  : "border-slate-900/10 bg-[#F4F5F8] text-slate-600 hover:border-slate-900/20 hover:bg-[#EBEDF3] hover:text-slate-900"
              }`}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-slate-900/15"
                style={{ backgroundColor: tok.value }}
              />
              <span className="max-w-[56px] truncate">{tok.name.split(" ")[0]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const BOOLEAN_ACTIONS: Array<{ op: VectorBooleanOp; label: string }> = [
  { op: "unite", label: "Union" },
  { op: "subtract", label: "Subtract" },
  { op: "intersect", label: "Intersect" },
  { op: "exclude", label: "Exclude" },
];

const DASH_PRESETS: Array<{ label: string; value: string }> = [
  { label: "Solid", value: "" },
  { label: "Dashed", value: "6 4" },
  { label: "Dotted", value: "2 4" },
];

export function VectorDials({ selectedNodes: propNodes }: VectorDialsProps) {
  const doc = useStudioStore((s) => s.doc);
  const selectedNodeIds = useStudioStore((s) => s.selectedNodeIds);
  const activeBreakpoint = useStudioStore((s) => s.activeBreakpoint);
  const zoom = useStudioStore((s) => s.viewport.zoom);
  const editingVectorNodeId = useStudioStore((s) => s.editingVectorNodeId);
  const updateNodeVector = useStudioStore((s) => s.updateNodeVector);
  const applyVectorBoolean = useStudioStore((s) => s.applyVectorBoolean);
  const setEditingVectorNodeId = useStudioStore((s) => s.setEditingVectorNodeId);
  const setModalOpen = useStudioStore((s) => s.setModalOpen);
  const addNode = useStudioStore((s) => s.addNode);
  const setSelectedNodeIds = useStudioStore((s) => s.setSelectedNodeIds);
  const showToast = useStudioStore((s) => s.showToast);

  const vectorNodes = useMemo(() => {
    const source =
      propNodes ??
      selectedNodeIds
        .map((id) => doc.nodes[id])
        .filter((n): n is SceneNode => Boolean(n));
    return source.filter((n) => n.type === "vector" && Boolean(n.vector));
  }, [doc.nodes, propNodes, selectedNodeIds]);

  if (vectorNodes.length === 0) return null;

  const primary = vectorNodes[0];
  const vec = primary.vector as VectorSpec;
  const canBoolean = vectorNodes.length >= 2;
  const isEditingPath = editingVectorNodeId === primary.id;

  const applyParametricPatch = (patch: Partial<VectorSpec>) => {
    const nextSpec: VectorSpec = { ...vec, ...patch };
    const regen = regenerateParametricVector(nextSpec);
    updateNodeVector(primary.id, {
      ...patch,
      pathData: regen.pathData,
      points: regen.points,
    });
  };

  const handleRunBoolean = (op: VectorBooleanOp, label: string) => {
    if (!canBoolean) return;

    // Collect DOM boxes (if mounted) to detect real overlap vs flow-stack siblings
    const rects = vectorNodes.map((n) => {
      const sel =
        `[data-artboard-bp="${activeBreakpoint}"] [data-node-id="${n.id}"]`;
      const el =
        document.querySelector(sel) ??
        document.querySelector(`[data-node-id="${n.id}"]`);
      const rect = el?.getBoundingClientRect();
      const fallbackW = n.sizing.width ?? n.vector?.viewBox.width ?? 96;
      const fallbackH = n.sizing.height ?? n.vector?.viewBox.height ?? 96;
      if (!rect || rect.width < 1 || rect.height < 1) {
        return {
          left: 0,
          top: 0,
          width: fallbackW,
          height: fallbackH,
          measured: false,
        };
      }
      const scale = Math.max(0.15, zoom);
      return {
        left: rect.left / scale,
        top: rect.top / scale,
        width: rect.width / scale,
        height: rect.height / scale,
        measured: true,
      };
    });

    // Check if first two bounding boxes intersect in canvas space
    const a = rects[0];
    const b = rects[1];
    const boxesOverlap =
      a.measured &&
      b.measured &&
      a.left < b.left + b.width - 2 &&
      a.left + a.width > b.left + 2 &&
      a.top < b.top + b.height - 2 &&
      a.top + a.height > b.top + 2;

    const minLeft = Math.min(...rects.map((r) => r.left));
    const minTop = Math.min(...rects.map((r) => r.top));

    const inputs: BooleanPathInput[] = vectorNodes.map((n, idx) => {
      const v = n.vector as VectorSpec;
      const r = rects[idx];
      const offsetX = boxesOverlap ? r.left - minLeft : idx * Math.round(r.width * 0.38);
      const offsetY = boxesOverlap ? r.top - minTop : idx * Math.round(r.height * 0.22);
      return {
        pathData: v.pathData,
        viewBox: v.viewBox,
        width: r.width,
        height: r.height,
        offsetX,
        offsetY,
      };
    });

    const result = runVectorBooleanOp(inputs, op);
    if (!result) {
      showToast(`Boolean ${label} produced empty geometry`);
      return;
    }

    applyVectorBoolean(
      vectorNodes.map((n) => n.id),
      label,
      result.pathData,
      result.viewBox
    );
  };

  const handleCreateBooleanPartner = () => {
    const parentId = primary.parentId;
    if (!parentId) return;
    const partnerKind = vec.shapeKind === "ellipse" ? "rect" : "ellipse";
    const w = primary.sizing.width ?? vec.viewBox.width ?? 96;
    const h = primary.sizing.height ?? vec.viewBox.height ?? 96;
    const preset = createVectorPreset(partnerKind, { width: w, height: h });
    const newId = addNode(parentId, {
      name: partnerKind === "ellipse" ? "Boolean Circle" : "Boolean Rect",
      type: "vector",
      sizing: { widthMode: "fixed", heightMode: "fixed", width: w, height: h },
      positioning: { mode: "flow" },
      styles: {},
      vector: {
        ...preset,
        fill: vec.fill !== "none" ? vec.fill : "var(--color-accent)",
      },
    });
    setSelectedNodeIds([primary.id, newId]);
    showToast("Paired second vector — pick Union, Subtract, Intersect, or Exclude");
  };

  const maxCornerRadius = Math.floor(
    Math.min(vec.viewBox.width, vec.viewBox.height) / 2
  );

  const previewFill =
    vec.fill === "none"
      ? "none"
      : resolveTokenDisplayValue(vec.fill, doc.tokens) || vec.fill;
  const previewStroke =
    vec.stroke === "none"
      ? "none"
      : resolveTokenDisplayValue(vec.stroke, doc.tokens) || vec.stroke;

  return (
    <div className="space-y-4 text-[11px] text-slate-900">
      {/* Header + Live Micro Preview */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-900/10 bg-[#F4F5F8]">
            <svg
              viewBox={`0 0 ${vec.viewBox.width} ${vec.viewBox.height}`}
              className="h-4 w-4 overflow-visible"
            >
              {vec.rawSvgInner ? (
                <g
                  fill={previewFill}
                  stroke={previewStroke}
                  strokeWidth={vec.strokeWidth}
                  dangerouslySetInnerHTML={{ __html: vec.rawSvgInner }}
                />
              ) : (
                <path
                  d={vec.pathData}
                  fill={previewFill}
                  stroke={previewStroke}
                  strokeWidth={vec.strokeWidth}
                  strokeDasharray={vec.strokeDasharray}
                  strokeLinecap={vec.strokeLinecap}
                  strokeLinejoin={vec.strokeLinejoin}
                />
              )}
            </svg>
          </div>
          <div>
            <div className="text-[11px] font-semibold tracking-tight text-slate-900">
              Vector Geometry
            </div>
            <div className="font-mono text-[10px] text-slate-500 tabular-nums">
              {vectorNodes.length > 1
                ? `${vectorNodes.length} vectors selected`
                : `${vec.shapeKind} · ${Math.round(vec.viewBox.width)}×${Math.round(vec.viewBox.height)}`}
            </div>
          </div>
        </div>
        <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-indigo-700">
          SVG
        </span>
      </div>

      {/* Boolean Operations Bar (Paper.js Engine) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Boolean Operations
          </span>
          {canBoolean ? (
            <span className="font-mono text-[10px] font-medium text-indigo-600 tabular-nums">
              {vectorNodes.length} shapes ready
            </span>
          ) : (
            <button
              type="button"
              onClick={handleCreateBooleanPartner}
              className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-700 transition-colors"
              title="Add a paired shape and multi-select both to test Boolean Ops"
            >
              + Pair Shape
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1">
          {BOOLEAN_ACTIONS.map(({ op, label }) => (
            <button
              key={op}
              type="button"
              disabled={!canBoolean}
              onClick={() => handleRunBoolean(op, label)}
              className={`flex flex-col items-center justify-center gap-1 rounded-md border py-1.5 transition-all ${
                canBoolean
                  ? "border-slate-900/10 bg-[#F4F5F8] text-slate-800 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 active:scale-[0.98]"
                  : "cursor-not-allowed border-slate-900/8 bg-[#F8F9FB] text-slate-300"
              }`}
              title={
                canBoolean
                  ? `Boolean ${label} (${vectorNodes.length} vectors)`
                  : "Shift-click a 2nd vector or click + Pair Shape"
              }
            >
              <BooleanIcon op={op} />
              <span className="text-[9.5px] font-medium">{label}</span>
            </button>
          ))}
        </div>

        {!canBoolean && (
          <div className="flex items-center justify-between rounded-md border border-slate-900/8 bg-[#F8F9FB] px-2.5 py-1.5 text-[10px] text-slate-500">
            <span>Boolean Lab: Shift-select 2+ vectors to combine paths</span>
          </div>
        )}
      </div>

      {/* Parametric Shape Controls */}
      {(vec.shapeKind === "rect" ||
        vec.shapeKind === "polygon" ||
        vec.shapeKind === "star") && (
        <div className="space-y-2.5 rounded-lg border border-slate-900/8 bg-[#F8F9FB] p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Parametric Shape
          </div>

          {vec.shapeKind === "rect" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Corner Radius</span>
                <span className="font-mono text-[11px] text-slate-900 tabular-nums">
                  {Math.round(vec.cornerRadius ?? 0)}px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(1, maxCornerRadius)}
                step={1}
                value={vec.cornerRadius ?? 0}
                onChange={(e) =>
                  applyParametricPatch({ cornerRadius: Number(e.target.value) })
                }
                className="h-1.5 w-full cursor-pointer accent-indigo-600"
              />
            </div>
          )}

          {vec.shapeKind === "polygon" && (
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Sides</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    applyParametricPatch({
                      sides: Math.max(3, (vec.sides ?? 6) - 1),
                    })
                  }
                  className="flex h-6 w-6 items-center justify-center rounded border border-slate-900/10 bg-white text-slate-600 hover:bg-[#F4F5F8] hover:text-slate-900"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="w-8 text-center font-mono text-[11px] font-medium text-slate-900 tabular-nums">
                  {vec.sides ?? 6}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    applyParametricPatch({
                      sides: Math.min(12, (vec.sides ?? 6) + 1),
                    })
                  }
                  className="flex h-6 w-6 items-center justify-center rounded border border-slate-900/10 bg-white text-slate-600 hover:bg-[#F4F5F8] hover:text-slate-900"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}

          {vec.shapeKind === "star" && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Points</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      applyParametricPatch({
                        sides: Math.max(3, (vec.sides ?? 5) - 1),
                      })
                    }
                    className="flex h-6 w-6 items-center justify-center rounded border border-slate-900/10 bg-white text-slate-600 hover:bg-[#F4F5F8] hover:text-slate-900"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="w-8 text-center font-mono text-[11px] font-medium text-slate-900 tabular-nums">
                    {vec.sides ?? 5}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      applyParametricPatch({
                        sides: Math.min(12, (vec.sides ?? 5) + 1),
                      })
                    }
                    className="flex h-6 w-6 items-center justify-center rounded border border-slate-900/10 bg-white text-slate-600 hover:bg-[#F4F5F8] hover:text-slate-900"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Inner Radius</span>
                  <span className="font-mono text-[11px] text-slate-900 tabular-nums">
                    {Math.round((vec.innerRadius ?? 0.45) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={0.85}
                  step={0.01}
                  value={vec.innerRadius ?? 0.45}
                  onChange={(e) =>
                    applyParametricPatch({ innerRadius: Number(e.target.value) })
                  }
                  className="h-1.5 w-full cursor-pointer accent-indigo-600"
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* Fill Dial */}
      <TokenPaintPicker
        label="Fill"
        value={vec.fill}
        tokens={doc.tokens.colors}
        onChange={(nextFill) => {
          for (const n of vectorNodes) {
            updateNodeVector(n.id, { fill: nextFill });
          }
        }}
      />

      {/* Stroke Dial */}
      <div className="space-y-3 border-t border-slate-900/8 pt-3">
        <TokenPaintPicker
          label="Stroke"
          value={vec.stroke}
          tokens={doc.tokens.colors}
          onChange={(nextStroke) => {
            for (const n of vectorNodes) {
              const currW = n.vector?.strokeWidth ?? 0;
              updateNodeVector(n.id, {
                stroke: nextStroke,
                strokeWidth:
                  nextStroke !== "none" && currW <= 0 ? 2 : nextStroke === "none" ? 0 : currW,
              });
            }
          }}
        />

        {/* Stroke Width Scrubber */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Stroke Width</span>
            <span className="font-mono text-[11px] text-slate-900 tabular-nums">
              {vec.strokeWidth}px
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={12}
            step={0.5}
            value={vec.strokeWidth}
            onChange={(e) => {
              const w = Number(e.target.value);
              for (const n of vectorNodes) {
                updateNodeVector(n.id, {
                  strokeWidth: w,
                  stroke:
                    w > 0 && (!n.vector?.stroke || n.vector.stroke === "none")
                      ? "var(--color-text)"
                      : n.vector?.stroke,
                });
              }
            }}
            className="h-1.5 w-full cursor-pointer accent-indigo-600"
          />
        </div>

        {/* Dash Pattern Presets */}
        <div className="space-y-1">
          <span className="text-[10px] font-medium text-slate-500">Dash Pattern</span>
          <div className="grid grid-cols-3 gap-1">
            {DASH_PRESETS.map((preset) => {
              const active = (vec.strokeDasharray ?? "") === preset.value;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    for (const n of vectorNodes) {
                      updateNodeVector(n.id, {
                        strokeDasharray: preset.value || undefined,
                      });
                    }
                  }}
                  className={`h-6 rounded border text-[10px] font-medium transition-colors ${
                    active
                      ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                      : "border-slate-900/10 bg-[#F4F5F8] text-slate-600 hover:bg-[#EBEDF3] hover:text-slate-900"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Line Cap & Line Join */}
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <span className="text-[10px] font-medium text-slate-500">Cap</span>
            <div className="grid grid-cols-3 gap-0.5 rounded-md border border-slate-900/10 bg-[#F4F5F8] p-0.5">
              {(["butt", "round", "square"] as const).map((cap) => {
                const active = (vec.strokeLinecap ?? "round") === cap;
                return (
                  <button
                    key={cap}
                    type="button"
                    onClick={() => {
                      for (const n of vectorNodes) {
                        updateNodeVector(n.id, { strokeLinecap: cap });
                      }
                    }}
                    className={`rounded py-1 text-[9.5px] capitalize transition-colors ${
                      active
                        ? "bg-white font-semibold text-indigo-700 shadow-xs ring-1 ring-slate-900/10"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {cap}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[10px] font-medium text-slate-500">Join</span>
            <div className="grid grid-cols-3 gap-0.5 rounded-md border border-slate-900/10 bg-[#F4F5F8] p-0.5">
              {(["miter", "round", "bevel"] as const).map((join) => {
                const active = (vec.strokeLinejoin ?? "round") === join;
                return (
                  <button
                    key={join}
                    type="button"
                    onClick={() => {
                      for (const n of vectorNodes) {
                        updateNodeVector(n.id, { strokeLinejoin: join });
                      }
                    }}
                    className={`rounded py-1 text-[9.5px] capitalize transition-colors ${
                      active
                        ? "bg-white font-semibold text-indigo-700 shadow-xs ring-1 ring-slate-900/10"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {join}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Quick Vector Actions */}
      <div className="space-y-1.5 border-t border-slate-900/8 pt-3">
        <button
          type="button"
          onClick={() =>
            setEditingVectorNodeId(isEditingPath ? null : primary.id)
          }
          className={`flex h-8 w-full items-center justify-center gap-1.5 rounded-md border text-[11px] font-medium transition-all ${
            isEditingPath
              ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
              : "border-slate-900/10 bg-[#F4F5F8] text-slate-800 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
          }`}
        >
          {isEditingPath ? (
            <>
              <PenTool className="h-3.5 w-3.5" />
              Finish Path Editing
            </>
          ) : (
            <>
              <Spline className="h-3.5 w-3.5" />
              Edit Path Nodes
            </>
          )}
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setModalOpen("svgImportOpen", true)}
            className="flex h-7 items-center justify-center gap-1.5 rounded-md border border-slate-900/10 bg-[#F4F5F8] text-[10.5px] font-medium text-slate-600 hover:border-slate-900/20 hover:bg-[#EBEDF3] hover:text-slate-900 transition-colors"
          >
            <Code2 className="h-3 w-3" />
            Paste / Import SVG
          </button>
          <button
            type="button"
            onClick={() => setModalOpen("iconPickerOpen", true)}
            className="flex h-7 items-center justify-center gap-1.5 rounded-md border border-slate-900/10 bg-[#F4F5F8] text-[10.5px] font-medium text-slate-600 hover:border-slate-900/20 hover:bg-[#EBEDF3] hover:text-slate-900 transition-colors"
          >
            <Sparkles className="h-3 w-3" />
            Browse Icons
          </button>
        </div>
      </div>
    </div>
  );
}
