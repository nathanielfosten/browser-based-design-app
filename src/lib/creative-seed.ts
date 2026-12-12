import type { DesignTokens } from "@/types/document";

export type SurfacePolarity = "light" | "dark" | "accent" | "tinted" | "split";
export type GeometryFamily = "sharp" | "chamfer" | "rounded" | "pill";

export interface CreativeMovement {
  id: string;
  name: string;
  polarity: SurfacePolarity;
  geometry: GeometryFamily;
  radiusHint: string;
  surfaceRule: string;
  craftNotes: string;
  offlineBg: string;
  offlineFg: string;
  offlineMuted: string;
  offlineBorder: string;
  offlineBorderWidth: number;
  offlineShadow: string;
  offlineHoverBg: string;
}

export interface SeededOptionDirection {
  slot: "A" | "B" | "C";
  movement: CreativeMovement;
  typeTreatment: string;
  fontFamily: string;
  microDetail: string;
  hoverBehavior: string;
  sectionComposition: string;
}

export interface CreativeSeedRoll {
  seed: number;
  seedCode: string;
  temperature: number;
  directions: [SeededOptionDirection, SeededOptionDirection, SeededOptionDirection];
}

const MOVEMENTS: CreativeMovement[] = [
  {
    id: "swiss-typographic",
    name: "Swiss International",
    polarity: "light",
    geometry: "sharp",
    radiusHint: "0px–2px",
    surfaceRule: "Crisp paper white (#FFFFFF) with architectural 1px hairline border (var(--color-border))",
    craftNotes: "Grid-aligned precision, sharp corners, high typographic tension, restrained negative space.",
    offlineBg: "#FFFFFF",
    offlineFg: "#0F172A",
    offlineMuted: "#475569",
    offlineBorder: "rgba(15, 23, 42, 0.22)",
    offlineBorderWidth: 1,
    offlineShadow: "none",
    offlineHoverBg: "#F1F5F9",
  },
  {
    id: "tactile-keycap",
    name: "Tactile Keycap",
    polarity: "light",
    geometry: "chamfer",
    radiusHint: "8px–10px",
    surfaceRule: "Crisp light surface (#FFFFFF) with crisp 1px border and physical bottom rim shadow (0 3px 0 rgba(15,23,42,0.16))",
    craftNotes: "Mechanical keyboard / hardware pressability — tangible physical depth with subtle top inner edge.",
    offlineBg: "#FFFFFF",
    offlineFg: "#0F172A",
    offlineMuted: "#64748B",
    offlineBorder: "rgba(15, 23, 42, 0.18)",
    offlineBorderWidth: 1,
    offlineShadow: "0 3px 0 rgba(15, 23, 42, 0.16), 0 6px 14px rgba(15, 23, 42, 0.06)",
    offlineHoverBg: "#F8FAFC",
  },
  {
    id: "industrial-braun",
    name: "Industrial Hardware",
    polarity: "tinted",
    geometry: "chamfer",
    radiusHint: "6px",
    surfaceRule: "Warm architectural stone/cool-gray surface (var(--color-surface)) with subtle inset 1px border and precision status dot",
    craftNotes: "Dieter Rams / Teenage Engineering restraint: functional clarity, micro mono metadata, crisp tactile contrast.",
    offlineBg: "var(--color-surface)",
    offlineFg: "#0F172A",
    offlineMuted: "#475569",
    offlineBorder: "rgba(15, 23, 42, 0.14)",
    offlineBorderWidth: 1,
    offlineShadow: "inset 0 1px 0 rgba(255,255,255,0.85), 0 1px 3px rgba(15,23,42,0.06)",
    offlineHoverBg: "#EAECEF",
  },
  {
    id: "nocturne-monolith",
    name: "Nocturne Monolith",
    polarity: "dark",
    geometry: "rounded",
    radiusHint: "12px",
    surfaceRule: "Deep obsidian ink (#0F172A) with subtle luminous hairline border (rgba(255,255,255,0.12)) and crisp white ink",
    craftNotes: "Authoritative high-contrast dark surface using the system accent token sparingly as a focal spark.",
    offlineBg: "#0F172A",
    offlineFg: "#FFFFFF",
    offlineMuted: "#94A3B8",
    offlineBorder: "rgba(255, 255, 255, 0.14)",
    offlineBorderWidth: 1,
    offlineShadow: "0 12px 28px rgba(15, 23, 42, 0.24)",
    offlineHoverBg: "#1E293B",
  },
  {
    id: "editorial-print",
    name: "Editorial Print",
    polarity: "light",
    geometry: "sharp",
    radiusHint: "2px–4px",
    surfaceRule: "Warm archival paper (#FAF9F6) with refined dark ink border or subtle bottom underline rule",
    craftNotes: "Magazine masthead elegance: expressive serif lead or italic phrasing, generous whitespace, quiet authority.",
    offlineBg: "#FAF9F6",
    offlineFg: "#111827",
    offlineMuted: "#57534E",
    offlineBorder: "rgba(17, 24, 39, 0.20)",
    offlineBorderWidth: 1,
    offlineShadow: "none",
    offlineHoverBg: "#F3F1EC",
  },
  {
    id: "split-architectural",
    name: "Split-Zone Duotone",
    polarity: "split",
    geometry: "chamfer",
    radiusHint: "8px–10px",
    surfaceRule: "Two-zone contrasting layout — a crisp primary surface paired with an integrated darker or accent-filled side cap/zone",
    craftNotes: "Clear structural separation between primary message and secondary action/icon zone via a clean internal divider.",
    offlineBg: "#FFFFFF",
    offlineFg: "#0F172A",
    offlineMuted: "#64748B",
    offlineBorder: "rgba(15, 23, 42, 0.16)",
    offlineBorderWidth: 1,
    offlineShadow: "0 4px 14px rgba(15, 23, 42, 0.07)",
    offlineHoverBg: "#F8FAFC",
  },
  {
    id: "brutalist-zine",
    name: "Neo-Brutalist Ink",
    polarity: "dark",
    geometry: "sharp",
    radiusHint: "0px–3px",
    surfaceRule: "Solid ink (#0F172A) or stark paper with bold 2px solid border and crisp hard-offset shadow (4px 4px 0px var(--color-accent))",
    craftNotes: "Unapologetic geometric edges, high-contrast uppercase tracking, zero blur.",
    offlineBg: "#0F172A",
    offlineFg: "#FFFFFF",
    offlineMuted: "#CBD5E1",
    offlineBorder: "#0F172A",
    offlineBorderWidth: 2,
    offlineShadow: "4px 4px 0px var(--color-accent)",
    offlineHoverBg: "#1E293B",
  },
  {
    id: "japanese-ma",
    name: "Quiet Minimal",
    polarity: "light",
    geometry: "pill",
    radiusHint: "999px",
    surfaceRule: "Near-transparent or whisper-clean white (#FFFFFF) with delicate hairline border (rgba(15,23,42,0.12)) and airy padding",
    craftNotes: "Radical visual restraint: zero heavy shadows, generous horizontal rhythm, subtle hover fill.",
    offlineBg: "#FFFFFF",
    offlineFg: "#0F172A",
    offlineMuted: "#64748B",
    offlineBorder: "rgba(15, 23, 42, 0.13)",
    offlineBorderWidth: 1,
    offlineShadow: "0 1px 2px rgba(15, 23, 42, 0.04)",
    offlineHoverBg: "#F8FAFC",
  },
  {
    id: "soft-kinetic",
    name: "Soft Layered",
    polarity: "accent",
    geometry: "pill",
    radiusHint: "999px",
    surfaceRule: "Rich brand accent (var(--color-accent)) with diffused tonal glow shadow and crisp white text",
    craftNotes: "Approachable, modern flagship product polish with smooth pill geometry and crisp contrast.",
    offlineBg: "var(--color-accent)",
    offlineFg: "#FFFFFF",
    offlineMuted: "rgba(255,255,255,0.82)",
    offlineBorder: "transparent",
    offlineBorderWidth: 0,
    offlineShadow: "0 10px 24px rgba(79, 70, 229, 0.28)",
    offlineHoverBg: "var(--color-accent-hover)",
  },
  {
    id: "tinted-accent-wash",
    name: "Tinted Accent Wash",
    polarity: "tinted",
    geometry: "rounded",
    radiusHint: "12px–14px",
    surfaceRule: "Soft translucent brand tint (rgba(79,70,229,0.09)) with crisp 1px accent hairline border and deep accent ink",
    craftNotes: "Refined secondary prominence — unmistakably bound to the accent token without shouting.",
    offlineBg: "rgba(79, 70, 229, 0.09)",
    offlineFg: "var(--color-accent)",
    offlineMuted: "#475569",
    offlineBorder: "rgba(79, 70, 229, 0.26)",
    offlineBorderWidth: 1,
    offlineShadow: "none",
    offlineHoverBg: "rgba(79, 70, 229, 0.15)",
  },
  {
    id: "ribbon-bar",
    name: "Accent Ribbon Frame",
    polarity: "split",
    geometry: "chamfer",
    radiusHint: "6px–8px",
    surfaceRule: "Clean white surface anchored by a sharp accent bar or pill marker on the leading edge and subtle border",
    craftNotes: "Editorial signal-bar geometry: strong left-edge visual anchor with crisp structured typography.",
    offlineBg: "#FFFFFF",
    offlineFg: "#0F172A",
    offlineMuted: "#64748B",
    offlineBorder: "rgba(79, 70, 229, 0.28)",
    offlineBorderWidth: 1,
    offlineShadow: "inset 4px 0 0 var(--color-accent), 0 4px 12px rgba(15, 23, 42, 0.06)",
    offlineHoverBg: "#F8FAFC",
  },
  {
    id: "kinetic-nested-pill",
    name: "Nested Icon Well",
    polarity: "accent",
    geometry: "rounded",
    radiusHint: "14px",
    surfaceRule: "Bold brand accent (var(--color-accent)) or rich ink surface containing a contrasting circular/rounded icon or tag well",
    craftNotes: "Layered container-within-container craft: tactile nested badge adds unmistakable kinetic rhythm.",
    offlineBg: "var(--color-accent)",
    offlineFg: "#FFFFFF",
    offlineMuted: "rgba(255,255,255,0.8)",
    offlineBorder: "rgba(255,255,255,0.16)",
    offlineBorderWidth: 1,
    offlineShadow: "0 8px 20px rgba(79, 70, 229, 0.24)",
    offlineHoverBg: "var(--color-accent-hover)",
  },
  {
    id: "technical-telemetry",
    name: "Technical Telemetry",
    polarity: "dark",
    geometry: "chamfer",
    radiusHint: "4px–6px",
    surfaceRule: "Deep slate console (#111827) with crisp 1px dashed or hairline slate border and monospace accents",
    craftNotes: "Precision engineering instrument feel: compact density, tabular monospace labels, live indicator cues.",
    offlineBg: "#111827",
    offlineFg: "#F8FAFC",
    offlineMuted: "#94A3B8",
    offlineBorder: "rgba(148, 163, 184, 0.30)",
    offlineBorderWidth: 1,
    offlineShadow: "0 6px 18px rgba(15, 23, 42, 0.22)",
    offlineHoverBg: "#1F2937",
  },
  {
    id: "gallery-plaque",
    name: "Gallery Plaque",
    polarity: "light",
    geometry: "rounded",
    radiusHint: "16px",
    surfaceRule: "Pure crisp canvas (#FFFFFF) with wide breathing room, subtle 1px border, and dramatic type scale contrast",
    craftNotes: "Museum exhibition label aesthetic: ultra-tracked micro-caption paired with refined display typography.",
    offlineBg: "#FFFFFF",
    offlineFg: "#0F172A",
    offlineMuted: "#64748B",
    offlineBorder: "rgba(15, 23, 42, 0.11)",
    offlineBorderWidth: 1,
    offlineShadow: "0 8px 26px rgba(15, 23, 42, 0.06)",
    offlineHoverBg: "#F8FAFC",
  },
  {
    id: "luminous-glass",
    name: "Luminous Glass",
    polarity: "tinted",
    geometry: "pill",
    radiusHint: "999px or 16px",
    surfaceRule: "Translucent frosted glass (rgba(255,255,255,0.78) or rgba(15,23,42,0.82)) with backdropBlur: 14 and crisp luminous 1px rim",
    craftNotes: "Airy spatial depth with light-catching border highlights and clean high-contrast legibility.",
    offlineBg: "rgba(255, 255, 255, 0.84)",
    offlineFg: "#0F172A",
    offlineMuted: "#475569",
    offlineBorder: "rgba(15, 23, 42, 0.14)",
    offlineBorderWidth: 1,
    offlineShadow: "0 8px 24px rgba(15, 23, 42, 0.09), inset 0 1px 0 rgba(255,255,255,0.9)",
    offlineHoverBg: "rgba(255, 255, 255, 0.96)",
  },
  {
    id: "saturated-monoblock",
    name: "Saturated Monoblock",
    polarity: "accent",
    geometry: "sharp",
    radiusHint: "4px",
    surfaceRule: "Full-bleed brand accent (var(--color-accent)) with razor-clean architectural corners and crisp white typography",
    craftNotes: "Bold Swiss poster confidence: zero shadow clutter, pure color block and sharp geometry.",
    offlineBg: "var(--color-accent)",
    offlineFg: "#FFFFFF",
    offlineMuted: "rgba(255,255,255,0.85)",
    offlineBorder: "transparent",
    offlineBorderWidth: 0,
    offlineShadow: "none",
    offlineHoverBg: "var(--color-accent-hover)",
  },
];

