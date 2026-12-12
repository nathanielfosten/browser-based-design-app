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
    label: "Obsidian Glass",
    value: "linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.01) 100%)",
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

function toSafeHexInput(resolved: string): string {
  const trimmed = resolved.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed.match(/^#(.)(.)(.)$/) ?? [];
    if (r && g && b) return `#${r}${r}${g}${g}${b}${b}`;
  }
  return "#5e72ff";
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
          <span className="text-[10px] font-medium uppercase tracking-wider text-[#9aa2b1]">
            {label}
          </span>
          {boundVar && (
            <span className="rounded bg-[#5e72ff]/15 px-1.5 py-0.5 font-mono text-[9px] text-[#8fa0ff]">
              TOKEN
            </span>
          )}
        </div>
      )}

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className={`group flex flex-1 items-center gap-2 rounded-md border bg-[#181b23] text-left transition-colors ${
            open
              ? "border-[#5e72ff]/70 ring-1 ring-[#5e72ff]/30"
              : "border-white/[0.08] hover:border-white/[0.16]"
          } ${compact ? "h-7 px-1.5" : "h-8 px-2"}`}
        >
          {/* Checkerboard + live color swatch */}
          <span
            className="relative h-4 w-4 shrink-0 overflow-hidden rounded-[4px] border border-white/15"
            style={{
              backgroundImage:
                "linear-gradient(45deg, #252936 25%, transparent 25%), linear-gradient(-45deg, #252936 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #252936 75%), linear-gradient(-45deg, transparent 75%, #252936 75%)",
              backgroundSize: "6px 6px",
              backgroundPosition: "0 0, 0 3px, 3px -3px, -3px 0px",
            }}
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
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#c4b5fd]">
                <Sparkles className="h-2.5 w-2.5 shrink-0" />
                Gradient
              </span>
            ) : boundVar ? (
              <span className="inline-flex max-w-full items-center gap-1 rounded bg-[#5e72ff]/14 px-1.5 py-0.5 font-mono text-[10px] text-[#a5b4fc]">
                <span className="truncate">{boundVar}</span>
              </span>
            ) : value ? (
              <span className="font-mono text-[11px] tabular-nums text-[#e5e9f2]">
                {value}
              </span>
            ) : (
              <span className="text-[11px] text-[#666e7e]">{placeholder}</span>
            )}
          </div>

          {boundToken && !compact && (
            <span className="hidden shrink-0 font-mono text-[9px] tabular-nums text-[#666e7e] sm:inline">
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
            className={`flex shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-[#181b23] text-[#666e7e] transition-colors hover:border-white/[0.16] hover:text-[#f2f4f8] ${
              compact ? "h-7 w-7" : "h-8 w-8"
            }`}
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Popover Panel */}
      {open && (
        <div className="absolute right-0 z-50 mt-1.5 w-[268px] rounded-xl border border-white/[0.12] bg-[#12141a] p-2.5 shadow-[0_18px_48px_rgba(0,0,0,0.65)]">
          {/* Header & Solid/Gradient Switch */}
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#9aa2b1]">
              <Palette className="h-3 w-3 text-[#5e72ff]" />
              <span>Color &amp; Tokens</span>
            </div>
            {allowGradient && onGradientChange && (
              <div className="flex rounded-md border border-white/[0.08] bg-[#0b0c0f] p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => {
                    setMode("solid");
                    if (gradient) onGradientChange(undefined);
                  }}
                  className={`rounded px-2 py-0.5 font-medium transition-colors ${
                    mode === "solid"
                      ? "bg-[#202430] text-[#f2f4f8]"
                      : "text-[#666e7e] hover:text-[#9aa2b1]"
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
                      ? "bg-[#202430] text-[#f2f4f8]"
                      : "text-[#666e7e] hover:text-[#9aa2b1]"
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
                <div className="mb-1.5 flex items-center justify-between text-[10px] text-[#666e7e]">
                  <span>Design System Tokens</span>
                  <span className="font-mono">{tokens.colors.length} vars</span>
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
                            ? "border-[#5e72ff] bg-[#5e72ff]/15 text-[#f2f4f8]"
                            : "border-white/[0.06] bg-[#181b23] text-[#c7cdd9] hover:border-white/[0.15] hover:bg-[#1e222d]"
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-[3px] border border-white/15"
                          style={{ background: tok.value }}
                        />
                        <span className="min-w-0 flex-1 truncate text-[10px] font-medium">
                          {tok.name}
                        </span>
                        {isSelected && (
                          <Check className="h-2.5 w-2.5 shrink-0 text-[#8fa0ff]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Raw Hex / Custom Color Controls */}
              <div className="border-t border-white/[0.08] pt-2">
                <div className="mb-1.5 flex items-center justify-between text-[10px] text-[#666e7e]">
                  <span>Raw Color Value</span>
                  {isTokenVar(value) && (
                    <button
                      type="button"
                      onClick={() => onChange(resolvedPreview)}
                      className="text-[10px] text-[#8fa0ff] hover:underline"
                    >
                      Detach token
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <label className="relative h-7 w-7 shrink-0 cursor-pointer overflow-hidden rounded-md border border-white/[0.14]">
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
                    placeholder="#6366F1 or rgba(...)"
                    onChange={(e) => setRawInput(e.target.value)}
                    onBlur={() => handleRawCommit(rawInput)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        handleRawCommit(rawInput);
                      }
                    }}
                    className="h-7 flex-1 rounded-md border border-white/[0.08] bg-[#0b0c0f] px-2 font-mono text-[11px] tabular-nums text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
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
                      className="rounded border border-white/[0.08] bg-[#181b23] px-1.5 py-0.5 text-[10px] text-[#9aa2b1] transition-colors hover:border-white/[0.16] hover:text-[#f2f4f8]"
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
                          ? "border-[#5e72ff] ring-1 ring-[#5e72ff]/40"
                          : "border-white/[0.08] hover:border-white/[0.18]"
                      }`}
                    >
                      <div
                        className="h-7 w-full"
                        style={{ background: preset.value }}
                      />
                      <div className="bg-[#181b23] px-1.5 py-1 text-[10px] font-medium text-[#c7cdd9]">
                        {preset.label}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div>
                <div className="mb-1 text-[10px] text-[#666e7e]">CSS Gradient</div>
                <textarea
                  rows={2}
                  value={gradInput}
                  onChange={(e) => setGradInput(e.target.value)}
                  onBlur={() => handleGradientCommit(gradInput)}
                  placeholder="linear-gradient(135deg, #6366F1, #A855F7)"
                  className="w-full resize-none rounded-md border border-white/[0.08] bg-[#0b0c0f] p-1.5 font-mono text-[10px] text-[#f2f4f8] outline-none focus:border-[#5e72ff]"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
