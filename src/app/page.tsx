"use client";

import React, { useEffect, useState } from "react";
import { MessageSquare, X } from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import { useStudioShortcuts } from "@/lib/shortcuts";
import { ensureGoogleFontsLoaded } from "@/lib/google-fonts";
import { TopBar } from "@/components/studio/TopBar";
import { CommandPalette } from "@/components/studio/CommandPalette";
import { ShortcutCheatsheet } from "@/components/studio/ShortcutCheatsheet";
import { AISettingsModal } from "@/components/studio/AISettingsModal";
import { LeftSidebar } from "@/components/sidebar-left/LeftSidebar";
import { InfiniteCanvas } from "@/components/canvas/InfiniteCanvas";
import {
  CommentPinsOverlay,
  CommentsPanel,
} from "@/components/canvas/CommentPinsOverlay";
import { VectorPenOverlay } from "@/components/canvas/VectorPenOverlay";
import { RightInspector } from "@/components/inspector/RightInspector";
import { VectorDials } from "@/components/inspector/VectorDials";
import { VectorModals } from "@/components/inspector/VectorModals";
import { PrototypeDials } from "@/components/inspector/PrototypeDials";
import { ComponentsSpace } from "@/components/spaces/ComponentsSpace";
import { DesignSystemSpace } from "@/components/spaces/DesignSystemSpace";
import { CodeExportDrawer } from "@/components/export/CodeExportDrawer";

export default function AtelierStudioPage() {
  const hydrateProject = useStudioStore((s) => s.hydrateProject);
  const activeSpace = useStudioStore((s) => s.activeSpace);
  const doc = useStudioStore((s) => s.doc);
  const toastMessage = useStudioStore((s) => s.toastMessage);
  const showToast = useStudioStore((s) => s.showToast);
  const showComments = useStudioStore((s) => s.showComments);
  const activeTool = useStudioStore((s) => s.activeTool);
  const [commentsDrawerOpen, setCommentsDrawerOpen] = useState(false);

  // Register global Figma-standard keyboard shortcuts
  useStudioShortcuts();

  // Hydrate default / persisted project on first mount
  useEffect(() => {
    void hydrateProject("default");
  }, [hydrateProject]);

  // Ensure all fonts referenced by typography tokens are loaded cleanly
  useEffect(() => {
    const families = doc.tokens.typography
      .map((t) => t.fontFamily)
      .filter(Boolean);
    if (families.length > 0) {
      ensureGoogleFontsLoaded(families);
    }
  }, [doc.tokens.typography]);

  const openCommentCount = doc.comments.filter((c) => !c.resolved).length;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0b0c0f] text-[#f2f4f8] overflow-hidden select-none">
      {/* Top Studio Bar & Tool Rail */}
      <TopBar />

      {/* Main 3-Pane Studio Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Left Sidebar: AI Studio Chat (3 Variations) + Layers/Pages */}
        <LeftSidebar />

        {/* Center Stage: Pages Canvas | Components Matrix | Design System & Type Lab */}
        <main className="flex-1 min-w-0 relative flex flex-col overflow-hidden bg-[#0b0c0f]">
          {activeSpace === "pages" && (
            <InfiniteCanvas
              renderArtboardOverlay={(args) => (
                <CommentPinsOverlay
                  pageId={args.pageId}
                  breakpoint={args.breakpoint}
                  artboardWidth={args.artboardWidth}
                  zoom={args.zoom}
                />
              )}
              renderVectorOverlay={(args) => (
                <VectorPenOverlay stageRef={args.stageRef} zoom={args.zoom} />
              )}
            />
          )}

          {activeSpace === "components" && <ComponentsSpace />}

          {activeSpace === "tokens" && <DesignSystemSpace />}

          {/* Floating Comments Threads Drawer Toggle on Pages Space */}
          {activeSpace === "pages" && (showComments || activeTool === "comment") && (
            <div className="absolute top-3 right-3 z-30 pointer-events-auto flex items-start gap-2">
              {!commentsDrawerOpen ? (
                <button
                  type="button"
                  onClick={() => setCommentsDrawerOpen(true)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#12141a]/95 border border-white/[0.08] text-[11px] font-medium text-[#d4d8e4] hover:text-white hover:border-white/[0.16] shadow-lg backdrop-blur-md transition-colors cursor-pointer"
                  title="Open comment threads drawer"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[#5e72ff]" />
                  <span>Threads</span>
                  {openCommentCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-[#5e72ff]/20 text-[#9aa8ff] text-[10px] tabular-nums">
                      {openCommentCount}
                    </span>
                  )}
                </button>
              ) : (
                <div className="w-[300px] max-h-[calc(100vh-120px)] rounded-xl overflow-hidden border border-white/[0.10] bg-[#12141a]/98 shadow-2xl backdrop-blur-xl">
                  <CommentsPanel onClose={() => setCommentsDrawerOpen(false)} />
                </div>
              )}
            </div>
          )}
        </main>

        {/* Right Inspector: Figma/Paper Dials, Font Explorer, Vectors & Prototype */}
        {activeSpace !== "tokens" && (
          <RightInspector
            vectorDialsSlot={<VectorDials />}
            prototypeDialsSlot={<PrototypeDials />}
          />
        )}
      </div>

      {/* Global Studio Modals & Drawers */}
      <CommandPalette />
      <ShortcutCheatsheet />
      <AISettingsModal />
      <CodeExportDrawer />
      <VectorModals />

      {/* Studio Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[120] flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#181b23]/95 border border-white/[0.12] text-[12px] font-medium text-[#f2f4f8] shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#5e72ff]" />
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => showToast(null)}
            className="ml-1 text-[#9aa2b1] hover:text-white transition-colors"
            aria-label="Dismiss notification"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
}