const MICRO_DETAILS = [
  "Pure typographic craft — ZERO icons, rely purely on spacing, weight, and surface",
  "Include a subtle trailing directional arrow vector icon (14–16px)",
  "Include a crisp leading live status dot (7–8px emerald or accent circle)",
  "Include a compact monospace keyboard hint chip (e.g. ⌘K or ↵)",
  "Include a contrasting nested circular/rounded icon well on one side",
  "Include a crisp vertical 1px hairline divider separating primary label from secondary affordance",
  "Include a subtle tracked uppercase micro-eyebrow or index tag (e.g. 01)",
  "Include a leading minimal geometric vector mark (plus, spark, or check)",
  "Include a compact pill metadata/count chip tucked inline",
  "Pair main label with a quiet micro-sublabel underneath for dual-line clarity",
];

const HOVER_BEHAVIORS = [
  "Subtle tonal surface shift using var(--color-accent-hover) or soft slate tint",
  "Crisp border illumination toward var(--color-accent) on :hover",
  "High-contrast surface inversion or deep ink darkening on :hover",
  "Elevated crisp shadow bloom on :hover",
];

const SECTION_COMPOSITIONS = [
  "Asymmetric 65/35 horizontal split (lead focal column + structured right detail stack)",
  "Editorial horizontal index rows separated by crisp 1px hairlines",
  "Monumental centered typographic stack with generous negative space",
  "Compact bento mosaic pairing one hero tile with crisp supporting sub-tiles",
  "Left architectural spec rail + main right showcase stage",
  "Clean 2-column staggered comparison grid with bold focal contrast",
  "Horizontal compact studio strip / bar layout with balanced end-to-end justification",
  "Dense 3-column Swiss spec grid with monospace index headers",
];

