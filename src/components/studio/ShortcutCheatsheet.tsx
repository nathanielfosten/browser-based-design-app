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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 backdrop-blur-xs p-4"
      onMouseDown={() => setModalOpen("shortcutSheetOpen", false)}
    >
      <div
        className="w-full max-w-[680px] rounded-2xl bg-white border border-slate-900/12 shadow-2xl overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-white border-b border-slate-900/10">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-200/80 flex items-center justify-center text-indigo-600">
              <Keyboard className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[13px] font-semibold text-slate-900">
                Keyboard Shortcuts
              </h2>
              <p className="text-[11px] text-slate-500">
                Figma-standard studio controls for flow-first web design
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen("shortcutSheetOpen", false)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-[#F3F4F7] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Categorized Grid */}
        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 max-h-[70vh] overflow-y-auto bg-[#F8F9FB]">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 px-1">
                {group.title}
              </h3>
              <div className="rounded-xl bg-white border border-slate-900/10 divide-y divide-slate-900/[0.06] shadow-2xs">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-3 px-3 py-2"
                  >
                    <span className="text-[11px] text-slate-700">{item.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="min-w-[22px] text-center px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-mono text-slate-700"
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
        <div className="px-5 py-2.5 border-t border-slate-900/10 bg-[#F3F4F7] flex items-center justify-between text-[11px] text-slate-500">
          <span>Press ? or ⌘/ anytime to toggle this reference</span>
          <button
            type="button"
            onClick={() => setModalOpen("shortcutSheetOpen", false)}
            className="px-2.5 py-1 rounded-md bg-white hover:bg-slate-50 border border-slate-900/12 text-slate-800 font-medium text-[11px] shadow-2xs cursor-pointer transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
