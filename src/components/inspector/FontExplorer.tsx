"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Search,
  SlidersHorizontal,
  Sparkles,
  Type,
  X,
} from "lucide-react";
import type { OpenTypeFeatures, VariableAxes } from "@/types/document";
import {
  ensureGoogleFontLoaded,
  getGoogleFontMeta,
  GOOGLE_FONTS_CATALOG,
  type GoogleFontEntry,
} from "@/lib/google-fonts";
import { useStudioStore } from "@/store/studio-store";

type FilterPill = "All" | "Serif" | "Sans" | "Display" | "Mono" | "Variable";

const FILTER_PILLS: FilterPill[] = [
  "All",
  "Serif",
  "Sans",
  "Display",
  "Mono",
  "Variable",
];

function matchesFilter(font: GoogleFontEntry, filter: FilterPill): boolean {
  switch (filter) {
    case "All":
      return true;
    case "Serif":
      return font.category === "Editorial Serif";
    case "Sans":
      return (
        font.category === "Neo-Grotesque" ||
        font.category === "Geometric Sans" ||
        font.category === "Humanist"
      );
    case "Display":
      return font.category === "Display";
    case "Mono":
      return font.category === "Monospace";
    case "Variable":
      return font.variable;
  }
}

export interface FontExplorerProps {
  value: string;
  onSelect: (family: string) => void;
  /** Optional typography token ID for scoped live hover-preview across the canvas */
  typographyTokenId?: string | null;
  /** Optional callback for local hover-preview (e.g. Specimen Lab) */
  onHoverPreview?: (family: string | null) => void;
  variableAxes?: VariableAxes;
  onChangeVariableAxes?: (axes: VariableAxes) => void;
  openType?: OpenTypeFeatures;
  onChangeOpenType?: (ot: OpenTypeFeatures) => void;
  showVariableControls?: boolean;
  showOpenTypeControls?: boolean;
  /** Render as a compact popover trigger or an expanded inline panel */
  variant?: "popover" | "inline";
  label?: string;
  maxListHeight?: number;
}