/**
 * Cryptographic-quality 32-bit unsigned seed generator (works in Node & Browser).
 */
export function generateRandomSeed(): number {
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.getRandomValues === "function") {
    const arr = new Uint32Array(1);
    globalThis.crypto.getRandomValues(arr);
    return arr[0] >>> 0;
  }
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}

/**
 * Deterministic Mulberry32 PRNG returning numbers in [0, 1).
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function formatSeedCode(seed: number): string {
  return `SEED-${(seed >>> 0).toString(16).toUpperCase().padStart(8, "0").slice(0, 6)}`;
}

/**
 * Derives system-respecting typography treatments directly from the project's active tokens.
 */
function buildTypographyTreatments(
  tokens: DesignTokens
): Array<{ label: string; fontFamily: string }> {
  const displayTok = tokens.typography.find((t) => t.role === "display");
  const headingTok = tokens.typography.find((t) => t.role === "heading");
  const bodyTok = tokens.typography.find((t) => t.role === "body");
  const monoTok = tokens.typography.find((t) => t.role === "mono");

  const displayFont = displayTok?.fontFamily || "Instrument Serif";
  const headingFont = headingTok?.fontFamily || "Space Grotesk";
  const bodyFont = bodyTok?.fontFamily || "Inter";
  const monoFont = monoTok?.fontFamily || "JetBrains Mono";

  return [
    {
      label: `Editorial Display (${displayFont}) — expressive serif or subtle italic contrast`,
      fontFamily: displayFont,
    },
    {
      label: `Architectural Sans (${headingFont}) — tight tracking, crisp 600 weight`,
      fontFamily: headingFont,
    },
    {
      label: `Precision UI Sans (${bodyFont}) — balanced proportions, 500–600 weight`,
      fontFamily: bodyFont,
    },
    {
      label: `Technical Mono (${monoFont}) — uppercase tracked micro-precision (letterSpacing: 0.06–0.09)`,
      fontFamily: monoFont,
    },
    {
      label: `Hybrid Pairing (${displayFont} lead + ${monoFont} metadata)`,
      fontFamily: displayFont,
    },
    {
      label: `Tight Geometric (${headingFont} bold + ${bodyFont} supporting copy)`,
      fontFamily: headingFont,
    },
  ];
}

