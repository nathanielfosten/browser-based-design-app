import { z } from "zod";
import type {
  AIExploration,
  AIExplorationOption,
  ComponentDefinition,
  DesignTokens,
  SceneNode,
  StudioSpace,
} from "@/types/document";

export interface AIVariationContext {
  space: StudioSpace;
  pageId: string;
  targetParentId: string | null;
  replaceNodeId?: string | null;
  selectedNode?: SceneNode | null;
  tokens: DesignTokens;
  components?: Record<string, ComponentDefinition>;
}

export interface AIExplorationResult {
  assistantMessage: string;
  provider: string;
  exploration: AIExploration;
  nodes: Record<string, SceneNode>;
  components?: Record<string, ComponentDefinition>;
}

// ---------------------------------------------------------------------------
// Zod Schema for Real LLM Art-Directed 3-Variation Blueprints
// ---------------------------------------------------------------------------

const blueprintCardSchema = z.object({
  eyebrow: z.string().optional(),
  title: z.string(),
  priceOrMetric: z.string().optional(),
  description: z.string(),
  bullets: z.array(z.string()).max(5).optional(),
  ctaLabel: z.string().optional(),
  highlighted: z.boolean().optional(),
});

const blueprintVariationSchema = z.object({
  optionKey: z.enum(["A", "B", "C"]),
  directionName: z.string().describe("Short art direction title, e.g. 'Editorial Contrast'"),
  subtitle: z.string().describe("2-5 word style summary"),
  rationale: z.string().describe("1-2 sentence design rationale"),
  visualStyle: z.enum(["editorial", "minimal", "bold"]),
  layoutMode: z.enum(["grid-3", "grid-2", "split", "centered", "bento", "strip"]),
  eyebrow: z.string(),
  headline: z.string(),
  subheadline: z.string(),
  primaryCta: z.string().optional(),
  secondaryCta: z.string().optional(),
  items: z.array(blueprintCardSchema).min(1).max(6),
});

export const aiBlueprintSchema = z.object({
  summary: z
    .string()
    .describe("Concise studio-grade assistant rationale explaining the 3 generated directions."),
  sectionName: z.string().describe("Short name for the generated section, e.g. 'Pricing Section'"),
  variations: z
    .array(blueprintVariationSchema)
    .length(3)
    .describe("Always produce exactly 3 visually distinct variations: Option A, Option B, Option C."),
});

export type AIBlueprintResponse = z.infer<typeof aiBlueprintSchema>;

// ---------------------------------------------------------------------------
// Helpers: IDs & Token Resolution
// ---------------------------------------------------------------------------

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

function getTypoId(
  tokens: DesignTokens,
  preferredId: string,
  fallbackRole: DesignTokens["typography"][number]["role"]
): string {
  const exact = tokens.typography.find((t) => t.id === preferredId);
  if (exact) return exact.id;
  const byRole = tokens.typography.find((t) => t.role === fallbackRole);
  if (byRole) return byRole.id;
  return tokens.typography[0]?.id ?? preferredId;
}

class NodeBuilder {
  nodes: Record<string, SceneNode> = {};
  private tokens: DesignTokens;
  private prefix: string;
  private seq = 0;

  constructor(tokens: DesignTokens, prefix: string) {
    this.tokens = tokens;
    this.prefix = prefix;
  }

  private nextId(tag: string): string {
    return `${this.prefix}_${tag}_${this.seq++}`;
  }

  typo(id: string, role: DesignTokens["typography"][number]["role"]): string {
    return getTypoId(this.tokens, id, role);
  }

  stack(
    parentId: string | null,
    name: string,
    opts: {
      direction?: "row" | "col";
      gap?: string;
      pad?: string | [string, string] | [string, string, string, string];
      align?: "start" | "center" | "end" | "stretch" | "baseline";
      justify?: "start" | "center" | "end" | "between" | "around";
      wrap?: boolean;
      sizing?: Partial<SceneNode["sizing"]>;
      styles?: SceneNode["styles"];
      stateStyles?: SceneNode["stateStyles"];
    } = {}
  ): string {
    const id = this.nextId("stk");
    let pt = "0px";
    let pr = "0px";
    let pb = "0px";
    let pl = "0px";
    if (typeof opts.pad === "string") {
      pt = pr = pb = pl = opts.pad;
    } else if (Array.isArray(opts.pad)) {
      if (opts.pad.length === 2) {
        pt = pb = opts.pad[0];
        pr = pl = opts.pad[1];
      } else {
        [pt, pr, pb, pl] = opts.pad;
      }
    }

    this.nodes[id] = {
      id,
      name,
      type: "stack",
      parentId,
      children: [],
      sizing: {
        widthMode: opts.sizing?.widthMode ?? "fill",
        heightMode: opts.sizing?.heightMode ?? "hug",
        width: opts.sizing?.width,
        height: opts.sizing?.height,
        minWidth: opts.sizing?.minWidth,
        maxWidth: opts.sizing?.maxWidth,
        minHeight: opts.sizing?.minHeight,
        maxHeight: opts.sizing?.maxHeight,
      },
      positioning: { mode: "flow" },
      stack: {
        direction: opts.direction ?? "col",
        gap: opts.gap ?? "var(--space-4)",
        paddingTop: pt,
        paddingRight: pr,
        paddingBottom: pb,
        paddingLeft: pl,
        align: opts.align ?? "start",
        justify: opts.justify ?? "start",
        wrap: opts.wrap ?? false,
      },
      styles: opts.styles ?? {},
      stateStyles: opts.stateStyles,
    };

    if (parentId && this.nodes[parentId]) {
      this.nodes[parentId].children.push(id);
    }
    return id;
  }

  grid(
    parentId: string | null,
    name: string,
    opts: {
      columns: number;
      gap?: string;
      rowGap?: string;
      pad?: string | [string, string];
      align?: "start" | "center" | "end" | "stretch";
      sizing?: Partial<SceneNode["sizing"]>;
      styles?: SceneNode["styles"];
    }
  ): string {
    const id = this.nextId("grd");
    let pt = "0px";
    let pr = "0px";
    let pb = "0px";
    let pl = "0px";
    if (typeof opts.pad === "string") {
      pt = pr = pb = pl = opts.pad;
    } else if (Array.isArray(opts.pad)) {
      pt = pb = opts.pad[0];
      pr = pl = opts.pad[1];
    }

    this.nodes[id] = {
      id,
      name,
      type: "grid",
      parentId,
      children: [],
      sizing: {
        widthMode: opts.sizing?.widthMode ?? "fill",
        heightMode: opts.sizing?.heightMode ?? "hug",
        width: opts.sizing?.width,
        height: opts.sizing?.height,
        minWidth: opts.sizing?.minWidth,
        maxWidth: opts.sizing?.maxWidth,
      },
      positioning: { mode: "flow" },
      grid: {
        columns: opts.columns,
        gap: opts.gap ?? "var(--space-6)",
        rowGap: opts.rowGap ?? opts.gap ?? "var(--space-6)",
        paddingTop: pt,
        paddingRight: pr,
        paddingBottom: pb,
        paddingLeft: pl,
        align: opts.align ?? "stretch",
      },
      styles: opts.styles ?? {},
    };

    if (parentId && this.nodes[parentId]) {
      this.nodes[parentId].children.push(id);
    }
    return id;
  }

  text(
    parentId: string,
    name: string,
    content: string,
    opts: {
      tokenId?: string;
      role?: DesignTokens["typography"][number]["role"];
      color?: string;
      fontSize?: number;
      fontWeight?: number;
      textAlign?: "left" | "center" | "right";
      textTransform?: "none" | "uppercase" | "lowercase" | "capitalize";
      italic?: boolean;
      widthMode?: "hug" | "fill" | "fixed";
      maxWidth?: number;
    } = {}
  ): string {
    const id = this.nextId("txt");
    const role = opts.role ?? "body";
    const resolvedToken = this.typo(opts.tokenId ?? "t-body", role);

    this.nodes[id] = {
      id,
      name,
      type: "text",
      parentId,
      children: [],
      sizing: {
        widthMode: opts.widthMode ?? "fill",
        heightMode: "hug",
        maxWidth: opts.maxWidth,
      },
      positioning: { mode: "flow" },
      styles: {
        color: opts.color ?? "var(--color-text)",
      },
      text: {
        content,
        style: {
          typographyTokenId: resolvedToken,
          fontSize: opts.fontSize,
          fontWeight: opts.fontWeight,
          textAlign: opts.textAlign,
          textTransform: opts.textTransform,
          italic: opts.italic,
        },
      },
    };

    if (this.nodes[parentId]) {
      this.nodes[parentId].children.push(id);
    }
    return id;
  }

