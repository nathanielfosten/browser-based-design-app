"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Diamond,
  Pencil,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import {
  getAllComponentInstances,
  getComponentVariantRootId,
} from "@/lib/component-resolver";
import type { ComponentDefinition } from "@/types/document";

export interface ComponentsPanelProps {
  onCreateWithAi?: () => void;
}

export function ComponentsPanel({ onCreateWithAi }: ComponentsPanelProps) {
  const doc = useStudioStore((s) => s.doc);
  const activeSpace = useStudioStore((s) => s.activeSpace);
  const activeComponentId = useStudioStore((s) => s.activeComponentId);

  const setActiveSpace = useStudioStore((s) => s.setActiveSpace);
  const setActiveComponentId = useStudioStore((s) => s.setActiveComponentId);
  const setSelectedNodeIds = useStudioStore((s) => s.setSelectedNodeIds);
  const setLeftTab = useStudioStore((s) => s.setLeftTab);
  const instantiateComponent = useStudioStore((s) => s.instantiateComponent);

  const [query, setQuery] = useState("");

  const componentsList = useMemo(
    () => Object.values(doc.components),
    [doc.components]
  );

  const usageByComponentId = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const comp of componentsList) {
      counts[comp.id] = getAllComponentInstances(doc, comp.id).length;
    }
    return counts;
  }, [componentsList, doc]);

  const totalInstances = useMemo(
    () => Object.values(usageByComponentId).reduce((sum, n) => sum + n, 0),
    [usageByComponentId]
  );

  const groupedComponents = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? componentsList.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.description.toLowerCase().includes(q) ||
            c.category.toLowerCase().includes(q)
        )
      : componentsList;

    const groups = new Map<string, ComponentDefinition[]>();
    for (const comp of filtered) {
      const cat = comp.category?.trim() || "General";
      const list = groups.get(cat) ?? [];
      list.push(comp);
      groups.set(cat, list);
    }
    return Array.from(groups.entries());
  }, [componentsList, query]);

  const handleOpenLibrary = () => {
    setActiveSpace("components");
  };

  const handleCreateWithAi = () => {
    if (onCreateWithAi) {
      onCreateWithAi();
    } else {
      setLeftTab("ai");
    }
  };

  const handleInsertInstance = (componentId: string) => {
    if (activeSpace !== "pages") {
      setActiveSpace("pages");
    }
    instantiateComponent(componentId);
  };

  const handleEditMaster = (comp: ComponentDefinition) => {
    setActiveComponentId(comp.id);
    setActiveSpace("components");
    const masterRoot = getComponentVariantRootId(comp, comp.defaultVariant);
    if (masterRoot) {
      setSelectedNodeIds([masterRoot]);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-white text-[#111827]">
      {/* Search + Quick Actions Header */}
      <div className="px-3 pt-2.5 pb-2.5 border-b border-slate-900/10 space-y-2 bg-white">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-2.5 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search reusable components…"
            className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-[#F4F5F8] border border-slate-900/[0.08] focus:bg-white focus:border-[#9333EA]/50 focus:outline-none text-[11px] text-[#111827] placeholder-[#6B7280] transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              title="Clear search"
              className="absolute right-2 p-0.5 rounded text-[#6B7280] hover:text-[#111827] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={handleOpenLibrary}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-[#F4F5F8] hover:bg-[#ECEEF4] border border-slate-900/[0.08] text-[11px] font-medium text-[#374151] hover:text-[#111827] transition-colors cursor-pointer"
          >
            <ArrowUpRight className="w-3.5 h-3.5 text-[#6B7280]" />
            <span>Open Library</span>
          </button>

          <button
            type="button"
            onClick={handleCreateWithAi}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-[#9333EA] hover:bg-[#7E22CE] text-[11px] font-medium text-white shadow-xs transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>+ AI Component</span>
          </button>
        </div>
      </div>

      {/* Live Library Summary Strip */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-900/[0.06] bg-[#FAFBFD] text-[10px] text-[#6B7280] tabular-nums">
        <span className="font-medium text-[#4B5563]">
          {componentsList.length}{" "}
          {componentsList.length === 1 ? "component" : "components"}
        </span>
        <span>
          {totalInstances} live {totalInstances === 1 ? "instance" : "instances"}
        </span>
      </div>

      {/* Categorized Component Cards */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-4 min-h-0">
        {groupedComponents.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-900/15 bg-[#FAFBFD] p-4 text-center space-y-2">
            <div className="mx-auto w-8 h-8 rounded-lg bg-[#9333EA]/10 text-[#9333EA] flex items-center justify-center">
              <Diamond className="w-4 h-4" />
            </div>
            <p className="text-[12px] font-medium text-[#111827]">
              {query ? "No matching components" : "No reusable components yet"}
            </p>
            <p className="text-[11px] text-[#6B7280] leading-relaxed">
              {query
                ? "Try a different keyword or clear the filter."
                : "Generate a component with AI or select any frame and press ⌘⌥K."}
            </p>
            {!query && (
              <button
                type="button"
                onClick={handleCreateWithAi}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#9333EA] hover:bg-[#7E22CE] text-[11px] font-medium text-white transition-colors cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                Create with AI
              </button>
            )}
          </div>
        ) : (
          groupedComponents.map(([category, comps]) => (
            <section key={category} className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  {category}
                </span>
                <span className="text-[10px] font-mono text-[#9CA3AF] tabular-nums">
                  {comps.length}
                </span>
              </div>

              <div className="space-y-2">
                {comps.map((comp) => {
                  const variantCount = Object.keys(comp.variants).length;
                  const usageCount = usageByComponentId[comp.id] ?? 0;
                  const isEditingMaster =
                    activeSpace === "components" && activeComponentId === comp.id;

                  return (
                    <div
                      key={comp.id}
                      className={`group rounded-xl border p-2.5 transition-all ${
                        isEditingMaster
                          ? "bg-[#9333EA]/[0.04] border-[#9333EA]/35 shadow-xs"
                          : "bg-[#FAFBFD] hover:bg-white border-slate-900/10 hover:border-[#9333EA]/30 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                      }`}
                    >
                      {/* Title & Variant Pill */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="w-5 h-5 rounded-md bg-[#9333EA]/10 border border-[#9333EA]/20 flex items-center justify-center shrink-0">
                            <Diamond className="w-3 h-3 text-[#9333EA] fill-[#9333EA]/20" />
                          </span>
                          <span className="text-[12px] font-semibold text-[#111827] truncate">
                            {comp.name}
                          </span>
                        </div>

                        <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-[#9333EA]/[0.08] border border-[#9333EA]/20 text-[9px] font-mono font-medium text-[#7E22CE] tabular-nums">
                          {variantCount} {variantCount === 1 ? "var" : "vars"}
                        </span>
                      </div>

                      {/* Description */}
                      {comp.description && (
                        <p className="mt-1.5 text-[11px] leading-snug text-[#4B5563] line-clamp-2">
                          {comp.description}
                        </p>
                      )}

                      {/* Live Usage & Props Metadata */}
                      <div className="mt-2 flex items-center gap-2 text-[10px] tabular-nums">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded font-medium ${
                            usageCount > 0
                              ? "bg-emerald-500/10 text-emerald-700 border border-emerald-500/20"
                              : "bg-slate-900/[0.04] text-[#6B7280] border border-slate-900/[0.06]"
                          }`}
                        >
                          {usageCount > 0 ? `Used ${usageCount}×` : "Used 0×"}
                        </span>
                        {comp.props.length > 0 && (
                          <span className="text-[#6B7280] font-mono">
                            {comp.props.length}{" "}
                            {comp.props.length === 1 ? "prop" : "props"}
                          </span>
                        )}
                      </div>

                      {/* Actions: + Insert & Edit Master */}
                      <div className="mt-2.5 pt-2 border-t border-slate-900/[0.07] grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleInsertInstance(comp.id)}
                          title={`Insert ${comp.name} onto active page in Auto Layout flow`}
                          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-[11px] font-medium text-white transition-colors cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Insert</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleEditMaster(comp)}
                          title={`Open ${comp.name} master in Components Studio`}
                          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white hover:bg-[#9333EA]/[0.08] border border-slate-900/10 hover:border-[#9333EA]/30 text-[11px] font-medium text-[#374151] hover:text-[#7E22CE] transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit Master</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