/**
 * Spins a random (or explicit) seed through Mulberry32 to pick 3 high-contrast,
 * mutually distinct art-direction briefs that stay faithful to the project's Design System.
 */
export function rollCreativeSeed(
  tokens: DesignTokens,
  explicitSeed?: number
): CreativeSeedRoll {
  const seed =
    typeof explicitSeed === "number" && Number.isFinite(explicitSeed)
      ? Math.abs(Math.floor(explicitSeed)) >>> 0
      : generateRandomSeed();
  const rng = createSeededRng(seed);

  const shuffledMovements = seededShuffle(MOVEMENTS, rng);
  const pickedMovements: CreativeMovement[] = [];
  const usedPolarities = new Set<SurfacePolarity>();
  const usedGeometries = new Set<GeometryFamily>();

  // Pass 1: maximize visual contrast — require distinct polarity AND distinct geometry
  for (const m of shuffledMovements) {
    if (pickedMovements.length >= 3) break;
    if (!usedPolarities.has(m.polarity) && !usedGeometries.has(m.geometry)) {
      pickedMovements.push(m);
      usedPolarities.add(m.polarity);
      usedGeometries.add(m.geometry);
    }
  }
  // Pass 2: fill any remaining slots requiring at least distinct polarity
  for (const m of shuffledMovements) {
    if (pickedMovements.length >= 3) break;
    if (!pickedMovements.includes(m) && !usedPolarities.has(m.polarity)) {
      pickedMovements.push(m);
      usedPolarities.add(m.polarity);
    }
  }
  // Pass 3: safety fill
  for (const m of shuffledMovements) {
    if (pickedMovements.length >= 3) break;
    if (!pickedMovements.includes(m)) {
      pickedMovements.push(m);
    }
  }

  const shuffledType = seededShuffle(buildTypographyTreatments(tokens), rng);
  const shuffledMicro = seededShuffle(MICRO_DETAILS, rng);
  const shuffledHover = seededShuffle(HOVER_BEHAVIORS, rng);
  const shuffledCompositions = seededShuffle(SECTION_COMPOSITIONS, rng);

  // Subtle seeded temperature nudge in safe creative JSON range [0.54 .. 0.68]
  const temperature = Number((0.54 + rng() * 0.14).toFixed(2));

  const slots: ["A", "B", "C"] = ["A", "B", "C"];
  const directions = slots.map((slot, idx): SeededOptionDirection => ({
    slot,
    movement: pickedMovements[idx],
    typeTreatment: shuffledType[idx % shuffledType.length].label,
    fontFamily: shuffledType[idx % shuffledType.length].fontFamily,
    microDetail: shuffledMicro[idx % shuffledMicro.length],
    hoverBehavior: shuffledHover[idx % shuffledHover.length],
    sectionComposition: shuffledCompositions[idx % shuffledCompositions.length],
  })) as [SeededOptionDirection, SeededOptionDirection, SeededOptionDirection];

  return {
    seed,
    seedCode: formatSeedCode(seed),
    temperature,
    directions,
  };
}

