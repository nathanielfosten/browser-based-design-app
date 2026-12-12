import type {
  AIExploration,
  AIExplorationOption,
  ComponentDefinition,
  DesignTokens,
  SceneNode,
  SizingMode,
  StyleProps,
  TextStyleSpec,
} from "@/types/document";
import type { AIExplorationResult, AIVariationContext } from "@/lib/ai-variations";
import { createSeededRng, type CreativeSeedRoll } from "@/lib/creative-seed";
import {
  sanitizeDialsSpec,
  sanitizeFxSpec,
  sanitizeMotionSpec,
  sanitizeShaderSpec,
  sanitizeWidgetSpec,
} from "@/lib/approved-libraries";

export interface ComponentCatalogEntry {
  id: string;
  name: string;
  category: string;
  description?: string;
  /** Compact structural hint (e.g. "Button · Hug · 'Deploy Now'") so AI recognizes role even from artistic names */
  roleHint?: string;
  defaultVariant: Record<string, string>;
  props: Array<{ key: string; label: string; type: string; defaultValue: string | boolean }>;
}

/**
 * Summarizes the project's reusable Component Library so AI generators & editors
 * know the exact IDs, roles (Button / Badge / Card / Hero), and prop keys to instantiate.
 */
export function buildComponentCatalog(
  components?: Record<string, ComponentDefinition>,
  nodes?: Record<string, SceneNode>
): ComponentCatalogEntry[] {
  if (!components) return [];
  return Object.values(components).map((comp) => {
    const rootId = Object.values(comp.variants)[0];
    const root = rootId && nodes ? nodes[rootId] : undefined;
    let roleHint = comp.category;

    if (root && nodes) {
      const texts: string[] = [];
      let count = 0;
      const walk = (id: string, depth = 0) => {
        if (depth > 4 || count > 20) return;
        const n = nodes[id];
        if (!n) return;
        count++;
        if (n.text?.content && texts.length < 3) {
          texts.push(n.text.content.slice(0, 32));
        }
        for (const ch of n.children) walk(ch, depth + 1);
      };
      walk(root.id);

      const isCompact =
        root.sizing.widthMode === "hug" ||
        (root.sizing.widthMode === "fixed" && (root.sizing.width ?? 1000) <= 320);
      const looksLikeButton =
        /\b(?:button|btn|cta|pill)\b/i.test(`${comp.name} ${root.name} ${comp.description}`) ||
        (isCompact && count <= 5 && root.stack?.direction === "row" && texts.length <= 2);

      const roleTag = looksLikeButton
        ? "Button / CTA"
        : isCompact
          ? "Compact Widget"
          : "Section / Card";
      roleHint = `${roleTag} (root: "${root.name}", ${count} nodes${texts.length ? `, text: "${texts.join(" / ")}"` : ""})`;
    }

    return {
      id: comp.id,
      name: comp.name,
      category: comp.category,
      description: comp.description,
      roleHint,
      defaultVariant: comp.defaultVariant,
      props: comp.props.map((p) => ({
        key: p.key,
        label: p.label,
        type: p.type,
        defaultValue: p.defaultValue,
      })),
    };
  });
}

export function formatComponentCatalogForPrompt(
  catalog: ComponentCatalogEntry[],
  excludeComponentId?: string | null
): string {
  const usable = catalog.filter((c) => c.id !== excludeComponentId);
  if (usable.length === 0) return "None yet.";
  return usable
    .map((c) => {
      const propStr =
        c.props.length > 0
          ? c.props.map((p) => `${p.key}="${String(p.defaultValue)}"`).join(", ")
          : "none";
      return `- id: "${c.id}" | name: "${c.name}" | ${c.roleHint || c.category} | props: { ${propStr} }`;
    })
    .join("\n");
}

export interface RawAiNode {
  type?: string;
  name?: string;
  // Stack / Grid layout props (accepted either flat or nested)
  direction?: string;
  columns?: number;
  gap?: string | number;
  rowGap?: string | number;
  padding?: string | number | { top?: string | number; right?: string | number; bottom?: string | number; left?: string | number };
  paddingTop?: string | number;
  paddingRight?: string | number;
  paddingBottom?: string | number;
  paddingLeft?: string | number;
  align?: string;
  justify?: string;
  wrap?: boolean;
  stack?: Record<string, unknown>;
  grid?: Record<string, unknown>;
  // Sizing
  width?: SizingMode | number | string;
  height?: SizingMode | number | string;
  maxWidth?: number;
  minWidth?: number;
  minHeight?: number;
  sizing?: Record<string, unknown>;
  // Styles (accepted flat or nested in styles)
  styles?: Record<string, unknown>;
  hoverStyles?: Record<string, unknown>;
  activeStyles?: Record<string, unknown>;
  background?: string;
  backgroundGradient?: string;
  color?: string;
  opacity?: number;
  borderRadius?: string | number;
  borderColor?: string;
  borderWidth?: number;
  borderStyle?: "solid" | "dashed" | "dotted";
  boxShadow?: string;
  backdropBlur?: number;
  overflow?: "visible" | "hidden" | "auto";
  cursor?: string;
  // Text
  content?: string;
  text?: string | { content?: string; style?: Record<string, unknown> };
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  lineHeight?: number;
  letterSpacing?: number;
  textAlign?: "left" | "center" | "right";
  textTransform?: "none" | "uppercase" | "lowercase" | "capitalize";
  italic?: boolean;
  typographyTokenId?: string;
  // Vector
  pathData?: string;
  d?: string;
  viewBox?: { width: number; height: number } | string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  shapeKind?: string;
  vector?: Record<string, unknown>;
  // Component Instance (nested reusable component!)
  componentId?: string;
  componentName?: string;
  props?: Record<string, string | boolean>;
  propOverrides?: Record<string, string | boolean>;
  variant?: Record<string, string>;
  variantSelection?: Record<string, string>;
  instance?: Record<string, unknown>;
  // Approved Studio FX, Paper Shaders, Motion (`motion/react`), Vaul/Embla Widgets & DialKit Dials
  fx?: Record<string, unknown> | null;
  shader?: Record<string, unknown> | null;
  motion?: Record<string, unknown> | null;
  widget?: Record<string, unknown> | null;
  dials?: unknown[];
  // Children
  children?: RawAiNode[];
}

export interface FreeformVariationPayload {
  label?: string;
  directionName?: string;
  subtitle?: string;
  rationale?: string;
  tree?: RawAiNode;
  root?: RawAiNode;
}

export type FreeformLlmStudioTurn =
  | {
      kind: "reply";
      message: string;
    }
  | {
      kind: "variations";
      summary: string;
      variations: FreeformVariationPayload[];
    };

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

function toCssLen(v: unknown, fallback = "0px"): string {
  if (typeof v === "number" && Number.isFinite(v)) return `${v}px`;
  if (typeof v === "string" && v.trim()) {
    const s = v.trim();
    if (/^\d+(\.\d+)?$/.test(s)) return `${s}px`;
    return s;
  }
  return fallback;
}

