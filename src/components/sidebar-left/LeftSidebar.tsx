"use client";

import React from "react";
import { Layers, Sparkles } from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import { AIStudioChat } from "@/components/sidebar-left/AIStudioChat";
import { LayersTree } from "@/components/sidebar-left/LayersTree";

export function LeftSidebar() {
  const leftTab = useStudioStore((s) => s.leftTab);
  const setLeftTab = useStudioStore((s) => s.setLeftTab);

  return (
    <aside className="w-[276px] xl:w-[320px] shrink-0 h-full bg-[#12141a] border-r border-white/[0.08] flex flex-col select-none">
      {/* Top Segmented Switcher */}
      <div className="p-2 border-b border-white/[0.08]">
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#0b0c0f] border border-white/[0.07]">
          <button
            type="button"
            onClick={() => setLeftTab("ai")}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
              leftTab === "ai"
                ? "bg-[#181b23] text-white shadow-sm ring-1 ring-white/[0.08]"
                : "text-[#8b93a5] hover:text-[#dce1ec]"
            }`}
          >
            <Sparkles
              className={`w-3.5 h-3.5 ${
                leftTab === "ai" ? "text-[#5e72ff]" : "text-[#666e7e]"
              }`}
            />
            <span>AI Studio</span>
            <kbd className="text-[9px] font-mono text-[#666e7e] bg-white/[0.04] px-1 py-0.5 rounded">
              ⌥1
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setLeftTab("layers")}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
              leftTab === "layers"
                ? "bg-[#181b23] text-white shadow-sm ring-1 ring-white/[0.08]"
                : "text-[#8b93a5] hover:text-[#dce1ec]"
            }`}
          >
            <Layers
              className={`w-3.5 h-3.5 ${
                leftTab === "layers" ? "text-[#5e72ff]" : "text-[#666e7e]"
              }`}
            />
            <span>Layers &amp; Pages</span>
            <kbd className="text-[9px] font-mono text-[#666e7e] bg-white/[0.04] px-1 py-0.5 rounded">
              ⌥2
            </kbd>
          </button>
        </div>
      </div>

      {/* Active Tab Content */}
      {leftTab === "ai" ? <AIStudioChat /> : <LayersTree />}
    </aside>
  );
}
