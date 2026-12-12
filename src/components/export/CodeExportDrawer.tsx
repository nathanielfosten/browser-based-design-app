"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  FileCode2,
  FileJson,
  Layers,
  Loader2,
  X,
} from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import {
  buildProjectZip,
  generateReactTailwind,
  generateSemanticHtmlCss,
  generateTokensCss,
  generateW3cTokensJson,
} from "@/lib/code-exporter";

type DrawerScope = "selection" | "page" | "tokens";
type ExportFormat = "react-tw" | "html-css" | "tokens-css" | "tokens-json";

export function CodeExportDrawer() {
  const open = useStudioStore((s) => s.exportDrawerOpen);
  const doc = useStudioStore((s) => s.doc);
  const activeSpace = useStudioStore((s) => s.activeSpace);
  const activePageId = useStudioStore((s) => s.activePageId);
  const activeComponentId = useStudioStore((s) => s.activeComponentId);
  const selectedNodeIds = useStudioStore((s) => s.selectedNodeIds);

  const setModalOpen = useStudioStore((s) => s.setModalOpen);
  const showToast = useStudioStore((s) => s.showToast);

  const [scope, setScope] = useState<DrawerScope>("page");
  const [format, setFormat] = useState<ExportFormat>("react-tw");
  const [copied, setCopied] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const selectedId = selectedNodeIds[0];
  const selectedNode = selectedId ? doc.nodes[selectedId] : null;
  const activePage = doc.pages.find((p) => p.id === activePageId) ?? doc.pages[0];

  const handleScopeChange = (nextScope: DrawerScope) => {
    setScope(nextScope);
    if (nextScope === "tokens" && (format === "react-tw" || format === "html-css")) {
      setFormat("tokens-css");
    } else if (nextScope !== "tokens" && (format === "tokens-css" || format === "tokens-json")) {
      setFormat("react-tw");
    }
  };

  const handleFormatChange = (nextFmt: ExportFormat) => {
    setFormat(nextFmt);
    if (nextFmt === "tokens-css" || nextFmt === "tokens-json") {
      setScope("tokens");
    } else if (scope === "tokens") {
      setScope(selectedNode ? "selection" : "page");
    }
  };

  const code = useMemo(() => {
    if (!open) return "";
    if (format === "tokens-css") return generateTokensCss(doc);
    if (format === "tokens-json") return generateW3cTokensJson(doc);

    const exportScope =
      scope === "selection" && selectedNode
        ? "selection"
        : activeSpace === "edit-component" && activeComponentId && scope !== "selection"
          ? "component"
          : "page";

    const targetId =
      exportScope === "selection"
        ? selectedNode?.id
        : exportScope === "component"
          ? activeComponentId ?? undefined
          : activePage?.id;

    return format === "react-tw"
      ? generateReactTailwind(doc, exportScope, targetId)
      : generateSemanticHtmlCss(doc, exportScope, targetId);
  }, [open, doc, scope, format, selectedNode, activeSpace, activeComponentId, activePage]);

  const lines = useMemo(() => code.split("\n"), [code]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      showToast("Copied code to clipboard");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast("Unable to copy to clipboard");
    }
  };

  const handleDownloadZip = async () => {
    if (downloadingZip) return;
    setDownloadingZip(true);
    try {
      const blob = await buildProjectZip(doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const slug =
        doc.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "design-studio-project";
      a.href = url;
      a.download = `${slug}-export.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${slug}-export.zip`);
    } catch {
      showToast("Failed to build project ZIP");
    } finally {
      setDownloadingZip(false);
    }
  };

  const activeFileLabel =
    format === "tokens-css"
      ? "tokens.css"
      : format === "tokens-json"
        ? "tokens.json"
        : format === "react-tw"
          ? scope === "selection" && selectedNode
            ? `${selectedNode.name.replace(/[^a-zA-Z0-9]/g, "") || "Selection"}.tsx`
            : `${(activePage?.name ?? "Home").replace(/[^a-zA-Z0-9]/g, "")}Page.tsx`
          : "index.html";

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-xs"
      onMouseDown={() => setModalOpen("exportDrawerOpen", false)}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[560px] h-full bg-white border-l border-slate-900/12 shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-white border-b border-slate-900/10">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-200/80 flex items-center justify-center text-indigo-600">
              <Code2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[13px] font-semibold text-slate-900">
                Code &amp; Token Export
              </h2>
              <p className="text-[11px] text-slate-500">
                Production React + Tailwind, semantic HTML/CSS &amp; W3C tokens
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen("exportDrawerOpen", false)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-[#F3F4F7] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scope Switcher */}
        <div className="px-4 py-2.5 border-b border-slate-900/10 bg-[#F8F9FB] flex items-center justify-between gap-3">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Scope
          </span>
          <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#F3F4F7] border border-slate-900/10">
            <button
              type="button"
              disabled={!selectedNode}
              onClick={() => handleScopeChange("selection")}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                scope === "selection"
                  ? "bg-white text-indigo-700 ring-1 ring-indigo-500/25 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Selected Layer
            </button>
            <button
              type="button"
              onClick={() => handleScopeChange("page")}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                scope === "page"
                  ? "bg-white text-indigo-700 ring-1 ring-indigo-500/25 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Active Page
            </button>
            <button
              type="button"
              onClick={() => handleScopeChange("tokens")}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                scope === "tokens"
                  ? "bg-white text-emerald-700 ring-1 ring-emerald-500/25 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Design Tokens
            </button>
          </div>
        </div>

        {/* Format Tabs */}
        <div className="px-4 pt-1.5 bg-white border-b border-slate-900/10 flex items-center gap-1">
          {[
            { id: "react-tw" as const, label: "React + Tailwind", icon: <FileCode2 className="w-3.5 h-3.5" /> },
            { id: "html-css" as const, label: "HTML + CSS", icon: <Code2 className="w-3.5 h-3.5" /> },
            { id: "tokens-css" as const, label: "tokens.css", icon: <Layers className="w-3.5 h-3.5" /> },
            { id: "tokens-json" as const, label: "tokens.json", icon: <FileJson className="w-3.5 h-3.5" /> },
          ].map((tab) => {
            const active = format === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleFormatChange(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-2 text-[11px] font-medium border-b-2 transition-colors cursor-pointer ${
                  active
                    ? "border-indigo-600 text-indigo-700"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Architectural Code Block Workspace */}
        <div className="flex-1 min-h-0 p-3.5 bg-[#F3F4F7]/70 flex flex-col">
          <div className="flex-1 min-h-0 flex flex-col rounded-xl bg-[#F8FAFC] border border-slate-200 overflow-hidden shadow-2xs">
            {/* File Subbar */}
            <div className="px-3.5 py-2 bg-white border-b border-slate-200 flex items-center justify-between text-[11px] shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono font-medium text-slate-800 truncate">
                  {activeFileLabel}
                </span>
                <span className="text-[10px] font-mono text-slate-400 tabular-nums shrink-0">
                  {lines.length} lines
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
                  copied
                    ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                    : "bg-white hover:bg-[#F3F4F7] border-slate-900/12 text-slate-700 shadow-2xs"
                }`}
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                    <span>Copy Code</span>
                  </>
                )}
              </button>
            </div>

            {/* Monospace Code Preview with Slate Line Numbers */}
            <div className="flex-1 overflow-auto bg-[#F8FAFC] font-mono text-[11.5px] leading-[1.65] text-slate-800 select-text">
              <table className="w-full border-collapse">
                <tbody>
                  {lines.map((line, idx) => (
                    <tr key={idx} className="hover:bg-indigo-50/40">
                      <td className="w-11 pr-3 pl-3 py-0 text-right align-top select-none text-slate-400 tabular-nums border-r border-slate-200/80 bg-slate-100/50">
                        {idx + 1}
                      </td>
                      <td className="pl-3.5 pr-4 py-0 whitespace-pre text-slate-800">
                        {line || " "}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer with Full Project ZIP Download */}
        <div className="px-4 py-3 border-t border-slate-900/10 bg-white flex items-center justify-between gap-3">
          <div className="text-[11px] text-slate-500 truncate">
            Includes pages, components, tokens.css, tokens.json &amp; HTML bundle
          </div>
          <button
            type="button"
            disabled={downloadingZip}
            onClick={() => void handleDownloadZip()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-[11px] font-semibold text-white shadow-xs shrink-0 transition-colors cursor-pointer"
          >
            {downloadingZip ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Download Full Project (.zip)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
