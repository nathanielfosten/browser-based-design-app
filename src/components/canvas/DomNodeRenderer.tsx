"use client";

import React, { useEffect, useRef } from "react";
import { motion } from "motion/react";
import type {
  BreakpointKey,
  DesignDocument,
  InstanceSpec,
  InteractiveState,
  PageDefinition,
  SceneNode,
  ToolId,
} from "@/types/document";
import { useStudioStore } from "@/store/studio-store";
import { compileNodeToReactStyle } from "@/lib/css-compiler";
import { resolveNodeForBreakpoint } from "@/lib/breakpoint-resolver";
import {
  getComponentVariantRootId,
  resolveMasterNodeForInstance,
} from "@/lib/component-resolver";
import { resolveMotionProps } from "@/lib/motion-runtime";
import { InteractiveFxLayer } from "./InteractiveFxLayer";
import { PaperShaderLayer } from "./PaperShaderLayer";
import { VaulDrawerWidget } from "./VaulDrawerWidget";
import { EmblaCarouselWidget } from "./EmblaCarouselWidget";

export type CreationToolId =
  | "stack"
  | "grid"
  | "text"
  | "rect"
  | "ellipse"
  | "line"
  | "arrow"
  | "polygon"
  | "star";

const CREATION_TOOL_SET = new Set<string>([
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

export function isCreationTool(tool: ToolId): tool is CreationToolId {
  return CREATION_TOOL_SET.has(tool);
}

function buildRegularPolygonPath(sides: number, cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = (Math.PI * 2 * i) / sides - Math.PI / 2;
    const x = +(cx + Math.cos(angle) * r).toFixed(2);
    const y = +(cy + Math.sin(angle) * r).toFixed(2);
    pts.push(`${i === 0 ? "M" : "L"} ${x} ${y}`);
  }
  return `${pts.join(" ")} Z`;
}

function buildStarPath(
  points: number,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number
): string {
  const pts: string[] = [];
  const total = points * 2;
  for (let i = 0; i < total; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI * i) / points - Math.PI / 2;
    const x = +(cx + Math.cos(angle) * r).toFixed(2);
    const y = +(cy + Math.sin(angle) * r).toFixed(2);
    pts.push(`${i === 0 ? "M" : "L"} ${x} ${y}`);
  }
  return `${pts.join(" ")} Z`;
}

