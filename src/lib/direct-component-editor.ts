import type {
  DesignTokens,
  DirectNodePatch,
  SceneNode,
  StyleProps,
  TextStyleSpec,
} from "@/types/document";
import { extractJsonFromLlmOutput } from "@/lib/local-llm";
import {
  formatComponentCatalogForPrompt,
  type ComponentCatalogEntry,
} from "@/lib/freeform-ai-tree";

export interface AnnotationEditItem {
  id: string;
  targetNodeId: string;
  targetNodeName: string;
  instruction: string;
}

export interface AnnotationApplyResult {
  patches: DirectNodePatch[];
  results: Array<{
    annotationId: string;
    status: "applied" | "error";
    summary: string;
  }>;
  provider: string;
}

const NAMED_COLORS: Record<string, string> = {
  white: "#FFFFFF",
  black: "#0F172A",
  slate: "#334155",
  gray: "#64748B",
  grey: "#64748B",
  muted: "var(--color-text-muted)",
  indigo: "#4F46E5",
  accent: "var(--color-accent)",
  primary: "var(--color-accent)",
  purple: "#9333EA",
  violet: "#7C3AED",
  blue: "#2563EB",
  sky: "#0284C7",
  cyan: "#0891B2",
  teal: "#0D9488",
  emerald: "#059669",
  green: "#16A34A",
  amber: "#D97706",
  yellow: "#EAB308",
  orange: "#EA580C",
  red: "#DC2626",
  rose: "#E11D48",
  pink: "#DB2777",
  dark: "#0F172A",
  charcoal: "#18181B",
  obsidian: "#0B0C10",
  light: "#F8FAFC",
  surface: "var(--color-surface)",
  canvas: "var(--color-canvas)",
  transparent: "transparent",
};

const FONT_ALIASES: Array<{ rx: RegExp; family: string }> = [
  { rx: /\binstrument\s+serif\b/i, family: "Instrument Serif" },
  { rx: /\bplayfair(?:\s+display)?\b/i, family: "Playfair Display" },
  { rx: /\bspace\s+grotesk\b/i, family: "Space Grotesk" },
  { rx: /\bplus\s+jakarta(?:\s+sans)?\b/i, family: "Plus Jakarta Sans" },
  { rx: /\bdm\s+sans\b/i, family: "DM Sans" },
  { rx: /\bjetbrains\s+mono\b/i, family: "JetBrains Mono" },
  { rx: /\bsyne\b/i, family: "Syne" },
  { rx: /\binter\b/i, family: "Inter" },
  { rx: /\bfraunces\b/i, family: "Fraunces" },
  { rx: /\bserif\b/i, family: "Instrument Serif" },
  { rx: /\bmono(?:space)?\b/i, family: "JetBrains Mono" },
  { rx: /\bsans\b/i, family: "Inter" },
];

function extractColorFromClause(
  text: string,
  tokens: DesignTokens
): string | null {
  const hex = text.match(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/);
  if (hex) return hex[0].toUpperCase();

  const lower = text.toLowerCase();
  // Match custom color token names first
  for (const tok of tokens.colors) {
    if (lower.includes(tok.name.toLowerCase()) || lower.includes(tok.cssVar.toLowerCase())) {
      return `var(${tok.cssVar})`;
    }
  }

  for (const [name, val] of Object.entries(NAMED_COLORS)) {
    if (new RegExp(`\\b${name}\\b`, "i").test(lower)) {
      return val;
    }
  }
  return null;
}

function collectDescendantTextIds(
  rootId: string,
  nodes: Record<string, SceneNode>
): string[] {
  const out: string[] = [];
  const walk = (id: string) => {
    const n = nodes[id];
    if (!n) return;
    if (n.type === "text") out.push(id);
    for (const c of n.children) walk(c);
  };
  walk(rootId);
  return out;
}

function parsePx(val?: string, fallback = 16): number {
  if (!val) return fallback;
  const m = val.match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : fallback;
}

