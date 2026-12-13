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
        <Columns2 className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
      ) : (
        <Rows2 className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
      );
    case "grid":
      return <Grid3x3 className="w-3.5 h-3.5 text-[#64748B] shrink-0" />;
    case "text":
      return <Type className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />;
    case "vector":
      return <PenTool className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />;
    case "image":
      return <ImageIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />;
    case "instance":
      return (
        <Diamond className="w-3.5 h-3.5 text-[#9333EA] fill-[#9333EA]/20 shrink-0" />
      );
    case "slot":
      return <Box className="w-3.5 h-3.5 text-[#9333EA] shrink-0" />;
    default:
      return <Box className="w-3.5 h-3.5 text-[#64748B] shrink-0" />;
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
  const addPage = useStudioStore((s) => s.addPage);
  const deletePage = useStudioStore((s) => s.deletePage);
  const setSelectedNodeIds = useStudioStore((s) => s.setSelectedNodeIds);
  const toggleSelectNodeId = useStudioStore((s) => s.toggleSelectNodeId);
  const updateNode = useStudioStore((s) => s.updateNode);
  const deleteSelected = useStudioStore((s) => s.deleteSelected);
  const moveNodeInFlow = useStudioStore((s) => s.moveNodeInFlow);
  const instantiateComponent = useStudioStore((s) => s.instantiateComponent);

  const [pagesOpen, setPagesOpen] = useState(true);
  const [addingPage, setAddingPage] = useState(false);
  const [newPageName, setNewPageName] = useState("");
  const [insertCompOpen, setInsertCompOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    nodeId: string;
    position: "before" | "inside" | "after";
  } | null>(null);

  const activePage = doc.pages.find((p) => p.id === activePageId) ?? doc.pages[0];

  // Resolve root node for the Layers hierarchy
  let treeRootId: string | null = activePage?.rootNodeId ?? null;
  let treeHeaderLabel = activePage ? `${activePage.name} Layers` : "Layers";

  if (
    activeSpace === "edit-component" &&
    activeComponentId &&
    doc.components[activeComponentId]
  ) {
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

    const pos =
      dropTarget?.nodeId === targetNode.id ? dropTarget.position : "after";

    if (
      pos === "inside" &&
      (targetNode.type === "stack" || targetNode.type === "grid")
    ) {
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

    const isDropBefore =
      dropTarget?.nodeId === node.id && dropTarget.position === "before";
    const isDropInside =
      dropTarget?.nodeId === node.id && dropTarget.position === "inside";
    const isDropAfter =
      dropTarget?.nodeId === node.id && dropTarget.position === "after";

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
                ? "bg-[#9333EA]/[0.10] text-[#581C87] font-medium"
                : "bg-[#4F46E5]/[0.10] text-[#312E81] font-medium"
              : "text-[#374151] hover:bg-slate-900/[0.04]"
          } ${node.hidden ? "opacity-45" : ""} ${
            isDropInside
              ? "ring-1 ring-inset ring-[#4F46E5] bg-[#4F46E5]/[0.08]"
              : ""
          }`}
        >
          {/* Drop position indicators */}
          {isDropBefore && (
            <div className="absolute top-0 left-2 right-2 h-[2px] bg-[#4F46E5] rounded-full pointer-events-none" />
          )}
          {isDropAfter && (
            <div className="absolute bottom-0 left-2 right-2 h-[2px] bg-[#4F46E5] rounded-full pointer-events-none" />
          )}

          {/* Expand / collapse caret */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (hasChildren) toggleCollapse(node.id);
            }}
            className={`w-3.5 h-3.5 flex items-center justify-center rounded text-[#9CA3AF] hover:text-[#111827] ${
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
              isInstance ? "text-[#7E22CE] font-medium" : ""
            }`}
          >
            {node.name}
          </span>

          {/* Unmistakable Amber PIN Badge for Absolute/Sticky Opt-Out */}
          {isPinned && (
            <span
              title={`Opted out of Auto Layout (${node.positioning.mode})`}
              className="px-1.5 py-[1px] rounded text-[9px] font-mono font-semibold tracking-wider uppercase bg-[#D97706]/12 text-[#D97706] border border-[#D97706]/30 shrink-0"
            >
              PIN
            </span>
          )}

          {/* Visibility toggle & quick delete */}
          {!isRoot && (
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  updateNode(node.id, { hidden: !node.hidden });
                }}
                title={node.hidden ? "Show Layer" : "Hide Layer"}
                className={`p-0.5 rounded text-[#9CA3AF] hover:text-[#111827] transition-opacity cursor-pointer ${
                  node.hidden ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                }`}
              >
                {node.hidden ? (
                  <EyeOff className="w-3 h-3" />
                ) : (
                  <Eye className="w-3 h-3" />
                )}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedNodeIds([node.id]);
                  deleteSelected();
                }}
                title="Delete Layer"
                className="p-0.5 rounded text-[#9CA3AF] hover:text-rose-600 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {hasChildren &&
          !isCollapsed &&
          node.children.map((childId) => renderNodeRow(childId, depth + 1))}
      </React.Fragment>
    );
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-white text-[#111827]">
      {/* Pages Section */}
      <div className="border-b border-slate-900/10">
        <div className="flex items-center justify-between px-3 py-2">
          <button
            type="button"
            onClick={() => setPagesOpen((v) => !v)}
            className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#4B5563] hover:text-[#111827] cursor-pointer"
          >
            {pagesOpen ? (
              <ChevronDown className="w-3 h-3 text-[#6B7280]" />
            ) : (
              <ChevronRight className="w-3 h-3 text-[#6B7280]" />
            )}
            <span>Pages</span>
            <span className="text-[#9CA3AF] font-mono tabular-nums">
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
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-[#F4F5F8] text-[10px] font-medium text-[#4B5563] hover:text-[#111827] transition-colors cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add</span>
          </button>
        </div>

        {pagesOpen && (
          <div className="px-2 pb-2.5 space-y-0.5">
            {doc.pages.map((page) => {
              const isActive = activeSpace === "pages" && activePageId === page.id;
              return (
                <div
                  key={page.id}
                  onClick={() => {
                    setActiveSpace("pages");
                    setActivePageId(page.id);
                  }}
                  className={`group flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[11px] cursor-pointer transition-colors ${
                    isActive
                      ? "bg-[#4F46E5]/[0.09] text-[#312E81] font-medium"
                      : "text-[#4B5563] hover:bg-[#F4F5F8] hover:text-[#111827]"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive ? "text-[#4F46E5]" : "text-[#9CA3AF]"
                      }`}
                    />
                    <span className="truncate">{page.name}</span>
                    <span className="text-[10px] text-[#9CA3AF] font-mono truncate">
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
                      className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-[#9CA3AF] hover:text-red-600 transition-opacity cursor-pointer"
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
                  className="flex-1 min-w-0 px-2 py-1 rounded-md bg-white border border-[#4F46E5]/50 focus:ring-2 focus:ring-[#4F46E5]/15 text-[11px] text-[#111827] placeholder-[#9CA3AF] focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded-md bg-[#4F46E5] text-[10px] font-medium text-white hover:bg-[#4338CA] cursor-pointer"
                >
                  Add
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Hierarchical Layers Tree */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-900/[0.07] bg-[#FAFBFD]">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#4B5563] truncate">
          {treeHeaderLabel}
        </span>
        {(activeSpace === "pages" || activeSpace === "edit-component") &&
        Object.values(doc.components).some(
          (c) => activeSpace !== "edit-component" || c.id !== activeComponentId
        ) ? (
          <button
            type="button"
            onClick={() => setInsertCompOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-purple-200 bg-purple-50 text-[9.5px] font-semibold text-purple-700 hover:bg-purple-100 transition-colors cursor-pointer shrink-0"
            title={
              activeSpace === "edit-component"
                ? "Insert a reusable component inside the selected container"
                : "Insert a reusable component instance onto this page"
            }
          >
            <Plus className="w-2.5 h-2.5" />
            <span>Insert Component</span>
          </button>
        ) : (
          <span className="text-[9px] text-[#9CA3AF] shrink-0">Drag to reorder</span>
        )}
      </div>

      {insertCompOpen && (activeSpace === "pages" || activeSpace === "edit-component") && (
        <div className="px-2.5 py-2 border-b border-purple-200/70 bg-purple-50/40 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[9.5px] font-semibold uppercase tracking-wider text-purple-700">
              {activeSpace === "edit-component"
                ? "Insert into Selected Layer"
                : "Insert from Components Library"}
            </span>
            <button
              type="button"
              onClick={() => setInsertCompOpen(false)}
              className="text-[10px] text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Done
            </button>
          </div>
          <div className="flex flex-wrap gap-1 pt-0.5">
            {Object.values(doc.components)
              .filter((c) => activeSpace !== "edit-component" || c.id !== activeComponentId)
              .map((comp) => (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => {
                    instantiateComponent(comp.id);
                    setInsertCompOpen(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-purple-200 bg-white px-2 py-1 text-[10.5px] font-medium text-slate-800 hover:border-purple-400 hover:bg-purple-50 hover:text-purple-800 transition-colors cursor-pointer"
                >
                  <Diamond className="w-2.5 h-2.5 text-purple-600" />
                  <span>{comp.name}</span>
                </button>
              ))}
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto py-1.5 min-h-0">
        {treeRootId ? (
          renderNodeRow(treeRootId, 0)
        ) : (
          <div className="px-3 py-6 text-center text-[11px] text-[#6B7280]">
            No layers in active view
          </div>
        )}
      </div>
    </div>
  );
}