  badge(
    parentId: string,
    label: string,
    tone: "accent" | "emerald" | "neutral" = "accent"
  ): string {
    const bg =
      tone === "accent"
        ? "rgba(99, 102, 241, 0.14)"
        : tone === "emerald"
          ? "rgba(16, 185, 129, 0.14)"
          : "rgba(255, 255, 255, 0.06)";
    const border =
      tone === "accent"
        ? "rgba(99, 102, 241, 0.35)"
        : tone === "emerald"
          ? "rgba(16, 185, 129, 0.35)"
          : "var(--color-border)";
    const color =
      tone === "accent"
        ? "var(--color-accent)"
        : tone === "emerald"
          ? "var(--color-emerald)"
          : "var(--color-text-muted)";

    const pillId = this.stack(parentId, "Badge", {
      direction: "row",
      gap: "var(--space-2)",
      pad: ["6px", "12px"],
      align: "center",
      justify: "center",
      sizing: { widthMode: "hug", heightMode: "hug" },
      styles: {
        background: bg,
        borderColor: border,
        borderWidth: 1,
        borderRadius: "var(--radius-pill)",
      },
    });

    this.text(pillId, "Badge Text", label, {
      tokenId: "t-mono",
      role: "mono",
      color,
      fontSize: 11,
      textTransform: "uppercase",
      widthMode: "hug",
    });

    return pillId;
  }

  button(
    parentId: string,
    label: string,
    variant: "primary" | "secondary" | "ghost" = "primary",
    fullWidth = false
  ): string {
    const bg =
      variant === "primary"
        ? "var(--color-accent)"
        : variant === "secondary"
          ? "var(--color-surface-elevated)"
          : "transparent";
    const hoverBg =
      variant === "primary"
        ? "var(--color-accent-hover)"
        : variant === "secondary"
          ? "#252a38"
          : "rgba(255,255,255,0.06)";
    const borderWidth = variant === "primary" ? 0 : 1;
    const borderColor =
      variant === "secondary" ? "var(--color-border)" : "rgba(255,255,255,0.16)";

    const btnId = this.stack(parentId, `${label} Button`, {
      direction: "row",
      gap: "var(--space-2)",
      pad: ["11px", "22px"],
      align: "center",
      justify: "center",
      sizing: {
        widthMode: fullWidth ? "fill" : "hug",
        heightMode: "hug",
      },
      styles: {
        background: bg,
        color: "var(--color-text)",
        borderRadius: "var(--radius-pill)",
        borderWidth,
        borderColor,
        boxShadow: variant === "primary" ? "var(--shadow-glow)" : undefined,
        cursor: "pointer",
      },
      stateStyles: {
        hover: {
          background: hoverBg,
          borderColor: variant === "primary" ? undefined : "rgba(255,255,255,0.28)",
        },
        active: { opacity: 0.88 },
      },
    });

    this.text(btnId, "Button Label", label, {
      tokenId: "t-label",
      role: "label",
      color: "var(--color-text)",
      fontSize: 14,
      fontWeight: 600,
      widthMode: "hug",
    });

    return btnId;
  }

  checkIcon(parentId: string, color = "var(--color-emerald)"): string {
    const id = this.nextId("ico");
    this.nodes[id] = {
      id,
      name: "Check Icon",
      type: "vector",
      parentId,
      children: [],
      sizing: { widthMode: "fixed", heightMode: "fixed", width: 15, height: 15 },
      positioning: { mode: "flow" },
      styles: {},
      vector: {
        shapeKind: "icon",
        viewBox: { width: 24, height: 24 },
        pathData: "M5 13l4 4L19 7",
        fill: "none",
        stroke: color,
        strokeWidth: 2.2,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        iconName: "Check",
      },
    };
    if (this.nodes[parentId]) {
      this.nodes[parentId].children.push(id);
    }
    return id;
  }

  sparkleIcon(parentId: string, color = "var(--color-accent)", size = 20): string {
    const id = this.nextId("ico");
    this.nodes[id] = {
      id,
      name: "Sparkle Icon",
      type: "vector",
      parentId,
      children: [],
      sizing: { widthMode: "fixed", heightMode: "fixed", width: size, height: size },
      positioning: { mode: "flow" },
      styles: {},
      vector: {
        shapeKind: "icon",
        viewBox: { width: 24, height: 24 },
        pathData:
          "M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2L12 3z",
        fill: color,
        stroke: "none",
        strokeWidth: 0,
        iconName: "Sparkles",
      },
    };
    if (this.nodes[parentId]) {
      this.nodes[parentId].children.push(id);
    }
    return id;
  }

  divider(parentId: string): string {
    return this.stack(parentId, "Hairline Divider", {
      direction: "row",
      gap: "0px",
      sizing: { widthMode: "fill", heightMode: "fixed", height: 1 },
      styles: { background: "var(--color-border)" },
    });
  }
}

// ---------------------------------------------------------------------------
// Hydrate LLM Blueprint -> Real Normalized SceneNode Trees
// ---------------------------------------------------------------------------

export function hydrateAiBlueprintToNodes(
  blueprint: AIBlueprintResponse,
  prompt: string,
  context: AIVariationContext,
  providerLabel: string
): AIExplorationResult {
  const explorationId = uid("exp");
  const allNodes: Record<string, SceneNode> = {};
  const options: AIExplorationOption[] = [];

  for (const variation of blueprint.variations) {
    const optId = `${explorationId}_${variation.optionKey.toLowerCase()}`;
    const b = new NodeBuilder(context.tokens, optId);

    const isEditorial = variation.visualStyle === "editorial";
    const isMinimal = variation.visualStyle === "minimal";
    const isBold = variation.visualStyle === "bold";

    const sectionBg = isBold
      ? "linear-gradient(150deg, rgba(99,102,241,0.16) 0%, rgba(20,22,29,0.96) 55%, rgba(11,12,16,1) 100%)"
      : isEditorial
        ? "var(--color-surface)"
        : "var(--color-canvas)";

    const rootId = b.stack(null, `${blueprint.sectionName} (${variation.directionName})`, {
      direction: "col",
      gap: "var(--space-8)",
      pad: ["var(--space-12)", "var(--space-12)"],
      align: variation.layoutMode === "centered" ? "center" : "stretch",
      sizing: { widthMode: "fill", heightMode: "hug" },
      styles: {
        background: isBold ? undefined : sectionBg,
        backgroundGradient: isBold ? sectionBg : undefined,
        borderRadius: "var(--radius-lg)",
        borderWidth: 1,
        borderColor: isBold ? "rgba(99,102,241,0.34)" : "var(--color-border)",
        boxShadow: isBold ? "var(--shadow-glow)" : "var(--shadow-card)",
      },
    });

    // Header
    const centered = variation.layoutMode === "centered" || isBold;
    const headerId = b.stack(rootId, "Section Header", {
      direction: "col",
      gap: "var(--space-3)",
      align: centered ? "center" : "start",
      sizing: { widthMode: "fill", heightMode: "hug" },
    });

    b.badge(
      headerId,
      variation.eyebrow,
      isBold ? "accent" : isMinimal ? "neutral" : "emerald"
    );

    b.text(headerId, "Headline", variation.headline, {
      tokenId: isEditorial ? "t-display" : "t-h1",
      role: isEditorial ? "display" : "heading",
      fontSize: isEditorial ? 52 : 38,
      textAlign: centered ? "center" : "left",
      maxWidth: centered ? 760 : 820,
    });

    b.text(headerId, "Subheadline", variation.subheadline, {
      tokenId: "t-body",
      role: "body",
      color: "var(--color-text-muted)",
      textAlign: centered ? "center" : "left",
      maxWidth: centered ? 640 : 680,
    });

    if (variation.primaryCta || variation.secondaryCta) {
      const ctaRow = b.stack(headerId, "Header Actions", {
        direction: "row",
        gap: "var(--space-3)",
        pad: ["var(--space-2)", "0px"],
        align: "center",
        wrap: true,
        sizing: { widthMode: "hug", heightMode: "hug" },
      });
      if (variation.primaryCta) b.button(ctaRow, variation.primaryCta, "primary");
      if (variation.secondaryCta) b.button(ctaRow, variation.secondaryCta, "secondary");
    }

    // Items container
    const cols =
      variation.layoutMode === "grid-2" || variation.layoutMode === "split"
        ? 2
        : variation.layoutMode === "strip"
          ? Math.min(4, Math.max(2, variation.items.length))
          : Math.min(3, Math.max(1, variation.items.length));

    const containerId =
      variation.layoutMode === "centered" && variation.items.length === 1
        ? b.stack(rootId, "Spotlight Container", {
            direction: "col",
            gap: "var(--space-4)",
            align: "stretch",
            sizing: { widthMode: "fill", heightMode: "hug", maxWidth: 720 },
          })
        : b.grid(rootId, "Items Grid", {
            columns: cols,
            gap: isMinimal ? "var(--space-4)" : "var(--space-6)",
            align: "stretch",
          });

    for (const item of variation.items) {
      const highlight = Boolean(item.highlighted);
      const cardId = b.stack(containerId, item.title, {
        direction: "col",
        gap: "var(--space-4)",
        pad: isMinimal ? "var(--space-6)" : "var(--space-8)",
        justify: "between",
        sizing: { widthMode: "fill", heightMode: "fill" },
        styles: {
          background: highlight
            ? "var(--color-surface-elevated)"
            : isMinimal
              ? "transparent"
              : "var(--color-surface)",
          backgroundGradient:
            highlight && isBold
              ? "linear-gradient(160deg, rgba(99,102,241,0.22) 0%, rgba(28,32,43,0.95) 100%)"
              : undefined,
          borderRadius: isMinimal ? "var(--radius-md)" : "var(--radius-lg)",
          borderWidth: 1,
          borderColor: highlight ? "var(--color-accent)" : "var(--color-border)",
          boxShadow: highlight ? "var(--shadow-glow)" : undefined,
        },
      });

      const topGroup = b.stack(cardId, "Card Body", {
        direction: "col",
        gap: "var(--space-3)",
        sizing: { widthMode: "fill", heightMode: "hug" },
      });

      if (item.eyebrow) {
        b.text(topGroup, "Item Eyebrow", item.eyebrow, {
          tokenId: "t-mono",
          role: "mono",
          color: highlight ? "var(--color-accent)" : "var(--color-text-muted)",
          textTransform: "uppercase",
          fontSize: 11,
        });
      }

      b.text(topGroup, "Item Title", item.title, {
        tokenId: "t-h2",
        role: "heading",
        fontSize: isEditorial ? 24 : 20,
      });

      if (item.priceOrMetric) {
        b.text(topGroup, "Metric", item.priceOrMetric, {
          tokenId: isEditorial ? "t-display" : "t-h1",
          role: isEditorial ? "display" : "heading",
          fontSize: isEditorial ? 44 : 36,
          color: highlight ? "var(--color-text)" : "var(--color-text)",
        });
      }

      b.text(topGroup, "Description", item.description, {
        tokenId: "t-body",
        role: "body",
        color: "var(--color-text-muted)",
        fontSize: 14,
      });

      if (item.bullets && item.bullets.length > 0) {
        b.divider(topGroup);
        const listId = b.stack(topGroup, "Highlights", {
          direction: "col",
          gap: "var(--space-2)",
        });
        for (const bullet of item.bullets) {
          const rowId = b.stack(listId, "Bullet Row", {
            direction: "row",
            gap: "var(--space-2)",
            align: "center",
          });
          b.checkIcon(rowId, highlight ? "var(--color-accent)" : "var(--color-emerald)");
          b.text(rowId, "Bullet Text", bullet, {
            tokenId: "t-label",
            role: "label",
            color: "var(--color-text)",
            fontSize: 13,
          });
        }
      }

      if (item.ctaLabel) {
        b.button(cardId, item.ctaLabel, highlight ? "primary" : "secondary", true);
      }
    }

    Object.assign(allNodes, b.nodes);
    options.push({
      id: optId,
      label: `Option ${variation.optionKey}: ${variation.directionName}`,
      subtitle: variation.subtitle,
      rationale: variation.rationale,
      rootNodeId: rootId,
    });
  }

  const exploration: AIExploration = {
    id: explorationId,
    prompt,
    createdAt: new Date().toISOString(),
    targetSpace: context.space,
    targetPageId: context.pageId,
    targetParentId: context.targetParentId,
    replaceNodeId: context.replaceNodeId ?? null,
    options,
    status: "active",
  };

  return {
    assistantMessage: blueprint.summary,
    provider: providerLabel,
    exploration,
    nodes: allNodes,
  };
}

