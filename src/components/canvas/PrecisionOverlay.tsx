"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { BreakpointKey, SceneNode, SizingSpec } from "@/types/document";
import { useStudioStore } from "@/store/studio-store";
import { hasBreakpointOverride, resolveNodeForBreakpoint } from "@/lib/breakpoint-resolver";

export interface DropIndicatorState {
  x: number;
  y: number;
  width: number;
  height: number;
  orientation: "horizontal" | "vertical";
  containerName: string;
}

export interface DragGhostState {
  x: number;
  y: number;
  label: string;
  mode: "flow" | "absolute";
}

export interface PrecisionOverlayProps {
  viewportRef: React.RefObject<HTMLDivElement | null>;
  zoom: number;
  panX: number;
  panY: number;
  hoveredBreakpoint?: BreakpointKey | null;
  dropIndicator?: DropIndicatorState | null;
  dragGhost?: DragGhostState | null;
}

interface ScreenRect {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

interface RedlineSegment {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  labelX: number;
  labelY: number;
  distancePx: number;
  dashedGuide?: { x1: number; y1: number; x2: number; y2: number };
}

function formatSizingAxis(mode: SizingSpec["widthMode"], val?: number): string {
  if (mode === "hug") return "Hug";
  if (mode === "fill") return "Fill";
  return val !== undefined ? `${Math.round(val)}` : "Fixed";
}

function getElementForNode(
  root: HTMLElement,
  nodeId: string,
  preferredBreakpoint: BreakpointKey
): HTMLElement | null {
  const exact = root.querySelector<HTMLElement>(
    `[data-node-id="${CSS.escape(nodeId)}"][data-breakpoint="${preferredBreakpoint}"]`
  );
  if (exact) return exact;
  return root.querySelector<HTMLElement>(`[data-node-id="${CSS.escape(nodeId)}"]`);
}

function toRelativeRect(el: HTMLElement, vpRect: DOMRect): ScreenRect {
  const r = el.getBoundingClientRect();
  return {
    left: r.left - vpRect.left,
    top: r.top - vpRect.top,
    width: r.width,
    height: r.height,
    right: r.right - vpRect.left,
    bottom: r.bottom - vpRect.top,
  };
}

function computeRedlines(a: ScreenRect, b: ScreenRect, zoom: number): RedlineSegment[] {
  const segments: RedlineSegment[] = [];
  const scale = Math.max(0.05, zoom);

  const aInsideB =
    a.left >= b.left - 1 &&
    a.right <= b.right + 1 &&
    a.top >= b.top - 1 &&
    a.bottom <= b.bottom + 1;
  const bInsideA =
    b.left >= a.left - 1 &&
    b.right <= a.right + 1 &&
    b.top >= a.top - 1 &&
    b.bottom <= a.bottom + 1;

  if (aInsideB || bInsideA) {
    const inner = aInsideB ? a : b;
    const outer = aInsideB ? b : a;
    const midX = inner.left + inner.width / 2;
    const midY = inner.top + inner.height / 2;

    const topDist = Math.round((inner.top - outer.top) / scale);
    if (topDist > 0) {
      segments.push({
        id: "in-top",
        x1: midX,
        y1: outer.top,
        x2: midX,
        y2: inner.top,
        labelX: midX,
        labelY: (outer.top + inner.top) / 2,
        distancePx: topDist,
      });
    }

    const bottomDist = Math.round((outer.bottom - inner.bottom) / scale);
    if (bottomDist > 0) {
      segments.push({
        id: "in-bottom",
        x1: midX,
        y1: inner.bottom,
        x2: midX,
        y2: outer.bottom,
        labelX: midX,
        labelY: (inner.bottom + outer.bottom) / 2,
        distancePx: bottomDist,
      });
    }

    const leftDist = Math.round((inner.left - outer.left) / scale);
    if (leftDist > 0) {
      segments.push({
        id: "in-left",
        x1: outer.left,
        y1: midY,
        x2: inner.left,
        y2: midY,
        labelX: (outer.left + inner.left) / 2,
        labelY: midY,
        distancePx: leftDist,
      });
    }

    const rightDist = Math.round((outer.right - inner.right) / scale);
    if (rightDist > 0) {
      segments.push({
        id: "in-right",
        x1: inner.right,
        y1: midY,
        x2: outer.right,
        y2: midY,
        labelX: (inner.right + outer.right) / 2,
        labelY: midY,
        distancePx: rightDist,
      });
    }

    return segments;
  }

  // Disjoint or partially overlapping siblings
  const aMidX = a.left + a.width / 2;
  const aMidY = a.top + a.height / 2;
  const bMidX = b.left + b.width / 2;
  const bMidY = b.top + b.height / 2;

  // Horizontal gap
  if (a.right < b.left) {
    const dist = Math.round((b.left - a.right) / scale);
    const overlapTop = Math.max(a.top, b.top);
    const overlapBottom = Math.min(a.bottom, b.bottom);
    const y = overlapTop <= overlapBottom ? (overlapTop + overlapBottom) / 2 : aMidY;
    segments.push({
      id: "gap-right",
      x1: a.right,
      y1: y,
      x2: b.left,
      y2: y,
      labelX: (a.right + b.left) / 2,
      labelY: y,
      distancePx: dist,
      dashedGuide:
        overlapTop > overlapBottom
          ? { x1: b.left, y1: y, x2: b.left, y2: bMidY }
          : undefined,
    });
  } else if (b.right < a.left) {
    const dist = Math.round((a.left - b.right) / scale);
    const overlapTop = Math.max(a.top, b.top);
    const overlapBottom = Math.min(a.bottom, b.bottom);
    const y = overlapTop <= overlapBottom ? (overlapTop + overlapBottom) / 2 : aMidY;
    segments.push({
      id: "gap-left",
      x1: b.right,
      y1: y,
      x2: a.left,
      y2: y,
      labelX: (b.right + a.left) / 2,
      labelY: y,
      distancePx: dist,
      dashedGuide:
        overlapTop > overlapBottom
          ? { x1: b.right, y1: y, x2: b.right, y2: bMidY }
          : undefined,
    });
  }

  // Vertical gap
  if (a.bottom < b.top) {
    const dist = Math.round((b.top - a.bottom) / scale);
    const overlapLeft = Math.max(a.left, b.left);
    const overlapRight = Math.min(a.right, b.right);
    const x = overlapLeft <= overlapRight ? (overlapLeft + overlapRight) / 2 : aMidX;
    segments.push({
      id: "gap-bottom",
      x1: x,
      y1: a.bottom,
      x2: x,
      y2: b.top,
      labelX: x,
      labelY: (a.bottom + b.top) / 2,
      distancePx: dist,
      dashedGuide:
        overlapLeft > overlapRight
          ? { x1: x, y1: b.top, x2: bMidX, y2: b.top }
          : undefined,
    });
  } else if (b.bottom < a.top) {
    const dist = Math.round((a.top - b.bottom) / scale);
    const overlapLeft = Math.max(a.left, b.left);
    const overlapRight = Math.min(a.right, b.right);
    const x = overlapLeft <= overlapRight ? (overlapLeft + overlapRight) / 2 : aMidX;
    segments.push({
      id: "gap-top",
      x1: x,
      y1: b.bottom,
      x2: x,
      y2: a.top,
      labelX: x,
      labelY: (b.bottom + a.top) / 2,
      distancePx: dist,
      dashedGuide:
        overlapLeft > overlapRight
          ? { x1: x, y1: b.bottom, x2: bMidX, y2: b.bottom }
          : undefined,
    });
  }

  return segments;
}

export const PrecisionOverlay: React.FC<PrecisionOverlayProps> = ({
  viewportRef,
  zoom,
  panX,
  panY,
  hoveredBreakpoint,
  dropIndicator,
  dragGhost,
}) => {
  const doc = useStudioStore((s) => s.doc);
  const activePageId = useStudioStore((s) => s.activePageId);
  const activeBreakpoint = useStudioStore((s) => s.activeBreakpoint);
  const activeTool = useStudioStore((s) => s.activeTool);
  const selectedNodeIds = useStudioStore((s) => s.selectedNodeIds);
  const hoveredNodeId = useStudioStore((s) => s.hoveredNodeId);
  const editingTextNodeId = useStudioStore((s) => s.editingTextNodeId);
  const altPressed = useStudioStore((s) => s.altPressed);

  const commitHistory = useStudioStore((s) => s.commitHistory);
  const updateNodeForBreakpoint = useStudioStore((s) => s.updateNodeForBreakpoint);

  const activePage = useMemo(
    () => doc.pages.find((p) => p.id === activePageId) ?? doc.pages[0],
    [doc.pages, activePageId]
  );

  const [selectedRects, setSelectedRects] = useState<Record<string, ScreenRect>>({});
  const [hoveredRect, setHoveredRect] = useState<ScreenRect | null>(null);
  const [resizingSize, setResizingSize] = useState<{ w: number; h: number } | null>(null);
  const rafRef = useRef<number | null>(null);

  const measureRects = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const vpRect = vp.getBoundingClientRect();

    const nextSelected: Record<string, ScreenRect> = {};
    for (const id of selectedNodeIds) {
      const el = getElementForNode(vp, id, activeBreakpoint);
      if (el) {
        nextSelected[id] = toRelativeRect(el, vpRect);
      }
    }
    setSelectedRects(nextSelected);

    if (hoveredNodeId) {
      const targetBp = hoveredBreakpoint ?? activeBreakpoint;
      const hoverEl = getElementForNode(vp, hoveredNodeId, targetBp);
      setHoveredRect(hoverEl ? toRelativeRect(hoverEl, vpRect) : null);
    } else {
      setHoveredRect(null);
    }
  }, [viewportRef, selectedNodeIds, hoveredNodeId, activeBreakpoint, hoveredBreakpoint]);

  const scheduleMeasure = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      measureRects();
    });
  }, [measureRects]);

  useLayoutEffect(() => {
    scheduleMeasure();
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [
    scheduleMeasure,
    doc,
    zoom,
    panX,
    panY,
    activePageId,
    activeBreakpoint,
    selectedNodeIds,
    hoveredNodeId,
    hoveredBreakpoint,
    editingTextNodeId,
  ]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver(() => {
      scheduleMeasure();
    });
    ro.observe(vp);

    for (const id of selectedNodeIds) {
      const el = getElementForNode(vp, id, activeBreakpoint);
      if (el) ro.observe(el);
    }

    const onWindowResize = () => scheduleMeasure();
    window.addEventListener("resize", onWindowResize);

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", onWindowResize);
    };
  }, [viewportRef, selectedNodeIds, activeBreakpoint, scheduleMeasure]);

  const startResize = (
    e: React.PointerEvent<HTMLDivElement>,
    node: SceneNode,
    rect: ScreenRect,
    axis: "right" | "bottom" | "corner"
  ) => {
    e.stopPropagation();
    e.preventDefault();

    commitHistory();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startWidth = Math.max(16, Math.round(rect.width / Math.max(0.05, zoom)));
    const startHeight = Math.max(16, Math.round(rect.height / Math.max(0.05, zoom)));

    setResizingSize({ w: startWidth, h: startHeight });

    const onMove = (moveEvent: PointerEvent) => {
      const dx = (moveEvent.clientX - startClientX) / Math.max(0.05, zoom);
      const dy = (moveEvent.clientY - startClientY) / Math.max(0.05, zoom);

      const nextW = axis === "bottom" ? startWidth : Math.max(16, Math.round(startWidth + dx));
      const nextH = axis === "right" ? startHeight : Math.max(16, Math.round(startHeight + dy));

      setResizingSize({ w: nextW, h: nextH });

      const sizingPatch: Partial<SizingSpec> = {};
      if (axis === "right" || axis === "corner") {
        sizingPatch.widthMode = "fixed";
        sizingPatch.width = nextW;
      }
      if (axis === "bottom" || axis === "corner") {
        sizingPatch.heightMode = "fixed";
        sizingPatch.height = nextH;
      }

      updateNodeForBreakpoint(node.id, { sizing: sizingPatch }, activeBreakpoint, false);
    };

    const onUp = () => {
      setResizingSize(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Compute Alt/Option distance redlines between primary selected node & hovered node
  const redlines = useMemo(() => {
    if (
      !altPressed ||
      selectedNodeIds.length !== 1 ||
      !hoveredNodeId ||
      hoveredNodeId === selectedNodeIds[0]
    ) {
      return [];
    }
    const selRect = selectedRects[selectedNodeIds[0]];
    if (!selRect || !hoveredRect) return [];
    return computeRedlines(selRect, hoveredRect, zoom);
  }, [altPressed, selectedNodeIds, hoveredNodeId, selectedRects, hoveredRect, zoom]);

  const hoveredRawNode = hoveredNodeId ? doc.nodes[hoveredNodeId] : undefined;
  const hoveredResolved = hoveredRawNode
    ? resolveNodeForBreakpoint(hoveredRawNode, activePage, hoveredBreakpoint ?? activeBreakpoint)
    : undefined;
  const hoveredIsSelected = hoveredNodeId ? selectedNodeIds.includes(hoveredNodeId) : false;

  const hoverColor =
    hoveredResolved?.positioning.mode === "absolute" || hoveredResolved?.positioning.mode === "sticky"
      ? "#d97706"
      : hoveredResolved?.type === "instance"
        ? "#9333ea"
        : "#4f46e5";
  const hoverDashed =
    hoveredResolved?.positioning.mode === "absolute" || hoveredResolved?.positioning.mode === "sticky";

  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden select-none">
      {/* Hover outline */}
      {hoveredRect && hoveredResolved && !hoveredIsSelected && !dragGhost && (
        <div
          style={{
            position: "absolute",
            left: hoveredRect.left,
            top: hoveredRect.top,
            width: Math.max(1, hoveredRect.width),
            height: Math.max(1, hoveredRect.height),
            border: `1px ${hoverDashed ? "dashed" : "solid"} ${hoverColor}`,
            opacity: altPressed ? 0.92 : 0.65,
            boxSizing: "border-box",
          }}
        />
      )}

      {/* Selection outlines, labels & resize handles */}
      {selectedNodeIds.map((id) => {
        const raw = doc.nodes[id];
        const rect = selectedRects[id];
        if (!raw || !rect) return null;

        const resolved = resolveNodeForBreakpoint(raw, activePage, activeBreakpoint);
        const isPinned =
          resolved.positioning.mode === "absolute" || resolved.positioning.mode === "sticky";
        const isInstance = resolved.type === "instance";
        const isPageRoot = resolved.parentId === null;
        const hasBpOverride = hasBreakpointOverride(id, activePage, activeBreakpoint);

        const accent = isPinned ? "#d97706" : isInstance ? "#9333ea" : "#4f46e5";
        const wLabel = formatSizingAxis(resolved.sizing.widthMode, resolved.sizing.width);
        const hLabel = formatSizingAxis(resolved.sizing.heightMode, resolved.sizing.height);

        const showHandles =
          selectedNodeIds.length === 1 &&
          activeTool === "select" &&
          !editingTextNodeId &&
          !isPageRoot &&
          !dragGhost;

        const labelTop = rect.top < 26 ? rect.top + 4 : rect.top - 22;

        return (
          <React.Fragment key={id}>
            {/* 1px Crisp Selection Box */}
            <div
              style={{
                position: "absolute",
                left: rect.left,
                top: rect.top,
                width: Math.max(1, rect.width),
                height: Math.max(1, rect.height),
                border: `1px ${isPinned ? "dashed" : "solid"} ${accent}`,
                boxShadow: isPinned
                  ? "0 0 0 1px rgba(217, 119, 6, 0.18)"
                  : isInstance
                    ? "0 0 0 1px rgba(147, 51, 234, 0.18)"
                    : "0 0 0 1px rgba(79, 70, 229, 0.16)",
                boxSizing: "border-box",
              }}
            >
              {/* Interactive Resize Handles */}
              {showHandles && (
                <>
                  {/* Right Edge Handle */}
                  <div
                    className="pointer-events-auto absolute top-1/2 -right-[4px] flex h-5 w-2 -translate-y-1/2 cursor-ew-resize items-center justify-center"
                    onPointerDown={(e) => startResize(e, resolved, rect, "right")}
                    title="Resize width"
                  >
                    <div
                      className="h-3.5 w-[3px] rounded-full bg-white shadow-sm"
                      style={{ border: `1px solid ${accent}` }}
                    />
                  </div>

                  {/* Bottom Edge Handle */}
                  <div
                    className="pointer-events-auto absolute -bottom-[4px] left-1/2 flex h-2 w-5 -translate-x-1/2 cursor-ns-resize items-center justify-center"
                    onPointerDown={(e) => startResize(e, resolved, rect, "bottom")}
                    title="Resize height"
                  >
                    <div
                      className="h-[3px] w-3.5 rounded-full bg-white shadow-sm"
                      style={{ border: `1px solid ${accent}` }}
                    />
                  </div>

                  {/* Bottom-Right Corner Handle */}
                  <div
                    className="pointer-events-auto absolute -right-[5px] -bottom-[5px] h-[9px] w-[9px] cursor-nwse-resize rounded-[2px] bg-white shadow-sm transition-transform hover:scale-125"
                    style={{ border: `1.5px solid ${accent}` }}
                    onPointerDown={(e) => startResize(e, resolved, rect, "corner")}
                    title="Resize width & height"
                  />
                </>
              )}
            </div>

            {/* Floating Top-Left Node Badge */}
            <div
              className="absolute flex items-center gap-1.5 rounded-[5px] px-1.5 py-[2.5px] text-[10px] leading-none font-medium whitespace-nowrap text-white shadow-[0_4px_12px_rgba(15,23,42,0.18)]"
              style={{
                left: Math.max(8, rect.left),
                top: Math.max(8, labelTop),
                backgroundColor: accent,
              }}
            >
              {isPinned && (
                <span className="rounded-[3px] bg-black/20 px-1 py-[1px] text-[9px] font-semibold tracking-wider uppercase">
                  Pinned · {resolved.positioning.mode === "sticky" ? "Sticky" : "Absolute"}
                </span>
              )}
              {isInstance && <span className="text-[10px] leading-none">◇</span>}
              <span className="max-w-[180px] truncate">{resolved.name}</span>
              <span className="font-mono text-[9.5px] opacity-85 tabular-nums">
                {isInstance ? "(Instance)" : `· ${wLabel} × ${hLabel}`}
              </span>
              {hasBpOverride && (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-white"
                  title={`Has ${activeBreakpoint} override`}
                />
              )}
            </div>

            {/* Live Resize Dimension Pill */}
            {resizingSize && selectedNodeIds.length === 1 && (
              <div
                className="absolute rounded-[5px] border border-slate-900/12 bg-white/95 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-900 tabular-nums shadow-xl backdrop-blur-md"
                style={{
                  left: rect.left + rect.width / 2,
                  top: rect.bottom + 8,
                  transform: "translateX(-50%)",
                }}
              >
                {resizingSize.w} × {resizingSize.h}
              </div>
            )}
          </React.Fragment>
        );
      })}

      {/* Alt/Opt Hover Distance Redlines */}
      {redlines.length > 0 && (
        <>
          <svg className="pointer-events-none absolute inset-0 h-full w-full">
            {redlines.map((seg) => (
              <g key={seg.id}>
                {seg.dashedGuide && (
                  <line
                    x1={seg.dashedGuide.x1}
                    y1={seg.dashedGuide.y1}
                    x2={seg.dashedGuide.x2}
                    y2={seg.dashedGuide.y2}
                    stroke="#e11d48"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                    opacity={0.65}
                  />
                )}
                <line
                  x1={seg.x1}
                  y1={seg.y1}
                  x2={seg.x2}
                  y2={seg.y2}
                  stroke="#e11d48"
                  strokeWidth={1}
                />
                {/* End ticks */}
                {Math.abs(seg.x1 - seg.x2) < 1 ? (
                  <>
                    <line
                      x1={seg.x1 - 3.5}
                      y1={seg.y1}
                      x2={seg.x1 + 3.5}
                      y2={seg.y1}
                      stroke="#e11d48"
                      strokeWidth={1}
                    />
                    <line
                      x1={seg.x2 - 3.5}
                      y1={seg.y2}
                      x2={seg.x2 + 3.5}
                      y2={seg.y2}
                      stroke="#e11d48"
                      strokeWidth={1}
                    />
                  </>
                ) : (
                  <>
                    <line
                      x1={seg.x1}
                      y1={seg.y1 - 3.5}
                      x2={seg.x1}
                      y2={seg.y1 + 3.5}
                      stroke="#e11d48"
                      strokeWidth={1}
                    />
                    <line
                      x1={seg.x2}
                      y1={seg.y2 - 3.5}
                      x2={seg.x2}
                      y2={seg.y2 + 3.5}
                      stroke="#e11d48"
                      strokeWidth={1}
                    />
                  </>
                )}
              </g>
            ))}
          </svg>
          {redlines.map((seg) => (
            <div
              key={`${seg.id}-lbl`}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-[4px] bg-[#e11d48] px-1.5 py-[1px] font-mono text-[9.5px] leading-tight font-semibold text-white tabular-nums shadow-sm"
              style={{
                left: seg.labelX,
                top: seg.labelY,
              }}
            >
              {seg.distancePx}px
            </div>
          ))}
        </>
      )}

      {/* Flow Drag-Reorder Drop Indicator Bar */}
      {dropIndicator && (
        <div
          style={{
            position: "absolute",
            left: dropIndicator.x,
            top: dropIndicator.y,
            width: dropIndicator.orientation === "horizontal" ? Math.max(20, dropIndicator.width) : 2,
            height: dropIndicator.orientation === "vertical" ? Math.max(20, dropIndicator.height) : 2,
            backgroundColor: "#4f46e5",
            boxShadow: "0 0 10px rgba(79, 70, 229, 0.55), 0 0 2px #ffffff",
            borderRadius: "9999px",
          }}
        >
          {/* Start cap */}
          <div
            className="absolute h-2 w-2 rounded-full border-[1.5px] border-[#4f46e5] bg-white"
            style={
              dropIndicator.orientation === "horizontal"
                ? { left: -4, top: -3 }
                : { left: -3, top: -4 }
            }
          />
          {/* End cap */}
          <div
            className="absolute h-2 w-2 rounded-full border-[1.5px] border-[#4f46e5] bg-white"
            style={
              dropIndicator.orientation === "horizontal"
                ? { right: -4, top: -3 }
                : { left: -3, bottom: -4 }
            }
          />
          {/* Target container pill */}
          <div
            className="absolute rounded-[5px] bg-[#4f46e5] px-1.5 py-0.5 text-[9.5px] font-medium whitespace-nowrap text-white shadow-md"
            style={
              dropIndicator.orientation === "horizontal"
                ? { left: 8, top: -22 }
                : { left: 8, top: 0 }
            }
          >
            Drop in {dropIndicator.containerName}
          </div>
        </div>
      )}

      {/* Translucent Drag Ghost Pill */}
      {dragGhost && (
        <div
          className="absolute flex items-center gap-1.5 rounded-full border border-slate-900/12 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-slate-900 shadow-xl backdrop-blur-md"
          style={{
            left: dragGhost.x + 14,
            top: dragGhost.y + 14,
          }}
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{
              backgroundColor: dragGhost.mode === "absolute" ? "#d97706" : "#4f46e5",
            }}
          />
          <span className="max-w-[180px] truncate">{dragGhost.label}</span>
          <span className="text-[9.5px] text-slate-500">
            {dragGhost.mode === "absolute" ? "Pinned" : "Flow"}
          </span>
        </div>
      )}
    </div>
  );
};