function expandPadding(raw: RawAiNode): {
  paddingTop: string;
  paddingRight: string;
  paddingBottom: string;
  paddingLeft: string;
} {
  const src = (raw.stack ?? raw.grid ?? {}) as Record<string, unknown>;
  let top = raw.paddingTop ?? src.paddingTop;
  let right = raw.paddingRight ?? src.paddingRight;
  let bottom = raw.paddingBottom ?? src.paddingBottom;
  let left = raw.paddingLeft ?? src.paddingLeft;

  const pad = raw.padding ?? src.padding;
  if (pad !== undefined) {
    if (typeof pad === "number") {
      top ??= `${pad}px`;
      right ??= `${pad}px`;
      bottom ??= `${pad}px`;
      left ??= `${pad}px`;
    } else if (typeof pad === "string") {
      const parts = pad.trim().split(/\s+/).filter(Boolean);
      if (parts.length === 1) {
        top ??= parts[0];
        right ??= parts[0];
        bottom ??= parts[0];
        left ??= parts[0];
      } else if (parts.length === 2) {
        top ??= parts[0];
        bottom ??= parts[0];
        right ??= parts[1];
        left ??= parts[1];
      } else if (parts.length === 3) {
        top ??= parts[0];
        right ??= parts[1];
        left ??= parts[1];
        bottom ??= parts[2];
      } else if (parts.length >= 4) {
        top ??= parts[0];
        right ??= parts[1];
        bottom ??= parts[2];
        left ??= parts[3];
      }
    } else if (typeof pad === "object" && pad !== null) {
      const po = pad as Record<string, unknown>;
      top ??= po.top as string | number | undefined;
      right ??= po.right as string | number | undefined;
      bottom ??= po.bottom as string | number | undefined;
      left ??= po.left as string | number | undefined;
    }
  }

  return {
    paddingTop: toCssLen(top, "0px"),
    paddingRight: toCssLen(right, "0px"),
    paddingBottom: toCssLen(bottom, "0px"),
    paddingLeft: toCssLen(left, "0px"),
  };
}

function normalizeNodeType(raw: RawAiNode): "stack" | "grid" | "text" | "vector" | "instance" {
  const t = String(raw.type ?? "").toLowerCase().trim();
  if (t === "instance" || t === "component" || t === "component-instance") {
    return "instance";
  }
  if (!t && (raw.componentId || raw.instance)) {
    return "instance";
  }
  if (t === "grid") return "grid";
  if (t === "vector" || t === "svg" || t === "icon" || t === "shape" || t === "path") {
    return "vector";
  }
  if (
    t === "text" ||
    t === "p" ||
    t === "span" ||
    t === "h1" ||
    t === "h2" ||
    t === "h3" ||
    t === "label" ||
    t === "heading"
  ) {
    return "text";
  }
  if (
    !t &&
    (typeof raw.content === "string" || typeof raw.text === "string") &&
    (!raw.children || raw.children.length === 0)
  ) {
    return "text";
  }
  if (!t && (raw.pathData || raw.d || raw.vector)) {
    return "vector";
  }
  return "stack";
}

function normalizeAlign(val: unknown): "start" | "center" | "end" | "stretch" | "baseline" {
  const s = String(val ?? "").toLowerCase();
  if (s === "center") return "center";
  if (s === "end" || s === "flex-end" || s === "right" || s === "bottom") return "end";
  if (s === "stretch") return "stretch";
  if (s === "baseline") return "baseline";
  return "start";
}

function normalizeJustify(val: unknown): "start" | "center" | "end" | "between" | "around" {
  const s = String(val ?? "").toLowerCase();
  if (s === "center") return "center";
  if (s === "end" || s === "flex-end" || s === "right") return "end";
  if (s === "between" || s === "space-between") return "between";
  if (s === "around" || s === "space-around") return "around";
  return "start";
}

function parseSizingAxis(
  val: unknown,
  defaultMode: SizingMode
): { mode: SizingMode; px?: number } {
  if (typeof val === "number" && Number.isFinite(val) && val > 0) {
    return { mode: "fixed", px: Math.round(val) };
  }
  if (typeof val === "string") {
    const s = val.trim().toLowerCase();
    if (s === "hug" || s === "fit" || s === "fit-content" || s === "auto") {
      return { mode: "hug" };
    }
    if (s === "fill" || s === "100%" || s === "full" || s === "flex") {
      return { mode: "fill" };
    }
    const pxMatch = s.match(/^(\d+(?:\.\d+)?)\s*px$/);
    if (pxMatch) {
      return { mode: "fixed", px: Math.round(Number(pxMatch[1])) };
    }
  }
  return { mode: defaultMode };
}

