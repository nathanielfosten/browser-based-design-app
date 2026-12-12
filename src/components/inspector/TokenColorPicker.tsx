"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Palette, Sparkles, X } from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import {
  extractCssVarName,
  isTokenVar,
  resolveTokenDisplayValue,
} from "@/lib/css-compiler";

export interface TokenColorPickerProps {
  label?: string;
  value?: string;
  gradient?: string;
  onChange: (value: string | undefined) => void;
  onGradientChange?: (gradient: string | undefined) => void;
  allowGradient?: boolean;
  allowClear?: boolean;
  placeholder?: string;
  compact?: boolean;
}

const STUDIO_GRADIENT_PRESETS: Array<{ label: string; value: string }> = [
  {
    label: "Indigo Aura",
    value: "linear-gradient(135deg, #6366F1 0%, #8B5CF6 55%, #EC4899 100%)",
  },
  {
    label: "Porcelain Glass",
    value: "linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(241,245,249,0.72) 100%)",
  },
  {
    label: "Emerald Pulse",
    value: "linear-gradient(135deg, #059669 0%, #10B981 50%, #34D399 100%)",
  },
  {
    label: "Midnight Depth",
    value: "radial-gradient(circle at 20% 0%, rgba(94,114,255,0.22), #0B0C10 68%)",
  },
];

const CHECKERBOARD_STYLE: React.CSSProperties = {
  backgroundColor: "#ffffff",
  backgroundImage:
    "linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)",
  backgroundSize: "6px 6px",
  backgroundPosition: "0 0, 0 3px, 3px -3px, -3px 0px",
};

function toSafeHexInput(resolved: string): string {
  const trimmed = resolved.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed.match(/^#(.)(.)(.)$/) ?? [];
    if (r && g && b) return `#${r}${r}${g}${g}${b}${b}`;
  }
  return "#4f46e5";
}

