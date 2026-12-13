"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Check,
  Component,
  FileText,
  Layers,
  MessageCircleQuestion,
  RotateCcw,
  Settings2,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import type { AIExplorationResult } from "@/lib/ai-variations";
import { buildComponentCatalog } from "@/lib/freeform-ai-tree";
import type { AIExplorationOption, SceneNode } from "@/types/document";

type ActiveChatWorkflow = "build-component" | "build-page";

type AIChatApiResponse =
  | {
      kind: "reply";
      assistantMessage: string;
      provider: string;
    }
  | {
      kind: "update-option";
      explorationId: string;
      optionIndex: number;
      option: AIExplorationOption;
      nodes: Record<string, SceneNode>;
      assistantMessage: string;
      provider: string;
    }
  | {
      kind: "update-exploration";
      explorationId: string;
      options: AIExplorationOption[];
      nodes: Record<string, SceneNode>;
      seed?: number;
      seedCode?: string;
      assistantMessage: string;
      provider: string;
    }
  | ({ kind: "variations" } & AIExplorationResult);

const PROMPTS_BY_WORKFLOW: Record<ActiveChatWorkflow, string[]> = {
  "build-component": [
    "Primary CTA button",
    "Dark notification toast with undo",
    "Command search bar",
    "Testimonial bento grid",
    "3-tier pricing card",
  ],
  "build-page": [
    "SaaS landing hero section",
    "3-tier pricing section",
    "Customer testimonials strip",
    "Metrics & CTA footer band",
  ],
};

function formatProviderBadge(
  provider: string,
  apiKey: string,
  model?: string
): { label: string; isExternal: boolean } {
  if (provider === "local-qwen") {
    const short = (model?.trim() || "qwen4-35b-a3b").split("/").pop() ?? "qwen4-35b-a3b";
    return { label: `MLX · ${short.replace(/:latest$/, "")}`, isExternal: true };
  }
  if (provider === "local") return { label: "Local Studio", isExternal: false };
  if (provider === "anthropic") return { label: "Claude", isExternal: true };
  if (provider === "google") return { label: "Gemini", isExternal: true };
  if (provider === "openai") return { label: "OpenAI", isExternal: true };
  if (apiKey.trim()) {
    if (apiKey.startsWith("sk-ant-")) return { label: "Claude", isExternal: true };
    if (apiKey.startsWith("AIza")) return { label: "Gemini", isExternal: true };
    return { label: "OpenAI", isExternal: true };
  }
  return { label: "Auto · Local Qwen", isExternal: false };
}

