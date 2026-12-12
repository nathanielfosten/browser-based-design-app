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
        <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search 38 curated Google Fonts..."
          className="h-8 w-full rounded-lg border border-slate-900/10 bg-[#F4F5F8] pl-8 pr-7 text-[11px] text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:bg-white"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute right-2 text-slate-400 hover:text-slate-700"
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
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "border border-slate-900/10 bg-[#F4F5F8] text-slate-600 hover:border-slate-900/20 hover:bg-[#EBEDF3] hover:text-slate-900"
              }`}
            >
              {pill}
            </button>
          );
        })}
      </div>

      {/* Hover Preview Live Banner */}
      <div className="flex items-center justify-between rounded-md border border-slate-900/8 bg-[#F8F9FB] px-2 py-1 text-[10px]">
        <span className="flex items-center gap-1.5 text-slate-600">
          <Sparkles className="h-3 w-3 text-indigo-600" />
          {hoveredFamily ? (
            <span>
              Live previewing{" "}
              <strong className="font-semibold text-slate-900">{hoveredFamily}</strong>
            </span>
          ) : (
            <span>Hover any font for live canvas preview</span>
          )}
        </span>
        <span className="font-mono text-[9px] text-slate-400">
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
                  ? "border-indigo-300 bg-indigo-50"
                  : isHovered
                    ? "border-slate-900/12 bg-[#F4F5F8]"
                    : "border-transparent bg-transparent hover:bg-[#F4F5F8]"
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className="truncate text-[14px] leading-tight text-slate-900"
                    style={{ fontFamily: `"${font.family}", sans-serif` }}
                  >
                    {font.family}
                  </span>
                  {font.variable && (
                    <span className="shrink-0 rounded border border-purple-200 bg-purple-50 px-1 py-0.5 font-mono text-[8px] font-semibold tracking-wider text-purple-700">
                      VAR
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-500">
                  <span>{font.category}</span>
                  <span>·</span>
                  <span className="truncate">{font.tagline}</span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {isSelected && <Check className="h-3.5 w-3.5 text-indigo-600" />}
              </div>
            </button>
          );
        })}

        {filteredFonts.length === 0 && (
          <div className="py-6 text-center text-[11px] text-slate-500">
            No fonts matching &ldquo;{query}&rdquo;
          </div>
        )}
      </div>

      {/* Variable Axes + OpenType Drawer */}
      {(showVariableControls || showOpenTypeControls) &&
        (onChangeVariableAxes || onChangeOpenType) && (
          <div className="border-t border-slate-900/8 pt-2">
            <button
              type="button"
              onClick={() => setShowAdvanced((s) => !s)}
              className="flex w-full items-center justify-between rounded-md px-1 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 hover:text-slate-900"
            >
              <span className="flex items-center gap-1.5">
                <SlidersHorizontal className="h-3 w-3 text-indigo-600" />
                Variable Axes &amp; OpenType
              </span>
              <ChevronDown
                className={`h-3 w-3 transition-transform ${showAdvanced ? "rotate-180" : ""}`}
              />
            </button>

            {showAdvanced && (
              <div className="mt-2 space-y-2.5 rounded-lg border border-slate-900/8 bg-[#F8F9FB] p-2.5">
                {showVariableControls && onChangeVariableAxes && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span className="font-medium">Variable Font Axes</span>
                      {activeMeta?.axes && (
                        <span className="font-mono text-[9px] font-medium text-purple-700">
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
                                isNativeAxis ? "font-medium text-slate-800" : "text-slate-400"
                              }
                            >
                              {axisDef.label}
                            </span>
                            <span className="font-mono tabular-nums text-slate-600">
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
                            className="h-1 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-indigo-600"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}

                {showOpenTypeControls && onChangeOpenType && (
                  <div className="border-t border-slate-900/8 pt-2">
                    <div className="mb-1.5 text-[10px] font-medium text-slate-500">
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
                            className={`flex items-center justify-between rounded-md border px-2 py-1 text-[10px] font-medium transition-colors ${
                              active
                                ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                                : "border-slate-900/10 bg-white text-slate-600 hover:border-slate-900/20 hover:text-slate-900"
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
        className="rounded-xl border border-slate-900/10 bg-white p-3 shadow-xs"
      >
        {label && (
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {label}
            </span>
            <span
              className="text-[12px] font-medium text-slate-900"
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
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          {label}
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex h-8 w-full items-center justify-between gap-2 rounded-md border bg-[#F4F5F8] px-2.5 text-left transition-colors ${
          open
            ? "border-indigo-500 bg-white ring-2 ring-indigo-500/20"
            : "border-slate-900/10 hover:border-slate-900/20 hover:bg-[#ECEEF3]"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Type className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
          <span
            className="truncate text-[12px] font-medium text-slate-900"
            style={{ fontFamily: `"${value}", sans-serif` }}
          >
            {value}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {getGoogleFontMeta(value)?.variable && (
            <span className="rounded border border-purple-200 bg-purple-50 px-1 py-0.5 font-mono text-[8px] font-semibold text-purple-700">
              VAR
            </span>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </span>
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-1.5 w-[276px] rounded-xl border border-slate-900/12 bg-white p-2.5 text-slate-900 shadow-2xl">
          {explorerBody}
        </div>
      )}
    </div>
  );
}