export function TokenColorPicker({
  label,
  value,
  gradient,
  onChange,
  onGradientChange,
  allowGradient = false,
  allowClear = true,
  placeholder = "None",
  compact = false,
}: TokenColorPickerProps) {
  const tokens = useStudioStore((s) => s.doc.tokens);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"solid" | "gradient">(gradient ? "gradient" : "solid");
  const [rawInput, setRawInput] = useState(value ?? "");
  const [gradInput, setGradInput] = useState(gradient ?? "");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setRawInput(value ?? "");
  }, [value]);

  useEffect(() => {
    setGradInput(gradient ?? "");
    if (gradient) setMode("gradient");
  }, [gradient]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const boundVar = useMemo(() => extractCssVarName(value), [value]);
  const boundToken = useMemo(
    () => (boundVar ? tokens.colors.find((c) => c.cssVar === boundVar) : undefined),
    [boundVar, tokens.colors]
  );

  const resolvedPreview = useMemo(() => {
    if (gradient) return gradient;
    if (!value) return "transparent";
    return resolveTokenDisplayValue(value, tokens);
  }, [gradient, value, tokens]);

  const safeHex = useMemo(() => toSafeHexInput(resolvedPreview), [resolvedPreview]);

  const handleSelectToken = (cssVar: string) => {
    if (onGradientChange && gradient) {
      onGradientChange(undefined);
    }
    setMode("solid");
    onChange(`var(${cssVar})`);
  };

  const handleRawCommit = (next: string) => {
    const trimmed = next.trim();
    if (onGradientChange && gradient) {
      onGradientChange(undefined);
    }
    if (!trimmed) {
      onChange(undefined);
    } else {
      onChange(trimmed);
    }
  };

  const handleGradientCommit = (next: string) => {
    const trimmed = next.trim();
    if (!onGradientChange) return;
    onGradientChange(trimmed || undefined);
  };

  const isTransparent = !gradient && (!value || value === "transparent");

  return (
    <div ref={containerRef} className="relative">
      {label && (
        <div className="mb-1 flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            {label}
          </span>
          {boundVar && (
            <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-indigo-700">
              TOKEN
            </span>
          )}
        </div>
      )}

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className={`group flex flex-1 items-center gap-2 rounded-md border bg-[#F4F5F8] text-left transition-colors ${
            open
              ? "border-indigo-500 bg-white ring-2 ring-indigo-500/20"
              : "border-slate-900/10 hover:border-slate-900/20 hover:bg-[#ECEEF3]"
          } ${compact ? "h-7 px-1.5" : "h-8 px-2"}`}
        >
          {/* Light Checkerboard + live color swatch */}
          <span
            className="relative h-4 w-4 shrink-0 overflow-hidden rounded-[4px] ring-1 ring-slate-900/15"
            style={CHECKERBOARD_STYLE}
          >
            <span
              className="absolute inset-0"
              style={{
                background: gradient ? gradient : isTransparent ? "transparent" : resolvedPreview,
              }}
            />
          </span>

          {/* Bound Token Pill vs Custom Value */}
          <div className="min-w-0 flex-1 truncate">
            {gradient ? (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-medium text-purple-700">
                <Sparkles className="h-2.5 w-2.5 shrink-0" />
                Gradient
              </span>
            ) : boundVar ? (
              <span className="inline-flex max-w-full items-center gap-1 rounded border border-indigo-200/80 bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-indigo-700">
                <span className="truncate">{boundVar}</span>
              </span>
            ) : value ? (
              <span className="font-mono text-[11px] tabular-nums text-slate-900">
                {value}
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">{placeholder}</span>
            )}
          </div>

          {boundToken && !compact && (
            <span className="hidden shrink-0 font-mono text-[9px] tabular-nums text-slate-500 sm:inline">
              {boundToken.value.length <= 9 ? boundToken.value : ""}
            </span>
          )}
        </button>

        {allowClear && (value || gradient) && (
          <button
            type="button"
            title="Clear color"
            onClick={() => {
              onChange(undefined);
              onGradientChange?.(undefined);
            }}
            className={`flex shrink-0 items-center justify-center rounded-md border border-slate-900/10 bg-[#F4F5F8] text-slate-500 transition-colors hover:border-slate-900/20 hover:bg-white hover:text-slate-900 ${
              compact ? "h-7 w-7" : "h-8 w-8"
            }`}
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Popover Panel */}
      {open && (
        <div className="absolute right-0 z-50 mt-1.5 w-[268px] rounded-xl border border-slate-900/12 bg-white p-2.5 text-slate-900 shadow-2xl">
          {/* Header & Solid/Gradient Switch */}
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <Palette className="h-3 w-3 text-indigo-600" />
              <span>Color &amp; Tokens</span>
            </div>
            {allowGradient && onGradientChange && (
              <div className="flex rounded-md border border-slate-900/10 bg-[#F4F5F8] p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => {
                    setMode("solid");
                    if (gradient) onGradientChange(undefined);
                  }}
                  className={`rounded px-2 py-0.5 font-medium transition-colors ${
                    mode === "solid"
                      ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-900/10"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Solid
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("gradient");
                    if (!gradient) {
                      const preset = STUDIO_GRADIENT_PRESETS[0].value;
                      setGradInput(preset);
                      onGradientChange(preset);
                    }
                  }}
                  className={`rounded px-2 py-0.5 font-medium transition-colors ${
                    mode === "gradient"
                      ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-900/10"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Gradient
                </button>
              </div>
            )}
          </div>

          {mode === "solid" ? (
            <>
              {/* Flat Design Tokens First */}
              <div className="mb-2.5">
                <div className="mb-1.5 flex items-center justify-between text-[10px] text-slate-500">
                  <span className="font-medium">Design System Tokens</span>
                  <span className="font-mono text-slate-400">{tokens.colors.length} vars</span>
                </div>
                <div className="grid max-h-[156px] grid-cols-2 gap-1 overflow-y-auto pr-0.5">
                  {tokens.colors.map((tok) => {
                    const isSelected = !gradient && boundVar === tok.cssVar;
                    return (
                      <button
                        key={tok.id}
                        type="button"
                        title={`${tok.name} (${tok.cssVar}: ${tok.value})`}
                        onClick={() => handleSelectToken(tok.cssVar)}
                        className={`flex items-center gap-1.5 rounded-md border px-1.5 py-1 text-left transition-all ${
                          isSelected
                            ? "border-indigo-300 bg-indigo-50 text-indigo-900"
                            : "border-slate-900/8 bg-[#F4F5F8] text-slate-700 hover:border-slate-900/18 hover:bg-[#EBEDF3]"
                        }`}
                      >
                        <span
                          className="relative h-3.5 w-3.5 shrink-0 overflow-hidden rounded-[3px] ring-1 ring-slate-900/15"
                          style={CHECKERBOARD_STYLE}
                        >
                          <span
                            className="absolute inset-0"
                            style={{ background: tok.value }}
                          />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[10px] font-medium">
                          {tok.name}
                        </span>
                        {isSelected && (
                          <Check className="h-2.5 w-2.5 shrink-0 text-indigo-600" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Raw Hex / Custom Color Controls */}
              <div className="border-t border-slate-900/8 pt-2">
                <div className="mb-1.5 flex items-center justify-between text-[10px] text-slate-500">
                  <span className="font-medium">Raw Color Value</span>
                  {isTokenVar(value) && (
                    <button
                      type="button"
                      onClick={() => onChange(resolvedPreview)}
                      className="text-[10px] font-medium text-indigo-600 hover:underline"
                    >
                      Detach token
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <label className="relative h-7 w-7 shrink-0 cursor-pointer overflow-hidden rounded-md ring-1 ring-slate-900/15">
                    <input
                      type="color"
                      value={safeHex}
                      onChange={(e) => {
                        setRawInput(e.target.value);
                        handleRawCommit(e.target.value);
                      }}
                      className="absolute -inset-2 h-12 w-12 cursor-pointer border-0 bg-transparent p-0"
                    />
                  </label>
                  <input
                    type="text"
                    value={rawInput}
                    placeholder="#4F46E5 or rgba(...)"
                    onChange={(e) => setRawInput(e.target.value)}
                    onBlur={() => handleRawCommit(rawInput)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        handleRawCommit(rawInput);
                      }
                    }}
                    className="h-7 flex-1 rounded-md border border-slate-900/10 bg-[#F4F5F8] px-2 font-mono text-[11px] tabular-nums text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:bg-white"
                  />
                </div>

                {/* Quick Opacity / Transparent Shortcuts */}
                <div className="mt-2 flex flex-wrap gap-1">
                  {[
                    { label: "Transparent", val: "transparent" },
                    { label: "Glass 4%", val: "rgba(255,255,255,0.04)" },
                    { label: "Glass 8%", val: "rgba(255,255,255,0.08)" },
                    { label: "Scrim 50%", val: "rgba(0,0,0,0.5)" },
                  ].map((shortcut) => (
                    <button
                      key={shortcut.label}
                      type="button"
                      onClick={() => {
                        setRawInput(shortcut.val);
                        handleRawCommit(shortcut.val);
                      }}
                      className="rounded border border-slate-900/10 bg-[#F4F5F8] px-1.5 py-0.5 text-[10px] font-medium text-slate-600 transition-colors hover:border-slate-900/20 hover:bg-[#EBEDF3] hover:text-slate-900"
                    >
                      {shortcut.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                {STUDIO_GRADIENT_PRESETS.map((preset) => {
                  const active = gradient === preset.value;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setGradInput(preset.value);
                        handleGradientCommit(preset.value);
                      }}
                      className={`group overflow-hidden rounded-lg border text-left transition-all ${
                        active
                          ? "border-indigo-500 ring-2 ring-indigo-500/25"
                          : "border-slate-900/10 hover:border-slate-900/20"
                      }`}
                    >
                      <div className="relative h-7 w-full" style={CHECKERBOARD_STYLE}>
                        <div
                          className="absolute inset-0"
                          style={{ background: preset.value }}
                        />
                      </div>
                      <div className="bg-[#F4F5F8] px-1.5 py-1 text-[10px] font-medium text-slate-700">
                        {preset.label}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div>
                <div className="mb-1 text-[10px] font-medium text-slate-500">CSS Gradient</div>
                <textarea
                  rows={2}
                  value={gradInput}
                  onChange={(e) => setGradInput(e.target.value)}
                  onBlur={() => handleGradientCommit(gradInput)}
                  placeholder="linear-gradient(135deg, #6366F1, #A855F7)"
                  className="w-full resize-none rounded-md border border-slate-900/10 bg-[#F4F5F8] p-1.5 font-mono text-[10px] text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:bg-white"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