function renderFormattedMessage(content: string, isUser: boolean) {
  const tokens = content.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong
          key={idx}
          className={isUser ? "font-semibold text-white" : "font-semibold text-[#111827]"}
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className={
            isUser
              ? "px-1 py-0.5 rounded bg-white/15 font-mono text-[11px]"
              : "px-1 py-0.5 rounded bg-slate-900/[0.06] text-[#374151] font-mono text-[11px]"
          }
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function AIStudioChat() {
  const doc = useStudioStore((s) => s.doc);
  const activeSpace = useStudioStore((s) => s.activeSpace);
  const activePageId = useStudioStore((s) => s.activePageId);
  const selectedNodeIds = useStudioStore((s) => s.selectedNodeIds);
  const aiSettings = useStudioStore((s) => s.aiSettings);
  const isAiGenerating = useStudioStore((s) => s.isAiGenerating);
  const pendingAiPrompt = useStudioStore((s) => s.pendingAiPrompt);

  const setModalOpen = useStudioStore((s) => s.setModalOpen);
  const setIsAiGenerating = useStudioStore((s) => s.setIsAiGenerating);
  const setPendingAiPrompt = useStudioStore((s) => s.setPendingAiPrompt);
  const addChatMessage = useStudioStore((s) => s.addChatMessage);
  const registerExploration = useStudioStore((s) => s.registerExploration);
  const replaceExplorationOption = useStudioStore((s) => s.replaceExplorationOption);
  const replaceExplorationOptions = useStudioStore((s) => s.replaceExplorationOptions);
  const revertExploration = useStudioStore((s) => s.revertExploration);
  const pickExplorationWinner = useStudioStore((s) => s.pickExplorationWinner);
  const setSelectedNodeIds = useStudioStore((s) => s.setSelectedNodeIds);
  const setActiveSpace = useStudioStore((s) => s.setActiveSpace);
  const showToast = useStudioStore((s) => s.showToast);

  const [input, setInput] = useState("");
  const [askOnly, setAskOnly] = useState(false);
  const [busyLabel, setBusyLabel] = useState("Thinking…");

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activePage = doc.pages.find((p) => p.id === activePageId) ?? doc.pages[0];
  const primarySelectedId = selectedNodeIds[0] ?? null;
  const selectedNode = primarySelectedId ? doc.nodes[primarySelectedId] ?? null : null;

  const isPageMode = activeSpace === "pages";
  const activeWorkflow: ActiveChatWorkflow = isPageMode ? "build-page" : "build-component";

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [doc.chatHistory.length, isAiGenerating]);

  const providerBadge = formatProviderBadge(
    aiSettings.provider,
    aiSettings.apiKey,
    aiSettings.model
  );

  const colorCount = doc.tokens.colors.length;
  const typeCount = doc.tokens.typography.length;
  const componentCount = Object.keys(doc.components).length;

  const handleSend = useCallback(
    async (overridePrompt?: string, forceMode?: "auto" | "ask" | "create") => {
      const promptText = (overridePrompt ?? input).trim();
      if (!promptText || useStudioStore.getState().isAiGenerating) return;

      const effectiveMode = forceMode ?? (askOnly ? "ask" : "auto");
      const currentState = useStudioStore.getState();
      const currentDoc = currentState.doc;
      const currentSpace = currentState.activeSpace;
      const currentPage =
        currentDoc.pages.find((p) => p.id === currentState.activePageId) ??
        currentDoc.pages[0];
      const currentSelectedId = currentState.selectedNodeIds[0] ?? null;
      const currentSelectedNode = currentSelectedId
        ? currentDoc.nodes[currentSelectedId] ?? null
        : null;
      const workflow: ActiveChatWorkflow =
        currentSpace === "pages" ? "build-page" : "build-component";

      const recentHistory = currentDoc.chatHistory
        .slice(-8)
        .map((m) => ({ role: m.role, content: m.content }));

      setInput("");
      setBusyLabel(
        effectiveMode === "ask"
          ? "Answering from live studio context…"
          : effectiveMode === "create"
            ? workflow === "build-page"
              ? `Building for ${currentPage?.name ?? "Page"} (3 options)…`
              : "Designing 3 component variations…"
            : "Thinking…"
      );
      setIsAiGenerating(true);

      const userMsgId = `msg_${Math.random().toString(36).slice(2, 9)}`;
      addChatMessage({
        id: userMsgId,
        role: "user",
        content: promptText,
        createdAt: new Date().toISOString(),
      });

      // Determine target container in Auto Layout flow for Page placement
      let targetParentId: string | null = currentPage?.rootNodeId ?? null;
      if (currentSpace === "pages" && currentSelectedNode) {
        if (currentSelectedNode.type === "stack" || currentSelectedNode.type === "grid") {
          targetParentId = currentSelectedNode.id;
        } else if (currentSelectedNode.parentId) {
          targetParentId = currentSelectedNode.parentId;
        }
      }

      // Find the latest active exploration on the current workspace (for surgical Option A/B/C fixes!)
      const activeExpForSpace = [...currentDoc.explorations]
        .reverse()
        .find((e) => {
          if (e.status !== "active") return false;
          const isCompExp =
            e.targetSpace === "build-component" || e.targetSpace === "edit-component";
          return workflow === "build-component" ? isCompExp : !isCompExp;
        });

      const activeExploration = activeExpForSpace
        ? {
            id: activeExpForSpace.id,
            prompt: activeExpForSpace.prompt,
            options: activeExpForSpace.options.map((o) => ({
              id: o.id,
              label: o.label,
              subtitle: o.subtitle,
            })),
          }
        : null;

      const componentCatalog = buildComponentCatalog(
        currentDoc.components,
        currentDoc.nodes
      );

      try {
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: promptText,
            mode: effectiveMode,
            workflowMode: workflow,
            recentHistory,
            activeExploration,
            componentCatalog,
            context: {
              space: workflow === "build-page" ? "pages" : "build-component",
              pageId: currentPage?.id ?? currentState.activePageId,
              pageName: currentPage?.name ?? "Home",
              targetParentId,
              replaceNodeId: null,
              selectedNode: currentSelectedNode,
              tokens: currentDoc.tokens,
              components: currentDoc.components,
            },
            aiSettings: currentState.aiSettings,
          }),
        });

        if (!res.ok) {
          throw new Error(`Request failed (${res.status})`);
        }

        const data = (await res.json()) as AIChatApiResponse;

        // Surgical Single-Option Fix: update ONLY that option card in place!
        if (data.kind === "update-option") {
          replaceExplorationOption(
            data.explorationId,
            data.optionIndex,
            data.option,
            data.nodes
          );
          addChatMessage({
            id: `msg_${Math.random().toString(36).slice(2, 9)}`,
            role: "assistant",
            content:
              data.assistantMessage ||
              `Updated **Option ${["A", "B", "C"][data.optionIndex] ?? data.optionIndex + 1}** in place.`,
            createdAt: new Date().toISOString(),
            explorationId: data.explorationId,
            provider: data.provider || providerBadge.label,
          });
          showToast(
            `Updated Option ${["A", "B", "C"][data.optionIndex] ?? data.optionIndex + 1} in place`
          );
          return;
        }

        // All-Options Critique / Refinement: update all 3 option cards IN PLACE instead of stacking a new strip!
        if (data.kind === "update-exploration") {
          replaceExplorationOptions(
            data.explorationId,
            data.options,
            data.nodes,
            data.seed,
            data.seedCode
          );
          addChatMessage({
            id: `msg_${Math.random().toString(36).slice(2, 9)}`,
            role: "assistant",
            content:
              data.assistantMessage ||
              "Updated all 3 variations in place based on your feedback.",
            createdAt: new Date().toISOString(),
            explorationId: data.explorationId,
            provider: data.provider || providerBadge.label,
          });
          showToast("Updated all 3 options in place");
          return;
        }

        // Conversational Q&A reply: ZERO canvas mutations!
        if (data.kind === "reply" || !("exploration" in data) || !data.exploration) {
          addChatMessage({
            id: `msg_${Math.random().toString(36).slice(2, 9)}`,
            role: "assistant",
            content: data.assistantMessage || "Here's what I see in your studio.",
            createdAt: new Date().toISOString(),
            provider: data.provider || providerBadge.label,
          });
          return;
        }

        // Route to exact target workspace for 3-variation comparison
        const targetSpace = data.exploration.targetSpace;
        const latestSpace = useStudioStore.getState().activeSpace;
        if (targetSpace === "build-component" && latestSpace !== "build-component") {
          setActiveSpace("build-component");
        } else if (targetSpace === "pages" && latestSpace !== "pages") {
          setActiveSpace("pages");
        }

        registerExploration(data.exploration, data.nodes, data.components);

        const wf = data.exploration.workflowMode;
        addChatMessage({
          id: `msg_${Math.random().toString(36).slice(2, 9)}`,
          role: "assistant",
          content:
            data.assistantMessage ||
            (wf === "build-page"
              ? `Generated 3 variations for **${currentPage?.name ?? "your page"}**. Approving one automatically saves it as a reusable Component and places it live on your page.`
              : "Generated 3 reusable component variations. Approve one to open it in **Edit Component**."),
          createdAt: new Date().toISOString(),
          explorationId: data.exploration.id,
          provider: data.provider || providerBadge.label,
        });

        const seedSuffix = data.exploration.seedCode
          ? ` (${data.exploration.seedCode})`
          : "";
        showToast(
          wf === "build-page"
            ? `3 variations ready${seedSuffix} — approve one to save & add to page`
            : `3 component variations ready${seedSuffix}`
        );
      } catch {
        addChatMessage({
          id: `msg_${Math.random().toString(36).slice(2, 9)}`,
          role: "assistant",
          content:
            "Something went wrong reaching the AI Studio endpoint. Please check your connection or switch to Local Studio in AI Settings.",
          createdAt: new Date().toISOString(),
          provider: "System",
        });
      } finally {
        setIsAiGenerating(false);
      }
    },
    [
      input,
      askOnly,
      providerBadge.label,
      setIsAiGenerating,
      addChatMessage,
      setActiveSpace,
      registerExploration,
      replaceExplorationOption,
      replaceExplorationOptions,
      showToast,
    ]
  );

  // Immediately run any queued prompt (e.g. from BuildComponentSpace archetype cards)
  useEffect(() => {
    if (!pendingAiPrompt || isAiGenerating) return;
    const prompt = pendingAiPrompt;
    setPendingAiPrompt(null);
    setAskOnly(false);
    void handleSend(prompt, "create");
  }, [pendingAiPrompt, isAiGenerating, setPendingAiPrompt, handleSend]);

  const starterPrompts = PROMPTS_BY_WORKFLOW[activeWorkflow];

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white">
      {/* Top Provider Status Bar */}
      <div className="px-3 py-2 border-b border-slate-900/10 flex items-center justify-between gap-2 bg-white">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#F4F5F8] border border-slate-900/10 text-[#111827] truncate">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                providerBadge.isExternal ? "bg-emerald-500" : "bg-[#4F46E5]"
              }`}
            />
            <span className="truncate">{providerBadge.label}</span>
          </span>
          <span className="text-[10px] text-[#6B7280] font-mono shrink-0 tabular-nums">
            {componentCount} cmp
          </span>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen("aiSettingsOpen", true)}
          title="AI Provider Settings (Apple MLX Qwen / BYOK)"
          className="p-1.5 rounded-md text-[#6B7280] hover:text-[#111827] hover:bg-[#F4F5F8] transition-colors cursor-pointer"
        >
          <Settings2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Focused Single Context Banner */}
      <div
        className={`px-3 py-2.5 border-b border-slate-900/10 space-y-1 ${
          isPageMode ? "bg-indigo-50/45" : "bg-purple-50/45"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          {isPageMode ? (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-indigo-100/90 border border-indigo-200 text-[10.5px] font-semibold text-indigo-800 truncate">
              <FileText className="w-3 h-3 text-indigo-600 shrink-0" />
              <span className="truncate">
                Building on Page: {activePage?.name ?? "Home"}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-purple-100/90 border border-purple-200 text-[10.5px] font-semibold text-purple-800 truncate">
              <Component className="w-3 h-3 text-purple-600 shrink-0" />
              <span className="truncate">Building New Component</span>
            </span>
          )}

          <span className="font-mono text-[9.5px] text-slate-400 shrink-0 tabular-nums">
            <Layers className="inline w-2.5 h-2.5 mr-0.5" />
            {colorCount}c · {typeCount}t
          </span>
        </div>

        <p className="text-[10.5px] leading-snug text-slate-600">
          {isPageMode
            ? "Auto-saves to Components & adds live instance"
            : "3 variations → Approve to open in Edit Component"}
        </p>
      </div>

      {/* Scrollable Message Feed */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-3 py-3 space-y-3 min-h-0 bg-white"
      >
        {doc.chatHistory.length === 0 ? (
          <div className="rounded-xl bg-[#F7F8FA] border border-slate-900/10 p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-[#111827] text-[12px] font-semibold">
              <Sparkles
                className={`w-3.5 h-3.5 ${isPageMode ? "text-indigo-600" : "text-purple-600"}`}
              />
              <span>
                {isPageMode ? "Page Composition AI" : "Component Builder AI"}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-[#4B5563]">
              {isPageMode ? (
                <>
                  Describe any section to place on{" "}
                  <span className="text-[#111827] font-semibold">
                    {activePage?.name ?? "your page"}
                  </span>
                  . Every approved option saves as a reusable Component and inserts a
                  live instance directly in Auto Layout flow.
                </>
              ) : (
                <>
                  Describe any UI component or click an archetype card to generate 3
                  art-directed variations. Approve your favorite to open it straight in{" "}
                  <span className="text-[#111827] font-semibold">Edit Component</span>{" "}
                  for pin annotations &amp; direct dials.
                </>
              )}
            </p>
          </div>
        ) : null}

        {doc.chatHistory.map((msg) => {
          const isUser = msg.role === "user";
          const activeExp = msg.explorationId
            ? doc.explorations.find((e) => e.id === msg.explorationId)
            : undefined;
          const isPageExp =
            activeExp?.workflowMode === "build-page" || activeExp?.targetSpace === "pages";

          return (
            <div
              key={msg.id}
              className={`flex flex-col gap-1.5 ${isUser ? "items-end" : "items-start"}`}
            >
              {!isUser && (
                <div className="flex items-center gap-1.5 px-0.5">
                  <Sparkles className="w-3 h-3 text-[#4F46E5]" />
                  <span className="text-[10px] font-semibold text-[#374151]">
                    Studio AI
                  </span>
                  {msg.provider && (
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#F4F5F8] border border-slate-900/[0.07] text-[#6B7280]">
                      {msg.provider}
                    </span>
                  )}
                </div>
              )}

              <div
                className={`rounded-xl px-3 py-2.5 text-[12px] leading-relaxed max-w-[95%] ${
                  isUser
                    ? isPageMode
                      ? "bg-[#4F46E5] text-white font-medium shadow-xs"
                      : "bg-[#9333EA] text-white font-medium shadow-xs"
                    : "bg-[#F7F8FA] border border-slate-900/10 text-[#111827]"
                }`}
              >
                <p className="whitespace-pre-wrap break-words">
                  {renderFormattedMessage(msg.content, isUser)}
                </p>

                {/* Attached Exploration Action Card */}
                {msg.explorationId && (
                  <div className="mt-2.5 pt-2.5 border-t border-slate-900/10">
                    {activeExp ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSpace(isPageExp ? "pages" : "build-component");
                              if (activeExp.options[0]) {
                                setSelectedNodeIds([activeExp.options[0].rootNodeId]);
                              }
                            }}
                            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                              isPageExp
                                ? "text-[#4F46E5] hover:text-[#4338CA]"
                                : "text-[#9333EA] hover:text-[#7E22CE]"
                            }`}
                          >
                            <Wand2 className="w-3 h-3" />
                            View 3 Options
                          </button>
                          <button
                            type="button"
                            onClick={() => revertExploration(activeExp.id)}
                            className="inline-flex items-center gap-1 text-[11px] text-[#6B7280] hover:text-red-600 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Discard
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-1">
                          {activeExp.options.map((opt, i) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => pickExplorationWinner(activeExp.id, opt.id)}
                              title={`Approve ${opt.label}`}
                              className={`px-2 py-1 rounded-md bg-white border border-slate-900/10 text-[10px] font-semibold text-[#374151] transition-colors cursor-pointer truncate ${
                                isPageExp
                                  ? "hover:bg-[#4F46E5] hover:border-[#4F46E5] hover:text-white"
                                  : "hover:bg-[#9333EA] hover:border-[#9333EA] hover:text-white"
                              }`}
                            >
                              Approve {["A", "B", "C"][i] ?? i + 1}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 text-[10px] text-emerald-700 font-medium">
                        <Check className="w-3 h-3" />
                        Approved &amp; saved
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isAiGenerating && (
          <div className="flex items-start gap-2 rounded-xl bg-[#F7F8FA] border border-slate-900/10 px-3 py-2.5 text-[11px] text-[#4B5563]">
            <Sparkles
              className={`w-3.5 h-3.5 animate-pulse shrink-0 mt-0.5 ${
                isPageMode ? "text-[#4F46E5]" : "text-[#9333EA]"
              }`}
            />
            <div className="space-y-0.5">
              <div className="text-[#111827] font-medium">{busyLabel}</div>
              <div className="text-[10px] text-[#6B7280]">
                Using live CSS tokens &amp; Auto Layout
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Starter Prompt Chips */}
      <div className="px-3 py-2 border-t border-slate-900/[0.08] bg-[#FAFBFD]">
        <div className="flex flex-wrap gap-1">
          {starterPrompts.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={isAiGenerating}
              onClick={() => {
                setAskOnly(false);
                void handleSend(chip, "create");
              }}
              className="text-[10px] px-2 py-1 rounded-md bg-white hover:bg-[#F4F5F8] border border-slate-900/10 hover:border-slate-900/20 text-[#4B5563] hover:text-[#111827] transition-colors cursor-pointer disabled:opacity-40"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="p-2.5 border-t border-slate-900/10 bg-white space-y-2"
      >
        <div
          className={`relative rounded-xl bg-[#F7F8FA] border border-slate-900/12 focus-within:bg-white focus-within:ring-2 transition-all ${
            isPageMode || askOnly
              ? "focus-within:border-[#4F46E5] focus-within:ring-[#4F46E5]/15"
              : "focus-within:border-[#9333EA] focus-within:ring-[#9333EA]/15"
          }`}
        >
          <textarea
            ref={textareaRef}
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder={
              askOnly
                ? "Ask a question about your layout, tokens, or fonts…"
                : isPageMode
                  ? selectedNode
                    ? `Add to ${activePage?.name ?? "Page"} near "${selectedNode.name}"…`
                    : `Describe what to add to ${activePage?.name ?? "Page"}…`
                  : "Describe a component to build (e.g. 'pricing card', 'bento grid')…"
            }
            disabled={isAiGenerating}
            className="w-full resize-none bg-transparent px-3 pt-2.5 pb-9 text-[12px] text-[#111827] placeholder-[#6B7280] focus:outline-none disabled:opacity-50"
          />

          <div className="absolute bottom-2 left-2.5 right-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setAskOnly((v) => !v)}
              title="Toggle Ask-only mode (questions also auto-detect automatically)"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium transition-colors cursor-pointer ${
                askOnly
                  ? "bg-indigo-50 border-indigo-300 text-indigo-700"
                  : "bg-white border-slate-900/10 text-slate-500 hover:text-slate-900"
              }`}
            >
              <MessageCircleQuestion className="w-3 h-3" />
              <span>{askOnly ? "Ask Only" : "Auto Q&A"}</span>
            </button>

            <button
              type="submit"
              disabled={!input.trim() || isAiGenerating}
              title="Send (Enter)"
              className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-white disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-xs ${
                isPageMode || askOnly
                  ? "bg-[#4F46E5] hover:bg-[#4338CA]"
                  : "bg-[#9333EA] hover:bg-[#7E22CE]"
              }`}
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
