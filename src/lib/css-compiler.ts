import type { CSSProperties } from "react";
import type {
  DesignTokens,
  InteractiveState,
  SceneNode,
  StyleProps,
  TextStyleSpec,
} from "@/types/document";

export function isTokenVar(value?: string): boolean {
  return typeof value === "string" && value.trim().startsWith("var(--");
}

export function extractCssVarName(value?: string): string | null {
  if (!value) return null;
  const match = value.trim().match(/^var\((--[a-zA-Z0-9-_]+)\)$/);
  return match ? match[1] : null;
}

export function resolveTokenDisplayValue(
  value: string | undefined,
  tokens: DesignTokens
): string {
  if (!value) return "";
  const cssVar = extractCssVarName(value);
  if (!cssVar) return value;

  const color = tokens.colors.find((c) => c.cssVar === cssVar);
  if (color) return color.value;
  const space = tokens.spacing.find((s) => s.cssVar === cssVar);
  if (space) return space.value;
  const radius = tokens.radii.find((r) => r.cssVar === cssVar);
  if (radius) return radius.value;
  const shadow = tokens.shadows.find((sh) => sh.cssVar === cssVar);
  if (shadow) return shadow.value;
  return value;
}

export function compileTokensToCssVariables(
  tokens: DesignTokens,
  scopeSelector = ".studio-doc-root"
): string {
  const lines: string[] = [];

  for (const c of tokens.colors) {
    lines.push(`  ${c.cssVar}: ${c.value};`);
  }
  for (const s of tokens.spacing) {
    lines.push(`  ${s.cssVar}: ${s.value};`);
  }
  for (const r of tokens.radii) {
    lines.push(`  ${r.cssVar}: ${r.value};`);
  }
  for (const sh of tokens.shadows) {
    lines.push(`  ${sh.cssVar}: ${sh.value};`);
  }

  return `${scopeSelector} {\n${lines.join("\n")}\n}`;
}

/**
 * Finds the nearest interactive ancestor container (a card/button stack or grid that has its own
 * `:hover` styles or motion hover effect) so child text/icon `:hover` styles automatically
 * trigger on parent card hover (Tailwind `group-hover` semantics!).
 */
export function findHoverGroupAncestor(
  node: SceneNode,
  nodes: Record<string, SceneNode>
): SceneNode | null {
  let curId = node.parentId;
  let depth = 0;
  while (curId && depth < 8) {
    const parent = nodes[curId];
    if (!parent) break;
    const hasParentHover =
      Boolean(parent.stateStyles?.hover && Object.keys(parent.stateStyles.hover).length > 0) ||
      Boolean(parent.motion?.hoverEffect && parent.motion.hoverEffect !== "none");
    if (hasParentHover && (parent.type === "stack" || parent.type === "grid")) {
      return parent;
    }
    curId = parent.parentId;
    depth++;
  }
  return null;
}

export function compileInteractiveStateCss(
  nodes: Record<string, SceneNode>,
  scopeSelector = ".studio-doc-root"
): string {
  const rules: string[] = [];

  for (const node of Object.values(nodes)) {
    if (!node.stateStyles) continue;
    for (const stateKey of ["hover", "active", "focus"] as const) {
      const style = node.stateStyles[stateKey];
      if (!style) continue;
      const decls = stylePropsToCssDeclarations(style);
      if (decls.length > 0) {
        const selectors = [`${scopeSelector} [data-state-source="${node.id}"]:${stateKey}`];

        // Group-hover cascade: if this node sits inside an interactive card/button container,
        // trigger its `:hover` styles whenever the parent card is hovered (unless explicitly "self"!)
        if (stateKey === "hover" && node.hoverTrigger !== "self") {
          const groupParent = findHoverGroupAncestor(node, nodes);
          if (groupParent) {
            selectors.push(
              `${scopeSelector} [data-state-source="${groupParent.id}"]:hover [data-state-source="${node.id}"]`
            );
          }
        }

        rules.push(`${selectors.join(",\n")} {\n  ${decls.join(";\n  ")};\n}`);

        // Container-level hover text color cascade: if a card itself defines hover.color,
        // cascade that color to descendant text layers that don't define their own hover.color!
        if (
          stateKey === "hover" &&
          style.color &&
          (node.type === "stack" || node.type === "grid")
        ) {
          const textSelectors: string[] = [];
          const walk = (id: string, depth = 0) => {
            if (depth > 6) return;
            const cur = nodes[id];
            if (!cur) return;
            for (const cid of cur.children) {
              const child = nodes[cid];
              if (!child) continue;
              if (child.type === "text" && !child.stateStyles?.hover?.color) {
                textSelectors.push(
                  `${scopeSelector} [data-state-source="${node.id}"]:hover [data-state-source="${child.id}"]`
                );
              }
              walk(cid, depth + 1);
            }
          };
          walk(node.id);
          if (textSelectors.length > 0) {
            rules.push(
              `${textSelectors.join(",\n")} {\n  color: ${style.color} !important;\n}`
            );
          }
        }
      }
    }
  }

  return rules.join("\n\n");
}

