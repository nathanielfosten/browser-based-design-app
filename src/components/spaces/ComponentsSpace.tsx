"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Component,
  Crosshair,
  Layers,
  Loader2,
  MousePointer2,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import type {
  ComponentAnnotation,
  ComponentDefinition,
  DesignDocument,
  InteractiveState,
  SceneNode,
  SceneNodeType,
  ToolId,
} from "@/types/document";
import type { AnnotationApplyResult } from "@/lib/direct-component-editor";
import { buildComponentCatalog } from "@/lib/freeform-ai-tree";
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
import { resolveMotionProps } from "@/lib/motion-runtime";
import { InteractiveFxLayer } from "@/components/canvas/InteractiveFxLayer";
import { PaperShaderLayer } from "@/components/canvas/PaperShaderLayer";
import { VaulDrawerWidget } from "@/components/canvas/VaulDrawerWidget";
import { EmblaCarouselWidget } from "@/components/canvas/EmblaCarouselWidget";

type EditInteractionMode = "annotate" | "select";

const PREVIEW_STATES: Array<{ id: InteractiveState; label: string }> = [
  { id: "default", label: "Default" },
  { id: "hover", label: ":hover" },
  { id: "active", label: ":active" },
  { id: "focus", label: ":focus" },
];

interface QuickChip {
  label: string;
  instruction: string;
}

function getQuickChipsForNodeType(type: SceneNodeType): QuickChip[] {
  if (type === "text") {
    return [
      { label: "Text to white", instruction: "Change the text to white" },
      { label: "Make bolder", instruction: "Make it bold" },
      { label: "Bigger size", instruction: "Make the text bigger" },
      { label: "Center align", instruction: "Center align the text" },
    ];
  }
  if (type === "stack" || type === "grid") {
    return [
      { label: "Dark background", instruction: "Make background dark" },
      { label: "Text to white", instruction: "Change the text to white" },
      { label: "Tighten padding", instruction: "Tighter padding" },
      { label: "Add border", instruction: "Add 1px indigo border" },
    ];
  }
  if (type === "vector") {
    return [
      { label: "Fill indigo", instruction: "Change fill to indigo" },
      { label: "Fill white", instruction: "Change fill to white" },
      { label: "Stroke white", instruction: "Change border to white" },
      { label: "Hide layer", instruction: "Hide this" },
    ];
  }
  return [
    { label: "Dark background", instruction: "Make background dark" },
    { label: "Text to white", instruction: "Change the text to white" },
    { label: "Rounded 12px", instruction: "Set radius to 12px" },
    { label: "Add border", instruction: "Add 1px indigo border" },
  ];
}

function collectComponentSubtreeNodes(
  component: ComponentDefinition,
  nodes: Record<string, SceneNode>
): Record<string, SceneNode> {
  const subtree: Record<string, SceneNode> = {};
  const visited = new Set<string>();

  const walk = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    const node = nodes[id];
    if (!node) return;
    subtree[id] = node;
    for (const childId of node.children) {
      walk(childId);
    }
  };

  for (const rootId of Object.values(component.variants)) {
    walk(rootId);
  }
  return subtree;
}

function computePopoverPosition(
  anchorX: number,
  anchorY: number,
  width: number,
  height: number
): { left: number; top: number } {
  if (typeof window === "undefined") {
    return { left: anchorX + 16, top: anchorY + 12 };
  }
  const margin = 16;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let left = anchorX + 18;
  if (left + width + margin > vw) {
    left = Math.max(margin, anchorX - width - 18);
  }
  let top = anchorY - 28;
  if (top + height + margin > vh) {
    top = Math.max(margin, vh - height - margin);
  }
  if (top < margin) top = margin;
  return { left, top };
}

interface DraftAnnotationTarget {
  componentId: string;
  variantKey: string;
  targetNodeId: string;
  targetNodeName: string;
  targetNodeType: SceneNodeType;
  xPercent: number;
  yPercent: number;
  anchorClientX: number;
  anchorClientY: number;
}

interface ActivePinDetail {
  annotationId: string;
  anchorClientX: number;
  anchorClientY: number;
}

interface HoverBoxState {
  nodeId: string;
  nodeName: string;
  nodeType: SceneNodeType;
  left: number;
  top: number;
  width: number;
  height: number;
}

