"use client";

import React from "react";
import { motion } from "motion/react";
import type {
  BreakpointKey,
  DesignDocument,
  InstanceSpec,
  PageDefinition,
  PrototypeInteraction,
  SceneNode,
} from "@/types/document";
import { compileNodeToReactStyle } from "@/lib/css-compiler";
import { resolveMotionProps } from "@/lib/motion-runtime";
import { InteractiveFxLayer } from "@/components/canvas/InteractiveFxLayer";
import { PaperShaderLayer } from "@/components/canvas/PaperShaderLayer";
import { VaulDrawerWidget } from "@/components/canvas/VaulDrawerWidget";
import { EmblaCarouselWidget } from "@/components/canvas/EmblaCarouselWidget";
import { resolveNodeForBreakpoint } from "@/lib/breakpoint-resolver";
import {
  getComponentVariantRootId,
  resolveMasterNodeForInstance,
} from "@/lib/component-resolver";

export interface PrototypeNodeRendererProps {
  nodeId: string;
  doc: DesignDocument;
  page: PageDefinition;
  breakpoint: BreakpointKey;
  parentDirection?: "row" | "col" | "grid" | null;
  onInteraction?: (interaction: PrototypeInteraction, node: SceneNode) => void;
  disableInteractions?: boolean;
  highlightHotspots?: boolean;
  /** Internal recursion context when rendering a component master template for an instance */
  instanceContext?: {
    instanceId: string;
    spec: InstanceSpec;
  };
}

