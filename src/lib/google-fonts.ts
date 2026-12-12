export type GoogleFontCategory =
  | "Neo-Grotesque"
  | "Geometric Sans"
  | "Editorial Serif"
  | "Display"
  | "Monospace"
  | "Humanist";

export type GoogleFontAxis = "wght" | "wdth" | "opsz" | "slnt";

export interface GoogleFontEntry {
  family: string;
  category: GoogleFontCategory;
  weights: number[];
  variable: boolean;
  axes?: GoogleFontAxis[];
  hasItalic: boolean;
  pairedWith?: string[];
  tagline: string;
  /** Optional exact Google Fonts CSS2 axis spec (e.g. "ital,opsz,wght@0,9..144,100..900;1,9..144,100..900") */
  css2AxisSpec?: string;
}

export interface StudioFontPairing {
  id: string;
  name: string;
  subtitle: string;
  mood: string;
  display: string;
  heading: string;
  body: string;
  label: string;
  mono: string;
  displayWeight: number;
  headingWeight: number;
  bodyWeight: number;
  displayLetterSpacing: number;
  headingLetterSpacing: number;
}

export const GOOGLE_FONTS_CATALOG: GoogleFontEntry[] = [
  // ── Neo-Grotesque ──────────────────────────────────────────────────────────
  {
    family: "Inter",
    category: "Neo-Grotesque",
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght", "opsz"],
    hasItalic: true,
    pairedWith: ["Instrument Serif", "Space Grotesk", "JetBrains Mono"],
    tagline: "Precision UI standard engineered for crisp screen legibility",
    css2AxisSpec: "ital,opsz,wght@0,14..32,100..900;1,14..32,100..900",
  },
  {
    family: "Geist",
    category: "Neo-Grotesque",
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght"],
    hasItalic: false,
    pairedWith: ["Geist Mono", "Instrument Serif", "Fira Code"],
    tagline: "Swiss-minimal developer sans with razor-tight apertures",
    css2AxisSpec: "wght@100..900",
  },
  {
    family: "Archivo",
    category: "Neo-Grotesque",
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght", "wdth"],
    hasItalic: true,
    pairedWith: ["Newsreader", "IBM Plex Mono", "Inter"],
    tagline: "High-impact grotesque with variable width axis for posters & UI",
    css2AxisSpec: "ital,wdth,wght@0,62.5..125,100..900;1,62.5..125,100..900",
  },
  {
    family: "Work Sans",
    category: "Neo-Grotesque",
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght"],
    hasItalic: true,
    pairedWith: ["Playfair Display", "Instrument Serif", "Space Mono"],
    tagline: "Clean early-grotesque geometry tuned for digital products",
    css2AxisSpec: "ital,wght@0,100..900;1,100..900",
  },
  {
    family: "Epilogue",
    category: "Neo-Grotesque",
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght"],
    hasItalic: true,
    pairedWith: ["Fraunces", "Lora", "JetBrains Mono"],
    tagline: "Editorial neo-grotesque with subtle calligraphic tension",
    css2AxisSpec: "ital,wght@0,100..900;1,100..900",
  },
  {
    family: "Instrument Sans",
    category: "Neo-Grotesque",
    weights: [400, 500, 600, 700],
    variable: true,
    axes: ["wght", "wdth"],
    hasItalic: true,
    pairedWith: ["Instrument Serif", "JetBrains Mono", "IBM Plex Mono"],
    tagline: "Sibling sans to Instrument Serif with sculpted terminals",
    css2AxisSpec: "ital,wdth,wght@0,75..100,400..700;1,75..100,400..700",
  },

  // ── Geometric Sans ─────────────────────────────────────────────────────────
  {
    family: "Space Grotesk",
    category: "Geometric Sans",
    weights: [300, 400, 500, 600, 700],
    variable: true,
    axes: ["wght"],
    hasItalic: false,
    pairedWith: ["Inter", "Instrument Serif", "JetBrains Mono"],
    tagline: "Architectural neo-geometric with eccentric technical details",
    css2AxisSpec: "wght@300..700",
  },
  {
    family: "Plus Jakarta Sans",
    category: "Geometric Sans",
    weights: [200, 300, 400, 500, 600, 700, 800],
    variable: true,
    axes: ["wght"],
    hasItalic: true,
    pairedWith: ["Instrument Serif", "Fraunces", "JetBrains Mono"],
    tagline: "Contemporary SaaS staple with warm geometric proportions",
    css2AxisSpec: "ital,wght@0,200..800;1,200..800",
  },
  {
    family: "DM Sans",
    category: "Geometric Sans",
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght", "opsz"],
    hasItalic: true,
    pairedWith: ["Cormorant Garamond", "Playfair Display", "IBM Plex Mono"],
    tagline: "Low-contrast geometric sans built for clean brand systems",
    css2AxisSpec: "ital,opsz,wght@0,9..40,100..900;1,9..40,100..900",
  },
  {
    family: "Outfit",
    category: "Geometric Sans",
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght"],
    hasItalic: false,
    pairedWith: ["Newsreader", "Inter", "Fira Code"],
    tagline: "Ultra-clean geometric brand sans inspired by precision wordmarks",
    css2AxisSpec: "wght@100..900",
  },
  {
    family: "Sora",
    category: "Geometric Sans",
    weights: [100, 200, 300, 400, 500, 600, 700, 800],
    variable: true,
    axes: ["wght"],
    hasItalic: false,
    pairedWith: ["Manrope", "Inter", "Space Mono"],
    tagline: "Low-x-height futuristic geometric crafted for fintech & AI",
    css2AxisSpec: "wght@100..800",
  },
  {
    family: "Manrope",
    category: "Geometric Sans",
    weights: [200, 300, 400, 500, 600, 700, 800],
    variable: true,
    axes: ["wght"],
    hasItalic: false,
    pairedWith: ["Instrument Serif", "Sora", "JetBrains Mono"],
    tagline: "Semi-condensed modern geometric with crisp tabular clarity",
    css2AxisSpec: "wght@200..800",
  },
  {
    family: "Urbanist",
    category: "Geometric Sans",
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght"],
    hasItalic: true,
    pairedWith: ["Bodoni Moda", "Lora", "Fira Code"],
    tagline: "Modernist low-contrast sans with effortless display grace",
    css2AxisSpec: "ital,wght@0,100..900;1,100..900",
  },
  {
    family: "Albert Sans",
    category: "Geometric Sans",
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght"],
    hasItalic: true,
    pairedWith: ["Newsreader", "Fraunces", "JetBrains Mono"],
    tagline: "Scandinavian geometric grotesque in the Cabinet & Futura lineage",
    css2AxisSpec: "ital,wght@0,100..900;1,100..900",
  },
  {
    family: "Red Hat Display",
    category: "Geometric Sans",
    weights: [300, 400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght"],
    hasItalic: true,
    pairedWith: ["Inter", "IBM Plex Sans", "IBM Plex Mono"],
    tagline: "Confident open geometric built for headlines and dashboards",
    css2AxisSpec: "ital,wght@0,300..900;1,300..900",
  },

  // ── Editorial Serif ────────────────────────────────────────────────────────
  {
    family: "Instrument Serif",
    category: "Editorial Serif",
    weights: [400],
    variable: false,
    hasItalic: true,
    pairedWith: ["Inter", "Space Grotesk", "Instrument Sans"],
    tagline: "Condensed luxury editorial serif for iconic agency hero statements",
    css2AxisSpec: "ital@0;1",
  },
  {
    family: "Playfair Display",
    category: "Editorial Serif",
    weights: [400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght"],
    hasItalic: true,
    pairedWith: ["DM Sans", "Inter", "Work Sans"],
    tagline: "High-contrast transitional serif with dramatic hairline serifs",
    css2AxisSpec: "ital,wght@0,400..900;1,400..900",
  },
  {
    family: "Fraunces",
    category: "Editorial Serif",
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght", "opsz"],
    hasItalic: true,
    pairedWith: ["Plus Jakarta Sans", "Bricolage Grotesque", "Inter"],
    tagline: "Expressive soft-serif variable family with optical size axis",
    css2AxisSpec: "ital,opsz,wght@0,9..144,100..900;1,9..144,100..900",
  },
  {
    family: "Newsreader",
    category: "Editorial Serif",
    weights: [200, 300, 400, 500, 600, 700, 800],
    variable: true,
    axes: ["wght", "opsz"],
    hasItalic: true,
    pairedWith: ["Inter", "Figtree", "JetBrains Mono"],
    tagline: "Continuous optical-size book serif crafted for long-form screens",
    css2AxisSpec: "ital,opsz,wght@0,6..72,200..800;1,6..72,200..800",
  },
  {
    family: "Cormorant Garamond",
    category: "Editorial Serif",
    weights: [300, 400, 500, 600, 700],
    variable: false,
    hasItalic: true,
    pairedWith: ["DM Sans", "Plus Jakarta Sans", "IBM Plex Mono"],
    tagline: "Razor-sharp haute couture display serif with gossamer elegance",
    css2AxisSpec: "ital,wght@0,300;0,400;0,500;0,600;0,700;1,300;1,400;1,600",
  },
  {
    family: "Bodoni Moda",
    category: "Editorial Serif",
    weights: [400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght", "opsz"],
    hasItalic: true,
    pairedWith: ["Urbanist", "DM Sans", "Inter"],
    tagline: "Didone fashion serif with extreme vertical stress and optical size",
    css2AxisSpec: "ital,opsz,wght@0,6..96,400..900;1,6..96,400..900",
  },
  {
    family: "Libre Baskerville",
    category: "Editorial Serif",
    weights: [400, 700],
    variable: false,
    hasItalic: true,
    pairedWith: ["Inter", "Work Sans", "IBM Plex Mono"],
    tagline: "Timeless web-optimized transitional serif with wide proportions",
    css2AxisSpec: "ital,wght@0,400;0,700;1,400",
  },
  {
    family: "Lora",
    category: "Editorial Serif",
    weights: [400, 500, 600, 700],
    variable: true,
    axes: ["wght"],
    hasItalic: true,
    pairedWith: ["Inter", "Plus Jakarta Sans", "Epilogue"],
    tagline: "Balanced contemporary serif rooted in brushed calligraphy",
    css2AxisSpec: "ital,wght@0,400..700;1,400..700",
  },
  {
    family: "Merriweather",
    category: "Editorial Serif",
    weights: [300, 400, 700, 900],
    variable: false,
    hasItalic: true,
    pairedWith: ["IBM Plex Sans", "Inter", "JetBrains Mono"],
    tagline: "Sturdy large-x-height serif engineered for effortless reading",
    css2AxisSpec: "ital,wght@0,300;0,400;0,700;0,900;1,400;1,700",
  },
  {
    family: "Source Serif 4",
    category: "Editorial Serif",
    weights: [200, 300, 400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght", "opsz"],
    hasItalic: true,
    pairedWith: ["Inter", "Figtree", "IBM Plex Mono"],
    tagline: "Adobe's flagship variable serif with refined editorial gravitas",
    css2AxisSpec: "ital,opsz,wght@0,8..60,200..900;1,8..60,200..900",
  },
  {
    family: "Crimson Pro",
    category: "Editorial Serif",
    weights: [200, 300, 400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght"],
    hasItalic: true,
    pairedWith: ["DM Sans", "Work Sans", "JetBrains Mono"],
    tagline: "Old-style book serif with crisp contemporary digital spacing",
    css2AxisSpec: "ital,wght@0,200..900;1,200..900",
  },

  // ── Display ────────────────────────────────────────────────────────────────
  {
    family: "Syne",
    category: "Display",
    weights: [400, 500, 600, 700, 800],
    variable: true,
    axes: ["wght"],
    hasItalic: false,
    pairedWith: ["IBM Plex Sans", "Space Grotesk", "Space Mono"],
    tagline: "Avant-garde Parisian display sans with sculptural wide bowls",
    css2AxisSpec: "wght@400..800",
  },
  {
    family: "Bricolage Grotesque",
    category: "Display",
    weights: [200, 300, 400, 500, 600, 700, 800],
    variable: true,
    axes: ["wght", "opsz", "wdth"],
    hasItalic: false,
    pairedWith: ["Inter", "Plus Jakarta Sans", "JetBrains Mono"],
    tagline: "Expressive French-British grotesque with optical size & width",
    css2AxisSpec: "opsz,wdth,wght@12..96,75..100,200..800",
  },
  {
    family: "Unbounded",
    category: "Display",
    weights: [200, 300, 400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght"],
    hasItalic: false,
    pairedWith: ["Manrope", "Sora", "Space Mono"],
    tagline: "Bold kinetic wide display engineered for web3 & creative tech",
    css2AxisSpec: "wght@200..900",
  },
  {
    family: "Oswald",
    category: "Display",
    weights: [200, 300, 400, 500, 600, 700],
    variable: true,
    axes: ["wght"],
    hasItalic: false,
    pairedWith: ["Inter", "Merriweather", "IBM Plex Mono"],
    tagline: "Condensed alternate gothic reimagined for crisp digital posters",
    css2AxisSpec: "wght@200..700",
  },
  {
    family: "Bebas Neue",
    category: "Display",
    weights: [400],
    variable: false,
    hasItalic: false,
    pairedWith: ["Inter", "DM Sans", "Space Mono"],
    tagline: "Iconic all-caps condensed display for bold editorial impact",
  },

  // ── Humanist ───────────────────────────────────────────────────────────────
  {
    family: "IBM Plex Sans",
    category: "Humanist",
    weights: [100, 200, 300, 400, 500, 600, 700],
    variable: false,
    hasItalic: true,
    pairedWith: ["Syne", "IBM Plex Mono", "Merriweather"],
    tagline: "Industrial humanist engineered for precision enterprise systems",
    css2AxisSpec: "ital,wght@0,300;0,400;0,500;0,600;0,700;1,400;1,600",
  },
  {
    family: "Figtree",
    category: "Humanist",
    weights: [300, 400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght"],
    hasItalic: true,
    pairedWith: ["Newsreader", "Source Serif 4", "JetBrains Mono"],
    tagline: "Friendly geometric-humanist hybrid with impeccable UI rhythm",
    css2AxisSpec: "ital,wght@0,300..900;1,300..900",
  },

  // ── Monospace ──────────────────────────────────────────────────────────────
  {
    family: "JetBrains Mono",
    category: "Monospace",
    weights: [100, 200, 300, 400, 500, 600, 700, 800],
    variable: true,
    axes: ["wght"],
    hasItalic: true,
    pairedWith: ["Inter", "Space Grotesk", "Instrument Serif"],
    tagline: "Tall-x-height code & eyebrow mono with rich programming ligatures",
    css2AxisSpec: "ital,wght@0,100..800;1,100..800",
  },
  {
    family: "IBM Plex Mono",
    category: "Monospace",
    weights: [100, 200, 300, 400, 500, 600, 700],
    variable: false,
    hasItalic: true,
    pairedWith: ["IBM Plex Sans", "Inter", "Cormorant Garamond"],
    tagline: "Crisp architectural monospace for technical specs and metadata",
    css2AxisSpec: "ital,wght@0,300;0,400;0,500;0,600;0,700;1,400",
  },
  {
    family: "Space Mono",
    category: "Monospace",
    weights: [400, 700],
    variable: false,
    hasItalic: true,
    pairedWith: ["Syne", "Space Grotesk", "Unbounded"],
    tagline: "Retro-futuristic editorial monospace with unmistakable character",
    css2AxisSpec: "ital,wght@0,400;0,700;1,400;1,700",
  },
  {
    family: "Fira Code",
    category: "Monospace",
    weights: [300, 400, 500, 600, 700],
    variable: true,
    axes: ["wght"],
    hasItalic: false,
    pairedWith: ["Geist", "Outfit", "Inter"],
    tagline: "Clean developer monospace celebrated for crisp ligature glyphs",
    css2AxisSpec: "wght@300..700",
  },
  {
    family: "Geist Mono",
    category: "Monospace",
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    variable: true,
    axes: ["wght"],
    hasItalic: false,
    pairedWith: ["Geist", "Inter", "Instrument Serif"],
    tagline: "Precision companion monospace tuned for modern design tools",
    css2AxisSpec: "wght@100..900",
  },
];

export const STUDIO_FONT_PAIRINGS: StudioFontPairing[] = [
  {
    id: "swiss-editorial",
    name: "Swiss Editorial",
    subtitle: "Instrument Serif + Space Grotesk + Inter",
    mood: "High-craft agency flagship",
    display: "Instrument Serif",
    heading: "Space Grotesk",
    body: "Inter",
    label: "Inter",
    mono: "JetBrains Mono",
    displayWeight: 400,
    headingWeight: 600,
    bodyWeight: 400,
    displayLetterSpacing: -0.02,
    headingLetterSpacing: -0.025,
  },
  {
    id: "modern-neo-grotesque",
    name: "Modern Neo-Grotesque",
    subtitle: "Inter Display + Inter + IBM Plex Mono",
    mood: "Linear / Vercel precision",
    display: "Inter",
    heading: "Inter",
    body: "Inter",
    label: "Inter",
    mono: "IBM Plex Mono",
    displayWeight: 600,
    headingWeight: 600,
    bodyWeight: 400,
    displayLetterSpacing: -0.035,
    headingLetterSpacing: -0.025,
  },
  {
    id: "tech-brutalist",
    name: "Tech Brutalist",
    subtitle: "Syne + Space Grotesk + IBM Plex Sans",
    mood: "Avant-garde creative studio",
    display: "Syne",
    heading: "Space Grotesk",
    body: "IBM Plex Sans",
    label: "Space Grotesk",
    mono: "Space Mono",
    displayWeight: 700,
    headingWeight: 600,
    bodyWeight: 400,
    displayLetterSpacing: -0.03,
    headingLetterSpacing: -0.02,
  },
  {
    id: "luxury-serif",
    name: "Luxury Serif",
    subtitle: "Cormorant Garamond + Playfair + DM Sans",
    mood: "Haute editorial & hospitality",
    display: "Cormorant Garamond",
    heading: "Playfair Display",
    body: "DM Sans",
    label: "DM Sans",
    mono: "IBM Plex Mono",
    displayWeight: 500,
    headingWeight: 500,
    bodyWeight: 400,
    displayLetterSpacing: -0.015,
    headingLetterSpacing: -0.01,
  },
  {
    id: "warm-humanist",
    name: "Warm Humanist",
    subtitle: "Fraunces + Bricolage + Plus Jakarta Sans",
    mood: "Tactile consumer product",
    display: "Fraunces",
    heading: "Bricolage Grotesque",
    body: "Plus Jakarta Sans",
    label: "Plus Jakarta Sans",
    mono: "JetBrains Mono",
    displayWeight: 500,
    headingWeight: 600,
    bodyWeight: 400,
    displayLetterSpacing: -0.025,
    headingLetterSpacing: -0.02,
  },
  {
    id: "minimal-mono",
    name: "Minimal Mono",
    subtitle: "Geist + Work Sans + Fira Code",
    mood: "Developer infrastructure",
    display: "Geist",
    heading: "Geist",
    body: "Work Sans",
    label: "Geist",
    mono: "Fira Code",
    displayWeight: 600,
    headingWeight: 600,
    bodyWeight: 400,
    displayLetterSpacing: -0.035,
    headingLetterSpacing: -0.025,
  },
  {
    id: "editorial-magazine",
    name: "Editorial Magazine",
    subtitle: "Newsreader + Source Serif 4 + Figtree",
    mood: "Long-form publication",
    display: "Newsreader",
    heading: "Source Serif 4",
    body: "Figtree",
    label: "Figtree",
    mono: "JetBrains Mono",
    displayWeight: 400,
    headingWeight: 500,
    bodyWeight: 400,
    displayLetterSpacing: -0.02,
    headingLetterSpacing: -0.015,
  },
  {
    id: "kinetic-display",
    name: "Kinetic Display",
    subtitle: "Unbounded + Sora + Manrope",
    mood: "Spatial & AI flagship",
    display: "Unbounded",
    heading: "Sora",
    body: "Manrope",
    label: "Sora",
    mono: "Space Mono",
    displayWeight: 600,
    headingWeight: 600,
    bodyWeight: 400,
    displayLetterSpacing: -0.03,
    headingLetterSpacing: -0.02,
  },
];

const loadedFontFamilies = new Set<string>();

export function getGoogleFontMeta(family: string): GoogleFontEntry | undefined {
  const normalized = family.trim().toLowerCase();
  return GOOGLE_FONTS_CATALOG.find((f) => f.family.toLowerCase() === normalized);
}

export function buildGoogleFontCss2Url(family: string): string {
  const trimmed = family.trim();
  const encodedFamily = encodeURIComponent(trimmed).replace(/%20/g, "+");
  const meta = getGoogleFontMeta(trimmed);

  if (meta?.css2AxisSpec) {
    return `https://fonts.googleapis.com/css2?family=${encodedFamily}:${meta.css2AxisSpec}&display=swap`;
  }

  if (meta) {
    if (meta.weights.length === 1 && meta.weights[0] === 400 && !meta.hasItalic) {
      return `https://fonts.googleapis.com/css2?family=${encodedFamily}&display=swap`;
    }
    const sorted = [...meta.weights].sort((a, b) => a - b);
    if (meta.variable) {
      const min = sorted[0];
      const max = sorted[sorted.length - 1];
      const spec = meta.hasItalic
        ? `ital,wght@0,${min}..${max};1,${min}..${max}`
        : `wght@${min}..${max}`;
      return `https://fonts.googleapis.com/css2?family=${encodedFamily}:${spec}&display=swap`;
    }
    const spec = meta.hasItalic
      ? `ital,wght@${sorted.map((w) => `0,${w}`).join(";")};${sorted
          .filter((w) => w === 400 || w === 700)
          .map((w) => `1,${w}`)
          .join(";")}`
      : `wght@${sorted.join(";")}`;
    return `https://fonts.googleapis.com/css2?family=${encodedFamily}:${spec}&display=swap`;
  }

  // Fallback for arbitrary Google Font families not in the curated list
  return `https://fonts.googleapis.com/css2?family=${encodedFamily}:wght@300;400;500;600;700&display=swap`;
}

/**
 * Dynamically injects a deduplicated Google Fonts stylesheet link into document.head
 * so hovering or selecting any font renders immediately on the live canvas.
 */
export function ensureGoogleFontLoaded(family: string): void {
  if (typeof document === "undefined") return;
  const trimmed = family.trim();
  if (!trimmed) return;

  const key = trimmed.toLowerCase();
  if (loadedFontFamilies.has(key)) return;

  const existing = document.head.querySelector(
    `link[data-atelier-font="${CSS.escape(key)}"]`
  );
  if (existing) {
    loadedFontFamilies.add(key);
    return;
  }

  loadedFontFamilies.add(key);

  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = buildGoogleFontCss2Url(trimmed);
  link.setAttribute("data-atelier-font", key);
  document.head.appendChild(link);
}

export function ensureGoogleFontsLoaded(families: string[]): void {
  for (const family of families) {
    ensureGoogleFontLoaded(family);
  }
}
