import type {
  DialControlDef,
  InteractiveFxKind,
  InteractiveFxSpec,
  InteractiveWidgetSpec,
  MotionHoverKind,
  MotionPresetKind,
  MotionSpec,
  MotionTapKind,
  PaperShaderKind,
  PaperShaderSpec,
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
    id: "paper-shaders",
    packageName: "@paper-design/shaders-react",
    role: "Real WebGL GPU shaders (mesh gradients, grain gradients, dithering, liquid metal, god rays, warp, dot orbit, neuro noise)",
    installed: true,
    capabilities: [
      'kind: "mesh-gradient" | "grain-gradient" | "dithering" | "dot-orbit" | "dot-grid" | "warp" | "neuro-noise" | "liquid-metal" | "god-rays" | "smoke-ring" | "metaballs" | "pulsing-border"',
      "Uniforms: colors[], colorBack, colorFront, speed, scale, distortion, swirl, softness, intensity, noise, size, opacity",
    ],
    schemaHint:
      'shader: { "kind": "mesh-gradient", "colors": ["#4F46E5", "#9333EA", "#0F172A", "#38BDF8"], "speed": 0.8, "distortion": 0.65, "swirl": 0.25 }',
  },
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
    id: "vaul",
    packageName: "vaul",
    role: "Physics-driven interactive bottom & side drawers with drag-to-dismiss handle",
    installed: true,
    capabilities: [
      'widget: { "kind": "vaul-drawer", "direction": "bottom" | "right" | "left", "triggerLabel": "...", "title": "...", "description": "...", "showHandle": true }',
      "Children of the node render live inside the Vaul Drawer sheet",
    ],
    schemaHint:
      'widget: { "kind": "vaul-drawer", "direction": "bottom", "triggerLabel": "Open Settings", "title": "Quick Actions", "showHandle": true }',
  },
  {
    id: "embla-carousel",
    packageName: "embla-carousel-react",
    role: "Smooth, physics-driven interactive carousels & sliders with drag snap, arrows, dots & autoplay",
    installed: true,
    capabilities: [
      'widget: { "kind": "carousel", "slidesPerView": 1 | 2 | 3, "gap": 16, "loop": true, "autoplay": false, "showArrows": true, "showDots": true }',
      "Direct children of the node become the interactive carousel slides",
    ],
    schemaHint:
      'widget: { "kind": "carousel", "slidesPerView": 2, "gap": 16, "loop": true, "showArrows": true, "showDots": true }',
  },
  {
    id: "studio-fx",
    packageName: "Studio Interactive Canvas FX (HTML5 2D Canvas + Token Resolver)",
    role: "Cursor-reactive generative surface backgrounds (pointer-tracked, 60fps)",
    installed: true,
    capabilities: [
      'kind: "pixel-grid" | "dot-matrix" | "spotlight" | "gradient-mesh" | "grid-ripple" | "particles"',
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
];

export const VALID_FX_KINDS: ReadonlySet<InteractiveFxKind> = new Set([
  "pixel-grid",
  "dot-matrix",
  "spotlight",
  "gradient-mesh",
  "grid-ripple",
  "particles",
]);

export const VALID_SHADER_KINDS: ReadonlySet<PaperShaderKind> = new Set([
  "mesh-gradient",
  "grain-gradient",
  "dithering",
  "dot-orbit",
  "dot-grid",
  "warp",
  "neuro-noise",
  "liquid-metal",
  "god-rays",
  "smoke-ring",
  "metaballs",
  "pulsing-border",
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
  } else if (/pixel|mosaic|tile|retro/i.test(rawKind)) {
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

export function sanitizeShaderSpec(raw: unknown): PaperShaderSpec | null | undefined {
  if (raw === null) return null;
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const rawKind = String(r.kind ?? "").toLowerCase().trim().replace(/[_\s]+/g, "-");

  let kind: PaperShaderKind | null = null;
  if (VALID_SHADER_KINDS.has(rawKind as PaperShaderKind)) {
    kind = rawKind as PaperShaderKind;
  } else if (/mesh/i.test(rawKind)) {
    kind = "mesh-gradient";
  } else if (/grain/i.test(rawKind)) {
    kind = "grain-gradient";
  } else if (/dither/i.test(rawKind)) {
    kind = "dithering";
  } else if (/orbit/i.test(rawKind)) {
    kind = "dot-orbit";
  } else if (/dot/i.test(rawKind)) {
    kind = "dot-grid";
  } else if (/warp|swirl/i.test(rawKind)) {
    kind = "warp";
  } else if (/neuro|noise/i.test(rawKind)) {
    kind = "neuro-noise";
  } else if (/metal|chrome|liquid/i.test(rawKind)) {
    kind = "liquid-metal";
  } else if (/ray|sun|beam/i.test(rawKind)) {
    kind = "god-rays";
  } else if (/smoke|ring/i.test(rawKind)) {
    kind = "smoke-ring";
  } else if (/meta|blob/i.test(rawKind)) {
    kind = "metaballs";
  } else if (/border|pulse/i.test(rawKind)) {
    kind = "pulsing-border";
  }
  if (!kind) return undefined;

  const num = (v: unknown, min: number, max: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : undefined;

  const colors = Array.isArray(r.colors)
    ? r.colors
        .filter((c): c is string => typeof c === "string" && c.trim().length > 0)
        .slice(0, 5)
    : undefined;

  return {
    kind,
    ...(colors && colors.length > 0 ? { colors } : {}),
    ...(typeof r.colorBack === "string" && r.colorBack.trim() ? { colorBack: r.colorBack.trim() } : {}),
    ...(typeof r.colorFront === "string" && r.colorFront.trim() ? { colorFront: r.colorFront.trim() } : {}),
    speed: num(r.speed, 0, 3),
    scale: num(r.scale, 0.2, 3),
    distortion: num(r.distortion, 0, 1.5),
    swirl: num(r.swirl, 0, 1.5),
    softness: num(r.softness, 0, 1),
    intensity: num(r.intensity, 0, 1),
    noise: num(r.noise, 0, 1),
    size: num(r.size, 0.4, 6),
    opacity: num(r.opacity, 0.1, 1),
  };
}

export function sanitizeWidgetSpec(raw: unknown): InteractiveWidgetSpec | null | undefined {
  if (raw === null) return null;
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const rawKind = String(r.kind ?? "").toLowerCase().trim();

  if (rawKind === "vaul-drawer" || rawKind === "drawer" || rawKind === "sheet") {
    const dir = r.direction === "right" || r.direction === "left" ? r.direction : "bottom";
    return {
      kind: "vaul-drawer",
      direction: dir,
      triggerLabel:
        typeof r.triggerLabel === "string" && r.triggerLabel.trim()
          ? r.triggerLabel.trim()
          : "Open Drawer",
      title: typeof r.title === "string" && r.title.trim() ? r.title.trim() : undefined,
      description:
        typeof r.description === "string" && r.description.trim()
          ? r.description.trim()
          : undefined,
      dismissible: typeof r.dismissible === "boolean" ? r.dismissible : true,
      showHandle: typeof r.showHandle === "boolean" ? r.showHandle : true,
      defaultOpen: typeof r.defaultOpen === "boolean" ? r.defaultOpen : false,
    };
  }

  if (rawKind === "carousel" || rawKind === "slider" || rawKind === "swiper" || rawKind === "embla") {
    const spv =
      typeof r.slidesPerView === "number" && Number.isFinite(r.slidesPerView)
        ? Math.max(1, Math.min(4, Math.round(r.slidesPerView)))
        : 1;
    const gap =
      typeof r.gap === "number" && Number.isFinite(r.gap)
        ? Math.max(0, Math.min(48, Math.round(r.gap)))
        : 16;
    return {
      kind: "carousel",
      slidesPerView: spv,
      gap,
      loop: typeof r.loop === "boolean" ? r.loop : true,
      autoplay: typeof r.autoplay === "boolean" ? r.autoplay : false,
      autoplayDelayMs:
        typeof r.autoplayDelayMs === "number" && Number.isFinite(r.autoplayDelayMs)
          ? Math.max(1200, Math.min(10000, Math.round(r.autoplayDelayMs)))
          : 3600,
      showArrows: typeof r.showArrows === "boolean" ? r.showArrows : true,
      showDots: typeof r.showDots === "boolean" ? r.showDots : true,
      dragFree: typeof r.dragFree === "boolean" ? r.dragFree : false,
    };
  }

  return undefined;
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

export function sanitizeDialsSpec(raw: unknown): DialControlDef[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: DialControlDef[] = [];
  for (const item of raw.slice(0, 10)) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const type =
      r.type === "number" || r.type === "color" || r.type === "boolean" || r.type === "select"
        ? r.type
        : null;
    const target = typeof r.target === "string" ? r.target.trim() : "";
    const label = typeof r.label === "string" ? r.label.trim() : "";
    if (!type || !target || !label) continue;
    out.push({
      id: typeof r.id === "string" && r.id.trim() ? r.id.trim() : `dial_${out.length + 1}`,
      label,
      type,
      target,
      ...(typeof r.min === "number" ? { min: r.min } : {}),
      ...(typeof r.max === "number" ? { max: r.max } : {}),
      ...(typeof r.step === "number" ? { step: r.step } : {}),
      ...(typeof r.unit === "string" ? { unit: r.unit } : {}),
      ...(Array.isArray(r.options)
        ? { options: r.options.map(String).filter(Boolean).slice(0, 8) }
        : {}),
    });
  }
  return out.length > 0 ? out : undefined;
}

export function formatApprovedLibrariesForPrompt(): string {
  return [
    "APPROVED INTERACTIVE, SHADER & ANIMATION LIBRARIES (ALWAYS use these real installed libraries — NEVER fake them with static CSS!):",
    "1. **Paper Shaders (`@paper-design/shaders-react`)** — real WebGL GPU shader background on any `stack` or `grid`:",
    '   - `shader: { "kind": "mesh-gradient" | "grain-gradient" | "dithering" | "dot-orbit" | "dot-grid" | "warp" | "neuro-noise" | "liquid-metal" | "god-rays" | "smoke-ring" | "metaballs" | "pulsing-border", "colors": ["#4F46E5", "#9333EA", "#0F172A"], "colorBack": "#0F172A", "speed": 0.8, "scale": 1.0, "distortion": 0.6, "swirl": 0.3, "opacity": 0.95 }`',
    "2. **Studio Interactive Canvas FX** — 60fps pointer-tracked cursor-reactive surface background on any `stack` or `grid`:",
    '   - `fx: { "kind": "pixel-grid" | "dot-matrix" | "spotlight" | "gradient-mesh" | "grid-ripple" | "particles", "color": "#FFFFFF" | "var(--color-accent)", "cellSize": 18, "intensity": 0.85, "speed": 1.0, "interactive": true }`',
    "3. **Motion (`motion/react`)** — spring physics, entrance & ambient animations on any node:",
    '   - `motion: { "preset": "fade-up" | "scale-in" | "float" | "pulse" | "shimmer" | "none", "hoverEffect": "lift" | "scale" | "glow" | "tilt" | "none", "tapEffect": "press" | "bounce" | "none", "spring": "snappy" | "smooth" | "bouncy" }`',
    "4. **Vaul (`vaul`)** — physics-driven slide-up / side drawer (children render inside the drawer sheet):",
    '   - `widget: { "kind": "vaul-drawer", "direction": "bottom" | "right" | "left", "triggerLabel": "Open Drawer", "title": "Drawer Title", "description": "Optional subtitle", "showHandle": true }`',
    "5. **Embla Carousel (`embla-carousel-react`)** — smooth interactive slider/carousel (direct `children` become draggable slides):",
    '   - `widget: { "kind": "carousel", "slidesPerView": 1 | 2 | 3, "gap": 16, "loop": true, "autoplay": false, "showArrows": true, "showDots": true }`',
    "6. **DialKit Controls** — optional custom live parameter sliders/toggles exposed in the Right Sidebar's DialKit panel:",
    '   - `dials: [{ "id": "d1", "label": "Speed", "type": "number", "target": "shader.speed", "min": 0, "max": 2.5, "step": 0.1 }]` (Paper Shaders, FX, Motion, Vaul & Carousel also auto-populate DialKit controls!).',
  ].join("\n");
}
