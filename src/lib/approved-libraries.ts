import type {
  InteractiveFxKind,
  InteractiveFxSpec,
  MotionHoverKind,
  MotionPresetKind,
  MotionSpec,
  MotionTapKind,
} from "@/types/document";

export interface ApprovedLibraryEntry {
  id: string;
  packageName: string;
  role: string;
  installed: boolean;
  capabilities: string[];
  schemaHint: string;
}

/**
 * Curated, approved runtime libraries installed in this Design Studio.
 * Both AI generators (Build/Pages) and the Direct Component Editor (Edit) consult this manifest
 * so they emit REAL, supported interactive/animated primitives (never fake CSS hacks!).
 */
export const APPROVED_STUDIO_LIBRARIES: ApprovedLibraryEntry[] = [
  {
    id: "motion",
    packageName: "motion/react",
    role: "Spring physics, entrance reveals, ambient motion & micro-interactions",
    installed: true,
    capabilities: [
      'preset: "fade-up" | "scale-in" | "float" | "pulse" | "shimmer" | "none"',
      'hoverEffect: "lift" | "scale" | "glow" | "tilt" | "none"',
      'tapEffect: "press" | "bounce" | "none"',
      'spring: "snappy" | "smooth" | "bouncy"',
    ],
    schemaHint:
      'motion: { "preset": "float", "hoverEffect": "lift", "tapEffect": "press", "spring": "snappy" }',
  },
  {
    id: "studio-fx",
    packageName: "Studio Interactive Canvas FX (HTML5 2D Canvas + Token Resolver)",
    role: "Cursor-reactive & animated generative surface backgrounds (pointer-tracked, 60fps)",
    installed: true,
    capabilities: [
      'kind: "pixel-grid" — cursor-reactive lit pixel mosaic with glowing decay trails & ambient shimmer',
      'kind: "dot-matrix" — interactive dot field that scales & brightens around the cursor',
      'kind: "spotlight" — magnetic radial light beam following the pointer across the surface',
      'kind: "gradient-mesh" — smooth fluid animated aurora/gradient mesh bound to accent tokens',
      'kind: "grid-ripple" — architectural hairline grid with cursor glow intersections & ripples',
      'kind: "particles" — floating ambient micro-particles that gently respond to pointer movement',
    ],
    schemaHint:
      'fx: { "kind": "pixel-grid", "color": "#FFFFFF", "cellSize": 18, "intensity": 0.85, "speed": 1.0, "interactive": true }',
  },
  {
    id: "lucide-react",
    packageName: "lucide-react",
    role: "Clean architectural SVG iconography",
    installed: true,
    capabilities: ["Crisp 1.5–2px stroke vector icons via type: 'vector'"],
    schemaHint: 'type: "vector" with clean SVG pathData & viewBox',
  },
  {
    id: "paper",
    packageName: "paper (Paper.js)",
    role: "Precision vector boolean operations & Bézier geometry",
    installed: true,
    capabilities: ["Unite, Subtract, Intersect, Exclude vector path booleans"],
    schemaHint: 'type: "vector" parametric & Bézier paths',
  },
];

export const VALID_FX_KINDS: ReadonlySet<InteractiveFxKind> = new Set([
  "pixel-grid",
  "dot-matrix",
  "spotlight",
  "gradient-mesh",
  "grid-ripple",
  "particles",
]);

export const VALID_MOTION_PRESETS: ReadonlySet<MotionPresetKind> = new Set([
  "none",
  "fade-up",
  "scale-in",
  "float",
  "pulse",
  "shimmer",
]);

export const VALID_MOTION_HOVERS: ReadonlySet<MotionHoverKind> = new Set([
  "none",
  "lift",
  "scale",
  "glow",
  "tilt",
]);

export const VALID_MOTION_TAPS: ReadonlySet<MotionTapKind> = new Set([
  "none",
  "press",
  "bounce",
]);