function findMatchingCatalogComponent(
  instruction: string,
  catalog: ComponentCatalogEntry[],
  activeComponentId?: string | null
): ComponentCatalogEntry | null {
  const usable = catalog.filter((c) => c.id !== activeComponentId);
  if (usable.length === 0) return null;
  const lower = instruction.toLowerCase();

  // 1. Exact ID or component name match
  for (const c of usable) {
    if (lower.includes(c.id.toLowerCase()) || lower.includes(c.name.toLowerCase())) {
      return c;
    }
  }

  // 2. Role keyword match ("our button", "the cta component", "badge component", "card component")
  if (/\b(?:button|btn|cta)\b/i.test(lower)) {
    const btn = usable.find((c) =>
      /\bbutton\b|\bcta\b/i.test(`${c.name} ${c.category} ${c.roleHint ?? ""}`)
    );
    if (btn) return btn;
  }
  if (/\b(?:badge|pill|chip|tag)\b/i.test(lower)) {
    const badge = usable.find((c) =>
      /\bbadge|pill|chip|tag|indicator\b/i.test(`${c.name} ${c.category} ${c.roleHint ?? ""}`)
    );
    if (badge) return badge;
  }
  if (/\b(?:metric|stat|kpi)\b/i.test(lower)) {
    const metric = usable.find((c) =>
      /\bmetric|stat|data\b/i.test(`${c.name} ${c.category} ${c.roleHint ?? ""}`)
    );
    if (metric) return metric;
  }
  if (/\b(?:card)\b/i.test(lower)) {
    const card = usable.find((c) =>
      /\bcard|surface\b/i.test(`${c.name} ${c.category} ${c.roleHint ?? ""}`)
    );
    if (card) return card;
  }

  // 3. If only 1 other component exists and the user says "our component" / "my component"
  if (usable.length === 1 && /\b(?:our|my|the|existing)\s+component\b/i.test(lower)) {
    return usable[0];
  }

  return null;
}

/**
 * Deterministic fast-path patcher for crisp, unambiguous visual/style/copy/component-swap annotations
 * (e.g. "change the text to white", "replace this with our button component", "padding 32px").
 * Returns null if the annotation requires creative LLM reasoning.
 */
