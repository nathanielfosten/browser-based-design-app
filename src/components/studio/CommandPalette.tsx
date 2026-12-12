"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Code2,
  Diamond,
  FileText,
  Grid3x3,
  Hand,
  HelpCircle,
  LayoutTemplate,
  Maximize2,
  MessageSquare,
  MousePointer2,
  Palette,
  PenTool,
  Pin,
  Redo2,
  Search,
  Settings2,
  Share2,
  Sparkles,
  Square,
  Type,
  Undo2,
  ZoomIn,
} from "lucide-react";
import { useStudioStore } from "@/store/studio-store";

interface PaletteAction {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  shortcut?: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette() {
  const open = useStudioStore((s) => s.commandPaletteOpen);
  const doc = useStudioStore((s) => s.doc);
  const selectedNodeIds = useStudioStore((s) => s.selectedNodeIds);

  const setModalOpen = useStudioStore((s) => s.setModalOpen);
  const setActiveSpace = useStudioStore((s) => s.setActiveSpace);
  const setActivePageId = useStudioStore((s) => s.setActivePageId);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const setLeftTab = useStudioStore((s) => s.setLeftTab);
  const instantiateComponent = useStudioStore((s) => s.instantiateComponent);
  const toggleAbsolutePosition = useStudioStore((s) => s.toggleAbsolutePosition);
  const wrapSelectionInStack = useStudioStore((s) => s.wrapSelectionInStack);
  const createComponentFromNode = useStudioStore((s) => s.createComponentFromNode);
  const duplicateSelected = useStudioStore((s) => s.duplicateSelected);
  const zoomToFit = useStudioStore((s) => s.zoomToFit);
  const zoomTo100 = useStudioStore((s) => s.zoomTo100);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const showToast = useStudioStore((s) => s.showToast);

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const actions = useMemo<PaletteAction[]>(() => {
    const selectedId = selectedNodeIds[0];
    const selectedNode = selectedId ? doc.nodes[selectedId] : null;
    const list: PaletteAction[] = [];

    // Spaces
    list.push(
      {
        id: "space-pages",
        group: "Spaces",
        label: "Switch to Pages Space",
        subtitle: "Responsive Desktop, Tablet & Mobile artboards",
        icon: <LayoutTemplate className="w-3.5 h-3.5 text-[#5e72ff]" />,
        run: () => setActiveSpace("pages"),
      },
      {
        id: "space-components",
        group: "Spaces",
        label: "Switch to Components Space",
        subtitle: "Master variants, slots, and exposed props",
        icon: <Diamond className="w-3.5 h-3.5 text-[#a855f7]" />,
        run: () => setActiveSpace("components"),
      },
      {
        id: "space-tokens",
        group: "Spaces",
        label: "Switch to Design System Space",
        subtitle: "Colors, typography, spacing, radii & shadows",
        icon: <Palette className="w-3.5 h-3.5 text-[#34d399]" />,
        run: () => setActiveSpace("tokens"),
      }
    );

    // Pages
    for (const page of doc.pages) {
      list.push({
        id: `page-${page.id}`,
        group: "Pages",
        label: `Go to Page: ${page.name}`,
        subtitle: page.slug,
        icon: <FileText className="w-3.5 h-3.5 text-[#9aa2b1]" />,
        run: () => {
          setActiveSpace("pages");
          setActivePageId(page.id);
        },
      });
    }

    // Components Quick Insert
    for (const comp of Object.values(doc.components)) {
      list.push({
        id: `insert-comp-${comp.id}`,
        group: "Insert Component",
        label: `Insert ${comp.name}`,
        subtitle: comp.category,
        icon: <Diamond className="w-3.5 h-3.5 text-[#a855f7]" />,
        run: () => {
          setActiveSpace("pages");
          instantiateComponent(comp.id);
        },
      });
    }

    // Layout & Selection Actions
    if (selectedNode) {
      list.push(
        {
          id: "toggle-pin",
          group: "Auto Layout",
          label:
            selectedNode.positioning.mode === "flow"
              ? `Opt Out to Absolute Pin (${selectedNode.name})`
              : `Return to Auto Layout Flow (${selectedNode.name})`,
          shortcut: "⇧⌥P",
          icon: <Pin className="w-3.5 h-3.5 text-[#f59e0b]" />,
          run: () => toggleAbsolutePosition(selectedNode.id),
        },
        {
          id: "wrap-stack",
          group: "Auto Layout",
          label: "Wrap Selection in Auto Layout Stack",
          shortcut: "⇧A",
          icon: <LayoutTemplate className="w-3.5 h-3.5 text-[#5e72ff]" />,
          run: () => wrapSelectionInStack("col"),
        },
        {
          id: "create-component",
          group: "Auto Layout",
          label: `Create Component from "${selectedNode.name}"`,
          shortcut: "⌘⌥K",
          icon: <Diamond className="w-3.5 h-3.5 text-[#a855f7]" />,
          run: () => createComponentFromNode(selectedNode.id),
        },
        {
          id: "duplicate",
          group: "Auto Layout",
          label: "Duplicate Selected Layer",
          shortcut: "⌘D",
          icon: <LayoutTemplate className="w-3.5 h-3.5 text-[#9aa2b1]" />,
          run: () => duplicateSelected(),
        }
      );
    }

    // Studio Actions
    list.push(
      {
        id: "open-export",
        group: "Studio",
        label: "Open Code Export Drawer",
        subtitle: "React + Tailwind, HTML/CSS, Tokens, Full Project ZIP",
        shortcut: "⌘E",
        icon: <Code2 className="w-3.5 h-3.5 text-[#5e72ff]" />,
        run: () => setModalOpen("exportDrawerOpen", true),
      },
      {
        id: "share-prototype",
        group: "Studio",
        label: "Share Prototype Link",
        subtitle: `/p/${doc.shareId}`,
        icon: <Share2 className="w-3.5 h-3.5 text-[#34d399]" />,
        run: () => {
          const url = `${window.location.origin}/p/${encodeURIComponent(doc.shareId)}`;
          void navigator.clipboard?.writeText(url);
          showToast(`Copied prototype link: /p/${doc.shareId}`);
          window.open(url, "_blank", "noopener,noreferrer");
        },
      },
      {
        id: "open-ai-settings",
        group: "Studio",
        label: "Open AI Provider Settings (BYOK)",
        subtitle: "Configure Claude, Gemini, OpenAI, or Local Studio",
        icon: <Settings2 className="w-3.5 h-3.5 text-[#9aa2b1]" />,
        run: () => setModalOpen("aiSettingsOpen", true),
      },
      {
        id: "open-ai-tab",
        group: "Studio",
        label: "Focus AI Studio Panel",
        shortcut: "⌥1",
        icon: <Sparkles className="w-3.5 h-3.5 text-[#5e72ff]" />,
        run: () => setLeftTab("ai"),
      },
      {
        id: "open-layers-tab",
        group: "Studio",
        label: "Focus Layers & Pages Panel",
        shortcut: "⌥2",
        icon: <LayoutTemplate className="w-3.5 h-3.5 text-[#9aa2b1]" />,
        run: () => setLeftTab("layers"),
      },
      {
        id: "open-shortcuts",
        group: "Studio",
        label: "Open Keyboard Shortcuts Cheatsheet",
        shortcut: "?",
        icon: <HelpCircle className="w-3.5 h-3.5 text-[#9aa2b1]" />,
        run: () => setModalOpen("shortcutSheetOpen", true),
      },
      {
        id: "zoom-fit",
        group: "Viewport",
        label: "Zoom to Fit Artboards",
        shortcut: "⇧1",
        icon: <Maximize2 className="w-3.5 h-3.5 text-[#9aa2b1]" />,
        run: () => zoomToFit(),
      },
      {
        id: "zoom-100",
        group: "Viewport",
        label: "Zoom to 100%",
        shortcut: "⌘0",
        icon: <ZoomIn className="w-3.5 h-3.5 text-[#9aa2b1]" />,
        run: () => zoomTo100(),
      },
      {
        id: "undo",
        group: "History",
        label: "Undo",
        shortcut: "⌘Z",
        icon: <Undo2 className="w-3.5 h-3.5 text-[#9aa2b1]" />,
        run: () => undo(),
      },
      {
        id: "redo",
        group: "History",
        label: "Redo",
        shortcut: "⌘⇧Z",
        icon: <Redo2 className="w-3.5 h-3.5 text-[#9aa2b1]" />,
        run: () => redo(),
      }
    );

    // Tools
    list.push(
      {
        id: "tool-select",
        group: "Tools",
        label: "Tool: Select",
        shortcut: "V",
        icon: <MousePointer2 className="w-3.5 h-3.5 text-[#9aa2b1]" />,
        run: () => setActiveTool("select"),
      },
      {
        id: "tool-hand",
        group: "Tools",
        label: "Tool: Hand / Pan",
        shortcut: "H",
        icon: <Hand className="w-3.5 h-3.5 text-[#9aa2b1]" />,
        run: () => setActiveTool("hand"),
      },
      {
        id: "tool-stack",
        group: "Tools",
        label: "Tool: Stack Container",
        shortcut: "F",
        icon: <LayoutTemplate className="w-3.5 h-3.5 text-[#9aa2b1]" />,
        run: () => setActiveTool("stack"),
      },
      {
        id: "tool-grid",
        group: "Tools",
        label: "Tool: Grid Container",
        shortcut: "G",
        icon: <Grid3x3 className="w-3.5 h-3.5 text-[#9aa2b1]" />,
        run: () => setActiveTool("grid"),
      },
      {
        id: "tool-text",
        group: "Tools",
        label: "Tool: Text Layer",
        shortcut: "T",
        icon: <Type className="w-3.5 h-3.5 text-[#9aa2b1]" />,
        run: () => setActiveTool("text"),
      },
      {
        id: "tool-rect",
        group: "Tools",
        label: "Tool: Rectangle",
        shortcut: "R",
        icon: <Square className="w-3.5 h-3.5 text-[#9aa2b1]" />,
        run: () => setActiveTool("rect"),
      },
      {
        id: "tool-pen",
        group: "Tools",
        label: "Tool: Pen / Bézier",
        shortcut: "P",
        icon: <PenTool className="w-3.5 h-3.5 text-[#9aa2b1]" />,
        run: () => setActiveTool("pen"),
      },
      {
        id: "tool-icon",
        group: "Tools",
        label: "Tool: Icon Library",
        shortcut: "I",
        icon: <Sparkles className="w-3.5 h-3.5 text-[#9aa2b1]" />,
        run: () => setActiveTool("icon"),
      },
      {
        id: "tool-comment",
        group: "Tools",
        label: "Tool: Pin Comment",
        shortcut: "C",
        icon: <MessageSquare className="w-3.5 h-3.5 text-[#9aa2b1]" />,
        run: () => setActiveTool("comment"),
      }
    );

    return list;
  }, [
    doc,
    selectedNodeIds,
    setActiveSpace,
    setActivePageId,
    setActiveTool,
    setLeftTab,
    instantiateComponent,
    toggleAbsolutePosition,
    wrapSelectionInStack,
    createComponentFromNode,
    duplicateSelected,
    setModalOpen,
    zoomToFit,
    zoomTo100,
    undo,
    redo,
    showToast,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        (a.subtitle && a.subtitle.toLowerCase().includes(q))
    );
  }, [actions, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const execute = (action: PaletteAction) => {
    setModalOpen("commandPaletteOpen", false);
    action.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === "Enter" && filtered[activeIndex]) {
      e.preventDefault();
      execute(filtered[activeIndex]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setModalOpen("commandPaletteOpen", false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/60 backdrop-blur-xs"
      onMouseDown={() => setModalOpen("commandPaletteOpen", false)}
    >
      <div
        className="w-full max-w-[540px] mx-4 rounded-2xl bg-[#12141a] border border-white/[0.12] shadow-2xl overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search Input */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-white/[0.08]">
          <Search className="w-4 h-4 text-[#666e7e] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command, page, component, or tool…"
            className="flex-1 bg-transparent text-[13px] text-[#f2f4f8] placeholder-[#666e7e] focus:outline-none"
          />
          <kbd className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] font-mono text-[#848c9d]">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div className="max-h-[380px] overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-[12px] text-[#666e7e]">
              No matching studio commands
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isHighlighted = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => execute(item)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                    isHighlighted ? "bg-[#5e72ff]/20 text-white" : "text-[#c7cdd9]"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-md bg-[#181b23] border border-white/[0.07] flex items-center justify-center shrink-0">
                      {item.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium truncate">
                        {item.label}
                      </div>
                      {item.subtitle && (
                        <div className="text-[10px] text-[#7c8598] truncate">
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] text-[#666e7e]">{item.group}</span>
                    {item.shortcut && (
                      <kbd className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.08] text-[10px] font-mono text-[#b9c0ce]">
                        {item.shortcut}
                      </kbd>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
