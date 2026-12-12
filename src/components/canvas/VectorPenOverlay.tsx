"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, CornerDownRight, PenTool, Trash2, X } from "lucide-react";
import type { BezierPoint, SceneNode } from "@/types/document";
import { useStudioStore } from "@/store/studio-store";
import {
  bezierPointsToPathData,
  normalizePointsToViewBox,
  pathDataToDefaultPoints,
} from "@/lib/vector-engine";

export interface VectorPenOverlayProps {
  stageRef: React.RefObject<HTMLDivElement | null>;
  zoom: number;
}

interface OverlayBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

type DragTarget =
  | { kind: "anchor"; pointId: string }
  | { kind: "handleIn"; pointId: string }
  | { kind: "handleOut"; pointId: string };

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

function makePenPointId(): string {
  return `pen_${Math.random().toString(36).slice(2, 8)}`;
}

function getTargetParentId(): string {
  const state = useStudioStore.getState();
  const { doc, activeSpace, activePageId, activeComponentId, selectedNodeIds } = state;

  if (selectedNodeIds.length > 0) {
    const selected = doc.nodes[selectedNodeIds[0]];
    if (selected) {
      if (selected.type === "stack" || selected.type === "grid") {
        return selected.id;
      }
      if (selected.parentId && doc.nodes[selected.parentId]) {
        return selected.parentId;
      }
    }
  }

  if (activeSpace === "edit-component" && activeComponentId) {
    const comp = doc.components[activeComponentId];
    if (comp) {
      const firstRoot = Object.values(comp.variants)[0];
      if (firstRoot && doc.nodes[firstRoot]) return firstRoot;
    }
  }

  const page = doc.pages.find((p) => p.id === activePageId) ?? doc.pages[0];
  return page?.rootNodeId ?? Object.keys(doc.nodes)[0] ?? "";
}