function createNodePresetForTool(
  tool: CreationToolId
): Omit<SceneNode, "id" | "parentId" | "children"> {
  switch (tool) {
    case "stack":
      return {
        name: "Auto Layout Stack",
        type: "stack",
        sizing: { widthMode: "fill", heightMode: "hug", minHeight: 112 },
        positioning: { mode: "flow" },
        stack: {
          direction: "col",
          gap: "var(--space-4)",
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
        },
      };
    case "grid":
      return {
        name: "CSS Grid",
        type: "grid",
        sizing: { widthMode: "fill", heightMode: "hug", minHeight: 140 },
        positioning: { mode: "flow" },
        grid: {
          columns: 2,
          gap: "var(--space-4)",
          paddingTop: "var(--space-4)",
          paddingRight: "var(--space-4)",
          paddingBottom: "var(--space-4)",
          paddingLeft: "var(--space-4)",
          align: "stretch",
        },
        styles: {
          background: "rgba(15, 23, 42, 0.02)",
          borderRadius: "var(--radius-md)",
          borderWidth: 1,
          borderColor: "var(--color-border)",
        },
      };
    case "text":
      return {
        name: "Text Block",
        type: "text",
        sizing: { widthMode: "hug", heightMode: "hug" },
        positioning: { mode: "flow" },
        styles: { color: "var(--color-text)" },
        text: {
          content: "Type something sharp",
          style: {
            typographyTokenId: "t-h2",
          },
        },
      };
    case "rect":
      return {
        name: "Rectangle",
        type: "vector",
        sizing: { widthMode: "fixed", heightMode: "fixed", width: 160, height: 100 },
        positioning: { mode: "flow" },
        styles: {},
        vector: {
          shapeKind: "rect",
          viewBox: { width: 160, height: 100 },
          pathData:
            "M 14 1 H 146 A 13 13 0 0 1 159 14 V 86 A 13 13 0 0 1 146 99 H 14 A 13 13 0 0 1 1 86 V 14 A 13 13 0 0 1 14 1 Z",
          closed: true,
          fill: "var(--color-accent)",
          stroke: "rgba(15, 23, 42, 0.14)",
          strokeWidth: 1.5,
          cornerRadius: 14,
        },
      };
    case "ellipse":
      return {
        name: "Ellipse",
        type: "vector",
        sizing: { widthMode: "fixed", heightMode: "fixed", width: 112, height: 112 },
        positioning: { mode: "flow" },
        styles: {},
        vector: {
          shapeKind: "ellipse",
          viewBox: { width: 112, height: 112 },
          pathData:
            "M 56 2 A 54 54 0 1 0 56 110 A 54 54 0 1 0 56 2 Z",
          closed: true,
          fill: "var(--color-accent)",
          stroke: "rgba(15, 23, 42, 0.14)",
          strokeWidth: 1.5,
        },
      };
    case "line":
      return {
        name: "Divider Line",
        type: "vector",
        sizing: { widthMode: "fixed", heightMode: "fixed", width: 200, height: 24 },
        positioning: { mode: "flow" },
        styles: {},
        vector: {
          shapeKind: "line",
          viewBox: { width: 200, height: 24 },
          pathData: "M 4 12 L 196 12",
          closed: false,
          fill: "none",
          stroke: "var(--color-text-muted)",
          strokeWidth: 2,
          strokeLinecap: "round",
        },
      };
    case "arrow":
      return {
        name: "Arrow",
        type: "vector",
        sizing: { widthMode: "fixed", heightMode: "fixed", width: 180, height: 32 },
        positioning: { mode: "flow" },
        styles: {},
        vector: {
          shapeKind: "arrow",
          viewBox: { width: 180, height: 32 },
          pathData: "M 6 16 L 170 16 M 156 6 L 172 16 L 156 26",
          closed: false,
          fill: "none",
          stroke: "var(--color-accent)",
          strokeWidth: 2.5,
          strokeLinecap: "round",
          strokeLinejoin: "round",
        },
      };
    case "polygon":
      return {
        name: "Polygon",
        type: "vector",
        sizing: { widthMode: "fixed", heightMode: "fixed", width: 112, height: 112 },
        positioning: { mode: "flow" },
        styles: {},
        vector: {
          shapeKind: "polygon",
          viewBox: { width: 112, height: 112 },
          pathData: buildRegularPolygonPath(6, 56, 56, 52),
          closed: true,
          fill: "var(--color-accent)",
          stroke: "rgba(15, 23, 42, 0.14)",
          strokeWidth: 1.5,
          sides: 6,
        },
      };
    case "star":
      return {
        name: "Star",
        type: "vector",
        sizing: { widthMode: "fixed", heightMode: "fixed", width: 112, height: 112 },
        positioning: { mode: "flow" },
        styles: {},
        vector: {
          shapeKind: "star",
          viewBox: { width: 112, height: 112 },
          pathData: buildStarPath(5, 56, 56, 52, 22),
          closed: true,
          fill: "var(--color-amber)",
          stroke: "none",
          strokeWidth: 0,
          sides: 5,
          innerRadius: 0.42,
        },
      };
  }
}

export interface DomNodeRendererProps {
  nodeId: string;
  doc: DesignDocument;
  page?: PageDefinition;
  breakpoint?: BreakpointKey;
  parentDirection?: "row" | "col" | "grid" | null;
  forcedState?: InteractiveState;
  previewFontFamily?: string | null;
  previewTypographyTokenId?: string | null;
  readOnly?: boolean;
  onNodePointerDown?: (
    e: React.PointerEvent<HTMLElement>,
    node: SceneNode,
    breakpoint: BreakpointKey
  ) => void;
  onNodeHover?: (nodeId: string, breakpoint: BreakpointKey) => void;
}

interface InlineTextEditorProps {
  node: SceneNode;
  style: React.CSSProperties;
  breakpoint: BreakpointKey;
  onCommit: (nextText: string) => void;
}