export function parseDeterministicDirectPatches(
  annotation: AnnotationEditItem,
  subtreeNodes: Record<string, SceneNode>,
  tokens: DesignTokens,
  componentCatalog?: ComponentCatalogEntry[],
  activeComponentId?: string | null
): { patches: DirectNodePatch[]; summary: string } | null {
  const node = subtreeNodes[annotation.targetNodeId];
  if (!node) return null;

  const raw = annotation.instruction.trim();
  const lower = raw.toLowerCase();

  // 0. Component Swap Fast-Path ("replace with our button", "swap for Obsidian Contrast", "use our button component")
  const wantsComponentSwap =
    /\b(?:replace|swap|switch|convert|turn)\b[\s\S]*\b(?:with|to|for|into)\b/i.test(lower) ||
    /\buse\s+(?:our|my|the|existing)\s+(?:button|btn|cta|badge|card|metric|component)\b/i.test(
      lower
    );

  if (wantsComponentSwap && componentCatalog && componentCatalog.length > 0) {
    const matchedComp = findMatchingCatalogComponent(raw, componentCatalog, activeComponentId);
    if (matchedComp) {
      // If user clicked the text label INSIDE a button container stack, swap the button container itself!
      let swapTargetNode = node;
      if (node.type === "text" && node.parentId && subtreeNodes[node.parentId]) {
        const parent = subtreeNodes[node.parentId];
        if (
          parent.type === "stack" &&
          parent.children.length <= 3 &&
          /\b(?:button|btn|cta)\b/i.test(parent.name)
        ) {
          swapTargetNode = parent;
        }
      }

      const explicitQuoted = raw.match(/(?:saying|label|text|to)\s+["“']([^"”']+)["”']/i)?.[1];
      const descendantTextIds = collectDescendantTextIds(swapTargetNode.id, subtreeNodes);
      const existingLabel =
        explicitQuoted ??
        (descendantTextIds[0] ? subtreeNodes[descendantTextIds[0]]?.text?.content : undefined);

      const firstTextProp = matchedComp.props.find((p) => p.type === "text");
      const propOverrides: Record<string, string | boolean> = {};
      if (
        firstTextProp &&
        existingLabel &&
        existingLabel.trim().length > 0 &&
        existingLabel.length <= 48
      ) {
        propOverrides[firstTextProp.key] = existingLabel.trim();
      }

      return {
        patches: [
          {
            nodeId: swapTargetNode.id,
            name: matchedComp.name,
            replaceWithInstance: {
              componentId: matchedComp.id,
              variantSelection: matchedComp.defaultVariant,
              propOverrides,
            },
          },
        ],
        summary: `Swapped "${swapTargetNode.name}" → live instance of "${matchedComp.name}"${
          firstTextProp && propOverrides[firstTextProp.key]
            ? ` ("${String(propOverrides[firstTextProp.key])}")`
            : ""
        }`,
      };
    }
  }

  // If the user explicitly asks to rewrite/invent creative copy, let the LLM handle it
  if (
    /\b(?:rewrite|reword|punchier|persuasive|clever|marketing|tone|sound more|make it sound|better copy)\b/i.test(
      lower
    )
  ) {
    return null;
  }

  const patches: DirectNodePatch[] = [];
  const changes: string[] = [];

  const mainStyles: Partial<StyleProps> = {};
  const mainTextStyle: Partial<TextStyleSpec> = {};
  let mainTextContent: string | undefined;
  const mainStack: Partial<NonNullable<SceneNode["stack"]>> = {};
  const mainGrid: Partial<NonNullable<SceneNode["grid"]>> = {};
  const mainVector: Partial<NonNullable<SceneNode["vector"]>> = {};
  let mainHidden: boolean | undefined;

  // 1. Explicit text content replacement: `change text to "Hello"` / `say "Hello"`
  const quotedCopy = raw.match(
    /(?:change|set|update|replace|make)?\s*(?:the\s+)?(?:text|copy|label|title|heading|headline)?\s*(?:to|say|read)\s+["“']([^"”']+)["”']/i
  );
  if (quotedCopy?.[1] && node.type === "text") {
    mainTextContent = quotedCopy[1];
    changes.push(`text → "${quotedCopy[1]}"`);
  }

  // 2. Background color vs Text color vs Border color
  const mentionsBg = /\b(?:background|bg|fill|surface|card color|backdrop)\b/i.test(lower);
  const mentionsText = /\b(?:text|font|copy|type|letter|foreground|headline|title|label)\b/i.test(
    lower
  );
  const mentionsBorder = /\b(?:border|outline|stroke)\b/i.test(lower);

  if (mentionsBg) {
    if (/\b(?:remove|no|clear|transparent)\s+(?:the\s+)?(?:background|bg|fill)\b/i.test(lower)) {
      mainStyles.background = "transparent";
      mainStyles.backgroundGradient = undefined;
      changes.push("background → transparent");
    } else {
      const bgClause =
        raw.match(/[^,.;]*\b(?:background|bg|fill|surface)\b[^,.;]*/i)?.[0] ?? raw;
      const bgColor =
        extractColorFromClause(bgClause, tokens) ?? extractColorFromClause(raw, tokens);
      if (bgColor) {
        mainStyles.background = bgColor;
        mainStyles.backgroundGradient = undefined;
        changes.push(`background → ${bgColor}`);
      }
    }
  }

  if (mentionsText || (!mentionsBg && !mentionsBorder && node.type === "text")) {
    const textClause =
      raw.match(/[^,.;]*\b(?:text|font|copy|headline|title|label)\b[^,.;]*/i)?.[0] ?? raw;
    const color = extractColorFromClause(textClause, tokens);
    if (color && !quotedCopy) {
      mainStyles.color = color;
      changes.push(`text color → ${color}`);

      // If pinned on a container stack/grid ("change the text to white"), cascade to child text nodes!
      if (node.type !== "text") {
        const descTextIds = collectDescendantTextIds(node.id, subtreeNodes);
        for (const tid of descTextIds) {
          patches.push({ nodeId: tid, styles: { color } });
        }
        if (descTextIds.length > 0) {
          changes.push(`cascaded to ${descTextIds.length} text layer${descTextIds.length === 1 ? "" : "s"}`);
        }
      }
    }
  }

  if (node.type === "vector" && node.vector) {
    const vecColor = extractColorFromClause(raw, tokens);
    if (vecColor) {
      if (mentionsBorder) {
        mainVector.stroke = vecColor;
        changes.push(`stroke → ${vecColor}`);
      } else {
        mainVector.fill = vecColor;
        changes.push(`fill → ${vecColor}`);
      }
    }
  }

  // 3. Border controls
  if (mentionsBorder && node.type !== "vector") {
    if (/\b(?:remove|no|hide)\s+(?:the\s+)?border\b/i.test(lower)) {
      mainStyles.borderWidth = 0;
      changes.push("removed border");
    } else {
      const borderClause = raw.match(/border[^,.;]*/i)?.[0] ?? raw;
      const bColor = extractColorFromClause(borderClause, tokens);
      const bWidth = borderClause.match(/(\d+)\s*px/i);
      mainStyles.borderWidth = bWidth ? Number(bWidth[1]) : Math.max(1, node.styles.borderWidth ?? 1);
      if (bColor) mainStyles.borderColor = bColor;
      changes.push(`border → ${mainStyles.borderWidth}px${bColor ? ` ${bColor}` : ""}`);
    }
  }

  // 4. Typography controls (size, weight, alignment, italic, uppercase, font family)
  const applyTypoToTargets = (stylePatch: Partial<TextStyleSpec>, label: string) => {
    if (node.type === "text") {
      Object.assign(mainTextStyle, stylePatch);
    } else {
      const descTextIds = collectDescendantTextIds(node.id, subtreeNodes);
      for (const tid of descTextIds) {
        patches.push({ nodeId: tid, text: { style: stylePatch } });
      }
    }
    changes.push(label);
  };

  const mentionsSpacingOrShapePx = /\b(?:padding|gap|radius|corner|border|stroke)\b/i.test(lower);
  const explicitFontPx =
    raw.match(/(?:font\s*size|text\s*size|size)\s*(?:to\s*)?(\d{1,3})\s*px/i) ??
    (node.type === "text" && !mentionsSpacingOrShapePx ? raw.match(/\b(\d{2,3})\s*px\b/i) : null);
  if (explicitFontPx) {
    const px = Math.min(140, Math.max(10, Number(explicitFontPx[1])));
    applyTypoToTargets({ fontSize: px }, `font size → ${px}px`);
  } else if (/\b(?:bigger|larger|increase\s+(?:the\s+)?(?:font|text|size))\b/i.test(lower)) {
    const curr = node.text?.style.fontSize ?? 24;
    const next = Math.min(120, Math.round(curr * 1.25));
    applyTypoToTargets({ fontSize: next }, `font size → ${next}px`);
  } else if (/\b(?:smaller|decrease\s+(?:the\s+)?(?:font|text|size))\b/i.test(lower)) {
    const curr = node.text?.style.fontSize ?? 24;
    const next = Math.max(11, Math.round(curr * 0.82));
    applyTypoToTargets({ fontSize: next }, `font size → ${next}px`);
  }

  if (/\b(?:bold|bolder|heavy)\b/i.test(lower)) {
    applyTypoToTargets({ fontWeight: 700 }, "weight → 700");
  } else if (/\bsemibold\b/i.test(lower)) {
    applyTypoToTargets({ fontWeight: 600 }, "weight → 600");
  } else if (/\b(?:light|lighter|thin)\b/i.test(lower) && !mentionsBg) {
    applyTypoToTargets({ fontWeight: 300 }, "weight → 300");
  } else if (/\bregular|normal\s+weight\b/i.test(lower)) {
    applyTypoToTargets({ fontWeight: 400 }, "weight → 400");
  }

  if (/\bitalic\b/i.test(lower)) {
    applyTypoToTargets({ italic: !/\bnot\s+italic|no\s+italic|remove\s+italic\b/i.test(lower) }, "italic");
  }
  if (/\buppercase|all\s*caps\b/i.test(lower)) {
    applyTypoToTargets({ textTransform: "uppercase" }, "uppercase");
  } else if (/\blowercase\b/i.test(lower)) {
    applyTypoToTargets({ textTransform: "lowercase" }, "lowercase");
  }

  if (/\bcenter(?:ed)?\b/i.test(lower)) {
    if (node.type === "text") {
      Object.assign(mainTextStyle, { textAlign: "center" });
    }
    if (node.type === "stack") {
      mainStack.align = "center";
      mainStack.justify = "center";
    }
    changes.push("align → center");
  } else if (/\bleft\s*align|align\s*left\b/i.test(lower)) {
    if (node.type === "text") Object.assign(mainTextStyle, { textAlign: "left" });
    if (node.type === "stack") mainStack.align = "start";
    changes.push("align → left");
  } else if (/\bright\s*align|align\s*right\b/i.test(lower)) {
    if (node.type === "text") Object.assign(mainTextStyle, { textAlign: "right" });
    if (node.type === "stack") mainStack.align = "end";
    changes.push("align → right");
  }

  for (const alias of FONT_ALIASES) {
    if (alias.rx.test(raw)) {
      applyTypoToTargets({ fontFamily: alias.family }, `font → ${alias.family}`);
      break;
    }
  }

  // 5. Auto Layout Padding, Gap, Direction, Radius, Shadow
  const padPx = raw.match(/padding\s*(?:to\s*)?(\d{1,3})\s*px/i);
  if (padPx && (node.type === "stack" || node.type === "grid")) {
    const val = `${padPx[1]}px`;
    const target = node.type === "stack" ? mainStack : mainGrid;
    target.paddingTop = val;
    target.paddingRight = val;
    target.paddingBottom = val;
    target.paddingLeft = val;
    changes.push(`padding → ${val}`);
  } else if (/\b(?:tighter|less|compact|reduce)\s+padding\b/i.test(lower) && (node.type === "stack" || node.type === "grid")) {
    const curr = parsePx(node.stack?.paddingTop ?? node.grid?.paddingTop, 24);
    const next = `${Math.max(8, Math.round(curr * 0.65))}px`;
    const target = node.type === "stack" ? mainStack : mainGrid;
    target.paddingTop = next;
    target.paddingRight = next;
    target.paddingBottom = next;
    target.paddingLeft = next;
    changes.push(`padding → ${next}`);
  } else if (/\b(?:more|bigger|larger|generous|increase)\s+padding\b/i.test(lower) && (node.type === "stack" || node.type === "grid")) {
    const curr = parsePx(node.stack?.paddingTop ?? node.grid?.paddingTop, 20);
    const next = `${Math.min(80, Math.round(curr * 1.4))}px`;
    const target = node.type === "stack" ? mainStack : mainGrid;
    target.paddingTop = next;
    target.paddingRight = next;
    target.paddingBottom = next;
    target.paddingLeft = next;
    changes.push(`padding → ${next}`);
  }

  const gapPx = raw.match(/gap\s*(?:to\s*)?(\d{1,3})\s*px/i);
  if (gapPx && (node.type === "stack" || node.type === "grid")) {
    const val = `${gapPx[1]}px`;
    if (node.type === "stack") mainStack.gap = val;
    else mainGrid.gap = val;
    changes.push(`gap → ${val}`);
  } else if (/\b(?:tighter|less|smaller)\s+(?:gap|spacing)\b/i.test(lower) && (node.type === "stack" || node.type === "grid")) {
    const curr = parsePx(node.stack?.gap ?? node.grid?.gap, 16);
    const next = `${Math.max(4, Math.round(curr * 0.65))}px`;
    if (node.type === "stack") mainStack.gap = next;
    else mainGrid.gap = next;
    changes.push(`gap → ${next}`);
  } else if (/\b(?:more|wider|bigger)\s+(?:gap|spacing)\b/i.test(lower) && (node.type === "stack" || node.type === "grid")) {
    const curr = parsePx(node.stack?.gap ?? node.grid?.gap, 16);
    const next = `${Math.min(64, Math.round(curr * 1.45))}px`;
    if (node.type === "stack") mainStack.gap = next;
    else mainGrid.gap = next;
    changes.push(`gap → ${next}`);
  }

  if (node.type === "stack") {
    if (/\b(?:horizontal|side\s*by\s*side|row)\b/i.test(lower)) {
      mainStack.direction = "row";
      changes.push("direction → row");
    } else if (/\b(?:vertical|stacked|column)\b/i.test(lower)) {
      mainStack.direction = "col";
      changes.push("direction → col");
    }
  }

  const radPx = raw.match(/(?:radius|rounded|corner)\s*(?:to\s*)?(\d{1,3})\s*px/i);
  if (radPx) {
    mainStyles.borderRadius = `${radPx[1]}px`;
    changes.push(`radius → ${radPx[1]}px`);
  } else if (/\bpill|fully\s+rounded|rounded\s+full\b/i.test(lower)) {
    mainStyles.borderRadius = "999px";
    changes.push("radius → pill");
  } else if (/\bsharp\s+corners|square\s+corners|no\s+radius\b/i.test(lower)) {
    mainStyles.borderRadius = "0px";
    changes.push("radius → 0px");
  }

  if (/\b(?:remove|no)\s+shadow\b/i.test(lower)) {
    mainStyles.boxShadow = "none";
    changes.push("removed shadow");
  } else if (/\b(?:add|more|elevated|drop)\s+shadow\b/i.test(lower)) {
    mainStyles.boxShadow = "var(--shadow-card)";
    changes.push("shadow → card");
  }

  if (/\b(?:hide|remove\s+this|delete\s+this)\b/i.test(lower) && !mentionsBg && !mentionsBorder) {
    mainHidden = true;
    changes.push("hidden layer");
  }

  if (changes.length === 0) return null;

  const mainPatch: DirectNodePatch = { nodeId: node.id };
  if (Object.keys(mainStyles).length > 0) mainPatch.styles = mainStyles;
  if (mainTextContent !== undefined || Object.keys(mainTextStyle).length > 0) {
    mainPatch.text = {
      ...(mainTextContent !== undefined ? { content: mainTextContent } : {}),
      ...(Object.keys(mainTextStyle).length > 0 ? { style: mainTextStyle } : {}),
    };
  }
  if (Object.keys(mainStack).length > 0) mainPatch.stack = mainStack;
  if (Object.keys(mainGrid).length > 0) mainPatch.grid = mainGrid;
  if (Object.keys(mainVector).length > 0) mainPatch.vector = mainVector;
  if (mainHidden !== undefined) mainPatch.hidden = mainHidden;

  return {
    patches: [mainPatch, ...patches],
    summary: changes.join(", "),
  };
}

