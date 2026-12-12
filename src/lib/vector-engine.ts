import type paper from "paper";
import type { BezierPoint, VectorShapeKind, VectorSpec } from "@/types/document";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function makePointId(index: number): string {
  return `pt_${index}_${Math.random().toString(36).slice(2, 6)}`;
}

// ============================================================================
// Parametric SVG Path Generators
// ============================================================================

export function generateRectPath(w: number, h: number, cornerRadius = 0): string {
  const width = Math.max(1, w);
  const height = Math.max(1, h);
  const r = Math.max(0, Math.min(cornerRadius, width / 2, height / 2));

  if (r <= 0.01) {
    return `M 0 0 H ${round2(width)} V ${round2(height)} H 0 Z`;
  }

  const rr = round2(r);
  const wR = round2(width - r);
  const hR = round2(height - r);
  const W = round2(width);
  const H = round2(height);

  return [
    `M ${rr} 0`,
    `H ${wR}`,
    `A ${rr} ${rr} 0 0 1 ${W} ${rr}`,
    `V ${hR}`,
    `A ${rr} ${rr} 0 0 1 ${wR} ${H}`,
    `H ${rr}`,
    `A ${rr} ${rr} 0 0 1 0 ${hR}`,
    `V ${rr}`,
    `A ${rr} ${rr} 0 0 1 ${rr} 0`,
    "Z",
  ].join(" ");
}

export function generateEllipsePath(w: number, h: number): string {
  const rx = round2(Math.max(1, w) / 2);
  const ry = round2(Math.max(1, h) / 2);
  const H = round2(Math.max(1, h));
  return `M ${rx} 0 A ${rx} ${ry} 0 1 0 ${rx} ${H} A ${rx} ${ry} 0 1 0 ${rx} 0 Z`;
}

export function generateLinePath(w: number, h: number): string {
  const width = Math.max(4, w);
  const height = Math.max(2, h);
  const pad = Math.min(4, width * 0.08);
  const cy = round2(height / 2);
  return `M ${round2(pad)} ${cy} L ${round2(width - pad)} ${cy}`;
}

export function generateArrowPath(w: number, h: number): string {
  const width = Math.max(12, w);
  const height = Math.max(8, h);
  const pad = Math.min(4, width * 0.06);
  const cy = round2(height / 2);
  const headHalf = round2(Math.min(height * 0.36, width * 0.24));
  const headLen = round2(Math.min(width * 0.26, headHalf * 1.15));
  const tipX = round2(width - pad);
  const neckX = round2(tipX - headLen);

  return [
    `M ${round2(pad)} ${cy}`,
    `L ${round2(tipX - 1.5)} ${cy}`,
    `M ${neckX} ${round2(cy - headHalf)}`,
    `L ${tipX} ${cy}`,
    `L ${neckX} ${round2(cy + headHalf)}`,
  ].join(" ");
}

export function generatePolygonPoints(w: number, h: number, sides = 6): BezierPoint[] {
  const count = Math.max(3, Math.min(24, Math.round(sides)));
  const cx = w / 2;
  const cy = h / 2;
  const rx = Math.max(1, w / 2 - 2);
  const ry = Math.max(1, h / 2 - 2);

  const pts: BezierPoint[] = [];
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / count;
    pts.push({
      id: makePointId(i),
      x: round2(cx + rx * Math.cos(angle)),
      y: round2(cy + ry * Math.sin(angle)),
      kind: "corner",
    });
  }
  return pts;
}

export function generatePolygonPath(w: number, h: number, sides = 6): string {
  const pts = generatePolygonPoints(w, h, sides);
  return bezierPointsToPathData(pts, true);
}

