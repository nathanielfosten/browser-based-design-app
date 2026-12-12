import JSZip from "jszip";
import type {
  ComponentDefinition,
  DesignDocument,
  DesignTokens,
  NodeOverride,
  PageDefinition,
  SceneNode,
  StyleProps,
} from "@/types/document";
import {
  compileInteractiveStateCss,
  compileTokensToCssVariables,
  resolveTextStyle,
} from "@/lib/css-compiler";
import {
  getComponentVariantRootId,
  resolveMasterNodeForInstance,
} from "@/lib/component-resolver";

export type ExportScope = "selection" | "page" | "component";

// ---------------------------------------------------------------------------
// Naming & Sanitizers
// ---------------------------------------------------------------------------

function toPascalCase(input: string, fallback = "StudioComponent"): string {
  const cleaned = input
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
  if (!cleaned) return fallback;
  return /^\d/.test(cleaned) ? `S${cleaned}` : cleaned;
}

function toKebabCase(input: string, fallback = "layer"): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || fallback;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeJsxText(text: string): string {
  return text.replace(/\{/g, "&#123;").replace(/\}/g, "&#125;");
}

// ---------------------------------------------------------------------------
// 1. tokens.css (CSS Custom Properties + Typography Utility Classes)
// ---------------------------------------------------------------------------

