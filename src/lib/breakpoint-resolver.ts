import type {
  BreakpointKey,
  NodeOverride,
  PageDefinition,
  SceneNode,
} from "@/types/document";

export function applyNodeOverride(
  base: SceneNode,
  override?: NodeOverride
): SceneNode {
  if (!override) return base;

  return {
    ...base,
    hidden: override.hidden ?? base.hidden,
    sizing: override.sizing ? { ...base.sizing, ...override.sizing } : base.sizing,
    positioning: override.positioning
      ? { ...base.positioning, ...override.positioning }
      : base.positioning,
    styles: override.styles ? { ...base.styles, ...override.styles } : base.styles,
    stack:
      base.stack && override.stack
        ? { ...base.stack, ...override.stack }
        : base.stack,
    grid:
      base.grid && override.grid
        ? { ...base.grid, ...override.grid }
        : base.grid,
    text:
      base.text && override.text
        ? {
            content: override.text.content ?? base.text.content,
            style: override.text.style
              ? { ...base.text.style, ...override.text.style }
              : base.text.style,
          }
        : base.text,
    vector:
      base.vector && override.vector
        ? { ...base.vector, ...override.vector }
        : base.vector,
  };
}

/**
 * Resolves cascading responsive overrides: Desktop -> Tablet -> Mobile.
 * Editing Desktop flows down automatically; Tablet overrides apply to Tablet & Mobile;
 * Mobile overrides apply only to Mobile.
 */
export function resolveNodeForBreakpoint(
  node: SceneNode,
  page: PageDefinition | undefined,
  breakpoint: BreakpointKey
): SceneNode {
  if (!page || breakpoint === "desktop") return node;

  let resolved = node;
  const tabletOverride = page.breakpointOverrides.tablet[node.id];
  if (tabletOverride) {
    resolved = applyNodeOverride(resolved, tabletOverride);
  }

  if (breakpoint === "mobile") {
    const mobileOverride = page.breakpointOverrides.mobile[node.id];
    if (mobileOverride) {
      resolved = applyNodeOverride(resolved, mobileOverride);
    }
  }

  return resolved;
}

export function hasBreakpointOverride(
  nodeId: string,
  page: PageDefinition | undefined,
  breakpoint: BreakpointKey
): boolean {
  if (!page || breakpoint === "desktop") return false;
  return Boolean(page.breakpointOverrides[breakpoint][nodeId]);
}