function extractStyles(raw: RawAiNode): StyleProps {
  const nested = (raw.styles && typeof raw.styles === "object" ? raw.styles : {}) as Record<
    string,
    unknown
  >;
  const pick = <T,>(k: keyof RawAiNode): T | undefined =>
    (nested[k as string] ?? raw[k]) as T | undefined;

  const out: StyleProps = {};
  const bg = pick<string>("background") ?? (nested.backgroundColor as string | undefined);
  if (typeof bg === "string" && bg.trim()) {
    if (/gradient\(/i.test(bg)) {
      out.backgroundGradient = bg.trim();
    } else {
      out.background = bg.trim();
    }
  }
  const grad = pick<string>("backgroundGradient");
  if (typeof grad === "string" && grad.trim()) out.backgroundGradient = grad.trim();

  const color = pick<string>("color");
  if (typeof color === "string" && color.trim()) out.color = color.trim();

  const opacity = pick<number>("opacity");
  if (typeof opacity === "number" && Number.isFinite(opacity)) {
    out.opacity = Math.max(0, Math.min(1, opacity));
  }

  const radius = pick<string | number>("borderRadius");
  if (radius !== undefined) out.borderRadius = toCssLen(radius, "0px");

  const borderColor = pick<string>("borderColor");
  if (typeof borderColor === "string" && borderColor.trim()) {
    out.borderColor = borderColor.trim();
  }
  const borderWidth = pick<number>("borderWidth");
  if (typeof borderWidth === "number" && Number.isFinite(borderWidth)) {
    out.borderWidth = Math.max(0, Math.min(12, borderWidth));
  } else if (out.borderColor && out.borderWidth === undefined) {
    out.borderWidth = 1;
  }

  const borderStyle = pick<"solid" | "dashed" | "dotted">("borderStyle");
  if (borderStyle === "solid" || borderStyle === "dashed" || borderStyle === "dotted") {
    out.borderStyle = borderStyle;
  }

  const shadow = pick<string>("boxShadow");
  if (typeof shadow === "string" && shadow.trim()) out.boxShadow = shadow.trim();

  const blur = pick<number>("backdropBlur");
  if (typeof blur === "number" && Number.isFinite(blur)) out.backdropBlur = blur;

  const overflow = pick<"visible" | "hidden" | "auto">("overflow");
  if (overflow === "visible" || overflow === "hidden") out.overflow = overflow;

  const cursor = pick<string>("cursor");
  if (typeof cursor === "string" && cursor.trim()) out.cursor = cursor.trim();

  return out;
}

function resolveComponentRef(
  raw: RawAiNode,
  components?: Record<string, ComponentDefinition>
): ComponentDefinition | null {
  if (!components) return null;
  const instObj = (raw.instance && typeof raw.instance === "object" ? raw.instance : {}) as Record<
    string,
    unknown
  >;
  const refId = String(raw.componentId ?? instObj.componentId ?? "").trim();
  if (refId && components[refId]) return components[refId];

  const refName = String(raw.componentName ?? raw.name ?? refId).trim().toLowerCase();
  if (!refName) return null;
  const list = Object.values(components);
  return (
    list.find((c) => c.id.toLowerCase() === refName) ??
    list.find((c) => c.name.toLowerCase() === refName) ??
    list.find(
      (c) =>
        c.name.toLowerCase().includes(refName) || refName.includes(c.name.toLowerCase())
    ) ??
    null
  );
}

export function hydrateNodeTree(
  raw: RawAiNode,
  parentId: string | null,
  nodesOut: Record<string, SceneNode>,
  prefix: string,
  counter: { n: number },
  tokens: DesignTokens,
  depth = 0,
  components?: Record<string, ComponentDefinition>
): string {
  const id = `${prefix}_${counter.n++}`;
  let type = normalizeNodeType(raw);
  const styles = extractStyles(raw);

  // Resolve nested reusable Component Instance first
  if (type === "instance") {
    const comp = resolveComponentRef(raw, components);
    if (comp) {
      const instObj = (raw.instance && typeof raw.instance === "object" ? raw.instance : {}) as Record<
        string,
        unknown
      >;
      const rawProps = (raw.props ??
        raw.propOverrides ??
        instObj.propOverrides ??
        instObj.props ??
        {}) as Record<string, unknown>;
      const rawVariant = (raw.variant ??
        raw.variantSelection ??
        instObj.variantSelection ??
        {}) as Record<string, string>;

      const propOverrides: Record<string, string | boolean> = {};
      const validPropKeys = new Set(comp.props.map((p) => p.key));
      const firstTextProp = comp.props.find((p) => p.type === "text");

      for (const [k, v] of Object.entries(rawProps)) {
        if (typeof v !== "string" && typeof v !== "boolean") continue;
        if (validPropKeys.has(k)) {
          propOverrides[k] = v;
        } else if (
          typeof v === "string" &&
          firstTextProp &&
          /^(?:label|text|title|content|cta|caption)$/i.test(k) &&
          !(firstTextProp.key in propOverrides)
        ) {
          propOverrides[firstTextProp.key] = v;
        }
      }

      // Also support inline `content` shorthand on an instance node
      if (
        typeof raw.content === "string" &&
        raw.content.trim() &&
        firstTextProp &&
        !(firstTextProp.key in propOverrides)
      ) {
        propOverrides[firstTextProp.key] = raw.content.trim();
      }

      const sizingObj = (raw.sizing && typeof raw.sizing === "object" ? raw.sizing : {}) as Record<
        string,
        unknown
      >;
      const wParsed = parseSizingAxis(raw.width ?? sizingObj.width ?? sizingObj.widthMode, "hug");
      const hParsed = parseSizingAxis(raw.height ?? sizingObj.height ?? sizingObj.heightMode, "hug");

      nodesOut[id] = {
        id,
        name: raw.name?.trim() || comp.name,
        type: "instance",
        parentId,
        children: [],
        sizing: {
          widthMode: wParsed.mode,
          heightMode: hParsed.mode,
          ...(wParsed.px ? { width: wParsed.px } : {}),
          ...(hParsed.px ? { height: hParsed.px } : {}),
        },
        positioning: { mode: "flow" },
        styles,
        instance: {
          componentId: comp.id,
          variantSelection: { ...comp.defaultVariant, ...rawVariant },
          propOverrides,
          nodeOverrides: {},
          slotChildren: {},
        },
      };
      return id;
    }
    // Unknown componentId fallback: gracefully render as stack so nothing breaks
    type = "stack";
  }

  const sizingObj = (raw.sizing && typeof raw.sizing === "object" ? raw.sizing : {}) as Record<
    string,
    unknown
  >;
  const defaultWMode: SizingMode =
    type === "text" || type === "vector" ? "hug" : depth === 0 ? "hug" : "fill";
  const wParsed = parseSizingAxis(
    raw.width ?? sizingObj.width ?? sizingObj.widthMode,
    defaultWMode
  );
  const hParsed = parseSizingAxis(raw.height ?? sizingObj.height ?? sizingObj.heightMode, "hug");

  const sizing: SceneNode["sizing"] = {
    widthMode:
      sizingObj.widthMode === "hug" ||
      sizingObj.widthMode === "fill" ||
      sizingObj.widthMode === "fixed"
        ? sizingObj.widthMode
        : wParsed.mode,
    heightMode:
      sizingObj.heightMode === "hug" ||
      sizingObj.heightMode === "fill" ||
      sizingObj.heightMode === "fixed"
        ? sizingObj.heightMode
        : hParsed.mode,
    width: typeof sizingObj.width === "number" ? sizingObj.width : wParsed.px,
    height: typeof sizingObj.height === "number" ? sizingObj.height : hParsed.px,
    maxWidth:
      typeof (raw.maxWidth ?? sizingObj.maxWidth) === "number"
        ? Number(raw.maxWidth ?? sizingObj.maxWidth)
        : undefined,
    minWidth:
      typeof (raw.minWidth ?? sizingObj.minWidth) === "number"
        ? Number(raw.minWidth ?? sizingObj.minWidth)
        : undefined,
    minHeight:
      typeof (raw.minHeight ?? sizingObj.minHeight) === "number"
        ? Number(raw.minHeight ?? sizingObj.minHeight)
        : undefined,
  };

  const stateStyles: SceneNode["stateStyles"] = {};
  if (raw.hoverStyles && typeof raw.hoverStyles === "object") {
    stateStyles.hover = extractStyles({ styles: raw.hoverStyles });
  }
  if (raw.activeStyles && typeof raw.activeStyles === "object") {
    stateStyles.active = extractStyles({ styles: raw.activeStyles });
  }

  const cleanFx = sanitizeFxSpec(raw.fx);
  const cleanShader = sanitizeShaderSpec(raw.shader);
  const cleanMotion = sanitizeMotionSpec(raw.motion);
  const cleanWidget = sanitizeWidgetSpec(raw.widget);
  const cleanDials = sanitizeDialsSpec(raw.dials);

  const base: SceneNode = {
    id,
    name: raw.name?.trim() || (type === "text" ? "Text" : type === "vector" ? "Icon" : "Container"),
    type,
    parentId,
    children: [],
    sizing,
    positioning: { mode: "flow" },
    styles,
    ...(Object.keys(stateStyles).length > 0 ? { stateStyles } : {}),
    ...(cleanFx ? { fx: cleanFx } : {}),
    ...(cleanShader ? { shader: cleanShader } : {}),
    ...(cleanMotion ? { motion: cleanMotion } : {}),
    ...(cleanWidget ? { widget: cleanWidget } : {}),
    ...(cleanDials ? { dials: cleanDials } : {}),
  };

  if (type === "text") {
    const textObj =
      typeof raw.text === "object" && raw.text !== null ? raw.text : undefined;
    const textStyleObj = (textObj?.style ?? {}) as Record<string, unknown>;
    const content =
      typeof raw.content === "string"
        ? raw.content
        : typeof raw.text === "string"
          ? raw.text
          : typeof textObj?.content === "string"
            ? textObj.content
            : "Label";

    const validToken =
      typeof (raw.typographyTokenId ?? textStyleObj.typographyTokenId) === "string" &&
      tokens.typography.some(
        (t) => t.id === (raw.typographyTokenId ?? textStyleObj.typographyTokenId)
      )
        ? String(raw.typographyTokenId ?? textStyleObj.typographyTokenId)
        : undefined;

    const textStyle: TextStyleSpec = {
      typographyTokenId: validToken,
      fontFamily:
        typeof (raw.fontFamily ?? textStyleObj.fontFamily) === "string"
          ? String(raw.fontFamily ?? textStyleObj.fontFamily)
          : undefined,
      fontSize:
        typeof (raw.fontSize ?? textStyleObj.fontSize) === "number"
          ? Number(raw.fontSize ?? textStyleObj.fontSize)
          : validToken
            ? undefined
            : 15,
      fontWeight:
        typeof (raw.fontWeight ?? textStyleObj.fontWeight) === "number"
          ? Number(raw.fontWeight ?? textStyleObj.fontWeight)
          : undefined,
      lineHeight:
        typeof (raw.lineHeight ?? textStyleObj.lineHeight) === "number"
          ? Number(raw.lineHeight ?? textStyleObj.lineHeight)
          : undefined,
      letterSpacing:
        typeof (raw.letterSpacing ?? textStyleObj.letterSpacing) === "number"
          ? Number(raw.letterSpacing ?? textStyleObj.letterSpacing)
          : undefined,
      textAlign: (raw.textAlign ?? textStyleObj.textAlign) as TextStyleSpec["textAlign"],
      textTransform: (raw.textTransform ??
        textStyleObj.textTransform) as TextStyleSpec["textTransform"],
      italic:
        typeof (raw.italic ?? textStyleObj.italic) === "boolean"
          ? Boolean(raw.italic ?? textStyleObj.italic)
          : undefined,
    };

    if (!base.styles.color) {
      base.styles.color = "var(--color-text)";
    }
    base.text = { content, style: textStyle };
    nodesOut[id] = base;
    return id;
  }

  if (type === "vector") {
    const vecObj = (raw.vector ?? {}) as Record<string, unknown>;
    let vbW = 24;
    let vbH = 24;
    const rawVb = raw.viewBox ?? vecObj.viewBox;
    if (typeof rawVb === "string") {
      const nums = rawVb.trim().split(/\s+/).map(Number);
      if (nums.length === 4 && nums[2] > 0 && nums[3] > 0) {
        vbW = nums[2];
        vbH = nums[3];
      }
    } else if (rawVb && typeof rawVb === "object") {
      const vo = rawVb as { width?: number; height?: number };
      if (vo.width) vbW = vo.width;
      if (vo.height) vbH = vo.height;
    }

    const pathData =
      String(raw.pathData ?? raw.d ?? vecObj.pathData ?? "").trim() ||
      "M 5 12 H 19 M 13 6 L 19 12 L 13 18";

    if (base.sizing.widthMode !== "fixed") {
      base.sizing = { widthMode: "fixed", heightMode: "fixed", width: 18, height: 18 };
    }
    base.vector = {
      shapeKind: "path",
      viewBox: { width: vbW, height: vbH },
      pathData,
      fill: String(raw.fill ?? vecObj.fill ?? "none"),
      stroke: String(raw.stroke ?? vecObj.stroke ?? "currentColor"),
      strokeWidth:
        typeof (raw.strokeWidth ?? vecObj.strokeWidth) === "number"
          ? Number(raw.strokeWidth ?? vecObj.strokeWidth)
          : 2,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    };
    nodesOut[id] = base;
    return id;
  }

  const pad = expandPadding(raw);

  if (type === "grid") {
    const gObj = (raw.grid ?? {}) as Record<string, unknown>;
    const cols = Number(raw.columns ?? gObj.columns ?? 3);
    base.grid = {
      columns: Number.isFinite(cols) && cols >= 1 ? Math.min(6, Math.round(cols)) : 3,
      gap: toCssLen(raw.gap ?? gObj.gap, "16px"),
      rowGap: raw.rowGap || gObj.rowGap ? toCssLen(raw.rowGap ?? gObj.rowGap, "16px") : undefined,
      ...pad,
      align: normalizeAlign(raw.align ?? gObj.align ?? "stretch") === "baseline"
        ? "stretch"
        : (normalizeAlign(raw.align ?? gObj.align ?? "stretch") as
            | "start"
            | "center"
            | "end"
            | "stretch"),
    };
  } else {
    const sObj = (raw.stack ?? {}) as Record<string, unknown>;
    const rawDir = String(raw.direction ?? sObj.direction ?? "col").toLowerCase();
    const direction: "row" | "col" =
      rawDir === "row" || rawDir === "horizontal" || rawDir === "h" ? "row" : "col";
    base.stack = {
      direction,
      gap: toCssLen(raw.gap ?? sObj.gap, "12px"),
      ...pad,
      align: normalizeAlign(raw.align ?? sObj.align ?? (direction === "row" ? "center" : "stretch")),
      justify: normalizeJustify(raw.justify ?? sObj.justify ?? "start"),
      wrap: Boolean(raw.wrap ?? sObj.wrap ?? false),
    };
  }

  nodesOut[id] = base;

  if (Array.isArray(raw.children) && depth < 10) {
    for (const childRaw of raw.children.slice(0, 24)) {
      if (!childRaw || typeof childRaw !== "object") continue;
      const childId = hydrateNodeTree(
        childRaw,
        id,
        nodesOut,
        prefix,
        counter,
        tokens,
        depth + 1,
        components
      );
      base.children.push(childId);
    }
  }

  return id;
}

export function hydrateFreeformVariations(
  variations: FreeformVariationPayload[],
  summary: string,
  prompt: string,
  context: AIVariationContext,
  providerLabel: string,
  workflowMode: "build-component" | "edit-component" | "build-page",
  seedRoll?: CreativeSeedRoll
): AIExplorationResult {
  const expId = uid("exp");
  const allNodes: Record<string, SceneNode> = {};
  const options: AIExplorationOption[] = [];

  const validVars = variations
    .filter((v) => v && (v.tree || v.root))
    .slice(0, 3);

  validVars.forEach((v, idx) => {
    const letter = ["A", "B", "C"][idx] ?? String(idx + 1);
    const tree = (v.tree ?? v.root)!;
    const rootNodeId = hydrateNodeTree(
      tree,
      null,
      allNodes,
      `${expId}_${letter.toLowerCase()}`,
      { n: 0 },
      context.tokens,
      0,
      context.components
    );

    const rawLabel = (v.label ?? v.directionName ?? `Direction ${letter}`)
      .replace(/^Option\s+[A-C]:\s*/i, "")
      .trim();

    options.push({
      id: `${expId}_opt_${letter.toLowerCase()}`,
      label: `Option ${letter}: ${rawLabel}`,
      subtitle: v.subtitle?.trim() || "Custom Auto Layout design",
      rationale: v.rationale?.trim() || "Crafted specifically for your prompt.",
      rootNodeId,
    });
  });

  const exploration: AIExploration = {
    id: expId,
    prompt,
    createdAt: new Date().toISOString(),
    targetSpace: context.space,
    targetPageId: context.pageId,
    targetParentId: context.targetParentId,
    replaceNodeId: context.replaceNodeId ?? null,
    workflowMode,
    ...(seedRoll ? { seed: seedRoll.seed, seedCode: seedRoll.seedCode } : {}),
    options,
    status: "active",
  };

  return {
    assistantMessage: summary || "Created 3 distinct variations tailored to your prompt.",
    provider: providerLabel,
    exploration,
    nodes: allNodes,
  };
}

/**
 * Tailored compact widget offline generator (Buttons, Inputs, Badges, Toggles, Modals, Toasts)
 * so offline fallback NEVER turns "I want a button" into a 3-card landing section — and now
 * respects the random CreativeSeedRoll so every offline run also explores fresh directions!
 */
export function generateOfflineCompactWidgetVariations(
  prompt: string,
  context: AIVariationContext,
  workflowMode: "build-component" | "edit-component" | "build-page",
  seedRoll?: CreativeSeedRoll
): AIExplorationResult | null {
  const lower = prompt.toLowerCase();

  // 1. BUTTON (Seed-driven!)
  if (/\bbuttons?\b|\bcta\b/i.test(lower) && !/\b(?:page|section|hero|pricing|navbar|footer)\b/i.test(lower)) {
    if (seedRoll) {
      const rng = createSeededRng(seedRoll.seed ^ 0x9e3779b9);
      const ctas = [
        "Start Project",
        "Launch Studio",
        "Continue",
        "Book a Sprint",
        "Deploy Now",
        "Explore System",
        "Save Changes",
        "Create Account",
        "Request Access",
      ];
      const radiusByGeom: Record<string, string> = {
        sharp: "2px",
        chamfer: "7px",
        rounded: "12px",
        pill: "999px",
      };

      const seededButtons: FreeformVariationPayload[] = seedRoll.directions.map((dir, i) => {
        const m = dir.movement;
        const labelText = ctas[Math.floor(rng() * ctas.length)] ?? "Get Started";
        const isMono = /mono/i.test(dir.fontFamily);
        const radius = radiusByGeom[m.geometry] ?? "10px";
        const children: RawAiNode[] = [];

        // Seeded micro-detail geometry
        if (i === 0 || /dot/i.test(dir.microDetail)) {
          children.push({
            type: "vector",
            name: "Status Dot",
            pathData: "M 4 0 A 4 4 0 1 0 4 8 A 4 4 0 1 0 4 0 Z",
            viewBox: { width: 8, height: 8 },
            fill: m.polarity === "accent" ? "#FFFFFF" : m.polarity === "dark" ? "#34D399" : "var(--color-accent)",
            stroke: "none",
            strokeWidth: 0,
            width: 8,
            height: 8,
          });
        }

        children.push({
          type: "text",
          name: "Label",
          content: isMono ? labelText.toUpperCase() : labelText,
          fontFamily: dir.fontFamily,
          fontSize: isMono ? 12 : /serif/i.test(dir.fontFamily) ? 16 : 14,
          fontWeight: /serif/i.test(dir.fontFamily) ? 500 : 600,
          letterSpacing: isMono ? 0.08 : undefined,
          color: m.offlineFg,
        });

        if (/arrow/i.test(dir.microDetail) || i === 1) {
          children.push({
            type: "vector",
            name: "Arrow Icon",
            pathData: "M 5 12 H 19 M 13 6 L 19 12 L 13 18",
            stroke: m.offlineFg,
            strokeWidth: 2,
            width: 15,
            height: 15,
          });
        } else if (/shortcut|keyboard/i.test(dir.microDetail)) {
          children.push({
            type: "stack",
            name: "Keycap Hint",
            direction: "row",
            padding: "2px 6px",
            width: "hug",
            styles: {
              background: m.polarity === "dark" || m.polarity === "accent" ? "rgba(255,255,255,0.16)" : "rgba(15,23,42,0.06)",
              borderRadius: "4px",
            },
            children: [
              {
                type: "text",
                name: "Key",
                content: "↵",
                fontFamily: "JetBrains Mono",
                fontSize: 11,
                fontWeight: 600,
                color: m.offlineFg,
              },
            ],
          });
        }

        return {
          label: m.name,
          subtitle: `${m.polarity} · ${m.geometry} · ${dir.fontFamily}`,
          rationale: `${m.craftNotes}`,
          tree: {
            type: "stack",
            name: `${m.name} Button`,
            direction: "row",
            gap: "10px",
            padding: m.geometry === "pill" ? "13px 24px" : "12px 22px",
            align: "center",
            justify: "center",
            width: "hug",
            styles: {
              background: m.offlineBg,
              borderRadius: radius,
              borderColor: m.offlineBorder,
              borderWidth: m.offlineBorderWidth,
              boxShadow: m.offlineShadow,
              cursor: "pointer",
            },
            hoverStyles: { background: m.offlineHoverBg },
            children,
          },
        };
      });

      return hydrateFreeformVariations(
        seededButtons,
        `Rolled **${seedRoll.seedCode}** to explore 3 distinct button directions within your Design System: ${seedRoll.directions.map((d) => d.movement.name).join(", ")}.`,
        prompt,
        context,
        "Local Studio",
        workflowMode,
        seedRoll
      );
    }

    return hydrateFreeformVariations(
      [
        {
          label: "Tactile Indigo Pill",
          subtitle: "Soft glow + arrow affordance",
          rationale: "Elevated primary CTA pill with high-contrast white label and crisp directional icon.",
          tree: {
            type: "stack",
            name: "Primary Pill Button",
            direction: "row",
            gap: "10px",
            padding: "13px 24px",
            align: "center",
            justify: "center",
            width: "hug",
            styles: {
              background: "var(--color-accent)",
              borderRadius: "999px",
              boxShadow: "0 10px 24px rgba(79, 70, 229, 0.30)",
              cursor: "pointer",
            },
            hoverStyles: { background: "var(--color-accent-hover)" },
            children: [
              {
                type: "text",
                name: "Label",
                content: "Get Started",
                fontFamily: "Inter",
                fontSize: 14,
                fontWeight: 600,
                color: "#FFFFFF",
              },
              {
                type: "vector",
                name: "Arrow Icon",
                pathData: "M 5 12 H 19 M 13 6 L 19 12 L 13 18",
                stroke: "#FFFFFF",
                strokeWidth: 2,
                width: 16,
                height: 16,
              },
            ],
          },
        },
        {
          label: "Swiss Brutalist Ink",
          subtitle: "Sharp corners + offset shadow",
          rationale: "Architectural high-contrast obsidian button with monospace tracking and crisp hard drop shadow.",
          tree: {
            type: "stack",
            name: "Swiss Ink Button",
            direction: "row",
            gap: "12px",
            padding: "13px 26px",
            align: "center",
            justify: "center",
            width: "hug",
            styles: {
              background: "#0F172A",
              borderRadius: "4px",
              borderWidth: 1,
              borderColor: "#0F172A",
              boxShadow: "4px 4px 0px #4F46E5",
              cursor: "pointer",
            },
            hoverStyles: { background: "#1E293B" },
            children: [
              {
                type: "text",
                name: "Label",
                content: "LAUNCH STUDIO",
                fontFamily: "JetBrains Mono",
                fontSize: 12,
                fontWeight: 600,
                letterSpacing: 0.08,
                color: "#FFFFFF",
              },
            ],
          },
        },
        {
          label: "Editorial Outline",
          subtitle: "Hairline border + status dot",
          rationale: "Understated light-surface button with live emerald dot accent and subtle tactile border.",
          tree: {
            type: "stack",
            name: "Editorial Outline Button",
            direction: "row",
            gap: "10px",
            padding: "12px 22px",
            align: "center",
            justify: "center",
            width: "hug",
            styles: {
              background: "#FFFFFF",
              borderRadius: "10px",
              borderWidth: 1,
              borderColor: "rgba(15, 23, 42, 0.16)",
              boxShadow: "0 2px 6px rgba(15, 23, 42, 0.06)",
              cursor: "pointer",
            },
            hoverStyles: {
              background: "#F8FAFC",
              borderColor: "rgba(79, 70, 229, 0.45)",
            },
            children: [
              {
                type: "vector",
                name: "Status Dot",
                pathData: "M 5 0 A 5 5 0 1 0 5 10 A 5 5 0 1 0 5 0 Z",
                viewBox: { width: 10, height: 10 },
                fill: "#059669",
                stroke: "none",
                strokeWidth: 0,
                width: 8,
                height: 8,
              },
              {
                type: "text",
                name: "Label",
                content: "Book a Sprint",
                fontFamily: "Space Grotesk",
                fontSize: 14,
                fontWeight: 600,
                color: "#0F172A",
              },
            ],
          },
        },
      ],
      "Designed 3 standalone button directions: a tactile glowing indigo pill, a sharp Swiss brutalist ink button, and an understated editorial outline button.",
      prompt,
      context,
      "Local Studio",
      workflowMode
    );
  }

  // 2. INPUT / SEARCH BAR
  if (/\b(?:input|search\s*bar|search\s*box|text\s*field|field)\b/i.test(lower) && !/\bpage\b/i.test(lower)) {
    return hydrateFreeformVariations(
      [
        {
          label: "Command Search Bar",
          subtitle: "Icon + placeholder + ⌘K badge",
          rationale: "Linear-grade spotlight search input with keyboard hint chip.",
          tree: {
            type: "stack",
            name: "Command Search Input",
            direction: "row",
            gap: "12px",
            padding: "11px 14px",
            align: "center",
            justify: "between",
            width: 360,
            styles: {
              background: "#FFFFFF",
              borderRadius: "12px",
              borderWidth: 1,
              borderColor: "rgba(15, 23, 42, 0.14)",
              boxShadow: "0 4px 16px rgba(15, 23, 42, 0.06)",
            },
            children: [
              {
                type: "stack",
                name: "Left Group",
                direction: "row",
                gap: "10px",
                align: "center",
                width: "hug",
                children: [
                  {
                    type: "vector",
                    name: "Search Icon",
                    pathData: "M 11 19 A 8 8 0 1 0 11 3 A 8 8 0 1 0 11 19 Z M 21 21 L 16.65 16.65",
                    stroke: "#64748B",
                    strokeWidth: 2,
                    width: 16,
                    height: 16,
                  },
                  {
                    type: "text",
                    name: "Placeholder",
                    content: "Search components, tokens…",
                    fontSize: 13,
                    color: "#64748B",
                  },
                ],
              },
              {
                type: "stack",
                name: "Shortcut Chip",
                direction: "row",
                padding: "3px 7px",
                width: "hug",
                styles: {
                  background: "#F1F5F9",
                  borderRadius: "6px",
                  borderWidth: 1,
                  borderColor: "rgba(15, 23, 42, 0.08)",
                },
                children: [
                  {
                    type: "text",
                    name: "Key",
                    content: "⌘K",
                    fontFamily: "JetBrains Mono",
                    fontSize: 11,
                    fontWeight: 600,
                    color: "#475569",
                  },
                ],
              },
            ],
          },
        },
        {
          label: "Pill Capture Input",
          subtitle: "Inline input + embedded CTA",
          rationale: "Soft rounded pill well with an embedded high-contrast submit pill.",
          tree: {
            type: "stack",
            name: "Pill Email Input",
            direction: "row",
            gap: "10px",
            padding: "6px 6px 6px 18px",
            align: "center",
            justify: "between",
            width: 390,
            styles: {
              background: "#F8FAFC",
              borderRadius: "999px",
              borderWidth: 1,
              borderColor: "rgba(15, 23, 42, 0.12)",
            },
            children: [
              {
                type: "text",
                name: "Placeholder",
                content: "you@studio.design",
                fontSize: 13,
                color: "#64748B",
              },
              {
                type: "stack",
                name: "Submit Pill",
                direction: "row",
                padding: "9px 18px",
                width: "hug",
                styles: {
                  background: "#0F172A",
                  borderRadius: "999px",
                  cursor: "pointer",
                },
                children: [
                  {
                    type: "text",
                    name: "CTA",
                    content: "Join Waitlist",
                    fontSize: 12,
                    fontWeight: 600,
                    color: "#FFFFFF",
                  },
                ],
              },
            ],
          },
        },
        {
          label: "Labeled Editorial Field",
          subtitle: "Stacked micro-label + focus ring",
          rationale: "Precision form field with uppercase monospace label and indigo active focus outline.",
          tree: {
            type: "stack",
            name: "Labeled Input Group",
            direction: "col",
            gap: "6px",
            width: 340,
            children: [
              {
                type: "text",
                name: "Field Label",
                content: "WORK EMAIL",
                fontFamily: "JetBrains Mono",
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: 0.08,
                color: "#475569",
              },
              {
                type: "stack",
                name: "Input Box",
                direction: "row",
                padding: "11px 14px",
                width: "fill",
                styles: {
                  background: "#FFFFFF",
                  borderRadius: "8px",
                  borderWidth: 2,
                  borderColor: "var(--color-accent)",
                  boxShadow: "0 0 0 4px rgba(79, 70, 229, 0.10)",
                },
                children: [
                  {
                    type: "text",
                    name: "Value",
                    content: "elena@kinetic.studio",
                    fontSize: 14,
                    color: "#0F172A",
                  },
                ],
              },
            ],
          },
        },
      ],
      "Designed 3 standalone input components: a command search bar with ⌘K chip, a pill email capture input, and an editorial labeled form field.",
      prompt,
      context,
      "Local Studio",
      workflowMode
    );
  }

  // 3. BADGE / PILL / TAG / TOAST
  if (/\b(?:badge|tag|chip|pill|toast|notification)\b/i.test(lower) && !/\bpage\b/i.test(lower)) {
    return hydrateFreeformVariations(
      [
        {
          label: "Live Status Pill",
          subtitle: "Tinted emerald + live dot",
          rationale: "Compact high-legibility status badge.",
          tree: {
            type: "stack",
            name: "Status Badge",
            direction: "row",
            gap: "8px",
            padding: "6px 14px",
            align: "center",
            width: "hug",
            styles: {
              background: "rgba(5, 150, 105, 0.10)",
              borderRadius: "999px",
              borderWidth: 1,
              borderColor: "rgba(5, 150, 105, 0.25)",
            },
            children: [
              {
                type: "vector",
                name: "Dot",
                pathData: "M 5 0 A 5 5 0 1 0 5 10 A 5 5 0 1 0 5 0 Z",
                viewBox: { width: 10, height: 10 },
                fill: "#059669",
                stroke: "none",
                strokeWidth: 0,
                width: 7,
                height: 7,
              },
              {
                type: "text",
                name: "Label",
                content: "SYSTEM ONLINE",
                fontFamily: "JetBrains Mono",
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: 0.06,
                color: "#047857",
              },
            ],
          },
        },
        {
          label: "Obsidian Toast Bar",
          subtitle: "High-contrast dark notification",
          rationale: "Crisp dark floating toast with emerald check and subtle action.",
          tree: {
            type: "stack",
            name: "Toast Notification",
            direction: "row",
            gap: "14px",
            padding: "12px 18px",
            align: "center",
            width: "hug",
            styles: {
              background: "#0F172A",
              borderRadius: "14px",
              boxShadow: "0 16px 36px rgba(15, 23, 42, 0.25)",
            },
            children: [
              {
                type: "text",
                name: "Message",
                content: "Component synced to Design System",
                fontSize: 13,
                fontWeight: 500,
                color: "#FFFFFF",
              },
              {
                type: "text",
                name: "Undo",
                content: "Undo",
                fontSize: 12,
                fontWeight: 600,
                color: "#818CF8",
              },
            ],
          },
        },
        {
          label: "Indigo Release Chip",
          subtitle: "Two-part version + label pill",
          rationale: "Announcement pill pairing a solid accent version tag with crisp copy.",
          tree: {
            type: "stack",
            name: "Release Pill",
            direction: "row",
            gap: "8px",
            padding: "4px 12px 4px 5px",
            align: "center",
            width: "hug",
            styles: {
              background: "#FFFFFF",
              borderRadius: "999px",
              borderWidth: 1,
              borderColor: "rgba(15, 23, 42, 0.12)",
              boxShadow: "0 2px 8px rgba(15, 23, 42, 0.05)",
            },
            children: [
              {
                type: "stack",
                name: "Version Tag",
                direction: "row",
                padding: "3px 8px",
                width: "hug",
                styles: {
                  background: "var(--color-accent)",
                  borderRadius: "999px",
                },
                children: [
                  {
                    type: "text",
                    name: "Ver",
                    content: "v2.4",
                    fontFamily: "JetBrains Mono",
                    fontSize: 10,
                    fontWeight: 700,
                    color: "#FFFFFF",
                  },
                ],
              },
              {
                type: "text",
                name: "Copy",
                content: "Variable Fonts & Booleans",
                fontSize: 12,
                fontWeight: 500,
                color: "#0F172A",
              },
            ],
          },
        },
      ],
      "Designed 3 compact badge/notification directions: a live emerald status pill, a floating dark toast bar, and a two-part release chip.",
      prompt,
      context,
      "Local Studio",
      workflowMode
    );
  }

  return null;
}

/**
 * Fully seed-driven offline section generator so even when Local Studio runs offline
 * (without an LLM), every Re-roll Seed produces genuinely different structures,
 * surface polarities, typography pairings, and corner grammars!
 */
export function generateOfflineSeededSectionVariations(
  prompt: string,
  context: AIVariationContext,
  workflowMode: "build-component" | "edit-component" | "build-page",
  seedRoll: CreativeSeedRoll
): AIExplorationResult {
  const rng = createSeededRng(seedRoll.seed ^ 0x517cc1b7);
  const cleanTitle =
    prompt
      .trim()
      .replace(/^(?:create|build|make|design|generate|give me|i want|let'?s do)\s+(?:a|an|some|the)?\s*/i, "")
      .replace(/[.!?]+$/, "")
      .slice(0, 64) || "Studio Component";
  const titled = cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1);

  const radiusByGeom: Record<string, string> = {
    sharp: "2px",
    chamfer: "8px",
    rounded: "16px",
    pill: "24px",
  };

  const layouts: Array<"split" | "centered" | "rows" | "grid3"> = [
    "split",
    "centered",
    "rows",
    "grid3",
  ];
  // Shuffle layouts deterministically with seed
  for (let i = layouts.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [layouts[i], layouts[j]] = [layouts[j], layouts[i]];
  }

  const variations: FreeformVariationPayload[] = seedRoll.directions.map((dir, idx) => {
    const m = dir.movement;
    const layout = layouts[idx % layouts.length];
    const outerRadius = radiusByGeom[m.geometry] ?? "14px";
    const cardRadius = m.geometry === "sharp" ? "2px" : m.geometry === "chamfer" ? "6px" : "12px";
    const isDark = m.polarity === "dark" || m.polarity === "accent";
    const innerCardBg = isDark ? "rgba(255,255,255,0.07)" : "var(--color-surface)";
    const innerCardBorder = isDark ? "rgba(255,255,255,0.14)" : "var(--color-border)";
    const ctaBg = m.polarity === "accent" ? "#FFFFFF" : "var(--color-accent)";
    const ctaFg = m.polarity === "accent" ? "var(--color-accent)" : "#FFFFFF";

    const eyebrowNode: RawAiNode = {
      type: "text",
      name: "Eyebrow",
      content: `${seedRoll.seedCode} · ${m.name.toUpperCase()}`,
      fontFamily: "JetBrains Mono",
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: 0.08,
      color: isDark ? "rgba(255,255,255,0.72)" : "var(--color-accent)",
    };

    const headlineNode: RawAiNode = {
      type: "text",
      name: "Headline",
      content: titled,
      fontFamily: dir.fontFamily,
      fontSize: layout === "centered" ? 44 : 36,
      fontWeight: /serif/i.test(dir.fontFamily) ? 500 : 700,
      lineHeight: 1.08,
      textAlign: layout === "centered" ? "center" : "left",
      color: m.offlineFg,
    };

    const bodyNode: RawAiNode = {
      type: "text",
      name: "Subcopy",
      content: `${m.craftNotes} Bound cleanly to your active Design System tokens.`,
      fontFamily: "Inter",
      fontSize: 15,
      lineHeight: 1.55,
      textAlign: layout === "centered" ? "center" : "left",
      color: m.offlineMuted,
    };

    const ctaRow: RawAiNode = {
      type: "stack",
      name: "Actions",
      direction: "row",
      gap: "12px",
      align: "center",
      justify: layout === "centered" ? "center" : "start",
      width: "hug",
      children: [
        {
          type: "stack",
          name: "Primary CTA",
          direction: "row",
          padding: "11px 22px",
          align: "center",
          justify: "center",
          width: "hug",
          styles: {
            background: ctaBg,
            borderRadius: m.geometry === "sharp" ? "2px" : "999px",
            cursor: "pointer",
          },
          children: [
            {
              type: "text",
              name: "CTA Label",
              content: "Explore Direction",
              fontFamily: dir.fontFamily,
              fontSize: 13,
              fontWeight: 600,
              color: ctaFg,
            },
          ],
        },
        {
          type: "stack",
          name: "Secondary Action",
          direction: "row",
          padding: "11px 18px",
          align: "center",
          justify: "center",
          width: "hug",
          styles: {
            background: "transparent",
            borderRadius: m.geometry === "sharp" ? "2px" : "999px",
            borderWidth: 1,
            borderColor: innerCardBorder,
            cursor: "pointer",
          },
          children: [
            {
              type: "text",
              name: "Secondary Label",
              content: "Inspect Tokens",
              fontFamily: "Inter",
              fontSize: 13,
              fontWeight: 500,
              color: m.offlineFg,
            },
          ],
        },
      ],
    };

    let bodyStructure: RawAiNode[];
    if (layout === "split") {
      bodyStructure = [
        {
          type: "grid",
          name: "Split Grid",
          columns: 2,
          gap: "28px",
          width: "fill",
          align: "center",
          children: [
            {
              type: "stack",
              name: "Lead Column",
              direction: "col",
              gap: "16px",
              width: "fill",
              children: [eyebrowNode, headlineNode, bodyNode, ctaRow],
            },
            {
              type: "stack",
              name: "Focal Stage Card",
              direction: "col",
              gap: "14px",
              padding: "24px",
              width: "fill",
              styles: {
                background: innerCardBg,
                borderRadius: cardRadius,
                borderWidth: 1,
                borderColor: innerCardBorder,
              },
              children: [
                {
                  type: "text",
                  name: "Stage Metric",
                  content: "98.4%",
                  fontFamily: dir.fontFamily,
                  fontSize: 40,
                  fontWeight: 600,
                  color: m.offlineFg,
                },
                {
                  type: "text",
                  name: "Stage Caption",
                  content: "Interactive token-bound Auto Layout stage ready for refinement.",
                  fontSize: 13,
                  color: m.offlineMuted,
                },
              ],
            },
          ],
        },
      ];
    } else if (layout === "centered") {
      bodyStructure = [
        {
          type: "stack",
          name: "Centered Hero Stack",
          direction: "col",
          gap: "18px",
          align: "center",
          width: "fill",
          children: [eyebrowNode, headlineNode, bodyNode, ctaRow],
        },
      ];
    } else if (layout === "rows") {
      bodyStructure = [
        eyebrowNode,
        headlineNode,
        {
          type: "stack",
          name: "Editorial Rows",
          direction: "col",
          gap: "10px",
          width: "fill",
          children: [
            { idx: "01", title: "Live Token Harmony", desc: "Bound directly to active colors, radii, and type scales." },
            { idx: "02", title: "Strict Auto Layout", desc: "Pure Flexbox and CSS Grid flow across all breakpoints." },
          ].map((row) => ({
            type: "stack",
            name: `Row ${row.idx}`,
            direction: "row",
            gap: "18px",
            padding: "16px 20px",
            align: "center",
            justify: "between",
            width: "fill",
            styles: {
              background: innerCardBg,
              borderRadius: cardRadius,
              borderWidth: 1,
              borderColor: innerCardBorder,
            },
            children: [
              {
                type: "text",
                name: "Index",
                content: row.idx,
                fontFamily: "JetBrains Mono",
                fontSize: 12,
                fontWeight: 600,
                color: isDark ? "rgba(255,255,255,0.65)" : "var(--color-accent)",
              },
              {
                type: "text",
                name: "Row Title",
                content: row.title,
                fontFamily: dir.fontFamily,
                fontSize: 16,
                fontWeight: 600,
                color: m.offlineFg,
              },
              {
                type: "text",
                name: "Row Desc",
                content: row.desc,
                fontSize: 13,
                color: m.offlineMuted,
              },
            ],
          })),
        },
      ];
    } else {
      bodyStructure = [
        eyebrowNode,
        headlineNode,
        bodyNode,
        {
          type: "grid",
          name: "3-Col Spec Grid",
          columns: 3,
          gap: "16px",
          width: "fill",
          children: ["Structure", "Interaction", "Precision"].map((label, i) => ({
            type: "stack",
            name: `Tile ${i + 1}`,
            direction: "col",
            gap: "8px",
            padding: "20px",
            width: "fill",
            styles: {
              background: innerCardBg,
              borderRadius: cardRadius,
              borderWidth: 1,
              borderColor: innerCardBorder,
            },
            children: [
              {
                type: "text",
                name: "Num",
                content: `0${i + 1}`,
                fontFamily: "JetBrains Mono",
                fontSize: 11,
                fontWeight: 600,
                color: isDark ? "rgba(255,255,255,0.65)" : "var(--color-accent)",
              },
              {
                type: "text",
                name: "Title",
                content: label,
                fontFamily: dir.fontFamily,
                fontSize: 17,
                fontWeight: 600,
                color: m.offlineFg,
              },
              {
                type: "text",
                name: "Desc",
                content: "Modular Auto Layout block designed for clean code export.",
                fontSize: 13,
                color: m.offlineMuted,
              },
            ],
          })),
        },
      ];
    }

    return {
      label: m.name,
      subtitle: `${layout} · ${m.polarity} · ${dir.fontFamily}`,
      rationale: m.craftNotes,
      tree: {
        type: "stack",
        name: `${m.name} Section`,
        direction: "col",
        gap: "24px",
        padding: "44px 40px",
        width: "fill",
        styles: {
          background: m.offlineBg,
          borderRadius: outerRadius,
          borderColor: m.offlineBorder,
          borderWidth: m.offlineBorderWidth,
          boxShadow: m.offlineShadow,
        },
        children: bodyStructure,
      },
    };
  });

  return hydrateFreeformVariations(
    variations,
    `Rolled **${seedRoll.seedCode}** to explore 3 distinct directions: ${seedRoll.directions.map((d) => d.movement.name).join(", ")}.`,
    prompt,
    context,
    "Local Studio",
    workflowMode,
    seedRoll
  );
}
