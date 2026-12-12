"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Circle,
  Code2,
  Diamond,
  FilePlus2,
  FolderOpen,
  Grid3x3,
  Hand,
  HelpCircle,
  Hexagon,
  LayoutGrid,
  LayoutTemplate,
  MessageSquare,
  Minus,
  MousePointer2,
  Palette,
  PenTool,
  Pencil,
  Redo2,
  Share2,
  Sparkles,
  Square,
  Star,
  Type,
  Undo2,
} from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import type { StudioSpace, ToolId } from "@/types/document";

interface ShapeToolOption {
  id: ToolId;
  label: string;
  shortcut?: string;
  icon: React.ReactNode;
}

const SHAPE_TOOLS: ShapeToolOption[] = [
  { id: "rect", label: "Rectangle", shortcut: "R", icon: <Square className="w-3.5 h-3.5" /> },
  { id: "ellipse", label: "Ellipse", shortcut: "O", icon: <Circle className="w-3.5 h-3.5" /> },
  { id: "line", label: "Line", shortcut: "L", icon: <Minus className="w-3.5 h-3.5" /> },
  { id: "arrow", label: "Arrow", icon: <ArrowUpRight className="w-3.5 h-3.5" /> },
  { id: "polygon", label: "Polygon", icon: <Hexagon className="w-3.5 h-3.5" /> },
  { id: "star", label: "Star", icon: <Star className="w-3.5 h-3.5" /> },
];

const SHAPE_TOOL_IDS = new Set<ToolId>(SHAPE_TOOLS.map((s) => s.id));

