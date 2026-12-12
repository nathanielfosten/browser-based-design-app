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
        : activeSpace === "components" && activeComponentId && scope !== "selection"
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
      const slug = doc.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "atelier-project";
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
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
      onMouseDown={() => setModalOpen("exportDrawerOpen", false)}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[560px] h-full bg-[#12141a] border-l border-white/[0.10] shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#5e72ff]/15 border border-[#5e72ff]/35 flex items-center justify-center text-[#8b9bff]">
              <Code2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[13px] font-semibold text-[#f2f4f8]">
                Code &amp; Token Export
              </h2>
              <p className="text-[11px] text-[#7c8598]">
                Production React + Tailwind, semantic HTML/CSS &amp; W3C tokens
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen("exportDrawerOpen", false)}
            className="p-1.5 rounded-lg text-[#9aa2b1] hover:text-white hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scope Switcher */}
        <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#0e1015] flex items-center justify-between gap-3">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7c8598]">
            Scope
          </span>
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#181b23] border border-white/[0.07]">
            <button
              type="button"
              disabled={!selectedNode}
              onClick={() => handleScopeChange("selection")}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                scope === "selection"
                  ? "bg-[#5e72ff] text-white"
                  : "text-[#9aa2b1] hover:text-white"
              }`}
            >
              Selected Layer
            </button>
            <button
              type="button"
              onClick={() => handleScopeChange("page")}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                scope === "page"
                  ? "bg-[#5e72ff] text-white"
                  : "text-[#9aa2b1] hover:text-white"
              }`}
            >
              Active Page
            </button>
            <button
              type="button"
              onClick={() => handleScopeChange("tokens")}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                scope === "tokens"
                  ? "bg-[#5e72ff] text-white"
                  : "text-[#9aa2b1] hover:text-white"
              }`}
            >
              Design Tokens
            </button>
          </div>
        </div>

        {/* Format Tabs */}
        <div className="px-4 pt-2 border-b border-white/[0.08] flex items-center gap-1">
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
                    ? "border-[#5e72ff] text-white"
                    : "border-transparent text-[#8b93a5] hover:text-[#dce1ec]"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* File Subbar */}
        <div className="px-4 py-2 bg-[#0b0c0f] border-b border-white/[0.06] flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[#c7cdd9]">{activeFileLabel}</span>
            <span className="text-[10px] font-mono text-[#666e7e] tabular-nums">
              {lines.length} lines
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#181b23] hover:bg-[#202430] border border-white/[0.09] text-[11px] font-medium text-[#e4e8f0] transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#22c55e]" />
                <span className="text-[#22c55e]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#9aa2b1]" />
                <span>Copy Code</span>
              </>
            )}
          </button>
        </div>

        {/* Monospace Code Preview with Line Numbers */}
        <div className="flex-1 overflow-auto bg-[#0b0c0f] font-mono text-[11.5px] leading-[1.6] select-text">
          <table className="w-full border-collapse">
            <tbody>
              {lines.map((line, idx) => (
                <tr key={idx} className="hover:bg-white/[0.025]">
                  <td className="w-11 pr-3 pl-3 py-0 text-right align-top select-none text-[#4e5566] tabular-nums border-r border-white/[0.05]">
                    {idx + 1}
                  </td>
                  <td className="pl-3 pr-4 py-0 whitespace-pre text-[#d8deea]">
                    {line || " "}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer with Full Project ZIP Download */}
        <div className="px-4 py-3 border-t border-white/[0.08] bg-[#12141a] flex items-center justify-between gap-3">
          <div className="text-[11px] text-[#7c8598] truncate">
            Includes pages, components, tokens.css, tokens.json &amp; HTML bundle
          </div>
          <button
            type="button"
            disabled={downloadingZip}
            onClick={() => void handleDownloadZip()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#5e72ff] hover:bg-[#4e61f0] disabled:opacity-60 text-[11px] font-semibold text-white shadow-sm shrink-0 transition-colors cursor-pointer"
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