export function generateStarPoints(
  w: number,
  h: number,
  points = 5,
  innerRadiusRatio = 0.45
): BezierPoint[] {
  const spikes = Math.max(3, Math.min(24, Math.round(points)));
  const ratio = Math.max(0.12, Math.min(0.92, innerRadiusRatio));
  const cx = w / 2;
  const cy = h / 2;
  const rxOuter = Math.max(1, w / 2 - 2);
  const ryOuter = Math.max(1, h / 2 - 2);
  const rxInner = rxOuter * ratio;
  const ryInner = ryOuter * ratio;

  const pts: BezierPoint[] = [];
  const total = spikes * 2;
  for (let i = 0; i < total; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / spikes;
    const isOuter = i % 2 === 0;
    const rx = isOuter ? rxOuter : rxInner;
    const ry = isOuter ? ryOuter : ryInner;
    pts.push({
      id: makePointId(i),
      x: round2(cx + rx * Math.cos(angle)),
      y: round2(cy + ry * Math.sin(angle)),
      kind: "corner",
    });
  }
  return pts;
}

export function generateStarPath(
  w: number,
  h: number,
  points = 5,
  innerRadiusRatio = 0.45
): string {
  const pts = generateStarPoints(w, h, points, innerRadiusRatio);
  return bezierPointsToPathData(pts, true);
}

function generateEllipseBezierPoints(w: number, h: number): BezierPoint[] {
  const rx = w / 2;
  const ry = h / 2;
  const kx = rx * 0.5522847498;
  const ky = ry * 0.5522847498;
  return [
    {
      id: makePointId(0),
      x: round2(rx),
      y: 0,
      handleIn: { x: round2(rx - kx), y: 0 },
      handleOut: { x: round2(rx + kx), y: 0 },
      kind: "smooth",
    },
    {
      id: makePointId(1),
      x: round2(w),
      y: round2(ry),
      handleIn: { x: round2(w), y: round2(ry - ky) },
      handleOut: { x: round2(w), y: round2(ry + ky) },
      kind: "smooth",
    },
    {
      id: makePointId(2),
      x: round2(rx),
      y: round2(h),
      handleIn: { x: round2(rx + kx), y: round2(h) },
      handleOut: { x: round2(rx - kx), y: round2(h) },
      kind: "smooth",
    },
    {
      id: makePointId(3),
      x: 0,
      y: round2(ry),
      handleIn: { x: 0, y: round2(ry + ky) },
      handleOut: { x: 0, y: round2(ry - ky) },
      kind: "smooth",
    },
  ];
}

function generateRectBezierPoints(w: number, h: number): BezierPoint[] {
  return [
    { id: makePointId(0), x: 0, y: 0, kind: "corner" },
    { id: makePointId(1), x: round2(w), y: 0, kind: "corner" },
    { id: makePointId(2), x: round2(w), y: round2(h), kind: "corner" },
    { id: makePointId(3), x: 0, y: round2(h), kind: "corner" },
  ];
}

