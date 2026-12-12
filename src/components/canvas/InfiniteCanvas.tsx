"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Maximize2,
  Minus,
  Monitor,
  Plus,
  Smartphone,
  Tablet,
} from "lucide-react";
import {
  BREAKPOINT_LABELS,
  BREAKPOINT_WIDTHS,
  type BreakpointKey,
  type PositionSpec,
  type SceneNode,
} from "@/types/document";
import { useStudioStore } from "@/store/studio-store";
import {
  compileInteractiveStateCss,
  compileTokensToCssVariables,
} from "@/lib/css-compiler";
import { resolveNodeForBreakpoint } from "@/lib/breakpoint-resolver";
import { DomNodeRenderer, isCreationTool } from "./DomNodeRenderer";
import {
  PrecisionOverlay,
  type DragGhostState,
  type DropIndicatorState,
} from "./PrecisionOverlay";
import { ExplorationStrip } from "./ExplorationStrip";

export interface InfiniteCanvasProps {
  renderArtboardOverlay?: (args: {
    pageId: string;
    breakpoint: BreakpointKey;
    artboardWidth: number;
    zoom: number;
  }) => React.ReactNode;
  renderVectorOverlay?: (args: {
    stageRef: React.RefObject<HTMLDivElement | null>;
    zoom: number;
  }) => React.ReactNode;
}

const BREAKPOINTS: BreakpointKey[] = ["desktop", "tablet", "mobile"];

const BREAKPOINT_ICONS: Record<BreakpointKey, React.FC<{ className?: string }>> = {
  desktop: Monitor,
  tablet: Tablet,
  mobile: Smartphone,
};

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

function isDescendantNode(
  nodes: Record<string, SceneNode>,
  candidateId: string,
  ancestorId: string
): boolean {
  let curr = nodes[candidateId];
  while (curr && curr.parentId) {
    if (curr.parentId === ancestorId) return true;
    curr = nodes[curr.parentId];
  }
  return false;
}

interface ComputedDropTarget {
  targetParentId: string;
  targetIndex: number;
  indicator: DropIndicatorState;
}

