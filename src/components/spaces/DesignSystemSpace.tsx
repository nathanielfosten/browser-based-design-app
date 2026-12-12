"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Palette,
  Plus,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Wand2,
} from "lucide-react";
import type { ColorToken, OpenTypeFeatures, VariableAxes } from "@/types/document";
import { useStudioStore } from "@/store/studio-store";
import {
  buildFontFeatureSettings,
  buildFontVariationSettings,
  compileTokensToCssVariables,
} from "@/lib/css-compiler";
import {
  ensureGoogleFontLoaded,
  ensureGoogleFontsLoaded,
  STUDIO_FONT_PAIRINGS,
  type StudioFontPairing,
} from "@/lib/google-fonts";
import { FontExplorer } from "@/components/inspector/FontExplorer";

type SubTab = "tokens" | "specimen";
type PairingRole = "display" | "heading" | "body" | "mono";

function parsePx(val: string): number {
  const n = parseFloat(val);
  return Number.isFinite(n) ? n : 0;
}

export function DesignSystemSpace() {
  const doc = useStudioStore((s) => s.doc);
  const updateColorToken = useStudioStore((s) => s.updateColorToken);
  const addColorToken = useStudioStore((s) => s.addColorToken);
  const deleteColorToken = useStudioStore((s) => s.deleteColorToken);
  const updateTypographyToken = useStudioStore((s) => s.updateTypographyToken);
  const addTypographyToken = useStudioStore((s) => s.addTypographyToken);
  const updateSpacingToken = useStudioStore((s) => s.updateSpacingToken);
  const addSpacingToken = useStudioStore((s) => s.addSpacingToken);
  const updateRadiusToken = useStudioStore((s) => s.updateRadiusToken);
  const updateShadowToken = useStudioStore((s) => s.updateShadowToken);
  const showToast = useStudioStore((s) => s.showToast);

  const [subTab, setSubTab] = useState<SubTab>("tokens");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Add Color Inline Form
  const [addingColor, setAddingColor] = useState(false);
  const [newColorName, setNewColorName] = useState("");
  const [newColorHex, setNewColorHex] = useState("#8B5CF6");
  const [newColorGroup, setNewColorGroup] = useState<ColorToken["group"]>("accent");

  // Type Pairing Specimen Lab State
  const initialDisplay =
    doc.tokens.typography.find((t) => t.role === "display")?.fontFamily ??
    "Instrument Serif";
  const initialHeading =
    doc.tokens.typography.find((t) => t.role === "heading")?.fontFamily ??
    "Space Grotesk";
  const initialBody =
    doc.tokens.typography.find((t) => t.role === "body")?.fontFamily ?? "Inter";
  const initialMono =
    doc.tokens.typography.find((t) => t.role === "mono")?.fontFamily ??
    "JetBrains Mono";

  const [pairing, setPairing] = useState<{
    display: string;
    heading: string;
    body: string;
    mono: string;
    displayWeight: number;
    headingWeight: number;
    bodyWeight: number;
    displayTracking: number;
    headingTracking: number;
  }>({
    display: initialDisplay,
    heading: initialHeading,
    body: initialBody,
    mono: initialMono,
    displayWeight:
      doc.tokens.typography.find((t) => t.role === "display")?.fontWeight ?? 400,
    headingWeight:
      doc.tokens.typography.find((t) => t.role === "heading")?.fontWeight ?? 600,
    bodyWeight: doc.tokens.typography.find((t) => t.role === "body")?.fontWeight ?? 400,
    displayTracking:
      doc.tokens.typography.find((t) => t.role === "display")?.letterSpacing ?? -0.02,
    headingTracking:
      doc.tokens.typography.find((t) => t.role === "heading")?.letterSpacing ?? -0.025,
  });

  const [activeRole, setActiveRole] = useState<PairingRole>("display");
  const [hoverRoleFont, setHoverRoleFont] = useState<string | null>(null);
  const [hoverPreset, setHoverPreset] = useState<StudioFontPairing | null>(null);
  const [specimenAxes, setSpecimenAxes] = useState<VariableAxes>({
    wght: 450,
    opsz: 64,
    slnt: 0,
  });
  const [specimenOpenType, setSpecimenOpenType] = useState<OpenTypeFeatures>({
    tnum: true,
    liga: true,
    ss01: false,
    smcp: false,
  });

  // Ensure document fonts + pairing fonts are loaded
  useEffect(() => {
    const families = new Set<string>();
    for (const t of doc.tokens.typography) families.add(t.fontFamily);
    families.add(pairing.display);
    families.add(pairing.heading);
    families.add(pairing.body);
    families.add(pairing.mono);
    ensureGoogleFontsLoaded(Array.from(families));
  }, [doc.tokens.typography, pairing]);

  const effectivePairing = useMemo(() => {
    if (hoverPreset) {
      return {
        display: hoverPreset.display,
        heading: hoverPreset.heading,
        body: hoverPreset.body,
        mono: hoverPreset.mono,
        displayWeight: hoverPreset.displayWeight,
        headingWeight: hoverPreset.headingWeight,
        bodyWeight: hoverPreset.bodyWeight,
        displayTracking: hoverPreset.displayLetterSpacing,
        headingTracking: hoverPreset.headingLetterSpacing,
      };
    }
    if (hoverRoleFont) {
      return {
        ...pairing,
        [activeRole]: hoverRoleFont,
      };
    }
    return pairing;
  }, [pairing, hoverPreset, hoverRoleFont, activeRole]);

  const copyText = (text: string, id: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
    }
    setCopiedId(id);
    showToast(`Copied ${text}`);
    setTimeout(() => {
      setCopiedId((curr) => (curr === id ? null : curr));
    }, 1500);
  };

  const handleCopyAllCssVars = () => {
    const css = compileTokensToCssVariables(doc.tokens, ":root");
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(css);
    }
    showToast("Copied :root CSS variables to clipboard");
  };

  const handleAddColor = () => {
    const cleanName = newColorName.trim() || "Brand Tint";
    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    addColorToken({
      name: cleanName,
      cssVar: `--color-${slug || "custom"}`,
      value: newColorHex,
      group: newColorGroup,
    });
    setNewColorName("");
    setAddingColor(false);
    showToast(`Added color token --color-${slug || "custom"}`);
  };

  const handleApplyPairingToDesignSystem = () => {
    ensureGoogleFontsLoaded([
      pairing.display,
      pairing.heading,
      pairing.body,
      pairing.mono,
    ]);

    for (const tok of doc.tokens.typography) {
      if (tok.role === "display") {
        updateTypographyToken(tok.id, {
          fontFamily: pairing.display,
          fontWeight: pairing.displayWeight,
          letterSpacing: pairing.displayTracking,
          variableAxes: specimenAxes,
          openType: specimenOpenType,
        });
      } else if (tok.role === "heading") {
        updateTypographyToken(tok.id, {
          fontFamily: pairing.heading,
          fontWeight: pairing.headingWeight,
          letterSpacing: pairing.headingTracking,
        });
      } else if (tok.role === "body") {
        updateTypographyToken(tok.id, {
          fontFamily: pairing.body,
          fontWeight: pairing.bodyWeight,
          openType: specimenOpenType,
        });
      } else if (tok.role === "label") {
        updateTypographyToken(tok.id, {
          fontFamily: pairing.body,
        });
      } else if (tok.role === "mono") {
        updateTypographyToken(tok.id, {
          fontFamily: pairing.mono,
          openType: { ...specimenOpenType, tnum: true },
        });
      }
    }

    showToast(
      `Applied "${pairing.display} + ${pairing.heading} + ${pairing.body}" across Design System`
    );
  };

  const handleSelectPreset = (preset: StudioFontPairing) => {
    ensureGoogleFontsLoaded([
      preset.display,
      preset.heading,
      preset.body,
      preset.mono,
    ]);
    setPairing({
      display: preset.display,
      heading: preset.heading,
      body: preset.body,
      mono: preset.mono,
      displayWeight: preset.displayWeight,
      headingWeight: preset.headingWeight,
      bodyWeight: preset.bodyWeight,
      displayTracking: preset.displayLetterSpacing,
      headingTracking: preset.headingLetterSpacing,
    });
    setSpecimenAxes((prev) => ({ ...prev, wght: preset.displayWeight }));
  };

  const tokenCss = useMemo(
    () => compileTokensToCssVariables(doc.tokens, ".studio-doc-root"),
    [doc.tokens]
  );

  const variationCss = useMemo(
    () => buildFontVariationSettings(specimenAxes),
    [specimenAxes]
  );
  const featureCss = useMemo(
    () => buildFontFeatureSettings(specimenOpenType),
    [specimenOpenType]
  );

  return (
    <div className="flex h-full flex-1 flex-col overflow-hidden bg-[#0b0c0f] text-[#f2f4f8]">
      <style dangerouslySetInnerHTML={{ __html: tokenCss }} />

      {/* Top Space Header */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#12141a] px-5">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#5e72ff]/18 text-[#8fa0ff]">
              <Palette className="h-3.5 w-3.5" />
            </div>
            <h1 className="text-[13px] font-semibold tracking-tight text-[#f2f4f8]">
              Design System
            </h1>
            <span className="rounded-full border border-white/[0.08] bg-[#181b23] px-2 py-0.5 font-mono text-[10px] text-[#9aa2b1]">
              {doc.tokens.colors.length +
                doc.tokens.typography.length +
                doc.tokens.spacing.length +
                doc.tokens.radii.length +
                doc.tokens.shadows.length}{" "}
              tokens
            </span>
          </div>

          <div className="flex rounded-lg border border-white/[0.08] bg-[#0b0c0f] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setSubTab("tokens")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors ${
                subTab === "tokens"
                  ? "bg-[#202430] text-white"
                  : "text-[#9aa2b1] hover:text-white"
              }`}
            >
              <Sliders className="h-3 w-3" />
              Overview / Tokens
            </button>
            <button
              type="button"
              onClick={() => setSubTab("specimen")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors ${
                subTab === "specimen"
                  ? "bg-[#5e72ff] text-white"
                  : "text-[#9aa2b1] hover:text-white"
              }`}
            >
              <Type className="h-3 w-3" />
              Type Pairing Specimen Lab
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCopyAllCssVars}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#181b23] px-3 py-1.5 text-[11px] font-medium text-[#d4d9e3] transition-colors hover:border-white/[0.16] hover:text-white"
        >
          <Copy className="h-3 w-3 text-[#8fa0ff]" />
          Copy :root CSS
        </button>
      </div>

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* SUB-TAB 1: TOKENS MATRIX                                          */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {subTab === "tokens" && (
        <div className="flex-1 overflow-y-auto px-7 py-6">
          <div className="mx-auto max-w-[1180px] space-y-10 pb-12">
            {/* ── COLORS SECTION ─────────────────────────────────────────── */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[14px] font-semibold text-[#f2f4f8]">
                    Flat Color Tokens
                  </h2>
                  <p className="text-[11px] text-[#9aa2b1]">
                    Direct CSS Custom Properties compiled live to every page artboard and
                    master component.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddingColor((a) => !a)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#181b23] px-3 py-1.5 text-[11px] font-medium text-[#f2f4f8] hover:border-[#5e72ff]/60 hover:bg-[#5e72ff]/12"
                >
                  <Plus className="h-3.5 w-3.5 text-[#8fa0ff]" />
                  Add Color
                </button>
              </div>

              {addingColor && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#5e72ff]/40 bg-[#12141a] p-3">
                  <input
                    type="color"
                    value={newColorHex}
                    onChange={(e) => setNewColorHex(e.target.value)}
                    className="h-8 w-8 cursor-pointer rounded border border-white/15 bg-transparent"
                  />
                  <input
                    type="text"
                    placeholder="Token name (e.g. Electric Violet)"
                    value={newColorName}
                    onChange={(e) => setNewColorName(e.target.value)}
                    className="h-8 min-w-[200px] flex-1 rounded-md border border-white/[0.08] bg-[#0b0c0f] px-2.5 text-[12px] text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                  />
                  <input
                    type="text"
                    value={newColorHex}
                    onChange={(e) => setNewColorHex(e.target.value)}
                    className="h-8 w-28 rounded-md border border-white/[0.08] bg-[#0b0c0f] px-2.5 font-mono text-[11px] text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                  />
                  <select
                    value={newColorGroup}
                    onChange={(e) =>
                      setNewColorGroup(e.target.value as ColorToken["group"])
                    }
                    className="h-8 rounded-md border border-white/[0.08] bg-[#181b23] px-2.5 text-[11px] text-[#f2f4f8] outline-none"
                  >
                    <option value="surface">Surface</option>
                    <option value="text">Text</option>
                    <option value="accent">Accent</option>
                    <option value="border">Border</option>
                    <option value="status">Status</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleAddColor}
                    className="h-8 rounded-md bg-[#5e72ff] px-3 text-[11px] font-medium text-white hover:bg-[#4f63f5]"
                  >
                    Create
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingColor(false)}
                    className="h-8 rounded-md border border-white/[0.08] px-2.5 text-[11px] text-[#9aa2b1] hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {doc.tokens.colors.map((tok) => {
                  const isHex = /^#[0-9a-fA-F]{6}$/.test(tok.value);
                  return (
                    <div
                      key={tok.id}
                      className="group overflow-hidden rounded-xl border border-white/[0.08] bg-[#12141a] transition-colors hover:border-white/[0.16]"
                    >
                      <label className="relative block h-16 w-full cursor-pointer border-b border-white/[0.06]">
                        <div
                          className="h-full w-full"
                          style={{ background: tok.value }}
                        />
                        <input
                          type="color"
                          value={isHex ? tok.value : "#5e72ff"}
                          onChange={(e) =>
                            updateColorToken(tok.id, { value: e.target.value })
                          }
                          className="absolute inset-0 cursor-pointer opacity-0"
                        />
                        <span className="absolute right-2 top-2 rounded bg-black/55 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-white/85 backdrop-blur-sm">
                          {tok.group}
                        </span>
                      </label>
                      <div className="space-y-2 p-3">
                        <div className="flex items-center justify-between gap-1">
                          <input
                            type="text"
                            value={tok.name}
                            onChange={(e) =>
                              updateColorToken(tok.id, { name: e.target.value })
                            }
                            className="min-w-0 flex-1 bg-transparent text-[12px] font-semibold text-[#f2f4f8] outline-none focus:text-[#8fa0ff]"
                          />
                          <button
                            type="button"
                            title="Delete token"
                            onClick={() => deleteColorToken(tok.id)}
                            className="opacity-0 transition-opacity group-hover:opacity-100 text-[#666e7e] hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => copyText(`var(${tok.cssVar})`, tok.id)}
                            className="flex min-w-0 flex-1 items-center gap-1 rounded border border-white/[0.06] bg-[#181b23] px-1.5 py-1 font-mono text-[10px] text-[#9aa2b1] hover:border-white/[0.14] hover:text-white"
                          >
                            {copiedId === tok.id ? (
                              <Check className="h-2.5 w-2.5 shrink-0 text-emerald-400" />
                            ) : (
                              <Copy className="h-2.5 w-2.5 shrink-0 opacity-60" />
                            )}
                            <span className="truncate">{tok.cssVar}</span>
                          </button>
                          <input
                            type="text"
                            value={tok.value}
                            onChange={(e) =>
                              updateColorToken(tok.id, { value: e.target.value })
                            }
                            className="h-6 w-[82px] rounded border border-white/[0.08] bg-[#0b0c0f] px-1.5 font-mono text-[10px] tabular-nums text-[#e5e9f2] outline-none focus:border-[#5e72ff]"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* ── TYPE SCALE RAMP ────────────────────────────────────────── */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[14px] font-semibold text-[#f2f4f8]">
                    Typography Scale Ramp
                  </h2>
                  <p className="text-[11px] text-[#9aa2b1]">
                    Hover any Google Font in the explorer to live-preview across all linked
                    text nodes.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSubTab("specimen")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#5e72ff]/35 bg-[#5e72ff]/12 px-3 py-1.5 text-[11px] font-medium text-[#c7d2fe] hover:bg-[#5e72ff]/20"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    Open Pairing Lab
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      addTypographyToken({
                        name: "Caption XS",
                        role: "label",
                        fontFamily: "Inter",
                        fontSize: 12,
                        fontWeight: 500,
                        lineHeight: 1.4,
                        letterSpacing: 0.02,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#181b23] px-3 py-1.5 text-[11px] font-medium text-[#f2f4f8] hover:border-[#5e72ff]/60"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#8fa0ff]" />
                    Add Style
                  </button>
                </div>
              </div>

              <div className="divide-y divide-white/[0.06] overflow-visible rounded-xl border border-white/[0.08] bg-[#12141a]">
                {doc.tokens.typography.map((tok) => (
                  <div
                    key={tok.id}
                    className="grid grid-cols-1 items-center gap-4 p-4 lg:grid-cols-[180px_1fr_220px_210px]"
                  >
                    <div>
                      <div className="text-[12px] font-semibold text-[#f2f4f8]">
                        {tok.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-[#666e7e]">
                        <span className="rounded bg-[#181b23] px-1.5 py-0.5 uppercase text-[#9aa2b1]">
                          {tok.role}
                        </span>
                        <span>{tok.fontSize}px</span>
                        <span>/</span>
                        <span>{tok.lineHeight}</span>
                      </div>
                    </div>

                    <div
                      className="truncate text-[#f2f4f8]"
                      style={{
                        fontFamily: `"${tok.fontFamily}", sans-serif`,
                        fontSize: `${Math.min(44, tok.fontSize)}px`,
                        fontWeight: tok.fontWeight,
                        lineHeight: tok.lineHeight,
                        letterSpacing: `${tok.letterSpacing}em`,
                      }}
                    >
                      Craft meets CSS precision.
                    </div>

                    <div>
                      <FontExplorer
                        value={tok.fontFamily}
                        typographyTokenId={tok.id}
                        onSelect={(family) =>
                          updateTypographyToken(tok.id, { fontFamily: family })
                        }
                        variableAxes={tok.variableAxes}
                        onChangeVariableAxes={(axes) =>
                          updateTypographyToken(tok.id, { variableAxes: axes })
                        }
                        openType={tok.openType}
                        onChangeOpenType={(ot) =>
                          updateTypographyToken(tok.id, { openType: ot })
                        }
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <div>
                        <span className="mb-0.5 block font-mono text-[9px] text-[#666e7e]">
                          SIZE
                        </span>
                        <input
                          type="number"
                          min={10}
                          max={144}
                          value={tok.fontSize}
                          onChange={(e) =>
                            updateTypographyToken(tok.id, {
                              fontSize: Math.max(10, Number(e.target.value)),
                            })
                          }
                          className="h-7 w-full rounded border border-white/[0.08] bg-[#0b0c0f] px-1.5 font-mono text-[11px] tabular-nums text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                        />
                      </div>
                      <div>
                        <span className="mb-0.5 block font-mono text-[9px] text-[#666e7e]">
                          WGHT
                        </span>
                        <input
                          type="number"
                          step={100}
                          min={100}
                          max={900}
                          value={tok.fontWeight}
                          onChange={(e) =>
                            updateTypographyToken(tok.id, {
                              fontWeight: Number(e.target.value),
                            })
                          }
                          className="h-7 w-full rounded border border-white/[0.08] bg-[#0b0c0f] px-1.5 font-mono text-[11px] tabular-nums text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                        />
                      </div>
                      <div>
                        <span className="mb-0.5 block font-mono text-[9px] text-[#666e7e]">
                          LH
                        </span>
                        <input
                          type="number"
                          step={0.05}
                          min={0.8}
                          max={2.4}
                          value={tok.lineHeight}
                          onChange={(e) =>
                            updateTypographyToken(tok.id, {
                              lineHeight: Number(e.target.value),
                            })
                          }
                          className="h-7 w-full rounded border border-white/[0.08] bg-[#0b0c0f] px-1.5 font-mono text-[11px] tabular-nums text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* ── SPACING VISUAL BARS ────────────────────────────────────── */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[14px] font-semibold text-[#f2f4f8]">
                    Spacing Scale
                  </h2>
                  <p className="text-[11px] text-[#9aa2b1]">
                    Drives Auto Layout gaps and padding tokens across every frame.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextNum = doc.tokens.spacing.length + 1;
                    addSpacingToken({
                      name: `Space ${nextNum * 4}`,
                      cssVar: `--space-${nextNum * 4}`,
                      value: `${Math.min(128, nextNum * 12)}px`,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#181b23] px-3 py-1.5 text-[11px] font-medium text-[#f2f4f8] hover:border-[#5e72ff]/60"
                >
                  <Plus className="h-3.5 w-3.5 text-[#8fa0ff]" />
                  Add Spacing
                </button>
              </div>

              <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#12141a]">
                {doc.tokens.spacing.map((sp) => {
                  const px = parsePx(sp.value);
                  return (
                    <div
                      key={sp.id}
                      className="grid grid-cols-[150px_1fr_140px_76px] items-center gap-4 px-4 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => copyText(`var(${sp.cssVar})`, sp.id)}
                        className="flex items-center gap-1.5 text-left font-mono text-[11px] text-[#c7cdd9] hover:text-white"
                      >
                        {copiedId === sp.id ? (
                          <Check className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <Copy className="h-3 w-3 text-[#666e7e]" />
                        )}
                        {sp.cssVar}
                      </button>

                      <div className="flex items-center">
                        <div
                          className="h-3.5 rounded-sm bg-gradient-to-r from-[#5e72ff] to-[#818cf8] transition-all"
                          style={{ width: `${Math.max(4, Math.min(260, px * 2.5))}px` }}
                        />
                      </div>

                      <input
                        type="range"
                        min={2}
                        max={120}
                        step={2}
                        value={Math.min(120, px)}
                        onChange={(e) =>
                          updateSpacingToken(sp.id, { value: `${e.target.value}px` })
                        }
                        className="h-1 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-[#5e72ff]"
                      />

                      <input
                        type="text"
                        value={sp.value}
                        onChange={(e) =>
                          updateSpacingToken(sp.id, { value: e.target.value })
                        }
                        className="h-7 rounded border border-white/[0.08] bg-[#0b0c0f] px-2 text-right font-mono text-[11px] tabular-nums text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                      />
                    </div>
                  );
                })}
              </div>
            </section>

            {/* ── RADII & SHADOWS GRID ───────────────────────────────────── */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Radii Visual Cards */}
              <section className="space-y-3">
                <div>
                  <h2 className="text-[14px] font-semibold text-[#f2f4f8]">
                    Corner Radii
                  </h2>
                  <p className="text-[11px] text-[#9aa2b1]">
                    Border radius tokens applied to cards, inputs, and pill controls.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {doc.tokens.radii.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-white/[0.08] bg-[#12141a] p-4"
                    >
                      <div className="mb-3 flex h-16 items-center justify-center rounded-lg bg-[#0b0c0f]">
                        <div
                          className="h-10 w-20 border border-[#5e72ff]/70 bg-[#5e72ff]/18 transition-all"
                          style={{ borderRadius: r.value }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[12px] font-medium text-[#f2f4f8]">
                            {r.name}
                          </div>
                          <div className="font-mono text-[10px] text-[#666e7e]">
                            {r.cssVar}
                          </div>
                        </div>
                        <input
                          type="text"
                          value={r.value}
                          onChange={(e) =>
                            updateRadiusToken(r.id, { value: e.target.value })
                          }
                          className="h-7 w-16 rounded border border-white/[0.08] bg-[#0b0c0f] px-1.5 text-right font-mono text-[11px] tabular-nums text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Shadows Live Preview Cards */}
              <section className="space-y-3">
                <div>
                  <h2 className="text-[14px] font-semibold text-[#f2f4f8]">
                    Elevation &amp; Glow Shadows
                  </h2>
                  <p className="text-[11px] text-[#9aa2b1]">
                    Live-rendered box-shadow tokens for cards, modals, and accent focus.
                  </p>
                </div>
                <div className="space-y-3">
                  {doc.tokens.shadows.map((sh) => (
                    <div
                      key={sh.id}
                      className="flex items-center gap-4 rounded-xl border border-white/[0.08] bg-[#12141a] p-4"
                    >
                      <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg bg-[#0b0c0f]">
                        <div
                          className="h-9 w-14 rounded-lg border border-white/10 bg-[#1c202b]"
                          style={{ boxShadow: sh.value }}
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[12px] font-semibold text-[#f2f4f8]">
                            {sh.name}
                          </span>
                          <span className="font-mono text-[10px] text-[#666e7e]">
                            {sh.cssVar}
                          </span>
                        </div>
                        <input
                          type="text"
                          value={sh.value}
                          onChange={(e) =>
                            updateShadowToken(sh.id, { value: e.target.value })
                          }
                          className="h-7 w-full rounded border border-white/[0.08] bg-[#0b0c0f] px-2 font-mono text-[10px] text-[#d4d9e3] outline-none focus:border-[#5e72ff]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* SUB-TAB 2: TYPE PAIRING SPECIMEN LAB                              */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {subTab === "specimen" && (
        <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[380px_1fr]">
          {/* Left Workbench Column: Curated Pairings + Role Explorer */}
          <div className="flex flex-col overflow-y-auto border-r border-white/[0.08] bg-[#12141a] p-4">
            {/* Curated Studio Pairings */}
            <div className="mb-5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#9aa2b1]">
                  Curated Studio Pairings
                </span>
                <span className="font-mono text-[9px] text-[#666e7e]">
                  Hover to audition
                </span>
              </div>
              <div
                onMouseLeave={() => setHoverPreset(null)}
                className="grid grid-cols-1 gap-1.5"
              >
                {STUDIO_FONT_PAIRINGS.map((preset) => {
                  const isCurrent =
                    pairing.display === preset.display &&
                    pairing.heading === preset.heading &&
                    pairing.body === preset.body;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onMouseEnter={() => {
                        ensureGoogleFontsLoaded([
                          preset.display,
                          preset.heading,
                          preset.body,
                          preset.mono,
                        ]);
                        setHoverPreset(preset);
                      }}
                      onClick={() => handleSelectPreset(preset)}
                      className={`group flex items-center justify-between rounded-lg border px-3 py-2 text-left transition-all ${
                        isCurrent
                          ? "border-[#5e72ff] bg-[#5e72ff]/14"
                          : "border-white/[0.06] bg-[#181b23] hover:border-white/[0.16] hover:bg-[#1e222e]"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[12px] font-semibold text-[#f2f4f8]">
                            {preset.name}
                          </span>
                          <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[9px] text-[#9aa2b1]">
                            {preset.mood}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[10px] text-[#666e7e]">
                          {preset.subtitle}
                        </div>
                      </div>
                      {isCurrent && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#8fa0ff]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Individual Role Selectors + Live FontExplorer */}
            <div className="space-y-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#9aa2b1]">
                Customize Individual Roles
              </div>
              <div className="grid grid-cols-4 gap-1 rounded-lg border border-white/[0.08] bg-[#0b0c0f] p-1">
                {(
                  [
                    { id: "display" as const, label: "Display" },
                    { id: "heading" as const, label: "Heading" },
                    { id: "body" as const, label: "Body" },
                    { id: "mono" as const, label: "Mono" },
                  ] as const
                ).map((role) => (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => setActiveRole(role.id)}
                    className={`rounded-md py-1 text-[10px] font-medium transition-colors ${
                      activeRole === role.id
                        ? "bg-[#5e72ff] text-white"
                        : "text-[#9aa2b1] hover:text-white"
                    }`}
                  >
                    {role.label}
                  </button>
                ))}
              </div>

              <FontExplorer
                variant="inline"
                label={`Editing ${activeRole.toUpperCase()} Font`}
                value={pairing[activeRole]}
                onHoverPreview={(fam) => setHoverRoleFont(fam)}
                onSelect={(fam) => {
                  ensureGoogleFontLoaded(fam);
                  setPairing((prev) => ({ ...prev, [activeRole]: fam }));
                }}
                variableAxes={specimenAxes}
                onChangeVariableAxes={setSpecimenAxes}
                openType={specimenOpenType}
                onChangeOpenType={setSpecimenOpenType}
                maxListHeight={240}
              />
            </div>
          </div>

          {/* Right Stage Column: Giant Live Editorial Specimen */}
          <div className="flex flex-col overflow-y-auto bg-[#0b0c0f] studio-canvas-grid">
            {/* Sticky Action & Variable Axis Strip */}
            <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#12141a]/92 px-6 py-3 backdrop-blur-md">
              <div className="flex flex-wrap items-center gap-2 text-[10px]">
                {(
                  [
                    { label: "Display", val: effectivePairing.display },
                    { label: "Heading", val: effectivePairing.heading },
                    { label: "Body", val: effectivePairing.body },
                    { label: "Mono", val: effectivePairing.mono },
                  ] as const
                ).map((chip) => (
                  <span
                    key={chip.label}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#181b23] px-2 py-1"
                  >
                    <span className="font-mono text-[9px] uppercase text-[#666e7e]">
                      {chip.label}
                    </span>
                    <span className="font-medium text-[#f2f4f8]">{chip.val}</span>
                  </span>
                ))}
              </div>

              <button
                type="button"
                onClick={handleApplyPairingToDesignSystem}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#5e72ff] px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-[0_0_24px_rgba(94,114,255,0.35)] transition-colors hover:bg-[#4e62f5]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Apply Pairing to Design System
              </button>
            </div>

            {/* Live Variable Axis Micro Bar */}
            <div className="flex flex-wrap items-center gap-6 border-b border-white/[0.06] bg-[#12141a]/50 px-6 py-2.5 text-[10px]">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[#9aa2b1]">wght</span>
                <input
                  type="range"
                  min={100}
                  max={900}
                  step={10}
                  value={specimenAxes.wght ?? 400}
                  onChange={(e) =>
                    setSpecimenAxes((a) => ({ ...a, wght: Number(e.target.value) }))
                  }
                  className="h-1 w-24 cursor-pointer appearance-none rounded-full bg-white/15 accent-[#5e72ff]"
                />
                <span className="w-7 font-mono tabular-nums text-[#f2f4f8]">
                  {specimenAxes.wght ?? 400}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[#9aa2b1]">opsz</span>
                <input
                  type="range"
                  min={8}
                  max={144}
                  value={specimenAxes.opsz ?? 64}
                  onChange={(e) =>
                    setSpecimenAxes((a) => ({ ...a, opsz: Number(e.target.value) }))
                  }
                  className="h-1 w-24 cursor-pointer appearance-none rounded-full bg-white/15 accent-[#5e72ff]"
                />
                <span className="w-7 font-mono tabular-nums text-[#f2f4f8]">
                  {specimenAxes.opsz ?? 64}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[#9aa2b1]">slnt</span>
                <input
                  type="range"
                  min={-12}
                  max={0}
                  value={specimenAxes.slnt ?? 0}
                  onChange={(e) =>
                    setSpecimenAxes((a) => ({ ...a, slnt: Number(e.target.value) }))
                  }
                  className="h-1 w-20 cursor-pointer appearance-none rounded-full bg-white/15 accent-[#5e72ff]"
                />
                <span className="w-7 font-mono tabular-nums text-[#f2f4f8]">
                  {specimenAxes.slnt ?? 0}
                </span>
              </div>
            </div>

            {/* Editorial Specimen Canvas */}
            <div className="flex-1 p-8">
              <div className="studio-doc-root mx-auto max-w-[880px] overflow-hidden rounded-2xl border border-white/[0.1] bg-[var(--color-surface,#14161D)] shadow-[0_28px_80px_rgba(0,0,0,0.55)]">
                {/* Editorial Top Masthead */}
                <div className="flex items-center justify-between border-b border-white/[0.08] px-8 py-4">
                  <span
                    className="uppercase tracking-[0.14em] text-[var(--color-accent,#6366F1)]"
                    style={{
                      fontFamily: `"${effectivePairing.mono}", monospace`,
                      fontSize: "11px",
                      fontWeight: 500,
                    }}
                  >
                    ATELIER SPECIMEN · ISSUE 04 / 2026
                  </span>
                  <span
                    className="text-[var(--color-text-muted,#9DA5B8)]"
                    style={{
                      fontFamily: `"${effectivePairing.mono}", monospace`,
                      fontSize: "11px",
                      fontFeatureSettings: '"tnum" 1',
                    }}
                  >
                    {hoverPreset
                      ? `PREVIEWING: ${hoverPreset.name.toUpperCase()}`
                      : hoverRoleFont
                        ? `PREVIEWING ${activeRole.toUpperCase()}: ${hoverRoleFont.toUpperCase()}`
                        : "LIVE CSS TYPE RAMP"}
                  </span>
                </div>

                {/* Hero Statement */}
                <div className="space-y-6 px-8 py-10">
                  <h2
                    className="text-[var(--color-text,#F5F7FA)] transition-all"
                    style={{
                      fontFamily: `"${effectivePairing.display}", serif`,
                      fontSize: "64px",
                      fontWeight: specimenAxes.wght ?? effectivePairing.displayWeight,
                      lineHeight: 1.03,
                      letterSpacing: `${effectivePairing.displayTracking}em`,
                      fontVariationSettings: variationCss,
                      fontFeatureSettings: featureCss,
                    }}
                  >
                    Interfaces crafted with editorial permanence.
                  </h2>

                  <h3
                    className="max-w-[680px] text-[var(--color-text,#F5F7FA)]/90 transition-all"
                    style={{
                      fontFamily: `"${effectivePairing.heading}", sans-serif`,
                      fontSize: "26px",
                      fontWeight: effectivePairing.headingWeight,
                      lineHeight: 1.22,
                      letterSpacing: `${effectivePairing.headingTracking}em`,
                    }}
                  >
                    One visual language spanning responsive marketing artboards, design
                    system tokens, and production CSS Grid.
                  </h3>

                  <div className="grid grid-cols-1 gap-6 pt-2 md:grid-cols-2">
                    <p
                      className="text-[var(--color-text-muted,#9DA5B8)]"
                      style={{
                        fontFamily: `"${effectivePairing.body}", sans-serif`,
                        fontSize: "15px",
                        fontWeight: effectivePairing.bodyWeight,
                        lineHeight: 1.65,
                        fontFeatureSettings: featureCss,
                      }}
                    >
                      Every headline, optical size axis, and spacing rhythm compiles
                      directly into standards-compliant HTML and CSS custom properties.
                      Zero translation drift between the studio canvas and shipping code.
                    </p>
                    <p
                      className="text-[var(--color-text-muted,#9DA5B8)]"
                      style={{
                        fontFamily: `"${effectivePairing.body}", sans-serif`,
                        fontSize: "15px",
                        fontWeight: effectivePairing.bodyWeight,
                        lineHeight: 1.65,
                        fontFeatureSettings: featureCss,
                      }}
                    >
                      Test optical balance at display scale alongside dense product copy
                      and tabular financial telemetry before committing a single click to
                      update every artboard across your project.
                    </p>
                  </div>
                </div>

                {/* Tabular Numbers Telemetry Table */}
                <div className="border-t border-white/[0.08] bg-[var(--color-canvas,#0B0C10)]/60 px-8 py-6">
                  <div className="mb-3 flex items-center justify-between">
                    <span
                      className="uppercase tracking-[0.12em] text-[var(--color-text-muted,#9DA5B8)]"
                      style={{
                        fontFamily: `"${effectivePairing.mono}", monospace`,
                        fontSize: "10px",
                      }}
                    >
                      TABULAR NUMERALS · OPENTYPE TNUM SPECIMEN
                    </span>
                    <span
                      className="rounded-full bg-[var(--color-accent,#6366F1)]/15 px-2.5 py-0.5 text-[var(--color-accent,#6366F1)]"
                      style={{
                        fontFamily: `"${effectivePairing.mono}", monospace`,
                        fontSize: "10px",
                      }}
                    >
                      font-feature-settings: &quot;tnum&quot; 1
                    </span>
                  </div>

                  <div className="overflow-hidden rounded-xl border border-white/[0.08]">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-white/[0.08] bg-white/[0.02]">
                          {["System Layer", "Role", "Latency", "Conversion"].map((h) => (
                            <th
                              key={h}
                              className="px-4 py-2.5 text-[10px] font-medium uppercase tracking-wider text-[var(--color-text-muted,#9DA5B8)]"
                              style={{
                                fontFamily: `"${effectivePairing.mono}", monospace`,
                              }}
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {[
                          {
                            name: "Hero Artboard · 1440px",
                            role: effectivePairing.display,
                            ms: "01.42 ms",
                            rate: "+18.40%",
                          },
                          {
                            name: "Component Variant Matrix",
                            role: effectivePairing.heading,
                            ms: "00.88 ms",
                            rate: "+24.15%",
                          },
                          {
                            name: "Flat Token CSS Compiler",
                            role: effectivePairing.body,
                            ms: "00.31 ms",
                            rate: "+31.08%",
                          },
                        ].map((row) => (
                          <tr key={row.name} className="hover:bg-white/[0.02]">
                            <td
                              className="px-4 py-2.5 text-[13px] font-medium text-[var(--color-text,#F5F7FA)]"
                              style={{
                                fontFamily: `"${effectivePairing.body}", sans-serif`,
                              }}
                            >
                              {row.name}
                            </td>
                            <td
                              className="px-4 py-2.5 text-[12px] text-[var(--color-text-muted,#9DA5B8)]"
                              style={{
                                fontFamily: `"${effectivePairing.mono}", monospace`,
                              }}
                            >
                              {row.role}
                            </td>
                            <td
                              className="px-4 py-2.5 text-[12px] text-[var(--color-text,#F5F7FA)]"
                              style={{
                                fontFamily: `"${effectivePairing.mono}", monospace`,
                                fontFeatureSettings: '"tnum" 1',
                              }}
                            >
                              {row.ms}
                            </td>
                            <td
                              className="px-4 py-2.5 text-[12px] font-medium text-emerald-400"
                              style={{
                                fontFamily: `"${effectivePairing.mono}", monospace`,
                                fontFeatureSettings: '"tnum" 1',
                              }}
                            >
                              {row.rate}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
