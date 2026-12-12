"use client";

import React, { useState } from "react";
import {
  Box,
  ChevronDown,
  ChevronRight,
  Columns2,
  Diamond,
  Eye,
  EyeOff,
  FileText,
  Grid3x3,
  Image as ImageIcon,
  PenTool,
  Plus,
  Rows2,
  Trash2,
  Type,
} from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import { getComponentVariantRootId } from "@/lib/component-resolver";
import type { SceneNode } from "@/types/document";

function NodeTypeIcon({ node }: { node: SceneNode }) {
  switch (node.type) {
    case "stack":
      return node.stack?.direction === "row" ? (
        <Columns2 className="w-3.5 h-3.5 text-[#7c89a6] shrink-0" />
      ) : (
        <Rows2 className="w-3.5 h-3.5 text-[#7c89a6] shrink-0" />
      );
    case "grid":
      return <Grid3x3 className="w-3.5 h-3.5 text-[#7c89a6] shrink-0" />;
    case "text":
      return <Type className="w-3.5 h-3.5 text-[#9aa2b1] shrink-0" />;
    case "vector":
      return <PenTool className="w-3.5 h-3.5 text-[#60a5fa] shrink-0" />;
    case "image":
      return <ImageIcon className="w-3.5 h-3.5 text-[#34d399] shrink-0" />;
    case "instance":
      return <Diamond className="w-3.5 h-3.5 text-[#a855f7] fill-[#a855f7]/25 shrink-0" />;
    case "slot":
      return <Box className="w-3.5 h-3.5 text-[#c084fc] shrink-0" />;
    default:
      return <Box className="w-3.5 h-3.5 text-[#7c89a6] shrink-0" />;
  }
}