// ---------------------------------------------------------------------------
// Rich Studio-Grade Local Fallback Engine (Always Produces 3 Distinct Options)
// ---------------------------------------------------------------------------

type PromptIntent =
  | "pricing"
  | "hero"
  | "testimonial"
  | "feature"
  | "navbar"
  | "footer"
  | "faq"
  | "stats"
  | "newsletter"
  | "card"
  | "button"
  | "general";

function detectIntent(prompt: string): PromptIntent {
  const p = prompt.toLowerCase();
  if (/pric(e|ing)|tier|plan|billing|subscription/.test(p)) return "pricing";
  if (/hero|above the fold|landing header|banner headline|redesign hero/.test(p)) return "hero";
  if (/testimonial|review|social proof|quote|customer stor/.test(p)) return "testimonial";
  if (/feature|showcase|capabilit|bento|workflow|benefit/.test(p)) return "feature";
  if (/nav(bar|igation)|header bar|top menu/.test(p)) return "navbar";
  if (/footer|sitemap|copyright/.test(p)) return "footer";
  if (/faq|question|accordion/.test(p)) return "faq";
  if (/stat|metric|kpi|number|traction/.test(p)) return "stats";
  if (/newsletter|subscribe|cta|waitlist|signup|sign up|form|contact/.test(p)) return "newsletter";
  if (/button|cta pill/.test(p)) return "button";
  if (/card|tile|panel/.test(p)) return "card";
  return "general";
}

