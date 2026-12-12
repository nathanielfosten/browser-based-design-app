"use client";

import React, { useEffect, useMemo } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Component,
  CreditCard,
  LayoutGrid,
  Loader2,
  Menu,
  MessageSquareQuote,
  PanelTop,
  Plus,
  Sparkles,
} from "lucide-react";
import type { ComponentDefinition, SceneNode } from "@/types/document";
import { useStudioStore } from "@/store/studio-store";
import {
  compileInteractiveStateCss,
  compileTokensToCssVariables,
} from "@/lib/css-compiler";
import {
  getAllComponentInstances,
  getComponentVariantRootId,
} from "@/lib/component-resolver";
import { ensureGoogleFontsLoaded } from "@/lib/google-fonts";
import { ExplorationStrip } from "@/components/canvas/ExplorationStrip";

interface StudioArchetypeCard {
  id: string;
  title: string;
  category: string;
  description: string;
  prompt: string;
  icon: React.ComponentType<{ className?: string }>;
}

const STUDIO_ARCHETYPES: StudioArchetypeCard[] = [
  {
    id: "testimonial-grid",
    title: "Testimonial Grid",
    category: "Social Proof",
    description: "3-column editorial quotes with author metadata and subtle hairline cards.",
    prompt:
      "Create a 3-column testimonial grid component with editorial pull quotes, author names, roles, and refined studio cards using our design tokens.",
    icon: MessageSquareQuote,
  },
  {
    id: "pricing-card",
    title: "3-Tier Pricing Card",
    category: "Conversion",
    description: "Starter, Pro (featured), and Enterprise tiers with tabular prices and CTAs.",
    prompt:
      "Create a 3-tier pricing card component with Starter, Pro (highlighted recommended tier), and Enterprise plans, clear monthly pricing, feature checklists, and action buttons.",
    icon: CreditCard,
  },
  {
    id: "editorial-hero",
    title: "Editorial Hero Banner",
    category: "Hero",
    description: "Display typography headline, eyebrow badge, subcopy, and dual CTA actions.",
    prompt:
      "Create an editorial hero banner component with an uppercase eyebrow pill, bold display headline, concise supporting copy, and primary plus secondary CTA buttons.",
    icon: PanelTop,
  },
  {
    id: "feature-card",
    title: "Feature Card",
    category: "Surface",
    description: "Bento-ready capability card with icon badge, crisp title, and hover elevation.",
    prompt:
      "Create a refined bento feature card component with an icon badge, crisp title, concise description, micro-metric callout, and subtle hover elevation.",
    icon: LayoutGrid,
  },
  {
    id: "navigation-bar",
    title: "Navigation Bar",
    category: "Navigation",
    description: "Clean top bar with studio wordmark, inline links, and primary right CTA.",
    prompt:
      "Create a sleek studio navigation bar component with a brand wordmark on the left, 4 clean inline navigation links in the center, and a primary action button on the right.",
    icon: Menu,
  },
  {
    id: "metric-stat-strip",
    title: "Metric Stat Strip",
    category: "Data",
    description: "4-column KPI strip with tabular numerals, trend deltas, and hairline dividers.",
    prompt:
      "Create a 4-column metric stat strip component with large tabular numbers, concise metric labels, positive trend delta pills, and crisp hairline dividers.",
    icon: BarChart3,
  },
];