export function sanitizeFxSpec(raw: unknown): InteractiveFxSpec | null | undefined {
  if (raw === null) return null;
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const rawKind = String(r.kind ?? "").toLowerCase().trim();

  let kind: InteractiveFxKind | null = null;
  if (VALID_FX_KINDS.has(rawKind as InteractiveFxKind)) {
    kind = rawKind as InteractiveFxKind;
  } else if (/pixel|mosaic|tile|matrix\s*pixel|retro/i.test(rawKind)) {
    kind = "pixel-grid";
  } else if (/dot/i.test(rawKind)) {
    kind = "dot-matrix";
  } else if (/spot|glow|magnetic|beam|radial/i.test(rawKind)) {
    kind = "spotlight";
  } else if (/mesh|aurora|gradient|blob|fluid/i.test(rawKind)) {
    kind = "gradient-mesh";
  } else if (/grid|ripple|line|wire/i.test(rawKind)) {
    kind = "grid-ripple";
  } else if (/particle|star|spark|confetti|float/i.test(rawKind)) {
    kind = "particles";
  }
  if (!kind) return undefined;

  return {
    kind,
    color: typeof r.color === "string" && r.color.trim() ? r.color.trim() : undefined,
    secondaryColor:
      typeof r.secondaryColor === "string" && r.secondaryColor.trim()
        ? r.secondaryColor.trim()
        : undefined,
    cellSize:
      typeof r.cellSize === "number" && Number.isFinite(r.cellSize)
        ? Math.max(8, Math.min(64, Math.round(r.cellSize)))
        : undefined,
    intensity:
      typeof r.intensity === "number" && Number.isFinite(r.intensity)
        ? Math.max(0.1, Math.min(1, r.intensity))
        : undefined,
    speed:
      typeof r.speed === "number" && Number.isFinite(r.speed)
        ? Math.max(0.2, Math.min(3, r.speed))
        : undefined,
    interactive: typeof r.interactive === "boolean" ? r.interactive : true,
  };
}

export function sanitizeMotionSpec(raw: unknown): MotionSpec | null | undefined {
  if (raw === null) return null;
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;

  const preset = VALID_MOTION_PRESETS.has(String(r.preset ?? "") as MotionPresetKind)
    ? (String(r.preset) as MotionPresetKind)
    : undefined;
  const hoverEffect = VALID_MOTION_HOVERS.has(String(r.hoverEffect ?? "") as MotionHoverKind)
    ? (String(r.hoverEffect) as MotionHoverKind)
    : undefined;
  const tapEffect = VALID_MOTION_TAPS.has(String(r.tapEffect ?? "") as MotionTapKind)
    ? (String(r.tapEffect) as MotionTapKind)
    : undefined;
  const spring =
    r.spring === "snappy" || r.spring === "smooth" || r.spring === "bouncy"
      ? r.spring
      : undefined;
  const duration =
    typeof r.duration === "number" && Number.isFinite(r.duration)
      ? Math.max(0.1, Math.min(6, r.duration))
      : undefined;

  if (!preset && !hoverEffect && !tapEffect) return undefined;
  return { preset, hoverEffect, tapEffect, spring, duration };
}

export function formatApprovedLibrariesForPrompt(): string {
  return [
    "APPROVED INTERACTIVE & ANIMATION LIBRARIES (ALWAYS use these real primitives when asked for interactive, cursor-reactive, or animated designs — NEVER fake them with static CSS!):",
    "1. **Studio Interactive Canvas FX** (attach `fx` to any `stack` or `grid` container):",
    '   - `fx: { "kind": "pixel-grid" | "dot-matrix" | "spotlight" | "gradient-mesh" | "grid-ripple" | "particles", "color": "#FFFFFF" | "var(--color-accent)", "cellSize": 18, "intensity": 0.85, "speed": 1.0, "interactive": true }`',
    '   - Use `"pixel-grid"` for interactive pixel backgrounds responding to cursor hover; `"dot-matrix"` for reactive dot fields; `"spotlight"` for magnetic cursor glow; `"gradient-mesh"` for animated aurora/mesh; `"grid-ripple"` for interactive blueprint grids; `"particles"` for floating reactive particles.',
    "2. **Motion (`motion/react`)** (attach `motion` to any node for real spring physics & animation):",
    '   - `motion: { "preset": "fade-up" | "scale-in" | "float" | "pulse" | "shimmer" | "none", "hoverEffect": "lift" | "scale" | "glow" | "tilt" | "none", "tapEffect": "press" | "bounce" | "none", "spring": "snappy" | "smooth" | "bouncy" }`',
    "   - Always pair interactive buttons/cards with `motion` (`hoverEffect: \"lift\"` or `\"scale\"`, `tapEffect: \"press\"`) when interactivity or delight is requested.",
  ].join("\n");
}
