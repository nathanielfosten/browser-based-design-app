"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import type { AIProviderSettings } from "@/types/document";
import {
  DEFAULT_LMSTUDIO_BASE_URL,
  DEFAULT_MLX_BASE_URL,
  DEFAULT_MLX_MODEL_ID,
  DEFAULT_OLLAMA_BASE_URL,
  INSTALLED_QWEN_PRESETS,
  type LocalDiscoveryResult,
} from "@/lib/local-llm";

const PROVIDERS: Array<{
  id: AIProviderSettings["provider"];
  name: string;
  desc: string;
  modelPlaceholder: string;
}> = [
  {
    id: "local-qwen",
    name: "Local MLX · Qwen 4 (Apple Silicon)",
    desc: "Connects to your native Apple Metal MLX server (:8089), Ollama (:11434), or LM Studio (:1234)",
    modelPlaceholder: "qwen4-35b-a3b",
  },
  {
    id: "auto",
    name: "Auto",
    desc: "BYOK key → server env → live Local Qwen → Local Studio fallback",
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
    name: "Local Studio (Instant Offline)",
    desc: "Zero-latency built-in deterministic 3-variation engine",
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
  const [baseUrl, setBaseUrl] = useState(aiSettings.baseUrl || DEFAULT_MLX_BASE_URL);
  const [showKey, setShowKey] = useState(false);

  const [probing, setProbing] = useState(false);
  const [discovery, setDiscovery] = useState<LocalDiscoveryResult | null>(null);

  const probeLocalServers = useCallback(async (customBase?: string) => {
    setProbing(true);
    try {
      const qs = customBase ? `?baseUrl=${encodeURIComponent(customBase)}` : "";
      const res = await fetch(`/api/ai/local-models${qs}`);
      if (res.ok) {
        const data = (await res.json()) as LocalDiscoveryResult;
        setDiscovery(data);
      }
    } catch {
      // ignore
    } finally {
      setProbing(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setProvider(aiSettings.provider);
      setModel(aiSettings.model);
      setApiKey(aiSettings.apiKey);
      setBaseUrl(aiSettings.baseUrl || DEFAULT_MLX_BASE_URL);
      setShowKey(false);
      void probeLocalServers(aiSettings.baseUrl);
    }
  }, [open, aiSettings, probeLocalServers]);

  if (!open) return null;

  const activeProviderMeta = PROVIDERS.find((p) => p.id === provider) ?? PROVIDERS[0];
  const isLocalQwen = provider === "local-qwen";
  const showCloudKey =
    provider === "anthropic" || provider === "google" || provider === "openai" || provider === "auto";

  const liveModels = Array.from(
    new Set(
      (discovery?.endpoints ?? [])
        .filter((e) => e.online)
        .flatMap((e) => e.models.map((m) => ({ baseUrl: e.baseUrl, model: m, runtime: e.runtime })))
        .map((x) => `${x.baseUrl}::${x.model}::${x.runtime}`)
    )
  ).map((key) => {
    const [url, mdl, rt] = key.split("::");
    return { baseUrl: url, model: mdl, runtime: rt };
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setAiSettings({
      provider,
      model: model.trim(),
      apiKey: apiKey.trim(),
      baseUrl: baseUrl.trim() || DEFAULT_MLX_BASE_URL,
    });
    setModalOpen("aiSettingsOpen", false);
    showToast(
      isLocalQwen
        ? `Connected to Local Qwen (${model.trim() || "auto-detect"})`
        : `Saved AI provider: ${activeProviderMeta.name}`
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      onMouseDown={() => setModalOpen("aiSettingsOpen", false)}
    >
      <form
        onSubmit={handleSave}
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[520px] max-h-[90vh] flex flex-col rounded-2xl bg-[#12141a] border border-white/[0.12] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.08] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#5e72ff]/15 border border-[#5e72ff]/30 flex items-center justify-center text-[#8b9bff]">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[13px] font-semibold text-[#f2f4f8]">
                AI Studio Provider Settings
              </h2>
              <p className="text-[11px] text-[#7c8598]">
                Run your local Qwen model via Ollama / LM Studio, or bring a cloud key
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
        <div className="p-5 space-y-4 overflow-y-auto">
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
                    <div className="pr-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[12px] font-medium">{p.name}</span>
                        {p.id === "local-qwen" && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-mono ${
                              discovery?.best
                                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                                : "bg-amber-500/12 text-amber-300 border border-amber-500/25"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                discovery?.best ? "bg-emerald-400" : "bg-amber-400"
                              }`}
                            />
                            {discovery?.best ? "Online" : "Start Server"}
                          </span>
                        )}
                      </div>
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

          {/* Local Qwen Endpoint + Auto-Detection */}
          {isLocalQwen && (
            <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0e1016] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#9aa2b1]">
                  <Server className="w-3 h-3 text-[#5e72ff]" />
                  <span>Local OpenAI-Compatible Endpoint</span>
                </div>
                <button
                  type="button"
                  onClick={() => void probeLocalServers(baseUrl)}
                  disabled={probing}
                  className="inline-flex items-center gap-1 rounded-md border border-white/[0.10] bg-[#181b23] px-2 py-1 text-[10px] font-medium text-[#d4d8e4] hover:border-white/[0.2] hover:text-white cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${probing ? "animate-spin" : ""}`} />
                  {probing ? "Scanning…" : "Detect Models"}
                </button>
              </div>

              {/* Base URL Input + Quick Runtime Presets */}
              <div className="space-y-1.5">
                <input
                  type="text"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="http://127.0.0.1:8089/v1"
                  className="w-full px-3 py-2 rounded-lg bg-[#0b0c0f] border border-white/[0.10] focus:border-[#5e72ff]/60 text-[12px] font-mono text-[#f2f4f8] placeholder-[#666e7e] focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setBaseUrl(DEFAULT_MLX_BASE_URL);
                      setModel(DEFAULT_MLX_MODEL_ID);
                    }}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[10px] cursor-pointer transition-colors ${
                      baseUrl.includes("8089")
                        ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                        : "border-white/[0.08] bg-[#181b23] text-[#9aa2b1] hover:text-white"
                    }`}
                  >
                    Apple MLX (:8089)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBaseUrl(DEFAULT_OLLAMA_BASE_URL);
                      setModel("qwen3.6:latest");
                    }}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[10px] cursor-pointer transition-colors ${
                      baseUrl.includes("11434")
                        ? "border-[#5e72ff]/50 bg-[#5e72ff]/15 text-[#b4c0ff]"
                        : "border-white/[0.08] bg-[#181b23] text-[#9aa2b1] hover:text-white"
                    }`}
                  >
                    Ollama (:11434)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBaseUrl(DEFAULT_LMSTUDIO_BASE_URL);
                      setModel("lmstudio-community/Qwen3-Coder-Next-MLX-4bit");
                    }}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[10px] cursor-pointer transition-colors ${
                      baseUrl.includes("1234")
                        ? "border-[#5e72ff]/50 bg-[#5e72ff]/15 text-[#b4c0ff]"
                        : "border-white/[0.08] bg-[#181b23] text-[#9aa2b1] hover:text-white"
                    }`}
                  >
                    LM Studio (:1234)
                  </button>
                </div>
              </div>

              {/* Detected Live Models or Installed Qwen Presets */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-medium text-[#848c9d]">
                  {liveModels.length > 0
                    ? "Detected live models on this Mac:"
                    : "Your installed local Qwen presets (click to select):"}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {liveModels.length > 0
                    ? liveModels.map((item) => (
                        <button
                          key={`${item.baseUrl}-${item.model}`}
                          type="button"
                          onClick={() => {
                            setBaseUrl(item.baseUrl);
                            setModel(item.model);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10px] cursor-pointer transition-colors ${
                            model === item.model
                              ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                              : "border-white/[0.08] bg-[#181b23] text-[#c7cdd9] hover:border-white/[0.2]"
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          <span>{item.model}</span>
                        </button>
                      ))
                    : INSTALLED_QWEN_PRESETS.map((preset) => (
                        <button
                          key={preset.model}
                          type="button"
                          onClick={() => {
                            setBaseUrl(preset.baseUrl);
                            setModel(preset.model);
                          }}
                          className={`rounded-md border px-2 py-1 font-mono text-[10px] cursor-pointer transition-colors ${
                            model === preset.model
                              ? "border-[#5e72ff]/50 bg-[#5e72ff]/15 text-[#c7d0ff]"
                              : "border-white/[0.08] bg-[#181b23] text-[#9aa2b1] hover:text-white"
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                </div>
              </div>
            </div>
          )}

          {/* Model Override */}
          {provider !== "local" && (
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#9aa2b1]">
                <Cpu className="w-3 h-3" />
                <span>{isLocalQwen ? "Qwen Model ID" : "Model Override (Optional)"}</span>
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

          {/* API Key Input (cloud providers) */}
          {showCloudKey && (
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
              Local Qwen requests stay 100% on your Mac via{" "}
              <code className="font-mono text-[#c7cdd9]">127.0.0.1</code>. If Ollama or
              LM Studio isn&apos;t running yet, Atelier gracefully falls back to the built-in
              Local Studio Engine.
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-white/[0.08] bg-[#0e1015] flex items-center justify-end gap-2 shrink-0">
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