function buildPricingVariations(
  explorationId: string,
  tokens: DesignTokens
): { nodes: Record<string, SceneNode>; options: AIExplorationOption[]; summary: string } {
  const nodes: Record<string, SceneNode> = {};
  const options: AIExplorationOption[] = [];

  const tiers = [
    {
      name: "Starter",
      price: "$0",
      period: "/ month",
      desc: "For solo designers prototyping token-bound web layouts.",
      bullets: ["Up to 3 active pages", "Real Flexbox & Grid Auto Layout", "CSS Variables & W3C tokens export"],
      cta: "Start Free",
      highlight: false,
    },
    {
      name: "Studio Pro",
      price: "$39",
      period: "/ seat / mo",
      desc: "Full design-to-code velocity for product design teams.",
      bullets: [
        "Unlimited pages & responsive breakpoints",
        "AI 3-Variation Studio with BYOK",
        "Component Variants, Slots & React+Tailwind ZIP",
        "Shareable prototype links with live comments",
      ],
      cta: "Upgrade to Studio",
      highlight: true,
    },
    {
      name: "Enterprise",
      price: "Custom",
      period: "annual",
      desc: "Dedicated design system governance and SSO controls.",
      bullets: ["Custom design token pipelines", "Dedicated LLM endpoints & SAML", "Priority engineering support"],
      cta: "Contact Sales",
      highlight: false,
    },
  ];

  // OPTION A: Editorial Contrast
  {
    const optId = `${explorationId}_a`;
    const b = new NodeBuilder(tokens, optId);
    const root = b.stack(null, "Pricing · Editorial Contrast", {
      direction: "col",
      gap: "var(--space-8)",
      pad: ["var(--space-12)", "var(--space-12)"],
      styles: {
        background: "var(--color-surface)",
        borderRadius: "var(--radius-lg)",
        borderWidth: 1,
        borderColor: "var(--color-border)",
        boxShadow: "var(--shadow-card)",
      },
    });
    const head = b.stack(root, "Editorial Header", {
      direction: "row",
      gap: "var(--space-6)",
      align: "end",
      justify: "between",
      wrap: true,
    });
    const headLeft = b.stack(head, "Title Group", {
      direction: "col",
      gap: "var(--space-2)",
      sizing: { widthMode: "hug", heightMode: "hug", maxWidth: 620 },
    });
    b.badge(headLeft, "Transparent Pricing", "neutral");
    b.text(headLeft, "Pricing Heading", "Craft software at the speed of thought.", {
      tokenId: "t-display",
      role: "display",
      fontSize: 54,
    });
    b.text(
      head,
      "Billing Note",
      "Save 20% on annual studio seats. Cancel or switch tiers anytime.",
      {
        tokenId: "t-body",
        role: "body",
        color: "var(--color-text-muted)",
        widthMode: "hug",
        maxWidth: 300,
      }
    );

    const grid = b.grid(root, "Tiers Grid", { columns: 3, gap: "var(--space-6)" });
    for (const t of tiers) {
      const card = b.stack(grid, `${t.name} Tier`, {
        direction: "col",
        gap: "var(--space-6)",
        pad: "var(--space-8)",
        justify: "between",
        sizing: { widthMode: "fill", heightMode: "fill" },
        styles: {
          background: t.highlight ? "var(--color-surface-elevated)" : "var(--color-canvas)",
          borderRadius: "var(--radius-lg)",
          borderWidth: 1,
          borderColor: t.highlight ? "var(--color-accent)" : "var(--color-border)",
          boxShadow: t.highlight ? "var(--shadow-glow)" : undefined,
        },
      });
      const body = b.stack(card, "Tier Info", { direction: "col", gap: "var(--space-4)" });
      const topRow = b.stack(body, "Tier Header", {
        direction: "row",
        justify: "between",
        align: "center",
      });
      b.text(topRow, "Tier Name", t.name, { tokenId: "t-h2", role: "heading", widthMode: "hug" });
      if (t.highlight) b.badge(topRow, "Most Popular", "accent");
      const priceRow = b.stack(body, "Price Row", {
        direction: "row",
        gap: "var(--space-2)",
        align: "baseline",
      });
      b.text(priceRow, "Amount", t.price, {
        tokenId: "t-display",
        role: "display",
        fontSize: 48,
        widthMode: "hug",
      });
      b.text(priceRow, "Period", t.period, {
        tokenId: "t-mono",
        role: "mono",
        color: "var(--color-text-muted)",
        widthMode: "hug",
      });
      b.text(body, "Desc", t.desc, {
        tokenId: "t-body",
        role: "body",
        color: "var(--color-text-muted)",
        fontSize: 14,
      });
      b.divider(body);
      const list = b.stack(body, "Features", { direction: "col", gap: "var(--space-3)" });
      for (const feat of t.bullets) {
        const row = b.stack(list, "Feature", {
          direction: "row",
          gap: "var(--space-2)",
          align: "center",
        });
        b.checkIcon(row, t.highlight ? "var(--color-accent)" : "var(--color-emerald)");
        b.text(row, "Feature Text", feat, { tokenId: "t-label", role: "label", fontSize: 13 });
      }
      b.button(card, t.cta, t.highlight ? "primary" : "secondary", true);
    }

    Object.assign(nodes, b.nodes);
    options.push({
      id: optId,
      label: "Option A: Editorial Contrast",
      subtitle: "Serif display + elevated center tier",
      rationale:
        "Pairs Instrument Serif display pricing figures with a high-contrast elevated Studio Pro focal card and clean asymmetric header.",
      rootNodeId: root,
    });
  }

  // OPTION B: Swiss Grid Utility
  {
    const optId = `${explorationId}_b`;
    const b = new NodeBuilder(tokens, optId);
    const root = b.stack(null, "Pricing · Swiss Grid Utility", {
      direction: "col",
      gap: "var(--space-6)",
      pad: ["var(--space-12)", "var(--space-12)"],
      styles: {
        background: "var(--color-canvas)",
        borderRadius: "var(--radius-md)",
        borderWidth: 1,
        borderColor: "var(--color-border)",
      },
    });
    const topBar = b.stack(root, "Swiss Header", {
      direction: "row",
      justify: "between",
      align: "center",
      wrap: true,
      gap: "var(--space-4)",
    });
    b.text(topBar, "Heading", "PRICING MATRIX · 01—03", {
      tokenId: "t-mono",
      role: "mono",
      color: "var(--color-text-muted)",
      widthMode: "hug",
    });
    const toggle = b.stack(topBar, "Billing Switch", {
      direction: "row",
      gap: "var(--space-1)",
      pad: "4px",
      sizing: { widthMode: "hug", heightMode: "hug" },
      styles: {
        background: "var(--color-surface)",
        borderRadius: "var(--radius-pill)",
        borderWidth: 1,
        borderColor: "var(--color-border)",
      },
    });
    b.button(toggle, "Annual -20%", "primary");
    b.button(toggle, "Monthly", "ghost");

    b.divider(root);

    const rows = b.stack(root, "Comparison Rows", { direction: "col", gap: "var(--space-3)" });
    for (const [idx, t] of tiers.entries()) {
      const row = b.grid(rows, `${t.name} Row`, {
        columns: 3,
        gap: "var(--space-6)",
        pad: "var(--space-6)",
        align: "center",
        styles: {
          background: t.highlight ? "var(--color-surface-elevated)" : "var(--color-surface)",
          borderRadius: "var(--radius-md)",
          borderWidth: 1,
          borderColor: t.highlight ? "var(--color-accent)" : "var(--color-border)",
        },
      });
      const col1 = b.stack(row, "Identity", { direction: "col", gap: "var(--space-1)" });
      b.text(col1, "Index", `0${idx + 1} / ${t.name.toUpperCase()}`, {
        tokenId: "t-mono",
        role: "mono",
        color: t.highlight ? "var(--color-accent)" : "var(--color-text-muted)",
      });
      b.text(col1, "Price", `${t.price} ${t.period}`, {
        tokenId: "t-h1",
        role: "heading",
        fontSize: 30,
      });
      const col2 = b.stack(row, "Summary", { direction: "col", gap: "var(--space-2)" });
      b.text(col2, "Desc", t.desc, { tokenId: "t-body", role: "body", fontSize: 14 });
      b.text(col2, "Perks", t.bullets.slice(0, 2).join("  ·  "), {
        tokenId: "t-label",
        role: "label",
        color: "var(--color-text-muted)",
        fontSize: 12,
      });
      const col3 = b.stack(row, "Action", {
        direction: "row",
        justify: "end",
        align: "center",
      });
      b.button(col3, t.cta, t.highlight ? "primary" : "secondary");
    }

    Object.assign(nodes, b.nodes);
    options.push({
      id: optId,
      label: "Option B: Swiss Grid Utility",
      subtitle: "Horizontal scannable spec rows",
      rationale:
        "Replaces tall cards with compact horizontal comparison rows and a billing pill switch for fast enterprise scanning.",
      rootNodeId: root,
    });
  }

  // OPTION C: Bento Glass Glow
  {
    const optId = `${explorationId}_c`;
    const b = new NodeBuilder(tokens, optId);
    const root = b.stack(null, "Pricing · Bento Glass Glow", {
      direction: "col",
      gap: "var(--space-8)",
      pad: ["var(--space-12)", "var(--space-12)"],
      align: "center",
      styles: {
        backgroundGradient:
          "linear-gradient(145deg, rgba(99,102,241,0.18) 0%, rgba(16,185,129,0.06) 50%, rgba(11,12,16,0.98) 100%)",
        borderRadius: "var(--radius-lg)",
        borderWidth: 1,
        borderColor: "rgba(99,102,241,0.32)",
        boxShadow: "var(--shadow-glow)",
      },
    });
    const header = b.stack(root, "Centered Intro", {
      direction: "col",
      gap: "var(--space-3)",
      align: "center",
    });
    b.badge(header, "Simple Scale", "accent");
    b.text(header, "Heading", "One studio. Every breakpoint.", {
      tokenId: "t-h1",
      role: "heading",
      textAlign: "center",
      fontSize: 44,
    });
    b.text(
      header,
      "Subheading",
      "Start shipping semantic React & CSS from day one with zero seat minimums.",
      {
        tokenId: "t-body",
        role: "body",
        color: "var(--color-text-muted)",
        textAlign: "center",
        maxWidth: 560,
      }
    );

    const bento = b.grid(root, "Bento Pricing Grid", { columns: 2, gap: "var(--space-6)" });
    // Featured Spotlight Card
    const pro = tiers[1];
    const proCard = b.stack(bento, "Studio Pro Spotlight", {
      direction: "col",
      gap: "var(--space-6)",
      pad: "var(--space-8)",
      justify: "between",
      sizing: { widthMode: "fill", heightMode: "fill" },
      styles: {
        backgroundGradient:
          "linear-gradient(160deg, rgba(99,102,241,0.28) 0%, rgba(20,22,29,0.92) 100%)",
        borderRadius: "var(--radius-lg)",
        borderWidth: 1,
        borderColor: "var(--color-accent)",
        boxShadow: "var(--shadow-glow)",
      },
    });
    const proTop = b.stack(proCard, "Pro Details", { direction: "col", gap: "var(--space-3)" });
    b.badge(proTop, "Recommended · Studio Pro", "accent");
    b.text(proTop, "Pro Price", "$39 / seat", { tokenId: "t-h1", role: "heading", fontSize: 42 });
    b.text(proTop, "Pro Desc", pro.desc, {
      tokenId: "t-body",
      role: "body",
      color: "var(--color-text-muted)",
    });
    for (const feat of pro.bullets) {
      const r = b.stack(proTop, "Bullet", { direction: "row", gap: "var(--space-2)", align: "center" });
      b.checkIcon(r, "var(--color-accent)");
      b.text(r, "Text", feat, { tokenId: "t-label", role: "label" });
    }
    b.button(proCard, pro.cta, "primary", true);

    // Right stacked column: Starter + Enterprise
    const rightCol = b.stack(bento, "Secondary Tiers", {
      direction: "col",
      gap: "var(--space-6)",
      sizing: { widthMode: "fill", heightMode: "fill" },
    });
    for (const t of [tiers[0], tiers[2]]) {
      const subCard = b.stack(rightCol, `${t.name} Bento Card`, {
        direction: "col",
        gap: "var(--space-4)",
        pad: "var(--space-6)",
        justify: "between",
        sizing: { widthMode: "fill", heightMode: "fill" },
        styles: {
          background: "rgba(20, 22, 29, 0.78)",
          backdropBlur: 12,
          borderRadius: "var(--radius-lg)",
          borderWidth: 1,
          borderColor: "var(--color-border)",
        },
      });
      const rowHead = b.stack(subCard, "Row Head", {
        direction: "row",
        justify: "between",
        align: "baseline",
      });
      b.text(rowHead, "Name", t.name, { tokenId: "t-h2", role: "heading", widthMode: "hug" });
      b.text(rowHead, "Price", `${t.price} ${t.period}`, {
        tokenId: "t-mono",
        role: "mono",
        color: "var(--color-emerald)",
        widthMode: "hug",
      });
      b.text(subCard, "Desc", t.desc, {
        tokenId: "t-body",
        role: "body",
        color: "var(--color-text-muted)",
        fontSize: 14,
      });
      b.button(subCard, t.cta, "secondary", true);
    }

    Object.assign(nodes, b.nodes);
    options.push({
      id: optId,
      label: "Option C: Bento Glass Glow",
      subtitle: "Asymmetric spotlight + glass surfaces",
      rationale:
        "Anchors visual attention on the primary Studio Pro plan in a 50% luminous card while stacking Starter and Enterprise neatly beside it.",
      rootNodeId: root,
    });
  }

  return {
    nodes,
    options,
    summary:
      "Generated 3 token-bound pricing architectures in strict Auto Layout: Editorial Contrast (3-column serif hierarchy), Swiss Grid Utility (scannable spec rows), and Bento Glass Glow (asymmetric hero plan spotlight). Compare them side-by-side on the canvas and pick your winner.",
  };
}

