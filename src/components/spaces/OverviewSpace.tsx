"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Component,
  ExternalLink,
  FileText,
  Layers,
  Palette,
  Pencil,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import type { ComponentDefinition, DesignDocument, PageDefinition } from "@/types/document";
import { useStudioStore } from "@/store/studio-store";
import { DomNodeRenderer } from "@/components/canvas/DomNodeRenderer";
import {
  compileInteractiveStateCss,
  compileTokensToCssVariables,
} from "@/lib/css-compiler";
import {
  getAllComponentInstances,
  getComponentVariantRootId,
} from "@/lib/component-resolver";
import { ensureGoogleFontsLoaded } from "@/lib/google-fonts";

const WIDE_COMPONENT_VIRTUAL_WIDTH = 900;
const WIDE_COMPONENT_FALLBACK_SCALE = 0.32;
const PAGE_VIRTUAL_WIDTH = 1440;
const PAGE_FALLBACK_SCALE = 0.24;

interface ComponentThumbnailProps {
  component: ComponentDefinition;
  doc: DesignDocument;
}

const ComponentThumbnail: React.FC<ComponentThumbnailProps> = ({ component, doc }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const compactInnerRef = useRef<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState<number>(0);
  const [compactNaturalWidth, setCompactNaturalWidth] = useState<number>(0);

  const masterRootId = getComponentVariantRootId(component, component.defaultVariant);
  const masterRoot = masterRootId ? doc.nodes[masterRootId] : null;

  const isWide = Boolean(
    masterRoot &&
      (masterRoot.sizing.widthMode === "fill" ||
        (masterRoot.sizing.widthMode === "fixed" && (masterRoot.sizing.width ?? 0) >= 420))
  );

  useLayoutEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const measure = () => {
      setStageWidth(stageEl.clientWidth);
      if (compactInnerRef.current) {
        setCompactNaturalWidth(compactInnerRef.current.scrollWidth);
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stageEl);
    if (compactInnerRef.current) {
      ro.observe(compactInnerRef.current);
    }
    return () => ro.disconnect();
  }, [masterRootId, isWide, doc]);

  if (!masterRootId || !masterRoot) {
    return (
      <div className="flex h-[172px] w-full items-center justify-center bg-[#F8F9FB] text-[11px] text-slate-400">
        Empty component
      </div>
    );
  }

  const wideScale =
    stageWidth > 24
      ? Math.min(0.36, (stageWidth - 24) / WIDE_COMPONENT_VIRTUAL_WIDTH)
      : WIDE_COMPONENT_FALLBACK_SCALE;

  const compactMaxAvailable = Math.max(160, (stageWidth || 280) - 32);
  const compactScale =
    !isWide && compactNaturalWidth > compactMaxAvailable
      ? Math.max(0.45, compactMaxAvailable / compactNaturalWidth)
      : 1;

  return (
    <div
      ref={stageRef}
      className="studio-doc-root pointer-events-none relative flex h-[172px] w-full items-center justify-center overflow-hidden bg-[#F8F9FB] select-none"
      style={{
        backgroundImage:
          "radial-gradient(rgba(15, 23, 42, 0.06) 1px, transparent 1px)",
        backgroundSize: "14px 14px",
      }}
    >
      {isWide ? (
        <div
          className="pointer-events-none absolute top-3 left-3 select-none"
          style={{
            width: `${WIDE_COMPONENT_VIRTUAL_WIDTH}px`,
            transform: `scale(${wideScale})`,
            transformOrigin: "top left",
          }}
        >
          <DomNodeRenderer
            nodeId={masterRootId}
            doc={doc}
            breakpoint="desktop"
            readOnly={true}
          />
        </div>
      ) : (
        <div
          ref={compactInnerRef}
          className="pointer-events-none flex items-center justify-center select-none"
          style={{
            transform: compactScale < 1 ? `scale(${compactScale})` : undefined,
            transformOrigin: "center center",
          }}
        >
          <DomNodeRenderer
            nodeId={masterRootId}
            doc={doc}
            breakpoint="desktop"
            readOnly={true}
          />
        </div>
      )}

      {/* Soft bottom fade for tall previews */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-[#F8F9FB]/90 to-transparent" />
    </div>
  );
};

interface PageThumbnailProps {
  page: PageDefinition;
  doc: DesignDocument;
}

const PageThumbnail: React.FC<PageThumbnailProps> = ({ page, doc }) => {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [frameWidth, setFrameWidth] = useState<number>(0);

  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const measure = () => setFrameWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale =
    frameWidth > 0 ? frameWidth / PAGE_VIRTUAL_WIDTH : PAGE_FALLBACK_SCALE;

  return (
    <div
      ref={frameRef}
      className="studio-doc-root pointer-events-none relative h-[210px] w-full overflow-hidden bg-white select-none"
    >
      <div
        className="pointer-events-none absolute top-0 left-0 select-none"
        style={{
          width: `${PAGE_VIRTUAL_WIDTH}px`,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
        }}
      >
        <DomNodeRenderer
          nodeId={page.rootNodeId}
          doc={doc}
          page={page}
          breakpoint="desktop"
          readOnly={true}
        />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-white/75 to-transparent" />
    </div>
  );
};

export function OverviewSpace() {
  const doc = useStudioStore((s) => s.doc);
  const setActiveSpace = useStudioStore((s) => s.setActiveSpace);
  const setActiveComponentId = useStudioStore((s) => s.setActiveComponentId);
  const setSelectedNodeIds = useStudioStore((s) => s.setSelectedNodeIds);
  const setActivePageId = useStudioStore((s) => s.setActivePageId);
  const instantiateComponent = useStudioStore((s) => s.instantiateComponent);
  const renameComponent = useStudioStore((s) => s.renameComponent);
  const addPage = useStudioStore((s) => s.addPage);

  const [isAddingPageHeader, setIsAddingPageHeader] = useState(false);
  const [isAddingPageCard, setIsAddingPageCard] = useState(false);
  const [newPageName, setNewPageName] = useState("");
  const [renamingCompId, setRenamingCompId] = useState<string | null>(null);
  const [renameCompDraft, setRenameCompDraft] = useState("");
  const headerInputRef = useRef<HTMLInputElement | null>(null);
  const cardInputRef = useRef<HTMLInputElement | null>(null);

  const componentList = useMemo(() => Object.values(doc.components), [doc.components]);

  const tokenCount = useMemo(() => {
    const t = doc.tokens;
    return (
      t.colors.length +
      t.typography.length +
      t.spacing.length +
      t.radii.length +
      t.shadows.length
    );
  }, [doc.tokens]);

  const compiledCss = useMemo(() => {
    const vars = compileTokensToCssVariables(doc.tokens, ".studio-doc-root");
    const states = compileInteractiveStateCss(doc.nodes, ".studio-doc-root");
    return `${vars}\n\n${states}`;
  }, [doc.tokens, doc.nodes]);

  useEffect(() => {
    const fams = new Set(doc.tokens.typography.map((t) => t.fontFamily));
    for (const node of Object.values(doc.nodes)) {
      if (node.text?.style.fontFamily) fams.add(node.text.style.fontFamily);
    }
    ensureGoogleFontsLoaded(Array.from(fams));
  }, [doc.tokens.typography, doc.nodes]);

  useEffect(() => {
    if (isAddingPageHeader) {
      headerInputRef.current?.focus();
    }
  }, [isAddingPageHeader]);

  useEffect(() => {
    if (isAddingPageCard) {
      cardInputRef.current?.focus();
    }
  }, [isAddingPageCard]);

  const handleOpenEditComponent = (comp: ComponentDefinition) => {
    const masterRootId = getComponentVariantRootId(comp, comp.defaultVariant);
    setActiveComponentId(comp.id);
    if (masterRootId) {
      setSelectedNodeIds([masterRootId]);
    } else {
      setSelectedNodeIds([]);
    }
    setActiveSpace("edit-component");
  };

  const handleAddComponentToPage = (compId: string) => {
    instantiateComponent(compId);
    setActiveSpace("pages");
  };

  const handleOpenPage = (pageId: string) => {
    setActivePageId(pageId);
    setActiveSpace("pages");
  };

  const handleCreatePageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPageName.trim();
    if (!trimmed) return;
    addPage(trimmed);
    setNewPageName("");
    setIsAddingPageHeader(false);
    setIsAddingPageCard(false);
  };

  const cancelNewPage = () => {
    setNewPageName("");
    setIsAddingPageHeader(false);
    setIsAddingPageCard(false);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#F5F6F9] text-slate-900">
      <style dangerouslySetInnerHTML={{ __html: compiledCss }} />

      {/* ── TOP HEADER BAR ── */}
      <header className="sticky top-0 z-20 border-b border-slate-900/10 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-4 sm:px-8">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="truncate text-[16px] font-semibold tracking-tight text-slate-900">
                {doc.name}
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/10 bg-[#F5F6F9] px-2.5 py-0.5 font-mono text-[10.5px] font-medium tabular-nums text-slate-600">
                <span>
                  {componentList.length}{" "}
                  {componentList.length === 1 ? "Component" : "Components"}
                </span>
                <span className="text-slate-300">·</span>
                <span>
                  {doc.pages.length} {doc.pages.length === 1 ? "Page" : "Pages"}
                </span>
                <span className="text-slate-300">·</span>
                <span>
                  {tokenCount} {tokenCount === 1 ? "Token" : "Tokens"}
                </span>
              </span>
            </div>
            <p className="mt-0.5 text-[12px] text-slate-500">
              Studio Overview — reusable components, responsive pages, and live CSS tokens.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAddingPageHeader ? (
              <form
                onSubmit={handleCreatePageSubmit}
                className="flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-2 py-1 shadow-xs ring-2 ring-indigo-500/15"
              >
                <FileText className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                <input
                  ref={headerInputRef}
                  type="text"
                  value={newPageName}
                  onChange={(e) => setNewPageName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") cancelNewPage();
                  }}
                  placeholder="Page name (e.g. Pricing)"
                  className="w-40 bg-transparent text-[11.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!newPageName.trim()}
                  className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md bg-[#4F46E5] px-2 text-[11px] font-semibold text-white transition-colors hover:bg-[#4338CA] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Check className="h-3 w-3" />
                  Create
                </button>
                <button
                  type="button"
                  onClick={cancelNewPage}
                  className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Cancel new page"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsAddingPageCard(false);
                  setIsAddingPageHeader(true);
                }}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-900/12 bg-white px-3 text-[11.5px] font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700"
              >
                <Plus className="h-3.5 w-3.5 text-indigo-600" />
                New Page
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveSpace("tokens")}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-900/12 bg-white px-3 text-[11.5px] font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-slate-900/20 hover:bg-[#F5F6F9] hover:text-slate-900"
            >
              <Palette className="h-3.5 w-3.5 text-slate-500" />
              Design System
            </button>

            <button
              type="button"
              onClick={() => setActiveSpace("build-component")}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#9333EA] px-3.5 text-[11.5px] font-semibold text-white shadow-[0_4px_14px_rgba(147,51,234,0.28)] transition-all hover:bg-[#7E22CE] active:scale-[0.98]"
            >
              <Plus className="h-3.5 w-3.5" />
              Build Component
            </button>
          </div>
        </div>
      </header>

      {/* ── MAIN GALLERY CONTENT ── */}
      <main className="mx-auto flex max-w-[1440px] flex-col gap-12 px-6 py-8 sm:px-8">
        {/* ── SECTION 1: ALL COMPONENTS ── */}
        <section aria-labelledby="overview-components-heading">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-purple-200 bg-purple-50 text-purple-600">
                <Component className="h-3.5 w-3.5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2
                    id="overview-components-heading"
                    className="text-[14px] font-semibold tracking-tight text-slate-900"
                  >
                    All Components
                  </h2>
                  <span className="rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-purple-700">
                    {componentList.length}
                  </span>
                </div>
                <p className="text-[11.5px] text-slate-500">
                  Live master components with synced variants and token bindings.
                </p>
              </div>
            </div>

            {componentList.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveSpace("build-component")}
                className="inline-flex cursor-pointer items-center gap-1.5 text-[11.5px] font-semibold text-purple-700 transition-colors hover:text-purple-900"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Explore new component with AI
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {componentList.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-900/15 bg-white/75 px-6 py-14 text-center">
              <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-purple-200 bg-purple-50 text-purple-600 shadow-xs">
                <Component className="h-6 w-6" />
              </div>
              <h3 className="text-[14px] font-semibold text-slate-900">
                No Reusable Components Yet
              </h3>
              <p className="mt-1 max-w-md text-[12px] leading-relaxed text-slate-500">
                Generate 3 live HTML/CSS component variations side-by-side with AI, then refine
                and reuse them across every page.
              </p>
              <button
                type="button"
                onClick={() => setActiveSpace("build-component")}
                className="mt-5 inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-[#9333EA] px-4 text-[12px] font-semibold text-white shadow-[0_6px_18px_rgba(147,51,234,0.28)] transition-all hover:bg-[#7E22CE] active:scale-[0.98]"
              >
                <Plus className="h-3.5 w-3.5" />
                Build Your First Component with AI
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {componentList.map((comp) => {
                const variantCount = Object.keys(comp.variants).length;
                const usageCount = getAllComponentInstances(doc, comp.id).length;

                return (
                  <article
                    key={comp.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-slate-900/10 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-purple-400/50 hover:shadow-[0_12px_30px_rgba(15,23,42,0.08)]"
                  >
                    {/* Live Miniature Stage */}
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenEditComponent(comp)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleOpenEditComponent(comp);
                        }
                      }}
                      className="relative cursor-pointer border-b border-slate-900/8 transition-opacity group-hover:opacity-98 focus:outline-none"
                      aria-label={`Edit ${comp.name} component`}
                    >
                      <ComponentThumbnail component={comp} doc={doc} />
                      <span className="pointer-events-none absolute top-2.5 right-2.5 rounded-md border border-slate-900/10 bg-white/90 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold tabular-nums text-slate-600 shadow-2xs backdrop-blur-xs">
                        {variantCount}v
                      </span>
                    </div>

                    {/* Card Footer */}
                    <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          {renamingCompId === comp.id ? (
                            <input
                              type="text"
                              autoFocus
                              value={renameCompDraft}
                              onChange={(e) => setRenameCompDraft(e.target.value)}
                              onClick={(e) => e.stopPropagation()}
                              onBlur={() => {
                                const clean = renameCompDraft.trim();
                                if (clean && clean !== comp.name) {
                                  renameComponent(comp.id, clean);
                                }
                                setRenamingCompId(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  const clean = renameCompDraft.trim();
                                  if (clean && clean !== comp.name) {
                                    renameComponent(comp.id, clean);
                                  }
                                  setRenamingCompId(null);
                                } else if (e.key === "Escape") {
                                  e.preventDefault();
                                  setRenamingCompId(null);
                                }
                              }}
                              aria-label={`Rename ${comp.name}`}
                              className="h-6.5 w-full rounded-md border border-purple-400 bg-white px-2 text-[12.5px] font-semibold tracking-tight text-slate-900 shadow-2xs outline-none ring-2 ring-purple-500/20"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setRenameCompDraft(comp.name);
                                setRenamingCompId(comp.id);
                              }}
                              title="Click to rename component"
                              className="group/name -ml-1 inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md px-1 py-0.5 text-left transition-colors hover:bg-purple-50"
                            >
                              <h3 className="truncate text-[13px] font-semibold tracking-tight text-slate-900 group-hover/name:text-purple-900">
                                {comp.name}
                              </h3>
                              <Pencil className="h-3 w-3 shrink-0 text-slate-400 opacity-0 transition-opacity group-hover:opacity-70 group-hover/name:text-purple-600 group-hover/name:opacity-100" />
                            </button>
                          )}
                          <p className="mt-0.5 truncate text-[11px] text-slate-500">
                            {comp.category || "Custom"}
                          </p>
                        </div>

                        <span
                          className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums ${
                            usageCount > 0
                              ? "border-purple-200 bg-purple-50 text-purple-700"
                              : "border-slate-900/10 bg-[#F5F6F9] text-slate-500"
                          }`}
                        >
                          Used {usageCount}×
                        </span>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditComponent(comp)}
                          className="inline-flex h-7.5 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-900/10 bg-[#F5F6F9] px-2.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-purple-300 hover:bg-purple-50 hover:text-purple-800"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddComponentToPage(comp.id)}
                          className="inline-flex h-7.5 flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/80 px-2.5 text-[11px] font-semibold text-indigo-700 transition-colors hover:border-indigo-300 hover:bg-indigo-100 hover:text-indigo-900"
                        >
                          <Plus className="h-3 w-3" />
                          Add to Page
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* ── SECTION 2: ALL PAGES ── */}
        <section aria-labelledby="overview-pages-heading" className="pb-6">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-600">
                <Layers className="h-3.5 w-3.5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2
                    id="overview-pages-heading"
                    className="text-[14px] font-semibold tracking-tight text-slate-900"
                  >
                    All Pages
                  </h2>
                  <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-indigo-700">
                    {doc.pages.length}
                  </span>
                </div>
                <p className="text-[11.5px] text-slate-500">
                  Responsive desktop, tablet, and mobile artboards rendered directly in HTML/CSS.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {doc.pages.map((page) => (
              <article
                key={page.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-900/10 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-indigo-400/50 hover:shadow-[0_14px_34px_rgba(15,23,42,0.09)]"
              >
                {/* Live 1440 Desktop Page Thumbnail */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => handleOpenPage(page.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleOpenPage(page.id);
                    }
                  }}
                  className="cursor-pointer border-b border-slate-900/10 bg-[#F8F9FB] focus:outline-none"
                  aria-label={`Open ${page.name} page`}
                >
                  {/* Crisp miniature browser chrome strip */}
                  <div className="flex items-center justify-between border-b border-slate-900/8 bg-[#F8F9FB] px-3 py-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-slate-300" />
                      <span className="h-2 w-2 rounded-full bg-slate-300" />
                      <span className="h-2 w-2 rounded-full bg-slate-300" />
                    </div>
                    <span className="max-w-[180px] truncate rounded bg-white px-2 py-0.5 font-mono text-[9.5px] text-slate-500 ring-1 ring-slate-900/8">
                      {page.slug}
                    </span>
                    <span className="font-mono text-[9px] tabular-nums text-slate-400">
                      1440px
                    </span>
                  </div>

                  <PageThumbnail page={page} doc={doc} />
                </div>

                {/* Page Card Footer */}
                <div className="flex flex-1 flex-col justify-between gap-3.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-[13.5px] font-semibold tracking-tight text-slate-900">
                        {page.name}
                      </h3>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                        {page.slug}
                      </p>
                    </div>

                    <span className="shrink-0 rounded-full border border-slate-900/10 bg-[#F5F6F9] px-2.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-slate-600">
                      1440 · 834 · 390
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenPage(page.id)}
                      className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#4F46E5] px-3 text-[11.5px] font-semibold text-white shadow-[0_3px_10px_rgba(79,70,229,0.22)] transition-all hover:bg-[#4338CA] active:scale-[0.98]"
                    >
                      Open Page
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>

                    <a
                      href={`/p/${doc.shareId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-900/12 bg-white px-3 text-[11.5px] font-semibold text-slate-700 transition-colors hover:border-slate-900/20 hover:bg-[#F5F6F9] hover:text-slate-900"
                    >
                      Preview
                      <ExternalLink className="h-3 w-3 text-slate-400" />
                    </a>
                  </div>
                </div>
              </article>
            ))}

            {/* Dashed + New Page Card */}
            <div className="flex min-h-[324px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-900/18 bg-white/60 p-6 text-center transition-all hover:border-indigo-400/60 hover:bg-white">
              {isAddingPageCard ? (
                <form
                  onSubmit={handleCreatePageSubmit}
                  className="flex w-full max-w-[260px] flex-col gap-3"
                >
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-600">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-[13px] font-semibold text-slate-900">
                      Create New Page
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Adds Desktop, Tablet, and Mobile artboards.
                    </p>
                  </div>
                  <input
                    ref={cardInputRef}
                    type="text"
                    value={newPageName}
                    onChange={(e) => setNewPageName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") cancelNewPage();
                    }}
                    placeholder="e.g. Case Studies"
                    className="h-9 w-full rounded-lg border border-slate-900/15 bg-white px-3 text-[12px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={cancelNewPage}
                      className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center rounded-lg border border-slate-900/12 bg-white text-[11.5px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!newPageName.trim()}
                      className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#4F46E5] text-[11.5px] font-semibold text-white transition-colors hover:bg-[#4338CA] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingPageHeader(false);
                    setIsAddingPageCard(true);
                  }}
                  className="group flex h-full w-full cursor-pointer flex-col items-center justify-center gap-2.5 focus:outline-none"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-900/10 bg-[#F5F6F9] text-slate-500 transition-all group-hover:border-indigo-200 group-hover:bg-indigo-50 group-hover:text-indigo-600">
                    <Plus className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[13px] font-semibold text-slate-800 group-hover:text-indigo-700">
                      + New Page
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-slate-500">
                      Start a new responsive canvas artboard
                    </p>
                  </div>
                </button>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
