"use client";

import React, { useState } from "react";
import { Diamond, Layers, Sparkles } from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import { AIStudioChat } from "@/components/sidebar-left/AIStudioChat";
import { LayersTree } from "@/components/sidebar-left/LayersTree";
import { ComponentsPanel } from "@/components/sidebar-left/ComponentsPanel";

export function LeftSidebar() {
  const leftTab = useStudioStore((s) => s.leftTab);
  const setLeftTab = useStudioStore((s) => s.setLeftTab);

  const [forcedAiTarget, setForcedAiTarget] = useState<
    "page" | "component" | null
  >(null);

  const handleCreateComponentWithAi = () => {
    setForcedAiTarget("component");
    setLeftTab("ai");
  };

  return (
    <aside className="w-[280px] xl:w-[320px] shrink-0 h-full bg-white border-r border-slate-900/10 flex flex-col select-none">
      {/* Top 3-Tab Segmented Switcher */}
      <div className="p-2 border-b border-slate-900/10 bg-white">
        <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#F4F5F8] border border-slate-900/[0.07]">
          <button
            type="button"
            onClick={() => setLeftTab("ai")}
            title="AI Studio (⌥1)"
            className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-md text-[11px] font-medium transition-all cursor-pointer shrink-0 ${
              leftTab === "ai"
                ? "bg-white text-[#111827] shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.06]"
                : "text-[#6B7280] hover:text-[#111827]"
            }`}
          >
            <Sparkles
              className={`w-3.5 h-3.5 shrink-0 ${
                leftTab === "ai" ? "text-[#4F46E5]" : "text-[#9CA3AF]"
              }`}
            />
            <span>AI</span>
            <kbd className="text-[9px] font-mono text-[#9CA3AF] bg-slate-900/[0.04] px-1 py-0.5 rounded">
              ⌥1
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setLeftTab("pages")}
            title="Pages & Layers (⌥2)"
            className={`flex flex-1 items-center justify-center gap-1 py-1.5 px-1.5 rounded-md text-[11px] font-medium transition-all cursor-pointer min-w-0 ${
              leftTab === "pages"
                ? "bg-white text-[#111827] shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.06]"
                : "text-[#6B7280] hover:text-[#111827]"
            }`}
          >
            <Layers
              className={`w-3.5 h-3.5 shrink-0 ${
                leftTab === "pages" ? "text-[#4F46E5]" : "text-[#9CA3AF]"
              }`}
            />
            <span className="truncate">Pages</span>
            <kbd className="text-[9px] font-mono text-[#9CA3AF] bg-slate-900/[0.04] px-1 py-0.5 rounded">
              ⌥2
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setLeftTab("components")}
            title="Components Library (⌥3)"
            className={`flex flex-[1.25] items-center justify-center gap-1 py-1.5 px-1.5 rounded-md text-[11px] font-medium transition-all cursor-pointer min-w-0 ${
              leftTab === "components"
                ? "bg-white text-[#111827] shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.06]"
                : "text-[#6B7280] hover:text-[#111827]"
            }`}
          >
            <Diamond
              className={`w-3.5 h-3.5 shrink-0 ${
                leftTab === "components"
                  ? "text-[#9333EA] fill-[#9333EA]/15"
                  : "text-[#9CA3AF]"
              }`}
            />
            <span className="truncate">Components</span>
            <kbd className="text-[9px] font-mono text-[#9CA3AF] bg-slate-900/[0.04] px-1 py-0.5 rounded">
              ⌥3
            </kbd>
          </button>
        </div>
      </div>

      {/* Active Tab Content */}
      {leftTab === "ai" ? (
        <AIStudioChat
          forcedTarget={forcedAiTarget}
          onConsumeForcedTarget={() => setForcedAiTarget(null)}
        />
      ) : leftTab === "pages" ? (
        <LayersTree />
      ) : (
        <ComponentsPanel onCreateWithAi={handleCreateComponentWithAi} />
      )}
    </aside>
  );
}
