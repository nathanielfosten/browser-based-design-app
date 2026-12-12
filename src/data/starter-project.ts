import type {
  ComponentDefinition,
  DesignDocument,
  DesignTokens,
  SceneNode,
} from "@/types/document";

export function createDefaultTokens(): DesignTokens {
  return {
    colors: [
      { id: "c-canvas", name: "Canvas", cssVar: "--color-canvas", value: "#FFFFFF", group: "surface" },
      { id: "c-surface", name: "Surface", cssVar: "--color-surface", value: "#F7F8FA", group: "surface" },
      { id: "c-surface-2", name: "Surface Elevated", cssVar: "--color-surface-elevated", value: "#FFFFFF", group: "surface" },
      { id: "c-text", name: "Text Primary", cssVar: "--color-text", value: "#0F172A", group: "text" },
      { id: "c-text-muted", name: "Text Muted", cssVar: "--color-text-muted", value: "#475569", group: "text" },
      { id: "c-accent", name: "Accent Indigo", cssVar: "--color-accent", value: "#4F46E5", group: "accent" },
      { id: "c-accent-hover", name: "Accent Hover", cssVar: "--color-accent-hover", value: "#4338CA", group: "accent" },
      { id: "c-emerald", name: "Emerald", cssVar: "--color-emerald", value: "#059669", group: "status" },
      { id: "c-amber", name: "Amber", cssVar: "--color-amber", value: "#D97706", group: "status" },
      { id: "c-border", name: "Hairline Border", cssVar: "--color-border", value: "rgba(15, 23, 42, 0.10)", group: "border" },
    ],
    typography: [
      {
        id: "t-display",
        name: "Display XL",
        role: "display",
        fontFamily: "Instrument Serif",
        fontSize: 68,
        fontWeight: 400,
        lineHeight: 1.04,
        letterSpacing: -0.02,
      },
      {
        id: "t-h1",
        name: "Heading L",
        role: "heading",
        fontFamily: "Space Grotesk",
        fontSize: 40,
        fontWeight: 600,
        lineHeight: 1.12,
        letterSpacing: -0.025,
      },
      {
        id: "t-h2",
        name: "Heading M",
        role: "heading",
        fontFamily: "Space Grotesk",
        fontSize: 22,
        fontWeight: 600,
        lineHeight: 1.25,
        letterSpacing: -0.015,
      },
      {
        id: "t-body",
        name: "Body",
        role: "body",
        fontFamily: "Inter",
        fontSize: 16,
        fontWeight: 400,
        lineHeight: 1.6,
        letterSpacing: 0,
      },
      {
        id: "t-label",
        name: "Label",
        role: "label",
        fontFamily: "Inter",
        fontSize: 13,
        fontWeight: 500,
        lineHeight: 1.3,
        letterSpacing: 0.01,
      },
      {
        id: "t-mono",
        name: "Mono Eyebrow",
        role: "mono",
        fontFamily: "JetBrains Mono",
        fontSize: 12,
        fontWeight: 500,
        lineHeight: 1.4,
        letterSpacing: 0.08,
        openType: { tnum: true },
      },
    ],
    spacing: [
      { id: "s-1", name: "Space 1", cssVar: "--space-1", value: "4px" },
      { id: "s-2", name: "Space 2", cssVar: "--space-2", value: "8px" },
      { id: "s-3", name: "Space 3", cssVar: "--space-3", value: "12px" },
      { id: "s-4", name: "Space 4", cssVar: "--space-4", value: "16px" },
      { id: "s-6", name: "Space 6", cssVar: "--space-6", value: "24px" },
      { id: "s-8", name: "Space 8", cssVar: "--space-8", value: "32px" },
      { id: "s-12", name: "Space 12", cssVar: "--space-12", value: "48px" },
      { id: "s-16", name: "Space 16", cssVar: "--space-16", value: "64px" },
    ],
    radii: [
      { id: "r-sm", name: "Radius SM", cssVar: "--radius-sm", value: "6px" },
      { id: "r-md", name: "Radius MD", cssVar: "--radius-md", value: "12px" },
      { id: "r-lg", name: "Radius LG", cssVar: "--radius-lg", value: "20px" },
      { id: "r-pill", name: "Radius Pill", cssVar: "--radius-pill", value: "999px" },
    ],
    shadows: [
      { id: "sh-sm", name: "Shadow SM", cssVar: "--shadow-sm", value: "0 1px 3px rgba(15,23,42,0.06), 0 1px 2px rgba(15,23,42,0.04)" },
      { id: "sh-card", name: "Shadow Card", cssVar: "--shadow-card", value: "0 12px 32px rgba(15,23,42,0.08), 0 2px 6px rgba(15,23,42,0.04)" },
      { id: "sh-glow", name: "Accent Glow", cssVar: "--shadow-glow", value: "0 6px 20px rgba(79,70,229,0.22)" },
    ],
  };
}