export function createVectorPreset(
  kind: VectorShapeKind,
  size?: number | { width: number; height: number }
): VectorSpec {
  const resolveSize = (defaultW: number, defaultH: number) => {
    if (typeof size === "number") {
      return { width: size, height: Math.round((size * defaultH) / defaultW) };
    }
    if (size) {
      return { width: Math.max(8, size.width), height: Math.max(8, size.height) };
    }
    return { width: defaultW, height: defaultH };
  };

  switch (kind) {
    case "rect": {
      const vb = resolveSize(120, 84);
      const cornerRadius = Math.min(12, Math.round(Math.min(vb.width, vb.height) * 0.16));
      return {
        shapeKind: "rect",
        viewBox: vb,
        pathData: generateRectPath(vb.width, vb.height, cornerRadius),
        points: generateRectBezierPoints(vb.width, vb.height),
        closed: true,
        cornerRadius,
        fill: "var(--color-accent)",
        stroke: "none",
        strokeWidth: 0,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      };
    }

    case "ellipse": {
      const vb = resolveSize(96, 96);
      const points = generateEllipseBezierPoints(vb.width, vb.height);
      return {
        shapeKind: "ellipse",
        viewBox: vb,
        pathData: generateEllipsePath(vb.width, vb.height),
        points,
        closed: true,
        fill: "var(--color-accent)",
        stroke: "none",
        strokeWidth: 0,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      };
    }

    case "line": {
      const vb = resolveSize(140, 24);
      const cy = round2(vb.height / 2);
      const points: BezierPoint[] = [
        { id: makePointId(0), x: 4, y: cy, kind: "corner" },
        { id: makePointId(1), x: round2(vb.width - 4), y: cy, kind: "corner" },
      ];
      return {
        shapeKind: "line",
        viewBox: vb,
        pathData: generateLinePath(vb.width, vb.height),
        points,
        closed: false,
        fill: "none",
        stroke: "var(--color-text)",
        strokeWidth: 2,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      };
    }

    case "arrow": {
      const vb = resolveSize(140, 32);
      return {
        shapeKind: "arrow",
        viewBox: vb,
        pathData: generateArrowPath(vb.width, vb.height),
        closed: false,
        fill: "none",
        stroke: "var(--color-text)",
        strokeWidth: 2,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      };
    }

    case "polygon": {
      const vb = resolveSize(96, 96);
      const sides = 6;
      const points = generatePolygonPoints(vb.width, vb.height, sides);
      return {
        shapeKind: "polygon",
        viewBox: vb,
        pathData: bezierPointsToPathData(points, true),
        points,
        closed: true,
        sides,
        fill: "var(--color-accent)",
        stroke: "none",
        strokeWidth: 0,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      };
    }

    case "star": {
      const vb = resolveSize(96, 96);
      const sides = 5;
      const innerRadius = 0.45;
      const points = generateStarPoints(vb.width, vb.height, sides, innerRadius);
      return {
        shapeKind: "star",
        viewBox: vb,
        pathData: bezierPointsToPathData(points, true),
        points,
        closed: true,
        sides,
        innerRadius,
        fill: "var(--color-accent)",
        stroke: "none",
        strokeWidth: 0,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      };
    }

    case "icon": {
      const vb = resolveSize(24, 24);
      return {
        shapeKind: "icon",
        viewBox: vb,
        pathData:
          "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3zM5 3v4M3 5h4M19 17v4M17 19h4",
        closed: false,
        iconName: "Sparkles",
        fill: "none",
        stroke: "var(--color-text)",
        strokeWidth: 1.75,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      };
    }

    case "path":
    default: {
      const vb = resolveSize(120, 96);
      const points: BezierPoint[] = [
        {
          id: makePointId(0),
          x: round2(vb.width * 0.5),
          y: round2(vb.height * 0.1),
          handleIn: { x: round2(vb.width * 0.25), y: round2(vb.height * 0.1) },
          handleOut: { x: round2(vb.width * 0.75), y: round2(vb.height * 0.1) },
          kind: "smooth",
        },
        {
          id: makePointId(1),
          x: round2(vb.width * 0.88),
          y: round2(vb.height * 0.56),
          handleIn: { x: round2(vb.width * 0.94), y: round2(vb.height * 0.32) },
          handleOut: { x: round2(vb.width * 0.82), y: round2(vb.height * 0.82) },
          kind: "smooth",
        },
        {
          id: makePointId(2),
          x: round2(vb.width * 0.12),
          y: round2(vb.height * 0.56),
          handleIn: { x: round2(vb.width * 0.2), y: round2(vb.height * 0.86) },
          handleOut: { x: round2(vb.width * 0.06), y: round2(vb.height * 0.32) },
          kind: "smooth",
        },
      ];
      return {
        shapeKind: "path",
        viewBox: vb,
        pathData: bezierPointsToPathData(points, true),
        points,
        closed: true,
        fill: "var(--color-accent)",
        stroke: "none",
        strokeWidth: 0,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      };
    }
  }
}

export function regenerateParametricVector(spec: VectorSpec): {
  pathData: string;
  points?: BezierPoint[];
} {
  const { width, height } = spec.viewBox;
  switch (spec.shapeKind) {
    case "rect":
      return {
        pathData: generateRectPath(width, height, spec.cornerRadius ?? 0),
        points: generateRectBezierPoints(width, height),
      };
    case "ellipse":
      return {
        pathData: generateEllipsePath(width, height),
        points: generateEllipseBezierPoints(width, height),
      };
    case "polygon": {
      const pts = generatePolygonPoints(width, height, spec.sides ?? 6);
      return {
        pathData: bezierPointsToPathData(pts, true),
        points: pts,
      };
    }
    case "star": {
      const pts = generateStarPoints(width, height, spec.sides ?? 5, spec.innerRadius ?? 0.45);
      return {
        pathData: bezierPointsToPathData(pts, true),
        points: pts,
      };
    }
    case "line":
      return { pathData: generateLinePath(width, height), points: spec.points };
    case "arrow":
      return { pathData: generateArrowPath(width, height), points: spec.points };
    default:
      return { pathData: spec.pathData, points: spec.points };
  }
}

