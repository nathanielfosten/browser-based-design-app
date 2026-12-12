"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Check,
  Component,
  FileText,
  Layers,
  MessageCircleQuestion,
  Pencil,
  RotateCcw,
  Settings2,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import type { AIExplorationResult } from "@/lib/ai-variations";

type WorkflowAction = "build-component" | "edit-component" | "build-page";

type AIChatApiResponse =
  | {
      kind: "reply";
      assistantMessage: string;
      provider: string;
    }
  | ({ kind: "variations" } & AIExplorationResult);

const PROMPTS_BY_WORKFLOW: Record<WorkflowAction, string[]> = {
  "build-component": [
    "Testimonial bento grid",
    "3-tier pricing card",
    "Editorial hero banner",
    "Feature spotlight",
    "Newsletter CTA bar",
  ],
  "edit-component": [
    "Tighten spacing & boost contrast",
    "Switch headline to editorial serif",
    "Add an accent-highlighted primary card",
    "Make layout more minimal & airy",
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
  const activeComponentId = useStudioStore((s) => s.activeComponentId);
  const selectedNodeIds = useStudioStore((s) => s.selectedNodeIds);
  const aiSettings = useStudioStore((s) => s.aiSettings);
  const isAiGenerating = useStudioStore((s) => s.isAiGenerating);

  const setModalOpen = useStudioStore((s) => s.setModalOpen);
  const setIsAiGenerating = useStudioStore((s) => s.setIsAiGenerating);
  const addChatMessage = useStudioStore((s) => s.addChatMessage);
  const registerExploration = useStudioStore((s) => s.registerExploration);
  const revertExploration = useStudioStore((s) => s.revertExploration);
  const pickExplorationWinner = useStudioStore((s) => s.pickExplorationWinner);
  const setSelectedNodeIds = useStudioStore((s) => s.setSelectedNodeIds);
  const setActiveSpace = useStudioStore((s) => s.setActiveSpace);
  const showToast = useStudioStore((s) => s.showToast);

  const [input, setInput] = useState("");
  const [askOnly, setAskOnly] = useState(false);
  const [workflowOverride, setWorkflowOverride] = useState<WorkflowAction | null>(null);
  const [busyLabel, setBusyLabel] = useState("Thinking…");

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activePage = doc.pages.find((p) => p.id === activePageId) ?? doc.pages[0];
  const activeComponent = activeComponentId ? doc.components[activeComponentId] ?? null : null;
  const primarySelectedId = selectedNodeIds[0] ?? null;
  const selectedNode = primarySelectedId ? doc.nodes[primarySelectedId] ?? null : null;

  // Automatic selection-aware workflow!
  // - On Pages -> build-page (auto-saves as Component AND places live Instance!)
  // - On Components with no component selected -> build-component
  // - On Components with an active component -> build-component by default unless user clicks Edit Component (or sends a refinement prompt)
  const inferredWorkflow: WorkflowAction =
    activeSpace === "pages"
      ? "build-page"
      : activeComponent && selectedNode
        ? "edit-component"
        : "build-component";

  const activeWorkflow: WorkflowAction =
    workflowOverride === "edit-component" && !activeComponent
      ? "build-component"
      : workflowOverride ?? inferredWorkflow;

  // Clear manual override when user explicitly switches spaces so context stays natural
  useEffect(() => {
    setWorkflowOverride(null);
  }, [activeSpace]);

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

  const handleSelectWorkflow = (next: WorkflowAction) => {
    setAskOnly(false);
    setWorkflowOverride(next);
    if (next === "build-page" && activeSpace !== "pages") {
      setActiveSpace("pages");
    } else if (
      (next === "build-component" || next === "edit-component") &&
      activeSpace !== "components"
    ) {
      setActiveSpace("components");
    }
    textareaRef.current?.focus();
  };

  const handleSend = async (overridePrompt?: string) => {
    const promptText = (overridePrompt ?? input).trim();
    if (!promptText || isAiGenerating) return;

    const recentHistory = doc.chatHistory
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setInput("");
    setBusyLabel(
      askOnly
        ? "Answering from live studio context…"
        : activeWorkflow === "edit-component" && activeComponent
          ? `Refining "${activeComponent.name}" (3 options)…`
          : activeWorkflow === "build-page"
            ? `Building for ${activePage?.name ?? "Page"} (3 options)…`
            : "Designing 3 component variations…"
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
    let targetParentId: string | null = activePage?.rootNodeId ?? null;
    if (activeSpace === "pages" && selectedNode) {
      if (selectedNode.type === "stack" || selectedNode.type === "grid") {
        targetParentId = selectedNode.id;
      } else if (selectedNode.parentId) {
        targetParentId = selectedNode.parentId;
      }
    }

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: promptText,
          mode: askOnly ? "ask" : "auto",
          workflowMode: activeWorkflow,
          activeComponentId: activeComponent?.id ?? null,
          activeComponentName: activeComponent?.name ?? null,
          recentHistory,
          context: {
            space: activeWorkflow === "build-page" ? "pages" : "components",
            pageId: activePage?.id ?? activePageId,
            pageName: activePage?.name ?? "Home",
            targetParentId,
            replaceNodeId: null,
            selectedNode,
            tokens: doc.tokens,
            components: doc.components,
          },
          aiSettings,
        }),
      });

      if (!res.ok) {
        throw new Error(`Request failed (${res.status})`);
      }

      const data = (await res.json()) as AIChatApiResponse;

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

      // 3-Variation exploration: show right in its true workspace!
      const destinationSpace =
        data.exploration.targetSpace === "components" ? "components" : "pages";
      if (activeSpace !== destinationSpace) {
        setActiveSpace(destinationSpace);
      }
      registerExploration(data.exploration, data.nodes, data.components);

      const wf = data.exploration.workflowMode;
      addChatMessage({
        id: `msg_${Math.random().toString(36).slice(2, 9)}`,
        role: "assistant",
        content:
          data.assistantMessage ||
          (wf === "edit-component"
            ? `Generated 3 refined directions for **${activeComponent?.name ?? "your component"}**. Approve one to update it everywhere.`
            : wf === "build-page"
              ? `Generated 3 variations for **${activePage?.name ?? "your page"}**. Approving one automatically saves it as a reusable Component and places it live on your page.`
              : "Generated 3 reusable component variations. Approve one to add it to your Components Library."),
        createdAt: new Date().toISOString(),
        explorationId: data.exploration.id,
        provider: data.provider || providerBadge.label,
      });

      showToast(
        wf === "build-page"
          ? "3 variations ready — approve one to save & add to page"
          : "3 component variations ready to approve"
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
  };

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

      {/* 3 Explicit Studio Workflow Actions: Build Component | Edit Component | Build Page */}
      <div className="px-3 py-2 border-b border-slate-900/10 bg-[#FAFBFD] space-y-1.5">
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#EFF1F5] border border-slate-900/[0.08]">
          <button
            type="button"
            onClick={() => handleSelectWorkflow("build-component")}
            className={`flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md text-[10.5px] font-semibold transition-all cursor-pointer ${
              activeWorkflow === "build-component"
                ? "bg-white text-purple-700 shadow-xs ring-1 ring-purple-500/25"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Component className="w-3 h-3 shrink-0" />
            <span className="truncate">Build Cmp</span>
          </button>

          <button
            type="button"
            disabled={!activeComponent}
            onClick={() => handleSelectWorkflow("edit-component")}
            title={
              activeComponent
                ? `Iterate on "${activeComponent.name}"`
                : "Create or select a component first to edit it"
            }
            className={`flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md text-[10.5px] font-semibold transition-all ${
              !activeComponent
                ? "text-slate-400 cursor-not-allowed"
                : activeWorkflow === "edit-component"
                  ? "bg-white text-purple-700 shadow-xs ring-1 ring-purple-500/25 cursor-pointer"
                  : "text-slate-600 hover:text-slate-900 cursor-pointer"
            }`}
          >
            <Pencil className="w-3 h-3 shrink-0" />
            <span className="truncate">Edit Cmp</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectWorkflow("build-page")}
            className={`flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md text-[10.5px] font-semibold transition-all cursor-pointer ${
              activeWorkflow === "build-page"
                ? "bg-white text-indigo-700 shadow-xs ring-1 ring-indigo-500/25"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FileText className="w-3 h-3 shrink-0" />
            <span className="truncate">Build Page</span>
          </button>
        </div>

        {/* Crystal-clear single-line explanation of what approving will do */}
        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
          <span className="truncate">
            {activeWorkflow === "build-component" && (
              <>
                Creates a new reusable <strong className="text-purple-700">Component</strong>
              </>
            )}
            {activeWorkflow === "edit-component" && (
              <>
                Refines <strong className="text-purple-700">{activeComponent?.name}</strong> live everywhere
              </>
            )}
            {activeWorkflow === "build-page" && (
              <>
                Saves Component &amp; adds to <strong className="text-indigo-700">{activePage?.name}</strong>
              </>
            )}
          </span>
          <span className="font-mono text-[9.5px] text-slate-400 shrink-0 tabular-nums">
            <Layers className="inline w-2.5 h-2.5 mr-0.5" />
            {colorCount}c · {typeCount}t
          </span>
        </div>
      </div>

      {/* Scrollable Message Feed */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-3 py-3 space-y-3 min-h-0 bg-white"
      >
        {doc.chatHistory.length === 0 ? (
          <div className="rounded-xl bg-[#F7F8FA] border border-slate-900/10 p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-[#111827] text-[12px] font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-purple-600" />
              <span>Component-First AI Studio</span>
            </div>
            <p className="text-[11px] leading-relaxed text-[#4B5563]">
              Describe anything you want to build—no need to say &ldquo;component&rdquo;.
              Every approved option automatically becomes a reusable{" "}
              <span className="text-[#111827] font-semibold">Component</span> in your library.
              Ask any question to converse without changing the canvas.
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
                    ? "bg-[#4F46E5] text-white font-medium shadow-xs"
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
                              setActiveSpace(isPageExp ? "pages" : "components");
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
            <Sparkles className="w-3.5 h-3.5 text-[#4F46E5] animate-pulse shrink-0 mt-0.5" />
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
                void handleSend(chip);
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
        <div className="relative rounded-xl bg-[#F7F8FA] border border-slate-900/12 focus-within:border-[#4F46E5] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#4F46E5]/15 transition-all">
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
                : activeWorkflow === "edit-component" && activeComponent
                  ? `Refine "${activeComponent.name}" or ask a question…`
                  : activeWorkflow === "build-page"
                    ? `Describe what to add to ${activePage?.name ?? "Page"}…`
                    : "Describe anything to build (e.g. 'testimonial grid', 'pricing card')…"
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
                activeWorkflow === "build-page" || askOnly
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
