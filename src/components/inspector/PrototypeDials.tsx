"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Link2,
  MousePointerClick,
  Play,
  Sparkles,
  Unlink,
  Zap,
} from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import type { PrototypeInteraction, SceneNode } from "@/types/document";

export interface PrototypeDialsProps {
  className?: string;
}

type ActionOption = "none" | "navigate" | "scrollTo" | "url";

function collectPageSubtreeNodes(
  nodes: Record<string, SceneNode>,
  rootId: string
): SceneNode[] {
  const result: SceneNode[] = [];
  const visited = new Set<string>();

  function walk(id: string) {
    if (visited.has(id)) return;
    visited.add(id);
    const node = nodes[id];
    if (!node) return;
    result.push(node);
    for (const childId of node.children) {
      walk(childId);
    }
    if (node.type === "instance" && node.instance) {
      for (const slotIds of Object.values(node.instance.slotChildren)) {
        for (const sid of slotIds) {
          walk(sid);
        }
      }
    }
  }

  walk(rootId);
  return result;
}

export function PrototypeDials({ className = "" }: PrototypeDialsProps) {
  const doc = useStudioStore((s) => s.doc);
  const activePageId = useStudioStore((s) => s.activePageId);
  const selectedNodeIds = useStudioStore((s) => s.selectedNodeIds);
  const updateNode = useStudioStore((s) => s.updateNode);
  const setSelectedNodeIds = useStudioStore((s) => s.setSelectedNodeIds);
  const showToast = useStudioStore((s) => s.showToast);

  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  const activePage = useMemo(
    () => doc.pages.find((p) => p.id === activePageId) ?? doc.pages[0],
    [doc.pages, activePageId]
  );

  const pageNodes = useMemo(() => {
    if (!activePage) return [];
    return collectPageSubtreeNodes(doc.nodes, activePage.rootNodeId);
  }, [doc.nodes, activePage]);

  // Sections eligible for Scroll-To targets on the active page (direct children of root + named stacks/grids)
  const scrollableSections = useMemo(() => {
    if (!activePage) return [];
    const root = doc.nodes[activePage.rootNodeId];
    const directIds = new Set(root?.children ?? []);

    const sections = pageNodes.filter((n) => {
      if (n.id === activePage.rootNodeId) return false;
      if (directIds.has(n.id)) return true;
      return n.type === "stack" || n.type === "grid";
    });

    // Prioritize direct children of the artboard root first
    return sections.sort((a, b) => {
      const aDirect = directIds.has(a.id) ? 0 : 1;
      const bDirect = directIds.has(b.id) ? 0 : 1;
      return aDirect - bDirect;
    });
  }, [doc.nodes, activePage, pageNodes]);

  const wiredNodesOnPage = useMemo(
    () => pageNodes.filter((n) => Boolean(n.interaction)),
    [pageNodes]
  );

  const selectedNode =
    selectedNodeIds.length === 1 ? doc.nodes[selectedNodeIds[0]] ?? null : null;

  const currentInteraction = selectedNode?.interaction;
  const currentAction: ActionOption =
    currentInteraction?.action === "navigate" ||
    currentInteraction?.action === "scrollTo" ||
    currentInteraction?.action === "url"
      ? currentInteraction.action
      : "none";

  const sharePath = `/p/${doc.shareId}`;
  const fullShareUrl = origin ? `${origin}${sharePath}` : sharePath;

  const openCommentsCount = useMemo(
    () => doc.comments.filter((c) => !c.resolved).length,
    [doc.comments]
  );

  const handleActionChange = (nextAction: ActionOption) => {
    if (!selectedNode) return;
    if (nextAction === "none") {
      updateNode(selectedNode.id, { interaction: undefined }, true);
      showToast("Cleared click interaction");
      return;
    }

    let defaultTarget = "";
    if (nextAction === "navigate") {
      const otherPage = doc.pages.find((p) => p.id !== activePage?.id);
      defaultTarget = otherPage?.id ?? doc.pages[0]?.id ?? "";
    } else if (nextAction === "scrollTo") {
      const candidate = scrollableSections.find((n) => n.id !== selectedNode.id);
      defaultTarget = candidate?.id ?? scrollableSections[0]?.id ?? "";
    } else if (nextAction === "url") {
      defaultTarget = "https://";
    }

    const nextInteraction: PrototypeInteraction = {
      trigger: "click",
      action: nextAction,
      targetId: defaultTarget,
      transition: currentInteraction?.transition ?? "fade",
    };

    updateNode(selectedNode.id, { interaction: nextInteraction }, true);
  };

  const handleTargetChange = (targetId: string) => {
    if (!selectedNode || !currentInteraction) return;
    updateNode(
      selectedNode.id,
      {
        interaction: {
          ...currentInteraction,
          targetId,
        },
      },
      true
    );
  };

  const handleTransitionChange = (transition: PrototypeInteraction["transition"]) => {
    if (!selectedNode || !currentInteraction) return;
    updateNode(
      selectedNode.id,
      {
        interaction: {
          ...currentInteraction,
          transition,
        },
      },
      true
    );
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(fullShareUrl);
      setCopied(true);
      showToast("Client prototype link copied");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast(fullShareUrl);
    }
  };

  const describeTarget = (interaction: PrototypeInteraction): string => {
    if (interaction.action === "navigate") {
      const page = doc.pages.find((p) => p.id === interaction.targetId);
      return page ? page.name : "Missing page";
    }
    if (interaction.action === "scrollTo") {
      const targetNode = doc.nodes[interaction.targetId];
      return targetNode ? targetNode.name : "Missing section";
    }
    if (interaction.action === "url") {
      return interaction.targetId.replace(/^https?:\/\//, "") || "External URL";
    }
    return interaction.targetId;
  };

  return (
    <div className={`flex flex-col gap-3 text-slate-900 ${className}`}>
      {/* 1. Selected Node Interaction Wiring */}
      <section className="overflow-hidden rounded-xl border border-slate-900/10 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-900/8 bg-[#F8F9FB] px-3 py-2">
          <div className="flex items-center gap-1.5">
            <Zap className="h-3.5 w-3.5 text-indigo-600" />
            <span className="text-[11px] font-semibold tracking-tight text-slate-900">
              Interaction
            </span>
          </div>
          {selectedNode && currentInteraction && (
            <button
              type="button"
              onClick={() => handleActionChange("none")}
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition-colors"
              title="Remove interaction"
            >
              <Unlink className="h-2.5 w-2.5" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {!selectedNode ? (
          <div className="px-3 py-5 text-center">
            <div className="mx-auto mb-2 flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/10 bg-[#F4F5F8] text-slate-500">
              <MousePointerClick className="h-4 w-4" />
            </div>
            <p className="text-[11.5px] font-semibold text-slate-800">
              {selectedNodeIds.length > 1
                ? `${selectedNodeIds.length} layers selected`
                : "Select a layer to wire"}
            </p>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500">
              Pick any button, card, or link to attach On Click navigation, smooth scroll, or external URLs.
            </p>
          </div>
        ) : (
          <div className="space-y-3 p-3">
            {/* Selected Layer Header */}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-900/8 bg-[#F8F9FB] px-2.5 py-1.5">
              <div className="min-w-0">
                <div className="truncate text-[11.5px] font-semibold text-slate-900">
                  {selectedNode.name}
                </div>
                <div className="text-[10px] text-slate-500 capitalize">
                  {selectedNode.type === "instance" ? "Component Instance" : selectedNode.type}
                </div>
              </div>
              <span className="flex shrink-0 items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                <MousePointerClick className="h-3 w-3 text-indigo-600" />
                On Click
              </span>
            </div>

            {/* Action Selector */}
            <div>
              <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Action
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: "none", label: "None", icon: Unlink },
                    { id: "navigate", label: "Navigate Page", icon: ArrowRight },
                    { id: "scrollTo", label: "Scroll Section", icon: ArrowDownToLine },
                    { id: "url", label: "Open URL", icon: Globe },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = currentAction === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleActionChange(id)}
                      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-all ${
                        active
                          ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                          : "border-slate-900/10 bg-[#F4F5F8] text-slate-600 hover:border-slate-900/20 hover:bg-[#EBEDF3] hover:text-slate-900"
                      }`}
                    >
                      <Icon
                        className={`h-3 w-3 shrink-0 ${
                          active ? "text-indigo-600" : "text-slate-400"
                        }`}
                      />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Target Control */}
            {currentAction === "navigate" && (
              <div>
                <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Destination Page
                </label>
                <select
                  value={currentInteraction?.targetId ?? ""}
                  onChange={(e) => handleTargetChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-900/10 bg-[#F4F5F8] px-2.5 py-1.5 text-[11.5px] text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                >
                  {doc.pages.map((page) => (
                    <option key={page.id} value={page.id} className="bg-white text-slate-900">
                      {page.name} ({page.slug})
                      {page.id === activePage?.id ? " — Current" : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {currentAction === "scrollTo" && (
              <div>
                <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Target Section ({activePage?.name ?? "Active Page"})
                </label>
                <select
                  value={currentInteraction?.targetId ?? ""}
                  onChange={(e) => handleTargetChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-900/10 bg-[#F4F5F8] px-2.5 py-1.5 text-[11.5px] text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                >
                  {scrollableSections.length === 0 ? (
                    <option value="" className="bg-white text-slate-900">
                      No sections available
                    </option>
                  ) : (
                    scrollableSections.map((sec) => (
                      <option key={sec.id} value={sec.id} className="bg-white text-slate-900">
                        {sec.name} ({sec.type})
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            {currentAction === "url" && (
              <div>
                <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  External URL
                </label>
                <input
                  type="url"
                  value={currentInteraction?.targetId ?? ""}
                  onChange={(e) => handleTargetChange(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full rounded-lg border border-slate-900/10 bg-[#F4F5F8] px-2.5 py-1.5 font-mono text-[11px] text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:bg-white"
                />
              </div>
            )}

            {/* Transition Selector */}
            {currentAction !== "none" && (
              <div>
                <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Transition
                </label>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-900/10 bg-[#F4F5F8] p-0.5">
                  {(
                    [
                      { id: "fade", label: "Fade" },
                      { id: "slide", label: "Slide" },
                      { id: "instant", label: "Instant" },
                    ] as const
                  ).map((t) => {
                    const active = (currentInteraction?.transition ?? "fade") === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleTransitionChange(t.id)}
                        className={`rounded-md py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-900/10"
                            : "text-slate-500 hover:text-slate-900"
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. Live Shareable Client Prototype Card */}
      <section className="rounded-xl border border-indigo-200 bg-gradient-to-b from-indigo-50/70 to-white p-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="flex h-5 w-5 items-center justify-center rounded-md border border-indigo-200 bg-indigo-100 text-indigo-600">
              <Play className="h-3 w-3 fill-current" />
            </span>
            <span className="text-[11.5px] font-semibold tracking-tight text-slate-900">
              Shareable Client Prototype
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Live
          </span>
        </div>

        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
          Distraction-free HTML review mode with clickable flows, responsive viewports, and zero-login guest pinned comments.
        </p>

        {/* Share URL Box */}
        <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-slate-900/10 bg-white px-2.5 py-1.5">
          <Link2 className="h-3 w-3 shrink-0 text-slate-400" />
          <span className="truncate font-mono text-[10.5px] text-slate-700">
            {sharePath}
          </span>
        </div>

        {/* Metrics Strip */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-lg border border-slate-900/8 bg-white py-1.5">
            <div className="text-[12px] font-semibold tabular-nums text-slate-900">
              {doc.pages.length}
            </div>
            <div className="text-[9.5px] text-slate-500">
              {doc.pages.length === 1 ? "Page" : "Pages"}
            </div>
          </div>
          <div className="rounded-lg border border-slate-900/8 bg-white py-1.5">
            <div className="text-[12px] font-semibold tabular-nums text-slate-900">
              {wiredNodesOnPage.length}
            </div>
            <div className="text-[9.5px] text-slate-500">Page Links</div>
          </div>
          <div className="rounded-lg border border-slate-900/8 bg-white py-1.5">
            <div className="text-[12px] font-semibold tabular-nums text-slate-900">
              {openCommentsCount}
            </div>
            <div className="text-[9.5px] text-slate-500">Open Pins</div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-900/12 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-[#F4F5F8] hover:text-slate-900"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span className="text-emerald-700">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-slate-500" />
                <span>Copy Link</span>
              </>
            )}
          </button>

          <a
            href={sharePath}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
          >
            <span>Open Client View</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </section>

      {/* 3. Summary of Wired Links on Active Page */}
      <section className="overflow-hidden rounded-xl border border-slate-900/10 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-900/8 bg-[#F8F9FB] px-3 py-2">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-slate-500" />
            <span className="text-[11px] font-semibold tracking-tight text-slate-900">
              Wired Links · {activePage?.name ?? "Page"}
            </span>
          </div>
          <span className="rounded-full border border-slate-900/8 bg-white px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-slate-600">
            {wiredNodesOnPage.length}
          </span>
        </div>

        {wiredNodesOnPage.length === 0 ? (
          <div className="px-3 py-4 text-center text-[11px] text-slate-500">
            No interactive links wired on this page yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-900/8">
            {wiredNodesOnPage.map((node) => {
              const inter = node.interaction!;
              const isSelected = selectedNodeIds.includes(node.id);
              const ActionIcon =
                inter.action === "navigate"
                  ? ArrowRight
                  : inter.action === "scrollTo"
                    ? ArrowDownToLine
                    : Globe;

              return (
                <div
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedNodeIds([node.id])}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedNodeIds([node.id]);
                    }
                  }}
                  className={`group flex cursor-pointer items-center justify-between gap-2 px-3 py-2 transition-colors ${
                    isSelected ? "bg-indigo-50/80" : "hover:bg-[#F8F9FB]"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-semibold text-slate-900">
                      {node.name}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-500">
                      <ActionIcon className="h-2.5 w-2.5 shrink-0 text-indigo-600" />
                      <span className="truncate">{describeTarget(inter)}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="rounded border border-slate-900/8 bg-[#F4F5F8] px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-wider text-slate-500">
                      {inter.transition}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateNode(node.id, { interaction: undefined }, true);
                      }}
                      title="Remove link"
                      className="opacity-0 group-hover:opacity-100 flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-all"
                    >
                      <Unlink className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
