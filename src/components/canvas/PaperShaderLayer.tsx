"use client";

import React, { Component, useEffect, useMemo, useRef, useState } from "react";
import {
  Dithering,
  DotGrid,
  DotOrbit,
  GodRays,
  GrainGradient,
  LiquidMetal,
  MeshGradient,
  Metaballs,
  NeuroNoise,
  PulsingBorder,
  SmokeRing,
  Warp,
} from "@paper-design/shaders-react";
import type { PaperShaderSpec } from "@/types/document";

class ShaderErrorBoundary extends Component<
  { fallbackBg?: string; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) {
      return (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            zIndex: 0,
            background:
              this.props.fallbackBg ||
              "radial-gradient(circle at 25% 25%, rgba(79,70,229,0.55), rgba(147,51,234,0.35) 55%, rgba(15,23,42,0.92))",
          }}
        />
      );
    }
    return this.props.children;
  }
}

function resolveCssColor(raw: string, el: HTMLElement | null, fallback: string): string {
  const s = raw?.trim();
  if (!s) return fallback;
  if (s.startsWith("var(") && el && typeof window !== "undefined") {
    const varName = s.slice(4, -1).split(",")[0].trim();
    const resolved = getComputedStyle(el).getPropertyValue(varName).trim();
    if (resolved) return resolved;
  }
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s) || /^rgba?\(/i.test(s)) {
    return s;
  }
  return fallback;
}

const DEFAULT_PALETTE = ["#4F46E5", "#9333EA", "#0F172A", "#38BDF8"];

export interface PaperShaderLayerProps {
  shader: PaperShaderSpec;
}

/**
 * Approved Paper Shaders (`@paper-design/shaders-react`) GPU WebGL background layer.
 * Resolves Design System CSS custom properties into concrete WebGL colors automatically.
 */
export const PaperShaderLayer: React.FC<PaperShaderLayerProps> = ({ shader }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const resolved = useMemo(() => {
    const el = hostRef.current;
    const rawColors =
      shader.colors && shader.colors.length > 0 ? shader.colors : DEFAULT_PALETTE;
    const colors = rawColors.map((c, idx) =>
      resolveCssColor(c, el, DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length])
    );
    const colorBack = resolveCssColor(shader.colorBack ?? "#0F172A", el, "#0F172A");
    const colorFront = resolveCssColor(
      shader.colorFront ?? colors[0] ?? "#4F46E5",
      el,
      "#4F46E5"
    );
    return { colors, colorBack, colorFront };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, shader.colors, shader.colorBack, shader.colorFront]);

  const speed = shader.speed ?? 0.85;
  const scale = shader.scale ?? 1.0;
  const distortion = shader.distortion ?? 0.65;
  const swirl = shader.swirl ?? 0.25;
  const softness = shader.softness ?? 0.5;
  const intensity = shader.intensity ?? 0.65;
  const noise = shader.noise ?? 0.22;
  const size = shader.size ?? 2.0;
  const opacity = shader.opacity ?? 1.0;

  const commonStyle: React.CSSProperties = {
    width: "100%",
    height: "100%",
    display: "block",
  };

  const renderShader = () => {
    switch (shader.kind) {
      case "mesh-gradient":
        return (
          <MeshGradient
            style={commonStyle}
            colors={resolved.colors}
            speed={speed}
            scale={scale}
            distortion={distortion}
            swirl={swirl}
          />
        );
      case "grain-gradient":
        return (
          <GrainGradient
            style={commonStyle}
            colorBack={resolved.colorBack}
            colors={resolved.colors}
            speed={speed}
            scale={scale}
            softness={softness}
            intensity={intensity}
            noise={noise}
          />
        );
      case "dithering":
        return (
          <Dithering
            style={commonStyle}
            colorBack={resolved.colorBack}
            colorFront={resolved.colorFront}
            speed={speed}
            scale={scale}
            size={size}
          />
        );
      case "dot-orbit":
        return (
          <DotOrbit
            style={commonStyle}
            colorBack={resolved.colorBack}
            colors={resolved.colors}
            speed={speed}
            scale={scale}
            size={Math.min(2, size * 0.5)}
          />
        );
      case "dot-grid":
        return (
          <DotGrid
            style={commonStyle}
            colorBack={resolved.colorBack}
            colorFill={resolved.colorFront}
            scale={scale}
            size={size}
          />
        );
      case "warp":
        return (
          <Warp
            style={commonStyle}
            colors={resolved.colors}
            speed={speed}
            scale={scale}
            softness={softness}
            distortion={distortion}
            swirl={swirl}
          />
        );
      case "neuro-noise":
        return (
          <NeuroNoise
            style={commonStyle}
            colorBack={resolved.colorBack}
            colorMid={resolved.colors[1] ?? resolved.colorFront}
            colorFront={resolved.colorFront}
            speed={speed}
            scale={scale}
          />
        );
      case "liquid-metal":
        return (
          <LiquidMetal
            style={commonStyle}
            colorBack={resolved.colorBack}
            colorTint={resolved.colorFront}
            speed={speed}
            scale={scale}
            distortion={Math.min(0.4, distortion * 0.3)}
            softness={softness}
          />
        );
      case "god-rays":
        return (
          <GodRays
            style={commonStyle}
            colorBack={resolved.colorBack}
            colorBloom={resolved.colors[0] ?? "#4F46E5"}
            colors={resolved.colors}
            speed={speed}
            scale={scale}
            intensity={intensity}
          />
        );
      case "smoke-ring":
        return (
          <SmokeRing
            style={commonStyle}
            colorBack={resolved.colorBack}
            colors={resolved.colors}
            speed={speed}
            scale={scale}
          />
        );
      case "metaballs":
        return (
          <Metaballs
            style={commonStyle}
            colorBack={resolved.colorBack}
            colors={resolved.colors}
            speed={speed}
            scale={scale}
          />
        );
      case "pulsing-border":
        return (
          <PulsingBorder
            style={commonStyle}
            colorBack={resolved.colorBack}
            colors={resolved.colors}
            speed={speed}
            scale={scale}
            intensity={intensity}
            softness={softness}
          />
        );
      default:
        return (
          <MeshGradient
            style={commonStyle}
            colors={resolved.colors}
            speed={speed}
            scale={scale}
            distortion={distortion}
            swirl={swirl}
          />
        );
    }
  };

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      data-paper-shader={shader.kind}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 0,
        opacity,
      }}
    >
      {mounted && (
        <ShaderErrorBoundary
          fallbackBg={`linear-gradient(135deg, ${resolved.colors[0]}, ${resolved.colors[1] ?? resolved.colorBack})`}
        >
          {renderShader()}
        </ShaderErrorBoundary>
      )}
    </div>
  );
};