// ============================================================================
// Cubic Bézier Geometry
// ============================================================================

export function bezierPointsToPathData(points: BezierPoint[], closed: boolean): string {
  if (points.length === 0) return "";
  const first = points[0];
  const cmds: string[] = [`M ${round2(first.x)} ${round2(first.y)}`];

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    if (prev.handleOut || curr.handleIn) {
      const cp1 = prev.handleOut ?? { x: prev.x, y: prev.y };
      const cp2 = curr.handleIn ?? { x: curr.x, y: curr.y };
      cmds.push(
        `C ${round2(cp1.x)} ${round2(cp1.y)} ${round2(cp2.x)} ${round2(cp2.y)} ${round2(curr.x)} ${round2(curr.y)}`
      );
    } else {
      cmds.push(`L ${round2(curr.x)} ${round2(curr.y)}`);
    }
  }

  if (closed && points.length > 1) {
    const last = points[points.length - 1];
    if (last.handleOut || first.handleIn) {
      const cp1 = last.handleOut ?? { x: last.x, y: last.y };
      const cp2 = first.handleIn ?? { x: first.x, y: first.y };
      cmds.push(
        `C ${round2(cp1.x)} ${round2(cp1.y)} ${round2(cp2.x)} ${round2(cp2.y)} ${round2(first.x)} ${round2(first.y)}`
      );
    }
    cmds.push("Z");
  }

  return cmds.join(" ");
}

export function pathDataToDefaultPoints(
  viewBox: { width: number; height: number },
  pathData?: string
): BezierPoint[] {
  // Attempt to extract exact Bézier segments via Paper.js if pathData is provided
  if (pathData && pathData.trim().length > 0) {
    const extracted = extractBezierPointsFromPathData(pathData);
    if (extracted && extracted.points.length >= 2) {
      return extracted.points;
    }
  }

  const w = Math.max(16, viewBox.width);
  const h = Math.max(16, viewBox.height);
  const padX = Math.min(8, w * 0.08);
  const padY = Math.min(8, h * 0.08);

  return [
    { id: makePointId(0), x: round2(padX), y: round2(padY), kind: "corner" },
    { id: makePointId(1), x: round2(w - padX), y: round2(padY), kind: "corner" },
    { id: makePointId(2), x: round2(w - padX), y: round2(h - padY), kind: "corner" },
    { id: makePointId(3), x: round2(padX), y: round2(h - padY), kind: "corner" },
  ];
}

export interface NormalizedPathResult {
  points: BezierPoint[];
  pathData: string;
  viewBox: { width: number; height: number };
  width: number;
  height: number;
  originOffset: { x: number; y: number };
}