function InlineTextEditor({ node, style, breakpoint, onCommit }: InlineTextEditorProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const committedRef = useRef(false);
  const initialContent = node.text?.content ?? "";

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (sel) {
      const range = document.createRange();
      range.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }, []);

  const commit = () => {
    if (committedRef.current) return;
    committedRef.current = true;
    const text = ref.current?.innerText ?? initialContent;
    onCommit(text);
  };

  return (
    <div
      ref={ref}
      contentEditable
      suppressContentEditableWarning
      data-node-id={node.id}
      data-breakpoint={breakpoint}
      data-state-source={node.id}
      data-inline-editing="true"
      style={{
        ...style,
        outline: "none",
        cursor: "text",
        userSelect: "text",
        caretColor: "#4f46e5",
        minWidth: "1ch",
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape" || ((e.metaKey || e.ctrlKey) && e.key === "Enter")) {
          e.preventDefault();
          commit();
        }
      }}
    >
      {initialContent}
    </div>
  );
}

function renderVectorGraphic(node: SceneNode): React.ReactNode {
  const vec = node.vector;
  if (!vec) return null;
  const vbWidth = Math.max(1, vec.viewBox.width || 24);
  const vbHeight = Math.max(1, vec.viewBox.height || 24);

  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${vbWidth} ${vbHeight}`}
      preserveAspectRatio="xMidYMid meet"
      style={{ display: "block", overflow: "visible", pointerEvents: "none" }}
      aria-label={node.name}
    >
      {vec.rawSvgInner ? (
        <g
          fill={vec.fill && vec.fill !== "none" ? vec.fill : "currentColor"}
          stroke={vec.stroke && vec.stroke !== "none" ? vec.stroke : undefined}
          strokeWidth={vec.strokeWidth > 0 ? vec.strokeWidth : undefined}
          strokeLinecap={vec.strokeLinecap}
          strokeLinejoin={vec.strokeLinejoin}
          strokeDasharray={vec.strokeDasharray}
          dangerouslySetInnerHTML={{ __html: vec.rawSvgInner }}
        />
      ) : (
        <path
          d={vec.pathData}
          fill={vec.fill || "none"}
          stroke={vec.stroke || "none"}
          strokeWidth={vec.strokeWidth ?? 0}
          strokeDasharray={vec.strokeDasharray}
          strokeLinecap={vec.strokeLinecap ?? "round"}
          strokeLinejoin={vec.strokeLinejoin ?? "round"}
        />
      )}
    </svg>
  );
}

interface InstanceSubtreeNodeProps {
  masterNodeId: string;
  instanceNode: SceneNode;
  instanceSpec: InstanceSpec;
  isMasterRoot: boolean;
  doc: DesignDocument;
  page?: PageDefinition;
  breakpoint: BreakpointKey;
  parentDirection: "row" | "col" | "grid" | null;
  forcedState?: InteractiveState;
  previewFontFamily?: string | null;
  previewTypographyTokenId?: string | null;
  readOnly?: boolean;
  onNodePointerDown?: DomNodeRendererProps["onNodePointerDown"];
  onNodeHover?: DomNodeRendererProps["onNodeHover"];
  rootHandlers?: {
    onClick: (e: React.MouseEvent<HTMLElement>) => void;
    onDoubleClick: (e: React.MouseEvent<HTMLElement>) => void;
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
    onMouseOver: (e: React.MouseEvent<HTMLElement>) => void;
  };
}

function InstanceSubtreeNode({
  masterNodeId,
  instanceNode,
  instanceSpec,
  isMasterRoot,
  doc,
  page,
  breakpoint,
  parentDirection,
  forcedState,
  previewFontFamily,
  previewTypographyTokenId,
  readOnly,
  onNodePointerDown,
  onNodeHover,
  rootHandlers,
}: InstanceSubtreeNodeProps) {
  const masterRaw = doc.nodes[masterNodeId];
  if (!masterRaw) return null;

  const resolved = resolveMasterNodeForInstance(masterRaw, instanceSpec);
  const mergedNode: SceneNode = isMasterRoot
    ? {
        ...resolved.node,
        id: instanceNode.id,
        name: instanceNode.name,
        sizing: instanceNode.sizing,
        positioning: instanceNode.positioning,
        styles: { ...resolved.node.styles, ...instanceNode.styles },
        hidden: instanceNode.hidden ?? resolved.node.hidden,
      }
    : resolved.node;

  if (mergedNode.hidden) return null;

  const style = compileNodeToReactStyle(mergedNode, {
    tokens: doc.tokens,
    parentDirection,
    previewFontFamily,
    previewTypographyTokenId,
    forcedState: isMasterRoot ? forcedState : "default",
  });

  const childParentDirection: "row" | "col" | "grid" | null =
    mergedNode.type === "stack"
      ? mergedNode.stack?.direction ?? "col"
      : mergedNode.type === "grid"
        ? "grid"
        : null;

  const dataAttrs: Record<string, string | undefined> = {
    "data-breakpoint": breakpoint,
    "data-state-source": resolved.sourceNodeId,
  };

  if (isMasterRoot) {
    dataAttrs["data-node-id"] = instanceNode.id;
    dataAttrs["data-instance-component"] = instanceSpec.componentId;
  } else {
    dataAttrs["data-instance-child-of"] = instanceNode.id;
  }

  const eventHandlers = isMasterRoot ? rootHandlers : undefined;

  if (mergedNode.type === "text" && mergedNode.text) {
    return (
      <div {...dataAttrs} style={style} {...eventHandlers}>
        {mergedNode.text.content}
      </div>
    );
  }

  if (mergedNode.type === "vector" && mergedNode.vector) {
    return (
      <div
        {...dataAttrs}
        style={{
          ...style,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
        {...eventHandlers}
      >
        {renderVectorGraphic(mergedNode)}
      </div>
    );
  }

  if (mergedNode.type === "image" && mergedNode.image) {
    return (
      <div {...dataAttrs} style={{ ...style, overflow: style.overflow ?? "hidden" }} {...eventHandlers}>
        <img
          src={mergedNode.image.src}
          alt={mergedNode.image.alt}
          draggable={false}
          style={{
            width: "100%",
            height: "100%",
            objectFit: mergedNode.image.objectFit ?? "cover",
            display: "block",
            pointerEvents: "none",
          }}
        />
      </div>
    );
  }

  if (mergedNode.type === "slot") {
    const slotChildren = resolved.slotResolvedChildren ?? [];
    const slotName = mergedNode.slot?.slotName ?? "slot";

    if (slotChildren.length === 0) {
      if (readOnly) return null;
      return (
        <div
          {...dataAttrs}
          data-slot-name={slotName}
          style={{
            ...style,
            minHeight: "28px",
            padding: "4px 10px",
            borderRadius: "6px",
            border: "1px dashed rgba(147, 51, 234, 0.35)",
            backgroundColor: "rgba(147, 51, 234, 0.06)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#7e22ce",
            fontSize: "10px",
            fontFamily: "Inter, sans-serif",
            letterSpacing: "0.04em",
            textTransform: "uppercase",
          }}
        >
          Slot · {slotName}
        </div>
      );
    }

    return (
      <div {...dataAttrs} data-slot-name={slotName} style={style}>
        {slotChildren.map((slotChildId) => (
          <DomNodeRenderer
            key={slotChildId}
            nodeId={slotChildId}
            doc={doc}
            page={page}
            breakpoint={breakpoint}
            parentDirection="col"
            readOnly={readOnly}
            onNodePointerDown={onNodePointerDown}
            onNodeHover={onNodeHover}
          />
        ))}
      </div>
    );
  }

  // Nested instance inside master component
  if (mergedNode.type === "instance" && mergedNode.instance) {
    const nestedComp = doc.components[mergedNode.instance.componentId];
    const nestedRootId = nestedComp
      ? getComponentVariantRootId(nestedComp, mergedNode.instance.variantSelection)
      : null;
    if (nestedRootId) {
      return (
        <InstanceSubtreeNode
          masterNodeId={nestedRootId}
          instanceNode={mergedNode}
          instanceSpec={mergedNode.instance}
          isMasterRoot={false}
          doc={doc}
          page={page}
          breakpoint={breakpoint}
          parentDirection={parentDirection}
          forcedState="default"
          previewFontFamily={previewFontFamily}
          previewTypographyTokenId={previewTypographyTokenId}
          readOnly={readOnly}
          onNodePointerDown={onNodePointerDown}
          onNodeHover={onNodeHover}
        />
      );
    }
  }

  const instMotion = resolveMotionProps(mergedNode.motion);
  const instStyle =
    mergedNode.fx || mergedNode.shader ? { ...style, overflow: "hidden" as const } : style;

  const rawInstChildren = masterRaw.children.map((childMasterId) => (
    <InstanceSubtreeNode
      key={childMasterId}
      masterNodeId={childMasterId}
      instanceNode={instanceNode}
      instanceSpec={instanceSpec}
      isMasterRoot={false}
      doc={doc}
      page={page}
      breakpoint={breakpoint}
      parentDirection={childParentDirection}
      forcedState="default"
      previewFontFamily={previewFontFamily}
      previewTypographyTokenId={previewTypographyTokenId}
      readOnly={readOnly}
      onNodePointerDown={onNodePointerDown}
      onNodeHover={onNodeHover}
    />
  ));

  const instWrapped =
    mergedNode.widget?.kind === "vaul-drawer" ? (
      <VaulDrawerWidget spec={mergedNode.widget}>{rawInstChildren}</VaulDrawerWidget>
    ) : mergedNode.widget?.kind === "carousel" ? (
      <EmblaCarouselWidget spec={mergedNode.widget}>{rawInstChildren}</EmblaCarouselWidget>
    ) : (
      rawInstChildren
    );

  const instChildren = (
    <>
      {mergedNode.shader && <PaperShaderLayer shader={mergedNode.shader} />}
      {mergedNode.fx && <InteractiveFxLayer fx={mergedNode.fx} />}
      {instWrapped}
    </>
  );

  if (instMotion) {
    return (
      <motion.div
        {...dataAttrs}
        style={instStyle}
        {...eventHandlers}
        initial={instMotion.initial}
        animate={instMotion.animate}
        whileHover={instMotion.whileHover}
        whileTap={instMotion.whileTap}
        transition={instMotion.transition}
      >
        {instChildren}
      </motion.div>
    );
  }

  return (
    <div {...dataAttrs} style={instStyle} {...eventHandlers}>
      {instChildren}
    </div>
  );
}

export const DomNodeRenderer: React.FC<DomNodeRendererProps> = ({
  nodeId,
  doc,
  page,
  breakpoint = "desktop",
  parentDirection = null,
  forcedState: forcedStateProp,
  previewFontFamily: previewFontProp,
  previewTypographyTokenId: previewTokenProp,
  readOnly = false,
  onNodePointerDown,
  onNodeHover,
}) => {
  const selectedNodeIds = useStudioStore((s) => s.selectedNodeIds);
  const editingTextNodeId = useStudioStore((s) => s.editingTextNodeId);
  const activeTool = useStudioStore((s) => s.activeTool);
  const activeInteractiveState = useStudioStore((s) => s.activeInteractiveState);
  const storePreviewFont = useStudioStore((s) => s.previewFontFamily);
  const storePreviewTokenId = useStudioStore((s) => s.previewTypographyTokenId);

  const setSelectedNodeIds = useStudioStore((s) => s.setSelectedNodeIds);
  const toggleSelectNodeId = useStudioStore((s) => s.toggleSelectNodeId);
  const setHoveredNodeId = useStudioStore((s) => s.setHoveredNodeId);
  const setEditingTextNodeId = useStudioStore((s) => s.setEditingTextNodeId);
  const setEditingVectorNodeId = useStudioStore((s) => s.setEditingVectorNodeId);
  const updateNodeText = useStudioStore((s) => s.updateNodeText);
  const addNode = useStudioStore((s) => s.addNode);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const setActiveBreakpoint = useStudioStore((s) => s.setActiveBreakpoint);

  const rawNode = doc.nodes[nodeId];
  if (!rawNode) return null;

  const node = resolveNodeForBreakpoint(rawNode, page, breakpoint);
  if (node.hidden) return null;

  const isSelected = !readOnly && selectedNodeIds.includes(node.id);
  const isEditingText = !readOnly && editingTextNodeId === node.id && node.type === "text";

  // Determine effective live font hover preview
  const effectivePreviewTokenId =
    previewTokenProp !== undefined ? previewTokenProp : storePreviewTokenId;
  const rawPreviewFont =
    previewFontProp !== undefined ? previewFontProp : storePreviewFont;
  const effectivePreviewFont =
    rawPreviewFont && (effectivePreviewTokenId || isSelected || previewFontProp !== undefined)
      ? rawPreviewFont
      : null;

  const effectiveForcedState: InteractiveState =
    forcedStateProp ?? (isSelected ? activeInteractiveState : "default");

  const handleClick = (e: React.MouseEvent<HTMLElement>) => {
    if (readOnly) return;
    if (activeTool === "hand" || activeTool === "comment" || activeTool === "pen") {
      return;
    }

    e.stopPropagation();

    if (isCreationTool(activeTool)) {
      const targetParentId =
        node.type === "stack" || node.type === "grid"
          ? node.id
          : node.parentId ?? page?.rootNodeId ?? node.id;
      const preset = createNodePresetForTool(activeTool);
      const createdId = addNode(targetParentId, preset);
      setActiveBreakpoint(breakpoint);
      setActiveTool("select");
      if (activeTool === "text" && createdId) {
        setEditingTextNodeId(createdId);
      }
      return;
    }

    if (e.shiftKey) {
      toggleSelectNodeId(node.id, breakpoint);
    } else {
      setSelectedNodeIds([node.id], breakpoint);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLElement>) => {
    if (readOnly || activeTool !== "select") return;
    e.stopPropagation();
    if (node.type === "text") {
      setActiveBreakpoint(breakpoint);
      setEditingTextNodeId(node.id);
    } else if (node.type === "vector") {
      setActiveBreakpoint(breakpoint);
      setEditingVectorNodeId(node.id);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (readOnly || isEditingText) return;
    if (activeTool !== "select") return;
    if (onNodePointerDown) {
      onNodePointerDown(e, node, breakpoint);
    }
  };

  const handleMouseOver = (e: React.MouseEvent<HTMLElement>) => {
    if (readOnly) return;
    e.stopPropagation();
    setHoveredNodeId(node.id);
    onNodeHover?.(node.id, breakpoint);
  };

  // Component Instance Rendering
  if (node.type === "instance" && node.instance) {
    const comp = doc.components[node.instance.componentId];
    const masterRootId = comp
      ? getComponentVariantRootId(comp, node.instance.variantSelection)
      : null;

    if (masterRootId && doc.nodes[masterRootId]) {
      return (
        <InstanceSubtreeNode
          masterNodeId={masterRootId}
          instanceNode={node}
          instanceSpec={node.instance}
          isMasterRoot={true}
          doc={doc}
          page={page}
          breakpoint={breakpoint}
          parentDirection={parentDirection}
          forcedState={effectiveForcedState}
          previewFontFamily={effectivePreviewFont}
          previewTypographyTokenId={effectivePreviewTokenId}
          readOnly={readOnly}
          onNodePointerDown={onNodePointerDown}
          onNodeHover={onNodeHover}
          rootHandlers={{
            onClick: handleClick,
            onDoubleClick: handleDoubleClick,
            onPointerDown: handlePointerDown,
            onMouseOver: handleMouseOver,
          }}
        />
      );
    }

    // Fallback if component definition is missing
    return (
      <div
        data-node-id={node.id}
        data-breakpoint={breakpoint}
        data-state-source={node.id}
        onClick={handleClick}
        onMouseOver={handleMouseOver}
        style={{
          padding: "8px 12px",
          border: "1px dashed rgba(147, 51, 234, 0.45)",
          backgroundColor: "rgba(147, 51, 234, 0.05)",
          borderRadius: "8px",
          color: "#7e22ce",
          fontSize: "11px",
        }}
      >
        Missing Component: {node.name}
      </div>
    );
  }

  const style = compileNodeToReactStyle(node, {
    tokens: doc.tokens,
    parentDirection,
    previewFontFamily: effectivePreviewFont,
    previewTypographyTokenId: effectivePreviewTokenId,
    forcedState: effectiveForcedState,
  });

  // Text node (with inline double-click editing)
  if (node.type === "text" && node.text) {
    if (isEditingText) {
      return (
        <InlineTextEditor
          node={node}
          style={style}
          breakpoint={breakpoint}
          onCommit={(nextText) => {
            if (nextText !== node.text?.content) {
              updateNodeText(node.id, { content: nextText }, breakpoint);
            }
            setEditingTextNodeId(null);
          }}
        />
      );
    }

    return (
      <div
        data-node-id={node.id}
        data-breakpoint={breakpoint}
        data-state-source={node.id}
        style={style}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onPointerDown={handlePointerDown}
        onMouseOver={handleMouseOver}
      >
        {node.text.content}
      </div>
    );
  }

  // Vector node (inline SVG path or raw imported SVG markup)
  if (node.type === "vector" && node.vector) {
    return (
      <div
        data-node-id={node.id}
        data-breakpoint={breakpoint}
        data-state-source={node.id}
        style={{
          ...style,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onPointerDown={handlePointerDown}
        onMouseOver={handleMouseOver}
      >
        {renderVectorGraphic(node)}
      </div>
    );
  }

  // Image node
  if (node.type === "image" && node.image) {
    return (
      <div
        data-node-id={node.id}
        data-breakpoint={breakpoint}
        data-state-source={node.id}
        style={{
          ...style,
          overflow: style.overflow ?? "hidden",
        }}
        onClick={handleClick}
        onPointerDown={handlePointerDown}
        onMouseOver={handleMouseOver}
      >
        <img
          src={node.image.src}
          alt={node.image.alt}
          draggable={false}
          style={{
            width: "100%",
            height: "100%",
            objectFit: node.image.objectFit ?? "cover",
            display: "block",
            pointerEvents: "none",
          }}
        />
      </div>
    );
  }

  // Slot placeholder when rendered directly in Components space
  if (node.type === "slot") {
    const slotName = node.slot?.slotName ?? "slot";
    return (
      <div
        data-node-id={node.id}
        data-breakpoint={breakpoint}
        data-state-source={node.id}
        data-slot-name={slotName}
        style={{
          ...style,
          minHeight: "36px",
          padding: "8px 12px",
          borderRadius: "8px",
          border: "1px dashed rgba(147, 51, 234, 0.40)",
          backgroundColor: "rgba(147, 51, 234, 0.06)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#7e22ce",
          fontSize: "11px",
          fontFamily: "Inter, sans-serif",
          letterSpacing: "0.04em",
        }}
        onClick={handleClick}
        onPointerDown={handlePointerDown}
        onMouseOver={handleMouseOver}
      >
        Slot · {slotName}
      </div>
    );
  }

  // Stack / Grid Auto Layout Containers
  const nextParentDirection: "row" | "col" | "grid" | null =
    node.type === "stack"
      ? node.stack?.direction ?? "col"
      : node.type === "grid"
        ? "grid"
        : null;

  const motionProps = resolveMotionProps(node.motion);
  const containerStyle =
    node.fx || node.shader ? { ...style, overflow: "hidden" as const } : style;

  const renderedKids = node.children.map((childId) => (
    <DomNodeRenderer
      key={childId}
      nodeId={childId}
      doc={doc}
      page={page}
      breakpoint={breakpoint}
      parentDirection={nextParentDirection}
      previewFontFamily={previewFontProp}
      previewTypographyTokenId={previewTokenProp}
      readOnly={readOnly}
      onNodePointerDown={onNodePointerDown}
      onNodeHover={onNodeHover}
    />
  ));

  const widgetWrapped =
    node.widget?.kind === "vaul-drawer" ? (
      <VaulDrawerWidget spec={node.widget}>{renderedKids}</VaulDrawerWidget>
    ) : node.widget?.kind === "carousel" ? (
      <EmblaCarouselWidget spec={node.widget}>{renderedKids}</EmblaCarouselWidget>
    ) : (
      renderedKids
    );

  const containerInner = (
    <>
      {node.shader && <PaperShaderLayer shader={node.shader} />}
      {node.fx && <InteractiveFxLayer fx={node.fx} />}
      {widgetWrapped}
    </>
  );

  if (motionProps) {
    return (
      <motion.div
        data-node-id={node.id}
        data-breakpoint={breakpoint}
        data-state-source={node.id}
        data-container-type={node.type}
        style={containerStyle}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onPointerDown={handlePointerDown}
        onMouseOver={handleMouseOver}
        initial={motionProps.initial}
        animate={motionProps.animate}
        whileHover={motionProps.whileHover}
        whileTap={motionProps.whileTap}
        transition={motionProps.transition}
      >
        {containerInner}
      </motion.div>
    );
  }

  return (
    <div
      data-node-id={node.id}
      data-breakpoint={breakpoint}
      data-state-source={node.id}
      data-container-type={node.type}
      style={containerStyle}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onPointerDown={handlePointerDown}
      onMouseOver={handleMouseOver}
    >
      {containerInner}
    </div>
  );
};
