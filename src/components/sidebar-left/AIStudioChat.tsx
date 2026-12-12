"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Check,
  Layers,
  RotateCcw,
  Settings2,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import type { AIExplorationResult } from "@/lib/ai-variations";

const STARTER_PROMPTS = [
  "3-tier pricing section",
  "Editorial hero redesign",
  "Testimonial Bento grid",
  "SaaS feature showcase",
  "Newsletter CTA banner",
];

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

export function AIStudioChat() {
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
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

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

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [doc.chatHistory.length, isAiGenerating]);

  const handleSend = async (overridePrompt?: string) => {
    const promptText = (overridePrompt ?? input).trim();
    if (!promptText || isAiGenerating) return;

    setInput("");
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
          context: {
            space: activeSpace,
            pageId: activePage?.id ?? activePageId,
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

      const data = (await res.json()) as AIExplorationResult;

      if (data.exploration && data.nodes) {
        if (activeSpace !== "pages") {
          setActiveSpace("pages");
        }
        registerExploration(data.exploration, data.nodes, data.components);
      }

      addChatMessage({
        id: `msg_${Math.random().toString(36).slice(2, 9)}`,
        role: "assistant",
        content:
          data.assistantMessage ||
          "Generated 3 token-bound Auto Layout variations for side-by-side comparison.",
        createdAt: new Date().toISOString(),
        explorationId: data.exploration?.id,
        provider: data.provider || providerBadge.label,
      });

      showToast("Generated 3 variations on canvas");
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

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#12141a] text-[#f2f4f8]">
      {/* Provider Status Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/[0.08]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
              providerBadge.isExternal
                ? "bg-[#5e72ff]/15 text-[#9aa8ff] border-[#5e72ff]/35"
                : "bg-[#181b23] text-[#c7cdd9] border-white/[0.08]"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isAiGenerating
                  ? "bg-[#f59e0b] animate-pulse"
                  : providerBadge.isExternal
                    ? "bg-[#5e72ff]"
                    : "bg-[#22c55e]"
              }`}
            />
            {providerBadge.label}
          </span>
          <span className="text-[10px] text-[#666e7e] font-mono uppercase tracking-wider truncate">
            3× Variations
          </span>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen("aiSettingsOpen", true)}
          title="AI Provider Settings (BYOK)"
          className="p-1.5 rounded-md text-[#9aa2b1] hover:text-[#f2f4f8] hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <Settings2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Context Strip: @Selection + Active Design System */}
      <div className="px-3 py-2 border-b border-white/[0.08] bg-[#0e1015]/60 flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#5e72ff]/15 border border-[#5e72ff]/30 text-[#9aa8ff] text-[11px] font-medium truncate max-w-full">
            <span className="opacity-75">@</span>
            <span className="truncate">{contextLabel}</span>
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] text-[#848c9d] tabular-nums">
          <Layers className="w-3 h-3 text-[#666e7e] shrink-0" />
          <span>
            {colorCount} colors · {typeCount} type · {componentCount} components
          </span>
        </div>
      </div>

      {/* Scrollable Message Feed */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-3 py-3 space-y-3 min-h-0"
      >
        {doc.chatHistory.length === 0 ? (
          <div className="rounded-xl bg-[#181b23]/70 border border-white/[0.08] p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-[#f2f4f8] text-[12px] font-medium">
              <Sparkles className="w-3.5 h-3.5 text-[#5e72ff]" />
              <span>Atelier AI Studio</span>
            </div>
            <p className="text-[11px] leading-relaxed text-[#9aa2b1]">
              Describe any section or component. Every prompt generates{" "}
              <span className="text-[#f2f4f8] font-medium">
                3 side-by-side variations
              </span>{" "}
              strictly in Flexbox/Grid Auto Layout and bound to your live design
              tokens.
            </p>
          </div>
        ) : null}

        {doc.chatHistory.map((msg) => {
          const isUser = msg.role === "user";
          const activeExp = msg.explorationId
            ? doc.explorations.find((e) => e.id === msg.explorationId)
            : undefined;

          return (
            <div
              key={msg.id}
              className={`flex flex-col gap-1.5 ${isUser ? "items-end" : "items-start"}`}
            >
              {!isUser && (
                <div className="flex items-center gap-1.5 px-0.5">
                  <Sparkles className="w-3 h-3 text-[#5e72ff]" />
                  <span className="text-[10px] font-medium text-[#9aa2b1]">
                    Atelier AI
                  </span>
                  {msg.provider && (
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/[0.05] text-[#848c9d]">
                      {msg.provider}
                    </span>
                  )}
                </div>
              )}

              <div
                className={`rounded-xl px-3 py-2.5 text-[12px] leading-relaxed max-w-[95%] ${
                  isUser
                    ? "bg-[#5e72ff] text-white font-medium"
                    : "bg-[#181b23] border border-white/[0.08] text-[#dce1ec]"
                }`}
              >
                <p className="whitespace-pre-wrap break-words">
                  {msg.content.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
                    part.startsWith("**") && part.endsWith("**") ? (
                      <strong key={i} className="font-semibold text-white">
                        {part.slice(2, -2)}
                      </strong>
                    ) : (
                      <React.Fragment key={i}>{part}</React.Fragment>
                    )
                  )}
                </p>

                {/* Attached Exploration Action Card */}
                {msg.explorationId && (
                  <div className="mt-2.5 pt-2.5 border-t border-white/[0.08]">
                    {activeExp ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSpace("pages");
                              if (activeExp.options[0]) {
                                setSelectedNodeIds([activeExp.options[0].rootNodeId]);
                              }
                              showToast("Focused 3 AI variations on canvas");
                            }}
                            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#8b9bff] hover:text-white transition-colors cursor-pointer"
                          >
                            <Wand2 className="w-3 h-3" />
                            View 3 Variations
                          </button>
                          <button
                            type="button"
                            onClick={() => revertExploration(activeExp.id)}
                            className="inline-flex items-center gap-1 text-[11px] text-[#9aa2b1] hover:text-[#ef4444] transition-colors cursor-pointer"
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
                              onClick={() => pickExplorationWinner(activeExp.id, opt.id)}
                              title={`Commit ${opt.label}`}
                              className="px-2 py-1 rounded-md bg-white/[0.04] hover:bg-[#5e72ff]/20 border border-white/[0.08] hover:border-[#5e72ff]/40 text-[10px] font-medium text-[#d3d8e3] hover:text-white transition-colors cursor-pointer truncate"
                            >
                              Pick {["A", "B", "C"][i] ?? i + 1}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 text-[10px] text-[#22c55e]/90 font-medium">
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
          <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[#181b23] border border-[#5e72ff]/30 text-[11px] text-[#b4c0ff]">
            <span className="flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#5e72ff] animate-bounce [animation-delay:0ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#5e72ff] animate-bounce [animation-delay:120ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#5e72ff] animate-bounce [animation-delay:240ms]" />
            </span>
            <span>Art-directing 3 Auto Layout variations…</span>
          </div>
        )}
      </div>

      {/* Quick Starter Prompt Chips */}
      <div className="px-3 pt-2 pb-1.5 border-t border-white/[0.08] bg-[#101218]">
        <div className="flex flex-wrap gap-1.5">
          {STARTER_PROMPTS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={isAiGenerating}
              onClick={() => void handleSend(chip)}
              className="px-2 py-1 rounded-md bg-[#181b23] hover:bg-[#202430] border border-white/[0.08] hover:border-white/[0.16] text-[10px] text-[#b9c0ce] hover:text-white transition-colors disabled:opacity-40 cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Composer */}
      <div className="p-3 bg-[#101218]">
        <div className="relative rounded-xl bg-[#181b23] border border-white/[0.10] focus-within:border-[#5e72ff]/60 transition-colors">
          <textarea
            ref={textareaRef}
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isAiGenerating}
            placeholder="Describe a section or component to explore 3 variations…"
            className="w-full resize-none bg-transparent px-3 pt-2.5 pb-9 text-[12px] text-[#f2f4f8] placeholder-[#666e7e] focus:outline-none"
          />
          <div className="absolute bottom-2 left-2.5 right-2 flex items-center justify-between">
            <span className="text-[10px] text-[#666e7e]">
              ↵ Send · ⇧↵ New line
            </span>
            <button
              type="button"
              disabled={!input.trim() || isAiGenerating}
              onClick={() => void handleSend()}
              className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#5e72ff] hover:bg-[#4e61f0] disabled:bg-white/[0.08] disabled:text-[#666e7e] text-white transition-colors cursor-pointer"
              title="Generate 3 Variations"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
