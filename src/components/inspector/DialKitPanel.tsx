"use client";

import React, { useMemo } from "react";
import {
  Copy,
  GalleryHorizontalEnd,
  Layers2,
  PanelBottomOpen,
  Sliders,
  Sparkles,
  Trash2,
  Wand2,
  Zap,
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

function DialSlider({
  label,
  value,
  min,
  max,
  step = 0.05,
  unit = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (next: number) => void;
}) {
  const display = Number.isInteger(step) ? String(Math.round(value)) : value.toFixed(2);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[10px]">
        <span className="font-medium text-slate-600">{label}</span>
        <span className="rounded bg-slate-900/[0.04] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold tabular-nums text-slate-800">
          {display}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-indigo-600"
      />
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
      className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-slate-900/8 bg-white px-2.5 py-1.5 text-[10px] font-medium text-slate-700 transition-colors hover:border-slate-900/15"
    >
      <span>{label}</span>
      <span
        className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
          checked ? "bg-indigo-600" : "bg-slate-200"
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

export function DialKitPanel() {
  const doc = useStudioStore((s) => s.doc);
  const activeSpace = useStudioStore((s) => s.activeSpace);
  const activeComponentId = useStudioStore((s) => s.activeComponentId);
  const selectedNodeIds = useStudioStore((s) => s.selectedNodeIds);
  const setSelectedNodeIds = useStudioStore((s) => s.setSelectedNodeIds);
  const updateNode = useStudioStore((s) => s.updateNode);
  const showToast = useStudioStore((s) => s.showToast);

  const selectedNode = selectedNodeIds[0] ? doc.nodes[selectedNodeIds[0]] ?? null : null;

  // Determine the active subtree root so DialKit surfaces ALL interactive layers in the component!
  const scopeRootId = useMemo(() => {
    if (activeSpace === "edit-component") {
      const comp =
        (activeComponentId ? doc.components[activeComponentId] : null) ??
        Object.values(doc.components)[0] ??
        null;
      if (comp) return getComponentVariantRootId(comp, comp.defaultVariant);
    }
    return selectedNode?.id ?? null;
  }, [activeSpace, activeComponentId, doc.components, selectedNode?.id]);

  // Collect all nodes in scope that have shaders, FX, motion, widgets, or custom dials
  const dialableNodes = useMemo(() => {
    const out: SceneNode[] = [];
    const seen = new Set<string>();
    const walk = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      const n = doc.nodes[id];
      if (!n) return;
      const hasInteractive =
        Boolean(n.shader) ||
        Boolean(n.fx) ||
        Boolean(
          n.motion &&
            ((n.motion.preset && n.motion.preset !== "none") ||
              (n.motion.hoverEffect && n.motion.hoverEffect !== "none") ||
              (n.motion.tapEffect && n.motion.tapEffect !== "none"))
        ) ||
        Boolean(n.widget) ||
        Boolean(n.dials && n.dials.length > 0);
      if (hasInteractive) out.push(n);
      for (const cid of n.children) walk(cid);
    };
    if (scopeRootId) walk(scopeRootId);
    if (selectedNode && !seen.has(selectedNode.id)) walk(selectedNode.id);
    return out;
  }, [doc.nodes, scopeRootId, selectedNode]);

  const targetNode =
    selectedNode ?? (scopeRootId ? doc.nodes[scopeRootId] ?? null : null);
  const canAttachContainer =
    targetNode && (targetNode.type === "stack" || targetNode.type === "grid");

  const accentHex =
    doc.tokens.colors.find((c) => c.cssVar === "--color-accent")?.value ?? "#4F46E5";
  const surfaceHex =
    doc.tokens.colors.find((c) => c.cssVar === "--color-canvas")?.value ?? "#0F172A";

  const applyCustomDial = (node: SceneNode, dial: DialControlDef, val: number | string | boolean) => {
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
      const formatted =
        typeof val === "number" && dial.unit ? `${val}${dial.unit}` : val;
      updateNode(
        node.id,
        { styles: { ...node.styles, [propKey]: formatted } },
        false
      );
    } else if (rootKey === "stack" && node.stack) {
      const formatted =
        typeof val === "number" && dial.unit ? `${val}${dial.unit}` : `${val}px`;
      updateNode(
        node.id,
        { stack: { ...node.stack, [propKey]: formatted } },
        false
      );
    }
  };

  const handleCopyConfig = () => {
    const payload = dialableNodes.map((n) => ({
      nodeId: n.id,
      name: n.name,
      ...(n.shader ? { shader: n.shader } : {}),
      ...(n.fx ? { fx: n.fx } : {}),
      ...(n.motion ? { motion: n.motion } : {}),
      ...(n.widget ? { widget: n.widget } : {}),
      ...(n.dials ? { dials: n.dials } : {}),
    }));
    void navigator.clipboard?.writeText(JSON.stringify(payload, null, 2));
    showToast("Copied DialKit parameters JSON");
  };

  return (
    <div className="flex flex-col gap-3 p-3">
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-900/10 bg-[#F8F9FB] px-3 py-2">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
            <Sliders className="h-3.5 w-3.5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-900">DialKit</div>
            <div className="font-mono text-[9px] text-slate-500">
              {dialableNodes.length} live interactive {dialableNodes.length === 1 ? "layer" : "layers"}
            </div>
          </div>
        </div>
        {dialableNodes.length > 0 && (
          <button
            type="button"
            onClick={handleCopyConfig}
            title="Copy live DialKit JSON parameters"
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-900/10 bg-white px-2 py-1 text-[10px] font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
          >
            <Copy className="h-3 w-3" />
            JSON
          </button>
        )}
      </div>

      {/* Quick Attach Approved Library Primitives on Selected Layer */}
      {targetNode && (
        <div className="rounded-xl border border-slate-900/10 bg-white p-2.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Attach to “{targetNode.name}”
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {canAttachContainer && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    updateNode(
                      targetNode.id,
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
                    showToast("Attached Paper Shader (Mesh Gradient)");
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-900/10 bg-[#F8F9FB] px-2 py-1.5 text-[10px] font-semibold text-slate-700 transition-colors hover:border-purple-300 hover:bg-purple-50 hover:text-purple-700"
                >
                  <Sparkles className="h-3 w-3 text-purple-600" />
                  + Paper Shader
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateNode(
                      targetNode.id,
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
                    showToast("Attached Studio FX (Pixel Grid)");
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-900/10 bg-[#F8F9FB] px-2 py-1.5 text-[10px] font-semibold text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  <Wand2 className="h-3 w-3 text-indigo-600" />
                  + Cursor FX
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateNode(
                      targetNode.id,
                      {
                        widget: {
                          kind: "vaul-drawer",
                          direction: "bottom",
                          triggerLabel: "Open Drawer",
                          title: targetNode.name,
                          description: "Physics-driven Vaul sheet",
                          showHandle: true,
                          dismissible: true,
                          defaultOpen: false,
                        },
                      },
                      true
                    );
                    showToast("Converted layer to Vaul Drawer");
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-900/10 bg-[#F8F9FB] px-2 py-1.5 text-[10px] font-semibold text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                >
                  <PanelBottomOpen className="h-3 w-3 text-emerald-600" />
                  + Vaul Drawer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateNode(
                      targetNode.id,
                      {
                        widget: {
                          kind: "carousel",
                          slidesPerView: 1,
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
                    showToast("Converted layer to Embla Carousel");
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-900/10 bg-[#F8F9FB] px-2 py-1.5 text-[10px] font-semibold text-slate-700 transition-colors hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700"
                >
                  <GalleryHorizontalEnd className="h-3 w-3 text-amber-600" />
                  + Carousel
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                updateNode(
                  targetNode.id,
                  {
                    motion: {
                      preset: "none",
                      hoverEffect: "lift",
                      tapEffect: "press",
                      spring: "snappy",
                    },
                  },
                  true
                );
                showToast("Attached Motion spring physics");
              }}
              className="col-span-2 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-900/10 bg-[#F8F9FB] px-2 py-1.5 text-[10px] font-semibold text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
            >
              <Zap className="h-3 w-3 text-rose-500" />
              + Motion Spring (motion/react)
            </button>
          </div>
        </div>
      )}

      {/* Empty state if no interactive layers yet */}
      {dialableNodes.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-900/12 bg-[#F8F9FB] px-4 py-8 text-center">
          <Layers2 className="mx-auto mb-2 h-5 w-5 text-slate-400" />
          <p className="text-[11px] font-semibold text-slate-700">No active dials yet</p>
          <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
            Attach a Paper Shader, Cursor FX, Motion Spring, Vaul Drawer, or Carousel above — or ask AI to build one — and live dials appear here automatically.
          </p>
        </div>
      )}

      {/* Active DialKit Cards per Layer */}
      {dialableNodes.map((node) => {
        const isSelected = selectedNodeIds.includes(node.id);
        return (
          <div
            key={node.id}
            className={`space-y-3 rounded-xl border bg-white p-3 transition-colors ${
              isSelected
                ? "border-indigo-400/70 shadow-[0_6px_20px_rgba(79,70,229,0.08)]"
                : "border-slate-900/10"
            }`}
          >
            {/* Layer Header */}
            <button
              type="button"
              onClick={() => setSelectedNodeIds([node.id])}
              className="flex w-full cursor-pointer items-center justify-between gap-2 border-b border-slate-900/8 pb-2 text-left"
            >
              <span className="truncate text-[11px] font-semibold text-slate-900">
                {node.name}
              </span>
              <div className="flex shrink-0 items-center gap-1">
                {node.shader && (
                  <span className="rounded bg-purple-50 px-1.5 py-0.5 font-mono text-[8.5px] font-semibold text-purple-700">
                    SHADER
                  </span>
                )}
                {node.fx && (
                  <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[8.5px] font-semibold text-indigo-700">
                    FX
                  </span>
                )}
                {node.widget && (
                  <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[8.5px] font-semibold text-emerald-700">
                    {node.widget.kind === "vaul-drawer" ? "VAUL" : "EMBLA"}
                  </span>
                )}
                {node.motion && (
                  <span className="rounded bg-rose-50 px-1.5 py-0.5 font-mono text-[8.5px] font-semibold text-rose-700">
                    MOTION
                  </span>
                )}
              </div>
            </button>

            {/* ── PAPER SHADER DIALS ───────────────────────────────────── */}
            {node.shader && (
              <div className="space-y-2.5 rounded-lg border border-purple-200/70 bg-purple-50/35 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold text-purple-900">
                    Paper Shader
                  </span>
                  <div className="flex items-center gap-1">
                    <select
                      value={node.shader.kind}
                      onChange={(e) =>
                        updateNode(
                          node.id,
                          {
                            shader: {
                              ...node.shader!,
                              kind: e.target.value as PaperShaderKind,
                            },
                          },
                          true
                        )
                      }
                      className="rounded border border-purple-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-800 outline-none focus:border-purple-500"
                    >
                      {SHADER_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      title="Remove Paper Shader"
                      onClick={() => updateNode(node.id, { shader: null }, true)}
                      className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Shader Palette Swatches */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[9.5px] text-slate-600">
                    <span className="font-medium">Palette</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateNode(
                          node.id,
                          {
                            shader: {
                              ...node.shader!,
                              colors: [accentHex, "#9333EA", "#0F172A", surfaceHex],
                              colorBack: "#0F172A",
                            },
                          },
                          true
                        )
                      }
                      className="cursor-pointer font-mono text-[9px] font-semibold text-purple-700 hover:underline"
                    >
                      Sync Tokens
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(node.shader.colors ?? [accentHex, "#9333EA", "#0F172A", "#38BDF8"]).map(
                      (col, idx) => (
                        <label
                          key={idx}
                          className="relative h-5 w-5 cursor-pointer overflow-hidden rounded-md border border-slate-900/15 shadow-xs"
                          style={{ background: col }}
                          title={`Color ${idx + 1}: ${col}`}
                        >
                          <input
                            type="color"
                            value={/^#[0-9a-f]{6}$/i.test(col) ? col : accentHex}
                            onChange={(e) => {
                              const next = [
                                ...(node.shader?.colors ?? [
                                  accentHex,
                                  "#9333EA",
                                  "#0F172A",
                                  "#38BDF8",
                                ]),
                              ];
                              next[idx] = e.target.value;
                              updateNode(
                                node.id,
                                { shader: { ...node.shader!, colors: next } },
                                false
                              );
                            }}
                            className="absolute inset-0 cursor-pointer opacity-0"
                          />
                        </label>
                      )
                    )}
                  </div>
                </div>

                <DialSlider
                  label="Speed"
                  value={node.shader.speed ?? 0.85}
                  min={0}
                  max={3}
                  step={0.05}
                  unit="×"
                  onChange={(speed) =>
                    updateNode(node.id, { shader: { ...node.shader!, speed } }, false)
                  }
                />
                <DialSlider
                  label="Scale"
                  value={node.shader.scale ?? 1}
                  min={0.2}
                  max={3}
                  step={0.05}
                  unit="×"
                  onChange={(scale) =>
                    updateNode(node.id, { shader: { ...node.shader!, scale } }, false)
                  }
                />
                <DialSlider
                  label="Distortion"
                  value={node.shader.distortion ?? 0.65}
                  min={0}
                  max={1.5}
                  step={0.05}
                  onChange={(distortion) =>
                    updateNode(node.id, { shader: { ...node.shader!, distortion } }, false)
                  }
                />
                <DialSlider
                  label="Swirl"
                  value={node.shader.swirl ?? 0.25}
                  min={0}
                  max={1.5}
                  step={0.05}
                  onChange={(swirl) =>
                    updateNode(node.id, { shader: { ...node.shader!, swirl } }, false)
                  }
                />
                <DialSlider
                  label="Opacity"
                  value={Math.round((node.shader.opacity ?? 1) * 100)}
                  min={10}
                  max={100}
                  step={1}
                  unit="%"
                  onChange={(pct) =>
                    updateNode(
                      node.id,
                      { shader: { ...node.shader!, opacity: pct / 100 } },
                      false
                    )
                  }
                />
              </div>
            )}

            {/* ── STUDIO INTERACTIVE CANVAS FX DIALS ───────────────────── */}
            {node.fx && (
              <div className="space-y-2.5 rounded-lg border border-indigo-200/70 bg-indigo-50/35 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold text-indigo-900">
                    Cursor Canvas FX
                  </span>
                  <div className="flex items-center gap-1">
                    <select
                      value={node.fx.kind}
                      onChange={(e) =>
                        updateNode(
                          node.id,
                          { fx: { ...node.fx!, kind: e.target.value as InteractiveFxKind } },
                          true
                        )
                      }
                      className="rounded border border-indigo-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-800 outline-none focus:border-indigo-500"
                    >
                      {FX_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      title="Remove FX"
                      onClick={() => updateNode(node.id, { fx: null }, true)}
                      className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                <DialSlider
                  label="Intensity"
                  value={Math.round((node.fx.intensity ?? 0.85) * 100)}
                  min={10}
                  max={100}
                  step={1}
                  unit="%"
                  onChange={(pct) =>
                    updateNode(
                      node.id,
                      { fx: { ...node.fx!, intensity: pct / 100 } },
                      false
                    )
                  }
                />
                <DialSlider
                  label="Cell Size"
                  value={node.fx.cellSize ?? 18}
                  min={8}
                  max={44}
                  step={1}
                  unit="px"
                  onChange={(cellSize) =>
                    updateNode(node.id, { fx: { ...node.fx!, cellSize } }, false)
                  }
                />
                <DialSlider
                  label="Speed"
                  value={node.fx.speed ?? 1}
                  min={0.2}
                  max={3}
                  step={0.1}
                  unit="×"
                  onChange={(speed) =>
                    updateNode(node.id, { fx: { ...node.fx!, speed } }, false)
                  }
                />
                <DialToggle
                  label="Pointer Reactive"
                  checked={node.fx.interactive !== false}
                  onChange={(interactive) =>
                    updateNode(node.id, { fx: { ...node.fx!, interactive } }, true)
                  }
                />
              </div>
            )}

            {/* ── VAUL DRAWER DIALS ────────────────────────────────────── */}
            {node.widget?.kind === "vaul-drawer" && (
              <div className="space-y-2.5 rounded-lg border border-emerald-200/70 bg-emerald-50/35 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-emerald-900">
                    Vaul Drawer
                  </span>
                  <button
                    type="button"
                    title="Remove Drawer wrapper"
                    onClick={() => updateNode(node.id, { widget: null }, true)}
                    className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                <div className="flex rounded-lg border border-slate-900/10 bg-white p-0.5 text-[10px]">
                  {(["bottom", "right", "left"] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() =>
                        updateNode(
                          node.id,
                          {
                            widget: {
                              ...(node.widget as Extract<
                                NonNullable<SceneNode["widget"]>,
                                { kind: "vaul-drawer" }
                              >),
                              direction: dir,
                            },
                          },
                          true
                        )
                      }
                      className={`flex-1 cursor-pointer rounded py-1 font-medium capitalize ${
                        (node.widget?.kind === "vaul-drawer" ? node.widget.direction ?? "bottom" : "bottom") === dir
                          ? "bg-emerald-600 text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {dir}
                    </button>
                  ))}
                </div>
                <div className="space-y-1">
                  <span className="text-[9.5px] font-medium text-slate-600">Trigger Label</span>
                  <input
                    type="text"
                    value={node.widget.triggerLabel ?? "Open Drawer"}
                    onChange={(e) =>
                      updateNode(
                        node.id,
                        {
                          widget: {
                            ...(node.widget as Extract<
                              NonNullable<SceneNode["widget"]>,
                              { kind: "vaul-drawer" }
                            >),
                            triggerLabel: e.target.value,
                          },
                        },
                        false
                      )
                    }
                    className="w-full rounded-md border border-slate-900/12 bg-white px-2 py-1 text-[11px] text-slate-900 outline-none focus:border-emerald-500"
                  />
                </div>
                <DialToggle
                  label="Show Drag Handle"
                  checked={node.widget.showHandle !== false}
                  onChange={(showHandle) =>
                    updateNode(
                      node.id,
                      {
                        widget: {
                          ...(node.widget as Extract<
                            NonNullable<SceneNode["widget"]>,
                            { kind: "vaul-drawer" }
                          >),
                          showHandle,
                        },
                      },
                      true
                    )
                  }
                />
                <button
                  type="button"
                  onClick={() => {
                    const currentDrawer = node.widget as Extract<
                      NonNullable<SceneNode["widget"]>,
                      { kind: "vaul-drawer" }
                    >;
                    updateNode(
                      node.id,
                      {
                        widget: {
                          ...currentDrawer,
                          defaultOpen: !currentDrawer.defaultOpen,
                        },
                      },
                      false
                    );
                  }}
                  className="w-full cursor-pointer rounded-lg bg-emerald-600 py-1.5 text-[10.5px] font-semibold text-white shadow-xs hover:bg-emerald-700"
                >
                  {node.widget.defaultOpen ? "Close Live Drawer" : "Preview Live Drawer"}
                </button>
              </div>
            )}

            {/* ── EMBLA CAROUSEL DIALS ─────────────────────────────────── */}
            {node.widget?.kind === "carousel" && (
              <div className="space-y-2.5 rounded-lg border border-amber-200/70 bg-amber-50/35 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-amber-900">
                    Embla Carousel
                  </span>
                  <button
                    type="button"
                    title="Remove Carousel wrapper"
                    onClick={() => updateNode(node.id, { widget: null }, true)}
                    className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                <DialSlider
                  label="Slides / View"
                  value={node.widget.slidesPerView ?? 1}
                  min={1}
                  max={4}
                  step={1}
                  onChange={(slidesPerView) =>
                    updateNode(
                      node.id,
                      {
                        widget: {
                          ...(node.widget as Extract<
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
                <DialSlider
                  label="Slide Gap"
                  value={node.widget.gap ?? 16}
                  min={0}
                  max={48}
                  step={2}
                  unit="px"
                  onChange={(gap) =>
                    updateNode(
                      node.id,
                      {
                        widget: {
                          ...(node.widget as Extract<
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
                    checked={node.widget.loop !== false}
                    onChange={(loop) =>
                      updateNode(
                        node.id,
                        {
                          widget: {
                            ...(node.widget as Extract<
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
                    checked={Boolean(node.widget.autoplay)}
                    onChange={(autoplay) =>
                      updateNode(
                        node.id,
                        {
                          widget: {
                            ...(node.widget as Extract<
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
                  <DialToggle
                    label="Arrows"
                    checked={node.widget.showArrows !== false}
                    onChange={(showArrows) =>
                      updateNode(
                        node.id,
                        {
                          widget: {
                            ...(node.widget as Extract<
                              NonNullable<SceneNode["widget"]>,
                              { kind: "carousel" }
                            >),
                            showArrows,
                          },
                        },
                        true
                      )
                    }
                  />
                  <DialToggle
                    label="Dots"
                    checked={node.widget.showDots !== false}
                    onChange={(showDots) =>
                      updateNode(
                        node.id,
                        {
                          widget: {
                            ...(node.widget as Extract<
                              NonNullable<SceneNode["widget"]>,
                              { kind: "carousel" }
                            >),
                            showDots,
                          },
                        },
                        true
                      )
                    }
                  />
                </div>
              </div>
            )}

            {/* ── MOTION (motion/react) DIALS ──────────────────────────── */}
            {node.motion && (
              <div className="space-y-2 rounded-lg border border-rose-200/70 bg-rose-50/30 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-rose-900">
                    Motion (motion/react)
                  </span>
                  <button
                    type="button"
                    title="Remove Motion"
                    onClick={() => updateNode(node.id, { motion: null }, true)}
                    className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={node.motion.preset ?? "none"}
                    onChange={(e) =>
                      updateNode(
                        node.id,
                        {
                          motion: {
                            ...node.motion!,
                            preset: e.target.value as NonNullable<SceneNode["motion"]>["preset"],
                          },
                        },
                        true
                      )
                    }
                    className="rounded border border-rose-200 bg-white px-1.5 py-1 text-[10px] font-medium text-slate-800"
                  >
                    <option value="none">Preset: None</option>
                    <option value="fade-up">Fade Up</option>
                    <option value="scale-in">Scale In</option>
                    <option value="float">Float Loop</option>
                    <option value="pulse">Pulse Loop</option>
                    <option value="shimmer">Shimmer</option>
                  </select>
                  <select
                    value={node.motion.hoverEffect ?? "none"}
                    onChange={(e) =>
                      updateNode(
                        node.id,
                        {
                          motion: {
                            ...node.motion!,
                            hoverEffect: e.target.value as NonNullable<
                              SceneNode["motion"]
                            >["hoverEffect"],
                          },
                        },
                        true
                      )
                    }
                    className="rounded border border-rose-200 bg-white px-1.5 py-1 text-[10px] font-medium text-slate-800"
                  >
                    <option value="none">Hover: None</option>
                    <option value="lift">Spring Lift</option>
                    <option value="scale">Spring Scale</option>
                    <option value="glow">Glow Lift</option>
                    <option value="tilt">Micro Tilt</option>
                  </select>
                </div>
                <div className="flex rounded-lg border border-slate-900/10 bg-white p-0.5 text-[9.5px]">
                  {(["snappy", "smooth", "bouncy"] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() =>
                        updateNode(node.id, { motion: { ...node.motion!, spring: sp } }, true)
                      }
                      className={`flex-1 cursor-pointer rounded py-0.5 font-semibold capitalize ${
                        (node.motion?.spring ?? "snappy") === sp
                          ? "bg-rose-600 text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {sp}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ── CUSTOM AI-DEFINED DIALS ──────────────────────────────── */}
            {node.dials && node.dials.length > 0 && (
              <div className="space-y-2 rounded-lg border border-slate-900/10 bg-[#F8F9FB] p-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Component Dials
                </span>
                {node.dials.map((dial) => {
                  const curVal = readNodeDotPath(node, dial.target);
                  if (dial.type === "number") {
                    const numVal =
                      typeof curVal === "number"
                        ? curVal
                        : parseFloat(String(curVal ?? dial.min ?? 0)) || 0;
                    return (
                      <DialSlider
                        key={dial.id}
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
                        key={dial.id}
                        label={dial.label}
                        checked={Boolean(curVal)}
                        onChange={(v) => applyCustomDial(node, dial, v)}
                      />
                    );
                  }
                  if (dial.type === "select" && dial.options && dial.options.length > 0) {
                    return (
                      <div key={dial.id} className="space-y-1">
                        <span className="text-[10px] font-medium text-slate-600">
                          {dial.label}
                        </span>
                        <select
                          value={String(curVal ?? dial.options[0])}
                          onChange={(e) => applyCustomDial(node, dial, e.target.value)}
                          className="w-full rounded border border-slate-900/12 bg-white px-2 py-1 text-[10px] font-medium text-slate-800"
                        >
                          {dial.options.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  }
                  if (dial.type === "color") {
                    const hex =
                      typeof curVal === "string" && /^#[0-9a-f]{6}$/i.test(curVal)
                        ? curVal
                        : accentHex;
                    return (
                      <div
                        key={dial.id}
                        className="flex items-center justify-between text-[10px]"
                      >
                        <span className="font-medium text-slate-600">{dial.label}</span>
                        <input
                          type="color"
                          value={hex}
                          onChange={(e) => applyCustomDial(node, dial, e.target.value)}
                          className="h-5 w-8 cursor-pointer rounded border border-slate-900/15 bg-white"
                        />
                      </div>
                    );
                  }
                  return null;
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
