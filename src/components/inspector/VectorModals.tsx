"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, Code2, Search, ShieldCheck, Sparkles, Upload, X } from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import {
  ICON_CATEGORIES,
  ICON_LIBRARY,
  type IconCategory,
  type IconEntry,
} from "@/data/icon-library";
import { parseAndSanitizeSvg } from "@/lib/vector-engine";
import { resolveTokenDisplayValue } from "@/lib/css-compiler";

function resolveInsertParentId(): string {
  const state = useStudioStore.getState();
  const { doc, activeSpace, activePageId, activeComponentId, selectedNodeIds } = state;

  if (selectedNodeIds.length > 0) {
    const selected = doc.nodes[selectedNodeIds[0]];
    if (selected) {
      if (selected.type === "stack" || selected.type === "grid") {
        return selected.id;
      }
      if (selected.parentId && doc.nodes[selected.parentId]) {
        return selected.parentId;
      }
    }
  }

  if (activeSpace === "components" && activeComponentId) {
    const comp = doc.components[activeComponentId];
    if (comp) {
      const firstRoot = Object.values(comp.variants)[0];
      if (firstRoot && doc.nodes[firstRoot]) return firstRoot;
    }
  }

  const page = doc.pages.find((p) => p.id === activePageId) ?? doc.pages[0];
  return page?.rootNodeId ?? Object.keys(doc.nodes)[0] ?? "";
}

interface SvgSample {
  id: string;
  label: string;
  markup: string;
}

