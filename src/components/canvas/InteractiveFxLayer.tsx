"use client";

import React, { useEffect, useRef } from "react";
import type { InteractiveFxSpec } from "@/types/document";

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function parseColorToRgb(raw: string, el: HTMLElement | null): Rgb {
  let str = raw.trim();
  if (str.startsWith("var(") && el) {
    const varName = str.slice(4, -1).split(",")[0].trim();
    const resolved = getComputedStyle(el).getPropertyValue(varName).trim();
    if (resolved) str = resolved;
  }

  // Hex (#RGB or #RRGGBB)
  const hex = str.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
    };
  }

  // rgb(...) / rgba(...)
  const rgbMatch = str.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (rgbMatch) {
    return {
      r: Number(rgbMatch[1]),
      g: Number(rgbMatch[2]),
      b: Number(rgbMatch[3]),
    };
  }

  // Fallback crisp white / light indigo
  return { r: 255, g: 255, b: 255 };
}

function pickAutoFxColor(parentEl: HTMLElement | null, explicit?: string): Rgb {
  if (explicit) return parseColorToRgb(explicit, parentEl);
  if (parentEl) {
    const bg = getComputedStyle(parentEl).backgroundColor;
    const parsed = parseColorToRgb(bg, parentEl);
    // Perceived luminance — use luminous white on dark/accent surfaces, indigo accent on light surfaces
    const lum = (0.299 * parsed.r + 0.587 * parsed.g + 0.114 * parsed.b) / 255;
    if (lum < 0.58) {
      return { r: 255, g: 255, b: 255 };
    }
    return parseColorToRgb("var(--color-accent)", parentEl);
  }
  return { r: 79, g: 70, b: 229 };
}

export interface InteractiveFxLayerProps {
  fx: InteractiveFxSpec;
}

/**
 * Approved Studio Interactive Canvas FX runtime.
 * Attaches pointer listeners to its parent container while keeping the canvas `pointer-events: none`
 * so buttons, links, text selection, and Agentation pins stay 100% unobstructed.
 */
