"use client";

import React, { useEffect, useState } from "react";
import { Drawer } from "vaul";
import { PanelBottomOpen, X } from "lucide-react";
import type { VaulDrawerSpec } from "@/types/document";

export interface VaulDrawerWidgetProps {
  spec: VaulDrawerSpec;
  children: React.ReactNode;
  /** When true (Edit view), also keeps an inline stage preview of the drawer sheet so pins can annotate children */
  showInlineSheetPreview?: boolean;
}

/**
 * Approved Vaul (`vaul`) physics-driven interactive Drawer runtime.
 * Renders an interactive trigger button that opens a real draggable Vaul Drawer sheet
 * containing the node's live Auto Layout children.
 */
export const VaulDrawerWidget: React.FC<VaulDrawerWidgetProps> = ({
  spec,
  children,
  showInlineSheetPreview = false,
}) => {
  const [open, setOpen] = useState(Boolean(spec.defaultOpen));

  useEffect(() => {
    setOpen(Boolean(spec.defaultOpen));
  }, [spec.defaultOpen]);

  const direction = spec.direction ?? "bottom";
  const isSide = direction === "right" || direction === "left";

  const contentPosClass =
    direction === "right"
      ? "fixed inset-y-0 right-0 z-[120] flex h-full w-full max-w-[440px] flex-col rounded-l-2xl border-l border-slate-900/12 bg-white shadow-2xl outline-none"
      : direction === "left"
        ? "fixed inset-y-0 left-0 z-[120] flex h-full w-full max-w-[440px] flex-col rounded-r-2xl border-r border-slate-900/12 bg-white shadow-2xl outline-none"
        : "fixed inset-x-0 bottom-0 z-[120] mx-auto flex max-h-[82vh] w-full max-w-[640px] flex-col rounded-t-2xl border-t border-x border-slate-900/12 bg-white shadow-2xl outline-none";

  return (
    <div
      data-studio-widget="vaul-drawer"
      className="relative z-[1] flex w-full flex-col gap-3"
    >
      <Drawer.Root
        open={open}
        onOpenChange={setOpen}
        direction={direction}
        dismissible={spec.dismissible !== false}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <Drawer.Trigger asChild>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(true);
              }}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--color-accent,#4F46E5)] px-4 py-2.5 text-[13px] font-semibold text-white shadow-[0_6px_18px_rgba(79,70,229,0.28)] transition-all hover:opacity-95 active:scale-[0.98]"
            >
              <PanelBottomOpen className="h-4 w-4" />
              {spec.triggerLabel || "Open Drawer"}
            </button>
          </Drawer.Trigger>
          <span className="rounded-md border border-slate-900/10 bg-slate-900/[0.04] px-2 py-0.5 font-mono text-[10px] font-medium text-slate-500">
            vaul · {direction}
          </span>
        </div>

        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-[115] bg-slate-950/45 backdrop-blur-[2px]" />
          <Drawer.Content className={contentPosClass}>
            {spec.showHandle !== false && !isSide && (
              <div className="mx-auto mt-3 mb-1 h-1.5 w-12 shrink-0 rounded-full bg-slate-300" />
            )}
            <div className="flex items-start justify-between gap-3 border-b border-slate-900/8 px-5 py-4">
              <div className="min-w-0">
                <Drawer.Title className="text-[15px] font-semibold text-slate-900">
                  {spec.title || "Interactive Drawer"}
                </Drawer.Title>
                {spec.description && (
                  <Drawer.Description className="mt-0.5 text-[12px] text-slate-500">
                    {spec.description}
                  </Drawer.Description>
                )}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="studio-doc-root flex-1 overflow-y-auto p-5">
              <div className="flex flex-col gap-3">{children}</div>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      {/* Inline editable sheet surface in Edit mode so designers can inspect & pin annotations */}
      {showInlineSheetPreview && (
        <div className="rounded-xl border border-dashed border-slate-900/15 bg-white/95 p-4 shadow-xs">
          <div className="mb-2.5 flex items-center justify-between border-b border-slate-900/8 pb-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Drawer Sheet Content ({direction})
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(true);
              }}
              className="cursor-pointer rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              Preview Live Drawer
            </button>
          </div>
          <div className="flex flex-col gap-3">{children}</div>
        </div>
      )}
    </div>
  );
};