export function LayersTree() {
  const doc = useStudioStore((s) => s.doc);
  const activeSpace = useStudioStore((s) => s.activeSpace);
  const activePageId = useStudioStore((s) => s.activePageId);
  const activeComponentId = useStudioStore((s) => s.activeComponentId);
  const selectedNodeIds = useStudioStore((s) => s.selectedNodeIds);

  const setActivePageId = useStudioStore((s) => s.setActivePageId);
  const setActiveSpace = useStudioStore((s) => s.setActiveSpace);
  const setActiveComponentId = useStudioStore((s) => s.setActiveComponentId);
  const addPage = useStudioStore((s) => s.addPage);
  const deletePage = useStudioStore((s) => s.deletePage);
  const instantiateComponent = useStudioStore((s) => s.instantiateComponent);
  const setSelectedNodeIds = useStudioStore((s) => s.setSelectedNodeIds);
  const toggleSelectNodeId = useStudioStore((s) => s.toggleSelectNodeId);
  const updateNode = useStudioStore((s) => s.updateNode);
  const moveNodeInFlow = useStudioStore((s) => s.moveNodeInFlow);

  const [pagesOpen, setPagesOpen] = useState(true);
  const [componentsOpen, setComponentsOpen] = useState(true);
  const [addingPage, setAddingPage] = useState(false);
  const [newPageName, setNewPageName] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    nodeId: string;
    position: "before" | "inside" | "after";
  } | null>(null);

  const activePage = doc.pages.find((p) => p.id === activePageId) ?? doc.pages[0];
  const componentsList = Object.values(doc.components);

  // Resolve root node for the Layers hierarchy
  let treeRootId: string | null = activePage?.rootNodeId ?? null;
  let treeHeaderLabel = activePage ? `${activePage.name} Layers` : "Layers";

  if (activeSpace === "components" && activeComponentId && doc.components[activeComponentId]) {
    const comp = doc.components[activeComponentId];
    const variantRoot = getComponentVariantRootId(comp, comp.defaultVariant);
    if (variantRoot) {
      treeRootId = variantRoot;
      treeHeaderLabel = `${comp.name} Master`;
    }
  }

  const handleCreatePage = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPageName.trim();
    if (!trimmed) return;
    addPage(trimmed);
    setNewPageName("");
    setAddingPage(false);
  };

  const toggleCollapse = (nodeId: string) => {
    setCollapsed((prev) => ({ ...prev, [nodeId]: !prev[nodeId] }));
  };

  const handleDragStart = (e: React.DragEvent, nodeId: string) => {
    e.stopPropagation();
    setDraggedId(nodeId);
    e.dataTransfer.setData("text/plain", nodeId);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent, targetNode: SceneNode) => {
    e.preventDefault();
    e.stopPropagation();
    if (!draggedId || draggedId === targetNode.id) return;

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const relY = e.clientY - rect.top;
    const isContainer = targetNode.type === "stack" || targetNode.type === "grid";

    let position: "before" | "inside" | "after" = "after";
    if (isContainer && relY > rect.height * 0.28 && relY < rect.height * 0.72) {
      position = "inside";
    } else if (relY < rect.height * 0.5) {
      position = "before";
    } else {
      position = "after";
    }

    setDropTarget({ nodeId: targetNode.id, position });
  };

  const handleDrop = (e: React.DragEvent, targetNode: SceneNode) => {
    e.preventDefault();
    e.stopPropagation();
    const sourceId = draggedId || e.dataTransfer.getData("text/plain");
    if (!sourceId || sourceId === targetNode.id) {
      setDraggedId(null);
      setDropTarget(null);
      return;
    }

    const pos = dropTarget?.nodeId === targetNode.id ? dropTarget.position : "after";

    if (pos === "inside" && (targetNode.type === "stack" || targetNode.type === "grid")) {
      moveNodeInFlow(sourceId, targetNode.id, targetNode.children.length);
    } else if (targetNode.parentId) {
      const parent = doc.nodes[targetNode.parentId];
      if (parent) {
        const idx = parent.children.indexOf(targetNode.id);
        const targetIndex = pos === "before" ? Math.max(0, idx) : idx + 1;
        moveNodeInFlow(sourceId, parent.id, targetIndex);
      }
    }

    setDraggedId(null);
    setDropTarget(null);
  };

  const renderNodeRow = (nodeId: string, depth: number): React.ReactNode => {
    const node = doc.nodes[nodeId];
    if (!node) return null;

    const hasChildren = node.children.length > 0;
    const isCollapsed = Boolean(collapsed[node.id]);
    const isSelected = selectedNodeIds.includes(node.id);
    const isPinned = node.positioning.mode !== "flow";
    const isInstance = node.type === "instance";
    const isRoot = node.parentId === null;

    const isDropBefore = dropTarget?.nodeId === node.id && dropTarget.position === "before";
    const isDropInside = dropTarget?.nodeId === node.id && dropTarget.position === "inside";
    const isDropAfter = dropTarget?.nodeId === node.id && dropTarget.position === "after";

    return (
      <React.Fragment key={node.id}>
        <div
          draggable={!isRoot}
          onDragStart={(e) => !isRoot && handleDragStart(e, node.id)}
          onDragOver={(e) => handleDragOver(e, node)}
          onDragLeave={() => {
            if (dropTarget?.nodeId === node.id) setDropTarget(null);
          }}
          onDrop={(e) => handleDrop(e, node)}
          onDragEnd={() => {
            setDraggedId(null);
            setDropTarget(null);
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (e.shiftKey) {
              toggleSelectNodeId(node.id);
            } else {
              setSelectedNodeIds([node.id]);
            }
          }}
          style={{ paddingLeft: `${8 + depth * 13}px` }}
          className={`group relative flex items-center gap-1.5 pr-2 py-1 text-[11px] select-none cursor-pointer transition-colors ${
            isSelected
              ? isInstance
                ? "bg-[#a855f7]/20 text-white"
                : "bg-[#5e72ff]/20 text-white"
              : "text-[#c7cdd9] hover:bg-white/[0.04]"
          } ${node.hidden ? "opacity-45" : ""} ${
            isDropInside ? "ring-1 ring-inset ring-[#5e72ff] bg-[#5e72ff]/15" : ""
          }`}
        >
          {/* Drop position indicators */}
          {isDropBefore && (
            <div className="absolute top-0 left-2 right-2 h-[2px] bg-[#5e72ff] rounded-full pointer-events-none" />
          )}
          {isDropAfter && (
            <div className="absolute bottom-0 left-2 right-2 h-[2px] bg-[#5e72ff] rounded-full pointer-events-none" />
          )}

          {/* Expand / collapse caret */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (hasChildren) toggleCollapse(node.id);
            }}
            className={`w-3.5 h-3.5 flex items-center justify-center rounded text-[#666e7e] hover:text-white ${
              hasChildren ? "visible" : "invisible"
            }`}
          >
            {isCollapsed ? (
              <ChevronRight className="w-3 h-3" />
            ) : (
              <ChevronDown className="w-3 h-3" />
            )}
          </button>

          <NodeTypeIcon node={node} />

          <span
            className={`truncate flex-1 ${
              isInstance ? "text-[#d8b4fe] font-medium" : ""
            }`}
          >
            {node.name}
          </span>

          {/* Unmistakable Amber PIN Badge for Absolute/Sticky Opt-Out */}
          {isPinned && (
            <span
              title={`Opted out of Auto Layout (${node.positioning.mode})`}
              className="px-1.5 py-[1px] rounded text-[9px] font-mono font-semibold tracking-wider uppercase bg-[#f59e0b]/20 text-[#f59e0b] border border-[#f59e0b]/40 shrink-0"
            >
              PIN
            </span>
          )}

          {/* Visibility toggle */}
          {!isRoot && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                updateNode(node.id, { hidden: !node.hidden });
              }}
              title={node.hidden ? "Show Layer" : "Hide Layer"}
              className={`p-0.5 rounded text-[#666e7e] hover:text-white transition-opacity ${
                node.hidden ? "opacity-100" : "opacity-0 group-hover:opacity-100"
              }`}
            >
              {node.hidden ? (
                <EyeOff className="w-3 h-3" />
              ) : (
                <Eye className="w-3 h-3" />
              )}
            </button>
          )}
        </div>

        {hasChildren &&
          !isCollapsed &&
          node.children.map((childId) => renderNodeRow(childId, depth + 1))}
      </React.Fragment>
    );
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#12141a] text-[#f2f4f8]">
      {/* Pages Mini-Section */}
      <div className="border-b border-white/[0.08]">
        <div className="flex items-center justify-between px-3 py-2">
          <button
            type="button"
            onClick={() => setPagesOpen((v) => !v)}
            className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#9aa2b1] hover:text-white cursor-pointer"
          >
            {pagesOpen ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronRight className="w-3 h-3" />
            )}
            <span>Pages</span>
            <span className="text-[#666e7e] font-mono tabular-nums">
              {doc.pages.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPagesOpen(true);
              setAddingPage((v) => !v);
            }}
            title="Add Page"
            className="p-1 rounded hover:bg-white/[0.06] text-[#9aa2b1] hover:text-white transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {pagesOpen && (
          <div className="px-2 pb-2 space-y-0.5">
            {doc.pages.map((page) => {
              const isActive = activeSpace === "pages" && activePageId === page.id;
              return (
                <div
                  key={page.id}
                  onClick={() => {
                    setActiveSpace("pages");
                    setActivePageId(page.id);
                  }}
                  className={`group flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-[11px] cursor-pointer transition-colors ${
                    isActive
                      ? "bg-[#5e72ff]/18 text-white font-medium"
                      : "text-[#9aa2b1] hover:bg-white/[0.04] hover:text-[#f2f4f8]"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive ? "text-[#7b8dff]" : "text-[#666e7e]"
                      }`}
                    />
                    <span className="truncate">{page.name}</span>
                    <span className="text-[10px] text-[#666e7e] font-mono truncate">
                      {page.slug}
                    </span>
                  </div>
                  {doc.pages.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deletePage(page.id);
                      }}
                      title="Delete Page"
                      className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-[#666e7e] hover:text-[#ef4444] transition-opacity cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}

            {addingPage && (
              <form onSubmit={handleCreatePage} className="pt-1 flex gap-1">
                <input
                  autoFocus
                  type="text"
                  value={newPageName}
                  onChange={(e) => setNewPageName(e.target.value)}
                  placeholder="Page name…"
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setAddingPage(false);
                      setNewPageName("");
                    }
                  }}
                  className="flex-1 min-w-0 px-2 py-1 rounded bg-[#181b23] border border-[#5e72ff]/50 text-[11px] text-white placeholder-[#666e7e] focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-2 py-1 rounded bg-[#5e72ff] text-[10px] font-medium text-white hover:bg-[#4f62f0] cursor-pointer"
                >
                  Add
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Components Quick-Insert Mini-Section */}
      <div className="border-b border-white/[0.08]">
        <div className="flex items-center justify-between px-3 py-2">
          <button
            type="button"
            onClick={() => setComponentsOpen((v) => !v)}
            className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#9aa2b1] hover:text-white cursor-pointer"
          >
            {componentsOpen ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronRight className="w-3 h-3" />
            )}
            <span>Components</span>
            <span className="text-[#666e7e] font-mono tabular-nums">
              {componentsList.length}
            </span>
          </button>
        </div>

        {componentsOpen && (
          <div className="px-2 pb-2 max-h-36 overflow-y-auto space-y-0.5">
            {componentsList.map((comp) => {
              const variantCount = Object.keys(comp.variants).length;
              return (
                <div
                  key={comp.id}
                  onClick={() => {
                    setActiveComponentId(comp.id);
                    setActiveSpace("components");
                  }}
                  className="group flex items-center justify-between gap-2 px-2 py-1 rounded-md text-[11px] text-[#c7cdd9] hover:bg-white/[0.04] cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Diamond className="w-3 h-3 text-[#a855f7] fill-[#a855f7]/25 shrink-0" />
                    <span className="truncate">{comp.name}</span>
                    <span className="text-[9px] text-[#666e7e] font-mono tabular-nums">
                      {variantCount}v
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (activeSpace !== "pages") setActiveSpace("pages");
                      instantiateComponent(comp.id);
                    }}
                    title={`Insert ${comp.name} instance onto page`}
                    className="inline-flex items-center justify-center w-5 h-5 rounded bg-[#a855f7]/15 hover:bg-[#a855f7]/30 text-[#d8b4fe] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Hierarchical Layers Tree */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/[0.06]">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9aa2b1] truncate">
          {treeHeaderLabel}
        </span>
        <span className="text-[9px] text-[#666e7e]">Drag to reorder</span>
      </div>

      <div className="flex-1 overflow-y-auto py-1.5 min-h-0">
        {treeRootId ? (
          renderNodeRow(treeRootId, 0)
        ) : (
          <div className="px-3 py-6 text-center text-[11px] text-[#666e7e]">
            No layers in active view
          </div>
        )}
      </div>
    </div>
  );
}