export function stylePropsToCssDeclarations(styles: Partial<StyleProps>): string[] {
  const decls: string[] = [];
  if (styles.backgroundGradient) {
    decls.push(`background: ${styles.backgroundGradient} !important`);
  } else if (styles.background !== undefined) {
    decls.push(`background-color: ${styles.background} !important`);
  }
  if (styles.color !== undefined) decls.push(`color: ${styles.color} !important`);
  if (styles.opacity !== undefined) decls.push(`opacity: ${styles.opacity} !important`);
  if (styles.borderRadius !== undefined)
    decls.push(`border-radius: ${styles.borderRadius} !important`);
  if (styles.borderColor !== undefined)
    decls.push(`border-color: ${styles.borderColor} !important`);
  if (styles.borderWidth !== undefined)
    decls.push(`border-width: ${styles.borderWidth}px !important`);
  if (styles.boxShadow !== undefined)
    decls.push(`box-shadow: ${styles.boxShadow} !important`);
  if (styles.backdropBlur !== undefined)
    decls.push(`backdrop-filter: blur(${styles.backdropBlur}px) !important`);
  if (styles.transform !== undefined)
    decls.push(`transform: ${styles.transform} !important`);
  return decls;
}

const ALIGN_MAP = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  stretch: "stretch",
  baseline: "baseline",
} as const;

const JUSTIFY_MAP = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  between: "space-between",
  around: "space-around",
} as const;

export interface CompileNodeStyleOptions {
  tokens: DesignTokens;
  parentDirection?: "row" | "col" | "grid" | null;
  previewFontFamily?: string | null;
  previewTypographyTokenId?: string | null;
  forcedState?: InteractiveState;
}