export function generateTokensCss(doc: DesignDocument): string {
  const rootVars = compileTokensToCssVariables(doc.tokens, ":root");

  const typoClasses = doc.tokens.typography
    .map((t) => {
      const cls = `.type-${toKebabCase(t.id.replace(/^t-/, ""), t.role)}`;
      const lines = [
        `  font-family: "${t.fontFamily}", sans-serif;`,
        `  font-size: ${t.fontSize}px;`,
        `  font-weight: ${t.fontWeight};`,
        `  line-height: ${t.lineHeight};`,
        `  letter-spacing: ${t.letterSpacing}em;`,
      ];
      if (t.openType?.tnum) {
        lines.push(`  font-feature-settings: "tnum" 1;`);
      }
      return `${cls} {\n${lines.join("\n")}\n}`;
    })
    .join("\n\n");

  return [
    `/* Design Tokens — ${doc.name} */`,
    `/* Generated ${new Date().toISOString()} */`,
    "",
    rootVars,
    "",
    "/* Typography Roles */",
    typoClasses,
    "",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// 2. tokens.json (W3C Design Tokens Community Group Format)
// ---------------------------------------------------------------------------

export function generateW3cTokensJson(doc: DesignDocument): string {
  const colorGroup: Record<string, unknown> = {};
  for (const c of doc.tokens.colors) {
    colorGroup[toKebabCase(c.name, c.id)] = {
      $value: c.value,
      $type: "color",
      $description: `CSS Variable: ${c.cssVar} (${c.group})`,
    };
  }

  const typographyGroup: Record<string, unknown> = {};
  for (const t of doc.tokens.typography) {
    typographyGroup[toKebabCase(t.name, t.id)] = {
      $type: "typography",
      $value: {
        fontFamily: [t.fontFamily, "sans-serif"],
        fontSize: `${t.fontSize}px`,
        fontWeight: t.fontWeight,
        lineHeight: t.lineHeight,
        letterSpacing: `${t.letterSpacing}em`,
      },
      $description: `Role: ${t.role}`,
    };
  }

  const spacingGroup: Record<string, unknown> = {};
  for (const s of doc.tokens.spacing) {
    spacingGroup[toKebabCase(s.name, s.id)] = {
      $value: s.value,
      $type: "dimension",
      $description: `CSS Variable: ${s.cssVar}`,
    };
  }

  const radiusGroup: Record<string, unknown> = {};
  for (const r of doc.tokens.radii) {
    radiusGroup[toKebabCase(r.name, r.id)] = {
      $value: r.value,
      $type: "dimension",
      $description: `CSS Variable: ${r.cssVar}`,
    };
  }

  const shadowGroup: Record<string, unknown> = {};
  for (const sh of doc.tokens.shadows) {
    shadowGroup[toKebabCase(sh.name, sh.id)] = {
      $value: sh.value,
      $type: "shadow",
      $description: `CSS Variable: ${sh.cssVar}`,
    };
  }

  const payload = {
    $schema: "https://tr.designtokens.org/format/",
    $description: `W3C Design Tokens exported from Design Studio (${doc.name})`,
    color: colorGroup,
    typography: typographyGroup,
    spacing: spacingGroup,
    radius: radiusGroup,
    shadow: shadowGroup,
  };

  return JSON.stringify(payload, null, 2) + "\n";
}

// ---------------------------------------------------------------------------
// Tailwind Class Compiler Helpers
// ---------------------------------------------------------------------------

function twArbitrary(val: string): string {
  return val.trim().replace(/\s+/g, "_");
}

function alignToTw(align: "start" | "center" | "end" | "stretch" | "baseline"): string {
  switch (align) {
    case "center":
      return "items-center";
    case "end":
      return "items-end";
    case "stretch":
      return "items-stretch";
    case "baseline":
      return "items-baseline";
    default:
      return "items-start";
  }
}

function justifyToTw(justify: "start" | "center" | "end" | "between" | "around"): string {
  switch (justify) {
    case "center":
      return "justify-center";
    case "end":
      return "justify-end";
    case "between":
      return "justify-between";
    case "around":
      return "justify-around";
    default:
      return "justify-start";
  }
}

function paddingToTw(
  pt: string,
  pr: string,
  pb: string,
  pl: string,
  prefix = ""
): string[] {
  const zero = (v: string) => !v || v === "0" || v === "0px";
  if (zero(pt) && zero(pr) && zero(pb) && zero(pl)) return [];
  if (pt === pr && pr === pb && pb === pl) {
    return [`${prefix}p-[${twArbitrary(pt)}]`];
  }
  const out: string[] = [];
  if (pt === pb && !zero(pt)) {
    out.push(`${prefix}py-[${twArbitrary(pt)}]`);
  } else {
    if (!zero(pt)) out.push(`${prefix}pt-[${twArbitrary(pt)}]`);
    if (!zero(pb)) out.push(`${prefix}pb-[${twArbitrary(pb)}]`);
  }
  if (pr === pl && !zero(pr)) {
    out.push(`${prefix}px-[${twArbitrary(pr)}]`);
  } else {
    if (!zero(pr)) out.push(`${prefix}pr-[${twArbitrary(pr)}]`);
    if (!zero(pl)) out.push(`${prefix}pl-[${twArbitrary(pl)}]`);
  }
  return out;
}

function stylesToTailwind(styles: Partial<StyleProps>, prefix = ""): string[] {
  const cls: string[] = [];
  if (styles.backgroundGradient) {
    cls.push(`${prefix}[background:${twArbitrary(styles.backgroundGradient)}]`);
  } else if (styles.background) {
    cls.push(`${prefix}bg-[${twArbitrary(styles.background)}]`);
  }
  if (styles.color) cls.push(`${prefix}text-[${twArbitrary(styles.color)}]`);
  if (styles.opacity !== undefined) cls.push(`${prefix}opacity-[${styles.opacity}]`);
  if (styles.borderRadius) cls.push(`${prefix}rounded-[${twArbitrary(styles.borderRadius)}]`);
  if (styles.borderWidth && styles.borderWidth > 0) {
    cls.push(styles.borderWidth === 1 ? `${prefix}border` : `${prefix}border-[${styles.borderWidth}px]`);
    if (styles.borderColor) {
      cls.push(`${prefix}border-[${twArbitrary(styles.borderColor)}]`);
    }
    if (styles.borderStyle && styles.borderStyle !== "solid") {
      cls.push(`${prefix}border-${styles.borderStyle}`);
    }
  }
  if (styles.boxShadow) cls.push(`${prefix}shadow-[${twArbitrary(styles.boxShadow)}]`);
  if (styles.backdropBlur && styles.backdropBlur > 0) {
    cls.push(`${prefix}backdrop-blur-[${styles.backdropBlur}px]`);
  }
  if (styles.overflow && styles.overflow !== "visible") {
    cls.push(`${prefix}overflow-${styles.overflow}`);
  }
  if (styles.cursor) cls.push(`${prefix}cursor-${styles.cursor}`);
  return cls;
}

function overrideToResponsiveTailwind(
  override: NodeOverride | undefined,
  bpPrefix: string
): string[] {
  if (!override) return [];
  const cls: string[] = [];
  if (override.hidden === true) cls.push(`${bpPrefix}hidden`);
  if (override.stack) {
    if (override.stack.direction) {
      cls.push(override.stack.direction === "row" ? `${bpPrefix}flex-row` : `${bpPrefix}flex-col`);
    }
    if (override.stack.gap) {
      cls.push(`${bpPrefix}gap-[${twArbitrary(override.stack.gap)}]`);
    }
    if (override.stack.align) cls.push(`${bpPrefix}${alignToTw(override.stack.align)}`);
    if (override.stack.justify) cls.push(`${bpPrefix}${justifyToTw(override.stack.justify)}`);
    if (
      override.stack.paddingTop ||
      override.stack.paddingRight ||
      override.stack.paddingBottom ||
      override.stack.paddingLeft
    ) {
      cls.push(
        ...paddingToTw(
          override.stack.paddingTop ?? "0px",
          override.stack.paddingRight ?? "0px",
          override.stack.paddingBottom ?? "0px",
          override.stack.paddingLeft ?? "0px",
          bpPrefix
        )
      );
    }
  }
  if (override.grid) {
    if (override.grid.columns !== undefined) {
      cls.push(`${bpPrefix}grid-cols-${Math.max(1, override.grid.columns)}`);
    }
    if (override.grid.gap) {
      cls.push(`${bpPrefix}gap-[${twArbitrary(override.grid.gap)}]`);
    }
  }
  if (override.text?.style?.fontSize) {
    cls.push(`${bpPrefix}text-[${override.text.style.fontSize}px]`);
  }
  if (override.styles) {
    cls.push(...stylesToTailwind(override.styles, bpPrefix));
  }
  return cls;
}

function compileNodeTailwindClasses(
  node: SceneNode,
  tokens: DesignTokens,
  parentDirection: "row" | "col" | "grid" | null,
  page?: PageDefinition
): string {
  const cls: string[] = [];

  if (node.hidden) cls.push("hidden");

  // Positioning
  if (node.positioning.mode === "absolute") {
    cls.push("absolute");
    if (node.positioning.top != null) cls.push(`top-[${node.positioning.top}px]`);
    if (node.positioning.right != null) cls.push(`right-[${node.positioning.right}px]`);
    if (node.positioning.bottom != null) cls.push(`bottom-[${node.positioning.bottom}px]`);
    if (node.positioning.left != null) cls.push(`left-[${node.positioning.left}px]`);
    if (node.positioning.zIndex != null) cls.push(`z-[${node.positioning.zIndex}]`);
  } else if (node.positioning.mode === "sticky") {
    cls.push("sticky");
    if (node.positioning.top != null) cls.push(`top-[${node.positioning.top}px]`);
    cls.push(`z-[${node.positioning.zIndex ?? 20}]`);
  } else {
    cls.push("relative");
  }

  // Sizing
  const { sizing } = node;
  if (sizing.widthMode === "fixed" && sizing.width !== undefined) {
    cls.push(`w-[${sizing.width}px]`);
    if (parentDirection === "row") cls.push("shrink-0");
  } else if (sizing.widthMode === "fill") {
    cls.push(parentDirection === "row" ? "flex-1 min-w-0" : "w-full");
  } else {
    cls.push("w-fit");
  }

  if (sizing.heightMode === "fixed" && sizing.height !== undefined) {
    cls.push(`h-[${sizing.height}px]`);
  } else if (sizing.heightMode === "fill") {
    cls.push(
      parentDirection === "col"
        ? "flex-1 min-h-0"
        : parentDirection === "row"
          ? "self-stretch h-auto"
          : "h-full"
    );
  }
  if (node.fx) {
    cls.push("overflow-hidden");
  }
  if (sizing.maxWidth !== undefined) cls.push(`max-w-[${sizing.maxWidth}px]`);
  if (sizing.minHeight !== undefined) cls.push(`min-h-[${sizing.minHeight}px]`);

  // Auto Layout Container
  if (node.type === "stack" && node.stack) {
    cls.push("flex", node.stack.direction === "row" ? "flex-row" : "flex-col");
    if (node.stack.gap && node.stack.gap !== "0px") {
      cls.push(`gap-[${twArbitrary(node.stack.gap)}]`);
    }
    cls.push(alignToTw(node.stack.align), justifyToTw(node.stack.justify));
    if (node.stack.wrap) cls.push("flex-wrap");
    cls.push(
      ...paddingToTw(
        node.stack.paddingTop,
        node.stack.paddingRight,
        node.stack.paddingBottom,
        node.stack.paddingLeft
      )
    );
  } else if (node.type === "grid" && node.grid) {
    cls.push("grid", `grid-cols-${Math.max(1, node.grid.columns)}`);
    if (node.grid.gap && node.grid.gap !== "0px") {
      cls.push(`gap-[${twArbitrary(node.grid.gap)}]`);
    }
    cls.push(alignToTw(node.grid.align));
    cls.push(
      ...paddingToTw(
        node.grid.paddingTop,
        node.grid.paddingRight,
        node.grid.paddingBottom,
        node.grid.paddingLeft
      )
    );
  }

  // Visual styles & interactive state styles (including group-hover support!)
  cls.push(...stylesToTailwind(node.styles));
  if (node.stateStyles?.hover) {
    if (node.type === "stack" || node.type === "grid") {
      cls.push("group");
    }
    cls.push(
      "transition-colors",
      ...stylesToTailwind(node.stateStyles.hover, "hover:"),
      ...(node.hoverTrigger !== "self"
        ? stylesToTailwind(node.stateStyles.hover, "group-hover:")
        : [])
    );
  }
  if (node.stateStyles?.active) {
    cls.push(...stylesToTailwind(node.stateStyles.active, "active:"));
  }
  if (node.stateStyles?.focus) {
    cls.push(...stylesToTailwind(node.stateStyles.focus, "focus:"));
  }

  // Typography
  if (node.type === "text" && node.text) {
    const t = resolveTextStyle(node.text.style, tokens);
    cls.push(`font-['${twArbitrary(t.fontFamily)}',sans-serif]`);
    cls.push(`text-[${t.fontSize}px]`);
    cls.push(`font-[${t.fontWeight}]`);
    cls.push(`leading-[${t.lineHeight}]`);
    if (t.letterSpacing !== 0) cls.push(`tracking-[${t.letterSpacing}em]`);
    if (t.textAlign && t.textAlign !== "left") cls.push(`text-${t.textAlign}`);
    if (t.textTransform === "uppercase") cls.push("uppercase");
    if (t.textTransform === "lowercase") cls.push("lowercase");
    if (t.textTransform === "capitalize") cls.push("capitalize");
    if (t.italic) cls.push("italic");
  }

  // Responsive cascading overrides (Tablet <= 834px -> max-lg:, Mobile <= 390px -> max-sm:)
  if (page) {
    cls.push(
      ...overrideToResponsiveTailwind(page.breakpointOverrides.tablet[node.id], "max-lg:")
    );
    cls.push(
      ...overrideToResponsiveTailwind(page.breakpointOverrides.mobile[node.id], "max-sm:")
    );
  }

  return Array.from(new Set(cls)).join(" ");
}

function pickSemanticTag(node: SceneNode): string {
  const n = node.name.toLowerCase();
  if (node.type === "text") {
    const size = node.text?.style.fontSize ?? 16;
    if (node.text?.style.typographyTokenId === "t-display" || size >= 48) return "h1";
    if (node.text?.style.typographyTokenId === "t-h1" || size >= 30) return "h2";
    if (node.text?.style.typographyTokenId === "t-h2" || size >= 20) return "h3";
    if (node.text?.style.typographyTokenId === "t-mono" || node.text?.style.typographyTokenId === "t-label") {
      return "span";
    }
    return "p";
  }
  if (n.includes("nav")) return "nav";
  if (n.includes("header")) return "header";
  if (n.includes("footer")) return "footer";
  if (n.includes("button") || node.styles.cursor === "pointer") return "button";
  if (n.includes("hero") || n.includes("section") || n.includes("pricing")) return "section";
  if (n.includes("card") || n.includes("tier")) return "article";
  return "div";
}

function renderNodeToTsx(
  doc: DesignDocument,
  nodeId: string,
  depth: number,
  parentDirection: "row" | "col" | "grid" | null,
  page: PageDefinition | undefined,
  usedComponents: Set<string>
): string {
  const node = doc.nodes[nodeId];
  if (!node) return "";
  const indent = "  ".repeat(depth);

  // Component Instance -> clean JSX composition!
  if (node.type === "instance" && node.instance) {
    const comp = doc.components[node.instance.componentId];
    if (comp) {
      const compName = toPascalCase(comp.name, "StudioComponent");
      usedComponents.add(comp.id);
      const attrs: string[] = [];
      for (const [k, v] of Object.entries(node.instance.variantSelection)) {
        attrs.push(`${toKebabCase(k).replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())}="${v}"`);
      }
      for (const [k, v] of Object.entries(node.instance.propOverrides)) {
        if (typeof v === "boolean") {
          attrs.push(`${k}={${v}}`);
        } else {
          attrs.push(`${k}="${escapeHtml(v)}"`);
        }
      }
      const attrStr = attrs.length > 0 ? " " + attrs.join(" ") : "";
      const slotNodeIds = Object.values(node.instance.slotChildren).flat();
      if (slotNodeIds.length > 0) {
        const slotJsx = slotNodeIds
          .map((cid) => renderNodeToTsx(doc, cid, depth + 1, "col", page, usedComponents))
          .filter(Boolean)
          .join("\n");
        return `${indent}<${compName}${attrStr}>\n${slotJsx}\n${indent}</${compName}>`;
      }
      return `${indent}<${compName}${attrStr} />`;
    }
  }

  const className = compileNodeTailwindClasses(node, doc.tokens, parentDirection, page);

  // Vector -> Inline SVG
  if (node.type === "vector" && node.vector) {
    const v = node.vector;
    const vb = `0 0 ${v.viewBox.width} ${v.viewBox.height}`;
    const inner = v.rawSvgInner
      ? v.rawSvgInner
      : `<path d="${v.pathData}" fill="${v.fill}" stroke="${v.stroke}" strokeWidth={${v.strokeWidth}} strokeLinecap="${v.strokeLinecap ?? "round"}" strokeLinejoin="${v.strokeLinejoin ?? "round"}" />`;
    return `${indent}<svg viewBox="${vb}" className="${className}" aria-label="${escapeHtml(node.name)}">\n${indent}  ${inner}\n${indent}</svg>`;
  }

  // Image
  if (node.type === "image" && node.image) {
    return `${indent}<img src="${escapeHtml(node.image.src)}" alt="${escapeHtml(node.image.alt)}" className="${className} object-${node.image.objectFit}" />`;
  }

  // Slot
  if (node.type === "slot") {
    return `${indent}<div className="${className}">{children}</div>`;
  }

  // Text
  if (node.type === "text" && node.text) {
    const tag = pickSemanticTag(node);
    const content = node.boundPropKey
      ? `{${node.boundPropKey}}`
      : escapeJsxText(node.text.content);
    return `${indent}<${tag} className="${className}">${content}</${tag}>`;
  }

  // Container (Stack / Grid)
  const tag = pickSemanticTag(node);
  const nextDir =
    node.type === "grid"
      ? "grid"
      : node.stack?.direction === "row"
        ? "row"
        : "col";

  const extraAttrs = tag === "button" ? ` type="button"` : "";
  if (node.children.length === 0) {
    return `${indent}<${tag}${extraAttrs} className="${className}" />`;
  }

  const childrenJsx = node.children
    .map((cid) => renderNodeToTsx(doc, cid, depth + 1, nextDir, page, usedComponents))
    .filter(Boolean)
    .join("\n");

  return `${indent}<${tag}${extraAttrs} className="${className}">\n${childrenJsx}\n${indent}</${tag}>`;
}

// ---------------------------------------------------------------------------
// 3. React + Tailwind Exporter
// ---------------------------------------------------------------------------

export function generateReactTailwind(
  doc: DesignDocument,
  scope: ExportScope,
  targetId?: string
): string {
  const usedComponents = new Set<string>();
  let rootNodeId: string | null = null;
  let componentName = "StudioView";
  let page: PageDefinition | undefined;
  let componentDef: ComponentDefinition | undefined;

  if (scope === "component") {
    componentDef = (targetId ? doc.components[targetId] : undefined) ?? Object.values(doc.components)[0];
    if (componentDef) {
      componentName = toPascalCase(componentDef.name, "StudioComponent");
      rootNodeId = getComponentVariantRootId(componentDef, componentDef.defaultVariant);
    }
  } else if (scope === "selection" && targetId && doc.nodes[targetId]) {
    rootNodeId = targetId;
    componentName = toPascalCase(doc.nodes[targetId].name, "SelectedLayer");
    page = doc.pages.find((p) => {
      let cur: SceneNode | undefined = doc.nodes[targetId];
      while (cur?.parentId) cur = doc.nodes[cur.parentId];
      return cur?.id === p.rootNodeId;
    });
  } else {
    page = doc.pages.find((p) => p.id === targetId) ?? doc.pages[0];
    if (page) {
      rootNodeId = page.rootNodeId;
      componentName = `${toPascalCase(page.name, "Home")}Page`;
    }
  }

  if (!rootNodeId || !doc.nodes[rootNodeId]) {
    return `// No layer selected for export.\nexport function ${componentName}() {\n  return null;\n}\n`;
  }

  const bodyJsx = renderNodeToTsx(doc, rootNodeId, 2, null, page, usedComponents);

  const importLines: string[] = [`import React from "react";`];
  for (const cid of usedComponents) {
    const c = doc.components[cid];
    if (c && cid !== componentDef?.id) {
      const name = toPascalCase(c.name);
      importLines.push(`import { ${name} } from "./components/${name}";`);
    }
  }

  // Typed props interface
  const propFields: string[] = [];
  const defaultParams: string[] = [];
  if (componentDef) {
    for (const axis of componentDef.variantAxes) {
      const key = toKebabCase(axis.name).replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
      const union = axis.options.map((o) => `"${o}"`).join(" | ");
      propFields.push(`  ${key}?: ${union};`);
      defaultParams.push(`  ${key} = "${componentDef.defaultVariant[axis.name] ?? axis.options[0]}"`);
    }
    for (const prop of componentDef.props) {
      if (prop.type === "slot") {
        propFields.push(`  children?: React.ReactNode;`);
        defaultParams.push(`  children`);
      } else if (prop.type === "boolean") {
        propFields.push(`  ${prop.key}?: boolean;`);
        defaultParams.push(`  ${prop.key} = ${Boolean(prop.defaultValue)}`);
      } else {
        propFields.push(`  ${prop.key}?: string;`);
        defaultParams.push(`  ${prop.key} = ${JSON.stringify(String(prop.defaultValue))}`);
      }
    }
  } else {
    propFields.push(`  className?: string;`);
  }

  const propsInterface = `export interface ${componentName}Props {\n${propFields.join("\n")}\n}`;
  const sig =
    defaultParams.length > 0
      ? `export function ${componentName}({\n${defaultParams.join(",\n")},\n}: ${componentName}Props)`
      : `export function ${componentName}(_props: ${componentName}Props)`;

  return [
    ...importLines,
    "",
    propsInterface,
    "",
    `${sig} {`,
    `  return (`,
    bodyJsx,
    `  );`,
    `}`,
    "",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// 4. Semantic HTML5 + Clean CSS Exporter (with @media Breakpoints & States)
// ---------------------------------------------------------------------------

function nodeStylesToCssRule(
  node: SceneNode,
  tokens: DesignTokens,
  parentDirection: "row" | "col" | "grid" | null
): string[] {
  const decls: string[] = ["box-sizing: border-box"];
  if (node.hidden) {
    decls.push("display: none");
    return decls;
  }

  if (node.positioning.mode === "absolute") {
    decls.push("position: absolute");
    if (node.positioning.top != null) decls.push(`top: ${node.positioning.top}px`);
    if (node.positioning.right != null) decls.push(`right: ${node.positioning.right}px`);
    if (node.positioning.bottom != null) decls.push(`bottom: ${node.positioning.bottom}px`);
    if (node.positioning.left != null) decls.push(`left: ${node.positioning.left}px`);
    decls.push(`z-index: ${node.positioning.zIndex ?? 10}`);
  } else if (node.positioning.mode === "sticky") {
    decls.push("position: sticky");
    if (node.positioning.top != null) decls.push(`top: ${node.positioning.top}px`);
    decls.push(`z-index: ${node.positioning.zIndex ?? 20}`);
  } else {
    decls.push("position: relative");
  }

  // Sizing
  if (node.sizing.widthMode === "fixed" && node.sizing.width !== undefined) {
    decls.push(`width: ${node.sizing.width}px`);
  } else if (node.sizing.widthMode === "fill") {
    decls.push(parentDirection === "row" ? "flex: 1 1 0%; min-width: 0" : "width: 100%");
  } else {
    decls.push("width: fit-content");
  }
  if (node.sizing.heightMode === "fixed" && node.sizing.height !== undefined) {
    decls.push(`height: ${node.sizing.height}px`);
  } else if (node.sizing.heightMode === "fill") {
    decls.push(parentDirection === "col" ? "flex: 1 1 0%" : "height: 100%");
  }
  if (node.sizing.maxWidth !== undefined) decls.push(`max-width: ${node.sizing.maxWidth}px`);
  if (node.sizing.minHeight !== undefined) decls.push(`min-height: ${node.sizing.minHeight}px`);

  // Layout
  if (node.type === "stack" && node.stack) {
    const alignMap = {
      start: "flex-start",
      center: "center",
      end: "flex-end",
      stretch: "stretch",
      baseline: "baseline",
    };
    const justifyMap = {
      start: "flex-start",
      center: "center",
      end: "flex-end",
      between: "space-between",
      around: "space-around",
    };
    decls.push("display: flex");
    decls.push(`flex-direction: ${node.stack.direction === "row" ? "row" : "column"}`);
    if (node.stack.gap) decls.push(`gap: ${node.stack.gap}`);
    decls.push(
      `padding: ${node.stack.paddingTop} ${node.stack.paddingRight} ${node.stack.paddingBottom} ${node.stack.paddingLeft}`
    );
    decls.push(`align-items: ${alignMap[node.stack.align]}`);
    decls.push(`justify-content: ${justifyMap[node.stack.justify]}`);
    if (node.stack.wrap) decls.push("flex-wrap: wrap");
  } else if (node.type === "grid" && node.grid) {
    decls.push("display: grid");
    decls.push(`grid-template-columns: repeat(${Math.max(1, node.grid.columns)}, minmax(0, 1fr))`);
    decls.push(`gap: ${node.grid.rowGap ?? node.grid.gap} ${node.grid.gap}`);
    decls.push(
      `padding: ${node.grid.paddingTop} ${node.grid.paddingRight} ${node.grid.paddingBottom} ${node.grid.paddingLeft}`
    );
  }

  // Styles
  const st = node.styles;
  if (st.backgroundGradient) decls.push(`background: ${st.backgroundGradient}`);
  else if (st.background) decls.push(`background-color: ${st.background}`);
  if (st.color) decls.push(`color: ${st.color}`);
  if (st.opacity !== undefined) decls.push(`opacity: ${st.opacity}`);
  if (st.borderRadius) decls.push(`border-radius: ${st.borderRadius}`);
  if (st.borderWidth && st.borderWidth > 0) {
    decls.push(`border: ${st.borderWidth}px ${st.borderStyle ?? "solid"} ${st.borderColor ?? "rgba(255,255,255,0.12)"}`);
  }
  if (st.boxShadow) decls.push(`box-shadow: ${st.boxShadow}`);
  if (st.backdropBlur) decls.push(`backdrop-filter: blur(${st.backdropBlur}px)`);
  if (st.overflow) decls.push(`overflow: ${st.overflow}`);
  if (st.cursor) decls.push(`cursor: ${st.cursor}`);

  // Text
  if (node.type === "text" && node.text) {
    const t = resolveTextStyle(node.text.style, tokens);
    decls.push(`font-family: "${t.fontFamily}", sans-serif`);
    decls.push(`font-size: ${t.fontSize}px`);
    decls.push(`font-weight: ${t.fontWeight}`);
    decls.push(`line-height: ${t.lineHeight}`);
    if (t.letterSpacing) decls.push(`letter-spacing: ${t.letterSpacing}em`);
    if (t.textAlign) decls.push(`text-align: ${t.textAlign}`);
    if (t.textTransform && t.textTransform !== "none") {
      decls.push(`text-transform: ${t.textTransform}`);
    }
    if (t.italic) decls.push("font-style: italic");
    decls.push("margin: 0");
  }

  return decls;
}

function overrideToCssDecls(override: NodeOverride): string[] {
  const d: string[] = [];
  if (override.hidden === true) d.push("display: none");
  if (override.stack?.direction) {
    d.push(`flex-direction: ${override.stack.direction === "row" ? "row" : "column"}`);
  }
  if (override.stack?.gap) d.push(`gap: ${override.stack.gap}`);
  if (override.grid?.columns !== undefined) {
    d.push(`grid-template-columns: repeat(${Math.max(1, override.grid.columns)}, minmax(0, 1fr))`);
  }
  if (override.text?.style?.fontSize) d.push(`font-size: ${override.text.style.fontSize}px`);
  if (override.styles?.background) d.push(`background-color: ${override.styles.background}`);
  if (override.styles?.color) d.push(`color: ${override.styles.color}`);
  return d;
}

export function generateSemanticHtmlCss(
  doc: DesignDocument,
  scope: ExportScope,
  targetId?: string
): string {
  let rootNodeId: string | null = null;
  let page: PageDefinition | undefined;
  let title = doc.name;

  if (scope === "component") {
    const comp = (targetId ? doc.components[targetId] : undefined) ?? Object.values(doc.components)[0];
    if (comp) {
      title = comp.name;
      rootNodeId = getComponentVariantRootId(comp, comp.defaultVariant);
    }
  } else if (scope === "selection" && targetId && doc.nodes[targetId]) {
    rootNodeId = targetId;
    title = doc.nodes[targetId].name;
  } else {
    page = doc.pages.find((p) => p.id === targetId) ?? doc.pages[0];
    if (page) {
      rootNodeId = page.rootNodeId;
      title = `${doc.name} — ${page.name}`;
    }
  }

  if (!rootNodeId || !doc.nodes[rootNodeId]) {
    return "<!-- No node available to export -->\n";
  }

  const cssRules: string[] = [];
  const tabletRules: string[] = [];
  const mobileRules: string[] = [];
  const visitedNodes: Record<string, SceneNode> = {};
  let clsCounter = 0;

  function renderHtmlNode(
    node: SceneNode,
    depth: number,
    parentDirection: "row" | "col" | "grid" | null
  ): string {
    const indent = "  ".repeat(depth);
    visitedNodes[node.id] = node;

    // Resolve instance inline into semantic HTML
    if (node.type === "instance" && node.instance) {
      const comp = doc.components[node.instance.componentId];
      const masterRootId = comp
        ? getComponentVariantRootId(comp, node.instance.variantSelection)
        : null;
      if (masterRootId && doc.nodes[masterRootId]) {
        return renderMasterRec(masterRootId, node.instance, depth, parentDirection);
      }
    }

    const cls = `el-${toKebabCase(node.name, "node")}-${clsCounter++}`;
    const decls = nodeStylesToCssRule(node, doc.tokens, parentDirection);
    cssRules.push(`.${cls} {\n  ${decls.join(";\n  ")};\n}`);

    if (page?.breakpointOverrides.tablet[node.id]) {
      const tDecls = overrideToCssDecls(page.breakpointOverrides.tablet[node.id]);
      if (tDecls.length) {
        tabletRules.push(`  .${cls} {\n    ${tDecls.join(";\n    ")};\n  }`);
      }
    }
    if (page?.breakpointOverrides.mobile[node.id]) {
      const mDecls = overrideToCssDecls(page.breakpointOverrides.mobile[node.id]);
      if (mDecls.length) {
        mobileRules.push(`  .${cls} {\n    ${mDecls.join(";\n    ")};\n  }`);
      }
    }

    const stateAttr = node.stateStyles ? ` data-state-source="${node.id}"` : "";

    if (node.type === "vector" && node.vector) {
      const v = node.vector;
      const inner =
        v.rawSvgInner ??
        `<path d="${v.pathData}" fill="${v.fill}" stroke="${v.stroke}" stroke-width="${v.strokeWidth}" stroke-linecap="${v.strokeLinecap ?? "round"}" stroke-linejoin="${v.strokeLinejoin ?? "round"}" />`;
      return `${indent}<svg class="${cls}" viewBox="0 0 ${v.viewBox.width} ${v.viewBox.height}" aria-label="${escapeHtml(node.name)}">${inner}</svg>`;
    }

    if (node.type === "image" && node.image) {
      return `${indent}<img class="${cls}" src="${escapeHtml(node.image.src)}" alt="${escapeHtml(node.image.alt)}" />`;
    }

    if (node.type === "text" && node.text) {
      const tag = pickSemanticTag(node);
      return `${indent}<${tag} class="${cls}"${stateAttr}>${escapeHtml(node.text.content)}</${tag}>`;
    }

    const tag = pickSemanticTag(node);
    const nextDir =
      node.type === "grid" ? "grid" : node.stack?.direction === "row" ? "row" : "col";

    if (node.children.length === 0) {
      return `${indent}<${tag} class="${cls}"${stateAttr}></${tag}>`;
    }

    const kids = node.children
      .map((cid) => (doc.nodes[cid] ? renderHtmlNode(doc.nodes[cid], depth + 1, nextDir) : ""))
      .filter(Boolean)
      .join("\n");

    return `${indent}<${tag} class="${cls}"${stateAttr}>\n${kids}\n${indent}</${tag}>`;
  }

  function renderMasterRec(
    masterId: string,
    instanceSpec: NonNullable<SceneNode["instance"]>,
    depth: number,
    parentDirection: "row" | "col" | "grid" | null
  ): string {
    const master = doc.nodes[masterId];
    if (!master) return "";
    const resolved = resolveMasterNodeForInstance(master, instanceSpec);
    if (resolved.node.type === "slot" && resolved.slotResolvedChildren) {
      return resolved.slotResolvedChildren
        .map((cid) => (doc.nodes[cid] ? renderHtmlNode(doc.nodes[cid], depth, parentDirection) : ""))
        .filter(Boolean)
        .join("\n");
    }
    const synthetic: SceneNode = {
      ...resolved.node,
      children: master.children,
    };
    const indent = "  ".repeat(depth);
    const cls = `el-${toKebabCase(synthetic.name, "inst")}-${clsCounter++}`;
    visitedNodes[synthetic.id] = synthetic;
    const decls = nodeStylesToCssRule(synthetic, doc.tokens, parentDirection);
    cssRules.push(`.${cls} {\n  ${decls.join(";\n  ")};\n}`);
    const stateAttr = synthetic.stateStyles ? ` data-state-source="${synthetic.id}"` : "";

    if (synthetic.type === "text" && synthetic.text) {
      const tag = pickSemanticTag(synthetic);
      return `${indent}<${tag} class="${cls}"${stateAttr}>${escapeHtml(synthetic.text.content)}</${tag}>`;
    }
    const tag = pickSemanticTag(synthetic);
    const nextDir =
      synthetic.type === "grid" ? "grid" : synthetic.stack?.direction === "row" ? "row" : "col";
    const kids = synthetic.children
      .map((cid) => renderMasterRec(cid, instanceSpec, depth + 1, nextDir))
      .filter(Boolean)
      .join("\n");
    return `${indent}<${tag} class="${cls}"${stateAttr}>\n${kids}\n${indent}</${tag}>`;
  }

  const bodyHtml = renderHtmlNode(doc.nodes[rootNodeId], 2, null);
  const stateCss = compileInteractiveStateCss(visitedNodes, ".atelier-export");
  const tokensCss = compileTokensToCssVariables(doc.tokens, ":root");

  const mediaSections: string[] = [];
  if (tabletRules.length > 0) {
    mediaSections.push(`@media (max-width: 834px) {\n${tabletRules.join("\n")}\n}`);
  }
  if (mobileRules.length > 0) {
    mediaSections.push(`@media (max-width: 390px) {\n${mobileRules.join("\n")}\n}`);
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
${tokensCss}

html, body {
  margin: 0;
  padding: 0;
  background: var(--color-canvas, #0b0c10);
  color: var(--color-text, #f5f7fa);
  font-family: "Inter", -apple-system, sans-serif;
}

${cssRules.join("\n\n")}
${stateCss ? `\n${stateCss}\n` : ""}
${mediaSections.length > 0 ? `\n${mediaSections.join("\n\n")}\n` : ""}
  </style>
</head>
<body class="atelier-export">
${bodyHtml}
</body>
</html>
`;
}

// ---------------------------------------------------------------------------
// 5. Full Project ZIP Exporter (jszip)
// ---------------------------------------------------------------------------

export async function buildProjectZip(doc: DesignDocument): Promise<Blob> {
  const zip = new JSZip();
  const tokensCss = generateTokensCss(doc);
  const tokensJson = generateW3cTokensJson(doc);

  zip.file("tokens.css", tokensCss);
  zip.file("tokens.json", tokensJson);

  // Components folder
  const compFolder = zip.folder("components");
  for (const comp of Object.values(doc.components)) {
    const fileName = `${toPascalCase(comp.name, comp.id)}.tsx`;
    const code = generateReactTailwind(doc, "component", comp.id);
    compFolder?.file(fileName, code);
  }

  // Pages folder
  const pagesFolder = zip.folder("pages");
  for (const page of doc.pages) {
    const fileName = `${toPascalCase(page.name, page.id)}Page.tsx`;
    const code = generateReactTailwind(doc, "page", page.id);
    pagesFolder?.file(fileName, code);
  }

  // Standalone HTML + extracted styles.css for the home page
  const fullHtml = generateSemanticHtmlCss(doc, "page", doc.pages[0]?.id);
  const styleMatch = fullHtml.match(/<style>([\s\S]*?)<\/style>/);
  const extractedCss = styleMatch ? styleMatch[1].trim() + "\n" : tokensCss;
  const linkedHtml = fullHtml.replace(
    /<style>[\s\S]*?<\/style>/,
    `<link rel="stylesheet" href="./styles.css" />`
  );

  zip.file("styles.css", extractedCss);
  zip.file("index.html", linkedHtml);
  zip.file(
    "README.md",
    [
      `# ${doc.name}`,
      "",
      "Exported from HTML/CSS-native Design Studio (`browser-based-design-app`).",
      "",
      "## Included Files",
      "- `tokens.css` — CSS Custom Properties & typography classes",
      "- `tokens.json` — W3C Design Tokens Community Group format",
      "- `components/*.tsx` — Typed React + Tailwind components",
      "- `pages/*.tsx` — Responsive React + Tailwind pages",
      "- `index.html` & `styles.css` — Standalone semantic HTML5 + CSS bundle",
      "",
    ].join("\n")
  );

  return zip.generateAsync({ type: "blob" });
}