export const InfiniteCanvas: React.FC<InfiniteCanvasProps> = ({
  renderArtboardOverlay,
  renderVectorOverlay,
}) => {
  const doc = useStudioStore((s) => s.doc);
  const activePageId = useStudioStore((s) => s.activePageId);
  const activeBreakpoint = useStudioStore((s) => s.activeBreakpoint);
  const activeTool = useStudioStore((s) => s.activeTool);
  const viewport = useStudioStore((s) => s.viewport);
  const editingTextNodeId = useStudioStore((s) => s.editingTextNodeId);

  const setViewport = useStudioStore((s) => s.setViewport);
  const zoomToFit = useStudioStore((s) => s.zoomToFit);
  const zoomTo100 = useStudioStore((s) => s.zoomTo100);
  const setActiveBreakpoint = useStudioStore((s) => s.setActiveBreakpoint);
  const setSelectedNodeIds = useStudioStore((s) => s.setSelectedNodeIds);
  const setHoveredNodeId = useStudioStore((s) => s.setHoveredNodeId);
  const setEditingTextNodeId = useStudioStore((s) => s.setEditingTextNodeId);
  const setAltPressed = useStudioStore((s) => s.setAltPressed);
  const commitHistory = useStudioStore((s) => s.commitHistory);
  const moveNodeInFlow = useStudioStore((s) => s.moveNodeInFlow);
  const updateNodeForBreakpoint = useStudioStore((s) => s.updateNodeForBreakpoint);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [hoveredBreakpoint, setHoveredBreakpoint] = useState<BreakpointKey | null>(null);
  const [dropIndicator, setDropIndicator] = useState<DropIndicatorState | null>(null);
  const [dragGhost, setDragGhost] = useState<DragGhostState | null>(null);

  const activePage = useMemo(
    () => doc.pages.find((p) => p.id === activePageId) ?? doc.pages[0],
    [doc.pages, activePageId]
  );

  // Scoped CSS variables + real interactive :hover/:active/:focus pseudo-class rules
  const compiledScopedCss = useMemo(() => {
    const vars = compileTokensToCssVariables(doc.tokens, ".studio-doc-root");
    const interactive = compileInteractiveStateCss(doc.nodes, ".studio-doc-root");
    return `${vars}\n\n${interactive}`;
  }, [doc.tokens, doc.nodes]);

  // Track Space (for hand panning) & Alt/Option (for precision distance redlines)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Alt") {
        setAltPressed(true);
      }
      if (
        e.code === "Space" &&
        !e.repeat &&
        !isEditableTarget(e.target) &&
        !useStudioStore.getState().editingTextNodeId
      ) {
        e.preventDefault();
        setSpacePressed(true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Alt") {
        setAltPressed(false);
      }
      if (e.code === "Space") {
        setSpacePressed(false);
      }
    };

    const onBlur = () => {
      setSpacePressed(false);
      setAltPressed(false);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [setAltPressed]);

  // Native non-passive wheel listener for buttery cursor-anchored zoom & two-finger pan
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { viewport: curVp, setViewport: setVp } = useStudioStore.getState();

      if (e.ctrlKey || e.metaKey) {
        const rect = vp.getBoundingClientRect();
        const cursorX = e.clientX - rect.left;
        const cursorY = e.clientY - rect.top;

        const clampedDelta = Math.max(-120, Math.min(120, e.deltaY));
        const factor = Math.exp(-clampedDelta * 0.0085);
        const nextZoom = Math.min(4, Math.max(0.15, curVp.zoom * factor));
        const ratio = nextZoom / curVp.zoom;

        const nextPanX = cursorX - (cursorX - curVp.panX) * ratio;
        const nextPanY = cursorY - (cursorY - curVp.panY) * ratio;

        setVp({ panX: nextPanX, panY: nextPanY, zoom: nextZoom });
      } else {
        setVp({
          panX: curVp.panX - e.deltaX,
          panY: curVp.panY - e.deltaY,
        });
      }
    };

    vp.addEventListener("wheel", handleWheel, { passive: false });
    return () => vp.removeEventListener("wheel", handleWheel);
  }, []);

  // Panning via Space+Drag, Middle Mouse, or Hand tool
  const startPanDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsPanning(true);

      const startX = e.clientX;
      const startY = e.clientY;
      const { panX: initPanX, panY: initPanY } = useStudioStore.getState().viewport;

      const onMove = (moveEvent: PointerEvent) => {
        setViewport({
          panX: initPanX + (moveEvent.clientX - startX),
          panY: initPanY + (moveEvent.clientY - startY),
        });
      };

      const onUp = () => {
        setIsPanning(false);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [setViewport]
  );

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 1 || spacePressed || activeTool === "hand") {
      startPanDrag(e);
      return;
    }

    // Clicking empty canvas backdrop clears selection
    if (e.button === 0 && activeTool === "select") {
      const target = e.target as HTMLElement;
      if (!target.closest("[data-node-id]") && !target.closest("[data-artboard-header]")) {
        setSelectedNodeIds([]);
        setEditingTextNodeId(null);
      }
    }
  };

  // Compute nearest Auto Layout Flow drop container & insertion index from live DOM rects
  const computeFlowDropTarget = useCallback(
    (
      clientX: number,
      clientY: number,
      dragNodeId: string,
      breakpoint: BreakpointKey
    ): ComputedDropTarget | null => {
      const vp = viewportRef.current;
      if (!vp || !activePage) return null;

      const artboardEl = vp.querySelector<HTMLElement>(
        `[data-artboard-breakpoint="${breakpoint}"]`
      );
      if (!artboardEl) return null;

      const vpRect = vp.getBoundingClientRect();
      const stateDoc = useStudioStore.getState().doc;

      const containerEls = artboardEl.querySelectorAll<HTMLElement>(
        `[data-node-id][data-breakpoint="${breakpoint}"][data-container-type]`
      );

      let bestContainer: { el: HTMLElement; node: SceneNode; rect: DOMRect; area: number } | null =
        null;

      containerEls.forEach((el) => {
        const cid = el.dataset.nodeId;
        if (!cid || cid === dragNodeId) return;
        const cNode = stateDoc.nodes[cid];
        if (!cNode || (cNode.type !== "stack" && cNode.type !== "grid")) return;
        if (isDescendantNode(stateDoc.nodes, cid, dragNodeId)) return;

        const r = el.getBoundingClientRect();
        if (
          clientX >= r.left &&
          clientX <= r.right &&
          clientY >= r.top &&
          clientY <= r.bottom
        ) {
          const area = r.width * r.height;
          if (!bestContainer || area <= bestContainer.area) {
            bestContainer = { el, node: cNode, rect: r, area };
          }
        }
      });

      if (!bestContainer) return null;

      const { node: containerNode, rect: containerRect } = bestContainer as {
        el: HTMLElement;
        node: SceneNode;
        rect: DOMRect;
        area: number;
      };

      const resolvedContainer = resolveNodeForBreakpoint(
        containerNode,
        activePage,
        breakpoint
      );
      const isRowStack =
        resolvedContainer.type === "stack" && resolvedContainer.stack?.direction === "row";
      const isGrid = resolvedContainer.type === "grid";

      // Gather live rects of flow children in container order
      const flowChildren: { id: string; realIndex: number; rect: DOMRect }[] = [];
      containerNode.children.forEach((childId, realIdx) => {
        const rawChild = stateDoc.nodes[childId];
        if (!rawChild) return;
        const resChild = resolveNodeForBreakpoint(rawChild, activePage, breakpoint);
        if (resChild.hidden || resChild.positioning.mode === "absolute") return;

        const childEl = artboardEl.querySelector<HTMLElement>(
          `[data-node-id="${CSS.escape(childId)}"][data-breakpoint="${breakpoint}"]`
        );
        if (childEl) {
          flowChildren.push({
            id: childId,
            realIndex: realIdx,
            rect: childEl.getBoundingClientRect(),
          });
        }
      });

      // Empty container case
      if (flowChildren.length === 0) {
        const pad = 10;
        const orientation: "horizontal" | "vertical" = isRowStack || isGrid ? "vertical" : "horizontal";
        return {
          targetParentId: containerNode.id,
          targetIndex: 0,
          indicator:
            orientation === "horizontal"
              ? {
                  x: containerRect.left - vpRect.left + pad,
                  y: containerRect.top - vpRect.top + containerRect.height / 2,
                  width: Math.max(24, containerRect.width - pad * 2),
                  height: 2,
                  orientation: "horizontal",
                  containerName: containerNode.name,
                }
              : {
                  x: containerRect.left - vpRect.left + containerRect.width / 2,
                  y: containerRect.top - vpRect.top + pad,
                  width: 2,
                  height: Math.max(24, containerRect.height - pad * 2),
                  orientation: "vertical",
                  containerName: containerNode.name,
                },
        };
      }

      if (isGrid) {
        // Find nearest grid cell by center distance
        let closestIdx = 0;
        let closestDist = Infinity;
        flowChildren.forEach((c, i) => {
          const cx = c.rect.left + c.rect.width / 2;
          const cy = c.rect.top + c.rect.height / 2;
          const d = Math.hypot(clientX - cx, clientY - cy);
          if (d < closestDist) {
            closestDist = d;
            closestIdx = i;
          }
        });

        const cell = flowChildren[closestIdx];
        const cellMidX = cell.rect.left + cell.rect.width / 2;
        const insertBefore = clientX < cellMidX;
        const targetIndex = insertBefore ? cell.realIndex : cell.realIndex + 1;
        const barX = insertBefore ? cell.rect.left - 3 : cell.rect.right + 3;

        return {
          targetParentId: containerNode.id,
          targetIndex,
          indicator: {
            x: barX - vpRect.left,
            y: cell.rect.top - vpRect.top,
            width: 2,
            height: Math.max(20, cell.rect.height),
            orientation: "vertical",
            containerName: containerNode.name,
          },
        };
      }

      if (isRowStack) {
        let insertSlot = flowChildren.length;
        for (let i = 0; i < flowChildren.length; i++) {
          const midX = flowChildren[i].rect.left + flowChildren[i].rect.width / 2;
          if (clientX < midX) {
            insertSlot = i;
            break;
          }
        }

        const targetIndex =
          insertSlot < flowChildren.length
            ? flowChildren[insertSlot].realIndex
            : flowChildren[flowChildren.length - 1].realIndex + 1;

        let barX: number;
        let barTop: number;
        let barHeight: number;

        if (insertSlot === 0) {
          const first = flowChildren[0].rect;
          barX = first.left - 3;
          barTop = first.top;
          barHeight = first.height;
        } else if (insertSlot === flowChildren.length) {
          const last = flowChildren[flowChildren.length - 1].rect;
          barX = last.right + 3;
          barTop = last.top;
          barHeight = last.height;
        } else {
          const prev = flowChildren[insertSlot - 1].rect;
          const next = flowChildren[insertSlot].rect;
          barX = (prev.right + next.left) / 2;
          barTop = Math.min(prev.top, next.top);
          barHeight = Math.max(prev.bottom, next.bottom) - barTop;
        }

        return {
          targetParentId: containerNode.id,
          targetIndex,
          indicator: {
            x: barX - vpRect.left,
            y: barTop - vpRect.top,
            width: 2,
            height: Math.max(20, barHeight),
            orientation: "vertical",
            containerName: containerNode.name,
          },
        };
      }

      // Column Stack (vertical flow -> horizontal insertion bar)
      let insertSlot = flowChildren.length;
      for (let i = 0; i < flowChildren.length; i++) {
        const midY = flowChildren[i].rect.top + flowChildren[i].rect.height / 2;
        if (clientY < midY) {
          insertSlot = i;
          break;
        }
      }

      const targetIndex =
        insertSlot < flowChildren.length
          ? flowChildren[insertSlot].realIndex
          : flowChildren[flowChildren.length - 1].realIndex + 1;

      let barY: number;
      let barLeft: number;
      let barWidth: number;

      if (insertSlot === 0) {
        const first = flowChildren[0].rect;
        barY = first.top - 3;
        barLeft = first.left;
        barWidth = first.width;
      } else if (insertSlot === flowChildren.length) {
        const last = flowChildren[flowChildren.length - 1].rect;
        barY = last.bottom + 3;
        barLeft = last.left;
        barWidth = last.width;
      } else {
        const prev = flowChildren[insertSlot - 1].rect;
        const next = flowChildren[insertSlot].rect;
        barY = (prev.bottom + next.top) / 2;
        barLeft = Math.min(prev.left, next.left);
        barWidth = Math.max(prev.right, next.right) - barLeft;
      }

      return {
        targetParentId: containerNode.id,
        targetIndex,
        indicator: {
          x: barLeft - vpRect.left,
          y: barY - vpRect.top,
          width: Math.max(24, barWidth),
          height: 2,
          orientation: "horizontal",
          containerName: containerNode.name,
        },
      };
    },
    [activePage]
  );

  // Strict Flow-First Drag-Reorder + Explicit Absolute Pin Dragging
  const handleNodePointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>, node: SceneNode, breakpoint: BreakpointKey) => {
      if (e.button !== 0) return;
      if (spacePressed || activeTool !== "select" || editingTextNodeId) return;
      if (node.parentId === null || node.locked) return;

      e.stopPropagation();

      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const startPos: PositionSpec = { ...node.positioning };
      const isAbsolute = node.positioning.mode === "absolute";

      let dragStarted = false;
      let latestDrop: ComputedDropTarget | null = null;

      const onMove = (moveEvent: PointerEvent) => {
        const dx = moveEvent.clientX - startClientX;
        const dy = moveEvent.clientY - startClientY;

        if (!dragStarted) {
          if (Math.hypot(dx, dy) < 5) return;
          dragStarted = true;
          const curSel = useStudioStore.getState().selectedNodeIds;
          if (!curSel.includes(node.id)) {
            setSelectedNodeIds([node.id], breakpoint);
          } else {
            setActiveBreakpoint(breakpoint);
          }
          if (isAbsolute) {
            commitHistory();
          }
        }

        const vp = viewportRef.current;
        if (vp) {
          const vpRect = vp.getBoundingClientRect();
          setDragGhost({
            x: moveEvent.clientX - vpRect.left,
            y: moveEvent.clientY - vpRect.top,
            label: node.name,
            mode: isAbsolute ? "absolute" : "flow",
          });
        }

        if (isAbsolute) {
          const curZoom = Math.max(0.05, useStudioStore.getState().viewport.zoom);
          const canvasDx = Math.round(dx / curZoom);
          const canvasDy = Math.round(dy / curZoom);

          const nextPos: Partial<PositionSpec> = { mode: "absolute" };
          if (startPos.left != null) {
            nextPos.left = startPos.left + canvasDx;
          } else if (startPos.right != null) {
            nextPos.right = startPos.right - canvasDx;
          } else {
            nextPos.left = canvasDx;
          }

          if (startPos.top != null) {
            nextPos.top = startPos.top + canvasDy;
          } else if (startPos.bottom != null) {
            nextPos.bottom = startPos.bottom - canvasDy;
          } else {
            nextPos.top = canvasDy;
          }

          updateNodeForBreakpoint(node.id, { positioning: nextPos }, breakpoint, false);
        } else {
          const computed = computeFlowDropTarget(
            moveEvent.clientX,
            moveEvent.clientY,
            node.id,
            breakpoint
          );
          latestDrop = computed;
          setDropIndicator(computed ? computed.indicator : null);
        }
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);

        if (dragStarted && !isAbsolute && latestDrop) {
          moveNodeInFlow(node.id, latestDrop.targetParentId, latestDrop.targetIndex);
        }

        setDropIndicator(null);
        setDragGhost(null);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [
      spacePressed,
      activeTool,
      editingTextNodeId,
      setSelectedNodeIds,
      setActiveBreakpoint,
      commitHistory,
      updateNodeForBreakpoint,
      computeFlowDropTarget,
      moveNodeInFlow,
    ]
  );

  const handleNodeHover = useCallback((_nodeId: string, bp: BreakpointKey) => {
    setHoveredBreakpoint(bp);
  }, []);

  const cursorClass = isPanning
    ? "cursor-grabbing"
    : spacePressed || activeTool === "hand"
      ? "cursor-grab"
      : isCreationTool(activeTool) || activeTool === "pen" || activeTool === "comment"
        ? "cursor-crosshair"
        : "cursor-default";

  const gridSize = Math.max(10, Math.round(20 * viewport.zoom));

  return (
    <div
      ref={viewportRef}
      onPointerDown={handleViewportPointerDown}
      onMouseLeave={() => {
        setHoveredNodeId(null);
        setHoveredBreakpoint(null);
      }}
      className={`studio-canvas-grid relative h-full w-full overflow-hidden select-none ${cursorClass}`}
      style={{
        backgroundPosition: `${viewport.panX}px ${viewport.panY}px`,
        backgroundSize: `${gridSize}px ${gridSize}px`,
      }}
    >
      {/* Scoped Live Design Tokens & Interactive State CSS */}
      <style dangerouslySetInnerHTML={{ __html: compiledScopedCss }} />

      {/* GPU-Accelerated Infinite Stage */}
      <div
        ref={stageRef}
        className="absolute top-0 left-0 origin-top-left"
        style={{
          transform: `translate3d(${viewport.panX}px, ${viewport.panY}px, 0) scale(${viewport.zoom})`,
          willChange: "transform",
        }}
      >
        {/* Active AI 2-3 Variation Comparison Strip */}
        {doc.explorations.length > 0 && <ExplorationStrip />}

        {/* 3 Cascading Responsive Breakpoint Artboards Side-by-Side */}
        {activePage ? (
          <div className="flex items-start gap-[72px]">
            {BREAKPOINTS.map((bp) => {
              const Icon = BREAKPOINT_ICONS[bp];
              const artboardWidth = BREAKPOINT_WIDTHS[bp];
              const isActiveBp = activeBreakpoint === bp;
              const overrideCount =
                bp === "desktop"
                  ? 0
                  : Object.keys(activePage.breakpointOverrides[bp] ?? {}).length;

              return (
                <div key={bp} className="flex flex-col">
                  {/* Sleek Studio Artboard Header */}
                  <div
                    data-artboard-header={bp}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveBreakpoint(bp);
                      setSelectedNodeIds([activePage.rootNodeId], bp);
                    }}
                    className={`mb-3 flex cursor-pointer items-center justify-between rounded-lg border px-3 py-1.5 transition-colors ${
                      isActiveBp
                        ? "border-[#5e72ff]/50 bg-[#181b23]/95 text-[#f2f4f8] shadow-[0_0_0_1px_rgba(94,114,255,0.2)]"
                        : "border-white/[0.08] bg-[#12141a]/85 text-[#9aa2b1] hover:border-white/[0.16] hover:text-[#f2f4f8]"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Icon
                        className={`h-3.5 w-3.5 ${
                          isActiveBp ? "text-[#818cf8]" : "text-[#666e7e]"
                        }`}
                      />
                      <span className="font-mono text-[11px] font-medium tracking-tight tabular-nums">
                        {BREAKPOINT_LABELS[bp]}
                      </span>
                      <span className="text-[11px] text-[#666e7e]">·</span>
                      <span className="text-[11px] text-[#9aa2b1]">
                        {activePage.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {bp === "desktop" ? (
                        <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-[#9aa2b1]">
                          Base
                        </span>
                      ) : overrideCount > 0 ? (
                        <span className="rounded bg-[#5e72ff]/18 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#a5b4fc] tabular-nums">
                          {overrideCount} {overrideCount === 1 ? "override" : "overrides"}
                        </span>
                      ) : (
                        <span className="rounded bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-[#666e7e]">
                          Cascades from {bp === "tablet" ? "Desktop" : "Tablet"}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Live HTML/CSS Artboard Frame */}
                  <div
                    data-artboard-breakpoint={bp}
                    className={`studio-doc-root relative rounded-[2px] bg-[#0b0c10] shadow-[0_28px_90px_rgba(0,0,0,0.68)] transition-shadow ${
                      isActiveBp
                        ? "ring-1 ring-[#5e72ff]/35"
                        : "ring-1 ring-white/[0.08]"
                    }`}
                    style={{
                      width: `${artboardWidth}px`,
                      minHeight: "900px",
                    }}
                  >
                    <DomNodeRenderer
                      nodeId={activePage.rootNodeId}
                      doc={doc}
                      page={activePage}
                      breakpoint={bp}
                      onNodePointerDown={handleNodePointerDown}
                      onNodeHover={handleNodeHover}
                    />

                    {/* Optional Per-Artboard Overlay (e.g. Comment Pins) */}
                    {renderArtboardOverlay && (
                      <div className="pointer-events-none absolute inset-0 z-20">
                        {renderArtboardOverlay({
                          pageId: activePage.id,
                          breakpoint: bp,
                          artboardWidth,
                          zoom: viewport.zoom,
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex h-[540px] w-[820px] items-center justify-center rounded-xl border border-dashed border-white/[0.08] bg-[#12141a]/60 text-[12px] text-[#9aa2b1]">
            No active page found. Create a page from the top bar to begin.
          </div>
        )}
      </div>

      {/* Optional Vector Pen / Bezier Editing Overlay */}
      {renderVectorOverlay?.({ stageRef, zoom: viewport.zoom })}

      {/* Unscaled 1px Screen-Space Precision Overlay */}
      <PrecisionOverlay
        viewportRef={viewportRef}
        zoom={viewport.zoom}
        panX={viewport.panX}
        panY={viewport.panY}
        hoveredBreakpoint={hoveredBreakpoint}
        dropIndicator={dropIndicator}
        dragGhost={dragGhost}
      />

      {/* Minimal Bottom-Right Canvas Zoom HUD */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute right-4 bottom-4 z-40 flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#12141a]/90 p-1 shadow-[0_8px_28px_rgba(0,0,0,0.5)] backdrop-blur-md"
      >
        <button
          type="button"
          onClick={() =>
            setViewport({ zoom: Math.max(0.15, +(viewport.zoom - 0.1).toFixed(2)) })
          }
          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#9aa2b1] transition-colors hover:bg-white/[0.07] hover:text-[#f2f4f8]"
          title="Zoom Out"
        >
          <Minus className="h-3 w-3" />
        </button>

        <button
          type="button"
          onClick={zoomTo100}
          className="min-w-[44px] cursor-pointer rounded px-1.5 py-1 text-center font-mono text-[11px] font-medium text-[#f2f4f8] tabular-nums transition-colors hover:bg-white/[0.07]"
          title="Reset to 100%"
        >
          {Math.round(viewport.zoom * 100)}%
        </button>

        <button
          type="button"
          onClick={() =>
            setViewport({ zoom: Math.min(4, +(viewport.zoom + 0.1).toFixed(2)) })
          }
          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#9aa2b1] transition-colors hover:bg-white/[0.07] hover:text-[#f2f4f8]"
          title="Zoom In"
        >
          <Plus className="h-3 w-3" />
        </button>

        <div className="mx-0.5 h-3.5 w-[1px] bg-white/[0.08]" />

        <button
          type="button"
          onClick={zoomToFit}
          className="flex h-6 cursor-pointer items-center gap-1 rounded px-2 text-[11px] font-medium text-[#9aa2b1] transition-colors hover:bg-white/[0.07] hover:text-[#f2f4f8]"
          title="Zoom to Fit All Breakpoints"
        >
          <Maximize2 className="h-3 w-3" />
          Fit
        </button>
      </div>
    </div>
  );
};
