"use client";

import React from "react";
import { Keyboard, X } from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import { SHORTCUT_GROUPS } from "@/lib/shortcuts";

export function ShortcutCheatsheet() {
  const open = useStudioStore((s) => s.shortcutSheetOpen);
  const setModalOpen = useStudioStore((s) => s.setModalOpen);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      onMouseDown={() => setModalOpen("shortcutSheetOpen", false)}
    >
      <div
        className="w-full max-w-[680px] rounded-2xl bg-[#12141a] border border-white/[0.12] shadow-2xl overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#5e72ff]/15 border border-[#5e72ff]/30 flex items-center justify-center text-[#8b9bff]">
              <Keyboard className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[13px] font-semibold text-[#f2f4f8]">
                Keyboard Shortcuts
              </h2>
              <p className="text-[11px] text-[#7c8598]">
                Figma-standard studio controls for flow-first web design
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen("shortcutSheetOpen", false)}
            className="p-1.5 rounded-lg text-[#9aa2b1] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Categorized Grid */}
        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 max-h-[70vh] overflow-y-auto">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[#7c8598] px-1">
                {group.title}
              </h3>
              <div className="rounded-xl bg-[#181b23]/70 border border-white/[0.07] divide-y divide-white/[0.05]">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-3 px-3 py-2"
                  >
                    <span className="text-[11px] text-[#d3d8e3]">{item.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="min-w-[22px] text-center px-1.5 py-0.5 rounded bg-[#0b0c0f] border border-white/[0.12] text-[10px] font-mono text-[#e4e8f0]"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 border-t border-white/[0.08] bg-[#0e1015] flex items-center justify-between text-[11px] text-[#7c8598]">
          <span>Press ? or ⌘/ anytime to toggle this reference</span>
          <button
            type="button"
            onClick={() => setModalOpen("shortcutSheetOpen", false)}
            className="px-2.5 py-1 rounded-md bg-[#181b23] hover:bg-[#202430] border border-white/[0.08] text-[#e4e8f0] text-[11px] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