export function PrototypeNodeRenderer({
  nodeId,
  doc,
  page,
  breakpoint,
  parentDirection = null,
  onInteraction,
  disableInteractions = false,
  highlightHotspots = false,
  instanceContext,
}: PrototypeNodeRendererProps) {
  const rawNode = doc.nodes[nodeId];
  if (!rawNode) return null;

  let resolvedNode: SceneNode = rawNode;
  let sourceNodeId = rawNode.id;
  let slotResolvedChildren: string[] | undefined;

  if (instanceContext) {
    const instResolved = resolveMasterNodeForInstance(rawNode, instanceContext.spec);
    resolvedNode = instResolved.node;
    sourceNodeId = instResolved.sourceNodeId;
    slotResolvedChildren = instResolved.slotResolvedChildren;
  }

  // Apply responsive breakpoint overrides (Desktop -> Tablet -> Mobile)
  resolvedNode = resolveNodeForBreakpoint(resolvedNode, page, breakpoint);

  if (resolvedNode.hidden) {
    return null;
  }

  const interaction = resolvedNode.interaction;
  const isInteractive = Boolean(interaction && !disableInteractions);

  const compiledStyle = compileNodeToReactStyle(resolvedNode, {
    tokens: doc.tokens,
    parentDirection,
  });

  const interactiveStyle: React.CSSProperties = isInteractive
    ? {
        ...compiledStyle,
        cursor: compiledStyle.cursor ?? "pointer",
      }
    : compiledStyle;

  const hotspotRingStyle: React.CSSProperties =
    highlightHotspots && isInteractive
      ? {
          outline: "2px solid rgba(94, 114, 255, 0.78)",
          outlineOffset: "2px",
          boxShadow: compiledStyle.boxShadow
            ? `${compiledStyle.boxShadow}, 0 0 0 4px rgba(94, 114, 255, 0.22)`
            : "0 0 0 4px rgba(94, 114, 255, 0.22)",
        }
      : {};

  const finalStyle: React.CSSProperties = {
    ...interactiveStyle,
    ...hotspotRingStyle,
  };

  const handleClick = isInteractive
    ? (e: React.MouseEvent) => {
        e.stopPropagation();
        if (interaction) {
          onInteraction?.(interaction, resolvedNode);
        }
      }
    : undefined;

  const handleKeyDown = isInteractive
    ? (e: React.KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          if (interaction) {
            onInteraction?.(interaction, resolvedNode);
          }
        }
      }
    : undefined;

  const domId = instanceContext ? undefined : `proto-node-${resolvedNode.id}`;
  const dataNodeId = instanceContext ? instanceContext.instanceId : resolvedNode.id;

  const commonProps = {
    id: domId,
    "data-node-id": dataNodeId,
    "data-state-source": sourceNodeId,
    "data-interactive": isInteractive ? "true" : undefined,
    onClick: handleClick,
    onKeyDown: handleKeyDown,
    role: isInteractive ? ("button" as const) : undefined,
    tabIndex: isInteractive ? 0 : undefined,
  };

  // -------------------------------------------------------------------------
  // 1. COMPONENT INSTANCE
  // -------------------------------------------------------------------------
  if (resolvedNode.type === "instance" && resolvedNode.instance) {
    const component = doc.components[resolvedNode.instance.componentId];
    if (!component) return null;

    const variantRootId = getComponentVariantRootId(
      component,
      resolvedNode.instance.variantSelection
    );
    if (!variantRootId) return null;

    // Ensure instance wrapper smoothly passes sizing to its master root
    const wrapperStyle: React.CSSProperties = {
      ...finalStyle,
      display: "flex",
      flexDirection: "column",
    };

    return (
      <div {...commonProps} style={wrapperStyle}>
        <PrototypeNodeRenderer
          nodeId={variantRootId}
          doc={doc}
          page={page}
          breakpoint={breakpoint}
          parentDirection="col"
          onInteraction={onInteraction}
          disableInteractions={disableInteractions}
          highlightHotspots={highlightHotspots}
          instanceContext={{
            instanceId: resolvedNode.id,
            spec: resolvedNode.instance,
          }}
        />
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 2. SLOT (Injected children inside a Component Instance)
  // -------------------------------------------------------------------------
  if (resolvedNode.type === "slot") {
    const childIds = slotResolvedChildren ?? resolvedNode.children;
    if (!childIds || childIds.length === 0) {
      // Distraction-free prototype: empty slots collapse invisibly
      return null;
    }

    return (
      <div {...commonProps} style={finalStyle}>
        {childIds.map((cid) => (
          <PrototypeNodeRenderer
            key={cid}
            nodeId={cid}
            doc={doc}
            page={page}
            breakpoint={breakpoint}
            parentDirection="col"
            onInteraction={onInteraction}
            disableInteractions={disableInteractions}
            highlightHotspots={highlightHotspots}
          />
        ))}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 3. STACK (Auto Layout Flexbox)
  // -------------------------------------------------------------------------
  if (resolvedNode.type === "stack") {
    const nextDir = resolvedNode.stack?.direction ?? "col";
    const mp = resolveMotionProps(resolvedNode.motion);
    const st =
      resolvedNode.fx || resolvedNode.shader
        ? { ...finalStyle, overflow: "hidden" as const }
        : finalStyle;
    const rawKids = resolvedNode.children.map((cid) => (
      <PrototypeNodeRenderer
        key={cid}
        nodeId={cid}
        doc={doc}
        page={page}
        breakpoint={breakpoint}
        parentDirection={nextDir}
        onInteraction={onInteraction}
        disableInteractions={disableInteractions}
        highlightHotspots={highlightHotspots}
        instanceContext={instanceContext}
      />
    ));
    const wrappedKids =
      resolvedNode.widget?.kind === "vaul-drawer" ? (
        <VaulDrawerWidget spec={resolvedNode.widget}>{rawKids}</VaulDrawerWidget>
      ) : resolvedNode.widget?.kind === "carousel" ? (
        <EmblaCarouselWidget spec={resolvedNode.widget}>{rawKids}</EmblaCarouselWidget>
      ) : (
        rawKids
      );
    const kids = (
      <>
        {resolvedNode.shader && <PaperShaderLayer shader={resolvedNode.shader} />}
        {resolvedNode.fx && <InteractiveFxLayer fx={resolvedNode.fx} />}
        {wrappedKids}
      </>
    );
    if (mp) {
      return (
        <motion.div
          {...commonProps}
          style={st}
          initial={mp.initial}
          animate={mp.animate}
          whileHover={mp.whileHover}
          whileTap={mp.whileTap}
          transition={mp.transition}
        >
          {kids}
        </motion.div>
      );
    }
    return (
      <div {...commonProps} style={st}>
        {kids}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 4. GRID (CSS Grid)
  // -------------------------------------------------------------------------
  if (resolvedNode.type === "grid") {
    const mp = resolveMotionProps(resolvedNode.motion);
    const st =
      resolvedNode.fx || resolvedNode.shader
        ? { ...finalStyle, overflow: "hidden" as const }
        : finalStyle;
    const kids = (
      <>
        {resolvedNode.shader && <PaperShaderLayer shader={resolvedNode.shader} />}
        {resolvedNode.fx && <InteractiveFxLayer fx={resolvedNode.fx} />}
        {resolvedNode.children.map((cid) => (
          <PrototypeNodeRenderer
            key={cid}
            nodeId={cid}
            doc={doc}
            page={page}
            breakpoint={breakpoint}
            parentDirection="grid"
            onInteraction={onInteraction}
            disableInteractions={disableInteractions}
            highlightHotspots={highlightHotspots}
            instanceContext={instanceContext}
          />
        ))}
      </>
    );
    if (mp) {
      return (
        <motion.div
          {...commonProps}
          style={st}
          initial={mp.initial}
          animate={mp.animate}
          whileHover={mp.whileHover}
          whileTap={mp.whileTap}
          transition={mp.transition}
        >
          {kids}
        </motion.div>
      );
    }
    return (
      <div {...commonProps} style={st}>
        {kids}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 5. TEXT
  // -------------------------------------------------------------------------
  if (resolvedNode.type === "text" && resolvedNode.text) {
    return (
      <div {...commonProps} style={finalStyle}>
        {resolvedNode.text.content}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 6. VECTOR / SVG SHAPE / ICON
  // -------------------------------------------------------------------------
  if (resolvedNode.type === "vector" && resolvedNode.vector) {
    const vec = resolvedNode.vector;
    const vbWidth = Math.max(1, vec.viewBox?.width || 32);
    const vbHeight = Math.max(1, vec.viewBox?.height || 32);

    return (
      <div
        {...commonProps}
        style={{
          ...finalStyle,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg
          viewBox={`0 0 ${vbWidth} ${vbHeight}`}
          width="100%"
          height="100%"
          preserveAspectRatio="xMidYMid meet"
          style={{ display: "block", overflow: "visible" }}
        >
          {vec.rawSvgInner ? (
            <g
              fill={vec.fill || "none"}
              stroke={vec.stroke || "none"}
              strokeWidth={vec.strokeWidth ?? 0}
              strokeLinecap={vec.strokeLinecap ?? "round"}
              strokeLinejoin={vec.strokeLinejoin ?? "round"}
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
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 7. IMAGE
  // -------------------------------------------------------------------------
  if (resolvedNode.type === "image" && resolvedNode.image) {
    return (
      <div
        {...commonProps}
        style={{
          ...finalStyle,
          overflow: finalStyle.overflow ?? "hidden",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvedNode.image.src}
          alt={resolvedNode.image.alt || resolvedNode.name}
          style={{
            width: "100%",
            height: "100%",
            objectFit: resolvedNode.image.objectFit || "cover",
            display: "block",
          }}
        />
      </div>
    );
  }

  return null;
}