interface MasterNodeViewProps {
  nodeId: string;
  doc: DesignDocument;
  parentDirection: "row" | "col" | "grid" | null;
  selectedNodeIds: string[];
  onNodeClick: (nodeId: string, e: React.MouseEvent) => void;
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
  onNodeClick,
  forcedState,
  previewFontFamily,
  previewTypographyTokenId,
  depth = 0,
}: MasterNodeViewProps) {
  const [isEditingText, setIsEditingText] = useState(false);
  const updateNodeText = useStudioStore((s) => s.updateNodeText);
  const activeTool = useStudioStore((s) => s.activeTool);
  const motionReplayKey = useStudioStore((s) => s.motionReplayKey);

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
    onNodeClick(node.id, e);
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
        data-master-node-id={node.id}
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
              onNodeClick={onNodeClick}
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
        data-master-node-id={node.id}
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
        data-master-node-id={node.id}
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
        data-master-node-id={node.id}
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

  // Text node (double-click to edit text inline in Select mode!)
  if (node.type === "text" && node.text) {
    return (
      <div
        data-master-node-id={node.id}
        data-state-source={node.id}
        onClick={(e) => {
          if (isEditingText) {
            e.stopPropagation();
            return;
          }
          handleClick(e);
        }}
        onDoubleClick={(e) => {
          if (activeTool === "comment") return;
          e.stopPropagation();
          setIsEditingText(true);
        }}
        contentEditable={isEditingText}
        suppressContentEditableWarning
        onBlur={(e) => {
          if (!isEditingText) return;
          const next = e.currentTarget.textContent ?? "";
          if (next !== node.text?.content) {
            updateNodeText(node.id, { content: next });
          }
          setIsEditingText(false);
        }}
        onKeyDown={(e) => {
          if (!isEditingText) return;
          if (e.key === "Escape") {
            e.preventDefault();
            e.currentTarget.textContent = node.text?.content ?? "";
            setIsEditingText(false);
          } else if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            (e.currentTarget as HTMLElement).blur();
          }
        }}
        style={{
          ...reactStyle,
          ...selectionStyle,
          ...(isEditingText
            ? {
                outline: "2px solid #4F46E5",
                outlineOffset: "2px",
                cursor: "text",
                userSelect: "text",
              }
            : {}),
        }}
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

  const motionProps = resolveMotionProps(node.motion);
  const containerStyle: React.CSSProperties = {
    ...reactStyle,
    ...selectionStyle,
    ...(node.fx || node.shader ? { overflow: "hidden" } : {}),
  };

  const renderedKids = node.children.map((childId) => (
    <MasterNodeView
      key={childId}
      nodeId={childId}
      doc={doc}
      parentDirection={nextParentDir}
      selectedNodeIds={selectedNodeIds}
      onNodeClick={onNodeClick}
      forcedState={forcedState}
      previewFontFamily={previewFontFamily}
      previewTypographyTokenId={previewTypographyTokenId}
      depth={depth + 1}
    />
  ));

  const widgetWrapped =
    node.widget?.kind === "vaul-drawer" ? (
      <VaulDrawerWidget spec={node.widget} showInlineSheetPreview={true}>
        {renderedKids}
      </VaulDrawerWidget>
    ) : node.widget?.kind === "carousel" ? (
      <EmblaCarouselWidget spec={node.widget}>{renderedKids}</EmblaCarouselWidget>
    ) : (
      renderedKids
    );

  const innerContent = (
    <>
      {node.shader && <PaperShaderLayer shader={node.shader} />}
      {node.fx && <InteractiveFxLayer fx={node.fx} />}
      {widgetWrapped}
    </>
  );

  if (motionProps) {
    return (
      <motion.div
        key={`${node.id}-m-${motionReplayKey}`}
        data-master-node-id={node.id}
        data-state-source={node.id}
        onClick={handleClick}
        style={containerStyle}
        initial={motionProps.initial}
        animate={motionProps.animate}
        whileHover={motionProps.whileHover}
        whileTap={motionProps.whileTap}
        transition={motionProps.transition}
      >
        {innerContent}
      </motion.div>
    );
  }

  return (
    <div
      data-master-node-id={node.id}
      data-state-source={node.id}
      onClick={handleClick}
      style={containerStyle}
    >
      {innerContent}
    </div>
  );
}

interface VariantPreviewSurfaceProps {
  componentId: string;
  variantKey: string;
  rootId: string | undefined;
  doc: DesignDocument;
  parentDirection: "row" | "col" | "grid" | null;
  selectedNodeIds: string[];
  forcedState: InteractiveState;
  previewFontFamily: string | null;
  previewTypographyTokenId: string | null;
  interactionMode: EditInteractionMode;
  variantAnnotations: ComponentAnnotation[];
  pinNumberById: Map<string, number>;
  draftTarget: DraftAnnotationTarget | null;
  activePinId: string | null;
  onSelectNode: (nodeId: string) => void;
  onOpenDraft: (draft: DraftAnnotationTarget) => void;
  onSelectPin: (annotation: ComponentAnnotation, e: React.MouseEvent) => void;
  className?: string;
  innerWrapperClassName?: string;
  emptyLabel?: string;
  cornerTag?: React.ReactNode;
}

function VariantPreviewSurface({
  componentId,
  variantKey,
  rootId,
  doc,
  parentDirection,
  selectedNodeIds,
  forcedState,
  previewFontFamily,
  previewTypographyTokenId,
  interactionMode,
  variantAnnotations,
  pinNumberById,
  draftTarget,
  activePinId,
  onSelectNode,
  onOpenDraft,
  onSelectPin,
  className = "",
  innerWrapperClassName = "",
  emptyLabel = "Missing root node",
  cornerTag,
}: VariantPreviewSurfaceProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoverBox, setHoverBox] = useState<HoverBoxState | null>(null);

  useEffect(() => {
    if (interactionMode !== "annotate") {
      setHoverBox(null);
    }
  }, [interactionMode]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (interactionMode !== "annotate") return;
    const targetEl = e.target as HTMLElement | null;
    if (!targetEl || targetEl.closest("[data-annotation-pin]")) {
      setHoverBox(null);
      return;
    }
    const masterEl = targetEl.closest<HTMLElement>("[data-master-node-id]");
    const container = containerRef.current;
    if (!masterEl || !container) {
      setHoverBox(null);
      return;
    }
    const nodeId = masterEl.getAttribute("data-master-node-id");
    if (!nodeId) {
      setHoverBox(null);
      return;
    }
    const node = doc.nodes[nodeId];
    if (!node) {
      setHoverBox(null);
      return;
    }

    const cRect = container.getBoundingClientRect();
    const elRect = masterEl.getBoundingClientRect();
    const left = elRect.left - cRect.left + container.scrollLeft;
    const top = elRect.top - cRect.top + container.scrollTop;

    setHoverBox((prev) => {
      if (
        prev &&
        prev.nodeId === nodeId &&
        Math.abs(prev.left - left) < 0.5 &&
        Math.abs(prev.top - top) < 0.5 &&
        Math.abs(prev.width - elRect.width) < 0.5 &&
        Math.abs(prev.height - elRect.height) < 0.5
      ) {
        return prev;
      }
      return {
        nodeId,
        nodeName: node.name,
        nodeType: node.type,
        left,
        top,
        width: elRect.width,
        height: elRect.height,
      };
    });
  };

  const handleNodeClick = (nodeId: string, e: React.MouseEvent) => {
    onSelectNode(nodeId);
    if (interactionMode !== "annotate") return;

    const node = doc.nodes[nodeId];
    const container = containerRef.current;
    if (!node || !container) return;

    const rect = container.getBoundingClientRect();
    const rawX = rect.width > 0 ? ((e.clientX - rect.left) / rect.width) * 100 : 50;
    const rawY = rect.height > 0 ? ((e.clientY - rect.top) / rect.height) * 100 : 50;
    const xPercent = Math.min(96, Math.max(4, Math.round(rawX * 10) / 10));
    const yPercent = Math.min(96, Math.max(4, Math.round(rawY * 10) / 10));

    onOpenDraft({
      componentId,
      variantKey,
      targetNodeId: node.id,
      targetNodeName: node.name,
      targetNodeType: node.type,
      xPercent,
      yPercent,
      anchorClientX: e.clientX,
      anchorClientY: e.clientY,
    });
  };

  const isDraftInThisVariant =
    draftTarget &&
    draftTarget.componentId === componentId &&
    draftTarget.variantKey === variantKey;

  const rootNode = rootId ? doc.nodes[rootId] : null;

  return (
    <div
      ref={containerRef}
      data-variant-preview={variantKey}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setHoverBox(null)}
      onClick={() => {
        if (rootId) onSelectNode(rootId);
      }}
      className={`relative ${
        interactionMode === "annotate" ? "cursor-crosshair" : "cursor-pointer"
      } ${className}`}
    >
      {rootId && rootNode ? (
        <div className={innerWrapperClassName}>
          <MasterNodeView
            nodeId={rootId}
            doc={doc}
            parentDirection={parentDirection}
            selectedNodeIds={selectedNodeIds}
            onNodeClick={handleNodeClick}
            forcedState={forcedState}
            previewFontFamily={previewFontFamily}
            previewTypographyTokenId={previewTypographyTokenId}
          />
        </div>
      ) : (
        <span className="font-mono text-[10px] text-slate-400">{emptyLabel}</span>
      )}

      {/* Agentation Live Hover Ring + Floating Micro-Tag */}
      {interactionMode === "annotate" && hoverBox && (
        <div
          className="pointer-events-none absolute z-20 rounded-[5px] border-2 border-violet-500 bg-violet-500/[0.06] shadow-[0_0_0_1px_rgba(255,255,255,0.65)] transition-[left,top,width,height] duration-75"
          style={{
            left: hoverBox.left,
            top: hoverBox.top,
            width: Math.max(12, hoverBox.width),
            height: Math.max(12, hoverBox.height),
          }}
        >
          <div
            className="pointer-events-none absolute left-0 inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-violet-600 px-1.5 py-0.5 text-[10px] font-medium leading-none text-white shadow-md"
            style={{
              top: hoverBox.top < 26 ? 4 : -22,
            }}
          >
            <span className="max-w-[160px] truncate">{hoverBox.nodeName}</span>
            <span className="font-mono text-[9px] text-violet-200">
              · {hoverBox.nodeType}
            </span>
          </div>
        </div>
      )}

      {/* Draft Pin Indicator while Composer Popover is open */}
      {isDraftInThisVariant && (
        <div
          className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${draftTarget.xPercent}%`,
            top: `${draftTarget.yPercent}%`,
          }}
        >
          <span className="relative flex h-6 w-6 items-center justify-center">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-purple-400 opacity-60" />
            <span className="relative inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-purple-600 text-white shadow-lg">
              <Plus className="h-3.5 w-3.5" />
            </span>
          </span>
        </div>
      )}

      {/* Numbered Spatial Pins Overlay */}
      {variantAnnotations.map((ann) => {
        const num = pinNumberById.get(ann.id) ?? 1;
        const isActive = activePinId === ann.id;
        const pinColorClass =
          ann.status === "applying"
            ? "animate-pulse bg-indigo-600 text-white ring-2 ring-white"
            : ann.status === "applied"
              ? "bg-emerald-600 text-white ring-2 ring-white"
              : ann.status === "error"
                ? "bg-amber-500 text-white ring-2 ring-white"
                : "bg-purple-600 text-white ring-2 ring-white";

        return (
          <button
            key={ann.id}
            type="button"
            data-annotation-pin={ann.id}
            title={`#${num} ${ann.targetNodeName}: ${ann.instruction}`}
            onClick={(e) => {
              e.stopPropagation();
              onSelectPin(ann, e);
            }}
            style={{
              left: `${ann.xPercent}%`,
              top: `${ann.yPercent}%`,
            }}
            className={`absolute z-30 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full font-mono text-[10px] font-bold shadow-md transition-transform hover:scale-110 ${pinColorClass} ${
              isActive ? "scale-115 ring-[3px] ring-purple-300" : ""
            }`}
          >
            {ann.status === "applying" ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : ann.status === "applied" ? (
              <Check className="h-3.5 w-3.5 stroke-[2.5]" />
            ) : ann.status === "error" ? (
              <AlertTriangle className="h-3 w-3" />
            ) : (
              num
            )}
          </button>
        );
      })}

      {cornerTag}
    </div>
  );
}