export function compileNodeToReactStyle(
  node: SceneNode,
  opts: CompileNodeStyleOptions
): CSSProperties {
  const { tokens, parentDirection, previewFontFamily, previewTypographyTokenId, forcedState } =
    opts;
  const mergedStyles: StyleProps =
    forcedState && forcedState !== "default" && node.stateStyles?.[forcedState]
      ? { ...node.styles, ...node.stateStyles[forcedState] }
      : node.styles;

  const css: CSSProperties = {
    boxSizing: "border-box",
    transition:
      mergedStyles.transition ??
      "background-color 150ms ease, border-color 150ms ease, color 150ms ease, box-shadow 150ms ease, transform 150ms ease",
  };

  if (node.hidden) {
    css.display = "none";
    return css;
  }

  // Positioning (Strict Flow-First with explicit Absolute/Sticky opt-out)
  if (node.positioning.mode === "absolute") {
    css.position = "absolute";
    if (node.positioning.top != null) css.top = `${node.positioning.top}px`;
    if (node.positioning.right != null) css.right = `${node.positioning.right}px`;
    if (node.positioning.bottom != null) css.bottom = `${node.positioning.bottom}px`;
    if (node.positioning.left != null) css.left = `${node.positioning.left}px`;
    css.zIndex = node.positioning.zIndex ?? 10;
  } else if (node.positioning.mode === "sticky") {
    css.position = "sticky";
    if (node.positioning.top != null) css.top = `${node.positioning.top}px`;
    css.zIndex = node.positioning.zIndex ?? 20;
  } else {
    css.position = "relative";
  }

  // Sizing
  const { sizing } = node;
  if (sizing.widthMode === "fixed" && sizing.width !== undefined) {
    css.width = `${sizing.width}px`;
    if (parentDirection === "row") css.flexShrink = 0;
  } else if (sizing.widthMode === "fill") {
    if (parentDirection === "row") {
      css.flex = "1 1 0%";
      css.minWidth = sizing.minWidth !== undefined ? `${sizing.minWidth}px` : 0;
    } else {
      css.width = "100%";
      if (parentDirection === "col" || parentDirection === "grid") {
        css.alignSelf = "stretch";
      }
    }
  } else {
    // hug
    css.width = "fit-content";
  }

  if (sizing.heightMode === "fixed" && sizing.height !== undefined) {
    css.height = `${sizing.height}px`;
    if (parentDirection === "col") css.flexShrink = 0;
  } else if (sizing.heightMode === "fill") {
    if (parentDirection === "col") {
      css.flex = "1 1 0%";
      css.minHeight = sizing.minHeight !== undefined ? `${sizing.minHeight}px` : 0;
    } else if (parentDirection === "row") {
      // CRITICAL CSS Flexbox rule: inside a flex-row whose own height is `fit-content`/`auto`,
      // `height: 100%` collapses to auto! `alignSelf: "stretch"` + `height: "auto"` actually
      // stretches the child to match the tallest sibling's full height!
      css.alignSelf = "stretch";
      css.height = "auto";
    } else if (parentDirection === "grid") {
      css.alignSelf = "stretch";
      css.height = "100%";
    } else {
      css.height = "100%";
    }
  } else {
    // hug: inside a flex-row, use `auto` so parent `align: "stretch"` works natively when desired,
    // while `fit-content` is used in column/root flow
    css.height = parentDirection === "row" ? "auto" : "fit-content";
  }

  if (sizing.minWidth !== undefined) css.minWidth = `${sizing.minWidth}px`;
  if (sizing.maxWidth !== undefined) css.maxWidth = `${sizing.maxWidth}px`;
  if (sizing.minHeight !== undefined) css.minHeight = `${sizing.minHeight}px`;
  if (sizing.maxHeight !== undefined) css.maxHeight = `${sizing.maxHeight}px`;

  // Auto Layout Containers
  if (node.type === "stack" && node.stack) {
    css.display = "flex";
    css.flexDirection = node.stack.direction === "row" ? "row" : "column";
    css.gap = node.stack.gap;
    css.paddingTop = node.stack.paddingTop;
    css.paddingRight = node.stack.paddingRight;
    css.paddingBottom = node.stack.paddingBottom;
    css.paddingLeft = node.stack.paddingLeft;
    css.alignItems = ALIGN_MAP[node.stack.align];
    css.justifyContent = JUSTIFY_MAP[node.stack.justify];
    css.flexWrap = node.stack.wrap ? "wrap" : "nowrap";
  } else if (node.type === "grid" && node.grid) {
    css.display = "grid";
    css.gridTemplateColumns = `repeat(${Math.max(1, node.grid.columns)}, minmax(0, 1fr))`;
    css.columnGap = node.grid.gap;
    css.rowGap = node.grid.rowGap ?? node.grid.gap;
    css.paddingTop = node.grid.paddingTop;
    css.paddingRight = node.grid.paddingRight;
    css.paddingBottom = node.grid.paddingBottom;
    css.paddingLeft = node.grid.paddingLeft;
    css.alignItems = ALIGN_MAP[node.grid.align];
  } else if (node.type === "slot") {
    css.display = "flex";
    css.flexDirection = "column";
    css.gap = "12px";
  }

  // Visual styles
  if (mergedStyles.backgroundGradient) {
    css.background = mergedStyles.backgroundGradient;
  } else if (mergedStyles.background) {
    css.backgroundColor = mergedStyles.background;
  }
  if (mergedStyles.color) css.color = mergedStyles.color;
  if (mergedStyles.opacity !== undefined) css.opacity = mergedStyles.opacity;
  if (mergedStyles.borderRadius) css.borderRadius = mergedStyles.borderRadius;
  if (mergedStyles.borderWidth && mergedStyles.borderWidth > 0) {
    css.borderWidth = `${mergedStyles.borderWidth}px`;
    css.borderStyle = mergedStyles.borderStyle ?? "solid";
    css.borderColor = mergedStyles.borderColor ?? "rgba(255,255,255,0.12)";
  }
  if (mergedStyles.boxShadow) css.boxShadow = mergedStyles.boxShadow;
  if (mergedStyles.backdropBlur && mergedStyles.backdropBlur > 0) {
    css.backdropFilter = `blur(${mergedStyles.backdropBlur}px)`;
    css.WebkitBackdropFilter = `blur(${mergedStyles.backdropBlur}px)`;
  }
  if (mergedStyles.overflow) css.overflow = mergedStyles.overflow;
  if (mergedStyles.cursor) css.cursor = mergedStyles.cursor;
  if (mergedStyles.transform) css.transform = mergedStyles.transform;

  // Text compilation (with live hover-preview font support)
  if (node.type === "text" && node.text) {
    const resolvedText = resolveTextStyle(node.text.style, tokens);
    const matchesTokenPreview =
      previewTypographyTokenId &&
      node.text.style.typographyTokenId === previewTypographyTokenId;
    const effectiveFont =
      previewFontFamily && (!previewTypographyTokenId || matchesTokenPreview)
        ? previewFontFamily
        : resolvedText.fontFamily;

    css.fontFamily = `"${effectiveFont}", sans-serif`;
    css.fontSize = `${resolvedText.fontSize}px`;
    css.fontWeight = resolvedText.variableAxes?.wght ?? resolvedText.fontWeight;
    css.lineHeight = resolvedText.lineHeight;
    css.letterSpacing = `${resolvedText.letterSpacing}em`;
    css.textAlign = resolvedText.textAlign ?? "left";
    css.textTransform = resolvedText.textTransform ?? "none";
    css.fontStyle = resolvedText.italic ? "italic" : "normal";
    css.whiteSpace = "pre-wrap";
    css.wordBreak = "break-word";

    const variationSettings = buildFontVariationSettings(resolvedText.variableAxes);
    if (variationSettings) css.fontVariationSettings = variationSettings;

    const featureSettings = buildFontFeatureSettings(resolvedText.openType);
    if (featureSettings) css.fontFeatureSettings = featureSettings;
  }

  return css;
}