function buildHeroVariations(
  explorationId: string,
  tokens: DesignTokens
): { nodes: Record<string, SceneNode>; options: AIExplorationOption[]; summary: string } {
  const nodes: Record<string, SceneNode> = {};
  const options: AIExplorationOption[] = [];

  // OPTION A: Editorial Split
  {
    const optId = `${explorationId}_a`;
    const b = new NodeBuilder(tokens, optId);
    const root = b.grid(null, "Hero · Editorial Split", {
      columns: 2,
      gap: "var(--space-12)",
      pad: ["var(--space-16)", "var(--space-12)"],
      align: "center",
      styles: {
        background: "var(--color-surface)",
        borderRadius: "var(--radius-lg)",
        borderWidth: 1,
        borderColor: "var(--color-border)",
        boxShadow: "var(--shadow-card)",
      },
    });
    const left = b.stack(root, "Editorial Copy", { direction: "col", gap: "var(--space-6)" });
    b.badge(left, "Release 2.4 · Flow-First Engine", "accent");
    b.text(left, "Hero Title", "Design systems that compile directly to production.", {
      tokenId: "t-display",
      role: "display",
      fontSize: 64,
    });
    b.text(
      left,
      "Hero Lead",
      "Every container is live Flexbox or CSS Grid. Every color is a CSS custom property. Move from concept to shipped React without handoff drift.",
      { tokenId: "t-body", role: "body", color: "var(--color-text-muted)" }
    );
    const ctas = b.stack(left, "Hero Actions", {
      direction: "row",
      gap: "var(--space-3)",
      align: "center",
      wrap: true,
    });
    b.button(ctas, "Launch Studio", "primary");
    b.button(ctas, "Read Architecture", "secondary");

    // Right preview panel
    const panel = b.stack(root, "Live Spec Card", {
      direction: "col",
      gap: "var(--space-4)",
      pad: "var(--space-8)",
      styles: {
        background: "var(--color-canvas)",
        borderRadius: "var(--radius-lg)",
        borderWidth: 1,
        borderColor: "var(--color-border)",
      },
    });
    b.text(panel, "Spec Eyebrow", "LIVE TOKEN TELEMETRY", {
      tokenId: "t-mono",
      role: "mono",
      color: "var(--color-emerald)",
    });
    b.divider(panel);
    const metrics = b.grid(panel, "Telemetry Grid", { columns: 2, gap: "var(--space-4)" });
    for (const [k, v] of [
      ["Layout Fidelity", "100% CSS"],
      ["Responsive Sync", "3 Breakpoints"],
      ["Token Binding", "Zero Drift"],
      ["Export Target", "TSX + Tailwind"],
    ]) {
      const m = b.stack(metrics, k, {
        direction: "col",
        gap: "var(--space-1)",
        pad: "var(--space-4)",
        styles: {
          background: "var(--color-surface)",
          borderRadius: "var(--radius-md)",
          borderWidth: 1,
          borderColor: "var(--color-border)",
        },
      });
      b.text(m, "Label", k, {
        tokenId: "t-mono",
        role: "mono",
        color: "var(--color-text-muted)",
        fontSize: 11,
      });
      b.text(m, "Value", v, { tokenId: "t-h2", role: "heading", fontSize: 18 });
    }

    Object.assign(nodes, b.nodes);
    options.push({
      id: optId,
      label: "Option A: Editorial Split",
      subtitle: "Asymmetric serif + telemetry card",
      rationale:
        "Combines commanding Instrument Serif display type on the left with a crisp live spec card on the right for balanced desktop hierarchy.",
      rootNodeId: root,
    });
  }

  // OPTION B: Centered Kinetic Statement
  {
    const optId = `${explorationId}_b`;
    const b = new NodeBuilder(tokens, optId);
    const root = b.stack(null, "Hero · Centered Kinetic", {
      direction: "col",
      gap: "var(--space-6)",
      pad: ["var(--space-16)", "var(--space-12)"],
      align: "center",
      styles: {
        backgroundGradient:
          "radial-gradient(circle at 50% 0%, rgba(99,102,241,0.22) 0%, rgba(11,12,16,1) 68%)",
        borderRadius: "var(--radius-lg)",
        borderWidth: 1,
        borderColor: "rgba(99,102,241,0.3)",
        boxShadow: "var(--shadow-glow)",
      },
    });
    b.badge(root, "Now in Public Studio Beta", "emerald");
    b.text(root, "Hero Headline", "Where HTML & CSS become your creative canvas.", {
      tokenId: "t-display",
      role: "display",
      fontSize: 68,
      textAlign: "center",
      maxWidth: 880,
    });
    b.text(
      root,
      "Hero Subtitle",
      "Explore 3 AI art-directed variations on every prompt, inspect live redlines, and export clean component code in a single click.",
      {
        tokenId: "t-body",
        role: "body",
        color: "var(--color-text-muted)",
        textAlign: "center",
        maxWidth: 640,
      }
    );
    const row = b.stack(root, "CTA Cluster", {
      direction: "row",
      gap: "var(--space-3)",
      align: "center",
      justify: "center",
      sizing: { widthMode: "hug", heightMode: "hug" },
    });
    b.button(row, "Start Designing Free", "primary");
    b.button(row, "Watch 90s Walkthrough", "ghost");

    const proof = b.stack(root, "Proof Strip", {
      direction: "row",
      gap: "var(--space-8)",
      pad: ["var(--space-6)", "0px"],
      align: "center",
      justify: "center",
      wrap: true,
    });
    for (const item of ["FLOW-FIRST AUTO LAYOUT", "W3C DESIGN TOKENS", "REACT + TAILWIND EXPORT"]) {
      b.text(proof, item, item, {
        tokenId: "t-mono",
        role: "mono",
        color: "var(--color-text-muted)",
        fontSize: 11,
        widthMode: "hug",
      });
    }

    Object.assign(nodes, b.nodes);
    options.push({
      id: optId,
      label: "Option B: Centered Kinetic",
      subtitle: "Spotlight glow + centered display",
      rationale:
        "Maximizes emotional impact with a radial indigo studio glow, centered 68px display headline, and minimal proof strip.",
      rootNodeId: root,
    });
  }

  // OPTION C: Bento Command Hero
  {
    const optId = `${explorationId}_c`;
    const b = new NodeBuilder(tokens, optId);
    const root = b.stack(null, "Hero · Bento Command", {
      direction: "col",
      gap: "var(--space-6)",
      pad: ["var(--space-12)", "var(--space-12)"],
      styles: {
        background: "var(--color-canvas)",
        borderRadius: "var(--radius-lg)",
        borderWidth: 1,
        borderColor: "var(--color-border)",
      },
    });
    const top = b.stack(root, "Command Intro", {
      direction: "row",
      justify: "between",
      align: "end",
      gap: "var(--space-6)",
      wrap: true,
    });
    const titleBox = b.stack(top, "Headline Group", {
      direction: "col",
      gap: "var(--space-3)",
      sizing: { widthMode: "hug", heightMode: "hug", maxWidth: 700 },
    });
    b.text(titleBox, "Eyebrow", "ATELIER STUDIO · ENGINE V4", {
      tokenId: "t-mono",
      role: "mono",
      color: "var(--color-accent)",
    });
    b.text(titleBox, "Headline", "Ship cohesive interfaces 4× faster.", {
      tokenId: "t-h1",
      role: "heading",
      fontSize: 48,
    });
    b.button(top, "Open Workspace →", "primary");

    const strip = b.grid(root, "Hero Bento Strip", { columns: 3, gap: "var(--space-4)" });
    for (const card of [
      { tag: "01 · LAYOUT", title: "Cascading Breakpoints", copy: "Edit Desktop once; refine Tablet 834 & Mobile 390 cleanly." },
      { tag: "02 · AI STUDIO", title: "3 Variations Always", copy: "Every prompt yields three distinct art-directed compositions." },
      { tag: "03 · CODE", title: "Zero-Handoff Export", copy: "Download full React + Tailwind & W3C tokens in one ZIP." },
    ]) {
      const c = b.stack(strip, card.title, {
        direction: "col",
        gap: "var(--space-2)",
        pad: "var(--space-6)",
        styles: {
          background: "var(--color-surface)",
          borderRadius: "var(--radius-md)",
          borderWidth: 1,
          borderColor: "var(--color-border)",
        },
      });
      b.text(c, "Tag", card.tag, {
        tokenId: "t-mono",
        role: "mono",
        color: "var(--color-accent)",
        fontSize: 11,
      });
      b.text(c, "Title", card.title, { tokenId: "t-h2", role: "heading", fontSize: 18 });
      b.text(c, "Copy", card.copy, {
        tokenId: "t-body",
        role: "body",
        color: "var(--color-text-muted)",
        fontSize: 14,
      });
    }

    Object.assign(nodes, b.nodes);
    options.push({
      id: optId,
      label: "Option C: Bento Command",
      subtitle: "Swiss header + 3-pillar value strip",
      rationale:
        "Delivers immediate product clarity by pairing a tight Space Grotesk headline with three scannable capability tiles.",
      rootNodeId: root,
    });
  }

  return {
    nodes,
    options,
    summary:
      "Created 3 distinct hero directions bound to your active design tokens: Editorial Split (serif + live telemetry card), Centered Kinetic (radial indigo spotlight), and Bento Command (high-density product pillars).",
  };
}