export function TopBar() {
  const doc = useStudioStore((s) => s.doc);
  const projects = useStudioStore((s) => s.projects);
  const isSaving = useStudioStore((s) => s.isSaving);
  const pastCount = useStudioStore((s) => s.past.length);
  const futureCount = useStudioStore((s) => s.future.length);
  const activeSpace = useStudioStore((s) => s.activeSpace);
  const activeTool = useStudioStore((s) => s.activeTool);
  const viewport = useStudioStore((s) => s.viewport);
  const showComments = useStudioStore((s) => s.showComments);

  const setActiveSpace = useStudioStore((s) => s.setActiveSpace);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const setViewport = useStudioStore((s) => s.setViewport);
  const zoomToFit = useStudioStore((s) => s.zoomToFit);
  const zoomTo100 = useStudioStore((s) => s.zoomTo100);
  const setShowComments = useStudioStore((s) => s.setShowComments);
  const setModalOpen = useStudioStore((s) => s.setModalOpen);
  const switchProject = useStudioStore((s) => s.switchProject);
  const createNewProject = useStudioStore((s) => s.createNewProject);
  const renameProject = useStudioStore((s) => s.renameProject);
  const showToast = useStudioStore((s) => s.showToast);

  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [shapesMenuOpen, setShapesMenuOpen] = useState(false);
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);
  const [lastShapeTool, setLastShapeTool] = useState<ToolId>("rect");
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(doc.name);

  const projectMenuRef = useRef<HTMLDivElement | null>(null);
  const shapesMenuRef = useRef<HTMLDivElement | null>(null);
  const zoomMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setRenameDraft(doc.name);
  }, [doc.name]);

  useEffect(() => {
    if (SHAPE_TOOL_IDS.has(activeTool)) {
      setLastShapeTool(activeTool);
    }
  }, [activeTool]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (projectMenuRef.current && !projectMenuRef.current.contains(target)) {
        setProjectMenuOpen(false);
        setRenaming(false);
      }
      if (shapesMenuRef.current && !shapesMenuRef.current.contains(target)) {
        setShapesMenuOpen(false);
      }
      if (zoomMenuRef.current && !zoomMenuRef.current.contains(target)) {
        setZoomMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onDocClick);
    return () => window.removeEventListener("mousedown", onDocClick);
  }, []);

  const openCommentCount = doc.comments.filter((c) => !c.resolved).length;
  const zoomPct = Math.round(viewport.zoom * 100);

  const activeShapeMeta =
    SHAPE_TOOLS.find((s) => s.id === (SHAPE_TOOL_IDS.has(activeTool) ? activeTool : lastShapeTool)) ??
    SHAPE_TOOLS[0];

  const handleSharePrototype = async () => {
    const url = `${window.location.origin}/p/${encodeURIComponent(doc.shareId)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`Copied prototype link: /p/${doc.shareId}`);
    } catch {
      showToast(`Prototype ready: /p/${doc.shareId}`);
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const commitRename = () => {
    const trimmed = renameDraft.trim();
    if (trimmed && trimmed !== doc.name) {
      renameProject(trimmed);
      showToast(`Renamed project to "${trimmed}"`);
    }
    setRenaming(false);
  };

  const spaces: Array<{
    id: StudioSpace;
    label: string;
    title: string;
    icon: React.ReactNode;
    activeClass: string;
    activeIconClass: string;
  }> = [
    {
      id: "overview",
      label: "Overview",
      title: "Overview — All Components & Pages",
      icon: <LayoutGrid className="w-3 h-3" />,
      activeClass: "bg-white text-slate-900 ring-1 ring-indigo-500/25 shadow-xs",
      activeIconClass: "text-indigo-600",
    },
    {
      id: "build-component",
      label: "Build",
      title: "Build Component — AI 3-Variation Studio",
      icon: <Sparkles className="w-3 h-3" />,
      activeClass: "bg-white text-purple-700 ring-1 ring-purple-500/25 shadow-xs",
      activeIconClass: "text-purple-600",
    },
    {
      id: "edit-component",
      label: "Edit",
      title: "Edit Component — Pin Annotations & Direct Dials",
      icon: <Diamond className="w-3 h-3" />,
      activeClass: "bg-white text-violet-700 ring-1 ring-violet-500/25 shadow-xs",
      activeIconClass: "text-violet-600",
    },
    {
      id: "pages",
      label: "Pages",
      title: "Build Page — Responsive Canvas & AI",
      icon: <LayoutTemplate className="w-3 h-3" />,
      activeClass: "bg-white text-indigo-700 ring-1 ring-indigo-500/25 shadow-xs",
      activeIconClass: "text-indigo-600",
    },
    {
      id: "tokens",
      label: "Tokens",
      title: "Design System — Tokens & Fonts",
      icon: <Palette className="w-3 h-3" />,
      activeClass: "bg-white text-emerald-700 ring-1 ring-emerald-500/25 shadow-xs",
      activeIconClass: "text-emerald-600",
    },
  ];

  const showToolRail = activeSpace === "pages" || activeSpace === "edit-component";

  const renderToolBtn = (
    id: ToolId,
    label: string,
    shortcut: string,
    icon: React.ReactNode
  ) => {
    const isActive = activeTool === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => setActiveTool(id)}
        title={`${label} (${shortcut})`}
        className={`relative flex items-center justify-center w-7 h-7 rounded-md transition-colors cursor-pointer ${
          isActive
            ? "bg-indigo-600 text-white shadow-xs"
            : "text-slate-600 hover:text-slate-900 hover:bg-white/90"
        }`}
      >
        {icon}
      </button>
    );
  };

  return (
    <header className="h-[46px] shrink-0 bg-white border-b border-slate-900/10 px-2.5 flex items-center justify-between gap-2 select-none z-40">
      {/* LEFT: Studio Mark + Project Switcher + Space Switcher */}
      <div className="flex items-center gap-1.5 min-w-0 shrink-0">
        {/* Studio Mark */}
        <div
          className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-900/15 shadow-2xs flex items-center justify-center shrink-0"
          title="HTML/CSS-Native Design Studio"
        >
          <Diamond className="w-3.5 h-3.5 text-white" />
        </div>

        {/* Project Switcher Dropdown */}
        <div className="relative" ref={projectMenuRef}>
          <button
            type="button"
            onClick={() => setProjectMenuOpen((v) => !v)}
            className="flex items-center gap-1 px-1.5 py-1 rounded-md hover:bg-[#F3F4F7] text-[11.5px] font-medium text-slate-900 max-w-[116px] xl:max-w-[168px] transition-colors cursor-pointer"
          >
            <span className="truncate">{doc.name}</span>
            {isSaving && (
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 animate-pulse shrink-0" />
            )}
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          {projectMenuOpen && (
            <div className="absolute left-0 top-full mt-1.5 w-64 rounded-xl bg-white border border-slate-900/12 shadow-xl shadow-slate-900/10 p-1.5 z-50">
              {/* Inline Rename */}
              <div className="px-2 py-1.5 border-b border-slate-900/10 mb-1">
                {renaming ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRename();
                    }}
                    className="flex items-center gap-1"
                  >
                    <input
                      autoFocus
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onBlur={commitRename}
                      className="flex-1 min-w-0 px-2 py-1 rounded bg-[#F3F4F7] border border-indigo-500 text-[11px] text-slate-900 focus:outline-none focus:bg-white"
                    />
                    <button
                      type="submit"
                      className="p-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-wider text-slate-500">
                        Active Project
                      </div>
                      <div className="text-[12px] font-semibold text-slate-900 truncate">
                        {doc.name}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRenaming(true)}
                      title="Rename Project"
                      className="p-1.5 rounded-md hover:bg-[#F3F4F7] text-slate-500 hover:text-slate-900 cursor-pointer transition-colors"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>

              {/* Saved Projects List */}
              {projects.length > 0 && (
                <div className="max-h-44 overflow-y-auto space-y-0.5 mb-1">
                  {projects.map((p) => {
                    const isCurr = p.id === doc.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setProjectMenuOpen(false);
                          if (!isCurr) void switchProject(p.id);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-left text-[11px] transition-colors cursor-pointer ${
                          isCurr
                            ? "bg-indigo-50 text-indigo-700 font-medium"
                            : "text-slate-700 hover:bg-[#F3F4F7] hover:text-slate-900"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <FolderOpen
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isCurr ? "text-indigo-600" : "text-slate-400"
                            }`}
                          />
                          <span className="truncate">{p.name}</span>
                        </span>
                        <span
                          className={`text-[10px] font-mono tabular-nums shrink-0 ${
                            isCurr ? "text-indigo-600/80" : "text-slate-400"
                          }`}
                        >
                          {p.pageCount}p
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Create Actions */}
              <div className="pt-1 border-t border-slate-900/10 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setProjectMenuOpen(false);
                    void createNewProject("blank", "Untitled Studio");
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[11px] text-slate-700 hover:bg-[#F3F4F7] hover:text-slate-900 transition-colors cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-slate-500" />
                  <span>+ New Blank Project</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProjectMenuOpen(false);
                    void createNewProject("starter", "Kinetic Studio Copy");
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[11px] text-slate-700 hover:bg-[#F3F4F7] hover:text-slate-900 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  <span>+ New Starter Copy</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="h-4 w-[1px] bg-slate-900/10 mx-0.5" />

        {/* Space Switcher 5-View Segmented Pill */}
        <div className="flex items-center p-0.5 rounded-lg bg-[#F3F4F7] border border-slate-900/10 shrink-0">
          {spaces.map((sp) => {
            const isActive = activeSpace === sp.id;
            return (
              <button
                key={sp.id}
                type="button"
                title={sp.title}
                onClick={() => setActiveSpace(sp.id)}
                className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  isActive
                    ? sp.activeClass
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                }`}
              >
                <span className={isActive ? sp.activeIconClass : "text-slate-400"}>
                  {sp.icon}
                </span>
                <span>{sp.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* CENTER: Figma-Standard Tool Rail (Pages & Edit Component only) */}
      {showToolRail && (
        <div className="flex items-center gap-0.5 px-1 py-1 rounded-lg bg-[#F3F4F7] border border-slate-900/10 shrink-0">
          {renderToolBtn("select", "Select", "V", <MousePointer2 className="w-3.5 h-3.5" />)}
          {renderToolBtn("hand", "Hand / Pan", "H", <Hand className="w-3.5 h-3.5" />)}

          <div className="h-4 w-[1px] bg-slate-900/10 mx-1" />

          {renderToolBtn("stack", "Stack Container (Flexbox)", "F", <LayoutTemplate className="w-3.5 h-3.5" />)}
          {renderToolBtn("grid", "Grid Container", "G", <Grid3x3 className="w-3.5 h-3.5" />)}
          {renderToolBtn("text", "Text Layer", "T", <Type className="w-3.5 h-3.5" />)}

          {/* Shapes Dropdown */}
          <div className="relative flex items-center" ref={shapesMenuRef}>
            <button
              type="button"
              onClick={() => setActiveTool(activeShapeMeta.id)}
              title={`${activeShapeMeta.label}${activeShapeMeta.shortcut ? ` (${activeShapeMeta.shortcut})` : ""}`}
              className={`flex items-center justify-center w-7 h-7 rounded-l-md transition-colors cursor-pointer ${
                SHAPE_TOOL_IDS.has(activeTool)
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-white/90"
              }`}
            >
              {activeShapeMeta.icon}
            </button>
            <button
              type="button"
              onClick={() => setShapesMenuOpen((v) => !v)}
              title="More Shapes (R / O / L / Arrow / Polygon / Star)"
              className={`flex items-center justify-center w-4 h-7 rounded-r-md transition-colors cursor-pointer ${
                SHAPE_TOOL_IDS.has(activeTool)
                  ? "bg-indigo-600 text-white/90 hover:bg-indigo-700"
                  : "text-slate-500 hover:text-slate-900 hover:bg-white/90"
              }`}
            >
              <ChevronDown className="w-2.5 h-2.5" />
            </button>

            {shapesMenuOpen && (
              <div className="absolute left-0 top-full mt-1.5 w-44 rounded-xl bg-white border border-slate-900/12 shadow-xl shadow-slate-900/10 p-1 z-50">
                {SHAPE_TOOLS.map((sh) => {
                  const selected = activeTool === sh.id;
                  return (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => {
                        setActiveTool(sh.id);
                        setLastShapeTool(sh.id);
                        setShapesMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-2 py-1.5 rounded-md text-[11px] transition-colors cursor-pointer ${
                        selected
                          ? "bg-indigo-50 text-indigo-700 font-medium"
                          : "text-slate-700 hover:bg-[#F3F4F7] hover:text-slate-900"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        {sh.icon}
                        <span>{sh.label}</span>
                      </span>
                      {sh.shortcut && (
                        <kbd className="text-[10px] font-mono text-slate-400">
                          {sh.shortcut}
                        </kbd>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {renderToolBtn("pen", "Pen Tool", "P", <PenTool className="w-3.5 h-3.5" />)}
          {renderToolBtn("icon", "Icon Picker", "I", <Sparkles className="w-3.5 h-3.5" />)}

          <div className="h-4 w-[1px] bg-slate-900/10 mx-1" />

          {renderToolBtn(
            "comment",
            activeSpace === "edit-component" ? "Agent Feedback Pin" : "Pin Comment",
            "C",
            <MessageSquare className="w-3.5 h-3.5" />
          )}
        </div>
      )}

      {/* RIGHT: Undo/Redo, Zoom Pill, Comments, Share Prototype, Export Code, Cheatsheet */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Undo / Redo */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={pastCount === 0}
            onClick={undo}
            title="Undo (⌘Z)"
            className="w-7 h-7 flex items-center justify-center rounded-md text-slate-600 hover:text-slate-900 hover:bg-[#F3F4F7] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={futureCount === 0}
            onClick={redo}
            title="Redo (⌘⇧Z)"
            className="w-7 h-7 flex items-center justify-center rounded-md text-slate-600 hover:text-slate-900 hover:bg-[#F3F4F7] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Zoom Pill */}
        <div className="relative" ref={zoomMenuRef}>
          <button
            type="button"
            onClick={() => setZoomMenuOpen((v) => !v)}
            title="Zoom Controls"
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-[#F3F4F7] border border-slate-900/10 hover:border-slate-900/20 text-[11px] font-mono tabular-nums text-slate-800 transition-colors cursor-pointer"
          >
            <span>{zoomPct}%</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {zoomMenuOpen && (
            <div className="absolute right-0 top-full mt-1.5 w-44 rounded-xl bg-white border border-slate-900/12 shadow-xl shadow-slate-900/10 p-1 z-50">
              <button
                type="button"
                onClick={() => {
                  zoomToFit();
                  setZoomMenuOpen(false);
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[11px] text-slate-700 hover:bg-[#F3F4F7] hover:text-slate-900 cursor-pointer"
              >
                <span>Zoom to Fit</span>
                <kbd className="text-[10px] font-mono text-slate-400">⇧1</kbd>
              </button>
              <button
                type="button"
                onClick={() => {
                  zoomTo100();
                  setZoomMenuOpen(false);
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[11px] text-slate-700 hover:bg-[#F3F4F7] hover:text-slate-900 cursor-pointer"
              >
                <span>Zoom to 100%</span>
                <kbd className="text-[10px] font-mono text-slate-400">⌘0</kbd>
              </button>
              <div className="my-1 h-[1px] bg-slate-900/10" />
              <button
                type="button"
                onClick={() => {
                  setViewport({ zoom: viewport.zoom * 1.2 });
                  setZoomMenuOpen(false);
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[11px] text-slate-700 hover:bg-[#F3F4F7] hover:text-slate-900 cursor-pointer"
              >
                <span>Zoom In</span>
                <span className="text-[10px] font-mono text-slate-400">+20%</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewport({ zoom: viewport.zoom * 0.8 });
                  setZoomMenuOpen(false);
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[11px] text-slate-700 hover:bg-[#F3F4F7] hover:text-slate-900 cursor-pointer"
              >
                <span>Zoom Out</span>
                <span className="text-[10px] font-mono text-slate-400">-20%</span>
              </button>
            </div>
          )}
        </div>

        {/* Comments Toggle */}
        <button
          type="button"
          onClick={() => setShowComments(!showComments)}
          title={showComments ? "Hide Canvas Comments" : "Show Canvas Comments"}
          className={`flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] transition-colors cursor-pointer ${
            showComments
              ? "bg-[#F3F4F7] border-slate-900/12 text-slate-900"
              : "bg-transparent border-transparent text-slate-500 hover:bg-[#F3F4F7] hover:text-slate-900"
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          {openCommentCount > 0 && (
            <span className="px-1.5 py-0 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-mono font-medium tabular-nums">
              {openCommentCount}
            </span>
          )}
        </button>

        {/* Share Prototype */}
        <button
          type="button"
          onClick={() => void handleSharePrototype()}
          title="Copy & Open Shareable Client Prototype"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white hover:bg-[#F3F4F7] border border-slate-900/12 text-[11px] font-medium text-slate-800 shadow-2xs whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5 text-slate-500" />
          <span>
            Share<span className="hidden 2xl:inline"> Prototype</span>
          </span>
        </button>

        {/* Export Code */}
        <button
          type="button"
          onClick={() => setModalOpen("exportDrawerOpen", true)}
          title="Export Production Code (⌘E)"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-[11px] font-medium text-white shadow-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <Code2 className="w-3.5 h-3.5" />
          <span>
            Export<span className="hidden 2xl:inline"> Code</span>
          </span>
        </button>

        {/* Shortcut Cheatsheet (?) */}
        <button
          type="button"
          onClick={() => setModalOpen("shortcutSheetOpen", true)}
          title="Keyboard Shortcuts (?)"
          className="w-7 h-7 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-[#F3F4F7] transition-colors cursor-pointer"
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
}
