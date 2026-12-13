import { NextResponse } from "next/server";
import { generateText } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type {
  AIProviderSettings,
  ComponentDefinition,
  DesignTokens,
  SceneNode,
  StudioSpace,
} from "@/types/document";
import { createDefaultTokens } from "@/data/starter-project";
import { resolveTextStyle } from "@/lib/css-compiler";
import {
  type AIVariationContext,
} from "@/lib/ai-variations";
import {
  buildComponentCatalog,
  formatComponentCatalogForPrompt,
  generateOfflineCompactWidgetVariations,
  generateOfflineSeededSectionVariations,
  hydrateFreeformVariations,
  hydrateNodeTree,
  type ComponentCatalogEntry,
  type FreeformVariationPayload,
} from "@/lib/freeform-ai-tree";
import {
  formatCreativeSeedDirective,
  rollCreativeSeed,
} from "@/lib/creative-seed";
import { formatApprovedLibrariesForPrompt } from "@/lib/approved-libraries";

export const maxDuration = 300;
import {
  callLocalQwenChatReply,
  callLocalQwenFreeformTurn,
  callLocalQwenSingleOptionFix,
  DEFAULT_MLX_BASE_URL,
  DEFAULT_MLX_MODEL_ID,
  discoverLocalEndpoints,
  extractJsonFromLlmOutput,
  stripThinkingTags,
} from "@/lib/local-llm";

type AIChatMode = "auto" | "ask" | "create";
type AIWorkflowMode = "build-component" | "edit-component" | "build-page";

interface ChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}

interface ActiveExplorationSummary {
  id: string;
  prompt: string;
  options: Array<{
    id: string;
    label: string;
    subtitle: string;
  }>;
}

interface ChatRequestBody {
  prompt?: string;
  mode?: AIChatMode;
  workflowMode?: AIWorkflowMode;
  /** Optional explicit numeric seed for reproducible art-direction rolls */
  seed?: number;
  activeComponentId?: string | null;
  activeComponentName?: string | null;
  /** Active 3-variation exploration currently on stage (enables surgical Option A/B/C fixes!) */
  activeExploration?: ActiveExplorationSummary | null;
  /** Explicit 0/1/2 index when the user clicks "Remake" on a single option card */
  fixOptionIndex?: number | null;
  /** Rich catalog of reusable components (with role hints + prop schemas) for nested instantiation */
  componentCatalog?: ComponentCatalogEntry[];
  recentHistory?: ChatHistoryItem[];
  context?: {
    space?: StudioSpace;
    pageId?: string;
    pageName?: string;
    targetParentId?: string | null;
    replaceNodeId?: string | null;
    selectedNode?: SceneNode | null;
    tokens?: DesignTokens;
    components?: Record<string, ComponentDefinition>;
  };
  aiSettings?: Partial<AIProviderSettings>;
}

type ResolvedProvider =
  | {
      kind: "local-qwen";
      baseUrl: string;
      modelId: string;
      apiKey: string;
      label: string;
    }
  | { kind: "anthropic"; apiKey: string; modelId: string; label: string }
  | { kind: "google"; apiKey: string; modelId: string; label: string }
  | { kind: "openai"; apiKey: string; modelId: string; label: string }
  | { kind: "local"; label: "Local Studio" };

/**
 * Detects when the user wants to surgically fix, update, or remake ONE specific option
 * (Option A / B / C) of the currently active exploration without disturbing the other two!
 */