export function VectorPenOverlay({ stageRef, zoom }: VectorPenOverlayProps) {
  const activeTool = useStudioStore((s) => s.activeTool);
  const editingVectorNodeId = useStudioStore((s) => s.editingVectorNodeId);
  const activeBreakpoint = useStudioStore((s) => s.activeBreakpoint);
  const viewport = useStudioStore((s) => s.viewport);
  const docNodes = useStudioStore((s) => s.doc.nodes);
  const addNode = useStudioStore((s) => s.addNode);
  const updateNode = useStudioStore((s) => s.updateNode);
  const updateVectorPoints = useStudioStore((s) => s.updateVectorPoints);
  const commitHistory = useStudioStore((s) => s.commitHistory);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const setEditingVectorNodeId = useStudioStore((s) => s.setEditingVectorNodeId);
  const showToast = useStudioStore((s) => s.showToast);

  const overlayRef = useRef<HTMLDivElement | null>(null);

  const isPenMode = activeTool === "pen";
  const editingNode: SceneNode | null =
    editingVectorNodeId && docNodes[editingVectorNodeId]?.type === "vector"
      ? docNodes[editingVectorNodeId]
      : null;
  const isNodeEditMode = Boolean(editingNode?.vector) && !isPenMode;

  // =========================================================================
  // Coordinate helpers (works whether overlay is inside scaled or unscaled container)
  // =========================================================================
  const clientToLocal = useCallback((clientX: number, clientY: number) => {
    const el = overlayRef.current;
    if (!el) return { x: 0, y: 0, scaleX: 1, scaleY: 1 };
    const rect = el.getBoundingClientRect();
    const scaleX = el.offsetWidth > 0 ? rect.width / el.offsetWidth : 1;
    const scaleY = el.offsetHeight > 0 ? rect.height / el.offsetHeight : 1;
    return {
      x: (clientX - rect.left) / (scaleX || 1),
      y: (clientY - rect.top) / (scaleY || 1),
      scaleX: scaleX || 1,
      scaleY: scaleY || 1,
    };
  }, []);

  // =========================================================================
  // MODE A: Interactive Bézier Pen Tool
  // =========================================================================
  const [draftPoints, setDraftPoints] = useState<BezierPoint[]>([]);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
  const [isDraggingPenHandle, setIsDraggingPenHandle] = useState(false);
  const [hoveringFirstPoint, setHoveringFirstPoint] = useState(false);

  // Reset pen draft whenever leaving pen mode
  useEffect(() => {
    if (!isPenMode) {
      setDraftPoints([]);
      setCursorPos(null);
      setIsDraggingPenHandle(false);
      setHoveringFirstPoint(false);
    }
  }, [isPenMode]);

  const commitPenPath = useCallback(
    (pointsToCommit: BezierPoint[], closed: boolean) => {
      if (pointsToCommit.length < 2) {
        setDraftPoints([]);
        setIsDraggingPenHandle(false);
        return;
      }

      // Scale overlay coordinates into document pixel dimensions
      const el = overlayRef.current;
      const rect = el?.getBoundingClientRect();
      const overlayCssScale =
        el && rect && el.offsetWidth > 0 ? rect.width / el.offsetWidth : 1;
      // If overlay is unscaled (screen space), divide by zoom so 100px drawn at 50% zoom = 200px doc size.
      // If overlay is already inside a zoomed stage (overlayCssScale ~= zoom), keep 1:1.
      const toDocScale =
        Math.abs(overlayCssScale - 1) < 0.05 ? 1 / Math.max(0.15, zoom) : 1;

      const docPoints: BezierPoint[] = pointsToCommit.map((p) => ({
        ...p,
        x: round2(p.x * toDocScale),
        y: round2(p.y * toDocScale),
        handleIn: p.handleIn
          ? { x: round2(p.handleIn.x * toDocScale), y: round2(p.handleIn.y * toDocScale) }
          : null,
        handleOut: p.handleOut
          ? { x: round2(p.handleOut.x * toDocScale), y: round2(p.handleOut.y * toDocScale) }
          : null,
      }));

      const normalized = normalizePointsToViewBox(docPoints, closed, 6);
      const parentId = getTargetParentId();

      addNode(parentId, {
        name: closed ? "Pen Shape" : "Pen Path",
        type: "vector",
        sizing: {
          widthMode: "fixed",
          heightMode: "fixed",
          width: normalized.width,
          height: normalized.height,
        },
        positioning: { mode: "flow" },
        styles: {},
        vector: {
          shapeKind: "path",
          viewBox: normalized.viewBox,
          pathData: normalized.pathData,
          points: normalized.points,
          closed,
          fill: closed ? "var(--color-accent)" : "none",
          stroke: closed ? "none" : "var(--color-text)",
          strokeWidth: closed ? 0 : 2,
          strokeLinecap: "round",
          strokeLinejoin: "round",
        },
      });

      setDraftPoints([]);
      setCursorPos(null);
      setIsDraggingPenHandle(false);
      setHoveringFirstPoint(false);
      setActiveTool("select");
      showToast(closed ? "Closed Bézier shape inserted in flow" : "Open Bézier path inserted in flow");
    },
    [addNode, setActiveTool, showToast, zoom]
  );

  const handlePenPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isPenMode || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const local = clientToLocal(e.clientX, e.clientY);

      // Clicking near first point closes the loop
      if (draftPoints.length >= 3) {
        const first = draftPoints[0];
        if (dist(local.x, local.y, first.x, first.y) <= 12) {
          commitPenPath(draftPoints, true);
          return;
        }
      }

      const nextPoint: BezierPoint = {
        id: makePenPointId(),
        x: round2(local.x),
        y: round2(local.y),
        handleIn: null,
        handleOut: null,
        kind: "corner",
      };

      setDraftPoints((prev) => [...prev, nextPoint]);
      setCursorPos({ x: round2(local.x), y: round2(local.y) });
      setIsDraggingPenHandle(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [clientToLocal, commitPenPath, draftPoints, isPenMode]
  );

  const handlePenPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isPenMode) return;
      const local = clientToLocal(e.clientX, e.clientY);
      setCursorPos({ x: round2(local.x), y: round2(local.y) });

      if (draftPoints.length >= 3 && !isDraggingPenHandle) {
        const first = draftPoints[0];
        setHoveringFirstPoint(dist(local.x, local.y, first.x, first.y) <= 12);
      } else {
        setHoveringFirstPoint(false);
      }

      if (isDraggingPenHandle) {
        setDraftPoints((prev) => {
          if (prev.length === 0) return prev;
          const next = [...prev];
          const last = next[next.length - 1];
          if (dist(last.x, last.y, local.x, local.y) < 3) return prev;

          const handleOut = { x: round2(local.x), y: round2(local.y) };
          const handleIn = {
            x: round2(2 * last.x - local.x),
            y: round2(2 * last.y - local.y),
          };
          next[next.length - 1] = {
            ...last,
            handleIn,
            handleOut,
            kind: "smooth",
          };
          return next;
        });
      }
    },
    [clientToLocal, draftPoints, isDraggingPenHandle, isPenMode]
  );

  const handlePenPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isPenMode) return;
      if (isDraggingPenHandle) {
        setIsDraggingPenHandle(false);
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
    },
    [isDraggingPenHandle, isPenMode]
  );

  const handlePenDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!isPenMode) return;
      e.preventDefault();
      e.stopPropagation();
      // Double-click adds a duplicate point on second down; trim trailing duplicate if within 4px
      let cleaned = draftPoints;
      if (cleaned.length >= 3) {
        const a = cleaned[cleaned.length - 1];
        const b = cleaned[cleaned.length - 2];
        if (dist(a.x, a.y, b.x, b.y) < 4) {
          cleaned = cleaned.slice(0, -1);
        }
      }
      if (cleaned.length >= 2) {
        commitPenPath(cleaned, false);
      }
    },
    [commitPenPath, draftPoints, isPenMode]
  );

  // Keyboard shortcuts for Pen Mode
  useEffect(() => {
    if (!isPenMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (draftPoints.length >= 2) {
          commitPenPath(draftPoints, false);
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        if (draftPoints.length > 0) {
          setDraftPoints([]);
          setIsDraggingPenHandle(false);
        } else {
          setActiveTool("select");
        }
      } else if (e.key === "Backspace" || e.key === "Delete") {
        if (draftPoints.length > 0) {
          e.preventDefault();
          setDraftPoints((prev) => prev.slice(0, -1));
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commitPenPath, draftPoints, isPenMode, setActiveTool]);

  const penRubberBandPath = useMemo(() => {
    if (!isPenMode || draftPoints.length === 0 || !cursorPos || isDraggingPenHandle) {
      return "";
    }
    const last = draftPoints[draftPoints.length - 1];
    const target = hoveringFirstPoint ? draftPoints[0] : cursorPos;
    if (last.handleOut || (hoveringFirstPoint && draftPoints[0].handleIn)) {
      const cp1 = last.handleOut ?? { x: last.x, y: last.y };
      const cp2 = hoveringFirstPoint
        ? draftPoints[0].handleIn ?? { x: target.x, y: target.y }
        : { x: target.x, y: target.y };
      return `M ${last.x} ${last.y} C ${cp1.x} ${cp1.y} ${cp2.x} ${cp2.y} ${target.x} ${target.y}`;
    }
    return `M ${last.x} ${last.y} L ${target.x} ${target.y}`;
  }, [cursorPos, draftPoints, hoveringFirstPoint, isDraggingPenHandle, isPenMode]);

  // =========================================================================
  // MODE B: Direct Node Editor
  // =========================================================================
  const [nodeBox, setNodeBox] = useState<OverlayBox | null>(null);
  const [editPoints, setEditPoints] = useState<BezierPoint[]>([]);
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [dragTarget, setDragTarget] = useState<DragTarget | null>(null);
  const editPointsRef = useRef<BezierPoint[]>([]);
  editPointsRef.current = editPoints;

  // Hydrate editable points when entering edit mode or when vector points change externally
  useEffect(() => {
    if (!isNodeEditMode || !editingNode?.vector) {
      setEditPoints([]);
      setSelectedPointId(null);
      setDragTarget(null);
      return;
    }
    const vec = editingNode.vector;
    if (vec.points && vec.points.length >= 2) {
      setEditPoints(vec.points);
    } else {
      const derived = pathDataToDefaultPoints(vec.viewBox, vec.pathData);
      setEditPoints(derived);
    }
  }, [editingVectorNodeId, isNodeEditMode, editingNode?.vector?.pathData]);

  // Track the edited vector node's live DOM bounding rect relative to our overlay
  const measureEditingNodeBox = useCallback(() => {
    if (!isNodeEditMode || !editingVectorNodeId || !overlayRef.current) {
      setNodeBox(null);
      return;
    }
    const searchRoot: ParentNode = stageRef.current ?? document;
    const selectorCandidates = [
      `[data-artboard-bp="${activeBreakpoint}"] [data-node-id="${editingVectorNodeId}"]`,
      `[data-breakpoint="${activeBreakpoint}"] [data-node-id="${editingVectorNodeId}"]`,
      `[data-node-id="${editingVectorNodeId}"]`,
    ];

    let targetEl: Element | null = null;
    for (const sel of selectorCandidates) {
      targetEl = searchRoot.querySelector(sel) ?? document.querySelector(sel);
      if (targetEl) break;
    }

    if (!targetEl) {
      setNodeBox(null);
      return;
    }

    const svgEl = targetEl.querySelector("svg") ?? targetEl;
    const targetRect = svgEl.getBoundingClientRect();
    const overlayEl = overlayRef.current;
    const overlayRect = overlayEl.getBoundingClientRect();
    const scaleX = overlayEl.offsetWidth > 0 ? overlayRect.width / overlayEl.offsetWidth : 1;
    const scaleY = overlayEl.offsetHeight > 0 ? overlayRect.height / overlayEl.offsetHeight : 1;

    setNodeBox({
      x: (targetRect.left - overlayRect.left) / (scaleX || 1),
      y: (targetRect.top - overlayRect.top) / (scaleY || 1),
      width: Math.max(1, targetRect.width / (scaleX || 1)),
      height: Math.max(1, targetRect.height / (scaleY || 1)),
    });
  }, [activeBreakpoint, editingVectorNodeId, isNodeEditMode, stageRef]);

  useEffect(() => {
    if (!isNodeEditMode) {
      setNodeBox(null);
      return;
    }
    measureEditingNodeBox();
    const raf = requestAnimationFrame(measureEditingNodeBox);
    window.addEventListener("resize", measureEditingNodeBox);
    window.addEventListener("scroll", measureEditingNodeBox, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", measureEditingNodeBox);
      window.removeEventListener("scroll", measureEditingNodeBox, true);
    };
  }, [isNodeEditMode, measureEditingNodeBox, viewport.panX, viewport.panY, viewport.zoom, zoom, editingNode?.sizing]);

  // Helper: map viewBox coordinate <-> overlay-local coordinate
  const vbToOverlay = useCallback(
    (vx: number, vy: number) => {
      if (!nodeBox || !editingNode?.vector) return { x: 0, y: 0 };
      const vbW = Math.max(1, editingNode.vector.viewBox.width);
      const vbH = Math.max(1, editingNode.vector.viewBox.height);
      return {
        x: nodeBox.x + (vx / vbW) * nodeBox.width,
        y: nodeBox.y + (vy / vbH) * nodeBox.height,
      };
    },
    [editingNode?.vector, nodeBox]
  );

  const overlayToVb = useCallback(
    (ox: number, oy: number) => {
      if (!nodeBox || !editingNode?.vector) return { x: 0, y: 0 };
      const vbW = Math.max(1, editingNode.vector.viewBox.width);
      const vbH = Math.max(1, editingNode.vector.viewBox.height);
      return {
        x: round2(((ox - nodeBox.x) / Math.max(1, nodeBox.width)) * vbW),
        y: round2(((oy - nodeBox.y) / Math.max(1, nodeBox.height)) * vbH),
      };
    },
    [editingNode?.vector, nodeBox]
  );

  const syncLiveNodePoints = useCallback(
    (nextPoints: BezierPoint[], recordHistory: boolean) => {
      if (!editingNode?.vector) return;
      const closed = editingNode.vector.closed ?? true;
      const pathData = bezierPointsToPathData(nextPoints, closed);
      if (recordHistory) {
        updateVectorPoints(editingNode.id, nextPoints, pathData, closed);
      } else {
        updateNode(
          editingNode.id,
          {
            vector: {
              ...editingNode.vector,
              shapeKind: "path",
              points: nextPoints,
              pathData,
              closed,
            },
          },
          false
        );
      }
    },
    [editingNode, updateNode, updateVectorPoints]
  );

  // Global pointer drag handlers for Direct Node Editor
  useEffect(() => {
    if (!dragTarget || !isNodeEditMode) return;

    const onPointerMove = (e: PointerEvent) => {
      const local = clientToLocal(e.clientX, e.clientY);
      const vbPt = overlayToVb(local.x, local.y);

      const nextPoints = editPointsRef.current.map((pt) => {
        if (pt.id !== dragTarget.pointId) return pt;

        if (dragTarget.kind === "anchor") {
          const dx = vbPt.x - pt.x;
          const dy = vbPt.y - pt.y;
          return {
            ...pt,
            x: vbPt.x,
            y: vbPt.y,
            handleIn: pt.handleIn
              ? { x: round2(pt.handleIn.x + dx), y: round2(pt.handleIn.y + dy) }
              : null,
            handleOut: pt.handleOut
              ? { x: round2(pt.handleOut.x + dx), y: round2(pt.handleOut.y + dy) }
              : null,
          };
        }

        if (dragTarget.kind === "handleIn") {
          const mirroredOut =
            pt.kind === "smooth" && !e.altKey
              ? { x: round2(2 * pt.x - vbPt.x), y: round2(2 * pt.y - vbPt.y) }
              : pt.handleOut;
          return {
            ...pt,
            handleIn: vbPt,
            handleOut: mirroredOut ?? null,
          };
        }

        // handleOut
        const mirroredIn =
          pt.kind === "smooth" && !e.altKey
            ? { x: round2(2 * pt.x - vbPt.x), y: round2(2 * pt.y - vbPt.y) }
            : pt.handleIn;
        return {
          ...pt,
          handleOut: vbPt,
          handleIn: mirroredIn ?? null,
        };
      });

      setEditPoints(nextPoints);
      syncLiveNodePoints(nextPoints, false);
    };

    const onPointerUp = () => {
      setDragTarget(null);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [clientToLocal, dragTarget, isNodeEditMode, overlayToVb, syncLiveNodePoints]);

  const toggleAnchorKind = useCallback(
    (pointId: string) => {
      const idx = editPoints.findIndex((p) => p.id === pointId);
      if (idx === -1) return;
      const pt = editPoints[idx];
      const nextKind: BezierPoint["kind"] = pt.kind === "smooth" ? "corner" : "smooth";

      let handleIn: { x: number; y: number } | null = null;
      let handleOut: { x: number; y: number } | null = null;

      if (nextKind === "smooth") {
        const prev = editPoints[(idx - 1 + editPoints.length) % editPoints.length];
        const next = editPoints[(idx + 1) % editPoints.length];
        const vx = next.x - prev.x;
        const vy = next.y - prev.y;
        const len = Math.hypot(vx, vy) || 1;
        const spread = Math.min(28, Math.max(10, len * 0.18));
        const tx = (vx / len) * spread;
        const ty = (vy / len) * spread;
        handleIn = { x: round2(pt.x - tx), y: round2(pt.y - ty) };
        handleOut = { x: round2(pt.x + tx), y: round2(pt.y + ty) };
      }

      const nextPoints = editPoints.map((p) =>
        p.id === pointId ? { ...p, kind: nextKind, handleIn, handleOut } : p
      );
      setEditPoints(nextPoints);
      syncLiveNodePoints(nextPoints, true);
    },
    [editPoints, syncLiveNodePoints]
  );

  const deleteSelectedAnchor = useCallback(() => {
    if (!selectedPointId || editPoints.length <= 2) return;
    const nextPoints = editPoints.filter((p) => p.id !== selectedPointId);
    setEditPoints(nextPoints);
    setSelectedPointId(null);
    syncLiveNodePoints(nextPoints, true);
  }, [editPoints, selectedPointId, syncLiveNodePoints]);

  const toggleClosedLoop = useCallback(() => {
    if (!editingNode?.vector) return;
    const nextClosed = !(editingNode.vector.closed ?? true);
    const pathData = bezierPointsToPathData(editPoints, nextClosed);
    updateVectorPoints(editingNode.id, editPoints, pathData, nextClosed);
  }, [editPoints, editingNode, updateVectorPoints]);

  // Keyboard shortcuts for Direct Node Editor
  useEffect(() => {
    if (!isNodeEditMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      if (e.key === "Escape" || e.key === "Enter") {
        e.preventDefault();
        setEditingVectorNodeId(null);
      } else if ((e.key === "Backspace" || e.key === "Delete") && selectedPointId) {
        e.preventDefault();
        deleteSelectedAnchor();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteSelectedAnchor, isNodeEditMode, selectedPointId, setEditingVectorNodeId]);

  const mappedEditPoints = useMemo(() => {
    if (!isNodeEditMode || !nodeBox) return [];
    return editPoints.map((pt) => {
      const anchor = vbToOverlay(pt.x, pt.y);
      const hIn = pt.handleIn ? vbToOverlay(pt.handleIn.x, pt.handleIn.y) : null;
      const hOut = pt.handleOut ? vbToOverlay(pt.handleOut.x, pt.handleOut.y) : null;
      return {
        ...pt,
        x: anchor.x,
        y: anchor.y,
        handleIn: hIn,
        handleOut: hOut,
      };
    });
  }, [editPoints, isNodeEditMode, nodeBox, vbToOverlay]);

  if (!isPenMode && !isNodeEditMode) {
    return null;
  }

  return (
    <div
      ref={overlayRef}
      className={`absolute inset-0 z-40 select-none ${
        isPenMode ? "pointer-events-auto cursor-crosshair" : "pointer-events-none"
      }`}
      onPointerDown={isPenMode ? handlePenPointerDown : undefined}
      onPointerMove={isPenMode ? handlePenPointerMove : undefined}
      onPointerUp={isPenMode ? handlePenPointerUp : undefined}
      onDoubleClick={isPenMode ? handlePenDoubleClick : undefined}
    >
      {/* Floating Studio HUD Bar */}
      <div
        className="pointer-events-auto absolute top-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-slate-900/12 bg-white/95 px-3 py-1.5 text-[11px] text-slate-900 shadow-xl backdrop-blur-md"
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        {isPenMode ? (
          <>
            <span className="flex items-center gap-1.5 font-semibold text-[#4f46e5]">
              <PenTool className="h-3.5 w-3.5" />
              Pen Tool
            </span>
            <span className="h-3 w-px bg-slate-900/10" />
            <span className="text-slate-600">
              {draftPoints.length === 0
                ? "Click to place anchor · Drag for smooth curves"
                : `${draftPoints.length} ${draftPoints.length === 1 ? "anchor" : "anchors"} · Click 1st point to close · Enter to finish`}
            </span>
            {draftPoints.length >= 2 && (
              <>
                <span className="h-3 w-px bg-slate-900/10" />
                {draftPoints.length >= 3 && (
                  <button
                    type="button"
                    onClick={() => commitPenPath(draftPoints, true)}
                    className="rounded-md bg-[#4f46e5] px-2 py-0.5 text-[11px] font-medium text-white transition-colors hover:bg-[#4338ca]"
                  >
                    Close Shape
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => commitPenPath(draftPoints, false)}
                  className="rounded-md border border-slate-900/12 bg-[#f5f6f9] px-2 py-0.5 text-[11px] font-medium text-slate-800 transition-colors hover:bg-slate-200/70"
                >
                  Finish Open
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setDraftPoints([]);
                setActiveTool("select");
              }}
              className="ml-0.5 rounded-md p-1 text-slate-500 transition-colors hover:bg-slate-900/[0.06] hover:text-slate-900"
              title="Cancel (Esc)"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1.5 font-semibold text-[#4f46e5]">
              <CornerDownRight className="h-3.5 w-3.5" />
              Editing Vector Path
            </span>
            <span className="h-3 w-px bg-slate-900/10" />
            <span className="text-slate-600">
              Click anchor to move · Double-click to toggle smooth
            </span>
            <span className="h-3 w-px bg-slate-900/10" />
            <button
              type="button"
              onClick={toggleClosedLoop}
              className="rounded-md border border-slate-900/12 bg-[#f5f6f9] px-2 py-0.5 text-[11px] font-medium text-slate-800 transition-colors hover:bg-slate-200/70"
            >
              {(editingNode?.vector?.closed ?? true) ? "Closed" : "Open"}
            </button>
            {selectedPointId && editPoints.length > 2 && (
              <button
                type="button"
                onClick={deleteSelectedAnchor}
                className="flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-600 transition-colors hover:bg-red-100"
                title="Delete Anchor (Backspace)"
              >
                <Trash2 className="h-3 w-3" />
                Delete
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditingVectorNodeId(null)}
              className="flex items-center gap-1 rounded-md bg-[#4f46e5] px-2.5 py-0.5 text-[11px] font-medium text-white transition-colors hover:bg-[#4338ca]"
            >
              <Check className="h-3 w-3" />
              Done
            </button>
          </>
        )}
      </div>

      {/* Interactive SVG Vector Overlay Layer */}
      <svg className="h-full w-full overflow-visible">
        {/* MODE A: Pen Tool Live Curve & Handles */}
        {isPenMode && draftPoints.length > 0 && (
          <g>
            {/* Committed segments preview */}
            <path
              d={bezierPointsToPathData(draftPoints, false)}
              fill="none"
              stroke="#4f46e5"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Live rubber-band preview curve */}
            {penRubberBandPath && (
              <path
                d={penRubberBandPath}
                fill="none"
                stroke="#4f46e5"
                strokeOpacity={0.75}
                strokeWidth={1.25}
                strokeDasharray="4 4"
              />
            )}

            {/* Bézier handle arms & knobs */}
            {draftPoints.map((pt, idx) => (
              <g key={pt.id}>
                {pt.handleIn && (
                  <>
                    <line
                      x1={pt.x}
                      y1={pt.y}
                      x2={pt.handleIn.x}
                      y2={pt.handleIn.y}
                      stroke="#4f46e5"
                      strokeOpacity={0.7}
                      strokeWidth={1}
                    />
                    <circle
                      cx={pt.handleIn.x}
                      cy={pt.handleIn.y}
                      r={3.5}
                      fill="#ffffff"
                      stroke="#4f46e5"
                      strokeWidth={1.5}
                    />
                  </>
                )}
                {pt.handleOut && (
                  <>
                    <line
                      x1={pt.x}
                      y1={pt.y}
                      x2={pt.handleOut.x}
                      y2={pt.handleOut.y}
                      stroke="#4f46e5"
                      strokeOpacity={0.7}
                      strokeWidth={1}
                    />
                    <circle
                      cx={pt.handleOut.x}
                      cy={pt.handleOut.y}
                      r={3.5}
                      fill="#ffffff"
                      stroke="#4f46e5"
                      strokeWidth={1.5}
                    />
                  </>
                )}

                {/* Closing ring highlight on first anchor */}
                {idx === 0 && hoveringFirstPoint && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={9}
                    fill="#4f46e5"
                    fillOpacity={0.18}
                    stroke="#4f46e5"
                    strokeWidth={1.5}
                  />
                )}

                {/* Anchor square */}
                <rect
                  x={pt.x - 4}
                  y={pt.y - 4}
                  width={8}
                  height={8}
                  rx={pt.kind === "smooth" ? 4 : 1.5}
                  fill={idx === draftPoints.length - 1 ? "#4f46e5" : "#ffffff"}
                  stroke="#4f46e5"
                  strokeWidth={1.5}
                />
              </g>
            ))}
          </g>
        )}

        {/* MODE B: Direct Node Editor Handles over Active Vector */}
        {isNodeEditMode && nodeBox && mappedEditPoints.length > 0 && (
          <g>
            {/* Subtle bounding guide */}
            <rect
              x={nodeBox.x}
              y={nodeBox.y}
              width={nodeBox.width}
              height={nodeBox.height}
              fill="none"
              stroke="#4f46e5"
              strokeOpacity={0.32}
              strokeWidth={1}
              strokeDasharray="3 3"
            />

            {/* Editable Bézier curve outline */}
            <path
              d={bezierPointsToPathData(mappedEditPoints, editingNode?.vector?.closed ?? true)}
              fill="none"
              stroke="#4f46e5"
              strokeWidth={1.5}
            />

            {/* Tangent handles + interactive anchor points */}
            {mappedEditPoints.map((pt) => {
              const isSelected = selectedPointId === pt.id;
              return (
                <g key={pt.id}>
                  {/* Handle In */}
                  {pt.handleIn && (
                    <>
                      <line
                        x1={pt.x}
                        y1={pt.y}
                        x2={pt.handleIn.x}
                        y2={pt.handleIn.y}
                        stroke="#4f46e5"
                        strokeOpacity={0.75}
                        strokeWidth={1}
                      />
                      <circle
                        cx={pt.handleIn.x}
                        cy={pt.handleIn.y}
                        r={4.2}
                        fill="#ffffff"
                        stroke="#4f46e5"
                        strokeWidth={1.6}
                        className="pointer-events-auto cursor-grab active:cursor-grabbing"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          commitHistory();
                          setSelectedPointId(pt.id);
                          setDragTarget({ kind: "handleIn", pointId: pt.id });
                        }}
                      />
                    </>
                  )}

                  {/* Handle Out */}
                  {pt.handleOut && (
                    <>
                      <line
                        x1={pt.x}
                        y1={pt.y}
                        x2={pt.handleOut.x}
                        y2={pt.handleOut.y}
                        stroke="#4f46e5"
                        strokeOpacity={0.75}
                        strokeWidth={1}
                      />
                      <circle
                        cx={pt.handleOut.x}
                        cy={pt.handleOut.y}
                        r={4.2}
                        fill="#ffffff"
                        stroke="#4f46e5"
                        strokeWidth={1.6}
                        className="pointer-events-auto cursor-grab active:cursor-grabbing"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          commitHistory();
                          setSelectedPointId(pt.id);
                          setDragTarget({ kind: "handleOut", pointId: pt.id });
                        }}
                      />
                    </>
                  )}

                  {/* Anchor square / smooth diamond */}
                  <rect
                    x={pt.x - 4.5}
                    y={pt.y - 4.5}
                    width={9}
                    height={9}
                    rx={pt.kind === "smooth" ? 4.5 : 1.5}
                    fill={isSelected ? "#4f46e5" : "#ffffff"}
                    stroke="#4f46e5"
                    strokeWidth={1.75}
                    className="pointer-events-auto cursor-move"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      commitHistory();
                      setSelectedPointId(pt.id);
                      setDragTarget({ kind: "anchor", pointId: pt.id });
                    }}
                    onDoubleClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      toggleAnchorKind(pt.id);
                    }}
                  />
                </g>
              );
            })}
          </g>
        )}
      </svg>
    </div>
  );
}
