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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 backdrop-blur-xs p-4"
      onMouseDown={() => setModalOpen("aiSettingsOpen", false)}
    >
      <form
        onSubmit={handleSave}
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[520px] max-h-[90vh] flex flex-col rounded-2xl bg-white border border-slate-900/12 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-white border-b border-slate-900/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-200/80 flex items-center justify-center text-indigo-600">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[13px] font-semibold text-slate-900">
                AI Studio Provider Settings
              </h2>
              <p className="text-[11px] text-slate-500">
                Run your local Qwen model via Apple MLX, Ollama, or LM Studio, or bring a cloud key
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen("aiSettingsOpen", false)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-[#F3F4F7] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto bg-white">
          {/* Provider Selector */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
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
                        ? "bg-indigo-50/75 border-indigo-500/45 text-slate-900 ring-1 ring-indigo-500/15"
                        : "bg-white border-slate-900/10 text-slate-800 hover:bg-[#F3F4F7]/65 hover:border-slate-900/18"
                    }`}
                  >
                    <div className="pr-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[12px] font-medium text-slate-900">{p.name}</span>
                        {p.id === "local-qwen" && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-mono border ${
                              discovery?.best
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-amber-50 text-amber-700 border-amber-200"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                discovery?.best ? "bg-emerald-500" : "bg-amber-500"
                              }`}
                            />
                            {discovery?.best ? "Online" : "Start Server"}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500">{p.desc}</div>
                    </div>
                    <span
                      className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                        selected ? "border-indigo-600 bg-indigo-600" : "border-slate-300 bg-white"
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
            <div className="space-y-3 rounded-xl border border-slate-900/10 bg-[#F3F4F7] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                  <Server className="w-3 h-3 text-indigo-600" />
                  <span>Local OpenAI-Compatible Endpoint</span>
                </div>
                <button
                  type="button"
                  onClick={() => void probeLocalServers(baseUrl)}
                  disabled={probing}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-900/12 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 hover:border-slate-900/22 hover:text-slate-900 shadow-2xs cursor-pointer disabled:opacity-50 transition-colors"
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
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-900/12 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 text-[12px] font-mono text-slate-900 placeholder-slate-400 focus:outline-none"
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
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 font-medium"
                        : "border-slate-900/10 bg-white text-slate-600 hover:text-slate-900 hover:border-slate-900/20"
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
                        ? "border-indigo-200 bg-indigo-50 text-indigo-700 font-medium"
                        : "border-slate-900/10 bg-white text-slate-600 hover:text-slate-900 hover:border-slate-900/20"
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
                        ? "border-indigo-200 bg-indigo-50 text-indigo-700 font-medium"
                        : "border-slate-900/10 bg-white text-slate-600 hover:text-slate-900 hover:border-slate-900/20"
                    }`}
                  >
                    LM Studio (:1234)
                  </button>
                </div>
              </div>

              {/* Detected Live Models or Installed Qwen Presets */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-medium text-slate-500">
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
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700 font-medium"
                              : "border-slate-900/10 bg-white text-slate-700 hover:border-slate-900/20 hover:text-slate-900"
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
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
                              ? "border-indigo-200 bg-indigo-50 text-indigo-700 font-medium"
                              : "border-slate-900/10 bg-white text-slate-600 hover:text-slate-900 hover:border-slate-900/20"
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
              <label className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <Cpu className="w-3 h-3" />
                <span>{isLocalQwen ? "Qwen Model ID" : "Model Override (Optional)"}</span>
              </label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={activeProviderMeta.modelPlaceholder}
                className="w-full px-3 py-2 rounded-lg bg-[#F3F4F7] focus:bg-white border border-slate-900/10 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 text-[12px] font-mono text-slate-900 placeholder-slate-400 focus:outline-none"
              />
            </div>
          )}

          {/* API Key Input (cloud providers) */}
          {showCloudKey && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  <KeyRound className="w-3 h-3" />
                  <span>API Key (BYOK)</span>
                </label>
                {apiKey && (
                  <button
                    type="button"
                    onClick={() => setApiKey("")}
                    className="text-[10px] text-slate-500 hover:text-red-600 cursor-pointer"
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
                  className="w-full pl-3 pr-9 py-2 rounded-lg bg-[#F3F4F7] focus:bg-white border border-slate-900/10 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 text-[12px] font-mono text-slate-900 placeholder-slate-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          )}

          {/* Local privacy guarantee */}
          <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-[11px] text-slate-600">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              Local Qwen requests stay 100% on your Mac via{" "}
              <code className="font-mono text-[10.5px] px-1 py-0.5 rounded bg-white border border-emerald-200 text-slate-800">
                127.0.0.1
              </code>
              . If Apple MLX, Ollama, or LM Studio isn&apos;t running yet, the studio gracefully falls
              back to the built-in Local Studio Engine.
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-900/10 bg-[#F3F4F7] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setModalOpen("aiSettingsOpen", false)}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-900/12 text-[11px] font-medium text-slate-700 shadow-2xs cursor-pointer transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-[11px] font-medium text-white shadow-xs cursor-pointer transition-colors"
          >
            Save Settings
          </button>
        </div>
      </form>
    </div>
  );
}