export const InteractiveFxLayer: React.FC<InteractiveFxLayerProps> = ({ fx }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = Math.max(1, parent.clientWidth);
    let height = Math.max(1, parent.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = Math.max(1, parent.clientWidth);
      height = Math.max(1, parent.clientHeight);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(parent);

    const primaryRgb = pickAutoFxColor(parent, fx.color);
    const secondaryRgb = fx.secondaryColor
      ? parseColorToRgb(fx.secondaryColor, parent)
      : {
          r: Math.min(255, Math.round(primaryRgb.r * 0.7 + 99)),
          g: Math.min(255, Math.round(primaryRgb.g * 0.7 + 102)),
          b: Math.min(255, Math.round(primaryRgb.b * 0.7 + 241)),
        };

    const intensity = fx.intensity ?? 0.82;
    const speed = fx.speed ?? 1.0;
    const interactive = fx.interactive !== false;
    const cellSize = fx.cellSize ?? (fx.kind === "pixel-grid" ? 18 : 22);

    const pointer = {
      x: -9999,
      y: -9999,
      smoothX: width * 0.5,
      smoothY: height * 0.5,
      active: false,
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!interactive) return;
      const rect = parent.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
      pointer.x = -9999;
      pointer.y = -9999;
    };

    parent.addEventListener("pointermove", onPointerMove, { passive: true });
    parent.addEventListener("pointerleave", onPointerLeave, { passive: true });

    // Persistent cell heat map for pixel-grid trail decay
    const pixelHeat = new Map<string, number>();

    // Particle state
    const particles = Array.from({ length: 28 }, (_, i) => {
      const seed = (i + 1) * 9301;
      return {
        x: ((seed * 17) % 1000) / 1000,
        y: ((seed * 31) % 1000) / 1000,
        vx: ((((seed * 13) % 100) / 100) - 0.5) * 0.00045 * speed,
        vy: ((((seed * 29) % 100) / 100) - 0.5) * 0.00045 * speed,
        size: 1.5 + (i % 3) * 0.85,
      };
    });

    const startTime = performance.now();

    const frame = (now: number) => {
      const t = ((now - startTime) / 1000) * speed;
      ctx.clearRect(0, 0, width, height);

      if (pointer.active) {
        pointer.smoothX += (pointer.x - pointer.smoothX) * 0.16;
        pointer.smoothY += (pointer.y - pointer.smoothY) * 0.16;
      } else {
        // Subtle autonomous idle drift so effects feel alive even before hover
        const idleX = width * (0.5 + 0.28 * Math.sin(t * 0.65));
        const idleY = height * (0.5 + 0.24 * Math.cos(t * 0.5));
        pointer.smoothX += (idleX - pointer.smoothX) * 0.03;
        pointer.smoothY += (idleY - pointer.smoothY) * 0.03;
      }

      const { r, g, b } = primaryRgb;
      const { r: r2, g: g2, b: b2 } = secondaryRgb;

      if (fx.kind === "pixel-grid") {
        const cols = Math.ceil(width / cellSize);
        const rows = Math.ceil(height / cellSize);
        const radius = cellSize * 4.2;

        // Heat cells under cursor
        if (pointer.active) {
          const pc = Math.floor(pointer.x / cellSize);
          const pr = Math.floor(pointer.y / cellSize);
          for (let dr = -4; dr <= 4; dr++) {
            for (let dc = -4; dc <= 4; dc++) {
              const cc = pc + dc;
              const rr = pr + dr;
              if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
              const cx = (cc + 0.5) * cellSize;
              const cy = (rr + 0.5) * cellSize;
              const dist = Math.hypot(cx - pointer.x, cy - pointer.y);
              if (dist < radius) {
                const boost = Math.pow(1 - dist / radius, 1.55);
                const key = `${cc},${rr}`;
                pixelHeat.set(key, Math.min(1, Math.max(pixelHeat.get(key) ?? 0, boost)));
              }
            }
          }
        }

        // Draw crisp pixel lattice + ambient pulse + cursor trail
        const gap = Math.max(2, Math.round(cellSize * 0.14));
        const inner = Math.max(4, cellSize - gap);

        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            const key = `${col},${row}`;
            let heat = pixelHeat.get(key) ?? 0;
            if (heat > 0.01) {
              heat *= 0.94;
              if (heat < 0.015) pixelHeat.delete(key);
              else pixelHeat.set(key, heat);
            }

            // Deterministic organic shimmer wave across pixels
            const hash = Math.sin(col * 12.9898 + row * 78.233) * 43758.5453;
            const phase = hash - Math.floor(hash);
            const shimmer = Math.max(0, Math.sin(t * 1.4 + phase * Math.PI * 2) - 0.65) * 0.55;

            const baseAlpha = 0.055 * intensity;
            const alpha = Math.min(0.88, baseAlpha + shimmer * 0.24 * intensity + heat * 0.68 * intensity);

            ctx.fillStyle =
              heat > 0.45
                ? `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`
                : `rgba(${Math.round((r + r2) / 2)}, ${Math.round((g + g2) / 2)}, ${Math.round(
                    (b + b2) / 2
                  )}, ${alpha.toFixed(3)})`;
            ctx.fillRect(
              col * cellSize + gap / 2,
              row * cellSize + gap / 2,
              inner,
              inner
            );
          }
        }
      } else if (fx.kind === "dot-matrix") {
        const cols = Math.ceil(width / cellSize);
        const rows = Math.ceil(height / cellSize);
        const radius = cellSize * 5.2;

        for (let row = 0; row <= rows; row++) {
          for (let col = 0; col <= cols; col++) {
            const x = col * cellSize + cellSize * 0.5;
            const y = row * cellSize + cellSize * 0.5;
            const dist = Math.hypot(x - pointer.smoothX, y - pointer.smoothY);
            const prox = Math.max(0, 1 - dist / radius);
            const wave = 0.5 + 0.5 * Math.sin(t * 1.8 - dist * 0.025);
            const dotR = 1.4 + prox * 3.1 * intensity + wave * 0.35;
            const alpha = Math.min(0.9, (0.14 + prox * 0.68 + wave * 0.08) * intensity);

            ctx.beginPath();
            ctx.arc(x, y, dotR, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
            ctx.fill();
          }
        }
      } else if (fx.kind === "spotlight") {
        const rad = Math.max(width, height) * 0.55;
        const grad = ctx.createRadialGradient(
          pointer.smoothX,
          pointer.smoothY,
          0,
          pointer.smoothX,
          pointer.smoothY,
          rad
        );
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(0.42 * intensity).toFixed(3)})`);
        grad.addColorStop(0.45, `rgba(${r2}, ${g2}, ${b2}, ${(0.16 * intensity).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      } else if (fx.kind === "gradient-mesh") {
        const orbs = [
          {
            x: width * (0.28 + 0.18 * Math.sin(t * 0.7)),
            y: height * (0.35 + 0.18 * Math.cos(t * 0.6)),
            rad: Math.max(width, height) * 0.55,
            rgb: primaryRgb,
          },
          {
            x: width * (0.74 + 0.16 * Math.cos(t * 0.55)),
            y: height * (0.65 + 0.2 * Math.sin(t * 0.8)),
            rad: Math.max(width, height) * 0.5,
            rgb: secondaryRgb,
          },
          {
            x: pointer.smoothX,
            y: pointer.smoothY,
            rad: Math.max(width, height) * 0.4,
            rgb: primaryRgb,
          },
        ];
        for (const orb of orbs) {
          const grad = ctx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, orb.rad);
          grad.addColorStop(
            0,
            `rgba(${orb.rgb.r}, ${orb.rgb.g}, ${orb.rgb.b}, ${(0.34 * intensity).toFixed(3)})`
          );
          grad.addColorStop(1, `rgba(${orb.rgb.r}, ${orb.rgb.g}, ${orb.rgb.b}, 0)`);
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, width, height);
        }
      } else if (fx.kind === "grid-ripple") {
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(0.12 * intensity).toFixed(3)})`;
        ctx.lineWidth = 1;
        for (let x = 0; x <= width; x += cellSize) {
          ctx.beginPath();
          ctx.moveTo(x + 0.5, 0);
          ctx.lineTo(x + 0.5, height);
          ctx.stroke();
        }
        for (let y = 0; y <= height; y += cellSize) {
          ctx.beginPath();
          ctx.moveTo(0, y + 0.5);
          ctx.lineTo(width, y + 0.5);
          ctx.stroke();
        }
        // Illuminated ripple ring around pointer
        const rippleR = ((t * 48) % 130) + 18;
        const rippleAlpha = Math.max(0, 1 - rippleR / 150) * 0.45 * intensity;
        ctx.beginPath();
        ctx.arc(pointer.smoothX, pointer.smoothY, rippleR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${rippleAlpha.toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        const glow = ctx.createRadialGradient(
          pointer.smoothX,
          pointer.smoothY,
          0,
          pointer.smoothX,
          pointer.smoothY,
          cellSize * 4.5
        );
        glow.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(0.32 * intensity).toFixed(3)})`);
        glow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, height);
      } else if (fx.kind === "particles") {
        for (const p of particles) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0) p.x = 1;
          if (p.x > 1) p.x = 0;
          if (p.y < 0) p.y = 1;
          if (p.y > 1) p.y = 0;

          let px = p.x * width;
          let py = p.y * height;
          const dx = pointer.smoothX - px;
          const dy = pointer.smoothY - py;
          const dist = Math.hypot(dx, dy);
          if (pointer.active && dist < 110 && dist > 1) {
            px -= (dx / dist) * (1 - dist / 110) * 14;
            py -= (dy / dist) * (1 - dist / 110) * 14;
          }

          ctx.beginPath();
          ctx.arc(px, py, p.size, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(0.48 * intensity).toFixed(3)})`;
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      parent.removeEventListener("pointermove", onPointerMove);
      parent.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [fx.kind, fx.color, fx.secondaryColor, fx.cellSize, fx.intensity, fx.speed, fx.interactive]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-studio-fx={fx.kind}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 0,
      }}
    />
  );
};