const INSERTABLE_EDIT_TOOLS = new Set<ToolId>([
  "stack",
  "grid",
  "text",
  "rect",
  "ellipse",
  "line",
  "arrow",
  "polygon",
  "star",
]);

function createEditToolNodeSpec(
  tool: ToolId
): Omit<SceneNode, "id" | "parentId" | "children"> | null {
  switch (tool) {
    case "stack":
      return {
        name: "Auto Layout Stack",
        type: "stack",
        sizing: { widthMode: "fill", heightMode: "hug", minHeight: 56 },
        positioning: { mode: "flow" },
        stack: {
          direction: "row",
          gap: "12px",
          paddingTop: "12px",
          paddingRight: "12px",
          paddingBottom: "12px",
          paddingLeft: "12px",
          align: "center",
          justify: "start",
          wrap: false,
        },
        styles: {
          background: "rgba(15, 23, 42, 0.03)",
          borderRadius: "8px",
          borderWidth: 1,
          borderColor: "var(--color-border)",
        },
      };
    case "grid":
      return {
        name: "CSS Grid",
        type: "grid",
        sizing: { widthMode: "fill", heightMode: "hug", minHeight: 72 },
        positioning: { mode: "flow" },
        grid: {
          columns: 2,
          gap: "16px",
          paddingTop: "12px",
          paddingRight: "12px",
          paddingBottom: "12px",
          paddingLeft: "12px",
          align: "stretch",
        },
        styles: {
          background: "rgba(15, 23, 42, 0.03)",
          borderRadius: "8px",
          borderWidth: 1,
          borderColor: "var(--color-border)",
        },
      };
    case "text":
      return {
        name: "Text",
        type: "text",
        sizing: { widthMode: "hug", heightMode: "hug" },
        positioning: { mode: "flow" },
        styles: { color: "var(--color-text)" },
        text: {
          content: "New text",
          style: { fontFamily: "Inter", fontSize: 15, fontWeight: 500 },
        },
      };
    case "rect":
      return {
        name: "Rectangle",
        type: "vector",
        sizing: { widthMode: "fixed", heightMode: "fixed", width: 96, height: 64 },
        positioning: { mode: "flow" },
        styles: {},
        vector: {
          shapeKind: "rect",
          viewBox: { width: 96, height: 64 },
          pathData: "M 10 1 H 86 A 9 9 0 0 1 95 10 V 54 A 9 9 0 0 1 86 63 H 10 A 9 9 0 0 1 1 54 V 10 A 9 9 0 0 1 10 1 Z",
          closed: true,
          fill: "var(--color-accent)",
          stroke: "none",
          strokeWidth: 0,
        },
      };
    case "ellipse":
      return {
        name: "Ellipse",
        type: "vector",
        sizing: { widthMode: "fixed", heightMode: "fixed", width: 64, height: 64 },
        positioning: { mode: "flow" },
        styles: {},
        vector: {
          shapeKind: "ellipse",
          viewBox: { width: 64, height: 64 },
          pathData: "M 32 1 A 31 31 0 1 0 32 63 A 31 31 0 1 0 32 1 Z",
          closed: true,
          fill: "var(--color-accent)",
          stroke: "none",
          strokeWidth: 0,
        },
      };
    case "line":
    case "arrow":
      return {
        name: tool === "arrow" ? "Arrow" : "Line",
        type: "vector",
        sizing: { widthMode: "fixed", heightMode: "fixed", width: 24, height: 24 },
        positioning: { mode: "flow" },
        styles: {},
        vector: {
          shapeKind: tool,
          viewBox: { width: 24, height: 24 },
          pathData:
            tool === "arrow"
              ? "M 5 12 H 19 M 13 6 L 19 12 L 13 18"
              : "M 2 12 H 22",
          fill: "none",
          stroke: "var(--color-text)",
          strokeWidth: 2,
          strokeLinecap: "round",
          strokeLinejoin: "round",
        },
      };
    case "polygon":
    case "star":
      return {
        name: tool === "star" ? "Star" : "Polygon",
        type: "vector",
        sizing: { widthMode: "fixed", heightMode: "fixed", width: 48, height: 48 },
        positioning: { mode: "flow" },
        styles: {},
        vector: {
          shapeKind: tool,
          viewBox: { width: 48, height: 48 },
          pathData:
            tool === "star"
              ? "M 24 4 L 29.8 16.2 L 43.2 18.1 L 33.6 27.4 L 35.9 40.8 L 24 34.4 L 12.1 40.8 L 14.4 27.4 L 4.8 18.1 L 18.2 16.2 Z"
              : "M 24 4 L 42 15 L 42 33 L 24 44 L 6 33 L 6 15 Z",
          closed: true,
          fill: "var(--color-accent)",
          stroke: "none",
          strokeWidth: 0,
        },
      };
    default:
      return null;
  }
}