const AGENCY_SVG_SAMPLES: SvgSample[] = [
  {
    id: "monogram",
    label: "Atelier Monogram",
    markup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <title>Atelier Monogram</title>
  <path d="M32 6L56 54H44.5L32 28.5L19.5 54H8L32 6Z" fill="#6366F1"/>
  <path d="M23.5 44H40.5L44.5 54H19.5L23.5 44Z" fill="#818CF8"/>
</svg>`,
  },
  {
    id: "orbital",
    label: "Orbital Crest",
    markup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <title>Orbital Crest</title>
  <circle cx="32" cy="32" r="24" stroke="#6366F1" stroke-width="3.5"/>
  <ellipse cx="32" cy="32" rx="24" ry="10" transform="rotate(-32 32 32)" stroke="#6366F1" stroke-width="2.5"/>
  <circle cx="32" cy="32" r="6" fill="#6366F1"/>
</svg>`,
  },
  {
    id: "spark",
    label: "Kinetic Spark",
    markup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <title>Kinetic Spark</title>
  <path d="M32 4C34.2 19.6 44.4 29.8 60 32C44.4 34.2 34.2 44.4 32 60C29.8 44.4 19.6 34.2 4 32C19.6 29.8 29.8 19.6 32 4Z" fill="#6366F1"/>
</svg>`,
  },
];

const ICON_SIZES = [20, 24, 32, 48] as const;

export function VectorModals() {
  const iconPickerOpen = useStudioStore((s) => s.iconPickerOpen);
  const svgImportOpen = useStudioStore((s) => s.svgImportOpen);
  const activeTool = useStudioStore((s) => s.activeTool);
  const tokens = useStudioStore((s) => s.doc.tokens);
  const setModalOpen = useStudioStore((s) => s.setModalOpen);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const addNode = useStudioStore((s) => s.addNode);
  const showToast = useStudioStore((s) => s.showToast);

  // =========================================================================
  // Icon Picker State
  // =========================================================================
  const [iconSearch, setIconSearch] = useState("");
  const [iconCategory, setIconCategory] = useState<IconCategory | "All">("All");
  const [iconSize, setIconSize] = useState<number>(24);
  const [iconStrokeToken, setIconStrokeToken] = useState<string>("var(--color-text)");

  const filteredIcons = useMemo(() => {
    const q = iconSearch.trim().toLowerCase();
    return ICON_LIBRARY.filter((icon) => {
      if (iconCategory !== "All" && icon.category !== iconCategory) return false;
      if (!q) return true;
      return (
        icon.name.toLowerCase().includes(q) ||
        icon.category.toLowerCase().includes(q) ||
        (icon.keywords?.some((kw) => kw.includes(q)) ?? false)
      );
    });
  }, [iconCategory, iconSearch]);

  const closeIconPicker = () => {
    setModalOpen("iconPickerOpen", false);
    if (activeTool === "icon") {
      setActiveTool("select");
    }
  };

  const handleInsertIcon = (icon: IconEntry) => {
    const parentId = resolveInsertParentId();
    addNode(parentId, {
      name: `${icon.name} Icon`,
      type: "vector",
      sizing: {
        widthMode: "fixed",
        heightMode: "fixed",
        width: iconSize,
        height: iconSize,
      },
      positioning: { mode: "flow" },
      styles: {},
      vector: {
        shapeKind: "icon",
        iconName: icon.name,
        viewBox: { width: 24, height: 24 },
        pathData: icon.pathData,
        closed: false,
        fill: "none",
        stroke: iconStrokeToken,
        strokeWidth: icon.strokeWidth,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      },
    });
    closeIconPicker();
    showToast(`Inserted ${icon.name} icon`);
  };

  // =========================================================================
  // SVG Paste / Import State
  // =========================================================================
  const [rawSvg, setRawSvg] = useState<string>(AGENCY_SVG_SAMPLES[0].markup);
  const [bindAccentToken, setBindAccentToken] = useState<boolean>(true);

  const parsedSvg = useMemo(() => {
    if (!svgImportOpen) return null;
    return parseAndSanitizeSvg(rawSvg, {
      bindAccentToken,
      accentToken: "var(--color-accent)",
    });
  }, [bindAccentToken, rawSvg, svgImportOpen]);

  const accentHex = useMemo(
    () => resolveTokenDisplayValue("var(--color-accent)", tokens) || "#6366F1",
    [tokens]
  );

  const previewHtml = useMemo(() => {
    if (!parsedSvg?.rawSvgInner) return null;
    return parsedSvg.rawSvgInner.replaceAll("var(--color-accent)", accentHex);
  }, [accentHex, parsedSvg?.rawSvgInner]);

  const closeSvgImport = () => {
    setModalOpen("svgImportOpen", false);
  };

  const handleImportSvg = () => {
    if (!parsedSvg) return;
    const parentId = resolveInsertParentId();

    const vbW = Math.max(1, parsedSvg.viewBox.width);
    const vbH = Math.max(1, parsedSvg.viewBox.height);
    const aspect = vbW / vbH;
    // Scale neatly for flow layout (between 48px and 140px max dimension)
    const maxDim = Math.min(140, Math.max(56, Math.max(vbW, vbH)));
    const width = aspect >= 1 ? Math.round(maxDim) : Math.max(24, Math.round(maxDim * aspect));
    const height = aspect >= 1 ? Math.max(24, Math.round(maxDim / aspect)) : Math.round(maxDim);

    addNode(parentId, {
      name: parsedSvg.name || "Imported SVG",
      type: "vector",
      sizing: {
        widthMode: "fixed",
        heightMode: "fixed",
        width,
        height,
      },
      positioning: { mode: "flow" },
      styles: {},
      vector: {
        shapeKind: "path",
        viewBox: parsedSvg.viewBox,
        pathData: parsedSvg.pathData,
        rawSvgInner: parsedSvg.rawSvgInner,
        closed: true,
        fill: parsedSvg.fill,
        stroke: parsedSvg.stroke,
        strokeWidth: parsedSvg.strokeWidth,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      },
    });

    closeSvgImport();
    showToast(`Imported "${parsedSvg.name || "SVG Vector"}" to canvas`);
  };

  // Close either modal on Escape
  useEffect(() => {
    if (!iconPickerOpen && !svgImportOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (iconPickerOpen) closeIconPicker();
        if (svgImportOpen) closeSvgImport();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [iconPickerOpen, svgImportOpen, activeTool]);

  if (!iconPickerOpen && !svgImportOpen) return null;

  const iconPreviewColor =
    resolveTokenDisplayValue(iconStrokeToken, tokens) || "#F5F7FA";

  return (
    <>
      {/* =====================================================================
          MODAL 1: Curated Icon Picker
         ===================================================================== */}
      {iconPickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeIconPicker();
          }}
        >
          <div className="flex max-h-[82vh] w-full max-w-[580px] flex-col overflow-hidden rounded-xl border border-white/[0.10] bg-[#12141a] shadow-[0_24px_64px_rgba(0,0,0,0.72)]">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
              <div className="flex items-center gap-2">
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#5e72ff]/15 text-[#5e72ff]">
                  <Sparkles className="h-3.5 w-3.5" />
                </div>
                <div>
                  <h2 className="text-[13px] font-semibold tracking-tight text-[#f2f4f8]">
                    Curated Icon Library
                  </h2>
                  <p className="text-[11px] text-[#9aa2b1]">
                    {ICON_LIBRARY.length} token-bound 24×24 vector icons
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeIconPicker}
                className="rounded-md p-1.5 text-[#9aa2b1] hover:bg-white/[0.08] hover:text-white transition-colors"
                aria-label="Close icon picker"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Search & Filters */}
            <div className="space-y-2.5 border-b border-white/[0.08] bg-[#101218] px-4 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#666e7e]" />
                <input
                  type="text"
                  autoFocus
                  value={iconSearch}
                  onChange={(e) => setIconSearch(e.target.value)}
                  placeholder="Search icons (e.g. sparkles, arrow, rocket, shield)..."
                  className="h-8 w-full rounded-lg border border-white/[0.08] bg-[#181b23] pr-3 pl-8 text-[12px] text-[#f2f4f8] placeholder-[#666e7e] outline-none focus:border-[#5e72ff]/70"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Category Pills */}
                <div className="flex flex-wrap items-center gap-1">
                  {(["All", ...ICON_CATEGORIES] as const).map((cat) => {
                    const active = iconCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setIconCategory(cat)}
                        className={`rounded-md px-2 py-1 text-[10.5px] font-medium transition-colors ${
                          active
                            ? "bg-[#5e72ff] text-white"
                            : "bg-[#181b23] text-[#9aa2b1] hover:bg-[#202430] hover:text-white"
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                {/* Insert Size + Token Selector */}
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center rounded-md border border-white/[0.08] bg-[#181b23] p-0.5">
                    {ICON_SIZES.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setIconSize(sz)}
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums transition-colors ${
                          iconSize === sz
                            ? "bg-[#262b38] text-white"
                            : "text-[#666e7e] hover:text-[#9aa2b1]"
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    {[
                      { ref: "var(--color-text)", label: "Text" },
                      { ref: "var(--color-accent)", label: "Accent" },
                      { ref: "var(--color-text-muted)", label: "Muted" },
                    ].map((opt) => {
                      const hex = resolveTokenDisplayValue(opt.ref, tokens) || "#F5F7FA";
                      const active = iconStrokeToken === opt.ref;
                      return (
                        <button
                          key={opt.ref}
                          type="button"
                          onClick={() => setIconStrokeToken(opt.ref)}
                          title={`Bind stroke to ${opt.label} (${opt.ref})`}
                          className={`flex h-6 w-6 items-center justify-center rounded-md border transition-all ${
                            active
                              ? "border-[#5e72ff] bg-[#5e72ff]/20"
                              : "border-white/[0.08] bg-[#181b23] hover:border-white/[0.2]"
                          }`}
                        >
                          <span
                            className="h-3 w-3 rounded-full border border-white/20"
                            style={{ backgroundColor: hex }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Icon Grid */}
            <div className="flex-1 overflow-y-auto p-3.5">
              {filteredIcons.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <p className="text-[12px] font-medium text-[#9aa2b1]">
                    No icons matching &ldquo;{iconSearch}&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setIconSearch("");
                      setIconCategory("All");
                    }}
                    className="mt-2 text-[11px] text-[#5e72ff] hover:underline"
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-6">
                  {filteredIcons.map((icon) => (
                    <button
                      key={icon.name}
                      type="button"
                      onClick={() => handleInsertIcon(icon)}
                      className="group flex flex-col items-center justify-center gap-1.5 rounded-lg border border-white/[0.06] bg-[#181b23]/80 px-1.5 py-2.5 text-center transition-all hover:border-[#5e72ff]/70 hover:bg-[#5e72ff]/12 active:scale-[0.97]"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-5 w-5 transition-transform group-hover:scale-110"
                        fill="none"
                        stroke={iconPreviewColor}
                        strokeWidth={icon.strokeWidth}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d={icon.pathData} />
                      </svg>
                      <span className="w-full truncate text-[9.5px] font-medium text-[#9aa2b1] group-hover:text-white">
                        {icon.name}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-white/[0.08] bg-[#101218] px-4 py-2 text-[10.5px] text-[#666e7e]">
              <span>Click any icon to insert into active Auto Layout flow</span>
              <span className="font-mono tabular-nums">
                {filteredIcons.length} shown · {iconSize}×{iconSize}px
              </span>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: SVG Paste & Import
         ===================================================================== */}
      {svgImportOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeSvgImport();
          }}
        >
          <div className="flex w-full max-w-[600px] flex-col overflow-hidden rounded-xl border border-white/[0.10] bg-[#12141a] shadow-[0_24px_64px_rgba(0,0,0,0.72)]">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
              <div className="flex items-center gap-2">
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#5e72ff]/15 text-[#5e72ff]">
                  <Code2 className="h-3.5 w-3.5" />
                </div>
                <div>
                  <h2 className="text-[13px] font-semibold tracking-tight text-[#f2f4f8]">
                    Paste &amp; Import SVG
                  </h2>
                  <p className="text-[11px] text-[#9aa2b1]">
                    Sanitized inline vector markup with optional Accent token binding
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeSvgImport}
                className="rounded-md p-1.5 text-[#9aa2b1] hover:bg-white/[0.08] hover:text-white transition-colors"
                aria-label="Close SVG import"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="space-y-3.5 p-4">
              {/* Sample Brand Marks Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10.5px] font-medium uppercase tracking-wider text-[#666e7e]">
                  Quick Brand-Mark Samples
                </span>
                <div className="flex items-center gap-1.5">
                  {AGENCY_SVG_SAMPLES.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => setRawSvg(sample.markup)}
                      className="rounded-md border border-white/[0.08] bg-[#181b23] px-2.5 py-1 text-[10.5px] font-medium text-[#9aa2b1] hover:border-[#5e72ff]/60 hover:text-white transition-colors"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Split Editor + Live Preview */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                <div className="sm:col-span-3 space-y-1.5">
                  <label className="block text-[11px] font-medium text-[#9aa2b1]">
                    Raw SVG Markup
                  </label>
                  <textarea
                    value={rawSvg}
                    onChange={(e) => setRawSvg(e.target.value)}
                    rows={8}
                    spellCheck={false}
                    placeholder='<svg viewBox="0 0 64 64" ...>...</svg>'
                    className="w-full resize-none rounded-lg border border-white/[0.08] bg-[#0b0c0f] p-2.5 font-mono text-[11px] leading-relaxed text-[#f2f4f8] placeholder-[#666e7e] outline-none focus:border-[#5e72ff]/70"
                  />
                </div>

                <div className="sm:col-span-2 flex flex-col space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[#9aa2b1]">
                      Live Preview
                    </span>
                    {parsedSvg && (
                      <span className="font-mono text-[10px] text-[#666e7e] tabular-nums">
                        {parsedSvg.viewBox.width}×{parsedSvg.viewBox.height}
                      </span>
                    )}
                  </div>
                  <div className="studio-canvas-grid flex flex-1 min-h-[168px] flex-col items-center justify-center rounded-lg border border-white/[0.08] p-4">
                    {parsedSvg ? (
                      <svg
                        viewBox={`0 0 ${parsedSvg.viewBox.width} ${parsedSvg.viewBox.height}`}
                        className="h-24 w-24 max-w-full overflow-visible"
                      >
                        {previewHtml ? (
                          <g
                            fill={
                              parsedSvg.fill === "var(--color-accent)"
                                ? accentHex
                                : parsedSvg.fill
                            }
                            stroke={
                              parsedSvg.stroke === "var(--color-accent)"
                                ? accentHex
                                : parsedSvg.stroke
                            }
                            strokeWidth={parsedSvg.strokeWidth}
                            dangerouslySetInnerHTML={{ __html: previewHtml }}
                          />
                        ) : (
                          <path
                            d={parsedSvg.pathData}
                            fill={
                              parsedSvg.fill === "var(--color-accent)"
                                ? accentHex
                                : parsedSvg.fill
                            }
                            stroke={
                              parsedSvg.stroke === "var(--color-accent)"
                                ? accentHex
                                : parsedSvg.stroke
                            }
                            strokeWidth={parsedSvg.strokeWidth}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}
                      </svg>
                    ) : (
                      <div className="text-center text-[11px] text-[#666e7e]">
                        Paste valid <code className="text-[#9aa2b1]">&lt;svg&gt;</code> markup to preview
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Token Binding Toggle + Sanitizer Badge */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#181b23]/80 px-3 py-2.5">
                <label className="flex cursor-pointer items-center gap-2.5">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={bindAccentToken}
                    onClick={() => setBindAccentToken((v) => !v)}
                    className={`relative h-4 w-7 rounded-full transition-colors ${
                      bindAccentToken ? "bg-[#5e72ff]" : "bg-white/[0.14]"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 h-3 w-3 rounded-full bg-white transition-transform ${
                        bindAccentToken ? "translate-x-3" : "translate-x-0"
                      }`}
                    />
                  </button>
                  <span className="text-[11.5px] font-medium text-[#f2f4f8]">
                    Bind colors to active Accent token
                  </span>
                  <span className="flex items-center gap-1 rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-[#9aa2b1]">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: accentHex }}
                    />
                    --color-accent
                  </span>
                </label>

                <span className="flex items-center gap-1 text-[10.5px] text-emerald-400/90">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Scripts &amp; handlers stripped
                </span>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-white/[0.08] bg-[#101218] px-4 py-3">
              <div className="text-[11px] text-[#666e7e]">
                {parsedSvg ? (
                  <span className="flex items-center gap-1.5 text-[#9aa2b1]">
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Ready to insert {parsedSvg.name ? `"${parsedSvg.name}"` : "vector"}
                  </span>
                ) : (
                  <span className="text-amber-400/90">
                    Waiting for valid &lt;svg&gt; with at least one shape
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeSvgImport}
                  className="h-8 rounded-md border border-white/[0.08] bg-[#181b23] px-3 text-[11.5px] font-medium text-[#9aa2b1] hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!parsedSvg}
                  onClick={handleImportSvg}
                  className={`flex h-8 items-center gap-1.5 rounded-md px-3.5 text-[11.5px] font-medium transition-all ${
                    parsedSvg
                      ? "bg-[#5e72ff] text-white shadow-[0_0_20px_rgba(94,114,255,0.28)] hover:bg-[#4e62ef]"
                      : "cursor-not-allowed bg-white/[0.06] text-[#666e7e]"
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Import to Canvas
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