function detectSingleOptionTarget(
  prompt: string,
  activeExploration?: ActiveExplorationSummary | null,
  explicitIndex?: number | null,
  recentHistory?: ChatHistoryItem[]
): { optionIndex: 0 | 1 | 2; letter: "A" | "B" | "C" } | null {
  if (!activeExploration || !Array.isArray(activeExploration.options) || activeExploration.options.length === 0) {
    return null;
  }
  const letters: Array<"A" | "B" | "C"> = ["A", "B", "C"];
  if (
    typeof explicitIndex === "number" &&
    (explicitIndex === 0 || explicitIndex === 1 || explicitIndex === 2) &&
    activeExploration.options[explicitIndex]
  ) {
    return { optionIndex: explicitIndex, letter: letters[explicitIndex] };
  }

  const lower = prompt.toLowerCase();
  const hasActionVerb =
    /\b(?:fix|remake|regenerate|redo|rework|rebuild|update|change|replace|swap|adjust|tweak|improve|make|use|put|add|remove|broken|messed\s+up)\b/i.test(
      lower
    );
  if (!hasActionVerb) return null;

  // Never trigger single-option target when user explicitly asks to change ALL options
  if (/\b(?:all\s+(?:3|three|of\s+them)|every\s+option|all\s+options)\b/i.test(lower)) {
    return null;
  }

  // Explicit mention of Option A / B / C or first / second / third one
  if (/\b(?:option\s*a|first\s+(?:one|option|design|composition)|option\s*1|#1)\b/i.test(lower) && activeExploration.options[0]) {
    return { optionIndex: 0, letter: "A" };
  }
  if (/\b(?:option\s*b|second\s+(?:one|option|design|composition)|option\s*2|#2)\b/i.test(lower) && activeExploration.options[1]) {
    return { optionIndex: 1, letter: "B" };
  }
  if (/\b(?:option\s*c|third\s+(?:one|option|design|composition)|option\s*3|#3)\b/i.test(lower) && activeExploration.options[2]) {
    return { optionIndex: 2, letter: "C" };
  }

  // Follow-up pronoun reference ("remake it", "fix it", "just redo it") right after discussing Option A/B/C!
  const refersToIt =
    /\b(?:remake|fix|regenerate|redo|rebuild|update|replace)\s+(?:it|that|that\s+one)\b/i.test(lower) ||
    /\b(?:it'?s\s+(?:all\s+)?(?:messed\s+up|broken))\b/i.test(lower);
  if (refersToIt && recentHistory && recentHistory.length > 0) {
    const recentSlice = recentHistory
      .slice(-3)
      .map((m) => m.content)
      .join(" ");
    if (/\boption\s*a\b|\bfirst\s+(?:one|option)\b/i.test(recentSlice) && activeExploration.options[0]) {
      return { optionIndex: 0, letter: "A" };
    }
    if (/\boption\s*b\b|\bsecond\s+(?:one|option)\b/i.test(recentSlice) && activeExploration.options[1]) {
      return { optionIndex: 1, letter: "B" };
    }
    if (/\boption\s*c\b|\bthird\s+(?:one|option)\b/i.test(recentSlice) && activeExploration.options[2]) {
      return { optionIndex: 2, letter: "C" };
    }
  }

  return null;
}

/**
 * Detects when the user is critiquing or asking to fix/refine ALL options in the
 * currently active exploration (e.g. "Each of these is only two tiers. You're missing
 * a third tier in all of them.", "make all of them darker", "add a 3rd column to each")
 * so we preserve the original subject & update the 3 options IN PLACE instead of
 * spawning a duplicate stacked exploration strip!
 */
function detectAllOptionsRefinement(
  prompt: string,
  activeExploration?: ActiveExplorationSummary | null,
  mode: AIChatMode = "auto"
): boolean {
  if (mode === "ask") return false;
  if (!activeExploration || !activeExploration.prompt || activeExploration.options.length === 0) {
    return false;
  }
  const lower = prompt.trim().toLowerCase();

  // Pure vague rejection ("I don't like any of your options", "these look bad") stays conversational
  const isVagueRejectionOnly =
    /\b(?:i\s+don'?t\s+like|don'?t\s+like|dont\s+like|hate\s+(?:these|them|all)|none\s+of\s+(?:these|them)|start\s+over|scrap\s+(?:these|them|all))\b/i.test(
      lower
    ) &&
    !/\b(?:missing|add|make|use|with|change|update|fix|darker|lighter|bolder|simpler|column|tier|card|button|cta|icon|more|less)\b/i.test(
      lower
    );
  if (isVagueRejectionOnly) return false;

  // Don't hijack if user explicitly asks to build a brand-new unrelated component type
  const origLower = activeExploration.prompt.toLowerCase();
  const asksForDifferentNewThing =
    /\b(?:create|build|generate|make\s+me|design)\s+(?:a|an|new)\s+(?:button|toast|navbar|footer|hero|modal|drawer|form|login|signup|sidebar|testimonial|pricing|faq|bento|dashboard|table|chart|badge|input|search)\b/i.test(
      lower
    ) &&
    !origLower.split(/\s+/).some((w) => w.length >= 4 && lower.includes(w));
  if (asksForDifferentNewThing) return false;

  // Explicit reference to current options / missing items / style tweaks across them
  return (
    /\b(?:each\s+of\s+(?:these|them)|all\s+of\s+(?:them|these)|in\s+all\s+of\s+them|every\s+(?:one|option)|all\s+(?:3|three|options)|these\s+(?:options|variations|designs|cards|three)|(?:they(?:'re|\s+are)?|you(?:'re|\s+are)?|all)\s+missing|missing\s+(?:a|the)\s+(?:third|3rd|fourth|4th|second|2nd|extra|another|cta|button|tier|column|card)|only\s+(?:two|2|one|1)\s+(?:tiers?|columns?|cards?|plans?|items?)|add\s+(?:a|the)\s+(?:third|3rd|fourth|4th|extra|another)\s+(?:tier|column|card|plan|item)|(?:make|change|update|fix|remake|redo|rework|regenerate)\s+(?:them|these|all|each)|try\s+again|use\s+our|with\s+our)\b/i.test(
      lower
    ) ||
    (prompt.length < 75 &&
      /\b(?:darker|lighter|more\s+contrast|less\s+busy|simpler|bolder|cleaner|more\s+minimal|more\s+modern|more\s+colorful|bigger\s+text|tighter)\b/i.test(
        lower
      ))
  );
}

/**
 * Classifies a chat prompt as conversational Q&A / critique / feedback ("reply")
 * vs. 3-variation visual generation ("variations").
 */
function detectIntent(
  prompt: string,
  mode: AIChatMode = "auto"
): "reply" | "variations" {
  if (mode === "ask") return "reply";
  if (mode === "create") return "variations";

  const trimmed = prompt.trim();
  const lower = trimmed.toLowerCase();

  // Feedback, rejection, critique, or dissatisfaction MUST be handled conversationally
  // — NEVER turned into a component titled "I don't like any of your options"!
  const isFeedbackOrRejection =
    /\b(?:i\s+don'?t\s+like|don'?t\s+like|dont\s+like|dislike|hate\s+(?:these|them|this|all|it)|none\s+of\s+(?:these|them|those|your|the)|not\s+what\s+i|not\s+(?:good|great|quite|working|right)|doesn'?t\s+(?:look|work|fit)|doesnt\s+(?:look|work|fit)|looks?\s+(?:bad|ugly|generic|boring|plain|weird|off|broken|the\s+same)|too\s+(?:generic|boring|plain|busy|big|much|cluttered|similar)|all\s+(?:look\s+)?the\s+same|same\s+(?:three|3|layout|design|thing|template)|these\s+(?:are|look)\s+(?:bad|ugly|generic|boring|the\s+same|awful|terrible)|you\s+(?:gave|made|keep\s+making)\s+me|that'?s\s+not|this\s+isn'?t|start\s+over|scrap\s+(?:these|them|all|this)|never\s*mind|cancel|forget\s+it)\b/.test(
      lower
    ) ||
    /^(?:no|nope|nah|meh|bad|ugly|boring|wrong|stop|terrible|awful|no\s+thanks|not\s+really)\b[.!]?$/.test(
      lower
    );

  // Explicit build / generation verbs (only when NOT rejecting previous output)
  const hasExplicitBuildVerb =
    /\b(?:create|build|generate|redesign)\b/.test(lower) ||
    /\b(?:make|add)\s+(?:a|an|me|us|some|new)\b/.test(lower) ||
    /\b(?:i\s+want|i\s+need|give\s+me|show\s+me)\s+(?:a|an|some|3|three)\b/.test(lower) ||
    /(?:^|(?:please|can you|could you|help me|let's|lets)\s+)design\s+(?!tokens?\b|system\b|critique\b|review\b|audit\b|language\b)/.test(
      lower
    );

  if (isFeedbackOrRejection && !hasExplicitBuildVerb) {
    return "reply";
  }

  if (hasExplicitBuildVerb) {
    return "variations";
  }

  const endsWithQuestion = trimmed.endsWith("?");
  const hasConversationalPattern =
    /^(?:why|how|what|where|when|who|which|explain|describe|compare|summarize|list|show me how)\b/.test(
      lower
    ) ||
    /\b(?:why |how |what |where |when |can you explain|could you explain|tell me|do you|is there|are they|are there|review |critique |audit |help me understand|what's wrong|whats wrong|explain my|explain the|explain this)\b/.test(
      lower
    ) ||
    /^(?:thanks|thank you|thx|hello|hi|hey|yo|good morning|good afternoon|good evening|ok|okay|got it|cool|nice|awesome|wait|hmm|ugh)\b/.test(
      lower
    );

  if (endsWithQuestion || hasConversationalPattern) {
    return "reply";
  }

  return "variations";
}

function resolveWorkflowDecision(
  prompt: string,
  contextSpace: StudioSpace,
  explicitWorkflow?: AIWorkflowMode,
  activeComponentId?: string | null,
  hasSelectedNode?: boolean
): {
  workflowMode: AIWorkflowMode;
  targetSpace: StudioSpace;
  replaceComponentId: string | null;
} {
  const lower = prompt.toLowerCase();
  const isRefinementPrompt =
    /\b(?:make it|make this|update this|change the|tighten|bigger|smaller|bolder|lighter|darker|refine|tweak|adjust|improve|fix the|change color|add a variant|redesign this)\b/i.test(
      lower
    );
  const explicitlyNewCreation =
    /\b(?:create|build|make|generate|add)\s+(?:a|an|new)\b/i.test(lower);

  // Respect explicit workflow pill when provided
  if (explicitWorkflow === "edit-component" && activeComponentId && !explicitlyNewCreation) {
    return {
      workflowMode: "edit-component",
      targetSpace: "edit-component",
      replaceComponentId: activeComponentId,
    };
  }
  if (explicitWorkflow === "build-component") {
    return {
      workflowMode: "build-component",
      targetSpace: "build-component",
      replaceComponentId: null,
    };
  }
  if (explicitWorkflow === "build-page") {
    return {
      workflowMode: "build-page",
      targetSpace: "pages",
      replaceComponentId: null,
    };
  }

  // Automatic selection-aware fallback:
  // 1. Editing an open component in Edit Component space with a refinement prompt -> edit in place
  if (
    contextSpace === "edit-component" &&
    activeComponentId &&
    isRefinementPrompt &&
    !explicitlyNewCreation
  ) {
    return {
      workflowMode: "edit-component",
      targetSpace: "edit-component",
      replaceComponentId: activeComponentId,
    };
  }
  // 2. On Pages space -> build-page (still auto-saves to Components AND places live Instance!)
  if (contextSpace === "pages" && (hasSelectedNode || /\bpage\b/i.test(lower))) {
    return {
      workflowMode: "build-page",
      targetSpace: "pages",
      replaceComponentId: null,
    };
  }
  // 3. Default component-first: nothing selected or in Build Component -> build a new Component!
  return {
    workflowMode: "build-component",
    targetSpace: "build-component",
    replaceComponentId: null,
  };
}

function describeSelectedNode(
  node: SceneNode | null | undefined,
  tokens: DesignTokens
): string {
  if (!node) return "None selected.";

  const lines: string[] = [
    `Selected layer: "${node.name}" (id: ${node.id}, type: ${node.type})`,
    `Positioning: ${node.positioning.mode}${node.positioning.mode !== "flow" ? " (opted out of Auto Layout via PIN)" : " (strict Auto Layout flow)"}`,
    `Sizing: width=${node.sizing.widthMode}${node.sizing.width ? `(${node.sizing.width}px)` : ""}, height=${node.sizing.heightMode}${node.sizing.height ? `(${node.sizing.height}px)` : ""}`,
  ];

  if (node.stack) {
    lines.push(
      `Stack layout: direction=${node.stack.direction}, gap=${node.stack.gap}, align=${node.stack.align}, justify=${node.stack.justify}, padding=${node.stack.paddingTop} ${node.stack.paddingRight} ${node.stack.paddingBottom} ${node.stack.paddingLeft}, wrap=${node.stack.wrap}`
    );
  }
  if (node.grid) {
    lines.push(
      `Grid layout: columns=${node.grid.columns}, gap=${node.grid.gap}, align=${node.grid.align}`
    );
  }
  if (node.text) {
    const resolvedText = resolveTextStyle(node.text.style, tokens);
    const tokenName = node.text.style.typographyTokenId
      ? tokens.typography.find((t) => t.id === node.text?.style.typographyTokenId)?.name
      : undefined;
    lines.push(
      `Text content: "${node.text.content.slice(0, 140)}"`,
      `Typography: font="${resolvedText.fontFamily}", size=${resolvedText.fontSize}px, weight=${resolvedText.fontWeight}, lineHeight=${resolvedText.lineHeight}, letterSpacing=${resolvedText.letterSpacing}em${tokenName ? `, token="${tokenName}"` : ""}`
    );
  }
  const styleEntries = Object.entries(node.styles).filter(
    ([, val]) => val !== undefined && val !== ""
  );
  if (styleEntries.length > 0) {
    lines.push(
      `Styles: ${styleEntries.map(([k, v]) => `${k}=${String(v)}`).join(", ")}`
    );
  }
  if (node.instance) {
    lines.push(
      `Component instance of "${node.instance.componentId}", variants=${JSON.stringify(node.instance.variantSelection)}`
    );
  }
  return lines.join("\n");
}

function buildStudioContextSummary(
  context: AIVariationContext,
  pageName?: string
): string {
  const colors = context.tokens.colors
    .map((c) => `${c.name} (${c.cssVar}: ${c.value})`)
    .join(", ");
  const typography = context.tokens.typography
    .map((t) => `${t.name} [${t.role}]: ${t.fontFamily} ${t.fontSize}px / ${t.fontWeight}`)
    .join(", ");
  const spacing = context.tokens.spacing
    .map((s) => `${s.name} (${s.cssVar}: ${s.value})`)
    .join(", ");
  const radii = context.tokens.radii
    .map((r) => `${r.name} (${r.cssVar}: ${r.value})`)
    .join(", ");
  const comps = Object.values(context.components ?? {})
    .map(
      (c) =>
        `${c.name} (${c.category}, ${Object.keys(c.variants).length} variants, ${c.props.length} props)`
    )
    .join(", ");

  return [
    `Active Space: ${context.space}`,
    `Active Page: ${pageName ?? context.pageId} (${context.pageId})`,
    describeSelectedNode(context.selectedNode, context.tokens),
    `Color Tokens (${context.tokens.colors.length}): ${colors || "None"}`,
    `Typography Tokens (${context.tokens.typography.length}): ${typography || "None"}`,
    `Spacing Tokens: ${spacing || "None"}`,
    `Radii Tokens: ${radii || "None"}`,
    `Reusable Components (${Object.keys(context.components ?? {}).length}): ${comps || "None"}`,
  ].join("\n");
}

function buildLocalStudioReply(
  prompt: string,
  context: AIVariationContext,
  pageName?: string,
  offlineHint?: string
): string {
  const lower = prompt.toLowerCase();
  const sel = context.selectedNode;
  const suffix = offlineHint ? `\n\n*(${offlineHint})*` : "";

  if (
    /\b(?:don'?t like|dont like|none of|generic|same|boring|ugly|not what|wrong|scrap|start over|dislike|hate)\b/.test(
      lower
    )
  ) {
    return `Heard — let's ditch those options. Tell me the exact aesthetic, structure, or component you want instead (e.g. *a sharp monochrome button with an icon*, *a compact dark toast with an undo link*, or *an asymmetric editorial quote card*) and I'll generate 3 completely different directions.${suffix}`;
  }

  if (/\b(?:font|typeface|typography|text style|family|weight)\b/.test(lower)) {
    if (sel?.text) {
      const resolved = resolveTextStyle(sel.text.style, context.tokens);
      const tok = sel.text.style.typographyTokenId
        ? context.tokens.typography.find((t) => t.id === sel.text?.style.typographyTokenId)
        : undefined;
      return `**${sel.name}** is using **${resolved.fontFamily}** at **${resolved.fontSize}px** (weight ${resolved.fontWeight}, line-height ${resolved.lineHeight})${tok ? `, bound to your **${tok.name}** typography token` : ""}.${suffix}`;
    }
    const typeList = context.tokens.typography
      .map((t) => `• **${t.name}** (${t.role}): ${t.fontFamily} · ${t.fontSize}px / ${t.fontWeight}`)
      .join("\n");
    return `Here are the active typography tokens in your Design System:\n${typeList}\n\nSelect a specific text layer on the artboard to inspect its exact resolved font.${suffix}`;
  }

  if (/\b(?:token|color|palette|spacing|radius|radii|design system)\b/.test(lower)) {
    const colorList = context.tokens.colors
      .slice(0, 8)
      .map((c) => `**${c.name}** (\`${c.cssVar}\` = \`${c.value}\`)`)
      .join(", ");
    const typeCount = context.tokens.typography.length;
    return `Your Design System defines **${context.tokens.colors.length} color tokens**, **${typeCount} typography roles**, **${context.tokens.spacing.length} spacing steps**, and **${context.tokens.radii.length} radii**.\n\nKey colors: ${colorList}.\n\nAll Auto Layout layers bind directly to CSS custom properties so updating any token in the **Design System** space updates every page and component live.${suffix}`;
  }

  if (/\b(?:scroll|scrollable|overflow|clip|cut off|height)\b/.test(lower)) {
    const overflowInfo = sel?.styles.overflow
      ? `The selected layer **${sel.name}** currently has \`overflow: ${sel.styles.overflow}\` and height mode \`${sel.sizing.heightMode}\`.`
      : `Preview cards and artboard frames only scroll when a container has \`overflow: auto\` or a constrained fixed/max height.`;
    return `${overflowInfo} Switching the container's height mode to **Hug** (\`height: fit-content\`) or \`overflow: visible\` lets Auto Layout expand naturally without inner scrollbars.${suffix}`;
  }

  if (/\b(?:contrast|accessibility|wcag|legible|readable|critique|review|audit)\b/.test(lower)) {
    const surface = context.tokens.colors.find((c) => c.cssVar === "--color-canvas" || c.group === "surface");
    const text = context.tokens.colors.find((c) => c.cssVar === "--color-text" || c.group === "text");
    const accent = context.tokens.colors.find((c) => c.cssVar === "--color-accent" || c.group === "accent");
    return `Quick studio check on **${sel ? sel.name : pageName ?? "active page"}**:\n• Keep body copy at **≥ 4.5:1** contrast against ${surface ? `\`${surface.value}\`` : "your canvas surface"} (current primary text token: ${text ? `\`${text.value}\`` : "default"}).\n• Reserve your accent (${accent ? `\`${accent.value}\`` : "indigo"}) for primary CTAs and active states so visual hierarchy stays crisp.\n• Keep nested stacks in **Flow** mode and reserve amber \`PIN\` positioning only for floating badges or overlays.${suffix}`;
  }

  if (/\b(?:component|instance|master|variant|slot)\b/.test(lower)) {
    const compNames = Object.values(context.components ?? {})
      .map((c) => `**${c.name}** (${Object.keys(c.variants).length}v)`)
      .join(", ");
    return `You currently have **${Object.keys(context.components ?? {}).length} reusable components**: ${compNames || "none yet"}.\n\nUse **Build** to generate 3 new component directions with AI, **Edit** to annotate & refine masters with direct dials, or **Pages** to place live instances into responsive Auto Layout flow.${suffix}`;
  }

  if (/^(?:hi|hello|hey|thanks|thank you)\b/.test(lower)) {
    return `Hey! I'm your Studio AI — ready to answer questions about your **${pageName ?? "active"}** layout, tokens, and components, or build **3 side-by-side component variations** whenever you describe something to design.${suffix}`;
  }

  return `Inspecting **${sel ? `${sel.name} (${sel.type})` : `${pageName ?? "Home"} (${context.space} space)`}**: your document has **${context.tokens.colors.length} color tokens**, **${context.tokens.typography.length} typography tokens**, and **${Object.keys(context.components ?? {}).length} reusable components**.\n\nAsk anything specific about spacing, fonts, contrast, or components — or switch to **Create** mode when you want me to generate 3 side-by-side variations on the canvas.${suffix}`;
}

async function resolveProvider(
  settings?: Partial<AIProviderSettings>
): Promise<ResolvedProvider> {
  const pref = settings?.provider ?? "auto";
  const byokKey = settings?.apiKey?.trim() ?? "";
  const modelOverride = settings?.model?.trim() ?? "";
  const baseUrlOverride =
    settings?.baseUrl?.trim() ||
    process.env.STUDIO_MLX_ORIGIN?.trim() ||
    process.env.LOCAL_LLM_BASE_URL?.trim() ||
    "";
  const envLocalModel = process.env.LOCAL_LLM_MODEL?.trim() || "";

  if (pref === "local") {
    return { kind: "local", label: "Local Studio" };
  }

  if (pref === "local-qwen") {
    const discovery = await discoverLocalEndpoints(
      baseUrlOverride || DEFAULT_MLX_BASE_URL,
      modelOverride || envLocalModel || DEFAULT_MLX_MODEL_ID
    );
    if (discovery.best) {
      return {
        kind: "local-qwen",
        baseUrl: discovery.best.baseUrl,
        modelId: discovery.best.model,
        apiKey: byokKey || (discovery.best.runtime === "mlx" ? "local-mlx" : ""),
        label: discovery.best.displayLabel,
      };
    }
    const targetModel = modelOverride || envLocalModel || DEFAULT_MLX_MODEL_ID;
    const shortName = targetModel.split("/").pop() ?? targetModel;
    return {
      kind: "local-qwen",
      baseUrl: baseUrlOverride || DEFAULT_MLX_BASE_URL,
      modelId: targetModel,
      apiKey: byokKey || "local-mlx",
      label: `Qwen MLX (${shortName})`,
    };
  }

  const envAnthropic = process.env.ANTHROPIC_API_KEY?.trim() ?? "";
  const envGoogle = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ?? "";
  const envOpenAI = process.env.OPENAI_API_KEY?.trim() ?? "";

  if (pref === "anthropic") {
    const key = byokKey || envAnthropic;
    if (key) {
      return {
        kind: "anthropic",
        apiKey: key,
        modelId: modelOverride || "claude-3-5-sonnet-latest",
        label: "Claude",
      };
    }
  }

  if (pref === "google") {
    const key = byokKey || envGoogle;
    if (key) {
      return {
        kind: "google",
        apiKey: key,
        modelId: modelOverride || "gemini-2.5-flash",
        label: "Gemini",
      };
    }
  }

  if (pref === "openai") {
    const key = byokKey || envOpenAI;
    if (key) {
      return {
        kind: "openai",
        apiKey: key,
        modelId: modelOverride || "gpt-4o-mini",
        label: "OpenAI",
      };
    }
  }

  if (byokKey) {
    if (byokKey.startsWith("sk-ant-")) {
      return {
        kind: "anthropic",
        apiKey: byokKey,
        modelId: modelOverride || "claude-3-5-sonnet-latest",
        label: "Claude",
      };
    }
    if (byokKey.startsWith("AIza")) {
      return {
        kind: "google",
        apiKey: byokKey,
        modelId: modelOverride || "gemini-2.5-flash",
        label: "Gemini",
      };
    }
    return {
      kind: "openai",
      apiKey: byokKey,
      modelId: modelOverride || "gpt-4o-mini",
      label: "OpenAI",
    };
  }

  if (envAnthropic) {
    return {
      kind: "anthropic",
      apiKey: envAnthropic,
      modelId: modelOverride || "claude-3-5-sonnet-latest",
      label: "Claude",
    };
  }
  if (envGoogle) {
    return {
      kind: "google",
      apiKey: envGoogle,
      modelId: modelOverride || "gemini-2.5-flash",
      label: "Gemini",
    };
  }
  if (envOpenAI) {
    return {
      kind: "openai",
      apiKey: envOpenAI,
      modelId: modelOverride || "gpt-4o-mini",
      label: "OpenAI",
    };
  }

  const discovery = await discoverLocalEndpoints(
    baseUrlOverride || undefined,
    modelOverride || envLocalModel || undefined
  );
  if (discovery.best) {
    return {
      kind: "local-qwen",
      baseUrl: discovery.best.baseUrl,
      modelId: discovery.best.model,
      apiKey: byokKey || (discovery.best.runtime === "mlx" ? "local-mlx" : ""),
      label: discovery.best.displayLabel,
    };
  }

  return { kind: "local", label: "Local Studio" };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ChatRequestBody;
    const prompt = body.prompt?.trim();
    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }

    const mode: AIChatMode = body.mode ?? "auto";
    const recentHistory = (body.recentHistory ?? [])
      .filter(
        (m): m is ChatHistoryItem =>
          (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string" &&
          m.content.trim().length > 0
      )
      .slice(-8);

    const context: AIVariationContext = {
      space: body.context?.space ?? "pages",
      pageId: body.context?.pageId ?? "page-home",
      targetParentId: body.context?.targetParentId ?? null,
      replaceNodeId: body.context?.replaceNodeId ?? null,
      selectedNode: body.context?.selectedNode ?? null,
      tokens: body.context?.tokens ?? createDefaultTokens(),
      components: body.context?.components ?? {},
    };

    const componentCatalog: ComponentCatalogEntry[] =
      Array.isArray(body.componentCatalog) && body.componentCatalog.length > 0
        ? body.componentCatalog
        : buildComponentCatalog(context.components);

    const pageName = body.context?.pageName;
    const resolved = await resolveProvider(body.aiSettings);

    // -------------------------------------------------------------------------
    // Branch 0: Surgical Single-Option Fix / Remake inside Active Exploration
    //           (e.g. "option a looks broken can you fix it", "remake option a",
    //            or clicking Remake on a single card — NEVER disturbs Options B/C!)
    // -------------------------------------------------------------------------
    const singleOptionTarget =
      mode !== "ask"
        ? detectSingleOptionTarget(
            prompt,
            body.activeExploration,
            body.fixOptionIndex,
            recentHistory
          )
        : null;

    if (singleOptionTarget && body.activeExploration) {
      const exp = body.activeExploration;
      const existingOpt = exp.options[singleOptionTarget.optionIndex];
      const seedRoll = rollCreativeSeed(context.tokens, body.seed);
      const catalogBlock = formatComponentCatalogForPrompt(componentCatalog);

      const fixSystemPrompt = [
        "You are an avant-garde Principal Design Director & Frontend Architect.",
        "Active Design System Tokens:",
        `Colors: ${context.tokens.colors.map((c) => `${c.name}(${c.cssVar}=${c.value})`).join(", ")}`,
        `Typography: ${context.tokens.typography.map((t) => `${t.name}(${t.fontFamily} ${t.fontSize}px)`).join(", ")}`,
        "REUSABLE COMPONENT LIBRARY (MUST reuse existing components via `{\"type\":\"instance\",\"componentId\":\"...\",\"props\":{...}}` whenever this design uses a Button, Badge, Card, or Metric!):",
        catalogBlock,
        formatApprovedLibrariesForPrompt(),
      ].join("\n");

      const hydrateSinglePayload = (
        payload: FreeformVariationPayload,
        providerLabel: string,
        note?: string
      ) => {
        const tree = (payload.tree ?? payload.root)!;
        const nodesOut: Record<string, SceneNode> = {};
        const prefix = `${exp.id}_${singleOptionTarget.letter.toLowerCase()}_fix_${Math.random()
          .toString(36)
          .slice(2, 5)}`;
        const rootNodeId = hydrateNodeTree(
          tree,
          null,
          nodesOut,
          prefix,
          { n: 0 },
          context.tokens,
          0,
          context.components
        );
        const cleanLabel = (
          payload.label ??
          payload.directionName ??
          existingOpt.label
        )
          .replace(/^Option\s+[A-C]:\s*/i, "")
          .trim();

        const updatedOption = {
          id: existingOpt.id,
          label: `Option ${singleOptionTarget.letter}: ${cleanLabel}`,
          subtitle: payload.subtitle?.trim() || "Rebuilt Auto Layout direction",
          rationale:
            payload.rationale?.trim() ||
            `Rebuilt Option ${singleOptionTarget.letter} in place based on your feedback.`,
          rootNodeId,
        };

        return NextResponse.json({
          kind: "update-option" as const,
          explorationId: exp.id,
          optionIndex: singleOptionTarget.optionIndex,
          option: updatedOption,
          nodes: nodesOut,
          provider: providerLabel,
          assistantMessage: `Updated **Option ${singleOptionTarget.letter}** (${cleanLabel}) in place — Options ${["A", "B", "C"]
            .filter((l) => l !== singleOptionTarget.letter)
            .join(" & ")} were left untouched.${note ? `\n\n*(${note})*` : ""}`,
        });
      };

      const offlineSingleFallback = (providerLabel: string, note?: string) => {
        const gen =
          generateOfflineCompactWidgetVariations(exp.prompt, context, "build-component", seedRoll) ??
          generateOfflineSeededSectionVariations(exp.prompt, context, "build-component", seedRoll);
        const pickedOpt =
          gen.exploration.options[singleOptionTarget.optionIndex] ?? gen.exploration.options[0];
        const cleanLabel = pickedOpt.label.replace(/^Option\s+[A-C]:\s*/i, "").trim();
        return NextResponse.json({
          kind: "update-option" as const,
          explorationId: exp.id,
          optionIndex: singleOptionTarget.optionIndex,
          option: {
            ...pickedOpt,
            id: existingOpt.id,
            label: `Option ${singleOptionTarget.letter}: ${cleanLabel}`,
          },
          nodes: gen.nodes,
          provider: providerLabel,
          assistantMessage: `Rebuilt **Option ${singleOptionTarget.letter}** (${cleanLabel}) in place.${note ? `\n\n*(${note})*` : ""}`,
        });
      };

      if (resolved.kind === "local") {
        return offlineSingleFallback("Local Studio");
      }

      try {
        if (resolved.kind === "local-qwen") {
          const fixed = await callLocalQwenSingleOptionFix({
            baseUrl: resolved.baseUrl,
            modelId: resolved.modelId,
            apiKey: resolved.apiKey,
            systemPrompt: fixSystemPrompt,
            originalPrompt: exp.prompt,
            optionLetter: singleOptionTarget.letter,
            existingOptionLabel: existingOpt.label,
            existingOptionSubtitle: existingOpt.subtitle,
            userFeedback: prompt,
            history: recentHistory,
            seedRoll,
            slotIdx: singleOptionTarget.optionIndex,
          });
          return hydrateSinglePayload(fixed, resolved.label);
        }

        const model =
          resolved.kind === "anthropic"
            ? createAnthropic({ apiKey: resolved.apiKey })(resolved.modelId)
            : resolved.kind === "google"
              ? createGoogleGenerativeAI({ apiKey: resolved.apiKey })(resolved.modelId)
              : createOpenAI({ apiKey: resolved.apiKey })(resolved.modelId);

        const { text } = await generateText({
          model,
          system:
            fixSystemPrompt +
            `\nReturn ONLY minified JSON for ONE fixed variation replacing Option ${singleOptionTarget.letter}: {"kind":"variation","label":"...","subtitle":"...","rationale":"...","tree":{...}}. Reuse existing components via {"type":"instance","componentId":"...","props":{...}} where appropriate.`,
          temperature: 0.5,
          seed: seedRoll.seed,
          messages: [
            ...recentHistory.map((m) => ({ role: m.role, content: m.content })),
            {
              role: "user",
              content: `Original request: "${exp.prompt}". Fix/remake ONLY Option ${singleOptionTarget.letter} ("${existingOpt.label}") based on feedback: "${prompt}".`,
            },
          ],
        });

        const parsed = extractJsonFromLlmOutput(text) as FreeformVariationPayload;
        if (parsed?.tree || parsed?.root) {
          return hydrateSinglePayload(parsed, resolved.label);
        }
        throw new Error("Cloud single-option fix missing tree");
      } catch (fixErr) {
        console.warn("[Studio AI] Single-option fix failed, using seeded fallback:", fixErr);
        return offlineSingleFallback(
          resolved.kind === "local-qwen" ? "Local Studio (Qwen Fallback)" : "Local Studio (Fallback)",
          "Fell back to Local Studio while rebuilding this option."
        );
      }
    }

    const isAllOptionsRefinement = detectAllOptionsRefinement(
      prompt,
      body.activeExploration,
      mode
    );

    const intent = isAllOptionsRefinement ? "variations" : detectIntent(prompt, mode);

    // -------------------------------------------------------------------------
    // Branch 1: Conversational Q&A / Design Critique (NO canvas mutations!)
    // -------------------------------------------------------------------------
    if (intent === "reply") {
      if (resolved.kind === "local") {
        return NextResponse.json({
          kind: "reply" as const,
          assistantMessage: buildLocalStudioReply(prompt, context, pageName),
          provider: resolved.label,
        });
      }

      const studioSnapshot = buildStudioContextSummary(context, pageName);
      const chatSystemPrompt = [
        "You are a Principal Design Director & Frontend Architect embedded in an HTML/CSS-native Auto Layout design studio.",
        "The user is giving feedback, critiquing options, asking a question, or conversing — NOT asking you to stamp out canvas nodes right now.",
        "Give a crisp, direct, grounded, genuinely helpful response.",
        "Guidelines:",
        "- If the user rejected or disliked previous options, acknowledge it concisely without being defensive, and ask 1–2 sharp steering questions or propose 3 contrasting creative directions they can pick from.",
        "- Be concise (2–5 sentences or tight bullet points) with clear formatting (**bold** key terms, `code` for CSS vars/props).",
        "- Reference exact token names, font families, CSS properties, Auto Layout rules, or components from the studio snapshot when relevant.",
        "- Do NOT output JSON or pretend you edited the canvas.",
        "",
        "LIVE STUDIO SNAPSHOT:",
        studioSnapshot,
      ].join("\n");

      try {
        if (resolved.kind === "local-qwen") {
          const replyText = await callLocalQwenChatReply({
            baseUrl: resolved.baseUrl,
            modelId: resolved.modelId,
            apiKey: resolved.apiKey,
            systemPrompt: chatSystemPrompt,
            userPrompt: prompt,
            history: recentHistory,
          });
          return NextResponse.json({
            kind: "reply" as const,
            assistantMessage: replyText,
            provider: resolved.label,
          });
        }

        const model =
          resolved.kind === "anthropic"
            ? createAnthropic({ apiKey: resolved.apiKey })(resolved.modelId)
            : resolved.kind === "google"
              ? createGoogleGenerativeAI({ apiKey: resolved.apiKey })(resolved.modelId)
              : createOpenAI({ apiKey: resolved.apiKey })(resolved.modelId);

        const { text } = await generateText({
          model,
          system: chatSystemPrompt,
          messages: [
            ...recentHistory.map((m) => ({
              role: m.role,
              content: m.content,
            })),
            { role: "user", content: prompt },
          ],
        });

        const cleaned = stripThinkingTags(text);
        return NextResponse.json({
          kind: "reply" as const,
          assistantMessage:
            cleaned || buildLocalStudioReply(prompt, context, pageName),
          provider: resolved.label,
        });
      } catch (chatErr) {
        console.warn(
          `[Studio AI Chat] Provider ${resolved.label} failed for conversational reply, using Local Studio reply:`,
          chatErr
        );
        const offlineHint =
          resolved.kind === "local-qwen"
            ? `Local Qwen server at \`${resolved.baseUrl}\` didn't respond — answered directly from live studio state.`
            : "Answered directly from live studio state while provider was unreachable.";
        return NextResponse.json({
          kind: "reply" as const,
          assistantMessage: buildLocalStudioReply(
            prompt,
            context,
            pageName,
            offlineHint
          ),
          provider:
            resolved.kind === "local-qwen"
              ? "Local Studio (Qwen Offline)"
              : "Local Studio (Fallback)",
        });
      }
    }

    // -------------------------------------------------------------------------
    // Branch 2: Design Generation -> Freeform Recursive Auto-Layout Variations
    //           (with live model ability to still return conversational "reply"!)
    // -------------------------------------------------------------------------
    const decision = resolveWorkflowDecision(
      prompt,
      context.space,
      body.workflowMode,
      body.activeComponentId,
      Boolean(context.selectedNode)
    );
    const generationContext: AIVariationContext = {
      ...context,
      space: decision.targetSpace,
    };

    // Spin a fresh stochastic PRNG seed for this generation (or honor explicit seed)
    const seedRoll = rollCreativeSeed(generationContext.tokens, body.seed);

    const decorateExploration = <T extends { exploration: import("@/types/document").AIExploration }>(
      res: T
    ): T => ({
      ...res,
      exploration: {
        ...res.exploration,
        targetSpace: decision.targetSpace,
        workflowMode: decision.workflowMode,
        replaceComponentId: decision.replaceComponentId,
        seed: seedRoll.seed,
        seedCode: seedRoll.seedCode,
      },
    });

    // When critiquing/refining ALL options of the active exploration, preserve the original
    // subject prompt + existing option art directions and update the 3 options IN PLACE!
    const effectivePrompt =
      isAllOptionsRefinement && body.activeExploration?.prompt
        ? body.activeExploration.prompt
        : prompt;
    const refinementFeedback = isAllOptionsRefinement ? prompt : undefined;
    const existingOptionsForRefinement =
      isAllOptionsRefinement && body.activeExploration?.options?.length
        ? body.activeExploration.options.map((o) => ({
            label: o.label,
            subtitle: o.subtitle,
          }))
        : undefined;

    const buildVariationsOrUpdateResponse = (
      hydrated: ReturnType<typeof decorateExploration<ReturnType<typeof hydrateFreeformVariations>>>,
      customMessage?: string
    ) => {
      if (isAllOptionsRefinement && body.activeExploration) {
        return NextResponse.json({
          kind: "update-exploration" as const,
          explorationId: body.activeExploration.id,
          options: hydrated.exploration.options,
          nodes: hydrated.nodes,
          seed: hydrated.exploration.seed,
          seedCode: hydrated.exploration.seedCode,
          assistantMessage:
            customMessage ??
            `Updated all ${hydrated.exploration.options.length} variations in place for **"${effectivePrompt}"** based on your feedback.`,
          provider: hydrated.provider,
        });
      }
      return NextResponse.json({
        kind: "variations" as const,
        ...hydrated,
        ...(customMessage ? { assistantMessage: customMessage } : {}),
      });
    };

    const buildOfflineVariations = (providerLabel = "Local Studio") => {
      const compact = generateOfflineCompactWidgetVariations(
        effectivePrompt,
        generationContext,
        decision.workflowMode,
        seedRoll
      );
      if (compact) {
        return decorateExploration({ ...compact, provider: providerLabel });
      }
      const fallbackSection = generateOfflineSeededSectionVariations(
        effectivePrompt,
        generationContext,
        decision.workflowMode,
        seedRoll
      );
      return decorateExploration({ ...fallbackSection, provider: providerLabel });
    };

    if (resolved.kind === "local") {
      const localResult = buildOfflineVariations("Local Studio");
      return buildVariationsOrUpdateResponse(localResult);
    }

    const tokenSummary = [
      `Colors: ${generationContext.tokens.colors.map((c) => `${c.name}(${c.cssVar}=${c.value})`).join(", ")}`,
      `Typography: ${generationContext.tokens.typography.map((t) => `${t.name}(${t.fontFamily} ${t.fontSize}px)`).join(", ")}`,
    ].join("\n");

    const catalogBlock = formatComponentCatalogForPrompt(componentCatalog);

    const selectionInfo = generationContext.selectedNode
      ? `Currently selected layer: "${generationContext.selectedNode.name}" (${generationContext.selectedNode.type}).`
      : `Active space: ${generationContext.space}, Page: ${pageName ?? generationContext.pageId}.`;

    const targetDirective =
      decision.workflowMode === "edit-component"
        ? `ACTION: Edit existing Master Component "${body.activeComponentName ?? "Component"}". Produce 3 refined variations while preserving its core purpose and token bindings.`
        : decision.workflowMode === "build-component"
          ? "ACTION: Build a new Reusable Component for the Components Library. Match the exact element scale requested (a single button = 3 standalone buttons; an input = 3 standalone inputs; a badge/toast = 3 compact widgets; a card/section = 3 structured layouts)."
          : `ACTION: Build a Page Module for "${pageName ?? generationContext.pageId}" (auto-saved as a reusable component and placed live on the page). Design 3 genuinely distinct Auto Layout variations.`;

    const systemPrompt = [
      "You are an avant-garde Principal Design Director & Frontend Architect.",
      "You have complete layout freedom using recursive HTML/CSS Auto Layout (`stack`, `grid`, `text`, `vector`, `instance`).",
      targetDirective,
      selectionInfo,
      "Active Design System Tokens:",
      tokenSummary,
      "REUSABLE COMPONENT LIBRARY (REUSE existing components via `{\"type\":\"instance\",\"componentId\":\"<id>\",\"props\":{...}}` whenever this design uses a Button, Badge, Card, or Metric!):",
      catalogBlock,
      formatApprovedLibrariesForPrompt(),
    ].join("\n");

    try {
      if (resolved.kind === "local-qwen") {
        const turn = await callLocalQwenFreeformTurn({
          baseUrl: resolved.baseUrl,
          modelId: resolved.modelId,
          apiKey: resolved.apiKey,
          systemPrompt,
          userPrompt: effectivePrompt,
          refinementFeedback,
          existingOptions: existingOptionsForRefinement,
          history: recentHistory,
          forceBuild: mode === "create" || isAllOptionsRefinement,
          seedRoll,
        });

        if (turn.kind === "reply") {
          return NextResponse.json({
            kind: "reply" as const,
            assistantMessage: turn.message,
            provider: resolved.label,
          });
        }

        const hydrated = decorateExploration(
          hydrateFreeformVariations(
            turn.variations,
            turn.summary,
            effectivePrompt,
            generationContext,
            resolved.label,
            decision.workflowMode,
            seedRoll
          )
        );
        return buildVariationsOrUpdateResponse(hydrated);
      }

      // Cloud providers (Anthropic / Google / OpenAI) use the same seeded freeform tree contract
      const model =
        resolved.kind === "anthropic"
          ? createAnthropic({ apiKey: resolved.apiKey })(resolved.modelId)
          : resolved.kind === "google"
            ? createGoogleGenerativeAI({ apiKey: resolved.apiKey })(resolved.modelId)
            : createOpenAI({ apiKey: resolved.apiKey })(resolved.modelId);

      const cloudContract = [
        systemPrompt,
        "",
        formatCreativeSeedDirective(seedRoll),
        "",
        "Return ONLY raw JSON (no markdown fences):",
        mode === "create" || isAllOptionsRefinement
          ? '{"kind":"variations","summary":"...","variations":[{"label":"...","subtitle":"...","rationale":"...","tree":{...}}, ...3 total]}'
          : 'Either {"kind":"reply","message":"..."} for feedback/questions, OR {"kind":"variations","summary":"...","variations":[...3 genuinely distinct recursive Auto-Layout trees following Variation A, B, C above...]} for design requests.',
        "COMPLETE GRIDS: If the prompt asks for N tiers/cards/columns (e.g. 3-tier pricing), EVERY SINGLE ONE of the N items MUST be completely emitted inside the grid (a columns:3 grid MUST have 3 full child cards, never 2!).",
        'Match the exact scale requested: a button -> 3 standalone buttons (width: "hug"); an input -> 3 standalone inputs; a toast/badge -> 3 compact widgets; sections -> width: "fill".',
      ].join("\n");

      const cloudUserPrompt = isAllOptionsRefinement
        ? `Original request: "${effectivePrompt}". Update all 3 variations (${existingOptionsForRefinement?.map((o) => o.label).join(", ") ?? "A, B, C"}) to fix this feedback completely: "${prompt}".`
        : prompt;

      const { text } = await generateText({
        model,
        system: cloudContract,
        temperature: seedRoll.temperature,
        seed: seedRoll.seed,
        messages: [
          ...recentHistory.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          { role: "user", content: cloudUserPrompt },
        ],
      });

      const parsed = extractJsonFromLlmOutput(text) as Record<string, unknown>;
      if (
        !isAllOptionsRefinement &&
        (parsed?.kind === "reply" ||
          (typeof parsed?.message === "string" && !Array.isArray(parsed?.variations)))
      ) {
        return NextResponse.json({
          kind: "reply" as const,
          assistantMessage: String(parsed.message ?? stripThinkingTags(text)),
          provider: resolved.label,
        });
      }

      const rawVars = Array.isArray(parsed?.variations)
        ? (parsed.variations as FreeformVariationPayload[]).filter((v) => v && (v.tree || v.root))
        : [];
      if (rawVars.length === 0) {
        throw new Error("Cloud model returned no valid variation trees");
      }

      const hydrated = decorateExploration(
        hydrateFreeformVariations(
          rawVars,
          String(parsed.summary ?? "Designed 3 distinct variations tailored to your prompt."),
          effectivePrompt,
          generationContext,
          resolved.label,
          decision.workflowMode,
          seedRoll
        )
      );
      return buildVariationsOrUpdateResponse(hydrated);
    } catch (llmError) {
      console.warn(
        `[Studio AI] Provider ${resolved.label} failed, falling back to Local Studio Engine:`,
        llmError
      );
      const errMsg = llmError instanceof Error ? llmError.message : String(llmError);
      const isAbort = llmError instanceof Error && llmError.name === "AbortError";
      const isNetwork = /fetch failed|ECONNREFUSED|ENOTFOUND|network/i.test(errMsg);
      const isQwen = resolved.kind === "local-qwen";

      const fallbackProvider = isQwen
        ? isNetwork
          ? "Local Studio (Qwen Offline)"
          : "Local Studio (Qwen Fallback)"
        : "Local Studio (Fallback)";

      const fallback = buildOfflineVariations(fallbackProvider);
      const hint = isQwen
        ? isNetwork
          ? `Local Qwen server at \`${resolved.baseUrl}\` didn't respond — check that your Apple Silicon MLX server on :8089 is running.`
          : isAbort
            ? `Local MLX Qwen timed out before finishing — showing Local Studio fallback.`
            : `Local MLX Qwen returned an unexpected format (${errMsg.slice(0, 90)}) — showing Local Studio fallback.`
        : null;

      const fallbackMsg = hint
        ? `${fallback.assistantMessage}\n\n*(${hint})*`
        : fallback.assistantMessage;
      return buildVariationsOrUpdateResponse(fallback, fallbackMsg);
    }
  } catch (err) {
    console.error("[Studio AI] Unexpected error:", err);
    return NextResponse.json(
      {
        kind: "reply" as const,
        assistantMessage:
          "Something went wrong processing that request. Please try again or check your AI provider settings.",
        provider: "System",
      },
      { status: 500 }
    );
  }
}