export function ComponentsSpace() {
  const doc = useStudioStore((s) => s.doc);
  const past = useStudioStore((s) => s.past);
  const activeComponentId = useStudioStore((s) => s.activeComponentId);
  const activeTool = useStudioStore((s) => s.activeTool);
  const selectedNodeIds = useStudioStore((s) => s.selectedNodeIds);
  const activeInteractiveState = useStudioStore((s) => s.activeInteractiveState);
  const previewFontFamily = useStudioStore((s) => s.previewFontFamily);
  const previewTypographyTokenId = useStudioStore((s) => s.previewTypographyTokenId);
  const annotations = useStudioStore((s) => s.annotations);
  const isApplyingAnnotations = useStudioStore((s) => s.isApplyingAnnotations);

  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const setSelectedNodeIds = useStudioStore((s) => s.setSelectedNodeIds);
  const setActiveSpace = useStudioStore((s) => s.setActiveSpace);
  const setActiveInteractiveState = useStudioStore((s) => s.setActiveInteractiveState);
  const renameComponent = useStudioStore((s) => s.renameComponent);
  const addComponentVariant = useStudioStore((s) => s.addComponentVariant);
  const addNode = useStudioStore((s) => s.addNode);
  const instantiateComponent = useStudioStore((s) => s.instantiateComponent);
  const addAnnotation = useStudioStore((s) => s.addAnnotation);
  const updateAnnotationInstruction = useStudioStore((s) => s.updateAnnotationInstruction);
  const removeAnnotation = useStudioStore((s) => s.removeAnnotation);
  const clearAnnotations = useStudioStore((s) => s.clearAnnotations);
  const setAnnotationStatus = useStudioStore((s) => s.setAnnotationStatus);
  const setIsApplyingAnnotations = useStudioStore((s) => s.setIsApplyingAnnotations);
  const applyDirectNodePatches = useStudioStore((s) => s.applyDirectNodePatches);
  const undo = useStudioStore((s) => s.undo);
  const commitHistory = useStudioStore((s) => s.commitHistory);
  const persistNow = useStudioStore((s) => s.persistNow);
  const showToast = useStudioStore((s) => s.showToast);

  // Synced directly to the global TopBar activeTool!
  // Default ("select") lets you click & dial in Right Inspector; "comment" (C) drops Agent Feedback pins!
  const interactionMode: EditInteractionMode =
    activeTool === "comment" ? "annotate" : "select";
  const setInteractionMode = useCallback(
    (mode: EditInteractionMode) => {
      setActiveTool(mode === "annotate" ? "comment" : "select");
      if (mode === "select") setDraftTarget(null);
    },
    [setActiveTool]
  );
  const [draftTarget, setDraftTarget] = useState<DraftAnnotationTarget | null>(null);
  const [draftInstruction, setDraftInstruction] = useState("");
  const [activePinDetail, setActivePinDetail] = useState<ActivePinDetail | null>(null);
  const [editingPinText, setEditingPinText] = useState("");
  const [queueDrawerOpen, setQueueDrawerOpen] = useState(false);

  const [addingVariant, setAddingVariant] = useState(false);
  const [newVariantName, setNewVariantName] = useState("");
  const [targetAxisName, setTargetAxisName] = useState<string>("");
  const [isRenamingComp, setIsRenamingComp] = useState(false);
  const [renameCompDraft, setRenameCompDraft] = useState("");
  const [insertMenuOpen, setInsertMenuOpen] = useState(false);

  const composerTextareaRef = useRef<HTMLTextAreaElement>(null);

  const componentList = useMemo(() => Object.values(doc.components), [doc.components]);

  const activeComponent: ComponentDefinition | null = useMemo(() => {
    if (activeComponentId && doc.components[activeComponentId]) {
      return doc.components[activeComponentId];
    }
    return componentList[0] ?? null;
  }, [activeComponentId, doc.components, componentList]);

  useEffect(() => {
    const fams = new Set(doc.tokens.typography.map((t) => t.fontFamily));
    for (const node of Object.values(doc.nodes)) {
      if (node.text?.style.fontFamily) fams.add(node.text.style.fontFamily);
    }
    ensureGoogleFontsLoaded(Array.from(fams));
  }, [doc.tokens.typography, doc.nodes]);

  useEffect(() => {
    setIsRenamingComp(false);
    setRenameCompDraft(activeComponent?.name ?? "");
  }, [activeComponent?.id, activeComponent?.name]);

  useEffect(() => {
    if (activeComponent?.variantAxes[0]) {
      setTargetAxisName(activeComponent.variantAxes[0].name);
    }
    setDraftTarget(null);
    setDraftInstruction("");
    setActivePinDetail(null);
    setQueueDrawerOpen(false);
  }, [activeComponent?.id, activeComponent?.variantAxes]);

  // Close popovers on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDraftTarget(null);
        setActivePinDetail(null);
        setQueueDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Auto-focus composer textarea whenever a new draft target opens
  useEffect(() => {
    if (draftTarget) {
      requestAnimationFrame(() => {
        composerTextareaRef.current?.focus();
      });
    }
  }, [draftTarget]);

  const componentAnnotations = useMemo(() => {
    if (!activeComponent) return [];
    return annotations.filter((a) => a.componentId === activeComponent.id);
  }, [annotations, activeComponent]);

  const pinNumberById = useMemo(() => {
    const map = new Map<string, number>();
    componentAnnotations.forEach((ann, idx) => {
      map.set(ann.id, idx + 1);
    });
    return map;
  }, [componentAnnotations]);

  const queuedAnnotations = useMemo(
    () => componentAnnotations.filter((a) => a.status === "queued"),
    [componentAnnotations]
  );

  const appliedAnnotations = useMemo(
    () => componentAnnotations.filter((a) => a.status === "applied"),
    [componentAnnotations]
  );

  const errorAnnotations = useMemo(
    () => componentAnnotations.filter((a) => a.status === "error"),
    [componentAnnotations]
  );

  const activePinAnnotation = useMemo(() => {
    if (!activePinDetail) return null;
    return (
      componentAnnotations.find((a) => a.id === activePinDetail.annotationId) ?? null
    );
  }, [activePinDetail, componentAnnotations]);

  const activeInstanceCount = useMemo(() => {
    if (!activeComponent) return 0;
    return getAllComponentInstances(doc, activeComponent.id).length;
  }, [doc, activeComponent]);

  const compiledCss = useMemo(() => {
    const vars = compileTokensToCssVariables(doc.tokens, ".studio-doc-root");
    const states = compileInteractiveStateCss(doc.nodes, ".studio-doc-root");
    return `${vars}\n\n${states}`;
  }, [doc.tokens, doc.nodes]);

  const applyAnnotationsBatch = useCallback(
    async (targetAnnotations: ComponentAnnotation[]) => {
      if (!activeComponent || targetAnnotations.length === 0) return;

      setIsApplyingAnnotations(true);
      for (const ann of targetAnnotations) {
        setAnnotationStatus(ann.id, "applying");
      }

      try {
        const latestState = useStudioStore.getState();
        const latestComp =
          latestState.doc.components[activeComponent.id] ?? activeComponent;
        const subtreeNodes = collectComponentSubtreeNodes(
          latestComp,
          latestState.doc.nodes
        );

        const res = await fetch("/api/ai/edit-component", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            componentId: latestComp.id,
            componentName: latestComp.name,
            subtreeNodes,
            annotations: targetAnnotations.map((a) => ({
              id: a.id,
              targetNodeId: a.targetNodeId,
              targetNodeName: a.targetNodeName,
              instruction: a.instruction,
            })),
            tokens: latestState.doc.tokens,
            componentCatalog: buildComponentCatalog(
              latestState.doc.components,
              latestState.doc.nodes
            ),
            components: latestState.doc.components,
            aiSettings: latestState.aiSettings,
          }),
        });

        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errBody.error || `HTTP ${res.status}`);
        }

        const data = (await res.json()) as AnnotationApplyResult;

        if (data.patches && data.patches.length > 0) {
          const appliedSummaries = (data.results ?? [])
            .filter((r) => r.status === "applied" && r.summary)
            .map((r) => r.summary);
          const toastMsg =
            appliedSummaries.length === 1
              ? `Applied: ${appliedSummaries[0]}`
              : `Applied ${targetAnnotations.length} edits via ${
                  data.provider || "Direct Patch Engine"
                }`;
          applyDirectNodePatches(data.patches, toastMsg);
        }

        const resultById = new Map(
          (data.results ?? []).map((r) => [r.annotationId, r])
        );
        let errorCount = 0;

        for (const ann of targetAnnotations) {
          const r = resultById.get(ann.id);
          if (r) {
            setAnnotationStatus(ann.id, r.status, r.summary);
            if (r.status === "error") errorCount++;
          } else if (data.patches && data.patches.length > 0) {
            setAnnotationStatus(ann.id, "applied", `Updated ${ann.targetNodeName}`);
          } else {
            setAnnotationStatus(ann.id, "error", "No matching changes produced");
            errorCount++;
          }
        }

        if (errorCount > 0 && (!data.patches || data.patches.length === 0)) {
          showToast(
            errorCount === 1
              ? "Edit needs attention — click the amber pin for details"
              : `${errorCount} annotations need attention`
          );
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Failed to apply annotation";
        for (const ann of targetAnnotations) {
          setAnnotationStatus(ann.id, "error", msg);
        }
        showToast(`Edit failed: ${msg}`);
      } finally {
        setIsApplyingAnnotations(false);
      }
    },
    [
      activeComponent,
      applyDirectNodePatches,
      setAnnotationStatus,
      setIsApplyingAnnotations,
      showToast,
    ]
  );

  const handleOpenDraft = useCallback((draft: DraftAnnotationTarget) => {
    setActivePinDetail(null);
    setDraftTarget(draft);
    setDraftInstruction("");
  }, []);

  const handleSelectPin = useCallback(
    (ann: ComponentAnnotation, e: React.MouseEvent) => {
      setDraftTarget(null);
      setSelectedNodeIds([ann.targetNodeId]);
      setEditingPinText(ann.instruction);
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      setActivePinDetail({
        annotationId: ann.id,
        anchorClientX: rect.left + rect.width / 2,
        anchorClientY: rect.top + rect.height / 2,
      });
    },
    [setSelectedNodeIds]
  );

  const handleQueueDraftPin = useCallback(() => {
    if (!draftTarget) return;
    const clean = draftInstruction.trim();
    if (!clean) return;

    addAnnotation({
      componentId: draftTarget.componentId,
      variantKey: draftTarget.variantKey,
      targetNodeId: draftTarget.targetNodeId,
      targetNodeName: draftTarget.targetNodeName,
      targetNodeType: draftTarget.targetNodeType,
      xPercent: draftTarget.xPercent,
      yPercent: draftTarget.yPercent,
      instruction: clean,
    });

    setDraftTarget(null);
    setDraftInstruction("");
    showToast(`Pinned edit on "${draftTarget.targetNodeName}"`);
  }, [addAnnotation, draftInstruction, draftTarget, showToast]);

  const handleApplyDraftNow = useCallback(() => {
    if (!draftTarget || isApplyingAnnotations) return;
    const clean = draftInstruction.trim();
    if (!clean) return;

    const created = addAnnotation({
      componentId: draftTarget.componentId,
      variantKey: draftTarget.variantKey,
      targetNodeId: draftTarget.targetNodeId,
      targetNodeName: draftTarget.targetNodeName,
      targetNodeType: draftTarget.targetNodeType,
      xPercent: draftTarget.xPercent,
      yPercent: draftTarget.yPercent,
      instruction: clean,
    });

    setDraftTarget(null);
    setDraftInstruction("");
    void applyAnnotationsBatch([created]);
  }, [
    addAnnotation,
    applyAnnotationsBatch,
    draftInstruction,
    draftTarget,
    isApplyingAnnotations,
  ]);

  const handleQuickChipClick = (chip: QuickChip) => {
    setDraftInstruction((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return chip.instruction;
      return `${trimmed}, ${chip.instruction.toLowerCase()}`;
    });
    composerTextareaRef.current?.focus();
  };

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
        content: "Click any layer to annotate directly or dial CSS properties.",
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
          defaultValue:
            "Click any layer to annotate directly or dial CSS properties.",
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

  const axisRow = activeComponent?.variantAxes[0] ?? null;
  const axisCol = activeComponent?.variantAxes[1] ?? null;

  const draftPopoverPos = draftTarget
    ? computePopoverPosition(
        draftTarget.anchorClientX,
        draftTarget.anchorClientY,
        304,
        255
      )
    : null;

  const pinDetailPos =
    activePinDetail && activePinAnnotation
      ? computePopoverPosition(
          activePinDetail.anchorClientX,
          activePinDetail.anchorClientY,
          286,
          210
        )
      : null;

  const quickChips = draftTarget
    ? getQuickChipsForNodeType(draftTarget.targetNodeType)
    : [];

  const handleSelectOrInsertNode = useCallback(
    (nodeId: string) => {
      if (INSERTABLE_EDIT_TOOLS.has(activeTool)) {
        const spec = createEditToolNodeSpec(activeTool);
        if (spec) {
          const clicked = doc.nodes[nodeId];
          const targetParentId =
            clicked && (clicked.type === "stack" || clicked.type === "grid")
              ? clicked.id
              : clicked?.parentId ?? nodeId;
          const newId = addNode(targetParentId, spec);
          if (newId) {
            setSelectedNodeIds([newId]);
            showToast(`Added ${spec.name} inside component`);
          }
          setActiveTool("select");
          return;
        }
      }
      setSelectedNodeIds([nodeId]);
    },
    [activeTool, doc.nodes, addNode, setSelectedNodeIds, setActiveTool, showToast]
  );

  return (
    <div className="flex h-full flex-1 flex-col overflow-hidden bg-[#ECEAF4] text-slate-900">
      <style dangerouslySetInnerHTML={{ __html: compiledCss }} />

      {/* ── MAIN STAGE: DIRECT COMPONENT EDIT STUDIO + LIVE VARIANT MATRIX ── */}
      <div className="relative flex flex-1 flex-col overflow-hidden">
        {!activeComponent ? (
          <div
            className="flex flex-1 flex-col items-center justify-center overflow-auto p-10 text-center"
            style={{
              backgroundColor: "#ECEAF4",
              backgroundImage:
                "radial-gradient(rgba(126, 34, 206, 0.13) 1px, transparent 1px)",
              backgroundSize: "20px 20px",
            }}
          >
            <div className="max-w-md rounded-2xl border border-purple-500/20 bg-white/95 p-8 shadow-xl backdrop-blur">
              <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-purple-200 bg-purple-50 shadow-xs">
                <Component className="h-6 w-6 text-purple-600" />
              </div>
              <h2 className="text-[15px] font-semibold tracking-tight text-slate-900">
                No Components Yet
              </h2>
              <p className="mt-1.5 text-[12px] leading-relaxed text-slate-600">
                Generate a reusable HTML/CSS component with AI, then click any element
                directly on the live canvas to refine typography, colors, and spacing in
                place.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveSpace("build-component")}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2 text-[12px] font-semibold text-white shadow-sm transition-colors hover:bg-purple-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Build Your First Component
                </button>
                <button
                  type="button"
                  onClick={handleCreateNewComponent}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-900/12 bg-white px-3.5 py-2 text-[12px] font-medium text-slate-700 transition-colors hover:border-purple-300 hover:bg-purple-50 hover:text-purple-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Start Blank
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Top Toolbar for Active Component */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-500/15 bg-white/95 px-5 py-2.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {isRenamingComp ? (
                    <input
                      type="text"
                      autoFocus
                      value={renameCompDraft}
                      onChange={(e) => setRenameCompDraft(e.target.value)}
                      onBlur={() => {
                        const clean = renameCompDraft.trim();
                        if (clean && clean !== activeComponent.name) {
                          renameComponent(activeComponent.id, clean);
                        }
                        setIsRenamingComp(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          const clean = renameCompDraft.trim();
                          if (clean && clean !== activeComponent.name) {
                            renameComponent(activeComponent.id, clean);
                          }
                          setIsRenamingComp(false);
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          setRenameCompDraft(activeComponent.name);
                          setIsRenamingComp(false);
                        }
                      }}
                      aria-label="Rename component"
                      className="h-7 min-w-[180px] rounded-md border border-purple-400 bg-white px-2 text-[13px] font-semibold tracking-tight text-slate-900 shadow-2xs outline-none ring-2 ring-purple-500/20"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setRenameCompDraft(activeComponent.name);
                        setIsRenamingComp(true);
                      }}
                      title="Click to rename component"
                      className="group/rename inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 -ml-1.5 text-[13px] font-semibold tracking-tight text-slate-900 transition-colors hover:bg-purple-50 hover:text-purple-900"
                    >
                      <span>{activeComponent.name}</span>
                      <Pencil className="h-3 w-3 text-slate-400 opacity-60 transition-opacity group-hover/rename:text-purple-600 group-hover/rename:opacity-100" />
                    </button>
                  )}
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
                {/* Annotate | Select Mode Toggle */}
                <div className="flex items-center gap-0.5 rounded-lg border border-purple-200/80 bg-[#F4F5F8] p-0.5">
                  <button
                    type="button"
                    onClick={() => setInteractionMode("annotate")}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all ${
                      interactionMode === "annotate"
                        ? "bg-purple-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Crosshair className="h-3 w-3" />
                    Annotate
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInteractionMode("select");
                      setDraftTarget(null);
                    }}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all ${
                      interactionMode === "select"
                        ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-900/10"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <MousePointer2 className="h-3 w-3" />
                    Select
                  </button>
                </div>

                {/* Interactive State Preview Switcher */}
                <div className="flex items-center gap-0.5 rounded-lg border border-slate-900/10 bg-[#F4F5F8] p-0.5">
                  {PREVIEW_STATES.map((st) => {
                    const active = activeInteractiveState === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setActiveInteractiveState(st.id)}
                        className={`cursor-pointer rounded-md px-2 py-1 font-mono text-[10px] font-semibold transition-colors ${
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

                {/* + Insert Element / Reusable Component into Selected Container */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setInsertMenuOpen((v) => !v)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-900/12 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-purple-300 hover:bg-purple-50 hover:text-purple-800"
                    title="Insert a Button, Text, Stack, or Reusable Component into the selected layer"
                  >
                    <Plus className="h-3.5 w-3.5 text-purple-600" />
                    Insert
                  </button>
                  {insertMenuOpen && (
                    <div
                      className="absolute right-0 top-full z-40 mt-1.5 w-56 rounded-xl border border-slate-900/12 bg-white p-2 shadow-xl"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="px-2 py-1 text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
                        Insert Element
                      </div>
                      <div className="grid grid-cols-3 gap-1 px-1 pb-2">
                        {(
                          [
                            { label: "Button", kind: "button" },
                            { label: "Text", kind: "text" },
                            { label: "Stack", kind: "stack" },
                          ] as const
                        ).map((item) => (
                          <button
                            key={item.kind}
                            type="button"
                            onClick={() => {
                              const compRoot = getComponentVariantRootId(
                                activeComponent,
                                activeComponent.defaultVariant
                              );
                              const sel = selectedNodeIds[0]
                                ? doc.nodes[selectedNodeIds[0]]
                                : null;
                              const parentId =
                                sel && (sel.type === "stack" || sel.type === "grid")
                                  ? sel.id
                                  : sel?.parentId ?? compRoot;
                              if (parentId) {
                                if (item.kind === "button") {
                                  const btnId = addNode(parentId, {
                                    name: "Button",
                                    type: "stack",
                                    sizing: { widthMode: "hug", heightMode: "hug" },
                                    positioning: { mode: "flow" },
                                    stack: {
                                      direction: "row",
                                      gap: "8px",
                                      paddingTop: "10px",
                                      paddingRight: "18px",
                                      paddingBottom: "10px",
                                      paddingLeft: "18px",
                                      align: "center",
                                      justify: "center",
                                      wrap: false,
                                    },
                                    styles: {
                                      background: "var(--color-accent)",
                                      borderRadius: "var(--radius-sm)",
                                      cursor: "pointer",
                                    },
                                    stateStyles: {
                                      hover: { opacity: 0.92, boxShadow: "var(--shadow-sm)" },
                                    },
                                  });
                                  if (btnId) {
                                    addNode(btnId, {
                                      name: "Label",
                                      type: "text",
                                      sizing: { widthMode: "hug", heightMode: "hug" },
                                      positioning: { mode: "flow" },
                                      styles: { color: "#FFFFFF" },
                                      text: {
                                        content: "Get Started",
                                        style: {
                                          fontFamily:
                                            doc.tokens.typography[0]?.fontFamily || "Inter",
                                          fontSize: 13,
                                          fontWeight: 600,
                                        },
                                      },
                                    });
                                    setSelectedNodeIds([btnId]);
                                    showToast("Inserted Button into selected layer");
                                  }
                                } else {
                                  const spec = createEditToolNodeSpec(item.kind);
                                  if (spec) {
                                    const newId = addNode(parentId, spec);
                                    if (newId) setSelectedNodeIds([newId]);
                                    showToast(`Inserted ${spec.name}`);
                                  }
                                }
                              }
                              setInsertMenuOpen(false);
                            }}
                            className="cursor-pointer rounded-md border border-slate-900/10 bg-[#F7F8FA] px-2 py-1.5 text-[10.5px] font-medium text-slate-700 hover:border-purple-300 hover:bg-purple-50 hover:text-purple-800"
                          >
                            + {item.label}
                          </button>
                        ))}
                      </div>
                      {componentList.filter((c) => c.id !== activeComponent.id).length > 0 && (
                        <>
                          <div className="border-t border-slate-900/8 px-2 pt-2 pb-1 text-[9.5px] font-semibold uppercase tracking-wider text-purple-600">
                            Reusable Components
                          </div>
                          <div className="max-h-44 space-y-0.5 overflow-y-auto px-1">
                            {componentList
                              .filter((c) => c.id !== activeComponent.id)
                              .map((comp) => (
                                <button
                                  key={comp.id}
                                  type="button"
                                  onClick={() => {
                                    instantiateComponent(comp.id);
                                    setInsertMenuOpen(false);
                                  }}
                                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11px] font-medium text-slate-700 hover:bg-purple-50 hover:text-purple-900"
                                >
                                  <Component className="h-3 w-3 shrink-0 text-purple-600" />
                                  <span className="truncate">{comp.name}</span>
                                </button>
                              ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* + Add Variant */}
                <button
                  type="button"
                  onClick={() => setAddingVariant((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-[11px] font-semibold text-purple-700 transition-colors hover:bg-purple-100"
                >
                  <Plus className="h-3.5 w-3.5 text-purple-600" />
                  Add Variant
                </button>

                {/* Add Component to Active Page */}
                <button
                  type="button"
                  onClick={handleInsertOnPage}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add to Page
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
                  className="h-7 cursor-pointer rounded-md bg-purple-600 px-3 text-[11px] font-semibold text-white shadow-xs hover:bg-purple-700"
                >
                  Create Variant
                </button>
                <button
                  type="button"
                  onClick={() => setAddingVariant(false)}
                  className="h-7 cursor-pointer rounded-md border border-slate-900/10 bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:bg-[#F4F5F8] hover:text-slate-900"
                >
                  Cancel
                </button>
              </div>
            )}

            {/* Live Variant Matrix Canvas (Full Width, Lavender-Gray Studio Mat) */}
            <div
              className="flex-1 overflow-auto p-4 pb-28 xl:p-7 xl:pb-28"
              style={{
                backgroundColor: "#ECEAF4",
                backgroundImage:
                  "radial-gradient(rgba(126, 34, 206, 0.13) 1px, transparent 1px)",
                backgroundSize: "20px 20px",
              }}
              onClick={() => {
                setActivePinDetail(null);
              }}
            >
              <div className="studio-doc-root mx-auto max-w-[1200px] space-y-4">
                {/* 2-AXIS MATRIX (e.g. Button: Variant x Size) */}
                {axisRow && axisCol ? (
                  <div className="overflow-x-auto rounded-2xl border border-purple-500/25 bg-white p-4 shadow-lg xl:p-6">
                    <div
                      className="grid gap-3"
                      style={{
                        gridTemplateColumns: `84px repeat(${axisCol.options.length}, minmax(132px, 1fr))`,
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
                            const key = serializeVariantKey(
                              selection,
                              activeComponent
                            );
                            const rootId = activeComponent.variants[key];
                            const isTileSelected =
                              Boolean(rootId) && selectedNodeIds.includes(rootId);
                            const variantPins = componentAnnotations.filter(
                              (a) => a.variantKey === key
                            );

                            return (
                              <VariantPreviewSurface
                                key={`${rowOpt}-${colOpt}`}
                                componentId={activeComponent.id}
                                variantKey={key}
                                rootId={rootId}
                                doc={doc}
                                parentDirection={null}
                                selectedNodeIds={selectedNodeIds}
                                forcedState={activeInteractiveState}
                                previewFontFamily={previewFontFamily}
                                previewTypographyTokenId={previewTypographyTokenId}
                                interactionMode={interactionMode}
                                variantAnnotations={variantPins}
                                pinNumberById={pinNumberById}
                                draftTarget={draftTarget}
                                activePinId={activePinDetail?.annotationId ?? null}
                                onSelectNode={handleSelectOrInsertNode}
                                onOpenDraft={handleOpenDraft}
                                onSelectPin={handleSelectPin}
                                emptyLabel="Fallback variant"
                                className={`group flex min-h-[124px] flex-col items-center justify-center rounded-xl border p-5 transition-all ${
                                  isTileSelected
                                    ? "border-purple-500 bg-purple-50/60 shadow-[0_0_0_1px_rgba(147,51,234,0.3)]"
                                    : "border-slate-900/10 bg-[#F7F8FA] hover:border-purple-300 hover:bg-purple-50/25"
                                }`}
                                cornerTag={
                                  <span className="pointer-events-none absolute bottom-2 right-2.5 font-mono text-[9px] text-slate-400 opacity-0 transition-opacity group-hover:opacity-100">
                                    {rowOpt} / {colOpt}
                                  </span>
                                }
                              />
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
                            const isFillWidth =
                              rootNode?.sizing.widthMode === "fill";
                            const displayLabel = variantKey
                              .split("|")
                              .map((seg) => seg.split("=")[1] ?? seg)
                              .join(" · ");
                            const variantPins = componentAnnotations.filter(
                              (a) => a.variantKey === variantKey
                            );

                            return (
                              <div
                                key={variantKey}
                                className={`flex flex-col overflow-hidden rounded-xl border transition-all ${
                                  isTileSelected
                                    ? "border-purple-500 bg-purple-50/60 shadow-[0_0_0_1px_rgba(147,51,234,0.35)]"
                                    : "border-slate-900/10 bg-[#F7F8FA] hover:border-purple-300"
                                }`}
                              >
                                <div className="flex items-center justify-between border-b border-slate-900/8 bg-white px-3.5 py-2">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-[10px] font-semibold text-purple-700">
                                      {displayLabel}
                                    </span>
                                    {variantPins.length > 0 && (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-1.5 py-0.5 font-mono text-[9px] font-semibold tabular-nums text-purple-700 ring-1 ring-purple-200">
                                        <Pin className="h-2.5 w-2.5" />
                                        {variantPins.length}
                                      </span>
                                    )}
                                  </div>
                                  <span className="font-mono text-[9px] text-slate-400">
                                    {variantKey}
                                  </span>
                                </div>

                                <VariantPreviewSurface
                                  componentId={activeComponent.id}
                                  variantKey={variantKey}
                                  rootId={rootId}
                                  doc={doc}
                                  parentDirection="col"
                                  selectedNodeIds={selectedNodeIds}
                                  forcedState={activeInteractiveState}
                                  previewFontFamily={previewFontFamily}
                                  previewTypographyTokenId={previewTypographyTokenId}
                                  interactionMode={interactionMode}
                                  variantAnnotations={variantPins}
                                  pinNumberById={pinNumberById}
                                  draftTarget={draftTarget}
                                  activePinId={activePinDetail?.annotationId ?? null}
                                  onSelectNode={handleSelectOrInsertNode}
                                  onOpenDraft={handleOpenDraft}
                                  onSelectPin={handleSelectPin}
                                  className={`flex flex-1 overflow-x-auto p-6 ${
                                    isFillWidth
                                      ? "flex-col items-stretch justify-start"
                                      : "items-center justify-center"
                                  }`}
                                  innerWrapperClassName={
                                    isFillWidth ? "w-full min-w-0" : ""
                                  }
                                />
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
                      Exposed Instance Props &amp; Slots (
                      {activeComponent.props.length})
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

            {/* ── FLOATING BOTTOM-CENTER AGENTATION ACTION BAR ── */}
            <div className="pointer-events-none absolute inset-x-0 bottom-5 z-40 flex flex-col items-center px-4">
              {/* Expandable Queued Annotations Preview Drawer */}
              {queueDrawerOpen && queuedAnnotations.length > 0 && (
                <div className="pointer-events-auto mb-2 w-full max-w-[460px] rounded-2xl border border-purple-200 bg-white/98 p-3 shadow-2xl backdrop-blur-xl">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-900">
                      Queued Annotations ({queuedAnnotations.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setQueueDrawerOpen(false)}
                      className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="max-h-[180px] space-y-1.5 overflow-y-auto pr-0.5">
                    {queuedAnnotations.map((ann) => {
                      const num = pinNumberById.get(ann.id) ?? 1;
                      return (
                        <div
                          key={ann.id}
                          onClick={() => setSelectedNodeIds([ann.targetNodeId])}
                          className="flex cursor-pointer items-start justify-between gap-2 rounded-lg border border-slate-900/8 bg-[#F8F9FB] px-2.5 py-1.5 transition-colors hover:border-purple-300 hover:bg-purple-50/40"
                        >
                          <div className="flex min-w-0 items-start gap-2">
                            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-purple-600 font-mono text-[9px] font-bold text-white">
                              {num}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-mono text-[10px] font-semibold text-purple-700">
                                {ann.targetNodeName} ({ann.targetNodeType})
                              </div>
                              <div className="truncate text-[11px] text-slate-700">
                                {ann.instruction}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeAnnotation(ann.id);
                            }}
                            title="Remove pin"
                            className="shrink-0 cursor-pointer rounded p-1 text-slate-400 hover:bg-white hover:text-rose-600"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Primary Floating Bar */}
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 rounded-2xl border border-slate-900/12 bg-white/95 px-4 py-2.5 shadow-2xl backdrop-blur-xl">
                {queuedAnnotations.length > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setQueueDrawerOpen((v) => !v)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-2.5 py-1 text-[11px] font-semibold text-purple-800 transition-colors hover:bg-purple-100"
                    >
                      <span className="inline-block h-2 w-2 rounded-full bg-purple-600" />
                      <span className="tabular-nums">
                        {queuedAnnotations.length} queued
                      </span>
                      {queueDrawerOpen ? (
                        <ChevronDown className="h-3 w-3 text-purple-600" />
                      ) : (
                        <ChevronUp className="h-3 w-3 text-purple-600" />
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isApplyingAnnotations}
                      onClick={() => {
                        setQueueDrawerOpen(false);
                        void applyAnnotationsBatch(queuedAnnotations);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-purple-600 px-3.5 py-1.5 text-[11.5px] font-semibold text-white shadow-sm transition-colors hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isApplyingAnnotations ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      {isApplyingAnnotations
                        ? "Applying…"
                        : `Apply ${queuedAnnotations.length} Annotation${
                            queuedAnnotations.length === 1 ? "" : "s"
                          }`}
                    </button>

                    <button
                      type="button"
                      disabled={isApplyingAnnotations}
                      onClick={() => {
                        setQueueDrawerOpen(false);
                        clearAnnotations(activeComponent.id, false);
                      }}
                      className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                    >
                      Clear
                    </button>

                    {past.length > 0 && (
                      <>
                        <div className="h-4 w-[1px] bg-slate-900/10" />
                        <button
                          type="button"
                          onClick={undo}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-900/10 bg-[#F7F8FA] px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100"
                        >
                          <Undo2 className="h-3 w-3" />
                          Undo (⌘Z)
                        </button>
                      </>
                    )}
                  </>
                ) : appliedAnnotations.length > 0 || errorAnnotations.length > 0 ? (
                  <>
                    {appliedAnnotations.length > 0 && (
                      <div className="inline-flex items-center gap-2 text-[11.5px] font-medium text-slate-800">
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                          <Check className="h-3 w-3 stroke-[2.5]" />
                        </span>
                        <span>
                          <strong className="font-semibold text-emerald-700 tabular-nums">
                            {appliedAnnotations.length} applied
                          </strong>
                          {appliedAnnotations[appliedAnnotations.length - 1]
                            ?.summary && (
                            <span className="ml-1.5 text-slate-500">
                              ·{" "}
                              {
                                appliedAnnotations[appliedAnnotations.length - 1]
                                  .summary
                              }
                            </span>
                          )}
                        </span>
                      </div>
                    )}

                    {errorAnnotations.length > 0 && (
                      <button
                        type="button"
                        disabled={isApplyingAnnotations}
                        onClick={() => void applyAnnotationsBatch(errorAnnotations)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 transition-colors hover:bg-amber-100"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Retry {errorAnnotations.length} Failed
                      </button>
                    )}

                    {appliedAnnotations.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setActivePinDetail(null);
                          clearAnnotations(activeComponent.id, true);
                        }}
                        className="cursor-pointer rounded-lg border border-slate-900/10 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-[#F4F5F8] hover:text-slate-900"
                      >
                        Clear Resolved
                      </button>
                    )}

                    {past.length > 0 && (
                      <button
                        type="button"
                        onClick={undo}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-900/10 bg-[#F7F8FA] px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100"
                      >
                        <Undo2 className="h-3 w-3" />
                        Undo (⌘Z)
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2 text-[11.5px] text-slate-700">
                      <span
                        className={`inline-block h-2 w-2 rounded-full ${
                          interactionMode === "annotate"
                            ? "bg-purple-600 shadow-[0_0_0_3px_rgba(147,51,234,0.18)]"
                            : INSERTABLE_EDIT_TOOLS.has(activeTool)
                              ? "bg-indigo-600 shadow-[0_0_0_3px_rgba(79,70,229,0.18)]"
                              : "bg-slate-400"
                        }`}
                      />
                      {interactionMode === "annotate" ? (
                        <span>
                          <strong className="font-semibold text-slate-900">
                            Feedback Pin Mode (C):
                          </strong>{" "}
                          click any element to leave an Agent edit pin
                        </span>
                      ) : INSERTABLE_EDIT_TOOLS.has(activeTool) ? (
                        <span>
                          <strong className="font-semibold text-slate-900">
                            Insert {activeTool}:
                          </strong>{" "}
                          click any container on the component to add it
                        </span>
                      ) : (
                        <span>
                          <strong className="font-semibold text-slate-900">
                            Select Mode (V):
                          </strong>{" "}
                          click any layer to adjust in the Right Sidebar
                        </span>
                      )}
                    </div>

                    {interactionMode === "select" && !INSERTABLE_EDIT_TOOLS.has(activeTool) && (
                      <button
                        type="button"
                        onClick={() => setInteractionMode("annotate")}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-purple-50 px-2.5 py-1 text-[11px] font-semibold text-purple-700 ring-1 ring-purple-200 transition-colors hover:bg-purple-100"
                      >
                        <Crosshair className="h-3 w-3" />
                        Feedback Pin (C)
                      </button>
                    )}

                    {past.length > 0 && (
                      <>
                        <div className="h-4 w-[1px] bg-slate-900/10" />
                        <button
                          type="button"
                          onClick={undo}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-900/10 bg-[#F7F8FA] px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100"
                        >
                          <Undo2 className="h-3 w-3" />
                          Undo (⌘Z)
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── CLICK-TO-ANNOTATE FLOATING POPOVER (Agentation Composer) ── */}
      {draftTarget && draftPopoverPos && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => {
              setDraftTarget(null);
              setDraftInstruction("");
            }}
          />
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              left: draftPopoverPos.left,
              top: draftPopoverPos.top,
            }}
            className="fixed z-50 w-[300px] rounded-xl border border-purple-300 bg-white p-3 shadow-2xl"
          >
            {/* Header */}
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-[10.5px] font-semibold text-purple-800">
                <Crosshair className="h-3 w-3 shrink-0 text-purple-600" />
                <span className="truncate">
                  Targeting: {draftTarget.targetNodeName} (
                  {draftTarget.targetNodeType})
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setDraftTarget(null);
                  setDraftInstruction("");
                }}
                aria-label="Close annotation popover"
                className="shrink-0 cursor-pointer rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Instruction Input */}
            <textarea
              ref={composerTextareaRef}
              autoFocus
              rows={3}
              value={draftInstruction}
              onChange={(e) => setDraftInstruction(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  setDraftTarget(null);
                  setDraftInstruction("");
                } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  handleQueueDraftPin();
                } else if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleApplyDraftNow();
                }
              }}
              placeholder="e.g. change the text to white, make it 48px bold, padding 24px…"
              className="w-full resize-none rounded-lg border border-slate-900/12 bg-[#F8F9FB] px-2.5 py-2 text-[12px] leading-snug text-slate-900 placeholder-slate-400 outline-none transition-colors focus:border-purple-500 focus:bg-white"
            />

            {/* Contextual 1-Click Quick Chips */}
            <div className="mt-2 flex flex-wrap gap-1">
              {quickChips.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => handleQuickChipClick(chip)}
                  className="cursor-pointer rounded-md border border-slate-900/10 bg-[#F7F8FA] px-2 py-0.5 text-[10.5px] font-medium text-slate-600 transition-colors hover:border-purple-300 hover:bg-purple-50 hover:text-purple-800"
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {/* Footer Actions */}
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-900/8 pt-2.5">
              <span className="font-mono text-[9.5px] text-slate-400">
                ↵ Apply · ⌘↵ Queue
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!draftInstruction.trim()}
                  onClick={handleQueueDraftPin}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1.5 text-[11px] font-semibold text-purple-700 transition-colors hover:bg-purple-100 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Pin className="h-3 w-3" />
                  Queue Pin
                </button>
                <button
                  type="button"
                  disabled={!draftInstruction.trim() || isApplyingAnnotations}
                  onClick={handleApplyDraftNow}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-purple-600 px-3 py-1.5 text-[11px] font-semibold text-white shadow-xs transition-colors hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {isApplyingAnnotations ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  Apply Now
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ── EXISTING PIN DETAIL POPOVER ── */}
      {activePinAnnotation && pinDetailPos && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setActivePinDetail(null)}
          />
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              left: pinDetailPos.left,
              top: pinDetailPos.top,
            }}
            className="fixed z-50 w-[284px] rounded-xl border border-slate-900/15 bg-white p-3 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold text-white ${
                    activePinAnnotation.status === "applied"
                      ? "bg-emerald-600"
                      : activePinAnnotation.status === "error"
                        ? "bg-amber-500"
                        : activePinAnnotation.status === "applying"
                          ? "bg-indigo-600"
                          : "bg-purple-600"
                  }`}
                >
                  {pinNumberById.get(activePinAnnotation.id) ?? 1}
                </span>
                <span className="truncate text-[11.5px] font-semibold text-slate-900">
                  {activePinAnnotation.targetNodeName}
                </span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] text-slate-500">
                  {activePinAnnotation.targetNodeType}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActivePinDetail(null)}
                className="shrink-0 cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-2">
              <textarea
                rows={3}
                value={editingPinText}
                onChange={(e) => setEditingPinText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setActivePinDetail(null);
                  } else if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    const cleaned = editingPinText.trim();
                    if (!cleaned || isApplyingAnnotations) return;
                    updateAnnotationInstruction(activePinAnnotation.id, cleaned);
                    const updated: ComponentAnnotation = {
                      ...activePinAnnotation,
                      instruction: cleaned,
                      status: "queued",
                      summary: undefined,
                    };
                    setActivePinDetail(null);
                    void applyAnnotationsBatch([updated]);
                  }
                }}
                placeholder="Edit your feedback instruction…"
                className="w-full resize-none rounded-lg border border-slate-900/12 bg-[#F8F9FB] px-2.5 py-2 text-[11.5px] leading-snug text-slate-900 outline-none transition-colors focus:border-purple-500 focus:bg-white"
              />
            </div>

            {activePinAnnotation.summary && (
              <div
                className={`mt-2 rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug ${
                  activePinAnnotation.status === "error"
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-emerald-200 bg-emerald-50 text-emerald-800"
                }`}
              >
                <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wide opacity-80">
                  {activePinAnnotation.status === "error" ? "Issue: " : "Applied: "}
                </span>
                {activePinAnnotation.summary}
              </div>
            )}

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-900/8 pt-2">
              <button
                type="button"
                onClick={() => {
                  removeAnnotation(activePinAnnotation.id);
                  setActivePinDetail(null);
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-rose-600 transition-colors hover:bg-rose-50"
              >
                <Trash2 className="h-3 w-3" />
                Delete
              </button>

              <div className="flex items-center gap-1.5">
                {editingPinText.trim() !== activePinAnnotation.instruction.trim() && (
                  <button
                    type="button"
                    disabled={!editingPinText.trim()}
                    onClick={() => {
                      const cleaned = editingPinText.trim();
                      if (!cleaned) return;
                      updateAnnotationInstruction(activePinAnnotation.id, cleaned);
                      setActivePinDetail(null);
                      showToast("Updated pinned feedback");
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2 py-1 text-[11px] font-semibold text-purple-700 hover:bg-purple-100 disabled:opacity-45"
                  >
                    Save
                  </button>
                )}
                <button
                  type="button"
                  disabled={!editingPinText.trim() || isApplyingAnnotations}
                  onClick={() => {
                    const cleaned = editingPinText.trim();
                    if (!cleaned) return;
                    if (cleaned !== activePinAnnotation.instruction.trim()) {
                      updateAnnotationInstruction(activePinAnnotation.id, cleaned);
                    }
                    const target: ComponentAnnotation = {
                      ...activePinAnnotation,
                      instruction: cleaned,
                      status: "queued",
                      summary: undefined,
                    };
                    setActivePinDetail(null);
                    void applyAnnotationsBatch([target]);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-purple-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs transition-colors hover:bg-purple-700 disabled:opacity-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  {editingPinText.trim() !== activePinAnnotation.instruction.trim()
                    ? "Update & Apply"
                    : activePinAnnotation.status === "applied"
                      ? "Re-apply"
                      : activePinAnnotation.status === "error"
                        ? "Retry"
                        : "Apply Now"}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
