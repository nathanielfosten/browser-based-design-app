"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  ArrowUp,
  Check,
  Diamond,
  FileText,
  Layers,
  MessageSquare,
  RotateCcw,
  Settings2,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import type { AIExplorationResult } from "@/lib/ai-variations";

type ChatMode = "auto" | "ask" | "create";
type TargetKind = "page" | "component";

type AIChatApiResponse =
  | {
      kind: "reply";
      assistantMessage: string;
      provider?: string;
    }
  | ({
      kind?: "variations";
    } & AIExplorationResult);

export interface AIStudioChatProps {
  forcedTarget?: TargetKind | null;
  onConsumeForcedTarget?: () => void;
}

const PAGE_STARTER_PROMPTS = [
  "3-tier pricing section",
  "Editorial hero redesign",
  "Testimonial Bento grid",
  "What font is this hero using?",
  "Explain my token system",
];

const COMPONENT_STARTER_PROMPTS = [
  "Primary & ghost button component",
  "Status badge pill component",
  "KPI metric card component",
  "Modal dialog component",
];

const ASK_STARTER_PROMPTS = [
  "What font is this hero using?",
  "Explain my token system",
  "How should I improve contrast here?",
  "Why are they scrollable?",
];

function formatProviderBadge(
  provider: string,
  apiKey: string,
  model?: string
): { label: string; isExternal: boolean } {
  if (provider === "local-qwen") {
    const short =
      (model?.trim() || "qwen4-35b-a3b").split("/").pop() ?? "qwen4-35b-a3b";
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

export function AIStudioChat({
  forcedTarget,
  onConsumeForcedTarget,
}: AIStudioChatProps) {
  const doc = useStudioStore((s) => s.doc);
  const activeSpace = useStudioStore((s) => s.activeSpace);
  const activePageId = useStudioStore((s) => s.activePageId);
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
  const [mode, setMode] = useState<ChatMode>("auto");
  const [targetKind, setTargetKind] = useState<TargetKind>(() =>
    activeSpace === "components" ? "component" : "page"
  );
  const [busyLabel, setBusyLabel] = useState("Thinking…");

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const skipNextSpaceSyncRef = useRef(false);

  const activePage = doc.pages.find((p) => p.id === activePageId) ?? doc.pages[0];
  const primarySelectedId = selectedNodeIds[0] ?? null;
  const selectedNode = primarySelectedId ? doc.nodes[primarySelectedId] ?? null : null;

  const providerBadge = formatProviderBadge(
    aiSettings.provider,
    aiSettings.apiKey,
    aiSettings.model
  );

  const colorCount = doc.tokens.colors.length;
  const typeCount = doc.tokens.typography.length;
  const componentCount = Object.keys(doc.components).length;

  // Sync Target Switcher Pill automatically whenever user switches Spaces (Pages <-> Components)
  useEffect(() => {
    if (skipNextSpaceSyncRef.current) {
      skipNextSpaceSyncRef.current = false;
      return;
    }
    if (activeSpace === "components") {
      setTargetKind("component");
    } else if (activeSpace === "pages") {
      setTargetKind("page");
    }
  }, [activeSpace]);

  // Honor "+ AI Component" jump from ComponentsPanel
  useEffect(() => {
    if (!forcedTarget) return;
    setTargetKind(forcedTarget);
    if (forcedTarget === "component") {
      setMode("create");
    }
    textareaRef.current?.focus();
    onConsumeForcedTarget?.();
  }, [forcedTarget, onConsumeForcedTarget]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [doc.chatHistory.length, isAiGenerating]);

  const handleSend = async (overridePrompt?: string) => {
    const promptText = (overridePrompt ?? input).trim();
    if (!promptText || isAiGenerating) return;

    const recentHistory = doc.chatHistory
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setInput("");
    setBusyLabel(
      mode === "ask"
        ? "Answering from live studio context…"
        : mode === "create"
          ? targetKind === "component"
            ? "Art-directing 3 component variations…"
            : "Art-directing 3 Auto Layout variations…"
          : "Thinking with Atelier AI…"
    );
    setIsAiGenerating(true);

    const userMsgId = `msg_${Math.random().toString(36).slice(2, 9)}`;
    addChatMessage({
      id: userMsgId,
      role: "user",
      content: promptText,
      createdAt: new Date().toISOString(),
    });

    // Determine target container in Auto Layout flow
    let targetParentId: string | null = activePage?.rootNodeId ?? null;
    if (selectedNode) {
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
          mode,
          targetKind,
          recentHistory,
          context: {
            space: targetKind === "component" ? "components" : activeSpace,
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

      // Conversational reply branch: append message only, ZERO canvas mutations!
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

      // Design variations branch: register exploration + display side-by-side strip in its true space!
      const isComponentExp = data.exploration.targetSpace === "components";
      if (data.exploration && data.nodes) {
        const destinationSpace = isComponentExp ? "components" : "pages";
        if (activeSpace !== destinationSpace) {
          skipNextSpaceSyncRef.current = true;
          setActiveSpace(destinationSpace);
        }
        registerExploration(data.exploration, data.nodes, data.components);
      }

      addChatMessage({
        id: `msg_${Math.random().toString(36).slice(2, 9)}`,
        role: "assistant",
        content:
          data.assistantMessage ||
          (isComponentExp
            ? "Generated 3 reusable component directions in your Components workspace. Click **Save Component** (or **Save & Place on Page**) to add the winner to your Components Library."
            : "Generated 3 token-bound Auto Layout page variations for side-by-side comparison."),
        createdAt: new Date().toISOString(),
        explorationId: data.exploration?.id,
        provider: data.provider || providerBadge.label,
      });

      showToast(
        isComponentExp
          ? "Generated 3 component variations in Components"
          : "Generated 3 page variations on canvas"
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const contextLabel = selectedNode
    ? selectedNode.name
    : activeSpace === "pages"
      ? `${activePage?.name ?? "Home"} Page`
      : activeSpace === "components"
        ? "Components Library"
        : "Design System";

  const starterChips =
    mode === "ask"
      ? ASK_STARTER_PROMPTS
      : targetKind === "component"
        ? COMPONENT_STARTER_PROMPTS
        : PAGE_STARTER_PROMPTS;

  const placeholderText =
    mode === "ask"
      ? "Ask about layout, typography, contrast, or tokens…"
      : mode === "create"
        ? targetKind === "component"
          ? "Describe a reusable component to generate 3 variations…"
          : "Describe a section to generate 3 Auto Layout variations…"
        : "Ask a question or describe a section/component to build…";

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-white text-[#111827]">
      {/* Top Context Bar: Provider Pill + Settings Gear + Target Switcher */}
      <div className="px-3 py-2 border-b border-slate-900/10 space-y-2 bg-white">
        {/* Row 1: Provider Status + Settings */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border truncate ${
                providerBadge.isExternal
                  ? "bg-[#4F46E5]/[0.08] text-[#4338CA] border-[#4F46E5]/20"
                  : "bg-[#F4F5F8] text-[#374151] border-slate-900/10"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isAiGenerating
                    ? "bg-[#D97706] animate-pulse"
                    : providerBadge.isExternal
                      ? "bg-[#4F46E5]"
                      : "bg-emerald-500"
                }`}
              />
              <span className="truncate">{providerBadge.label}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen("aiSettingsOpen", true)}
            title="AI Provider Settings (BYOK / Local MLX)"
            className="p-1.5 rounded-md text-[#6B7280] hover:text-[#111827] hover:bg-[#F4F5F8] transition-colors cursor-pointer shrink-0"
          >
            <Settings2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Row 2: Target Switcher Pill (Page vs New Component) */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setTargetKind((prev) => (prev === "page" ? "component" : "page"))
            }
            title="Click to switch generation target between active Page and Reusable Components Library"
            className={`flex-1 flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-all cursor-pointer min-w-0 ${
              targetKind === "component"
                ? "bg-[#9333EA]/[0.08] hover:bg-[#9333EA]/[0.12] border-[#9333EA]/25 text-[#7E22CE]"
                : "bg-[#4F46E5]/[0.08] hover:bg-[#4F46E5]/[0.12] border-[#4F46E5]/25 text-[#4338CA]"
            }`}
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              {targetKind === "component" ? (
                <Diamond className="w-3.5 h-3.5 shrink-0 fill-[#9333EA]/20" />
              ) : (
                <FileText className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">
                {targetKind === "component"
                  ? "Target: New Component"
                  : `Target: Page (${activePage?.name ?? "Home"})`}
              </span>
            </span>
            <ArrowLeftRight className="w-3 h-3 opacity-65 shrink-0" />
          </button>
        </div>

        {/* Row 3: Active Selection + Token/Component Telemetry */}
        <div className="flex items-center justify-between gap-2 text-[10px] text-[#6B7280] tabular-nums">
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F4F5F8] border border-slate-900/[0.07] text-[#374151] font-medium truncate max-w-[54%]">
            <span className="text-[#4F46E5]">@</span>
            <span className="truncate">{contextLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1 shrink-0 text-[#6B7280]">
            <Layers className="w-3 h-3 text-[#9CA3AF]" />
            {colorCount}c · {typeCount}t · {componentCount} cmp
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
              <Sparkles className="w-3.5 h-3.5 text-[#4F46E5]" />
              <span>Atelier AI Studio</span>
            </div>
            <p className="text-[11px] leading-relaxed text-[#4B5563]">
              <strong className="font-semibold text-[#111827]">Ask questions</strong>{" "}
              about your layout, fonts, contrast, or tokens — or{" "}
              <strong className="font-semibold text-[#111827]">
                describe any section or component
              </strong>{" "}
              to generate{" "}
              <span className="text-[#4F46E5] font-medium">
                3 side-by-side variations
              </span>{" "}
              in Flexbox/Grid Auto Layout.
            </p>
          </div>
        ) : null}

        {doc.chatHistory.map((msg) => {
          const isUser = msg.role === "user";
          const activeExp = msg.explorationId
            ? doc.explorations.find((e) => e.id === msg.explorationId)
            : undefined;
          const isComponentExp = activeExp?.targetSpace === "components";

          return (
            <div
              key={msg.id}
              className={`flex flex-col gap-1 ${isUser ? "items-end" : "items-start"}`}
            >
              {!isUser && (
                <div className="flex items-center gap-1.5 px-0.5">
                  <Sparkles className="w-3 h-3 text-[#4F46E5]" />
                  <span className="text-[10px] font-medium text-[#6B7280]">
                    Atelier AI
                  </span>
                  {msg.provider && (
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#F4F5F8] border border-slate-900/[0.06] text-[#6B7280]">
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

                {/* Attached Exploration Action Card (ONLY when message created 3 variations) */}
                {msg.explorationId && (
                  <div className="mt-2.5 pt-2.5 border-t border-slate-900/10">
                    {activeExp ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const target =
                                activeExp.targetSpace === "components" ? "components" : "pages";
                              setActiveSpace(target);
                              if (activeExp.options[0]) {
                                setSelectedNodeIds([activeExp.options[0].rootNodeId]);
                              }
                              showToast(
                                target === "components"
                                  ? "Focused 3 AI component variations in Components"
                                  : "Focused 3 AI variations on Pages canvas"
                              );
                            }}
                            className={`inline-flex items-center gap-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                              isComponentExp
                                ? "text-[#9333EA] hover:text-[#7E22CE]"
                                : "text-[#4F46E5] hover:text-[#4338CA]"
                            }`}
                          >
                            <Wand2 className="w-3 h-3" />
                            {isComponentExp
                              ? "View 3 Component Options"
                              : "View 3 Variations"}
                          </button>
                          <button
                            type="button"
                            onClick={() => revertExploration(activeExp.id)}
                            className="inline-flex items-center gap-1 text-[11px] text-[#6B7280] hover:text-red-600 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Revert
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-1">
                          {activeExp.options.map((opt, i) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                pickExplorationWinner(activeExp.id, opt.id)
                              }
                              title={`Commit ${opt.label}`}
                              className={`px-2 py-1 rounded-md bg-white border border-slate-900/10 text-[10px] font-medium text-[#374151] transition-colors cursor-pointer truncate ${
                                isComponentExp
                                  ? "hover:bg-[#9333EA]/10 hover:border-[#9333EA]/35 hover:text-[#7E22CE]"
                                  : "hover:bg-[#4F46E5]/10 hover:border-[#4F46E5]/35 hover:text-[#4338CA]"
                              }`}
                            >
                              Pick {["A", "B", "C"][i] ?? i + 1}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 text-[10px] text-emerald-700 font-medium">
                        <Check className="w-3 h-3" />
                        Variation resolved
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isAiGenerating && (
          <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[#4F46E5]/[0.06] border border-[#4F46E5]/20 text-[11px] text-[#4338CA] font-medium">
            <span className="flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5] animate-bounce [animation-delay:0ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5] animate-bounce [animation-delay:120ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5] animate-bounce [animation-delay:240ms]" />
            </span>
            <span>{busyLabel}</span>
          </div>
        )}
      </div>

      {/* Quick Starter Prompt Chips */}
      <div className="px-3 pt-2 pb-1.5 border-t border-slate-900/10 bg-[#FAFBFD]">
        <div className="flex flex-wrap gap-1.5">
          {starterChips.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={isAiGenerating}
              onClick={() => void handleSend(chip)}
              className="px-2 py-1 rounded-md bg-white hover:bg-[#F4F5F8] border border-slate-900/10 hover:border-slate-900/20 text-[10px] text-[#4B5563] hover:text-[#111827] transition-colors disabled:opacity-40 cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Composer with Auto | Ask | Create Mode Switcher */}
      <div className="px-3 pt-2 pb-3 bg-[#FAFBFD] space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div
            role="radiogroup"
            aria-label="AI Chat Mode"
            className="inline-grid grid-cols-3 gap-0.5 p-0.5 rounded-lg bg-[#ECEEF4] border border-slate-900/[0.06]"
          >
            {(
              [
                { id: "auto" as const, label: "Auto", icon: Sparkles },
                { id: "ask" as const, label: "Ask", icon: MessageSquare },
                { id: "create" as const, label: "Create", icon: Wand2 },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const isActive = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  onClick={() => setMode(opt.id)}
                  className={`inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium transition-all cursor-pointer ${
                    isActive
                      ? "bg-white text-[#111827] shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.06]"
                      : "text-[#6B7280] hover:text-[#111827]"
                  }`}
                >
                  <Icon
                    className={`w-3 h-3 ${
                      isActive
                        ? opt.id === "create" && targetKind === "component"
                          ? "text-[#9333EA]"
                          : "text-[#4F46E5]"
                        : "text-[#9CA3AF]"
                    }`}
                  />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <span className="text-[10px] text-[#6B7280] truncate">
            {mode === "ask"
              ? "Q&A only"
              : mode === "create"
                ? "3× variations"
                : "Smart route"}
          </span>
        </div>

        <div className="relative rounded-xl bg-white border border-slate-900/15 focus-within:border-[#4F46E5] focus-within:ring-2 focus-within:ring-[#4F46E5]/15 transition-all shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <textarea
            ref={textareaRef}
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isAiGenerating}
            placeholder={placeholderText}
            className="w-full resize-none bg-transparent px-3 pt-2.5 pb-9 text-[12px] text-[#111827] placeholder-[#9CA3AF] focus:outline-none"
          />
          <div className="absolute bottom-2 left-2.5 right-2 flex items-center justify-between">
            <span className="text-[10px] text-[#9CA3AF]">
              ↵ Send · ⇧↵ New line
            </span>
            <button
              type="button"
              disabled={!input.trim() || isAiGenerating}
              onClick={() => void handleSend()}
              className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-white transition-colors cursor-pointer disabled:bg-slate-900/[0.08] disabled:text-[#9CA3AF] ${
                mode !== "ask" && targetKind === "component"
                  ? "bg-[#9333EA] hover:bg-[#7E22CE]"
                  : "bg-[#4F46E5] hover:bg-[#4338CA]"
              }`}
              title={
                mode === "ask"
                  ? "Send Question"
                  : mode === "create"
                    ? "Generate 3 Variations"
                    : "Send to Atelier AI"
              }
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