function buildTestimonialVariations(
  explorationId: string,
  tokens: DesignTokens
): { nodes: Record<string, SceneNode>; options: AIExplorationOption[]; summary: string } {
  const quotes = [
    {
      quote:
        "Atelier completely erased the gap between our design critiques and front-end PRs. Every layout already speaks CSS Grid.",
      author: "Elena Rostova",
      role: "VP of Design · Linearis",
      metric: "3.4× faster handoff",
    },
    {
      quote:
        "Seeing three token-bound variations side-by-side on the live canvas turned 2-hour explorations into 5-minute decisions.",
      author: "Marcus Vance",
      role: "Staff Product Designer · Kinetix",
      metric: "100% token coverage",
    },
    {
      quote:
        "Our engineers actually look forward to opening the React + Tailwind export. It reads like hand-written code.",
      author: "Sora Takahashi",
      role: "Design Systems Lead · Verve",
      metric: "Zero layout regressions",
    },
  ];

  const blueprint: AIBlueprintResponse = {
    summary:
      "Generated 3 social proof directions using your color and typography tokens: Editorial Pull-Quote Grid, Minimal Swiss Endorsements, and Bento Proof Glow.",
    sectionName: "Testimonials Section",
    variations: [
      {
        optionKey: "A",
        directionName: "Editorial Pull-Quotes",
        subtitle: "Serif voice + 3-column grid",
        rationale: "Highlights customer voices with generous breathing room and crisp role attribution.",
        visualStyle: "editorial",
        layoutMode: "grid-3",
        eyebrow: "Customer Stories",
        headline: "Trusted by craft-obsessed product teams.",
        subheadline: "How modern design-engineering teams ship faster without sacrificing visual rigor.",
        items: quotes.map((q, i) => ({
          eyebrow: q.metric,
          title: `“${q.quote}”`,
          description: `${q.author} — ${q.role}`,
          highlighted: i === 1,
        })),
      },
      {
        optionKey: "B",
        directionName: "Minimal Proof Wall",
        subtitle: "Clean 2-column Swiss rhythm",
        rationale: "Tightens vertical height with hairline borders and high-signal metrics.",
        visualStyle: "minimal",
        layoutMode: "grid-2",
        eyebrow: "Verified Impact",
        headline: "Built for teams that ship daily.",
        subheadline: "Real outcomes across product design, brand systems, and frontend engineering.",
        items: quotes.slice(0, 2).map((q) => ({
          eyebrow: q.role,
          title: q.author,
          priceOrMetric: q.metric,
          description: `“${q.quote}”`,
        })),
      },
      {
        optionKey: "C",
        directionName: "Bento Glass Spotlight",
        subtitle: "Centered glow + metric callouts",
        rationale: "Elevates the strongest proof point with an indigo studio accent border.",
        visualStyle: "bold",
        layoutMode: "grid-3",
        eyebrow: "Wall of Love",
        headline: "Design teams never go back.",
        subheadline: "From early startups to public design systems.",
        items: quotes.map((q, i) => ({
          eyebrow: q.author,
          title: q.metric,
          description: `“${q.quote}” — ${q.role}`,
          highlighted: i === 0,
        })),
      },
    ],
  };

  const hydrated = hydrateAiBlueprintToNodes(
    blueprint,
    "testimonials",
    { space: "pages", pageId: "page-home", targetParentId: null, tokens },
    "Local Studio"
  );
  return {
    nodes: hydrated.nodes,
    options: hydrated.exploration.options,
    summary: blueprint.summary,
  };
}

function buildFeatureVariations(
  explorationId: string,
  tokens: DesignTokens
): { nodes: Record<string, SceneNode>; options: AIExplorationOption[]; summary: string } {
  const features = [
    {
      eyebrow: "01 · AUTO LAYOUT",
      title: "Strict Flow-First Canvas",
      description:
        "Every frame compiles to real CSS Flexbox and Grid with explicit opt-out pinning when you need overlays.",
      bullets: ["Live gap & padding scrubbers", "Instant Row/Column/Grid switching"],
    },
    {
      eyebrow: "02 · RESPONSIVE",
      title: "Cascading Breakpoints",
      description:
        "Design Desktop 1440, Tablet 834, and Mobile 390 side-by-side with sparse non-destructive overrides.",
      bullets: ["Desktop changes flow downward", "One-click override reset"],
    },
    {
      eyebrow: "03 · SYSTEMS",
      title: "Live Tokens & Components",
      description:
        "Edit a CSS variable or master variant once and watch every page and export update instantaneously.",
      bullets: ["Multi-axis variant matrices", "Exposed props & composable slots"],
    },
  ];

  const blueprint: AIBlueprintResponse = {
    summary:
      "Generated 3 SaaS feature showcase variations in strict Auto Layout: Editorial Spec Cards, Minimal Swiss 2-Up Grid, and Luminous Bento Matrix.",
    sectionName: "Feature Showcase",
    variations: [
      {
        optionKey: "A",
        directionName: "Editorial Spec Grid",
        subtitle: "3-column serif intro + crisp cards",
        rationale: "Pairs a high-contrast editorial headline with structured 3-column feature cards.",
        visualStyle: "editorial",
        layoutMode: "grid-3",
        eyebrow: "Core Architecture",
        headline: "Everything modern web craft demands.",
        subheadline: "Built directly on browser primitives so your designs behave like real software.",
        items: features.map((f, i) => ({ ...f, highlighted: i === 1 })),
      },
      {
        optionKey: "B",
        directionName: "Swiss Utility Matrix",
        subtitle: "Hairline bordered 2-column grid",
        rationale: "Uses clean architectural hairlines and monospace indices for technical clarity.",
        visualStyle: "minimal",
        layoutMode: "grid-2",
        eyebrow: "Capabilities",
        headline: "Precision tools, zero bloat.",
        subheadline: "Engineered for speed, token discipline, and immediate code parity.",
        items: [
          ...features,
          {
            eyebrow: "04 · EXPORT",
            title: "Production React & CSS",
            description: "Download typed TSX + Tailwind components or semantic HTML/CSS with full token bundles.",
            bullets: ["W3C Design Tokens JSON", "Complete project ZIP export"],
          },
        ],
      },
      {
        optionKey: "C",
        directionName: "Bento Glass Glow",
        subtitle: "Luminous dark cards + accent CTA",
        rationale: "Brings high-energy visual polish with radiant gradient surfaces and primary action.",
        visualStyle: "bold",
        layoutMode: "grid-3",
        eyebrow: "Atelier Engine",
        headline: "From prompt to shipped component.",
        subheadline: "Iterate visually with AI variations while staying 100% bound to your system.",
        primaryCta: "Explore Components",
        secondaryCta: "Inspect Code",
        items: features.map((f, i) => ({ ...f, highlighted: i === 0 })),
      },
    ],
  };

  const hydrated = hydrateAiBlueprintToNodes(
    blueprint,
    "features",
    { space: "pages", pageId: "page-home", targetParentId: null, tokens },
    "Local Studio"
  );
  return {
    nodes: hydrated.nodes,
    options: hydrated.exploration.options,
    summary: blueprint.summary,
  };
}