/**
 * Formats the rolled seed into a concise, actionable art-direction prompt block
 * that forces genuine exploration while anchoring strictly inside the Design System tokens.
 */
export function formatCreativeSeedDirective(roll: CreativeSeedRoll): string {
  const lines = [
    `STOCHASTIC ART-DIRECTION SEED: ${roll.seedCode} (numeric seed: ${roll.seed})`,
    "You MUST follow these 3 freshly rolled, mutually distinct directions so every generation explores genuinely fresh studio territory while staying strictly harmonious with the active Design System tokens (`var(--color-accent)`, `var(--color-surface)`, `var(--color-canvas)`, `var(--color-text)`, `var(--color-border)`, and active font families):",
    "",
  ];

  for (const d of roll.directions) {
    lines.push(
      `• Variation ${d.slot} — "${d.movement.name}" [${d.movement.polarity.toUpperCase()} / ${d.movement.geometry.toUpperCase()}]:`,
      `  - Surface & Radius: ${d.movement.surfaceRule} | Radius: ${d.movement.radiusHint}`,
      `  - Typography: ${d.typeTreatment}`,
      `  - Craft & Micro-Detail: ${d.movement.craftNotes} ${d.microDetail}`,
      `  - Hover: ${d.hoverBehavior}`,
      `  - Multi-element Composition (if applicable): ${d.sectionComposition}`
    );
  }

  lines.push(
    "",
    "IMPORTANT: Name each variation's `label` cleanly after its actual visual direction (e.g. \"" +
      roll.directions[0].movement.name +
      "\", \"" +
      roll.directions[1].movement.name +
      "\", \"" +
      roll.directions[2].movement.name +
      "\" or a tailored twist for the requested component). NEVER recycle unrelated boilerplate directions."
  );

  return lines.join("\n");
}

/**
 * Formats a single rolled option (A, B, or C) for focused per-variation LLM generation.
 * Keeps each completion compact (~500–900 tokens), dramatically increasing JSON reliability
 * and creative fidelity while sharing a cacheable system prompt prefix on MLX APC!
 */
export function formatSingleSeededDirection(
  roll: CreativeSeedRoll,
  index: 0 | 1 | 2
): string {
  const d = roll.directions[index];
  return [
    `SEED ${roll.seedCode} · VARIATION ${d.slot} BRIEF — "${d.movement.name}" [${d.movement.polarity.toUpperCase()} / ${d.movement.geometry.toUpperCase()}]:`,
    `- Surface & Radius: ${d.movement.surfaceRule} | Corner Radius: ${d.movement.radiusHint}`,
    `- Typography: ${d.typeTreatment}`,
    `- Craft & Micro-Detail: ${d.movement.craftNotes} ${d.microDetail}`,
    `- Hover Interaction: ${d.hoverBehavior}`,
    `- Multi-Element Composition (for sections/cards): ${d.sectionComposition}`,
    `- Use "${d.movement.name}" (or a crisp bespoke variation of it) as \`label\`. Stay harmonious with the project's active Design System tokens.`,
  ].join("\n");
}