export function BuildComponentSpace() {
  const doc = useStudioStore((s) => s.doc);
  const isAiGenerating = useStudioStore((s) => s.isAiGenerating);
  const setActiveSpace = useStudioStore((s) => s.setActiveSpace);
  const setActiveComponentId = useStudioStore((s) => s.setActiveComponentId);
  const setSelectedNodeIds = useStudioStore((s) => s.setSelectedNodeIds);
  const setPendingAiPrompt = useStudioStore((s) => s.setPendingAiPrompt);
  const commitHistory = useStudioStore((s) => s.commitHistory);
  const persistNow = useStudioStore((s) => s.persistNow);
  const showToast = useStudioStore((s) => s.showToast);

  const componentList = useMemo(() => Object.values(doc.components), [doc.components]);

  const recentComponents = useMemo(() => {
    return componentList.slice(-8).reverse();
  }, [componentList]);

  const hasActiveComponentExplorations = useMemo(
    () =>
      doc.explorations.some(
        (e) =>
          e.status === "active" &&
          (e.targetSpace === "build-component" || e.workflowMode === "build-component")
      ),
    [doc.explorations]
  );

  const compiledCss = useMemo(() => {
    const vars = compileTokensToCssVariables(doc.tokens, ".studio-doc-root");
    const states = compileInteractiveStateCss(doc.nodes, ".studio-doc-root");
    return `${vars}\n\n${states}`;
  }, [doc.tokens, doc.nodes]);

  useEffect(() => {
    const fams = doc.tokens.typography.map((t) => t.fontFamily);
    ensureGoogleFontsLoaded(fams);
  }, [doc.tokens.typography]);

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

  const handleCreateBlankComponent = () => {
    commitHistory();
    const stamp = Math.random().toString(36).slice(2, 7);
    const compId = `cmp_custom_${stamp}`;
    const rootId = `m_${stamp}_root`;
    const titleId = `m_${stamp}_title`;
    const subId = `m_${stamp}_sub`;
    const nextIndex = componentList.length + 1;

    const newRoot: SceneNode = {
      id: rootId,
      name: `Studio Card ${nextIndex} / Default`,
      type: "stack",
      parentId: null,
      children: [titleId, subId],
      sizing: { widthMode: "fixed", heightMode: "hug", width: 320 },
      positioning: { mode: "flow" },
      stack: {
        direction: "col",
        gap: "var(--space-2)",
        paddingTop: "var(--space-6)",
        paddingRight: "var(--space-6)",
        paddingBottom: "var(--space-6)",
        paddingLeft: "var(--space-6)",
        align: "start",
        justify: "start",
        wrap: false,
      },
      styles: {
        background: "var(--color-surface)",
        borderRadius: "var(--radius-md)",
        borderWidth: 1,
        borderColor: "var(--color-border)",
        boxShadow: "var(--shadow-sm)",
      },
      stateStyles: {
        hover: {
          borderColor: "rgba(147, 51, 234, 0.4)",
          boxShadow: "var(--shadow-card)",
        },
      },
    };

    const newTitle: SceneNode = {
      id: titleId,
      name: "Heading",
      type: "text",
      parentId: rootId,
      children: [],
      boundPropKey: "title",
      sizing: { widthMode: "fill", heightMode: "hug" },
      positioning: { mode: "flow" },
      styles: { color: "var(--color-text)" },
      text: {
        content: "Untitled Component",
        style: { typographyTokenId: "t-h2", fontSize: 18 },
      },
    };

    const newSub: SceneNode = {
      id: subId,
      name: "Body",
      type: "text",
      parentId: rootId,
      children: [],
      boundPropKey: "subtitle",
      sizing: { widthMode: "fill", heightMode: "hug" },
      positioning: { mode: "flow" },
      styles: { color: "var(--color-text-muted)" },
      text: {
        content: "Refine layout, variants, or click any element to annotate.",
        style: { typographyTokenId: "t-body", fontSize: 13 },
      },
    };

    const compDef: ComponentDefinition = {
      id: compId,
      name: `Studio Card ${nextIndex}`,
      category: "Custom",
      description: "Blank Auto Layout master component ready for customization.",
      variantAxes: [{ id: `ax_${stamp}`, name: "Variant", options: ["Default"] }],
      variants: { "Variant=Default": rootId },
      defaultVariant: { Variant: "Default" },
      props: [
        {
          id: `p_${stamp}_1`,
          key: "title",
          label: "Title",
          type: "text",
          defaultValue: "Untitled Component",
        },
        {
          id: `p_${stamp}_2`,
          key: "subtitle",
          label: "Subtitle",
          type: "text",
          defaultValue: "Refine layout, variants, or click any element to annotate.",
        },
      ],
    };

    useStudioStore.setState((s) => {
      s.doc.nodes[rootId] = newRoot;
      s.doc.nodes[titleId] = newTitle;
      s.doc.nodes[subId] = newSub;
      s.doc.components[compId] = compDef;
      s.activeComponentId = compId;
      s.selectedNodeIds = [rootId];
      s.activeSpace = "edit-component";
    });
    void persistNow();
    showToast(`Created blank component "${compDef.name}"`);
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-[#ECEAF4] text-slate-900">
      <style dangerouslySetInnerHTML={{ __html: compiledCss }} />

      {/* ── TOP WORKSPACE BAR ── */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-purple-500/15 bg-white/95 px-5 py-2.5 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-[0.06em] text-purple-700 uppercase">
            <Sparkles className="h-3 w-3 text-purple-600" />
            BUILD COMPONENT · 3-Variation AI Studio
          </span>

          {isAiGenerating && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700">
              <Loader2 className="h-3 w-3 animate-spin" />
              Synthesizing 3 live HTML/CSS variations…
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSpace("overview")}
            className="inline-flex h-7.5 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-900/10 bg-[#F5F6F9] px-2.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-slate-900/20 hover:bg-slate-200/70 hover:text-slate-900"
          >
            View All Components
            <span className="rounded bg-white px-1.5 py-0.2 font-mono text-[10px] tabular-nums text-slate-600 ring-1 ring-slate-900/8">
              {componentList.length}
            </span>
            <ArrowUpRight className="h-3 w-3 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={handleCreateBlankComponent}
            className="inline-flex h-7.5 cursor-pointer items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-2.5 text-[11px] font-semibold text-purple-700 transition-colors hover:border-purple-300 hover:bg-purple-100 hover:text-purple-900"
          >
            <Plus className="h-3.5 w-3.5" />
            Blank Component
          </button>
        </div>
      </div>

      {/* ── MAIN SCROLLABLE LAVENDER-DOT MAT STAGE ── */}
      <div
        className="flex flex-1 flex-col justify-between overflow-y-auto px-6 py-8 sm:px-10"
        style={{
          backgroundColor: "#ECEAF4",
          backgroundImage:
            "radial-gradient(rgba(126, 34, 206, 0.13) 1px, transparent 1px)",
          backgroundSize: "20px 20px",
        }}
      >
        <div className="mx-auto w-full max-w-[1160px] flex-1">
          {hasActiveComponentExplorations ? (
            <div className="pb-6">
              <ExplorationStrip filterSpace="components" layout="stack" />
            </div>
          ) : (
            <div className="mx-auto flex max-w-[920px] flex-col items-center pt-4 pb-8">
              {/* Centered Studio Start Canvas Header */}
              <div className="mb-8 flex flex-col items-center text-center">
                <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-purple-200/90 bg-white text-purple-600 shadow-[0_8px_24px_rgba(147,51,234,0.12)]">
                  <Component className="h-6 w-6" />
                </div>
                <h1 className="text-[20px] font-semibold tracking-tight text-slate-900">
                  Build a Reusable Component
                </h1>
                <p className="mt-2 max-w-[560px] text-[13px] leading-relaxed text-slate-600">
                  Describe any component on the left — compare 3 live HTML/CSS directions
                  side-by-side, then approve one to open it in{" "}
                  <span className="font-semibold text-purple-700">Edit Component</span>.
                </p>
              </div>

              {/* 6 Clickable Studio Archetype Cards */}
              <div className="w-full">
                <div className="mb-3 flex items-center justify-between px-1">
                  <span className="font-mono text-[10px] font-semibold tracking-[0.08em] text-purple-800/75 uppercase">
                    Studio Starter Archetypes
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Click any card to generate 3 variations immediately
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {STUDIO_ARCHETYPES.map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        disabled={isAiGenerating}
                        onClick={() => setPendingAiPrompt(card.prompt)}
                        className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-900/10 bg-white/95 p-4 text-left shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition-all hover:-translate-y-0.5 hover:border-purple-400/60 hover:bg-white hover:shadow-[0_14px_30px_rgba(147,51,234,0.12)] active:translate-y-0 disabled:cursor-wait disabled:opacity-60"
                      >
                        <div>
                          <div className="mb-3 flex items-center justify-between gap-2">
                            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-purple-200/80 bg-purple-50 text-purple-600 transition-colors group-hover:border-purple-300 group-hover:bg-purple-100">
                              <Icon className="h-4 w-4" />
                            </div>
                            <span className="rounded-full border border-slate-900/8 bg-[#F5F6F9] px-2 py-0.5 font-mono text-[9.5px] font-medium text-slate-500">
                              {card.category}
                            </span>
                          </div>

                          <h2 className="text-[13px] font-semibold tracking-tight text-slate-900 group-hover:text-purple-900">
                            {card.title}
                          </h2>
                          <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
                            {card.description}
                          </p>
                        </div>

                        <div className="mt-3.5 flex items-center justify-between border-t border-slate-900/6 pt-2.5">
                          <span className="font-mono text-[10px] font-medium text-purple-700/85">
                            Generate 3 directions
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-purple-600" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ── SUBTLE BOTTOM ROW: RECENTLY BUILT COMPONENTS ── */}
        {recentComponents.length > 0 && (
          <div className="mx-auto mt-6 w-full max-w-[1160px] border-t border-purple-900/10 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] font-semibold tracking-[0.07em] text-slate-500 uppercase">
                  Recently Built
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {recentComponents.map((comp) => {
                    const variantCount = Object.keys(comp.variants).length;
                    const usageCount = getAllComponentInstances(doc, comp.id).length;
                    return (
                      <button
                        key={comp.id}
                        type="button"
                        onClick={() => handleOpenEditComponent(comp)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-900/10 bg-white/90 px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-2xs transition-all hover:border-purple-400/60 hover:bg-white hover:text-purple-900"
                      >
                        <Component className="h-3 w-3 shrink-0 text-purple-600" />
                        <span className="max-w-[140px] truncate">{comp.name}</span>
                        <span className="font-mono text-[9.5px] tabular-nums text-slate-400">
                          {variantCount}v
                        </span>
                        {usageCount > 0 && (
                          <span className="rounded-full bg-purple-50 px-1.5 py-0.2 font-mono text-[9px] tabular-nums text-purple-700">
                            {usageCount}×
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveSpace("overview")}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-[11px] font-semibold text-purple-700 transition-colors hover:text-purple-900"
              >
                All {componentList.length} components
                <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
