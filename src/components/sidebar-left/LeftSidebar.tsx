"use client";

import React from "react";
import { AIStudioChat } from "@/components/sidebar-left/AIStudioChat";

export function LeftSidebar() {
  return (
    <aside className="w-[292px] xl:w-[324px] shrink-0 h-full bg-white border-r border-slate-900/10 flex flex-col select-none">
      <AIStudioChat />
    </aside>
  );
}
