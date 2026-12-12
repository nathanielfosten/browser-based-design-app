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
    <div className={`flex flex-col gap-3 p-3 text-[#f2f4f8] ${className}`}>
      {/* 1. Selected Node Interaction Wiring */}
      <section className="rounded-xl border border-white/[0.08] bg-[#161922] overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#181b23]/80 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <Zap className="h-3.5 w-3.5 text-[#5e72ff]" />
            <span className="text-[11px] font-semibold tracking-tight text-[#f2f4f8]">
              Interaction
            </span>
          </div>
          {selectedNode && currentInteraction && (
            <button
              type="button"
              onClick={() => handleActionChange("none")}
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-[#9aa2b1] hover:bg-white/[0.06] hover:text-red-400 transition-colors"
              title="Remove interaction"
            >
              <Unlink className="h-2.5 w-2.5" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {!selectedNode ? (
          <div className="px-3 py-5 text-center">
            <div className="mx-auto mb-2 flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#181b23] text-[#666e7e]">
              <MousePointerClick className="h-4 w-4" />
            </div>
            <p className="text-[11.5px] font-medium text-[#cbd2df]">
              {selectedNodeIds.length > 1
                ? `${selectedNodeIds.length} layers selected`
                : "Select a layer to wire"}
            </p>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-[#666e7e]">
              Pick any button, card, or link to attach On Click navigation, smooth scroll, or external URLs.
            </p>
          </div>
        ) : (
          <div className="space-y-3 p-3">
            {/* Selected Layer Header */}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#12141a] px-2.5 py-1.5">
              <div className="min-w-0">
                <div className="truncate text-[11.5px] font-medium text-[#f2f4f8]">
                  {selectedNode.name}
                </div>
                <div className="text-[10px] text-[#666e7e] capitalize">
                  {selectedNode.type === "instance" ? "Component Instance" : selectedNode.type}
                </div>
              </div>
              <span className="flex shrink-0 items-center gap-1 rounded-md border border-white/[0.08] bg-[#181b23] px-2 py-0.5 text-[10px] font-medium text-[#cbd2df]">
                <MousePointerClick className="h-3 w-3 text-[#5e72ff]" />
                On Click
              </span>
            </div>

            {/* Action Selector */}
            <div>
              <label className="mb-1.5 block text-[10px] font-medium uppercase tracking-wider text-[#666e7e]">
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
                          ? "border-[#5e72ff]/60 bg-[#5e72ff]/16 text-[#dbe2ff]"
                          : "border-white/[0.07] bg-[#181b23] text-[#9aa2b1] hover:border-white/[0.14] hover:text-[#f2f4f8]"
                      }`}
                    >
                      <Icon
                        className={`h-3 w-3 shrink-0 ${
                          active ? "text-[#7d8eff]" : "text-[#666e7e]"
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
                <label className="mb-1.5 block text-[10px] font-medium uppercase tracking-wider text-[#666e7e]">
                  Destination Page
                </label>
                <select
                  value={currentInteraction?.targetId ?? ""}
                  onChange={(e) => handleTargetChange(e.target.value)}
                  className="w-full rounded-lg border border-white/[0.08] bg-[#181b23] px-2.5 py-1.5 text-[11.5px] text-[#f2f4f8] outline-none focus:border-[#5e72ff]/70"
                >
                  {doc.pages.map((page) => (
                    <option key={page.id} value={page.id} className="bg-[#12141a]">
                      {page.name} ({page.slug})
                      {page.id === activePage?.id ? " — Current" : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {currentAction === "scrollTo" && (
              <div>
                <label className="mb-1.5 block text-[10px] font-medium uppercase tracking-wider text-[#666e7e]">
                  Target Section ({activePage?.name ?? "Active Page"})
                </label>
                <select
                  value={currentInteraction?.targetId ?? ""}
                  onChange={(e) => handleTargetChange(e.target.value)}
                  className="w-full rounded-lg border border-white/[0.08] bg-[#181b23] px-2.5 py-1.5 text-[11.5px] text-[#f2f4f8] outline-none focus:border-[#5e72ff]/70"
                >
                  {scrollableSections.length === 0 ? (
                    <option value="" className="bg-[#12141a]">
                      No sections available
                    </option>
                  ) : (
                    scrollableSections.map((sec) => (
                      <option key={sec.id} value={sec.id} className="bg-[#12141a]">
                        {sec.name} ({sec.type})
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            {currentAction === "url" && (
              <div>
                <label className="mb-1.5 block text-[10px] font-medium uppercase tracking-wider text-[#666e7e]">
                  External URL
                </label>
                <input
                  type="url"
                  value={currentInteraction?.targetId ?? ""}
                  onChange={(e) => handleTargetChange(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full rounded-lg border border-white/[0.08] bg-[#0f1117] px-2.5 py-1.5 font-mono text-[11px] text-[#f2f4f8] placeholder-[#666e7e] outline-none focus:border-[#5e72ff]/70"
                />
              </div>
            )}

            {/* Transition Selector */}
            {currentAction !== "none" && (
              <div>
                <label className="mb-1.5 block text-[10px] font-medium uppercase tracking-wider text-[#666e7e]">
                  Transition
                </label>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/[0.06] bg-[#12141a] p-0.5">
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
                            ? "bg-[#5e72ff] text-white shadow-sm"
                            : "text-[#9aa2b1] hover:text-[#f2f4f8]"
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
      <section className="rounded-xl border border-[#5e72ff]/25 bg-gradient-to-b from-[#181c2b] to-[#131620] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#5e72ff]/20 text-[#8b9aff]">
              <Play className="h-3 w-3 fill-current" />
            </span>
            <span className="text-[11.5px] font-semibold tracking-tight text-[#f2f4f8]">
              Shareable Client Prototype
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[9.5px] font-medium text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Live
          </span>
        </div>

        <p className="mt-1.5 text-[11px] leading-relaxed text-[#9aa2b1]">
          Distraction-free HTML review mode with clickable flows, responsive viewports, and zero-login guest pinned comments.
        </p>

        {/* Share URL Box */}
        <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0d0f14] px-2.5 py-1.5">
          <Link2 className="h-3 w-3 shrink-0 text-[#666e7e]" />
          <span className="truncate font-mono text-[10.5px] text-[#cbd2df]">
            {sharePath}
          </span>
        </div>

        {/* Metrics Strip */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-lg border border-white/[0.06] bg-[#12141a]/80 py-1.5">
            <div className="text-[12px] font-semibold tabular-nums text-[#f2f4f8]">
              {doc.pages.length}
            </div>
            <div className="text-[9.5px] text-[#666e7e]">
              {doc.pages.length === 1 ? "Page" : "Pages"}
            </div>
          </div>
          <div className="rounded-lg border border-white/[0.06] bg-[#12141a]/80 py-1.5">
            <div className="text-[12px] font-semibold tabular-nums text-[#f2f4f8]">
              {wiredNodesOnPage.length}
            </div>
            <div className="text-[9.5px] text-[#666e7e]">Page Links</div>
          </div>
          <div className="rounded-lg border border-white/[0.06] bg-[#12141a]/80 py-1.5">
            <div className="text-[12px] font-semibold tabular-nums text-[#f2f4f8]">
              {openCommentsCount}
            </div>
            <div className="text-[9.5px] text-[#666e7e]">Open Pins</div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.10] bg-[#181b23] px-2.5 py-1.5 text-[11px] font-medium text-[#f2f4f8] transition-colors hover:bg-[#202430]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-300">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#9aa2b1]" />
                <span>Copy Link</span>
              </>
            )}
          </button>

          <a
            href={sharePath}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 rounded-lg bg-[#5e72ff] px-2.5 py-1.5 text-[11px] font-medium text-white shadow-sm transition-colors hover:bg-[#6e80ff]"
          >
            <span>Open Client View</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </section>

      {/* 3. Summary of Wired Links on Active Page */}
      <section className="rounded-xl border border-white/[0.08] bg-[#161922] overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#181b23]/80 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[#9aa2b1]" />
            <span className="text-[11px] font-semibold tracking-tight text-[#f2f4f8]">
              Wired Links · {activePage?.name ?? "Page"}
            </span>
          </div>
          <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[#9aa2b1]">
            {wiredNodesOnPage.length}
          </span>
        </div>

        {wiredNodesOnPage.length === 0 ? (
          <div className="px-3 py-4 text-center text-[11px] text-[#666e7e]">
            No interactive links wired on this page yet.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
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
                    isSelected ? "bg-[#5e72ff]/14" : "hover:bg-white/[0.03]"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-medium text-[#f2f4f8]">
                      {node.name}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[10px] text-[#9aa2b1]">
                      <ActionIcon className="h-2.5 w-2.5 shrink-0 text-[#5e72ff]" />
                      <span className="truncate">{describeTarget(inter)}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="rounded bg-[#181b23] border border-white/[0.06] px-1.5 py-0.5 text-[9.5px] uppercase tracking-wider text-[#666e7e]">
                      {inter.transition}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateNode(node.id, { interaction: undefined }, true);
                      }}
                      title="Remove link"
                      className="opacity-0 group-hover:opacity-100 flex h-5 w-5 items-center justify-center rounded text-[#666e7e] hover:bg-red-500/15 hover:text-red-400 transition-all"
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
