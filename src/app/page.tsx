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
import { LayersTree } from "@/components/sidebar-left/LayersTree";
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
import { OverviewSpace } from "@/components/spaces/OverviewSpace";
import { BuildComponentSpace } from "@/components/spaces/BuildComponentSpace";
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

  useStudioShortcuts();

  useEffect(() => {
    void hydrateProject("default");
  }, [hydrateProject]);

  useEffect(() => {
    const families = doc.tokens.typography
      .map((t) => t.fontFamily)
      .filter(Boolean);
    if (families.length > 0) {
      ensureGoogleFontsLoaded(families);
    }
  }, [doc.tokens.typography]);

  const openCommentCount = doc.comments.filter((c) => !c.resolved).length;
  const showLeftAiSidebar =
    activeSpace === "build-component" || activeSpace === "pages";
  const showRightInspector =
    activeSpace === "edit-component" || activeSpace === "pages";

  return (
    <div className="h-screen w-screen flex flex-col bg-[#e5e7ec] text-[#111827] overflow-hidden select-none">
      {/* Top Studio Bar & Tool Rail */}
      <TopBar />

      {/* Main Studio Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Left Sidebar (AI Chat): ONLY in Build Component & Build Page */}
        {showLeftAiSidebar && <LeftSidebar />}

        {/* Center Stage: Overview | Build Component | Edit Component | Build Page | Design System */}
        <main className="flex-1 min-w-0 relative flex flex-col overflow-hidden bg-[#e5e7ec]">
          {activeSpace === "overview" && <OverviewSpace />}

          {activeSpace === "build-component" && <BuildComponentSpace />}

          {activeSpace === "edit-component" && <ComponentsSpace />}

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

          {activeSpace === "tokens" && <DesignSystemSpace />}

          {/* Floating Comments Threads Drawer Toggle on Pages Space */}
          {activeSpace === "pages" && (showComments || activeTool === "comment") && (
            <div className="absolute top-3 right-3 z-30 pointer-events-auto flex items-start gap-2">
              {!commentsDrawerOpen ? (
                <button
                  type="button"
                  onClick={() => setCommentsDrawerOpen(true)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/95 border border-slate-900/12 text-[11px] font-medium text-slate-700 hover:text-slate-950 hover:border-slate-900/22 shadow-md backdrop-blur-md transition-colors cursor-pointer"
                  title="Open comment threads drawer"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Threads</span>
                  {openCommentCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-mono tabular-nums">
                      {openCommentCount}
                    </span>
                  )}
                </button>
              ) : (
                <div className="w-[300px] max-h-[calc(100vh-120px)] rounded-xl overflow-hidden border border-slate-900/12 bg-white shadow-2xl">
                  <CommentsPanel onClose={() => setCommentsDrawerOpen(false)} />
                </div>
              )}
            </div>
          )}
        </main>

        {/* Right Inspector: ONLY in Edit Component & Build Page */}
        {showRightInspector && (
          <RightInspector
            layersSlot={<LayersTree />}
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
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[120] flex items-center gap-2 px-3.5 py-2 rounded-full bg-slate-900 text-white text-[12px] font-medium shadow-xl"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => showToast(null)}
            className="ml-1 text-slate-400 hover:text-white transition-colors"
            aria-label="Dismiss notification"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
}