function buildNewsletterOrCtaVariations(
  explorationId: string,
  tokens: DesignTokens
): { nodes: Record<string, SceneNode>; options: AIExplorationOption[]; summary: string } {
  const nodes: Record<string, SceneNode> = {};
  const options: AIExplorationOption[] = [];

  // Option A: Editorial Split Banner
  {
    const optId = `${explorationId}_a`;
    const b = new NodeBuilder(tokens, optId);
    const root = b.stack(null, "CTA Banner · Editorial Split", {
      direction: "row",
      gap: "var(--space-8)",
      pad: ["var(--space-12)", "var(--space-12)"],
      align: "center",
      justify: "between",
      wrap: true,
      styles: {
        background: "var(--color-surface)",
        borderRadius: "var(--radius-lg)",
        borderWidth: 1,
        borderColor: "var(--color-border)",
        boxShadow: "var(--shadow-card)",
      },
    });
    const left = b.stack(root, "Copy", {
      direction: "col",
      gap: "var(--space-2)",
      sizing: { widthMode: "hug", heightMode: "hug", maxWidth: 560 },
    });
    b.badge(left, "Weekly Dispatch", "emerald");
    b.text(left, "Title", "Design engineering notes, straight to your inbox.", {
      tokenId: "t-display",
      role: "display",
      fontSize: 44,
    });
    b.text(left, "Sub", "One thoughtful essay every Thursday on CSS architecture, tokens, and motion.", {
      tokenId: "t-body",
      role: "body",
      color: "var(--color-text-muted)",
    });

    const form = b.stack(root, "Input Row", {
      direction: "row",
      gap: "var(--space-3)",
      align: "center",
      sizing: { widthMode: "hug", heightMode: "hug" },
    });
    const fakeInput = b.stack(form, "Email Input", {
      direction: "row",
      pad: ["11px", "18px"],
      align: "center",
      sizing: { widthMode: "fixed", heightMode: "hug", width: 260 },
      styles: {
        background: "var(--color-canvas)",
        borderRadius: "var(--radius-pill)",
        borderWidth: 1,
        borderColor: "var(--color-border)",
      },
    });
    b.text(fakeInput, "Placeholder", "you@studio.design", {
      tokenId: "t-label",
      role: "label",
      color: "var(--color-text-muted)",
      widthMode: "hug",
    });
    b.button(form, "Subscribe", "primary");

    Object.assign(nodes, b.nodes);
    options.push({
      id: optId,
      label: "Option A: Editorial Split Banner",
      subtitle: "Serif headline + inline pill capture",
      rationale: "Compact horizontal flow keeps the CTA effortless to drop above any page footer.",
      rootNodeId: root,
    });
  }

  // Option B: Minimal Swiss Card
  {
    const optId = `${explorationId}_b`;
    const b = new NodeBuilder(tokens, optId);
    const root = b.stack(null, "CTA Banner · Swiss Minimal", {
      direction: "col",
      gap: "var(--space-6)",
      pad: ["var(--space-12)", "var(--space-12)"],
      styles: {
        background: "var(--color-canvas)",
        borderRadius: "var(--radius-md)",
        borderWidth: 1,
        borderColor: "var(--color-border)",
      },
    });
    b.text(root, "Eyebrow", "NEWSLETTER · ISSUE #48", {
      tokenId: "t-mono",
      role: "mono",
      color: "var(--color-text-muted)",
    });
    b.text(root, "Heading", "Stay ahead of modern UI craft.", {
      tokenId: "t-h1",
      role: "heading",
      fontSize: 40,
    });
    const row = b.stack(root, "Actions", {
      direction: "row",
      gap: "var(--space-3)",
      align: "center",
      wrap: true,
    });
    b.button(row, "Join 18,400 Designers", "primary");
    b.button(row, "Browse Archive", "secondary");

    Object.assign(nodes, b.nodes);
    options.push({
      id: optId,
      label: "Option B: Swiss Minimal",
      subtitle: "Stark hairline border + clean actions",
      rationale: "Low-noise typographic CTA designed to integrate smoothly into technical product pages.",
      rootNodeId: root,
    });
  }

  // Option C: Radiant Spotlight CTA
  {
    const optId = `${explorationId}_c`;
    const b = new NodeBuilder(tokens, optId);
    const root = b.stack(null, "CTA Banner · Radiant Spotlight", {
      direction: "col",
      gap: "var(--space-5)",
      pad: ["var(--space-16)", "var(--space-12)"],
      align: "center",
      styles: {
        backgroundGradient:
          "linear-gradient(135deg, rgba(99,102,241,0.28) 0%, rgba(20,22,29,0.96) 60%, rgba(16,185,129,0.14) 100%)",
        borderRadius: "var(--radius-lg)",
        borderWidth: 1,
        borderColor: "rgba(99,102,241,0.4)",
        boxShadow: "var(--shadow-glow)",
      },
    });
    b.sparkleIcon(root, "var(--color-accent)", 26);
    b.text(root, "Headline", "Ready to design in real HTML & CSS?", {
      tokenId: "t-h1",
      role: "heading",
      textAlign: "center",
      fontSize: 44,
    });
    b.text(
      root,
      "Body",
      "Join product teams shipping responsive layouts, living tokens, and clean React code from one studio.",
      {
        tokenId: "t-body",
        role: "body",
        color: "var(--color-text-muted)",
        textAlign: "center",
        maxWidth: 560,
      }
    );
    const actions = b.stack(root, "CTA Row", {
      direction: "row",
      gap: "var(--space-3)",
      sizing: { widthMode: "hug", heightMode: "hug" },
    });
    b.button(actions, "Get Early Access", "primary");
    b.button(actions, "Book a Studio Demo", "secondary");

    Object.assign(nodes, b.nodes);
    options.push({
      id: optId,
      label: "Option C: Radiant Spotlight",
      subtitle: "Centered gradient glow + dual CTA",
      rationale: "High-conversion focal banner utilizing your accent glow token and centered visual balance.",
      rootNodeId: root,
    });
  }

  return {
    nodes,
    options,
    summary:
      "Generated 3 CTA / newsletter banner variations bound to your tokens: Editorial Split Banner, Swiss Minimal, and Radiant Spotlight.",
  };
}

function buildNavbarVariations(
  explorationId: string,
  tokens: DesignTokens
): { nodes: Record<string, SceneNode>; options: AIExplorationOption[]; summary: string } {
  const nodes: Record<string, SceneNode> = {};
  const options: AIExplorationOption[] = [];
  const links = ["Product", "Systems", "Pricing", "Changelog"];

  const configs: Array<{
    key: string;
    label: string;
    subtitle: string;
    rationale: string;
    bg: string;
    radius: string;
    border: string;
    centeredLinks: boolean;
  }> = [
    {
      key: "a",
      label: "Option A: Floating Glass Pill",
      subtitle: "Rounded pill shell + backdrop blur",
      rationale: "Floats cleanly over hero artwork with subtle frosted surface depth.",
      bg: "rgba(20, 22, 29, 0.82)",
      radius: "var(--radius-pill)",
      border: "var(--color-border)",
      centeredLinks: true,
    },
    {
      key: "b",
      label: "Option B: Swiss Hairline Bar",
      subtitle: "Full-bleed minimal utility chrome",
      rationale: "Sharp architectural bar prioritizing scannable navigation and clean contrast.",
      bg: "var(--color-canvas)",
      radius: "var(--radius-sm)",
      border: "var(--color-border)",
      centeredLinks: false,
    },
    {
      key: "c",
      label: "Option C: Accent Studio Header",
      subtitle: "Elevated surface + indigo border glow",
      rationale: "Distinct high-contrast surface anchored with a primary CTA button.",
      bg: "var(--color-surface-elevated)",
      radius: "var(--radius-lg)",
      border: "rgba(99,102,241,0.35)",
      centeredLinks: true,
    },
  ];

  for (const cfg of configs) {
    const optId = `${explorationId}_${cfg.key}`;
    const b = new NodeBuilder(tokens, optId);
    const root = b.stack(null, `Navbar · ${cfg.label}`, {
      direction: "row",
      gap: "var(--space-6)",
      pad: ["var(--space-3)", "var(--space-6)"],
      align: "center",
      justify: "between",
      styles: {
        background: cfg.bg,
        backdropBlur: cfg.key === "a" ? 16 : undefined,
        borderRadius: cfg.radius,
        borderWidth: 1,
        borderColor: cfg.border,
      },
    });
    const brand = b.stack(root, "Brand", {
      direction: "row",
      gap: "var(--space-2)",
      align: "center",
      sizing: { widthMode: "hug", heightMode: "hug" },
    });
    b.sparkleIcon(brand, "var(--color-accent)", 18);
    b.text(brand, "Wordmark", "ATELIER", {
      tokenId: "t-mono",
      role: "mono",
      fontWeight: 600,
      widthMode: "hug",
    });

    const navLinks = b.stack(root, "Nav Links", {
      direction: "row",
      gap: "var(--space-6)",
      align: "center",
      sizing: { widthMode: "hug", heightMode: "hug" },
    });
    for (const l of links) {
      b.text(navLinks, l, l, {
        tokenId: "t-label",
        role: "label",
        color: "var(--color-text-muted)",
        widthMode: "hug",
      });
    }

    const actions = b.stack(root, "Nav Actions", {
      direction: "row",
      gap: "var(--space-2)",
      align: "center",
      sizing: { widthMode: "hug", heightMode: "hug" },
    });
    b.button(actions, "Sign In", "ghost");
    b.button(actions, "Get Started", "primary");

    Object.assign(nodes, b.nodes);
    options.push({
      id: optId,
      label: cfg.label,
      subtitle: cfg.subtitle,
      rationale: cfg.rationale,
      rootNodeId: root,
    });
  }

  return {
    nodes,
    options,
    summary:
      "Generated 3 responsive navigation headers in strict Flexbox Auto Layout: Floating Glass Pill, Swiss Hairline Bar, and Accent Studio Header.",
  };
}

