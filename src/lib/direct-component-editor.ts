import type {
  ComponentDefinition,
  DesignTokens,
  DirectNodePatch,
  SceneNode,
  StyleProps,
  TextStyleSpec,
} from "@/types/document";
import { extractJsonFromLlmOutput } from "@/lib/local-llm";
import {
  formatComponentCatalogForPrompt,
  hydrateNodeTree,
  type ComponentCatalogEntry,
  type RawAiNode,
} from "@/lib/freeform-ai-tree";
import {
  formatApprovedLibrariesForPrompt,
  sanitizeDialsSpec,
  sanitizeFxSpec,
  sanitizeMotionSpec,
  sanitizeShaderSpec,
  sanitizeWidgetSpec,
} from "@/lib/approved-libraries";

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

function normalizeNameStem(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(?:#?\d+|one|two|three|four|five|six|first|second|third|fourth|a|b|c)\b/g, "")
    .replace(/[^a-z]+/g, " ")
    .trim();
}

function findDirectSimilarSiblings(
  node: SceneNode,
  subtreeNodes: Record<string, SceneNode>
): SceneNode[] {
  if (!node.parentId) return [node];
  const parent = subtreeNodes[node.parentId];
  if (!parent) return [node];

  const sameTypeSiblings = parent.children
    .map((cid) => subtreeNodes[cid])
    .filter((s): s is SceneNode => Boolean(s && s.type === node.type));

  if (sameTypeSiblings.length <= 1) return [node];

  // 1. Name-stem grouping (e.g. "Testimonial 1..4", "Card 1..3", "Tier 1..3")
  const stem = normalizeNameStem(node.name);
  if (stem.length >= 2) {
    const byStem = sameTypeSiblings.filter((s) => normalizeNameStem(s.name) === stem);
    if (byStem.length >= 2) return byStem;
  }

  // 2. Structural sibling similarity (same border/hover/shadow card fingerprint)
  const hasCardLook = (n: SceneNode) =>
    Boolean(
      (n.styles.borderWidth && n.styles.borderWidth > 0) ||
        n.styles.boxShadow ||
        n.stateStyles?.hover?.background ||
        n.stateStyles?.hover?.boxShadow
    );
  if (hasCardLook(node)) {
    const cardLike = sameTypeSiblings.filter((s) => s.id === node.id || hasCardLook(s));
    if (cardLike.length >= 2) return cardLike;
  }

  return sameTypeSiblings;
}

/**
 * Finds all structurally similar nodes in the component subtree when an annotation
 * targets "every card", "all cards", "all quotes", "every button", etc.
 */
export function findSimilarTargetsForAnnotation(
  targetNode: SceneNode,
  instruction: string,
  subtreeNodes: Record<string, SceneNode>
): SceneNode[] {
  const lower = instruction.toLowerCase();

  // If the user explicitly references cards/tiles/items/testimonials while clicking a child inside one,
  // walk up to the card container first and collect all its sibling cards!
  const mentionsCardNoun = /\b(?:cards?|tiles?|testimonials?|tiers?|items?|boxes?)\b/i.test(lower);
  if (mentionsCardNoun) {
    let cur: SceneNode | undefined = targetNode;
    let depth = 0;
    while (cur && depth < 5) {
      const sibs = findDirectSimilarSiblings(cur, subtreeNodes);
      if (sibs.length >= 2 && (cur.type === "stack" || cur.type === "grid")) {
        return sibs;
      }
      cur = cur.parentId ? subtreeNodes[cur.parentId] : undefined;
      depth++;
    }
  }

  // Direct similar siblings (e.g. Testimonial 1 -> Testimonial 1..4)
  const directSibs = findDirectSimilarSiblings(targetNode, subtreeNodes);
  if (directSibs.length >= 2) {
    return directSibs;
  }

  // Cousin matching: e.g. user pinned "Quote" or "Author" inside Testimonial 1 and asked to update all quotes/authors!
  let ancestor = targetNode.parentId ? subtreeNodes[targetNode.parentId] : undefined;
  let depth = 0;
  const targetStem = normalizeNameStem(targetNode.name);
  while (ancestor && depth < 4) {
    const ancestorSibs = findDirectSimilarSiblings(ancestor, subtreeNodes);
    if (ancestorSibs.length >= 2) {
      const cousins: SceneNode[] = [];
      for (const sibCard of ancestorSibs) {
        const walk = (id: string) => {
          const n = subtreeNodes[id];
          if (!n) return;
          if (
            n.type === targetNode.type &&
            (n.id === targetNode.id ||
              (targetStem.length >= 2 && normalizeNameStem(n.name) === targetStem))
          ) {
            cousins.push(n);
          }
          for (const cid of n.children) walk(cid);
        };
        walk(sibCard.id);
      }
      if (cousins.length >= 2) return cousins;
    }
    ancestor = ancestor.parentId ? subtreeNodes[ancestor.parentId] : undefined;
    depth++;
  }

  return [targetNode];
}

function wantsBulkSimilarTargets(lower: string): boolean {
  return (
    /\b(?:every|all|each)\b/i.test(lower) ||
    /\b(?:cards|tiles|items|testimonials|quotes|authors|buttons|badges|tiers|boxes)\b/i.test(lower) ||
    /\b(?:across\s+the\s+grid|all\s+of\s+them|the\s+rest|other\s+cards)\b/i.test(lower)
  );
}

/**
 * Detects if an annotation explicitly targets ONLY a CSS pseudo-state (:hover, :active, :focus)
 * so we NEVER accidentally clobber default styles!
 */
export function detectTargetStateScope(
  instruction: string
): "hover" | "active" | "focus" | null {
  const lower = instruction.toLowerCase();
  // If user explicitly asks for both default and hover, don't restrict
  if (/\b(?:default\s+and\s+hover|both\s+default|normal\s+and\s+hover)\b/i.test(lower)) {
    return null;
  }
  if (
    /\b(?:on\s+(?:card\s+|group\s+|button\s+|element\s+)?hover|when\s+(?:the\s+)?(?:card|button|this|it|element|user)\s+(?:is\s+)?hover(?:ed|s|ing)?|hover\s+state|while\s+hovering|during\s+hover|hover\s+(?:color|background|bg|border|shadow|style|text|radius|opacity))\b/i.test(
      lower
    )
  ) {
    return "hover";
  }
  if (/\b(?:on\s+(?:click|press|active)|when\s+(?:clicked|pressed)|active\s+state)\b/i.test(lower)) {
    return "active";
  }
  if (/\b(?:on\s+focus|when\s+focused|focus\s+state)\b/i.test(lower)) {
    return "focus";
  }
  return null;
}

/**
 * Programmatic hard guard: if an annotation targets ONLY :hover/:active/:focus,
 * hoist any top-level `patch.styles` into `patch.stateStyles[state]` and delete `patch.styles`
 * so default styles can NEVER be accidentally clobbered by an LLM!
 */
export function enforceTargetStateOnPatches(
  patches: DirectNodePatch[],
  annotations: AnnotationEditItem[],
  subtreeNodes: Record<string, SceneNode>
): DirectNodePatch[] {
  // Build map of nodeId -> locked pseudo-state
  const lockedStateByNodeId = new Map<string, "hover" | "active" | "focus">();
  for (const ann of annotations) {
    const scope = detectTargetStateScope(ann.instruction);
    if (!scope) continue;
    const tNode = subtreeNodes[ann.targetNodeId];
    if (!tNode) continue;
    const targets = wantsBulkSimilarTargets(ann.instruction.toLowerCase())
      ? findSimilarTargetsForAnnotation(tNode, ann.instruction, subtreeNodes)
      : [tNode];
    for (const t of targets) {
      lockedStateByNodeId.set(t.id, scope);
      for (const descTextId of collectDescendantTextIds(t.id, subtreeNodes)) {
        lockedStateByNodeId.set(descTextId, scope);
      }
    }
  }

  return patches.map((patch) => {
    const normalizedPatch: DirectNodePatch = { ...patch };
    const cleanTop = sanitizeStyleMap(patch.styles);
    if (cleanTop) normalizedPatch.styles = cleanTop;
    else if (patch.styles) delete normalizedPatch.styles;

    if (patch.stateStyles) {
      const cleanStates: NonNullable<DirectNodePatch["stateStyles"]> = {};
      const h = sanitizeStyleMap(patch.stateStyles.hover);
      const a = sanitizeStyleMap(patch.stateStyles.active);
      const f = sanitizeStyleMap(patch.stateStyles.focus);
      if (h) cleanStates.hover = h;
      if (a) cleanStates.active = a;
      if (f) cleanStates.focus = f;
      if (Object.keys(cleanStates).length > 0) normalizedPatch.stateStyles = cleanStates;
      else delete normalizedPatch.stateStyles;
    }

    const locked = lockedStateByNodeId.get(normalizedPatch.nodeId);
    if (!locked || !normalizedPatch.styles || Object.keys(normalizedPatch.styles).length === 0) {
      return normalizedPatch;
    }
    const existingState = normalizedPatch.stateStyles?.[locked] ?? {};
    const nextPatch: DirectNodePatch = {
      ...normalizedPatch,
      stateStyles: {
        ...(normalizedPatch.stateStyles ?? {}),
        [locked]: {
          ...normalizedPatch.styles,
          ...existingState,
        },
      },
    };
    delete nextPatch.styles;
    return nextPatch;
  });
}

/**
 * Deterministic fast-path patcher for crisp, unambiguous visual/style/copy/component-swap annotations.
 * Automatically fans out across structurally similar sibling/cousin layers when the user says
 * "every card", "all cards", "all quotes", etc.!
 */
export function parseDeterministicDirectPatches(
  annotation: AnnotationEditItem,
  subtreeNodes: Record<string, SceneNode>,
  tokens: DesignTokens,
  componentCatalog?: ComponentCatalogEntry[],
  activeComponentId?: string | null,
  components?: Record<string, ComponentDefinition>
): { patches: DirectNodePatch[]; summary: string } | null {
  const rootTarget = subtreeNodes[annotation.targetNodeId];
  if (!rootTarget) return null;

  const lower = annotation.instruction.trim().toLowerCase();
  const bulk = wantsBulkSimilarTargets(lower);
  const targets = bulk
    ? findSimilarTargetsForAnnotation(rootTarget, annotation.instruction, subtreeNodes)
    : [rootTarget];

  if (targets.length === 1) {
    return parseSingleNodeDeterministicPatch(
      { ...annotation, targetNodeId: targets[0].id, targetNodeName: targets[0].name },
      subtreeNodes,
      tokens,
      componentCatalog,
      activeComponentId,
      components
    );
  }

  const mergedPatches: DirectNodePatch[] = [];
  let firstSummary = "";
  for (const t of targets) {
    const res = parseSingleNodeDeterministicPatch(
      { ...annotation, targetNodeId: t.id, targetNodeName: t.name },
      subtreeNodes,
      tokens,
      componentCatalog,
      activeComponentId,
      components
    );
    if (res && res.patches.length > 0) {
      mergedPatches.push(...res.patches);
      if (!firstSummary) firstSummary = res.summary;
    }
  }

  if (mergedPatches.length === 0) return null;
  return {
    patches: mergedPatches,
    summary: `Applied to all ${targets.length} similar layers: ${firstSummary}`,
  };
}

function parseSingleNodeDeterministicPatch(
  annotation: AnnotationEditItem,
  subtreeNodes: Record<string, SceneNode>,
  tokens: DesignTokens,
  componentCatalog?: ComponentCatalogEntry[],
  activeComponentId?: string | null,
  components?: Record<string, ComponentDefinition>
): { patches: DirectNodePatch[]; summary: string } | null {
  const node = subtreeNodes[annotation.targetNodeId];
  if (!node) return null;

  const raw = annotation.instruction.trim();
  const lower = raw.toLowerCase();
  const targetState = detectTargetStateScope(lower);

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

  // 0b. Instant 0-Token "Add a button / Add our <component>" Fast-Path!
  // Avoids LLM roundtrips and prevents empty ghost stacks when inserting buttons or library components.
  const wantsAddButtonOrComponent =
    /\b(?:add|insert|put|append|place)\b/i.test(lower) &&
    /\b(?:button|btn|cta|component)\b/i.test(lower) &&
    !/\b(?:tier|card|column|section|pricing|testimonial|row\s+of|grid\s+of)\b/i.test(lower);

  if (wantsAddButtonOrComponent) {
    const containerNode =
      node.type === "stack" || node.type === "grid"
        ? node
        : node.parentId && subtreeNodes[node.parentId]
          ? subtreeNodes[node.parentId]
          : null;

    if (containerNode) {
      const quotedLabel =
        raw.match(/(?:saying|labeled|label|text|reading|called|with\s+text)\s+["“']([^"”']+)["”']/i)?.[1] ??
        raw.match(/["“']([^"”']+)["”']/)?.[1];
      const matchedComp =
        componentCatalog && componentCatalog.length > 0
          ? findMatchingCatalogComponent(raw, componentCatalog, activeComponentId)
          : null;

      const stamp = `btn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

      // Prefer a live nested instance of the user's reusable Button component if one exists!
      if (matchedComp && (!components || components[matchedComp.id])) {
        const firstTextProp = matchedComp.props.find((p) => p.type === "text");
        const propOverrides: Record<string, string | boolean> = {};
        if (firstTextProp && quotedLabel?.trim()) {
          propOverrides[firstTextProp.key] = quotedLabel.trim();
        }
        const instId = `${stamp}_inst`;
        const instNode: SceneNode = {
          id: instId,
          name: matchedComp.name,
          type: "instance",
          parentId: containerNode.id,
          children: [],
          sizing: { widthMode: "hug", heightMode: "hug" },
          positioning: { mode: "flow" },
          styles: {},
          instance: {
            componentId: matchedComp.id,
            variantSelection: { ...matchedComp.defaultVariant },
            propOverrides,
            nodeOverrides: {},
            slotChildren: {},
          },
        };
        return {
          patches: [
            {
              nodeId: containerNode.id,
              appendChildren: {
                rootIds: [instId],
                nodes: { [instId]: instNode },
              },
            },
          ],
          summary: `Added live "${matchedComp.name}" instance inside ${containerNode.name}${
            quotedLabel ? ` ("${quotedLabel}")` : ""
          }`,
        };
      }

      // Otherwise append a crisp, token-bound Auto Layout button (never a 0x0 empty stack!)
      const labelText = quotedLabel?.trim() || "Get Started";
      const btnId = `${stamp}_root`;
      const txtId = `${stamp}_label`;
      const btnNode: SceneNode = {
        id: btnId,
        name: `${labelText} Button`,
        type: "stack",
        parentId: containerNode.id,
        children: [txtId],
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
          transition: "all 160ms ease",
        },
        stateStyles: {
          hover: {
            opacity: 0.92,
            boxShadow: "var(--shadow-sm)",
          },
        },
      };
      const txtNode: SceneNode = {
        id: txtId,
        name: "Button Label",
        type: "text",
        parentId: btnId,
        children: [],
        sizing: { widthMode: "hug", heightMode: "hug" },
        positioning: { mode: "flow" },
        styles: { color: "#FFFFFF" },
        text: {
          content: labelText,
          style: {
            fontFamily: tokens.typography[0]?.fontFamily || "Inter",
            fontSize: 13,
            fontWeight: 600,
            lineHeight: 1.2,
          },
        },
      };
      return {
        patches: [
          {
            nodeId: containerNode.id,
            appendChildren: {
              rootIds: [btnId],
              nodes: { [btnId]: btnNode, [txtId]: txtNode },
            },
          },
        ],
        summary: `Added "${labelText}" button inside ${containerNode.name}`,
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
  // Split compound sentences on `,`, `;`, `.`, ` and `, ` & `, ` + ` so "background to dark slate and text to white"
  // isolates each color to its own property clause instead of leaking the first color into all properties.
  const clauses = raw
    .split(/(?:[,;.]|\band\b|&|\+)/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const findClause = (pattern: RegExp): string | undefined =>
    clauses.find((c) => pattern.test(c));

  const mentionsBg = /\b(?:background|bg|fill|surface|card color|backdrop)\b/i.test(lower);
  const mentionsText = /\b(?:text|font|copy|type|letter|foreground|headline|title|label|quote|author)\b/i.test(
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
        findClause(/\b(?:background|bg|fill|surface|card color|backdrop)\b/i) ?? raw;
      const bgColor =
        extractColorFromClause(bgClause, tokens) ??
        (!mentionsText && !mentionsBorder ? extractColorFromClause(raw, tokens) : null);
      if (bgColor) {
        mainStyles.background = bgColor;
        mainStyles.backgroundGradient = undefined;
        changes.push(`background → ${bgColor}`);
      }
    }
  } else if (
    targetState &&
    !mentionsText &&
    !mentionsBorder &&
    node.type !== "text" &&
    node.type !== "vector"
  ) {
    // e.g. "on hover turn indigo" / "make it dark on hover" on a card/button container
    const implicitBg = extractColorFromClause(raw, tokens);
    if (implicitBg) {
      mainStyles.background = implicitBg;
      mainStyles.backgroundGradient = undefined;
      changes.push(`background → ${implicitBg}`);
    }
  }

  if (mentionsText || (!mentionsBg && !mentionsBorder && node.type === "text")) {
    const textClause =
      findClause(/\b(?:text|font|copy|foreground|headline|title|label|quote|author)\b/i) ?? raw;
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
      const borderClause = findClause(/\b(?:border|outline|stroke)\b/i) ?? raw;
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

  const radPx = raw.match(/(?:border\s*-?\s*radius|radius|round(?:ed)?(?:\s+corners?)?|corners?)\s*(?:to\s*)?(\d{1,3})\s*px/i);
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

  let mainStateStyles: DirectNodePatch["stateStyles"] | undefined;
  if (
    /\b(?:remove|no|clear|strip|delete)\s+(?:the\s+|all\s+)?(?:drop\s+|box\s+|hard\s+|offset\s+)?shadows?\b/i.test(
      lower
    )
  ) {
    mainStyles.boxShadow = "none";
    if (!targetState && node.stateStyles?.hover?.boxShadow) {
      mainStateStyles = {
        ...(mainStateStyles ?? {}),
        hover: { ...(mainStateStyles?.hover ?? {}), boxShadow: "none" },
      };
    }
    changes.push("removed drop shadow");
  } else if (/\b(?:add|more|elevated)\s+(?:a\s+)?(?:drop\s+)?shadow\b/i.test(lower)) {
    mainStyles.boxShadow = "var(--shadow-card)";
    changes.push("shadow → card");
  }

  const opacityPct = raw.match(/(?:opacity\s*(?:to\s*)?(\d{1,3})\s*%|(\d{1,3})\s*%\s*opacity)/i);
  const opacityDec = raw.match(/opacity\s*(?:to\s*)?(0?\.\d+|1(?:\.0)?)\b/i);
  if (opacityPct) {
    const pct = Math.max(0, Math.min(100, Number(opacityPct[1] ?? opacityPct[2])));
    mainStyles.opacity = Number((pct / 100).toFixed(2));
    changes.push(`opacity → ${pct}%`);
  } else if (opacityDec) {
    const op = Math.max(0, Math.min(1, Number(opacityDec[1])));
    mainStyles.opacity = op;
    changes.push(`opacity → ${op}`);
  }

  if (/\b(?:hide|remove\s+this|delete\s+this)\b/i.test(lower) && !mentionsBg && !mentionsBorder) {
    mainHidden = true;
    changes.push("hidden layer");
  }

  // Sizing fast-path ("extend the full height", "fill height", "stretch", "full width", "hug")
  const mainSizing: Partial<SceneNode["sizing"]> = {};
  if (
    /\b(?:full\s+height|extend(?:\s+the)?\s+(?:full\s+)?height|fill\s+(?:the\s+)?height|stretch(?:\s+to)?(?:\s+full)?\s+height|match\s+(?:sibling\s+)?height|100%\s+height|stretch\s+vertically)\b/i.test(
      lower
    )
  ) {
    mainSizing.heightMode = "fill";
    changes.push("height → fill (stretch)");
    // Also ensure parent flex row uses align: "stretch" if present
    if (node.parentId && subtreeNodes[node.parentId]?.stack?.direction === "row") {
      patches.push({
        nodeId: node.parentId,
        stack: { align: "stretch" },
      });
    }
  } else if (/\b(?:hug\s+height|fit\s+height|auto\s+height)\b/i.test(lower)) {
    mainSizing.heightMode = "hug";
    changes.push("height → hug");
  }

  if (
    /\b(?:full\s+width|extend(?:\s+the)?\s+(?:full\s+)?width|fill\s+(?:the\s+)?width|100%\s+width|stretch\s+horizontally)\b/i.test(
      lower
    )
  ) {
    mainSizing.widthMode = "fill";
    changes.push("width → fill");
  } else if (/\b(?:hug\s+width|fit\s+width|shrink\s+to\s+fit)\b/i.test(lower)) {
    mainSizing.widthMode = "hug";
    changes.push("width → hug");
  }

  // Approved Studio FX interactive/animated background fast-path
  let mainFx: SceneNode["fx"] | undefined;
  if (/\b(?:remove|clear|no|disable)\s+(?:the\s+)?(?:fx|effect|animation|pixel|particles|spotlight|mesh|background\s+effect)\b/i.test(lower)) {
    mainFx = null;
    changes.push("removed interactive FX");
  } else if (
    /\b(?:pixel|pixels|pixelated|mosaic)\b/i.test(lower) &&
    /\b(?:background|bg|grid|interactive|animated|hover|cursor|respond|effect)\b/i.test(lower)
  ) {
    mainFx = {
      kind: "pixel-grid",
      cellSize: 18,
      intensity: 0.88,
      speed: 1.0,
      interactive: true,
    };
    changes.push("added Studio FX interactive pixel-grid background");
  } else if (/\b(?:dot\s*matrix|dot\s*grid|interactive\s+dots|reactive\s+dots)\b/i.test(lower)) {
    mainFx = {
      kind: "dot-matrix",
      cellSize: 20,
      intensity: 0.85,
      speed: 1.0,
      interactive: true,
    };
    changes.push("added Studio FX interactive dot-matrix background");
  } else if (/\b(?:spotlight|cursor\s+glow|magnetic\s+glow|follow\s+(?:the\s+)?cursor|hover\s+glow\s+background)\b/i.test(lower)) {
    mainFx = {
      kind: "spotlight",
      intensity: 0.85,
      speed: 1.0,
      interactive: true,
    };
    changes.push("added Studio FX cursor spotlight background");
  } else if (/\b(?:aurora|gradient\s+mesh|animated\s+gradient|fluid\s+background|mesh\s+background)\b/i.test(lower)) {
    mainFx = {
      kind: "gradient-mesh",
      intensity: 0.85,
      speed: 1.0,
      interactive: true,
    };
    changes.push("added Studio FX animated gradient-mesh background");
  } else if (/\b(?:grid\s+ripple|ripple\s+grid|blueprint\s+grid|interactive\s+grid)\b/i.test(lower)) {
    mainFx = {
      kind: "grid-ripple",
      cellSize: 24,
      intensity: 0.85,
      speed: 1.0,
      interactive: true,
    };
    changes.push("added Studio FX interactive grid-ripple background");
  } else if (/\b(?:particles|particle\s+background|floating\s+particles|starfield)\b/i.test(lower)) {
    mainFx = {
      kind: "particles",
      intensity: 0.85,
      speed: 1.0,
      interactive: true,
    };
    changes.push("added Studio FX interactive particles background");
  }

  // Approved Motion (`motion/react`) micro-interaction & animation fast-path
  let mainMotion: SceneNode["motion"] | undefined;
  const motionDraft: NonNullable<SceneNode["motion"]> = { ...(node.motion ?? {}) };
  let motionChanged = false;
  if (/\b(?:float|floating|levitate|bobbing)\b/i.test(lower)) {
    motionDraft.preset = "float";
    motionChanged = true;
    changes.push("motion → float (motion/react)");
  } else if (/\b(?:pulse|pulsing|breathe|breathing)\b/i.test(lower)) {
    motionDraft.preset = "pulse";
    motionChanged = true;
    changes.push("motion → pulse (motion/react)");
  } else if (/\b(?:shimmer|glint)\b/i.test(lower)) {
    motionDraft.preset = "shimmer";
    motionChanged = true;
    changes.push("motion → shimmer (motion/react)");
  } else if (/\b(?:fade\s*(?:in|up)|entrance\s+animation)\b/i.test(lower)) {
    motionDraft.preset = "fade-up";
    motionChanged = true;
    changes.push("motion → fade-up (motion/react)");
  }
  if (/\b(?:lift|elevate|pop)\s+(?:on\s+)?hover\b/i.test(lower)) {
    motionDraft.hoverEffect = "lift";
    motionDraft.tapEffect = motionDraft.tapEffect ?? "press";
    motionChanged = true;
    changes.push("hover → spring lift (motion/react)");
  } else if (/\b(?:scale|grow|zoom)\s+(?:on\s+)?hover\b/i.test(lower)) {
    motionDraft.hoverEffect = "scale";
    motionDraft.tapEffect = motionDraft.tapEffect ?? "press";
    motionChanged = true;
    changes.push("hover → spring scale (motion/react)");
  } else if (/\b(?:tilt|rotate)\s+(?:on\s+)?hover\b/i.test(lower)) {
    motionDraft.hoverEffect = "tilt";
    motionChanged = true;
    changes.push("hover → spring tilt (motion/react)");
  } else if (/\b(?:bouncy|springy|spring\s+animation)\b/i.test(lower)) {
    motionDraft.hoverEffect = motionDraft.hoverEffect ?? "lift";
    motionDraft.tapEffect = "bounce";
    motionDraft.spring = "bouncy";
    motionChanged = true;
    changes.push("motion → bouncy spring (motion/react)");
  }
  if (motionChanged) {
    mainMotion = motionDraft;
  }

  // Approved Paper Shaders (`@paper-design/shaders-react`) fast-path
  let mainShader: SceneNode["shader"] | undefined;
  const accentHex = tokens.colors.find((c) => c.cssVar === "--color-accent")?.value ?? "#4F46E5";
  if (/\b(?:remove|clear|no|disable)\s+(?:the\s+)?(?:paper\s+)?shader\b/i.test(lower)) {
    mainShader = null;
    changes.push("removed Paper Shader");
  } else if (/\b(?:paper\s+shader|mesh\s*gradient\s+shader|shader\s+mesh|webgl\s+mesh)\b/i.test(lower)) {
    mainShader = {
      kind: "mesh-gradient",
      colors: [accentHex, "#9333EA", "#0F172A", "#38BDF8"],
      speed: 0.85,
      scale: 1,
      distortion: 0.65,
      swirl: 0.25,
      opacity: 1,
    };
    changes.push("added Paper Shader (Mesh Gradient)");
  } else if (/\bgrain\s*gradient\b/i.test(lower)) {
    mainShader = {
      kind: "grain-gradient",
      colorBack: "#0F172A",
      colors: [accentHex, "#A855F7", "#38BDF8"],
      speed: 0.8,
      softness: 0.5,
      intensity: 0.65,
      noise: 0.25,
    };
    changes.push("added Paper Shader (Grain Gradient)");
  } else if (/\bdither(?:ing)?\s*(?:shader|background|effect)?\b/i.test(lower)) {
    mainShader = {
      kind: "dithering",
      colorBack: "#0F172A",
      colorFront: accentHex,
      speed: 0.9,
      scale: 0.75,
      size: 2,
    };
    changes.push("added Paper Shader (Dithering)");
  } else if (/\bliquid\s*metal\b/i.test(lower)) {
    mainShader = {
      kind: "liquid-metal",
      colorBack: "#0F172A",
      colorFront: "#E2E8F0",
      speed: 0.8,
      scale: 0.75,
      distortion: 0.25,
    };
    changes.push("added Paper Shader (Liquid Metal)");
  } else if (/\bgod\s*rays?\b/i.test(lower)) {
    mainShader = {
      kind: "god-rays",
      colorBack: "#0B0F1A",
      colors: [accentHex, "#9333EA", "#FFFFFF"],
      speed: 0.75,
      intensity: 0.8,
    };
    changes.push("added Paper Shader (God Rays)");
  } else if (/\b(?:warp\s+shader|swirl\s+shader|paper\s+warp)\b/i.test(lower)) {
    mainShader = {
      kind: "warp",
      colors: ["#0F172A", accentHex, "#1E1B4B", "#9333EA"],
      speed: 0.9,
      distortion: 0.35,
      swirl: 0.75,
    };
    changes.push("added Paper Shader (Warp)");
  } else if (/\b(?:neuro\s*noise|neural\s+noise)\b/i.test(lower)) {
    mainShader = {
      kind: "neuro-noise",
      colorBack: "#0F172A",
      colorFront: "#FFFFFF",
      colors: [accentHex, "#38BDF8"],
      speed: 0.85,
    };
    changes.push("added Paper Shader (Neuro Noise)");
  } else if (/\b(?:dot\s*orbit|metaballs?|smoke\s*ring|pulsing\s*border)\b/i.test(lower)) {
    const kind = /dot\s*orbit/i.test(lower)
      ? "dot-orbit"
      : /metaball/i.test(lower)
        ? "metaballs"
        : /smoke/i.test(lower)
          ? "smoke-ring"
          : "pulsing-border";
    mainShader = {
      kind,
      colorBack: "#0F172A",
      colors: [accentHex, "#9333EA", "#38BDF8"],
      speed: 0.9,
    };
    changes.push(`added Paper Shader (${kind})`);
  }

  // Approved Vaul Drawer & Embla Carousel fast-path
  let mainWidget: SceneNode["widget"] | undefined;
  if (/\b(?:remove|unwrap)\s+(?:the\s+)?(?:drawer|carousel|slider)\b/i.test(lower)) {
    mainWidget = null;
    changes.push("removed interactive widget wrapper");
  } else if (/\b(?:vaul|drawer|bottom\s+sheet|slide[\s-]?up\s+sheet|side\s+drawer)\b/i.test(lower)) {
    const direction = /\bright\b/i.test(lower)
      ? "right"
      : /\bleft\b/i.test(lower)
        ? "left"
        : "bottom";
    mainWidget = {
      kind: "vaul-drawer",
      direction,
      triggerLabel: "Open Drawer",
      title: node.name,
      showHandle: true,
      dismissible: true,
      defaultOpen: false,
    };
    changes.push(`converted to Vaul Drawer (${direction})`);
  } else if (/\b(?:carousel|slider|swiper|embla|swipeable\s+slides?)\b/i.test(lower)) {
    const spvMatch = lower.match(/(\d)\s*(?:slides?|cards?|items?)\s*(?:per\s*view|at\s*a\s*time|visible)/i);
    const slidesPerView = spvMatch ? Math.max(1, Math.min(4, Number(spvMatch[1]))) : 1;
    mainWidget = {
      kind: "carousel",
      slidesPerView,
      gap: 16,
      loop: true,
      autoplay: /\bauto\s*play\b/i.test(lower),
      showArrows: true,
      showDots: true,
    };
    changes.push(`converted to Embla Carousel (${slidesPerView} slide/view)`);
  }

  if (changes.length === 0) return null;

  // Hover/Active/Focus state isolation: if the user asked to change styles ONLY on :hover/:active/:focus,
  // route ALL visual style changes exclusively into `stateStyles[targetState]` — NEVER touching default `styles`!
  if (targetState) {
    const isolatedStateStyles: Partial<StyleProps> = {
      ...mainStyles,
      ...(mainStateStyles?.[targetState] ?? {}),
    };

    const isolatedPatches: DirectNodePatch[] = [];
    const mainPatch: DirectNodePatch = { nodeId: node.id };
    if (Object.keys(isolatedStateStyles).length > 0) {
      mainPatch.stateStyles = { [targetState]: isolatedStateStyles };
    }
    if (mainMotion !== undefined) mainPatch.motion = mainMotion;
    if (mainFx !== undefined) mainPatch.fx = mainFx;
    if (mainShader !== undefined) mainPatch.shader = mainShader;

    if (
      mainPatch.stateStyles ||
      mainPatch.motion !== undefined ||
      mainPatch.fx !== undefined ||
      mainPatch.shader !== undefined
    ) {
      isolatedPatches.push(mainPatch);
    }

    // Re-route any descendant text color patches strictly into stateStyles[targetState] too!
    for (const p of patches) {
      if (p.styles && Object.keys(p.styles).length > 0) {
        isolatedPatches.push({
          nodeId: p.nodeId,
          stateStyles: { [targetState]: p.styles },
        });
      }
    }

    if (isolatedPatches.length > 0) {
      return {
        patches: isolatedPatches,
        summary: `[:${targetState}] ${changes.join(", ")}`,
      };
    }
  }

  const mainPatch: DirectNodePatch = { nodeId: node.id };
  if (Object.keys(mainStyles).length > 0) mainPatch.styles = mainStyles;
  if (Object.keys(mainSizing).length > 0) mainPatch.sizing = mainSizing;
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
  if (mainFx !== undefined) mainPatch.fx = mainFx;
  if (mainShader !== undefined) mainPatch.shader = mainShader;
  if (mainMotion !== undefined) mainPatch.motion = mainMotion;
  if (mainWidget !== undefined) mainPatch.widget = mainWidget;
  if (mainStateStyles !== undefined) mainPatch.stateStyles = mainStateStyles;

  return {
    patches: [mainPatch, ...patches],
    summary: changes.join(", "),
  };
}

const ALLOWED_STYLE_KEYS = new Set([
  "background",
  "backgroundGradient",
  "color",
  "opacity",
  "borderRadius",
  "borderColor",
  "borderWidth",
  "borderStyle",
  "boxShadow",
  "backdropBlur",
  "overflow",
  "cursor",
  "transition",
  "transform",
]);

function sanitizeStyleMap(rawStyles: unknown): Partial<StyleProps> | undefined {
  if (!rawStyles || typeof rawStyles !== "object") return undefined;
  const cleanStyles: Partial<StyleProps> = {};
  for (const [rawKey, v] of Object.entries(rawStyles as Record<string, unknown>)) {
    if (v === undefined) continue;
    const k = rawKey === "backgroundColor" ? "background" : rawKey;
    if (ALLOWED_STYLE_KEYS.has(k)) {
      (cleanStyles as Record<string, unknown>)[k] = v;
    }
  }
  return Object.keys(cleanStyles).length > 0 ? cleanStyles : undefined;
}

function sanitizePatch(raw: DirectNodePatch): DirectNodePatch | null {
  if (!raw || typeof raw.nodeId !== "string") return null;
  const out: DirectNodePatch = { nodeId: raw.nodeId };
  let hasRealChange = false;

  if (raw.name !== undefined) {
    out.name = raw.name;
    hasRealChange = true;
  }
  if (raw.hidden !== undefined) {
    out.hidden = raw.hidden;
    hasRealChange = true;
  }
  const cleanStyles = sanitizeStyleMap(raw.styles);
  if (cleanStyles) {
    out.styles = cleanStyles;
    hasRealChange = true;
  }
  if (raw.sizing && typeof raw.sizing === "object" && Object.keys(raw.sizing).length > 0) {
    out.sizing = raw.sizing;
    hasRealChange = true;
  }
  if (raw.stack && typeof raw.stack === "object" && Object.keys(raw.stack).length > 0) {
    out.stack = raw.stack;
    hasRealChange = true;
  }
  if (raw.grid && typeof raw.grid === "object" && Object.keys(raw.grid).length > 0) {
    out.grid = raw.grid;
    hasRealChange = true;
  }
  if (raw.text && typeof raw.text === "object") {
    out.text = raw.text;
    hasRealChange = true;
  }
  if (raw.vector && typeof raw.vector === "object") {
    out.vector = raw.vector;
    hasRealChange = true;
  }
  if (raw.stateStyles && typeof raw.stateStyles === "object") {
    const cleanStateStyles: NonNullable<DirectNodePatch["stateStyles"]> = {};
    const h = sanitizeStyleMap(raw.stateStyles.hover);
    const a = sanitizeStyleMap(raw.stateStyles.active);
    const f = sanitizeStyleMap(raw.stateStyles.focus);
    if (h) cleanStateStyles.hover = h;
    if (a) cleanStateStyles.active = a;
    if (f) cleanStateStyles.focus = f;
    if (Object.keys(cleanStateStyles).length > 0) {
      out.stateStyles = cleanStateStyles;
      hasRealChange = true;
    }
  }
  if (raw.replaceWithInstance && typeof raw.replaceWithInstance.componentId === "string") {
    out.replaceWithInstance = raw.replaceWithInstance;
    hasRealChange = true;
  }
  if (raw.instancePropOverrides && typeof raw.instancePropOverrides === "object") {
    out.instancePropOverrides = raw.instancePropOverrides;
    hasRealChange = true;
  }
  if (raw.fx !== undefined) {
    const cleanFx = sanitizeFxSpec(raw.fx);
    if (cleanFx !== undefined) {
      out.fx = cleanFx;
      hasRealChange = true;
    }
  }
  if (raw.shader !== undefined) {
    const cleanShader = sanitizeShaderSpec(raw.shader);
    if (cleanShader !== undefined) {
      out.shader = cleanShader;
      hasRealChange = true;
    }
  }
  if (raw.motion !== undefined) {
    const cleanMotion = sanitizeMotionSpec(raw.motion);
    if (cleanMotion !== undefined) {
      out.motion = cleanMotion;
      hasRealChange = true;
    }
  }
  if (raw.widget !== undefined) {
    const cleanWidget = sanitizeWidgetSpec(raw.widget);
    if (cleanWidget !== undefined) {
      out.widget = cleanWidget;
      hasRealChange = true;
    }
  }
  if (raw.dials !== undefined) {
    const cleanDials = sanitizeDialsSpec(raw.dials);
    if (cleanDials) {
      out.dials = cleanDials;
      hasRealChange = true;
    }
  }
  if (
    raw.appendChildren &&
    Array.isArray(raw.appendChildren.rootIds) &&
    raw.appendChildren.rootIds.length > 0 &&
    raw.appendChildren.nodes &&
    typeof raw.appendChildren.nodes === "object"
  ) {
    out.appendChildren = raw.appendChildren;
    hasRealChange = true;
  }

  return hasRealChange ? out : null;
}

interface RawStructuralPatchInput extends DirectNodePatch {
  cloneChild?: {
    sourceNodeId?: string;
    name?: string;
    insertIndex?: number;
    textOverrides?: string[] | Record<string, string>;
    styleOverrides?: Partial<StyleProps>;
  };
  appendNodes?: RawAiNode[];
  insertIndex?: number;
}

/**
 * Deep-clones an existing sibling card/tier/item subtree with fresh unique IDs and swaps in
 * fresh LLM-provided copy (`textOverrides`) across its ordered text layers & instance labels.
 * Preserves 100% of sibling visual styling while using ~10x fewer LLM output tokens!
 */
function cloneSubtreeWithTextOverrides(
  sourceNodeId: string,
  parentId: string,
  subtreeNodes: Record<string, SceneNode>,
  options?: {
    name?: string;
    textOverrides?: string[] | Record<string, string>;
    styleOverrides?: Partial<StyleProps>;
  }
): { rootId: string; nodes: Record<string, SceneNode> } | null {
  const source = subtreeNodes[sourceNodeId];
  if (!source) return null;

  const stamp = `gen_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  let counter = 0;
  const newNodes: Record<string, SceneNode> = {};
  const orderedTextNodeIds: string[] = [];
  const orderedInstanceEntries: Array<{ nodeId: string; propKey: string }> = [];

  const cloneNode = (oldId: string, nextParentId: string | null): string => {
    const orig = subtreeNodes[oldId];
    if (!orig) return "";
    const newId = `${stamp}_${counter++}`;
    const cloned: SceneNode = JSON.parse(JSON.stringify(orig)) as SceneNode;
    cloned.id = newId;
    cloned.parentId = nextParentId;
    cloned.children = [];
    newNodes[newId] = cloned;

    if (cloned.type === "text" && cloned.text) {
      orderedTextNodeIds.push(newId);
    } else if (cloned.type === "instance" && cloned.instance?.propOverrides) {
      for (const [k, v] of Object.entries(cloned.instance.propOverrides)) {
        if (typeof v === "string") {
          orderedInstanceEntries.push({ nodeId: newId, propKey: k });
        }
      }
    }

    for (const cid of orig.children) {
      const clonedChildId = cloneNode(cid, newId);
      if (clonedChildId) cloned.children.push(clonedChildId);
    }
    return newId;
  };

  const rootId = cloneNode(sourceNodeId, parentId);
  if (!rootId || !newNodes[rootId]) return null;

  if (options?.name) {
    newNodes[rootId].name = options.name;
  }
  if (options?.styleOverrides) {
    const cleanStyle = sanitizeStyleMap(options.styleOverrides);
    if (cleanStyle) {
      newNodes[rootId].styles = { ...newNodes[rootId].styles, ...cleanStyle };
    }
  }

  const overrides = options?.textOverrides;
  if (Array.isArray(overrides) && overrides.length > 0) {
    let idx = 0;
    for (const tid of orderedTextNodeIds) {
      if (idx >= overrides.length) break;
      const val = overrides[idx++];
      if (typeof val === "string" && newNodes[tid]?.text) {
        newNodes[tid].text!.content = val;
      }
    }
    for (const inst of orderedInstanceEntries) {
      if (idx >= overrides.length) break;
      const val = overrides[idx++];
      if (typeof val === "string" && newNodes[inst.nodeId]?.instance) {
        newNodes[inst.nodeId].instance!.propOverrides[inst.propKey] = val;
      }
    }
  } else if (overrides && typeof overrides === "object") {
    for (const [oldTextId, newText] of Object.entries(overrides)) {
      if (typeof newText !== "string") continue;
      // Match by original node name or original text content
      for (const cloned of Object.values(newNodes)) {
        if (
          cloned.type === "text" &&
          cloned.text &&
          (cloned.name.toLowerCase() === oldTextId.toLowerCase() ||
            cloned.text.content === oldTextId)
        ) {
          cloned.text.content = newText;
          break;
        }
      }
    }
  }

  return { rootId, nodes: newNodes };
}

/**
 * Resolves structural LLM patch ops (`cloneChild` and/or freeform `appendNodes`)
 * into hydrated `DirectNodePatch.appendChildren` payloads ready for the Zustand store!
 */
export function resolveStructuralPatchOps(
  rawPatches: unknown[],
  subtreeNodes: Record<string, SceneNode>,
  tokens: DesignTokens,
  components?: Record<string, ComponentDefinition>
): DirectNodePatch[] {
  const out: DirectNodePatch[] = [];

  for (const item of rawPatches) {
    if (!item || typeof item !== "object") continue;
    const raw = item as RawStructuralPatchInput;
    if (typeof raw.nodeId !== "string" || !subtreeNodes[raw.nodeId]) continue;

    const targetNode = subtreeNodes[raw.nodeId];
    const patchCopy: DirectNodePatch = { ...raw };
    const appendRootIds: string[] = [];
    const appendNodesMap: Record<string, SceneNode> = {};
    let insertIndex: number | undefined =
      typeof raw.cloneChild?.insertIndex === "number"
        ? raw.cloneChild.insertIndex
        : typeof raw.insertIndex === "number"
          ? raw.insertIndex
          : undefined;

    // 1. Token-efficient cloneChild (clones an existing sibling card/tier/item & fills fresh copy)
    if (raw.cloneChild && typeof raw.cloneChild === "object") {
      const candidateSourceId =
        (raw.cloneChild.sourceNodeId && subtreeNodes[raw.cloneChild.sourceNodeId]
          ? raw.cloneChild.sourceNodeId
          : null) ??
        // Fallback: if LLM referenced a container or omitted sourceNodeId, clone its last structured child!
        [...targetNode.children]
          .reverse()
          .find((cid) => {
            const c = subtreeNodes[cid];
            return c && (c.type === "stack" || c.type === "grid" || c.type === "instance");
          }) ??
        targetNode.children[targetNode.children.length - 1] ??
        null;

      if (candidateSourceId) {
        const cloned = cloneSubtreeWithTextOverrides(
          candidateSourceId,
          targetNode.id,
          subtreeNodes,
          {
            name: raw.cloneChild.name,
            textOverrides: raw.cloneChild.textOverrides,
            styleOverrides: raw.cloneChild.styleOverrides,
          }
        );
        if (cloned) {
          appendRootIds.push(cloned.rootId);
          Object.assign(appendNodesMap, cloned.nodes);
        }
      }
    }

    // 2. Freeform appendNodes (hydrates brand-new AiNodeSpec subtrees via hydrateNodeTree WITH live components!)
    if (Array.isArray(raw.appendNodes) && raw.appendNodes.length > 0) {
      const prefix = `add_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const counter = { n: 0 };
      for (const spec of raw.appendNodes.slice(0, 6)) {
        if (!spec || typeof spec !== "object") continue;
        const hydratedRootId = hydrateNodeTree(
          spec,
          targetNode.id,
          appendNodesMap,
          prefix,
          counter,
          tokens,
          0,
          components
        );
        if (hydratedRootId) {
          // Defensive guard: never allow an empty 0x0 invisible stack named "Button" / "CTA"!
          const hRoot = appendNodesMap[hydratedRootId];
          if (
            hRoot &&
            hRoot.type === "stack" &&
            hRoot.children.length === 0 &&
            /\b(?:button|btn|cta)\b/i.test(hRoot.name)
          ) {
            const labelId = `${prefix}_lbl_${counter.n++}`;
            const labelContent =
              hRoot.name.replace(/\b(?:button|btn|cta)\b/gi, "").trim() || "Get Started";
            hRoot.sizing = { widthMode: "hug", heightMode: "hug" };
            hRoot.stack = {
              direction: "row",
              gap: "8px",
              paddingTop: "10px",
              paddingRight: "18px",
              paddingBottom: "10px",
              paddingLeft: "18px",
              align: "center",
              justify: "center",
              wrap: false,
            };
            hRoot.styles = {
              background: "var(--color-accent)",
              borderRadius: "var(--radius-sm)",
              cursor: "pointer",
              ...hRoot.styles,
            };
            hRoot.children = [labelId];
            appendNodesMap[labelId] = {
              id: labelId,
              name: "Label",
              type: "text",
              parentId: hydratedRootId,
              children: [],
              sizing: { widthMode: "hug", heightMode: "hug" },
              positioning: { mode: "flow" },
              styles: { color: "#FFFFFF" },
              text: {
                content: labelContent,
                style: { fontFamily: "Inter", fontSize: 13, fontWeight: 600, lineHeight: 1.2 },
              },
            };
          }
          appendRootIds.push(hydratedRootId);
        }
      }
    }

    if (appendRootIds.length > 0) {
      patchCopy.appendChildren = {
        rootIds: appendRootIds,
        nodes: appendNodesMap,
        ...(insertIndex !== undefined ? { insertIndex } : {}),
      };
      // If appending into a CSS grid that had fewer columns than the new total child count (up to 4), bump columns automatically
      if (
        targetNode.type === "grid" &&
        targetNode.grid &&
        !patchCopy.grid?.columns
      ) {
        const newTotal = targetNode.children.length + appendRootIds.length;
        if (newTotal > targetNode.grid.columns && newTotal <= 4) {
          patchCopy.grid = { ...(patchCopy.grid ?? {}), columns: newTotal };
        }
      }
    }

    const clean = sanitizePatch(patchCopy);
    if (clean) out.push(clean);
  }

  return out;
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
  components?: Record<string, ComponentDefinition>;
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

  // Token-diet subgraph selector: send ONLY the pinned nodes, their parent, their descendants,
  // and their similar sibling nodes (strips ~60% prompt bloat on large components!)
  const relevantIds = new Set<string>();
  const addTree = (id: string, maxDepth = 4) => {
    if (maxDepth < 0 || relevantIds.has(id)) return;
    const n = params.subtreeNodes[id];
    if (!n) return;
    relevantIds.add(id);
    for (const cid of n.children) addTree(cid, maxDepth - 1);
  };

  const collectOrderedTexts = (rootId: string): string[] => {
    const texts: string[] = [];
    const instLabels: string[] = [];
    const walk = (id: string) => {
      const n = params.subtreeNodes[id];
      if (!n) return;
      if (n.type === "text" && n.text) {
        texts.push(n.text.content);
      } else if (n.type === "instance" && n.instance?.propOverrides) {
        for (const v of Object.values(n.instance.propOverrides)) {
          if (typeof v === "string") instLabels.push(v);
        }
      }
      for (const cid of n.children) walk(cid);
    };
    walk(rootId);
    return [...texts, ...instLabels];
  };

  const enrichedAnnotations = params.annotations.map((ann) => {
    const tNode = params.subtreeNodes[ann.targetNodeId];
    const similar = tNode
      ? findSimilarTargetsForAnnotation(tNode, ann.instruction, params.subtreeNodes)
      : [];
    let templateChild: { sourceNodeId: string; name: string; orderedTexts: string[] } | undefined;
    if (tNode) {
      addTree(tNode.id, 5);
      if (tNode.parentId && params.subtreeNodes[tNode.parentId]) {
        relevantIds.add(tNode.parentId);
      }
      for (const s of similar) addTree(s.id, 4);

      if ((tNode.type === "grid" || tNode.type === "stack") && tNode.children.length > 0) {
        const lastStructuredChildId = [...tNode.children]
          .reverse()
          .find((cid) => {
            const c = params.subtreeNodes[cid];
            return c && (c.type === "stack" || c.type === "grid" || c.type === "instance");
          });
        if (lastStructuredChildId && params.subtreeNodes[lastStructuredChildId]) {
          templateChild = {
            sourceNodeId: lastStructuredChildId,
            name: params.subtreeNodes[lastStructuredChildId].name,
            orderedTexts: collectOrderedTexts(lastStructuredChildId),
          };
        }
      }
    }
    const targetState = detectTargetStateScope(ann.instruction) ?? "default";
    return {
      ...ann,
      targetState,
      similarNodeIds: similar.map((n) => n.id),
      ...(templateChild ? { templateChild } : {}),
    };
  });

  const compactNodes = Array.from(relevantIds)
    .map((id) => params.subtreeNodes[id])
    .filter((n): n is SceneNode => Boolean(n))
    .map((n) => {
      const entry: Record<string, unknown> = {
        id: n.id,
        name: n.name,
        type: n.type,
        parentId: n.parentId,
        sizing: n.sizing,
      };
      if (n.children.length > 0) entry.children = n.children;
      if (Object.keys(n.styles).length > 0) entry.styles = n.styles;
      if (n.stateStyles && Object.keys(n.stateStyles).length > 0) entry.stateStyles = n.stateStyles;
      if (n.stack) entry.stack = n.stack;
      if (n.grid) entry.grid = n.grid;
      if (n.text) entry.text = n.text;
      if (n.instance) entry.instance = n.instance;
      if (n.fx) entry.fx = n.fx;
      if (n.shader) entry.shader = n.shader;
      if (n.motion) entry.motion = n.motion;
      if (n.widget) entry.widget = n.widget;
      return entry;
    });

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
    formatApprovedLibrariesForPrompt(),
    'Return ONLY a single raw minified JSON object: {"patches":[{"nodeId":"...","sizing":{...},"styles":{...},"stateStyles":{"hover":{...}},"text":{...},"stack":{...},"grid":{...},"fx":{...},"shader":{...},"motion":{...},"replaceWithInstance":{...},"cloneChild":{"sourceNodeId":"...","name":"...","textOverrides":["..."]},"appendNodes":[{...}]}],"summaries":{"<annotationId>":"concise 4-8 word summary"}}',
    "- ADDING NEW CONTENT / CARDS / TIERS / ELEMENTS (IMPORTANT!):",
    '  1. PREFERRED (Token-efficient & 100% style-matched): When adding another card, tier, column, list item, or sibling to a container (`grid`/`stack`) that ALREADY has sibling items, emit `cloneChild: {"sourceNodeId":"<id of an existing sibling card>","name":"<new card name>","textOverrides":["<text 1>","<text 2>",...]}` on the container `nodeId`, supplying fresh realistic data in the exact order of the source card\'s text layers!',
    '  2. BRAND-NEW ELEMENTS: When adding something that has no existing sibling template (e.g. a new badge, subtitle, CTA button, icon, or section), emit `appendNodes: [{"type":"stack"|"grid"|"text"|"vector"|"instance","name":"...","content":"...","styles":{...},"children":[...]}]` on the container `nodeId` (use `{"type":"instance","componentId":"<id>","props":{...}}` for existing library components!).',
    '- STRICT STATE ISOLATION: When an annotation has `targetState: "hover"` (or `"active"` / `"focus"`), put ALL style changes EXCLUSIVELY inside `stateStyles.hover` (or `stateStyles[targetState]`) and DO NOT emit top-level `styles`!',
    "- BULK / SIMILAR ELEMENT AWARENESS: Whenever the user says 'every card', 'all cards', 'all quotes', or plural language, emit patches for EVERY ID in `similarNodeIds`, not just `targetNodeId`!",
    "- For full-height / stretching inside a horizontal row, patch `sizing: { heightMode: \"fill\" }` on the child AND `stack: { align: \"stretch\" }` on its row parent.",
    "- For interactive/animated backgrounds or hover motion, ALWAYS emit real `shader`, `fx`, and/or `motion` objects from the Approved Libraries above.",
  ].join("\n");

  const userPrompt = JSON.stringify({
    annotations: enrichedAnnotations,
    nodes: compactNodes,
  });

  const runDirectCall = async (compactRetry = false) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 90_000);
    try {
      const promptToSend = compactRetry
        ? [
            `Edit HTML/CSS component "${params.componentName}". Return ONLY minified JSON: {"patches":[{"nodeId":"...","styles":{...},"stateStyles":{"hover":{...}},"text":{...},"stack":{...},"grid":{...},"cloneChild":{"sourceNodeId":"...","name":"...","textOverrides":["..."]},"appendNodes":[{...}]}],"summaries":{"<annId>":"short summary"}}.`,
            "Use `cloneChild` to add a style-matched sibling card with fresh copy, or `appendNodes` for brand-new elements (`type`: stack|grid|text|vector|instance). For `targetState:\"hover\"`, emit ONLY `stateStyles.hover`.",
          ].join("\n")
        : systemPrompt;

      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: params.modelId,
          messages: [
            { role: "system", content: promptToSend },
            { role: "user", content: userPrompt },
          ],
          temperature: 0.25,
          top_p: 0.9,
          max_tokens: compactRetry ? 1600 : 2400,
          stream: false,
          enable_thinking: false,
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status}: ${errText.slice(0, 180)}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const raw = data.choices?.[0]?.message?.content ?? "";
      const parsed = extractJsonFromLlmOutput(raw) as {
        patches?: unknown[];
        summaries?: Record<string, string>;
      };
      const resolvedPatches = resolveStructuralPatchOps(
        Array.isArray(parsed?.patches) ? parsed.patches : [],
        params.subtreeNodes,
        params.tokens,
        params.components
      );
      const validPatches = enforceTargetStateOnPatches(
        resolvedPatches,
        params.annotations,
        params.subtreeNodes
      );
      return {
        patches: validPatches,
        summaries: parsed?.summaries && typeof parsed.summaries === "object" ? parsed.summaries : {},
      };
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    return await runDirectCall(false);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/HTTP 500|APC prefill memory budget|context length/i.test(msg)) {
      return await runDirectCall(true);
    }
    throw err;
  }
}
