"use client";

import React, { useEffect, useState } from "react";
import { Cpu, Eye, EyeOff, KeyRound, ShieldCheck, Sparkles, X } from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import type { AIProviderSettings } from "@/types/document";

const PROVIDERS: Array<{
  id: AIProviderSettings["provider"];
  name: string;
  desc: string;
  modelPlaceholder: string;
}> = [
  {
    id: "auto",
    name: "Auto",
    desc: "BYOK key → server env → Local Studio fallback",
    modelPlaceholder: "Auto-selected by provider",
  },
  {
    id: "anthropic",
    name: "Anthropic Claude",
    desc: "Claude 3.5 Sonnet art-directed JSON blueprints",
    modelPlaceholder: "claude-3-5-sonnet-latest",
  },
  {
    id: "google",
    name: "Google Gemini",
    desc: "Gemini 2.5 Flash fast structured layout synthesis",
    modelPlaceholder: "gemini-2.5-flash",
  },
  {
    id: "openai",
    name: "OpenAI",
    desc: "GPT-4o Mini / GPT-4o structured variations",
    modelPlaceholder: "gpt-4o-mini",
  },
  {
    id: "local",
    name: "Local Studio",
    desc: "Zero-latency offline deterministic 3-variation engine",
    modelPlaceholder: "Built-in Studio Engine",
  },
];

export function AISettingsModal() {
  const open = useStudioStore((s) => s.aiSettingsOpen);
  const aiSettings = useStudioStore((s) => s.aiSettings);
  const setAiSettings = useStudioStore((s) => s.setAiSettings);
  const setModalOpen = useStudioStore((s) => s.setModalOpen);
  const showToast = useStudioStore((s) => s.showToast);

  const [provider, setProvider] = useState<AIProviderSettings["provider"]>(aiSettings.provider);
  const [model, setModel] = useState(aiSettings.model);
  const [apiKey, setApiKey] = useState(aiSettings.apiKey);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (open) {
      setProvider(aiSettings.provider);
      setModel(aiSettings.model);
      setApiKey(aiSettings.apiKey);
      setShowKey(false);
    }
  }, [open, aiSettings]);

  if (!open) return null;

  const activeProviderMeta = PROVIDERS.find((p) => p.id === provider) ?? PROVIDERS[0];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setAiSettings({
      provider,
      model: model.trim(),
      apiKey: apiKey.trim(),
    });
    setModalOpen("aiSettingsOpen", false);
    showToast(`Saved AI provider: ${activeProviderMeta.name}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      onMouseDown={() => setModalOpen("aiSettingsOpen", false)}
    >
      <form
        onSubmit={handleSave}
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[480px] rounded-2xl bg-[#12141a] border border-white/[0.12] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#5e72ff]/15 border border-[#5e72ff]/30 flex items-center justify-center text-[#8b9bff]">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[13px] font-semibold text-[#f2f4f8]">
                AI Studio Provider Settings
              </h2>
              <p className="text-[11px] text-[#7c8598]">
                Bring your own key or run locally with zero configuration
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen("aiSettingsOpen", false)}
            className="p-1.5 rounded-lg text-[#9aa2b1] hover:text-white hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Provider Selector */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-semibold uppercase tracking-wider text-[#9aa2b1]">
              Provider
            </label>
            <div className="grid grid-cols-1 gap-1.5">
              {PROVIDERS.map((p) => {
                const selected = provider === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setProvider(p.id)}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      selected
                        ? "bg-[#5e72ff]/15 border-[#5e72ff]/50 text-white"
                        : "bg-[#181b23]/70 border-white/[0.07] text-[#c7cdd9] hover:border-white/[0.14]"
                    }`}
                  >
                    <div>
                      <div className="text-[12px] font-medium">{p.name}</div>
                      <div className="text-[10px] text-[#848c9d]">{p.desc}</div>
                    </div>
                    <span
                      className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                        selected ? "border-[#5e72ff] bg-[#5e72ff]" : "border-white/[0.2]"
                      }`}
                    >
                      {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Model Override */}
          {provider !== "local" && (
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#9aa2b1]">
                <Cpu className="w-3 h-3" />
                <span>Model Override (Optional)</span>
              </label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={activeProviderMeta.modelPlaceholder}
                className="w-full px-3 py-2 rounded-lg bg-[#0b0c0f] border border-white/[0.10] focus:border-[#5e72ff]/60 text-[12px] font-mono text-[#f2f4f8] placeholder-[#666e7e] focus:outline-none"
              />
            </div>
          )}

          {/* API Key Input */}
          {provider !== "local" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#9aa2b1]">
                  <KeyRound className="w-3 h-3" />
                  <span>API Key (BYOK)</span>
                </label>
                {apiKey && (
                  <button
                    type="button"
                    onClick={() => setApiKey("")}
                    className="text-[10px] text-[#9aa2b1] hover:text-[#ef4444] cursor-pointer"
                  >
                    Clear key
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type={showKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="sk-ant-… / AIza… / sk-…"
                  autoComplete="off"
                  className="w-full pl-3 pr-9 py-2 rounded-lg bg-[#0b0c0f] border border-white/[0.10] focus:border-[#5e72ff]/60 text-[12px] font-mono text-[#f2f4f8] placeholder-[#666e7e] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7c8598] hover:text-white cursor-pointer"
                >
                  {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          )}

          {/* Local privacy guarantee */}
          <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-[#181b23]/60 border border-white/[0.06] text-[11px] text-[#8b93a5]">
            <ShieldCheck className="w-4 h-4 text-[#22c55e] shrink-0 mt-0.5" />
            <span>
              Your API key is stored only in your browser&apos;s{" "}
              <code className="font-mono text-[#c7cdd9]">localStorage</code> and
              sent exclusively to <code className="font-mono text-[#c7cdd9]">/api/ai/chat</code>.
              If blank or offline, Atelier seamlessly uses the Local Studio Engine.
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-white/[0.08] bg-[#0e1015] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setModalOpen("aiSettingsOpen", false)}
            className="px-3 py-1.5 rounded-lg bg-[#181b23] hover:bg-[#202430] border border-white/[0.08] text-[11px] font-medium text-[#c7cdd9] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-lg bg-[#5e72ff] hover:bg-[#4e61f0] text-[11px] font-medium text-white shadow-sm cursor-pointer"
          >
            Save Settings
          </button>
        </div>
      </form>
    </div>
  );
}