function addBtnVariant(
  nodes: Record<string, SceneNode>,
  idPrefix: string,
  variant: "Primary" | "Secondary" | "Ghost",
  size: "Sm" | "Md" | "Lg"
): string {
  const rootId = `${idPrefix}_root`;
  const textId = `${idPrefix}_label`;

  const padY = size === "Sm" ? "8px" : size === "Lg" ? "14px" : "11px";
  const padX = size === "Sm" ? "14px" : size === "Lg" ? "26px" : "20px";
  const fontSize = size === "Sm" ? 13 : size === "Lg" ? 16 : 14;

  const bg =
    variant === "Primary"
      ? "var(--color-accent)"
      : variant === "Secondary"
        ? "var(--color-surface-elevated)"
        : "transparent";
  const hoverBg =
    variant === "Primary"
      ? "var(--color-accent-hover)"
      : variant === "Secondary"
        ? "#EEF0F6"
        : "rgba(15,23,42,0.05)";
  const textColor = variant === "Primary" ? "#FFFFFF" : "var(--color-text)";
  const borderWidth = variant === "Primary" ? 0 : 1;
  const borderColor =
    variant === "Secondary" ? "var(--color-border)" : "rgba(15,23,42,0.14)";
  const boxShadow = variant === "Primary" ? "var(--shadow-glow)" : undefined;

  nodes[rootId] = {
    id: rootId,
    name: `Button / ${variant} / ${size}`,
    type: "stack",
    parentId: null,
    children: [textId],
    sizing: { widthMode: "hug", heightMode: "hug" },
    positioning: { mode: "flow" },
    stack: {
      direction: "row",
      gap: "8px",
      paddingTop: padY,
      paddingRight: padX,
      paddingBottom: padY,
      paddingLeft: padX,
      align: "center",
      justify: "center",
      wrap: false,
    },
    styles: {
      background: bg,
      color: textColor,
      borderRadius: "var(--radius-pill)",
      borderWidth,
      borderColor,
      boxShadow,
      cursor: "pointer",
    },
    stateStyles: {
      hover: {
        background: hoverBg,
        borderColor: variant === "Primary" ? undefined : "rgba(15,23,42,0.24)",
      },
      active: {
        opacity: 0.88,
      },
      focus: {
        boxShadow: "0 0 0 3px rgba(79,70,229,0.28)",
      },
    },
  };

  nodes[textId] = {
    id: textId,
    name: "Label",
    type: "text",
    parentId: rootId,
    children: [],
    boundPropKey: "label",
    sizing: { widthMode: "hug", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: { color: textColor },
    text: {
      content: "Get Started",
      style: {
        typographyTokenId: "t-label",
        fontSize,
        fontWeight: 600,
      },
    },
  };

  return rootId;
}

export function createStarterProject(id = "proj-kinetic-studio"): DesignDocument {
  const nodes: Record<string, SceneNode> = {};
  const components: Record<string, ComponentDefinition> = {};

  // -------------------------------------------------------------------------
  // 1. MASTER COMPONENT: Button (Variant x Size Matrix + Hover/Active/Focus)
  // -------------------------------------------------------------------------
  const btnVariants: Record<string, string> = {};
  for (const variant of ["Primary", "Secondary", "Ghost"] as const) {
    for (const size of ["Sm", "Md", "Lg"] as const) {
      const key = `Variant=${variant}|Size=${size}`;
      btnVariants[key] = addBtnVariant(
        nodes,
        `cmp_btn_${variant.toLowerCase()}_${size.toLowerCase()}`,
        variant,
        size
      );
    }
  }
  components["cmp-button"] = {
    id: "cmp-button",
    name: "Button",
    category: "Actions",
    description: "Interactive pill button with Primary, Secondary, and Ghost variants across 3 sizes.",
    variantAxes: [
      { id: "ax-btn-v", name: "Variant", options: ["Primary", "Secondary", "Ghost"] },
      { id: "ax-btn-s", name: "Size", options: ["Sm", "Md", "Lg"] },
    ],
    variants: btnVariants,
    defaultVariant: { Variant: "Primary", Size: "Md" },
    props: [
      { id: "p-btn-label", key: "label", label: "Label", type: "text", defaultValue: "Get Started" },
    ],
  };

  // -------------------------------------------------------------------------
  // 2. MASTER COMPONENT: Badge (Tone: Accent | Emerald | Neutral)
  // -------------------------------------------------------------------------
  const badgeVariants: Record<string, string> = {};
  for (const tone of ["Accent", "Emerald", "Neutral"] as const) {
    const rootId = `cmp_badge_${tone.toLowerCase()}_root`;
    const dotId = `cmp_badge_${tone.toLowerCase()}_dot`;
    const textId = `cmp_badge_${tone.toLowerCase()}_text`;
    const bg =
      tone === "Accent"
        ? "rgba(79, 70, 229, 0.10)"
        : tone === "Emerald"
          ? "rgba(5, 150, 105, 0.10)"
          : "rgba(15, 23, 42, 0.05)";
    const color =
      tone === "Accent"
        ? "#4338CA"
        : tone === "Emerald"
          ? "#047857"
          : "var(--color-text-muted)";
    const dotColor =
      tone === "Accent"
        ? "var(--color-accent)"
        : tone === "Emerald"
          ? "var(--color-emerald)"
          : "var(--color-text-muted)";

    nodes[rootId] = {
      id: rootId,
      name: `Badge / ${tone}`,
      type: "stack",
      parentId: null,
      children: [dotId, textId],
      sizing: { widthMode: "hug", heightMode: "hug" },
      positioning: { mode: "flow" },
      stack: {
        direction: "row",
        gap: "8px",
        paddingTop: "6px",
        paddingRight: "12px",
        paddingBottom: "6px",
        paddingLeft: "10px",
        align: "center",
        justify: "center",
        wrap: false,
      },
      styles: {
        background: bg,
        borderRadius: "var(--radius-pill)",
        borderWidth: 1,
        borderColor: "var(--color-border)",
      },
    };
    nodes[dotId] = {
      id: dotId,
      name: "Dot",
      type: "vector",
      parentId: rootId,
      children: [],
      sizing: { widthMode: "fixed", heightMode: "fixed", width: 7, height: 7 },
      positioning: { mode: "flow" },
      styles: {},
      vector: {
        shapeKind: "ellipse",
        viewBox: { width: 10, height: 10 },
        pathData: "M 5 0 A 5 5 0 1 0 5 10 A 5 5 0 1 0 5 0 Z",
        fill: dotColor,
        stroke: "none",
        strokeWidth: 0,
      },
    };
    nodes[textId] = {
      id: textId,
      name: "Badge Label",
      type: "text",
      parentId: rootId,
      children: [],
      boundPropKey: "label",
      sizing: { widthMode: "hug", heightMode: "hug" },
      positioning: { mode: "flow" },
      styles: { color },
      text: {
        content: "DESIGN SYSTEMS STUDIO",
        style: { typographyTokenId: "t-mono", textTransform: "uppercase" },
      },
    };
    badgeVariants[`Tone=${tone}`] = rootId;
  }
  components["cmp-badge"] = {
    id: "cmp-badge",
    name: "Badge",
    category: "Indicators",
    description: "Status & eyebrow pill with indicator dot.",
    variantAxes: [{ id: "ax-badge-t", name: "Tone", options: ["Accent", "Emerald", "Neutral"] }],
    variants: badgeVariants,
    defaultVariant: { Tone: "Accent" },
    props: [
      { id: "p-badge-lbl", key: "label", label: "Label", type: "text", defaultValue: "DESIGN SYSTEMS STUDIO" },
    ],
  };

  // -------------------------------------------------------------------------
  // 3. MASTER COMPONENT: Feature Card (with Slot + Hover State!)
  // -------------------------------------------------------------------------
  const cardVariants: Record<string, string> = {};
  for (const surface of ["Surface", "Elevated"] as const) {
    const rootId = `cmp_card_${surface.toLowerCase()}_root`;
    const eyebrowId = `cmp_card_${surface.toLowerCase()}_eyebrow`;
    const titleId = `cmp_card_${surface.toLowerCase()}_title`;
    const descId = `cmp_card_${surface.toLowerCase()}_desc`;
    const slotId = `cmp_card_${surface.toLowerCase()}_slot`;

    nodes[rootId] = {
      id: rootId,
      name: `Feature Card / ${surface}`,
      type: "stack",
      parentId: null,
      children: [eyebrowId, titleId, descId, slotId],
      sizing: { widthMode: "fill", heightMode: "hug" },
      positioning: { mode: "flow" },
      stack: {
        direction: "col",
        gap: "var(--space-3)",
        paddingTop: "var(--space-6)",
        paddingRight: "var(--space-6)",
        paddingBottom: "var(--space-6)",
        paddingLeft: "var(--space-6)",
        align: "stretch",
        justify: "start",
        wrap: false,
      },
      styles: {
        background: surface === "Surface" ? "var(--color-surface)" : "var(--color-surface-elevated)",
        borderRadius: "var(--radius-lg)",
        borderWidth: 1,
        borderColor: "var(--color-border)",
        boxShadow: "var(--shadow-sm)",
      },
      stateStyles: {
        hover: {
          borderColor: "rgba(99, 102, 241, 0.45)",
          boxShadow: "var(--shadow-card)",
        },
      },
    };
    nodes[eyebrowId] = {
      id: eyebrowId,
      name: "Card Index",
      type: "text",
      parentId: rootId,
      children: [],
      boundPropKey: "eyebrow",
      sizing: { widthMode: "hug", heightMode: "hug" },
      positioning: { mode: "flow" },
      styles: { color: "var(--color-accent)" },
      text: {
        content: "01 / ARCHITECTURE",
        style: { typographyTokenId: "t-mono", textTransform: "uppercase" },
      },
    };
    nodes[titleId] = {
      id: titleId,
      name: "Card Title",
      type: "text",
      parentId: rootId,
      children: [],
      boundPropKey: "title",
      sizing: { widthMode: "fill", heightMode: "hug" },
      positioning: { mode: "flow" },
      styles: { color: "var(--color-text)" },
      text: {
        content: "Token-Native Systems",
        style: { typographyTokenId: "t-h2" },
      },
    };
    nodes[descId] = {
      id: descId,
      name: "Card Description",
      type: "text",
      parentId: rootId,
      children: [],
      boundPropKey: "description",
      sizing: { widthMode: "fill", heightMode: "hug" },
      positioning: { mode: "flow" },
      styles: { color: "var(--color-text-muted)" },
      text: {
        content:
          "Every surface, radius, and type ramp compiles to live CSS Custom Properties with zero handoff drift.",
        style: { typographyTokenId: "t-body", fontSize: 15 },
      },
    };
    nodes[slotId] = {
      id: slotId,
      name: "Footer Slot",
      type: "slot",
      parentId: rootId,
      children: [],
      sizing: { widthMode: "fill", heightMode: "hug" },
      positioning: { mode: "flow" },
      styles: {},
      slot: { slotName: "footer", description: "Optional card action or metadata" },
    };

    cardVariants[`Surface=${surface}`] = rootId;
  }
  components["cmp-card"] = {
    id: "cmp-card",
    name: "Feature Card",
    category: "Surfaces",
    description: "Composable Auto Layout card with hover glow and a footer Slot.",
    variantAxes: [{ id: "ax-card-s", name: "Surface", options: ["Surface", "Elevated"] }],
    variants: cardVariants,
    defaultVariant: { Surface: "Surface" },
    props: [
      { id: "p-card-eye", key: "eyebrow", label: "Eyebrow", type: "text", defaultValue: "01 / ARCHITECTURE" },
      { id: "p-card-t", key: "title", label: "Title", type: "text", defaultValue: "Token-Native Systems" },
      {
        id: "p-card-d",
        key: "description",
        label: "Description",
        type: "text",
        defaultValue:
          "Every surface, radius, and type ramp compiles to live CSS Custom Properties with zero handoff drift.",
      },
      { id: "p-card-slot", key: "footer", label: "Footer Slot", type: "slot", defaultValue: "" },
    ],
  };

  // -------------------------------------------------------------------------
  // 4. MASTER COMPONENT: Metric Tile
  // -------------------------------------------------------------------------
  const metricVariants: Record<string, string> = {};
  for (const style of ["Minimal", "Bordered"] as const) {
    const rootId = `cmp_metric_${style.toLowerCase()}_root`;
    const valId = `cmp_metric_${style.toLowerCase()}_val`;
    const lblId = `cmp_metric_${style.toLowerCase()}_lbl`;

    nodes[rootId] = {
      id: rootId,
      name: `Metric Tile / ${style}`,
      type: "stack",
      parentId: null,
      children: [valId, lblId],
      sizing: { widthMode: "fill", heightMode: "hug" },
      positioning: { mode: "flow" },
      stack: {
        direction: "col",
        gap: "6px",
        paddingTop: "var(--space-6)",
        paddingRight: "var(--space-6)",
        paddingBottom: "var(--space-6)",
        paddingLeft: "var(--space-6)",
        align: "start",
        justify: "start",
        wrap: false,
      },
      styles: {
        background: style === "Bordered" ? "var(--color-surface)" : "transparent",
        borderRadius: "var(--radius-md)",
        borderWidth: style === "Bordered" ? 1 : 0,
        borderColor: "var(--color-border)",
      },
    };
    nodes[valId] = {
      id: valId,
      name: "Metric Value",
      type: "text",
      parentId: rootId,
      children: [],
      boundPropKey: "value",
      sizing: { widthMode: "hug", heightMode: "hug" },
      positioning: { mode: "flow" },
      styles: { color: "var(--color-text)" },
      text: {
        content: "4.8×",
        style: {
          typographyTokenId: "t-h1",
          fontSize: 44,
          openType: { tnum: true },
        },
      },
    };
    nodes[lblId] = {
      id: lblId,
      name: "Metric Label",
      type: "text",
      parentId: rootId,
      children: [],
      boundPropKey: "label",
      sizing: { widthMode: "hug", heightMode: "hug" },
      positioning: { mode: "flow" },
      styles: { color: "var(--color-text-muted)" },
      text: {
        content: "Faster design-to-production velocity",
        style: { typographyTokenId: "t-label" },
      },
    };
    metricVariants[`Style=${style}`] = rootId;
  }
  components["cmp-metric"] = {
    id: "cmp-metric",
    name: "Metric Tile",
    category: "Data",
    description: "Tabular-numeral studio stat tile.",
    variantAxes: [{ id: "ax-met-s", name: "Style", options: ["Minimal", "Bordered"] }],
    variants: metricVariants,
    defaultVariant: { Style: "Bordered" },
    props: [
      { id: "p-met-v", key: "value", label: "Value", type: "text", defaultValue: "4.8×" },
      { id: "p-met-l", key: "label", label: "Label", type: "text", defaultValue: "Faster design-to-production velocity" },
    ],
  };

  // -------------------------------------------------------------------------
  // PAGE 1: HOME (Flagship Agency Landing Page — Strict Auto Layout)
  // -------------------------------------------------------------------------
  nodes["home_root"] = {
    id: "home_root",
    name: "Home Artboard",
    type: "stack",
    parentId: null,
    children: ["home_nav", "home_hero", "home_metrics", "home_capabilities", "home_cta"],
    sizing: { widthMode: "fill", heightMode: "hug", minHeight: 1100 },
    positioning: { mode: "flow" },
    stack: {
      direction: "col",
      gap: "0px",
      paddingTop: "0px",
      paddingRight: "0px",
      paddingBottom: "var(--space-16)",
      paddingLeft: "0px",
      align: "stretch",
      justify: "start",
      wrap: false,
    },
    styles: {
      background: "var(--color-canvas)",
      color: "var(--color-text)",
      overflow: "hidden",
    },
  };

  // Navbar
  nodes["home_nav"] = {
    id: "home_nav",
    name: "Top Navbar",
    type: "stack",
    parentId: "home_root",
    children: ["home_nav_brand", "home_nav_links"],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "sticky", top: 0, zIndex: 20 },
    stack: {
      direction: "row",
      gap: "var(--space-6)",
      paddingTop: "20px",
      paddingRight: "var(--space-12)",
      paddingBottom: "20px",
      paddingLeft: "var(--space-12)",
      align: "center",
      justify: "between",
      wrap: false,
    },
    styles: {
      background: "rgba(255, 255, 255, 0.86)",
      backdropBlur: 14,
      borderWidth: 1,
      borderColor: "var(--color-border)",
    },
  };

  nodes["home_nav_brand"] = {
    id: "home_nav_brand",
    name: "Brand Mark",
    type: "stack",
    parentId: "home_nav",
    children: ["home_logo_svg", "home_logo_text"],
    sizing: { widthMode: "hug", heightMode: "hug" },
    positioning: { mode: "flow" },
    stack: {
      direction: "row",
      gap: "12px",
      paddingTop: "0px",
      paddingRight: "0px",
      paddingBottom: "0px",
      paddingLeft: "0px",
      align: "center",
      justify: "start",
      wrap: false,
    },
    styles: {},
  };

  nodes["home_logo_svg"] = {
    id: "home_logo_svg",
    name: "Studio Emblem",
    type: "vector",
    parentId: "home_nav_brand",
    children: [],
    sizing: { widthMode: "fixed", heightMode: "fixed", width: 28, height: 28 },
    positioning: { mode: "flow" },
    styles: {},
    vector: {
      shapeKind: "star",
      viewBox: { width: 32, height: 32 },
      pathData:
        "M 16 2 L 20.2 11.8 L 30 16 L 20.2 20.2 L 16 30 L 11.8 20.2 L 2 16 L 11.8 11.8 Z",
      fill: "var(--color-accent)",
      stroke: "none",
      strokeWidth: 0,
      sides: 4,
      innerRadius: 0.38,
    },
  };

  nodes["home_logo_text"] = {
    id: "home_logo_text",
    name: "Brand Wordmark",
    type: "text",
    parentId: "home_nav_brand",
    children: [],
    sizing: { widthMode: "hug", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: { color: "var(--color-text)" },
    text: {
      content: "KINETIC",
      style: {
        typographyTokenId: "t-label",
        fontFamily: "Space Grotesk",
        fontSize: 15,
        fontWeight: 700,
        letterSpacing: 0.14,
      },
    },
  };

  nodes["home_nav_links"] = {
    id: "home_nav_links",
    name: "Nav Actions",
    type: "stack",
    parentId: "home_nav",
    children: ["home_nav_work_btn", "home_nav_cta_btn"],
    sizing: { widthMode: "hug", heightMode: "hug" },
    positioning: { mode: "flow" },
    stack: {
      direction: "row",
      gap: "12px",
      paddingTop: "0px",
      paddingRight: "0px",
      paddingBottom: "0px",
      paddingLeft: "0px",
      align: "center",
      justify: "end",
      wrap: false,
    },
    styles: {},
  };

  nodes["home_nav_work_btn"] = {
    id: "home_nav_work_btn",
    name: "Work Link Button",
    type: "instance",
    parentId: "home_nav_links",
    children: [],
    sizing: { widthMode: "hug", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: {},
    instance: {
      componentId: "cmp-button",
      variantSelection: { Variant: "Ghost", Size: "Sm" },
      propOverrides: { label: "Case Studies" },
      nodeOverrides: {},
      slotChildren: {},
    },
    interaction: {
      trigger: "click",
      action: "navigate",
      targetId: "page-work",
      transition: "fade",
    },
  };

  nodes["home_nav_cta_btn"] = {
    id: "home_nav_cta_btn",
    name: "Nav CTA Button",
    type: "instance",
    parentId: "home_nav_links",
    children: [],
    sizing: { widthMode: "hug", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: {},
    instance: {
      componentId: "cmp-button",
      variantSelection: { Variant: "Primary", Size: "Sm" },
      propOverrides: { label: "Start a Sprint" },
      nodeOverrides: {},
      slotChildren: {},
    },
    interaction: {
      trigger: "click",
      action: "scrollTo",
      targetId: "home_cta",
      transition: "fade",
    },
  };

  // Hero Section
  nodes["home_hero"] = {
    id: "home_hero",
    name: "Hero Section",
    type: "stack",
    parentId: "home_root",
    children: [
      "home_hero_badge",
      "home_hero_title",
      "home_hero_sub",
      "home_hero_actions",
      "home_hero_pinned_tag",
    ],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    stack: {
      direction: "col",
      gap: "var(--space-6)",
      paddingTop: "88px",
      paddingRight: "var(--space-12)",
      paddingBottom: "72px",
      paddingLeft: "var(--space-12)",
      align: "center",
      justify: "center",
      wrap: false,
    },
    styles: {
      backgroundGradient:
        "radial-gradient(ellipse 80% 60% at 50% 0%, rgba(79,70,229,0.08), transparent 70%)",
    },
  };

  nodes["home_hero_badge"] = {
    id: "home_hero_badge",
    name: "Hero Eyebrow Badge",
    type: "instance",
    parentId: "home_hero",
    children: [],
    sizing: { widthMode: "hug", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: {},
    instance: {
      componentId: "cmp-badge",
      variantSelection: { Tone: "Accent" },
      propOverrides: { label: "HTML-NATIVE DESIGN STUDIO" },
      nodeOverrides: {},
      slotChildren: {},
    },
  };

  nodes["home_hero_title"] = {
    id: "home_hero_title",
    name: "Hero Headline",
    type: "text",
    parentId: "home_hero",
    children: [],
    sizing: { widthMode: "fill", heightMode: "hug", maxWidth: 920 },
    positioning: { mode: "flow" },
    styles: { color: "var(--color-text)" },
    text: {
      content: "We craft living design systems that ship straight to production.",
      style: {
        typographyTokenId: "t-display",
        textAlign: "center",
      },
    },
  };

  nodes["home_hero_sub"] = {
    id: "home_hero_sub",
    name: "Hero Subcopy",
    type: "text",
    parentId: "home_hero",
    children: [],
    sizing: { widthMode: "fill", heightMode: "hug", maxWidth: 640 },
    positioning: { mode: "flow" },
    styles: { color: "var(--color-text-muted)" },
    text: {
      content:
        "Kinetic partners with ambitious product teams to unify brand typography, responsive Auto Layout architectures, and component libraries in real browser code.",
      style: {
        typographyTokenId: "t-body",
        fontSize: 18,
        textAlign: "center",
      },
    },
  };

  nodes["home_hero_actions"] = {
    id: "home_hero_actions",
    name: "Hero Action Row",
    type: "stack",
    parentId: "home_hero",
    children: ["home_hero_primary", "home_hero_secondary"],
    sizing: { widthMode: "hug", heightMode: "hug" },
    positioning: { mode: "flow" },
    stack: {
      direction: "row",
      gap: "14px",
      paddingTop: "8px",
      paddingRight: "0px",
      paddingBottom: "0px",
      paddingLeft: "0px",
      align: "center",
      justify: "center",
      wrap: true,
    },
    styles: {},
  };

  nodes["home_hero_primary"] = {
    id: "home_hero_primary",
    name: "Hero Primary CTA",
    type: "instance",
    parentId: "home_hero_actions",
    children: [],
    sizing: { widthMode: "hug", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: {},
    instance: {
      componentId: "cmp-button",
      variantSelection: { Variant: "Primary", Size: "Lg" },
      propOverrides: { label: "Explore Case Studies →" },
      nodeOverrides: {},
      slotChildren: {},
    },
    interaction: {
      trigger: "click",
      action: "navigate",
      targetId: "page-work",
      transition: "fade",
    },
  };

  nodes["home_hero_secondary"] = {
    id: "home_hero_secondary",
    name: "Hero Secondary CTA",
    type: "instance",
    parentId: "home_hero_actions",
    children: [],
    sizing: { widthMode: "hug", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: {},
    instance: {
      componentId: "cmp-button",
      variantSelection: { Variant: "Secondary", Size: "Lg" },
      propOverrides: { label: "See Capabilities" },
      nodeOverrides: {},
      slotChildren: {},
    },
    interaction: {
      trigger: "click",
      action: "scrollTo",
      targetId: "home_capabilities",
      transition: "fade",
    },
  };

  // Explicit Absolute-Positioned decorative badge (demonstrates opt-out!)
  nodes["home_hero_pinned_tag"] = {
    id: "home_hero_pinned_tag",
    name: "Floating Availability Pill",
    type: "instance",
    parentId: "home_hero",
    children: [],
    sizing: { widthMode: "hug", heightMode: "hug" },
    positioning: { mode: "absolute", top: 24, right: 48, zIndex: 12 },
    styles: {},
    instance: {
      componentId: "cmp-badge",
      variantSelection: { Tone: "Emerald" },
      propOverrides: { label: "BOOKING Q1 SPRINTS" },
      nodeOverrides: {},
      slotChildren: {},
    },
  };

  // Metrics Strip
  nodes["home_metrics"] = {
    id: "home_metrics",
    name: "Metrics Grid",
    type: "grid",
    parentId: "home_root",
    children: ["home_m1", "home_m2", "home_m3"],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    grid: {
      columns: 3,
      gap: "var(--space-6)",
      paddingTop: "var(--space-4)",
      paddingRight: "var(--space-12)",
      paddingBottom: "var(--space-12)",
      paddingLeft: "var(--space-12)",
      align: "stretch",
    },
    styles: {},
  };

  nodes["home_m1"] = {
    id: "home_m1",
    name: "Metric Velocity",
    type: "instance",
    parentId: "home_metrics",
    children: [],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: {},
    instance: {
      componentId: "cmp-metric",
      variantSelection: { Style: "Bordered" },
      propOverrides: { value: "4.8×", label: "Faster design-to-code handoff" },
      nodeOverrides: {},
      slotChildren: {},
    },
  };

  nodes["home_m2"] = {
    id: "home_m2",
    name: "Metric Systems",
    type: "instance",
    parentId: "home_metrics",
    children: [],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: {},
    instance: {
      componentId: "cmp-metric",
      variantSelection: { Style: "Bordered" },
      propOverrides: { value: "100%", label: "CSS Flexbox & Grid Auto Layout" },
      nodeOverrides: {},
      slotChildren: {},
    },
  };

  nodes["home_m3"] = {
    id: "home_m3",
    name: "Metric Latency",
    type: "instance",
    parentId: "home_metrics",
    children: [],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: {},
    instance: {
      componentId: "cmp-metric",
      variantSelection: { Style: "Bordered" },
      propOverrides: { value: "60fps", label: "Live token & font propagation" },
      nodeOverrides: {},
      slotChildren: {},
    },
  };

  // Capabilities Section (3-col Grid of Feature Cards)
  nodes["home_capabilities"] = {
    id: "home_capabilities",
    name: "Capabilities Section",
    type: "stack",
    parentId: "home_root",
    children: ["home_cap_header", "home_cap_grid"],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    stack: {
      direction: "col",
      gap: "var(--space-8)",
      paddingTop: "var(--space-12)",
      paddingRight: "var(--space-12)",
      paddingBottom: "var(--space-12)",
      paddingLeft: "var(--space-12)",
      align: "stretch",
      justify: "start",
      wrap: false,
    },
    styles: {},
  };

  nodes["home_cap_header"] = {
    id: "home_cap_header",
    name: "Capabilities Header",
    type: "stack",
    parentId: "home_capabilities",
    children: ["home_cap_eyebrow", "home_cap_heading"],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    stack: {
      direction: "col",
      gap: "10px",
      paddingTop: "0px",
      paddingRight: "0px",
      paddingBottom: "0px",
      paddingLeft: "0px",
      align: "start",
      justify: "start",
      wrap: false,
    },
    styles: {},
  };

  nodes["home_cap_eyebrow"] = {
    id: "home_cap_eyebrow",
    name: "Capabilities Eyebrow",
    type: "text",
    parentId: "home_cap_header",
    children: [],
    sizing: { widthMode: "hug", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: { color: "var(--color-accent)" },
    text: {
      content: "STUDIO CAPABILITIES",
      style: { typographyTokenId: "t-mono", textTransform: "uppercase" },
    },
  };

  nodes["home_cap_heading"] = {
    id: "home_cap_heading",
    name: "Capabilities Title",
    type: "text",
    parentId: "home_cap_header",
    children: [],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: { color: "var(--color-text)" },
    text: {
      content: "Engineered for high-craft agency teams",
      style: { typographyTokenId: "t-h1" },
    },
  };

  nodes["home_cap_grid"] = {
    id: "home_cap_grid",
    name: "Capabilities Grid",
    type: "grid",
    parentId: "home_capabilities",
    children: ["home_card_1", "home_card_2", "home_card_3"],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    grid: {
      columns: 3,
      gap: "var(--space-6)",
      paddingTop: "0px",
      paddingRight: "0px",
      paddingBottom: "0px",
      paddingLeft: "0px",
      align: "stretch",
    },
    styles: {},
  };

  nodes["home_card_1"] = {
    id: "home_card_1",
    name: "Card: Token Systems",
    type: "instance",
    parentId: "home_cap_grid",
    children: [],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: {},
    instance: {
      componentId: "cmp-card",
      variantSelection: { Surface: "Surface" },
      propOverrides: {
        eyebrow: "01 / DESIGN TOKENS",
        title: "Live CSS Custom Properties",
        description:
          "Adjust color, spacing, radius, and type scales once in the sidebar and watch every breakpoint and component update instantly.",
      },
      nodeOverrides: {},
      slotChildren: {},
    },
  };

  nodes["home_card_2"] = {
    id: "home_card_2",
    name: "Card: Typography",
    type: "instance",
    parentId: "home_cap_grid",
    children: [],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: {},
    instance: {
      componentId: "cmp-card",
      variantSelection: { Surface: "Elevated" },
      propOverrides: {
        eyebrow: "02 / TYPOGRAPHY LAB",
        title: "Variable Fonts & Hover Swap",
        description:
          "Audition Google Fonts live across your artboards, dial optical size and weight axes, and lock pairings in the Specimen Lab.",
      },
      nodeOverrides: {},
      slotChildren: {},
    },
  };

  nodes["home_card_3"] = {
    id: "home_card_3",
    name: "Card: Vectors & Code",
    type: "instance",
    parentId: "home_cap_grid",
    children: [],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: {},
    instance: {
      componentId: "cmp-card",
      variantSelection: { Surface: "Surface" },
      propOverrides: {
        eyebrow: "03 / VECTORS & EXPORT",
        title: "Inline SVG & Clean TSX",
        description:
          "Author Bézier paths and Boolean marks with token-bound strokes, then export idiomatic React + Tailwind or semantic HTML/CSS.",
      },
      nodeOverrides: {},
      slotChildren: {},
    },
  };

  // CTA Banner
  nodes["home_cta"] = {
    id: "home_cta",
    name: "Footer CTA Banner",
    type: "stack",
    parentId: "home_root",
    children: ["home_cta_box"],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    stack: {
      direction: "col",
      gap: "0px",
      paddingTop: "var(--space-6)",
      paddingRight: "var(--space-12)",
      paddingBottom: "0px",
      paddingLeft: "var(--space-12)",
      align: "stretch",
      justify: "center",
      wrap: false,
    },
    styles: {},
  };

  nodes["home_cta_box"] = {
    id: "home_cta_box",
    name: "CTA Card",
    type: "stack",
    parentId: "home_cta",
    children: ["home_cta_copy", "home_cta_btn"],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    stack: {
      direction: "row",
      gap: "var(--space-8)",
      paddingTop: "var(--space-12)",
      paddingRight: "var(--space-12)",
      paddingBottom: "var(--space-12)",
      paddingLeft: "var(--space-12)",
      align: "center",
      justify: "between",
      wrap: true,
    },
    styles: {
      background: "var(--color-surface)",
      borderRadius: "var(--radius-lg)",
      borderWidth: 1,
      borderColor: "var(--color-border)",
      boxShadow: "var(--shadow-card)",
    },
  };

  nodes["home_cta_copy"] = {
    id: "home_cta_copy",
    name: "CTA Copy Stack",
    type: "stack",
    parentId: "home_cta_box",
    children: ["home_cta_title", "home_cta_desc"],
    sizing: { widthMode: "fill", heightMode: "hug", minWidth: 280 },
    positioning: { mode: "flow" },
    stack: {
      direction: "col",
      gap: "8px",
      paddingTop: "0px",
      paddingRight: "0px",
      paddingBottom: "0px",
      paddingLeft: "0px",
      align: "start",
      justify: "start",
      wrap: false,
    },
    styles: {},
  };

  nodes["home_cta_title"] = {
    id: "home_cta_title",
    name: "CTA Title",
    type: "text",
    parentId: "home_cta_copy",
    children: [],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: { color: "var(--color-text)" },
    text: {
      content: "Ready to replace static mockups with living HTML?",
      style: { typographyTokenId: "t-h2", fontSize: 28 },
    },
  };

  nodes["home_cta_desc"] = {
    id: "home_cta_desc",
    name: "CTA Subtitle",
    type: "text",
    parentId: "home_cta_copy",
    children: [],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: { color: "var(--color-text-muted)" },
    text: {
      content:
        "Share this prototype link with clients for live scroll-through feedback and pinned comments.",
      style: { typographyTokenId: "t-body" },
    },
  };

  nodes["home_cta_btn"] = {
    id: "home_cta_btn",
    name: "CTA Action Button",
    type: "instance",
    parentId: "home_cta_box",
    children: [],
    sizing: { widthMode: "hug", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: {},
    instance: {
      componentId: "cmp-button",
      variantSelection: { Variant: "Primary", Size: "Lg" },
      propOverrides: { label: "View Selected Work" },
      nodeOverrides: {},
      slotChildren: {},
    },
    interaction: {
      trigger: "click",
      action: "navigate",
      targetId: "page-work",
      transition: "fade",
    },
  };

  // -------------------------------------------------------------------------
  // PAGE 2: WORK & CASE STUDIES (Clickable Prototype Target)
  // -------------------------------------------------------------------------
  nodes["work_root"] = {
    id: "work_root",
    name: "Work Artboard",
    type: "stack",
    parentId: null,
    children: ["work_nav", "work_header", "work_grid"],
    sizing: { widthMode: "fill", heightMode: "hug", minHeight: 900 },
    positioning: { mode: "flow" },
    stack: {
      direction: "col",
      gap: "var(--space-8)",
      paddingTop: "0px",
      paddingRight: "0px",
      paddingBottom: "var(--space-16)",
      paddingLeft: "0px",
      align: "stretch",
      justify: "start",
      wrap: false,
    },
    styles: {
      background: "var(--color-canvas)",
      color: "var(--color-text)",
    },
  };

  nodes["work_nav"] = {
    id: "work_nav",
    name: "Work Top Bar",
    type: "stack",
    parentId: "work_root",
    children: ["work_back_btn", "work_badge"],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    stack: {
      direction: "row",
      gap: "16px",
      paddingTop: "20px",
      paddingRight: "var(--space-12)",
      paddingBottom: "20px",
      paddingLeft: "var(--space-12)",
      align: "center",
      justify: "between",
      wrap: false,
    },
    styles: {
      borderWidth: 1,
      borderColor: "var(--color-border)",
    },
  };

  nodes["work_back_btn"] = {
    id: "work_back_btn",
    name: "Back to Home",
    type: "instance",
    parentId: "work_nav",
    children: [],
    sizing: { widthMode: "hug", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: {},
    instance: {
      componentId: "cmp-button",
      variantSelection: { Variant: "Secondary", Size: "Sm" },
      propOverrides: { label: "← Back to Home" },
      nodeOverrides: {},
      slotChildren: {},
    },
    interaction: {
      trigger: "click",
      action: "navigate",
      targetId: "page-home",
      transition: "fade",
    },
  };

  nodes["work_badge"] = {
    id: "work_badge",
    name: "Archive Tag",
    type: "instance",
    parentId: "work_nav",
    children: [],
    sizing: { widthMode: "hug", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: {},
    instance: {
      componentId: "cmp-badge",
      variantSelection: { Tone: "Neutral" },
      propOverrides: { label: "SELECTED ARCHIVE 2025–2026" },
      nodeOverrides: {},
      slotChildren: {},
    },
  };

  nodes["work_header"] = {
    id: "work_header",
    name: "Work Header",
    type: "stack",
    parentId: "work_root",
    children: ["work_title", "work_sub"],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    stack: {
      direction: "col",
      gap: "16px",
      paddingTop: "var(--space-8)",
      paddingRight: "var(--space-12)",
      paddingBottom: "var(--space-4)",
      paddingLeft: "var(--space-12)",
      align: "start",
      justify: "start",
      wrap: false,
    },
    styles: {},
  };

  nodes["work_title"] = {
    id: "work_title",
    name: "Work Headline",
    type: "text",
    parentId: "work_header",
    children: [],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: { color: "var(--color-text)" },
    text: {
      content: "Selected Case Studies",
      style: { typographyTokenId: "t-display", fontSize: 60 },
    },
  };

  nodes["work_sub"] = {
    id: "work_sub",
    name: "Work Subtitle",
    type: "text",
    parentId: "work_header",
    children: [],
    sizing: { widthMode: "fill", heightMode: "hug", maxWidth: 620 },
    positioning: { mode: "flow" },
    styles: { color: "var(--color-text-muted)" },
    text: {
      content:
        "Flagship design systems, web applications, and brand platforms delivered in production HTML & React.",
      style: { typographyTokenId: "t-body", fontSize: 17 },
    },
  };

  nodes["work_grid"] = {
    id: "work_grid",
    name: "Case Studies Grid",
    type: "grid",
    parentId: "work_root",
    children: ["work_case_1", "work_case_2"],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    grid: {
      columns: 2,
      gap: "var(--space-6)",
      paddingTop: "0px",
      paddingRight: "var(--space-12)",
      paddingBottom: "var(--space-8)",
      paddingLeft: "var(--space-12)",
      align: "stretch",
    },
    styles: {},
  };

  nodes["work_case_1"] = {
    id: "work_case_1",
    name: "Case Study: Solis AI",
    type: "instance",
    parentId: "work_grid",
    children: [],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: {},
    instance: {
      componentId: "cmp-card",
      variantSelection: { Surface: "Elevated" },
      propOverrides: {
        eyebrow: "FINTECH / 2026",
        title: "Solis Treasury OS",
        description:
          "Unified 42 financial workflow screens into 18 composable Auto Layout components with full dark-mode token parity.",
      },
      nodeOverrides: {},
      slotChildren: {},
    },
  };

  nodes["work_case_2"] = {
    id: "work_case_2",
    name: "Case Study: Vesper Audio",
    type: "instance",
    parentId: "work_grid",
    children: [],
    sizing: { widthMode: "fill", heightMode: "hug" },
    positioning: { mode: "flow" },
    styles: {},
    instance: {
      componentId: "cmp-card",
      variantSelection: { Surface: "Surface" },
      propOverrides: {
        eyebrow: "HARDWARE & WEB / 2026",
        title: "Vesper Acoustic Lab",
        description:
          "Editorial serif typography paired with interactive WebGL-free product storytelling and responsive spatial grids.",
      },
      nodeOverrides: {},
      slotChildren: {},
    },
  };

  return {
    id,
    name: "Kinetic Studio — Flagship System",
    shareId: "kinetic-studio-demo",
    updatedAt: new Date().toISOString(),
    tokens: createDefaultTokens(),
    components,
    pages: [
      {
        id: "page-home",
        name: "Home",
        slug: "/",
        rootNodeId: "home_root",
        breakpointOverrides: {
          tablet: {
            home_nav: { stack: { paddingLeft: "var(--space-6)", paddingRight: "var(--space-6)" } },
            home_hero: { stack: { paddingTop: "64px", paddingLeft: "var(--space-6)", paddingRight: "var(--space-6)" } },
            home_hero_title: { text: { style: { fontSize: 52 } } },
            home_hero_pinned_tag: { positioning: { top: 16, right: 24 } },
            home_metrics: { grid: { columns: 3, paddingLeft: "var(--space-6)", paddingRight: "var(--space-6)" } },
            home_capabilities: { stack: { paddingLeft: "var(--space-6)", paddingRight: "var(--space-6)" } },
            home_cap_grid: { grid: { columns: 2 } },
            home_cta: { stack: { paddingLeft: "var(--space-6)", paddingRight: "var(--space-6)" } },
            home_cta_box: { stack: { paddingTop: "var(--space-8)", paddingBottom: "var(--space-8)", paddingLeft: "var(--space-8)", paddingRight: "var(--space-8)" } },
          },
          mobile: {
            home_hero: { stack: { paddingTop: "48px", paddingBottom: "48px", paddingLeft: "var(--space-4)", paddingRight: "var(--space-4)" } },
            home_hero_title: { text: { style: { fontSize: 38 } } },
            home_hero_sub: { text: { style: { fontSize: 15 } } },
            home_hero_pinned_tag: { hidden: true },
            home_metrics: { grid: { columns: 1, paddingLeft: "var(--space-4)", paddingRight: "var(--space-4)" } },
            home_capabilities: { stack: { paddingLeft: "var(--space-4)", paddingRight: "var(--space-4)" } },
            home_cap_grid: { grid: { columns: 1 } },
            home_cta: { stack: { paddingLeft: "var(--space-4)", paddingRight: "var(--space-4)" } },
          },
        },
      },
      {
        id: "page-work",
        name: "Case Studies",
        slug: "/work",
        rootNodeId: "work_root",
        breakpointOverrides: {
          tablet: {
            work_nav: { stack: { paddingLeft: "var(--space-6)", paddingRight: "var(--space-6)" } },
            work_header: { stack: { paddingLeft: "var(--space-6)", paddingRight: "var(--space-6)" } },
            work_grid: { grid: { columns: 2, paddingLeft: "var(--space-6)", paddingRight: "var(--space-6)" } },
          },
          mobile: {
            work_title: { text: { style: { fontSize: 40 } } },
            work_grid: { grid: { columns: 1, paddingLeft: "var(--space-4)", paddingRight: "var(--space-4)" } },
          },
        },
      },
    ],
    nodes,
    comments: [
      {
        id: "cmt-1",
        pageId: "page-home",
        breakpoint: "desktop",
        anchorNodeId: "home_hero_title",
        x: 720,
        y: 195,
        resolved: false,
        createdAt: new Date(Date.now() - 3600 * 1000 * 5).toISOString(),
        messages: [
          {
            id: "msg-1",
            author: "Elena (Creative Dir)",
            text: "Love Instrument Serif here — can we audition Playfair Display italic via the live Font Explorer before client review?",
            createdAt: new Date(Date.now() - 3600 * 1000 * 5).toISOString(),
          },
          {
            id: "msg-2",
            author: "Marcus (Design Lead)",
            text: "On it — also checking tighter tracking (-0.03em) at Tablet 834.",
            createdAt: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
          },
        ],
      },
      {
        id: "cmt-2",
        pageId: "page-home",
        breakpoint: "desktop",
        anchorNodeId: "home_cap_grid",
        x: 980,
        y: 780,
        resolved: true,
        createdAt: new Date(Date.now() - 3600 * 1000 * 12).toISOString(),
        messages: [
          {
            id: "msg-3",
            author: "Sora (Client)",
            text: "The elevated middle card really helps guide the eye. Approved!",
            createdAt: new Date(Date.now() - 3600 * 1000 * 12).toISOString(),
          },
        ],
      },
    ],
    explorations: [],
    chatHistory: [
      {
        id: "chat-welcome",
        role: "assistant",
        content:
          "Welcome to Atelier. Your Kinetic Studio design system (10 color tokens, 6 type styles, 4 multi-variant components) is loaded. Ask me to build a new component, generate a page section, or iterate on your selection — I'll always lay out **3 distinct variations side-by-side** on the canvas so you can pick a winner.",
        createdAt: new Date().toISOString(),
        provider: "studio",
      },
    ],
  };
}

export function createBlankProject(name = "Untitled Studio Project"): DesignDocument {
  const id = `proj-${Math.random().toString(36).slice(2, 9)}`;
  const shareId = `share-${Math.random().toString(36).slice(2, 10)}`;
  const rootId = "blank_home_root";
  const headingId = "blank_heading";

  const nodes: Record<string, SceneNode> = {
    [rootId]: {
      id: rootId,
      name: "Home Artboard",
      type: "stack",
      parentId: null,
      children: [headingId],
      sizing: { widthMode: "fill", heightMode: "hug", minHeight: 860 },
      positioning: { mode: "flow" },
      stack: {
        direction: "col",
        gap: "var(--space-6)",
        paddingTop: "var(--space-16)",
        paddingRight: "var(--space-12)",
        paddingBottom: "var(--space-16)",
        paddingLeft: "var(--space-12)",
        align: "start",
        justify: "start",
        wrap: false,
      },
      styles: {
        background: "var(--color-canvas)",
        color: "var(--color-text)",
      },
    },
    [headingId]: {
      id: headingId,
      name: "Starter Heading",
      type: "text",
      parentId: rootId,
      children: [],
      sizing: { widthMode: "fill", heightMode: "hug" },
      positioning: { mode: "flow" },
      styles: { color: "var(--color-text)" },
      text: {
        content: "Start designing or prompt the AI on the left.",
        style: { typographyTokenId: "t-display", fontSize: 52 },
      },
    },
  };

  return {
    id,
    name,
    shareId,
    updatedAt: new Date().toISOString(),
    tokens: createDefaultTokens(),
    components: {},
    pages: [
      {
        id: "page-home",
        name: "Home",
        slug: "/",
        rootNodeId: rootId,
        breakpointOverrides: { tablet: {}, mobile: {} },
      },
    ],
    nodes,
    comments: [],
    explorations: [],
    chatHistory: [
      {
        id: "chat-init",
        role: "assistant",
        content:
          "Blank Auto Layout canvas ready with starter design tokens. Ask me to generate your first component or page section — I'll create 3 variations side-by-side.",
        createdAt: new Date().toISOString(),
        provider: "studio",
      },
    ],
  };
}