export function FontExplorer({
  value,
  onSelect,
  typographyTokenId = null,
  onHoverPreview,
  variableAxes,
  onChangeVariableAxes,
  openType,
  onChangeOpenType,
  showVariableControls = true,
  showOpenTypeControls = true,
  variant = "popover",
  label,
  maxListHeight = 230,
}: FontExplorerProps) {
  const setFontPreview = useStudioStore((s) => s.setFontPreview);
  const [open, setOpen] = useState(variant === "inline");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterPill>("All");
  const [hoveredFamily, setHoveredFamily] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (value) ensureGoogleFontLoaded(value);
  }, [value]);

  const filteredFonts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GOOGLE_FONTS_CATALOG.filter((f) => {
      if (!matchesFilter(f, filter)) return false;
      if (!q) return true;
      return (
        f.family.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        f.tagline.toLowerCase().includes(q)
      );
    });
  }, [query, filter]);

  // Preload visible fonts when panel is open so each row renders in its true typeface
  useEffect(() => {
    if (!open && variant === "popover") return;
    const batch = filteredFonts.slice(0, 24);
    for (const f of batch) {
      ensureGoogleFontLoaded(f.family);
    }
  }, [open, variant, filteredFonts]);

  useEffect(() => {
    if (variant !== "popover" || !open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setHoveredFamily(null);
        setFontPreview(null);
        onHoverPreview?.(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setHoveredFamily(null);
        setFontPreview(null);
        onHoverPreview?.(null);
      }
    };
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, variant, setFontPreview, onHoverPreview]);

  // Clear preview on unmount
  useEffect(() => {
    return () => {
      setFontPreview(null);
    };
  }, [setFontPreview]);

  const activeMeta = useMemo(
    () => getGoogleFontMeta(hoveredFamily ?? value),
    [hoveredFamily, value]
  );

  const handleRowEnter = (family: string) => {
    ensureGoogleFontLoaded(family);
    setHoveredFamily(family);
    setFontPreview(family, typographyTokenId);
    onHoverPreview?.(family);
  };

  const handleListLeave = () => {
    setHoveredFamily(null);
    setFontPreview(null);
    onHoverPreview?.(null);
  };

  const handleCommit = (family: string) => {
    ensureGoogleFontLoaded(family);
    setHoveredFamily(null);
    setFontPreview(null);
    onHoverPreview?.(null);
    onSelect(family);
    if (variant === "popover") setOpen(false);
  };

  const handleAxisChange = (axis: keyof VariableAxes, nextVal: number) => {
    if (!onChangeVariableAxes) return;
    onChangeVariableAxes({
      ...(variableAxes ?? {}),
      [axis]: nextVal,
    });
  };

  const handleOpenTypeToggle = (feat: keyof OpenTypeFeatures) => {
    if (!onChangeOpenType) return;
    const current = openType?.[feat] ?? false;
    onChangeOpenType({
      ...(openType ?? {}),
      [feat]: !current,
    });
  };

  const explorerBody = (
    <div className="space-y-2.5">
      {/* Search Bar */}
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#666e7e]" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search 38 curated Google Fonts..."
          className="h-8 w-full rounded-lg border border-white/[0.08] bg-[#0b0c0f] pl-8 pr-7 text-[11px] text-[#f2f4f8] placeholder-[#666e7e] outline-none focus:border-[#5e72ff]"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute right-2 text-[#666e7e] hover:text-[#f2f4f8]"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-1">
        {FILTER_PILLS.map((pill) => {
          const active = filter === pill;
          return (
            <button
              key={pill}
              type="button"
              onClick={() => setFilter(pill)}
              className={`rounded-md px-2 py-0.5 text-[10px] font-medium transition-colors ${
                active
                  ? "bg-[#5e72ff] text-white"
                  : "border border-white/[0.08] bg-[#181b23] text-[#9aa2b1] hover:border-white/[0.16] hover:text-[#f2f4f8]"
              }`}
            >
              {pill}
            </button>
          );
        })}
      </div>

      {/* Hover Preview Live Banner */}
      <div className="flex items-center justify-between rounded-md border border-white/[0.06] bg-[#0b0c0f]/80 px-2 py-1 text-[10px]">
        <span className="flex items-center gap-1.5 text-[#9aa2b1]">
          <Sparkles className="h-3 w-3 text-[#5e72ff]" />
          {hoveredFamily ? (
            <span>
              Live previewing{" "}
              <strong className="font-semibold text-[#f2f4f8]">{hoveredFamily}</strong>
            </span>
          ) : (
            <span>Hover any font for live canvas preview</span>
          )}
        </span>
        <span className="font-mono text-[9px] text-[#666e7e]">
          {filteredFonts.length} fonts
        </span>
      </div>

      {/* Font List */}
      <div
        onMouseLeave={handleListLeave}
        style={{ maxHeight: `${maxListHeight}px` }}
        className="space-y-0.5 overflow-y-auto pr-0.5"
      >
        {filteredFonts.map((font) => {
          const isSelected = font.family.toLowerCase() === value.toLowerCase();
          const isHovered = hoveredFamily === font.family;
          return (
            <button
              key={font.family}
              type="button"
              onMouseEnter={() => handleRowEnter(font.family)}
              onClick={() => handleCommit(font.family)}
              className={`group flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-all ${
                isSelected
                  ? "border-[#5e72ff]/70 bg-[#5e72ff]/14"
                  : isHovered
                    ? "border-white/[0.14] bg-[#1e222e]"
                    : "border-transparent bg-transparent hover:bg-[#181b23]"
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className="truncate text-[14px] leading-tight text-[#f2f4f8]"
                    style={{ fontFamily: `"${font.family}", sans-serif` }}
                  >
                    {font.family}
                  </span>
                  {font.variable && (
                    <span className="shrink-0 rounded bg-[#a855f7]/20 px-1 py-0.5 font-mono text-[8px] font-semibold tracking-wider text-[#d8b4fe]">
                      VAR
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[#666e7e]">
                  <span>{font.category}</span>
                  <span>·</span>
                  <span className="truncate">{font.tagline}</span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {isSelected && <Check className="h-3.5 w-3.5 text-[#8fa0ff]" />}
              </div>
            </button>
          );
        })}

        {filteredFonts.length === 0 && (
          <div className="py-6 text-center text-[11px] text-[#666e7e]">
            No fonts matching &ldquo;{query}&rdquo;
          </div>
        )}
      </div>

      {/* Variable Axes + OpenType Drawer */}
      {(showVariableControls || showOpenTypeControls) &&
        (onChangeVariableAxes || onChangeOpenType) && (
          <div className="border-t border-white/[0.08] pt-2">
            <button
              type="button"
              onClick={() => setShowAdvanced((s) => !s)}
              className="flex w-full items-center justify-between rounded-md px-1 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#9aa2b1] hover:text-[#f2f4f8]"
            >
              <span className="flex items-center gap-1.5">
                <SlidersHorizontal className="h-3 w-3 text-[#5e72ff]" />
                Variable Axes &amp; OpenType
              </span>
              <ChevronDown
                className={`h-3 w-3 transition-transform ${showAdvanced ? "rotate-180" : ""}`}
              />
            </button>

            {showAdvanced && (
              <div className="mt-2 space-y-2.5 rounded-lg border border-white/[0.06] bg-[#0b0c0f]/80 p-2.5">
                {showVariableControls && onChangeVariableAxes && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] text-[#666e7e]">
                      <span>Variable Font Axes</span>
                      {activeMeta?.axes && (
                        <span className="font-mono text-[9px] text-[#a855f7]">
                          {activeMeta.axes.join(" · ")}
                        </span>
                      )}
                    </div>

                    {(
                      [
                        {
                          key: "wght" as const,
                          label: "Weight (wght)",
                          min: 100,
                          max: 900,
                          step: 10,
                          fallback: 400,
                        },
                        {
                          key: "wdth" as const,
                          label: "Width (wdth)",
                          min: 75,
                          max: 125,
                          step: 1,
                          fallback: 100,
                        },
                        {
                          key: "opsz" as const,
                          label: "Optical Size (opsz)",
                          min: 8,
                          max: 144,
                          step: 1,
                          fallback: 24,
                        },
                        {
                          key: "slnt" as const,
                          label: "Slant (slnt)",
                          min: -12,
                          max: 0,
                          step: 1,
                          fallback: 0,
                        },
                      ] as const
                    ).map((axisDef) => {
                      const val = variableAxes?.[axisDef.key] ?? axisDef.fallback;
                      const isNativeAxis = activeMeta?.axes?.includes(axisDef.key);
                      return (
                        <div key={axisDef.key} className="space-y-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span
                              className={
                                isNativeAxis ? "text-[#d4d9e3]" : "text-[#666e7e]"
                              }
                            >
                              {axisDef.label}
                            </span>
                            <span className="font-mono tabular-nums text-[#9aa2b1]">
                              {val}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={axisDef.min}
                            max={axisDef.max}
                            step={axisDef.step}
                            value={val}
                            onChange={(e) =>
                              handleAxisChange(axisDef.key, Number(e.target.value))
                            }
                            className="h-1 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-[#5e72ff]"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}

                {showOpenTypeControls && onChangeOpenType && (
                  <div className="border-t border-white/[0.06] pt-2">
                    <div className="mb-1.5 text-[10px] text-[#666e7e]">
                      OpenType Features
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { key: "tnum" as const, code: "tnum", label: "Tabular Nums" },
                          { key: "liga" as const, code: "liga", label: "Ligatures" },
                          { key: "ss01" as const, code: "ss01", label: "Stylistic 01" },
                          { key: "smcp" as const, code: "smcp", label: "Small Caps" },
                        ] as const
                      ).map((feat) => {
                        const active = Boolean(openType?.[feat.key]);
                        return (
                          <button
                            key={feat.key}
                            type="button"
                            onClick={() => handleOpenTypeToggle(feat.key)}
                            className={`flex items-center justify-between rounded-md border px-2 py-1 text-[10px] transition-colors ${
                              active
                                ? "border-[#5e72ff]/70 bg-[#5e72ff]/18 text-[#e5e9ff]"
                                : "border-white/[0.08] bg-[#181b23] text-[#9aa2b1] hover:border-white/[0.15] hover:text-[#f2f4f8]"
                            }`}
                          >
                            <span>{feat.label}</span>
                            <span className="font-mono text-[9px] opacity-75">
                              {feat.code}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
    </div>
  );

  if (variant === "inline") {
    return (
      <div
        ref={rootRef}
        className="rounded-xl border border-white/[0.08] bg-[#12141a] p-3"
      >
        {label && (
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9aa2b1]">
              {label}
            </span>
            <span
              className="text-[12px] text-[#f2f4f8]"
              style={{ fontFamily: `"${value}", sans-serif` }}
            >
              {value}
            </span>
          </div>
        )}
        {explorerBody}
      </div>
    );
  }

  return (
    <div ref={rootRef} className="relative">
      {label && (
        <div className="mb-1 text-[10px] font-medium uppercase tracking-wider text-[#9aa2b1]">
          {label}
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex h-8 w-full items-center justify-between gap-2 rounded-md border bg-[#181b23] px-2.5 text-left transition-colors ${
          open
            ? "border-[#5e72ff]/70 ring-1 ring-[#5e72ff]/30"
            : "border-white/[0.08] hover:border-white/[0.16]"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Type className="h-3.5 w-3.5 shrink-0 text-[#5e72ff]" />
          <span
            className="truncate text-[12px] text-[#f2f4f8]"
            style={{ fontFamily: `"${value}", sans-serif` }}
          >
            {value}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {getGoogleFontMeta(value)?.variable && (
            <span className="rounded bg-[#a855f7]/20 px-1 py-0.5 font-mono text-[8px] font-semibold text-[#d8b4fe]">
              VAR
            </span>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 text-[#666e7e] transition-transform ${open ? "rotate-180" : ""}`}
          />
        </span>
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-1.5 w-[276px] rounded-xl border border-white/[0.12] bg-[#12141a] p-2.5 shadow-[0_20px_56px_rgba(0,0,0,0.72)]">
          {explorerBody}
        </div>
      )}
    </div>
  );
}