export function resolveTextStyle(
  style: TextStyleSpec,
  tokens: DesignTokens
): Required<
  Pick<TextStyleSpec, "fontFamily" | "fontSize" | "fontWeight" | "lineHeight" | "letterSpacing">
> &
  TextStyleSpec {
  const token = style.typographyTokenId
    ? tokens.typography.find((t) => t.id === style.typographyTokenId)
    : undefined;

  return {
    ...style,
    fontFamily: style.fontFamily ?? token?.fontFamily ?? "Inter",
    fontSize: style.fontSize ?? token?.fontSize ?? 16,
    fontWeight: style.fontWeight ?? token?.fontWeight ?? 400,
    lineHeight: style.lineHeight ?? token?.lineHeight ?? 1.5,
    letterSpacing: style.letterSpacing ?? token?.letterSpacing ?? 0,
    variableAxes: style.variableAxes ?? token?.variableAxes,
    openType: style.openType ?? token?.openType,
  };
}

export function buildFontVariationSettings(
  axes?: TextStyleSpec["variableAxes"]
): string | undefined {
  if (!axes) return undefined;
  const parts: string[] = [];
  if (axes.wght !== undefined) parts.push(`"wght" ${axes.wght}`);
  if (axes.wdth !== undefined) parts.push(`"wdth" ${axes.wdth}`);
  if (axes.opsz !== undefined) parts.push(`"opsz" ${axes.opsz}`);
  if (axes.slnt !== undefined) parts.push(`"slnt" ${axes.slnt}`);
  return parts.length > 0 ? parts.join(", ") : undefined;
}

export function buildFontFeatureSettings(
  ot?: TextStyleSpec["openType"]
): string | undefined {
  if (!ot) return undefined;
  const parts: string[] = [];
  if (ot.tnum !== undefined) parts.push(`"tnum" ${ot.tnum ? 1 : 0}`);
  if (ot.liga !== undefined) parts.push(`"liga" ${ot.liga ? 1 : 0}`);
  if (ot.ss01 !== undefined) parts.push(`"ss01" ${ot.ss01 ? 1 : 0}`);
  if (ot.smcp !== undefined) parts.push(`"smcp" ${ot.smcp ? 1 : 0}`);
  return parts.length > 0 ? parts.join(", ") : undefined;
}