export function normalizePointsToViewBox(
  points: BezierPoint[],
  closed = true,
  padding = 6
): NormalizedPathResult {
  if (points.length === 0) {
    return {
      points: [],
      pathData: "",
      viewBox: { width: 64, height: 64 },
      width: 64,
      height: 64,
      originOffset: { x: 0, y: 0 },
    };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const include = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  for (const pt of points) {
    include(pt.x, pt.y);
    if (pt.handleIn) include(pt.handleIn.x, pt.handleIn.y);
    if (pt.handleOut) include(pt.handleOut.x, pt.handleOut.y);
  }

  const rawW = Math.max(1, maxX - minX);
  const rawH = Math.max(1, maxY - minY);
  const width = Math.max(24, Math.ceil(rawW + padding * 2));
  const height = Math.max(24, Math.ceil(rawH + padding * 2));

  // Center inside minimum box if path is very thin (e.g. a straight horizontal line)
  const extraX = Math.max(0, (width - (rawW + padding * 2)) / 2);
  const extraY = Math.max(0, (height - (rawH + padding * 2)) / 2);
  const shiftX = minX - padding - extraX;
  const shiftY = minY - padding - extraY;

  const translated: BezierPoint[] = points.map((pt) => ({
    ...pt,
    x: round2(pt.x - shiftX),
    y: round2(pt.y - shiftY),
    handleIn: pt.handleIn
      ? { x: round2(pt.handleIn.x - shiftX), y: round2(pt.handleIn.y - shiftY) }
      : null,
    handleOut: pt.handleOut
      ? { x: round2(pt.handleOut.x - shiftX), y: round2(pt.handleOut.y - shiftY) }
      : null,
  }));

  return {
    points: translated,
    pathData: bezierPointsToPathData(translated, closed),
    viewBox: { width, height },
    width,
    height,
    originOffset: { x: round2(shiftX), y: round2(shiftY) },
  };
}

// ============================================================================
// Headless Paper.js Scope & Boolean Operations
// ============================================================================

let cachedPaperScope: paper.PaperScope | null = null;

function getHeadlessPaperScope(): paper.PaperScope | null {
  if (typeof window === "undefined") return null;
  if (cachedPaperScope) return cachedPaperScope;
  try {
    // Load paper-core strictly on the client to avoid SSR JSDOM evaluation
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const paperMod = require("paper/dist/paper-core") as typeof paper;
    const scope = new paperMod.PaperScope();
    scope.setup(new scope.Size(1000, 1000));
    cachedPaperScope = scope;
    return scope;
  } catch {
    return null;
  }
}

export function extractBezierPointsFromPathData(
  pathData: string
): { points: BezierPoint[]; closed: boolean } | null {
  const scope = getHeadlessPaperScope();
  if (!scope) return null;

  try {
    scope.activate();
    const item = new scope.CompoundPath(pathData);
    const primaryPath = item.children.find(
      (child): child is paper.Path => child instanceof scope.Path && child.segments.length >= 2
    );
    if (!primaryPath) return null;

    const points: BezierPoint[] = primaryPath.segments.map((seg, idx) => {
      const px = seg.point.x;
      const py = seg.point.y;
      const hasIn = seg.handleIn && (Math.abs(seg.handleIn.x) > 0.05 || Math.abs(seg.handleIn.y) > 0.05);
      const hasOut =
        seg.handleOut && (Math.abs(seg.handleOut.x) > 0.05 || Math.abs(seg.handleOut.y) > 0.05);

      return {
        id: makePointId(idx),
        x: round2(px),
        y: round2(py),
        handleIn: hasIn ? { x: round2(px + seg.handleIn.x), y: round2(py + seg.handleIn.y) } : null,
        handleOut: hasOut
          ? { x: round2(px + seg.handleOut.x), y: round2(py + seg.handleOut.y) }
          : null,
        kind: hasIn || hasOut ? "smooth" : "corner",
      };
    });

    return {
      points,
      closed: primaryPath.closed,
    };
  } catch {
    return null;
  } finally {
    scope.project?.clear();
  }
}

export type VectorBooleanOp = "unite" | "subtract" | "intersect" | "exclude";

export interface BooleanPathInput {
  pathData: string;
  viewBox: { width: number; height: number };
  offsetX?: number;
  offsetY?: number;
  width: number;
  height: number;
}

export function runVectorBooleanOp(
  paths: BooleanPathInput[],
  op: VectorBooleanOp
): { pathData: string; viewBox: { width: number; height: number } } | null {
  if (paths.length < 2) return null;

  const scope = getHeadlessPaperScope();
  if (!scope) return null;

  try {
    scope.activate();
    const paperItems: paper.PathItem[] = [];

    for (const input of paths) {
      if (!input.pathData || input.pathData.trim().length === 0) continue;
      const item = new scope.CompoundPath(input.pathData);
      if (item.isEmpty()) continue;

      const vbW = Math.max(0.01, input.viewBox.width || 100);
      const vbH = Math.max(0.01, input.viewBox.height || 100);
      const targetW = Math.max(1, input.width || vbW);
      const targetH = Math.max(1, input.height || vbH);

      item.scale(targetW / vbW, targetH / vbH, new scope.Point(0, 0));
      item.translate(new scope.Point(input.offsetX ?? 0, input.offsetY ?? 0));
      paperItems.push(item);
    }

    if (paperItems.length < 2) return null;

    let result: paper.PathItem = paperItems[0];
    for (let i = 1; i < paperItems.length; i++) {
      const next = paperItems[i];
      let combined: paper.PathItem;
      switch (op) {
        case "unite":
          combined = result.unite(next);
          break;
        case "subtract":
          combined = result.subtract(next);
          break;
        case "intersect":
          combined = result.intersect(next);
          break;
        case "exclude":
          combined = result.exclude(next);
          break;
      }
      result = combined;
      if (!result || result.isEmpty()) return null;
    }

    const bounds = result.bounds;
    if (!bounds || bounds.width < 0.1 || bounds.height < 0.1) {
      return null;
    }

    result.translate(new scope.Point(-bounds.x, -bounds.y));
    const pathData = result.pathData;
    if (!pathData || pathData.trim().length === 0) return null;

    return {
      pathData,
      viewBox: {
        width: Math.max(1, round2(bounds.width)),
        height: Math.max(1, round2(bounds.height)),
      },
    };
  } catch {
    return null;
  } finally {
    scope.project?.clear();
  }
}

// ============================================================================
// SVG Paste / Import Sanitizer
// ============================================================================

export interface ParsedSvgResult {
  viewBox: { width: number; height: number };
  pathData: string;
  rawSvgInner?: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  name?: string;
}

const DISALLOWED_TAGS = new Set([
  "script",
  "foreignobject",
  "iframe",
  "object",
  "embed",
  "style",
  "animate",
  "animatemotion",
  "animatetransform",
  "set",
]);

function isBindableColor(val: string | null | undefined): boolean {
  if (!val) return false;
  const trimmed = val.trim().toLowerCase();
  return (
    trimmed.length > 0 &&
    trimmed !== "none" &&
    trimmed !== "transparent" &&
    !trimmed.startsWith("url(") &&
    !trimmed.startsWith("var(")
  );
}

function parseNumericAttr(val: string | null): number | null {
  if (!val) return null;
  const parsed = parseFloat(val.replace(/[^0-9.+-]/g, ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function shapeElementToPathData(el: Element): string | null {
  const tag = el.tagName.toLowerCase();
  if (tag === "path") {
    return el.getAttribute("d");
  }
  if (tag === "rect") {
    const x = parseFloat(el.getAttribute("x") ?? "0") || 0;
    const y = parseFloat(el.getAttribute("y") ?? "0") || 0;
    const w = parseFloat(el.getAttribute("width") ?? "0") || 0;
    const h = parseFloat(el.getAttribute("height") ?? "0") || 0;
    const rx = parseFloat(el.getAttribute("rx") ?? el.getAttribute("ry") ?? "0") || 0;
    if (w <= 0 || h <= 0) return null;
    if (rx <= 0) {
      return `M ${round2(x)} ${round2(y)} H ${round2(x + w)} V ${round2(y + h)} H ${round2(x)} Z`;
    }
    const r = Math.min(rx, w / 2, h / 2);
    return `M ${round2(x + r)} ${round2(y)} H ${round2(x + w - r)} A ${round2(r)} ${round2(r)} 0 0 1 ${round2(x + w)} ${round2(y + r)} V ${round2(y + h - r)} A ${round2(r)} ${round2(r)} 0 0 1 ${round2(x + w - r)} ${round2(y + h)} H ${round2(x + r)} A ${round2(r)} ${round2(r)} 0 0 1 ${round2(x)} ${round2(y + h - r)} V ${round2(y + r)} A ${round2(r)} ${round2(r)} 0 0 1 ${round2(x + r)} ${round2(y)} Z`;
  }
  if (tag === "circle") {
    const cx = parseFloat(el.getAttribute("cx") ?? "0") || 0;
    const cy = parseFloat(el.getAttribute("cy") ?? "0") || 0;
    const r = parseFloat(el.getAttribute("r") ?? "0") || 0;
    if (r <= 0) return null;
    return `M ${round2(cx)} ${round2(cy - r)} A ${round2(r)} ${round2(r)} 0 1 0 ${round2(cx)} ${round2(cy + r)} A ${round2(r)} ${round2(r)} 0 1 0 ${round2(cx)} ${round2(cy - r)} Z`;
  }
  if (tag === "ellipse") {
    const cx = parseFloat(el.getAttribute("cx") ?? "0") || 0;
    const cy = parseFloat(el.getAttribute("cy") ?? "0") || 0;
    const rx = parseFloat(el.getAttribute("rx") ?? "0") || 0;
    const ry = parseFloat(el.getAttribute("ry") ?? "0") || 0;
    if (rx <= 0 || ry <= 0) return null;
    return `M ${round2(cx)} ${round2(cy - ry)} A ${round2(rx)} ${round2(ry)} 0 1 0 ${round2(cx)} ${round2(cy + ry)} A ${round2(rx)} ${round2(ry)} 0 1 0 ${round2(cx)} ${round2(cy - ry)} Z`;
  }
  if (tag === "line") {
    const x1 = parseFloat(el.getAttribute("x1") ?? "0") || 0;
    const y1 = parseFloat(el.getAttribute("y1") ?? "0") || 0;
    const x2 = parseFloat(el.getAttribute("x2") ?? "0") || 0;
    const y2 = parseFloat(el.getAttribute("y2") ?? "0") || 0;
    return `M ${round2(x1)} ${round2(y1)} L ${round2(x2)} ${round2(y2)}`;
  }
  if (tag === "polygon" || tag === "polyline") {
    const raw = (el.getAttribute("points") ?? "").trim();
    const nums = raw
      .split(/[\s,]+/)
      .map((s) => parseFloat(s))
      .filter((n) => Number.isFinite(n));
    if (nums.length < 4) return null;
    const parts: string[] = [`M ${round2(nums[0])} ${round2(nums[1])}`];
    for (let i = 2; i < nums.length - 1; i += 2) {
      parts.push(`L ${round2(nums[i])} ${round2(nums[i + 1])}`);
    }
    if (tag === "polygon") parts.push("Z");
    return parts.join(" ");
  }
  return null;
}

function sanitizeSvgTree(
  el: Element,
  bindAccentToken: boolean,
  accentToken: string
): void {
  // Remove disallowed child elements first
  const children = Array.from(el.children);
  for (const child of children) {
    if (DISALLOWED_TAGS.has(child.tagName.toLowerCase())) {
      child.remove();
      continue;
    }
    sanitizeSvgTree(child, bindAccentToken, accentToken);
  }

  // Strip unsafe attributes & optionally rebind hardcoded colors
  const attrs = Array.from(el.attributes);
  for (const attr of attrs) {
    const name = attr.name.toLowerCase();
    const val = attr.value.trim();

    if (name.startsWith("on")) {
      el.removeAttribute(attr.name);
      continue;
    }
    if (
      (name === "href" || name === "xlink:href") &&
      (val.toLowerCase().startsWith("javascript:") || val.toLowerCase().startsWith("data:text/html"))
    ) {
      el.removeAttribute(attr.name);
      continue;
    }
    if (name === "style") {
      // Remove expression/url/javascript injections from inline style
      if (/javascript:|expression\(|@import/i.test(val)) {
        el.removeAttribute(attr.name);
      }
      continue;
    }

    if (bindAccentToken) {
      if (name === "fill" && isBindableColor(val)) {
        el.setAttribute("fill", accentToken);
      }
      if (name === "stroke" && isBindableColor(val)) {
        el.setAttribute("stroke", accentToken);
      }
    }
  }
}

export function parseAndSanitizeSvg(
  rawSvg: string,
  options?: { bindAccentToken?: boolean; accentToken?: string }
): ParsedSvgResult | null {
  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    return null;
  }

  const trimmed = rawSvg.trim();
  if (!trimmed) return null;

  const bindAccentToken = options?.bindAccentToken ?? true;
  const accentToken = options?.accentToken ?? "var(--color-accent)";

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(trimmed, "image/svg+xml");
    const parseError = doc.querySelector("parsererror");
    const svg = doc.querySelector("svg");
    if (parseError || !svg) return null;

    // Parse viewBox or fallback to width/height
    let minX = 0;
    let minY = 0;
    let vbWidth = 24;
    let vbHeight = 24;

    const vbAttr = svg.getAttribute("viewBox");
    if (vbAttr) {
      const parts = vbAttr
        .trim()
        .split(/[\s,]+/)
        .map((n) => parseFloat(n));
      if (parts.length === 4 && parts.every((n) => Number.isFinite(n)) && parts[2] > 0 && parts[3] > 0) {
        [minX, minY, vbWidth, vbHeight] = parts;
      }
    } else {
      const wAttr = parseNumericAttr(svg.getAttribute("width"));
      const hAttr = parseNumericAttr(svg.getAttribute("height"));
      if (wAttr && hAttr) {
        vbWidth = wAttr;
        vbHeight = hAttr;
      }
    }

    // Read root paint defaults before sanitizing
    const rootFillAttr = svg.getAttribute("fill");
    const rootStrokeAttr = svg.getAttribute("stroke");
    const rootStrokeWidthAttr = parseFloat(svg.getAttribute("stroke-width") ?? "");

    // Sanitize recursively
    sanitizeSvgTree(svg, bindAccentToken, accentToken);

    const shapeEls = Array.from(
      svg.querySelectorAll("path, rect, circle, ellipse, polygon, polyline, line")
    );
    if (shapeEls.length === 0) return null;

    const firstShape = shapeEls[0];
    const firstPathData = shapeElementToPathData(firstShape) ?? "";

    // Determine effective fill / stroke
    const rawFill = firstShape.getAttribute("fill") ?? rootFillAttr;
    const rawStroke = firstShape.getAttribute("stroke") ?? rootStrokeAttr;
    const rawStrokeW =
      parseFloat(firstShape.getAttribute("stroke-width") ?? "") ||
      (Number.isFinite(rootStrokeWidthAttr) ? rootStrokeWidthAttr : 0);

    let fill = rawFill ?? "currentColor";
    let stroke = rawStroke ?? "none";
    const strokeWidth = stroke !== "none" ? (rawStrokeW > 0 ? rawStrokeW : 1.75) : 0;

    if (bindAccentToken) {
      if (isBindableColor(fill) || fill === "currentColor") {
        fill = accentToken;
      }
      if (isBindableColor(stroke) || stroke === "currentColor") {
        stroke = accentToken;
      }
    }

    // Check if this is a clean single untransformed <path> at (0,0)
    const isSingleCleanPath =
      shapeEls.length === 1 &&
      firstShape.tagName.toLowerCase() === "path" &&
      !firstShape.getAttribute("transform") &&
      Math.abs(minX) < 0.01 &&
      Math.abs(minY) < 0.01 &&
      svg.querySelectorAll("defs, linearGradient, radialGradient, clipPath, mask, g[transform]").length === 0;

    let rawSvgInner: string | undefined;
    if (!isSingleCleanPath) {
      const serializer = new XMLSerializer();
      const serializedChildren = Array.from(svg.childNodes)
        .map((node) => serializer.serializeToString(node))
        .join("")
        .replace(/\s+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, "");

      rawSvgInner =
        Math.abs(minX) > 0.01 || Math.abs(minY) > 0.01
          ? `<g transform="translate(${round2(-minX)}, ${round2(-minY)})">${serializedChildren}</g>`
          : serializedChildren;
    }

    const titleEl = svg.querySelector("title");
    const name = titleEl?.textContent?.trim() || undefined;

    return {
      viewBox: { width: round2(vbWidth), height: round2(vbHeight) },
      pathData: firstPathData,
      rawSvgInner,
      fill,
      stroke,
      strokeWidth,
      name,
    };
  } catch {
    return null;
  }
}