/**
 * Calls the local Apple Silicon MLX Qwen (or OpenAI-compatible local model) to compute surgical
 * DirectNodePatch[] edits for creative or multi-property component annotations.
 */
export async function callLocalQwenDirectPatches(params: {
  baseUrl: string;
  modelId: string;
  apiKey?: string;
  componentName: string;
  activeComponentId?: string | null;
  subtreeNodes: Record<string, SceneNode>;
  annotations: AnnotationEditItem[];
  tokens: DesignTokens;
  componentCatalog?: ComponentCatalogEntry[];
  timeoutMs?: number;
}): Promise<{ patches: DirectNodePatch[]; summaries: Record<string, string> }> {
  const baseUrl = params.baseUrl.replace(/\/+$/, "");
  const endpoint = baseUrl.endsWith("/v1")
    ? `${baseUrl}/chat/completions`
    : `${baseUrl}/v1/chat/completions`;
  const isMlx = baseUrl.includes(":8089");

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const key = params.apiKey?.trim() || (isMlx ? "local-mlx" : "");
  if (key) headers.Authorization = `Bearer ${key}`;

  const compactNodes = Object.values(params.subtreeNodes).map((n) => ({
    id: n.id,
    name: n.name,
    type: n.type,
    parentId: n.parentId,
    children: n.children,
    styles: n.styles,
    stack: n.stack,
    grid: n.grid,
    text: n.text,
    instance: n.instance,
  }));

  const tokenSummary = params.tokens.colors
    .map((c) => `${c.name}: var(${c.cssVar}) (${c.value})`)
    .join(", ");

  const catalogBlock = formatComponentCatalogForPrompt(
    params.componentCatalog ?? [],
    params.activeComponentId
  );

  const systemPrompt = [
    `You are a precision UI engineer directly editing an existing HTML/CSS component named "${params.componentName}".`,
    "You MUST NOT generate new component variations. Apply the exact user annotations as surgical JSON patches to the existing node IDs.",
    "Available CSS color tokens: " + tokenSummary,
    "REUSABLE COMPONENT LIBRARY (use `replaceWithInstance` whenever the user asks to swap/replace an element with an existing component!):",
    catalogBlock,
    'Return ONLY a single raw JSON object with this exact shape: {"patches":[{"nodeId":"...","styles":{"color":"#FFFFFF","background":"...","borderRadius":"...","borderWidth":1,"borderColor":"..."},"text":{"content":"...","style":{"fontSize":32,"fontWeight":600,"fontFamily":"...","textAlign":"center"}},"stack":{"direction":"row","gap":"16px","paddingTop":"24px","paddingRight":"24px","paddingBottom":"24px","paddingLeft":"24px"},"replaceWithInstance":{"componentId":"<id from library>","propOverrides":{"title":"..."}}}],"summaries":{"<annotationId>":"concise 4-8 word summary of what changed"}}',
    "If an annotation asks to replace a button/element with an existing component from the library, emit `replaceWithInstance` with that exact `componentId` and preserve the existing label via `propOverrides`.",
    "If an annotation asks to change text color on a container stack, patch both the container and its descendant text node IDs so every text node updates cleanly.",
  ].join("\n");

  const userPrompt = JSON.stringify({
    annotations: params.annotations,
    nodes: compactNodes,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 90_000);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: params.modelId,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.25,
        top_p: 0.9,
        max_tokens: 1800,
        stream: false,
        enable_thinking: false,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content ?? "";
    const parsed = extractJsonFromLlmOutput(raw) as {
      patches?: DirectNodePatch[];
      summaries?: Record<string, string>;
    };
    const validPatches = (Array.isArray(parsed?.patches) ? parsed.patches : []).filter(
      (p) => p && typeof p.nodeId === "string" && Boolean(params.subtreeNodes[p.nodeId])
    );
    return {
      patches: validPatches,
      summaries: parsed?.summaries && typeof parsed.summaries === "object" ? parsed.summaries : {},
    };
  } finally {
    clearTimeout(timer);
  }
}