function buildGenericVariations(
  explorationId: string,
  prompt: string,
  intent: PromptIntent,
  tokens: DesignTokens
): { nodes: Record<string, SceneNode>; options: AIExplorationOption[]; summary: string } {
  const cleanTopic =
    prompt
      .replace(/^(create|build|design|make|generate|add|redesign)\s+(a|an|the)?\s*/i, "")
      .trim()
      .slice(0, 56) || "Custom Studio Section";
  const titled = cleanTopic.charAt(0).toUpperCase() + cleanTopic.slice(1);

  const itemsByIntent: Record<
    string,
    Array<{ eyebrow: string; title: string; priceOrMetric?: string; description: string; bullets?: string[] }>
  > = {
    faq: [
      {
        eyebrow: "01 · LAYOUT",
        title: "Does Atelier export real Flexbox & Grid?",
        description:
          "Yes. Every container on the canvas is natively compiled to CSS Flexbox or Grid—never fragile absolute coordinates unless explicitly opted out.",
      },
      {
        eyebrow: "02 · TOKENS",
        title: "Can I sync my existing design tokens?",
        description:
          "All colors, typography, spacing, radii, and shadows live as flat CSS custom properties and export to W3C Design Tokens JSON.",
      },
      {
        eyebrow: "03 · AI ENGINE",
        title: "Can I use my own Claude, Gemini, or OpenAI key?",
        description:
          "Bring your own API key in AI Settings, or use the built-in Local Studio Engine offline with zero latency.",
      },
    ],
    stats: [
      { eyebrow: "VELOCITY", title: "Faster Handoff", priceOrMetric: "4.2×", description: "Measured across 60+ product teams shipping React & Tailwind." },
      { eyebrow: "FIDELITY", title: "CSS Parity", priceOrMetric: "100%", description: "Every canvas node is real browser HTML & CSS—zero translation loss." },
      { eyebrow: "ADOPTION", title: "Token Coverage", priceOrMetric: "99.4%", description: "Automatic CSS variable bindings keep every screen on-system." },
    ],
    footer: [
      { eyebrow: "PRODUCT", title: "Studio Platform", description: "Pages · Components · Design System · Prototype Share · Code Export" },
      { eyebrow: "RESOURCES", title: "Documentation", description: "Auto Layout Guide · W3C Tokens Spec · Keyboard Shortcuts · API" },
      { eyebrow: "COMPANY", title: "Atelier Labs", description: "About · Changelog · Security · Contact · © 2026 Atelier" },
    ],
  };

  const items = itemsByIntent[intent] ?? [
    {
      eyebrow: "01 · STRUCTURE",
      title: `${titled} — Core`,
      description: "Token-bound Auto Layout architecture tailored directly to your prompt intent.",
      bullets: ["Responsive CSS Grid & Flexbox", "Bound to active design tokens"],
      ctaLabel: "Explore",
    },
    {
      eyebrow: "02 · CLARITY",
      title: "High-Contrast Hierarchy",
      description: "Balanced typographic scale pairing Display, Heading, Body, and Mono roles.",
      bullets: ["Consistent spacing cadence", "Interactive hover states"],
      ctaLabel: "Inspect",
    },
    {
      eyebrow: "03 · VELOCITY",
      title: "Export-Ready Craft",
      description: "Compiles cleanly to React + Tailwind or semantic HTML/CSS with zero cleanup.",
      bullets: ["Clean semantic structure", "Cascading mobile overrides"],
      ctaLabel: "Ship It",
    },
  ];

  const blueprint: AIBlueprintResponse = {
    summary: `Generated 3 distinct, token-bound variations for "${titled}" in strict Auto Layout: Editorial Contrast, Swiss Grid Utility, and Bento Glass Glow.`,
    sectionName: titled,
    variations: [
      {
        optionKey: "A",
        directionName: "Editorial Contrast",
        subtitle: "Serif display + structured cards",
        rationale: "Leads with expressive Instrument Serif display typography and elevated dark surfaces.",
        visualStyle: "editorial",
        layoutMode: "grid-3",
        eyebrow: "Studio Direction · A",
        headline: titled,
        subheadline: "Crafted in strict Auto Layout and bound to your active project design tokens.",
        primaryCta: "Primary Action",
        items: items.map((item, idx) => ({ ...item, highlighted: idx === 1 })),
      },
      {
        optionKey: "B",
        directionName: "Swiss Grid Utility",
        subtitle: "Architectural hairlines + 2-col",
        rationale: "Emphasizes crisp information density, monospace tags, and clean 1px hairlines.",
        visualStyle: "minimal",
        layoutMode: "grid-2",
        eyebrow: "Studio Direction · B",
        headline: titled,
        subheadline: "Utility-driven layout optimized for clarity across Desktop, Tablet, and Mobile.",
        items: items.slice(0, 2),
      },
      {
        optionKey: "C",
        directionName: "Bento Glass Glow",
        subtitle: "Luminous gradient + centered focus",
        rationale: "Creates a memorable high-contrast focal point with indigo studio glow and glass polish.",
        visualStyle: "bold",
        layoutMode: "grid-3",
        eyebrow: "Studio Direction · C",
        headline: titled,
        subheadline: "Elevated visual presence powered by your accent glow and surface tokens.",
        primaryCta: "Get Started",
        secondaryCta: "Learn More",
        items: items.map((item, idx) => ({ ...item, highlighted: idx === 0 })),
      },
    ],
  };

  const hydrated = hydrateAiBlueprintToNodes(
    blueprint,
    prompt,
    { space: "pages", pageId: "page-home", targetParentId: null, tokens },
    "Local Studio"
  );
  return {
    nodes: hydrated.nodes,
    options: hydrated.exploration.options,
    summary: blueprint.summary,
  };
}

export function generateLocalThreeVariations(
  prompt: string,
  context: AIVariationContext
): AIExplorationResult {
  const explorationId = uid("exp");
  const intent = detectIntent(prompt);

  let built: {
    nodes: Record<string, SceneNode>;
    options: AIExplorationOption[];
    summary: string;
  };

  switch (intent) {
    case "pricing":
      built = buildPricingVariations(explorationId, context.tokens);
      break;
    case "hero":
      built = buildHeroVariations(explorationId, context.tokens);
      break;
    case "testimonial":
      built = buildTestimonialVariations(explorationId, context.tokens);
      break;
    case "feature":
      built = buildFeatureVariations(explorationId, context.tokens);
      break;
    case "newsletter":
      built = buildNewsletterOrCtaVariations(explorationId, context.tokens);
      break;
    case "navbar":
      built = buildNavbarVariations(explorationId, context.tokens);
      break;
    default:
      built = buildGenericVariations(explorationId, prompt, intent, context.tokens);
      break;
  }

  const exploration: AIExploration = {
    id: explorationId,
    prompt,
    createdAt: new Date().toISOString(),
    targetSpace: context.space,
    targetPageId: context.pageId,
    targetParentId: context.targetParentId,
    replaceNodeId: context.replaceNodeId ?? null,
    options: built.options,
    status: "active",
  };

  return {
    assistantMessage: built.summary,
    provider: "Local Studio",
    exploration,
    nodes: built.nodes,
  };
}
