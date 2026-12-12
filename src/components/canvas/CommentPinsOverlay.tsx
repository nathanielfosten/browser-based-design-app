"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  CornerDownLeft,
  MessageSquare,
  MessageSquarePlus,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import type { BreakpointKey, CommentThread } from "@/types/document";

export interface CommentPinsOverlayProps {
  pageId: string;
  breakpoint: BreakpointKey;
  artboardWidth: number;
  zoom: number;
}

const AUTHOR_STORAGE_KEY = "atelier_comment_author";

function loadSavedAuthor(fallback = "Studio Designer"): string {
  if (typeof window === "undefined") return fallback;
  try {
    return window.localStorage.getItem(AUTHOR_STORAGE_KEY) || fallback;
  } catch {
    return fallback;
  }
}

function saveAuthor(name: string) {
  if (typeof window === "undefined") return;
  try {
    if (name.trim()) {
      window.localStorage.setItem(AUTHOR_STORAGE_KEY, name.trim());
    }
  } catch {
    // ignore storage quota errors
  }
}

function getInitials(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
}

const AVATAR_PALETTE = [
  "bg-indigo-50 text-indigo-700 border-indigo-200",
  "bg-purple-50 text-purple-700 border-purple-200",
  "bg-emerald-50 text-emerald-700 border-emerald-200",
  "bg-amber-50 text-amber-800 border-amber-200",
  "bg-rose-50 text-rose-700 border-rose-200",
  "bg-cyan-50 text-cyan-700 border-cyan-200",
];

function getAvatarTone(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs) || diffMs < 45_000) return "Just now";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

interface DraftPin {
  x: number;
  y: number;
  anchorNodeId: string | null;
}

export function CommentPinsOverlay({
  pageId,
  breakpoint,
  artboardWidth,
  zoom,
}: CommentPinsOverlayProps) {
  const comments = useStudioStore((s) => s.doc.comments);
  const nodes = useStudioStore((s) => s.doc.nodes);
  const showComments = useStudioStore((s) => s.showComments);
  const activeTool = useStudioStore((s) => s.activeTool);
  const activeCommentId = useStudioStore((s) => s.activeCommentId);
  const setActiveCommentId = useStudioStore((s) => s.setActiveCommentId);
  const addCommentThread = useStudioStore((s) => s.addCommentThread);
  const replyToComment = useStudioStore((s) => s.replyToComment);
  const toggleResolveComment = useStudioStore((s) => s.toggleResolveComment);
  const deleteCommentThread = useStudioStore((s) => s.deleteCommentThread);
  const setSelectedNodeIds = useStudioStore((s) => s.setSelectedNodeIds);
  const showToast = useStudioStore((s) => s.showToast);

  const [draft, setDraft] = useState<DraftPin | null>(null);
  const [authorName, setAuthorName] = useState<string>("Studio Designer");
  const [draftText, setDraftText] = useState("");
  const [replyText, setReplyText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const draftInputRef = useRef<HTMLTextAreaElement | null>(null);
  const replyInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setAuthorName(loadSavedAuthor("Studio Designer"));
  }, []);

  useEffect(() => {
    if (draft) {
      requestAnimationFrame(() => draftInputRef.current?.focus());
    }
  }, [draft]);

  useEffect(() => {
    if (activeCommentId) {
      setDraft(null);
      setReplyText("");
    }
  }, [activeCommentId]);

  // Close draft composer if user leaves comment tool
  useEffect(() => {
    if (activeTool !== "comment") {
      setDraft(null);
    }
  }, [activeTool]);

  const artboardThreads = useMemo(() => {
    return comments
      .filter((c) => c.pageId === pageId && c.breakpoint === breakpoint)
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
  }, [comments, pageId, breakpoint]);

  const isCommentMode = activeTool === "comment";

  if (!showComments && !isCommentMode) {
    return null;
  }

  const invScale = 1 / Math.max(zoom, 0.15);

  const handleCaptureClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isCommentMode) return;
    e.stopPropagation();

    const rect = e.currentTarget.getBoundingClientRect();
    const rawX = (e.clientX - rect.left) / Math.max(zoom, 0.15);
    const rawY = (e.clientY - rect.top) / Math.max(zoom, 0.15);
    const x = Math.round(Math.max(12, Math.min(artboardWidth - 12, rawX)));
    const y = Math.round(Math.max(12, rawY));

    // Find nearest underlying [data-node-id] beneath the overlay
    let anchorNodeId: string | null = null;
    if (typeof document !== "undefined" && document.elementsFromPoint) {
      const stack = document.elementsFromPoint(e.clientX, e.clientY);
      for (const el of stack) {
        if (el.hasAttribute("data-comment-overlay")) continue;
        const matched = el.closest("[data-node-id]");
        if (matched) {
          anchorNodeId = matched.getAttribute("data-node-id");
          break;
        }
      }
    }

    setActiveCommentId(null);
    setDraftText("");
    setDraft({ x, y, anchorNodeId });
  };

  const handleCreateThread = async () => {
    if (!draft || !draftText.trim() || isSubmitting) return;
    const finalAuthor = authorName.trim() || "Studio Designer";
    saveAuthor(finalAuthor);
    setIsSubmitting(true);
    try {
      await addCommentThread({
        pageId,
        breakpoint,
        anchorNodeId: draft.anchorNodeId,
        x: draft.x,
        y: draft.y,
        author: finalAuthor,
        text: draftText.trim(),
      });
      setDraft(null);
      setDraftText("");
      showToast("Comment posted");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReplySubmit = async (threadId: string) => {
    if (!replyText.trim() || isSubmitting) return;
    const finalAuthor = authorName.trim() || "Studio Designer";
    saveAuthor(finalAuthor);
    setIsSubmitting(true);
    try {
      await replyToComment(threadId, finalAuthor, replyText.trim());
      setReplyText("");
    } finally {
      setIsSubmitting(false);
    }
  };

  const stopCanvasPropagation = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <div
      data-comment-overlay="true"
      className={`absolute inset-0 z-40 ${
        isCommentMode ? "pointer-events-auto cursor-crosshair" : "pointer-events-none"
      }`}
      onClick={handleCaptureClick}
      onPointerDown={isCommentMode ? stopCanvasPropagation : undefined}
    >
      {/* Subtle active comment-tool mode indicator banner */}
      {isCommentMode && (
        <div
          className="pointer-events-none absolute top-3 left-1/2 z-40"
          style={{
            transform: `translateX(-50%) scale(${invScale})`,
            transformOrigin: "top center",
          }}
        >
          <div className="flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-white/95 px-3 py-1 text-[11px] font-medium whitespace-nowrap text-indigo-700 shadow-xl backdrop-blur-md">
            <MessageSquarePlus className="h-3 w-3 text-[#4f46e5]" />
            <span>Click anywhere to pin a comment</span>
          </div>
        </div>
      )}

      {/* Existing Comment Pins */}
      {artboardThreads.map((thread, idx) => {
        const isActive = activeCommentId === thread.id;
        const flipLeft = thread.x > artboardWidth * 0.6;
        const firstAuthor = thread.messages[0]?.author ?? "Designer";
        const anchoredNode = thread.anchorNodeId ? nodes[thread.anchorNodeId] : null;
        const pinNumber = idx + 1;

        return (
          <div
            key={thread.id}
            data-comment-pin={thread.id}
            className="pointer-events-auto absolute"
            style={{
              left: `${thread.x}px`,
              top: `${thread.y}px`,
              zIndex: isActive ? 70 : 50,
              transform: `scale(${invScale})`,
              transformOrigin: "0 0",
            }}
            onClick={stopCanvasPropagation}
            onPointerDown={stopCanvasPropagation}
            onMouseDown={stopCanvasPropagation}
          >
            {/* Teardrop Pin Marker anchored so its sharp bottom-left tip sits at (0, 0) */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDraft(null);
                setActiveCommentId(isActive ? null : thread.id);
              }}
              title={`${firstAuthor}: ${thread.messages[0]?.text ?? ""}`}
              className={`group relative flex h-7 w-7 -translate-y-full items-center justify-center rounded-full rounded-bl-[3px] border text-[11px] font-semibold tabular-nums transition-all duration-150 ${
                thread.resolved
                  ? isActive
                    ? "scale-110 border-emerald-500 bg-emerald-50 text-emerald-700 shadow-[0_0_0_3px_rgba(16,185,129,0.20),0_6px_16px_rgba(15,23,42,0.12)]"
                    : "border-emerald-500/60 bg-white text-emerald-600 opacity-90 shadow-[0_4px_12px_rgba(15,23,42,0.12)] hover:scale-105 hover:opacity-100"
                  : isActive
                    ? "scale-110 border-white bg-[#4f46e5] text-white shadow-[0_0_0_4px_rgba(79,70,229,0.22),0_8px_20px_rgba(15,23,42,0.18)]"
                    : "border-white bg-[#4f46e5] text-white shadow-[0_4px_14px_rgba(79,70,229,0.35)] hover:scale-110 hover:bg-[#4338ca]"
              }`}
            >
              {thread.resolved ? (
                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
              ) : (
                <span>{pinNumber}</span>
              )}

              {/* Reply count micro-badge */}
              {thread.messages.length > 1 && !thread.resolved && (
                <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-white bg-slate-900 px-1 text-[9px] font-semibold text-white tabular-nums shadow-sm">
                  {thread.messages.length}
                </span>
              )}
            </button>

            {/* Floating Thread Popover */}
            {isActive && (
              <div
                className={`absolute -top-8 w-[312px] overflow-hidden rounded-xl border border-slate-900/12 bg-white text-slate-900 shadow-xl ${
                  flipLeft ? "right-4" : "left-9"
                }`}
                onWheel={stopCanvasPropagation}
              >
                {/* Popover Header */}
                <div className="flex items-center justify-between gap-2 border-b border-slate-900/10 bg-[#f5f6f9] px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums ${
                        thread.resolved
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-indigo-100 text-indigo-700"
                      }`}
                    >
                      {thread.resolved ? <Check className="h-3 w-3" /> : `#${pinNumber}`}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-900">
                          {thread.resolved ? "Resolved" : "Open thread"}
                        </span>
                        {anchoredNode && (
                          <button
                            type="button"
                            onClick={() => setSelectedNodeIds([anchoredNode.id], breakpoint)}
                            className="max-w-[110px] truncate rounded border border-slate-900/10 bg-white px-1.5 py-0.5 text-[10px] text-slate-600 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                            title={`Select anchored layer: ${anchoredNode.name}`}
                          >
                            {anchoredNode.name}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => void toggleResolveComment(thread.id)}
                      title={thread.resolved ? "Reopen thread" : "Resolve thread"}
                      className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
                        thread.resolved
                          ? "text-emerald-600 hover:bg-emerald-50"
                          : "text-slate-500 hover:bg-emerald-50 hover:text-emerald-600"
                      }`}
                    >
                      {thread.resolved ? (
                        <RotateCcw className="h-3.5 w-3.5" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteCommentThread(thread.id);
                        showToast("Comment thread deleted");
                      }}
                      title="Delete thread"
                      className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveCommentId(null)}
                      title="Close"
                      className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-900/[0.06] hover:text-slate-900"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Messages List */}
                <div className="max-h-[240px] space-y-3 overflow-y-auto bg-white px-3 py-3">
                  {thread.messages.map((msg) => (
                    <div key={msg.id} className="flex items-start gap-2.5">
                      <div
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold ${getAvatarTone(
                          msg.author
                        )}`}
                      >
                        {getInitials(msg.author)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[11px] font-semibold text-slate-900">
                            {msg.author}
                          </span>
                          <span className="shrink-0 text-[10px] text-slate-400 tabular-nums">
                            {formatRelativeTime(msg.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap break-words text-[12px] leading-[1.45] text-slate-700">
                          {msg.text}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Reply Composer */}
                <div className="border-t border-slate-900/10 bg-[#f5f6f9] p-2.5">
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <span className="text-[10px] font-medium tracking-wider text-slate-400 uppercase">
                      As
                    </span>
                    <input
                      type="text"
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      onBlur={() => saveAuthor(authorName)}
                      placeholder="Your name"
                      className="flex-1 rounded bg-transparent px-1 py-0.5 text-[11px] font-medium text-slate-800 outline-none hover:bg-slate-900/[0.04] focus:bg-white focus:ring-1 focus:ring-indigo-500/60"
                    />
                  </div>
                  <div className="flex items-end gap-1.5">
                    <textarea
                      ref={replyInputRef}
                      rows={2}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.metaKey || e.ctrlKey || !e.shiftKey)) {
                          e.preventDefault();
                          void handleReplySubmit(thread.id);
                        } else if (e.key === "Escape") {
                          setActiveCommentId(null);
                        }
                      }}
                      placeholder="Reply to thread..."
                      className="min-h-[34px] flex-1 resize-none rounded-lg border border-slate-900/12 bg-white px-2.5 py-1.5 text-[12px] text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      disabled={!replyText.trim() || isSubmitting}
                      onClick={() => void handleReplySubmit(thread.id)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#4f46e5] text-white transition-all hover:bg-[#4338ca] disabled:cursor-not-allowed disabled:opacity-40"
                      title="Send reply (Enter)"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* Inline Floating "New Comment" Composer */}
      {draft && (
        <div
          className="pointer-events-auto absolute z-[80]"
          style={{
            left: `${draft.x}px`,
            top: `${draft.y}px`,
            transform: `scale(${invScale})`,
            transformOrigin: "0 0",
          }}
          onClick={stopCanvasPropagation}
          onPointerDown={stopCanvasPropagation}
          onMouseDown={stopCanvasPropagation}
          onWheel={stopCanvasPropagation}
        >
          {/* Draft Teardrop Pin */}
          <div className="flex h-7 w-7 -translate-y-full items-center justify-center rounded-full rounded-bl-[3px] border border-white bg-[#4f46e5] text-white shadow-[0_0_0_4px_rgba(79,70,229,0.22),0_8px_18px_rgba(15,23,42,0.18)]">
            <MessageSquarePlus className="h-3.5 w-3.5" />
          </div>

          {/* Composer Card */}
          <div
            className={`absolute -top-8 w-[300px] overflow-hidden rounded-xl border border-indigo-500/35 bg-white text-slate-900 shadow-xl ${
              draft.x > artboardWidth * 0.6 ? "right-4" : "left-9"
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-900/10 bg-[#f5f6f9] px-3 py-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#4f46e5]" />
                <span className="text-[11px] font-semibold text-slate-900">
                  New Comment
                </span>
                {draft.anchorNodeId && nodes[draft.anchorNodeId] && (
                  <span className="truncate rounded border border-slate-900/10 bg-white px-1.5 py-0.5 text-[10px] text-slate-600">
                    {nodes[draft.anchorNodeId].name}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="flex h-5 w-5 items-center justify-center rounded text-slate-500 hover:bg-slate-900/[0.06] hover:text-slate-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-2.5 p-3">
              <div>
                <label className="mb-1 block text-[10px] font-medium tracking-wider text-slate-500 uppercase">
                  Author
                </label>
                <input
                  type="text"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  onBlur={() => saveAuthor(authorName)}
                  placeholder="Your name"
                  className="w-full rounded-lg border border-slate-900/12 bg-[#f5f6f9] px-2.5 py-1.5 text-[12px] text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:bg-white"
                />
              </div>

              <div>
                <textarea
                  ref={draftInputRef}
                  rows={3}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      void handleCreateThread();
                    } else if (e.key === "Escape") {
                      setDraft(null);
                    }
                  }}
                  placeholder="Leave feedback or note an iteration..."
                  className="w-full resize-none rounded-lg border border-slate-900/12 bg-white px-2.5 py-2 text-[12px] leading-[1.45] text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <span className="flex items-center gap-1 text-[10px] text-slate-400">
                  <CornerDownLeft className="h-3 w-3" />
                  <span>⌘Enter to post</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDraft(null)}
                    className="rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-900/[0.06] hover:text-slate-900"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!draftText.trim() || isSubmitting}
                    onClick={() => void handleCreateThread()}
                    className="rounded-lg bg-[#4f46e5] px-3 py-1 text-[11px] font-medium text-white shadow-sm transition-colors hover:bg-[#4338ca] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isSubmitting ? "Posting..." : "Post"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Companion Comments Panel / Drawer (filter All / Open / Resolved across pages)
// ---------------------------------------------------------------------------

export interface CommentsPanelProps {
  onClose?: () => void;
  className?: string;
}

type CommentFilter = "all" | "open" | "resolved";

export function CommentsPanel({ onClose, className = "" }: CommentsPanelProps) {
  const doc = useStudioStore((s) => s.doc);
  const activeCommentId = useStudioStore((s) => s.activeCommentId);
  const setActiveSpace = useStudioStore((s) => s.setActiveSpace);
  const setActivePageId = useStudioStore((s) => s.setActivePageId);
  const setActiveBreakpoint = useStudioStore((s) => s.setActiveBreakpoint);
  const setShowComments = useStudioStore((s) => s.setShowComments);
  const setActiveCommentId = useStudioStore((s) => s.setActiveCommentId);
  const setActiveTool = useStudioStore((s) => s.setActiveTool);
  const toggleResolveComment = useStudioStore((s) => s.toggleResolveComment);
  const syncCommentsFromServer = useStudioStore((s) => s.syncCommentsFromServer);
  const showToast = useStudioStore((s) => s.showToast);

  const [filter, setFilter] = useState<CommentFilter>("open");
  const [isSyncing, setIsSyncing] = useState(false);

  const counts = useMemo(() => {
    const open = doc.comments.filter((c) => !c.resolved).length;
    const resolved = doc.comments.length - open;
    return { all: doc.comments.length, open, resolved };
  }, [doc.comments]);

  const filteredThreads = useMemo(() => {
    return doc.comments
      .filter((c) => {
        if (filter === "open") return !c.resolved;
        if (filter === "resolved") return c.resolved;
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }, [doc.comments, filter]);

  const handleJumpToThread = (thread: CommentThread) => {
    setActiveSpace("pages");
    setActivePageId(thread.pageId);
    setActiveBreakpoint(thread.breakpoint);
    setShowComments(true);
    setActiveCommentId(thread.id);
  };

  const handleSync = async () => {
    setIsSyncing(true);
    try {
      await syncCommentsFromServer();
      showToast("Synced comments from shared review");
    } finally {
      setIsSyncing(false);
    }
  };

  const bpLabel: Record<BreakpointKey, string> = {
    desktop: "Desktop",
    tablet: "Tablet",
    mobile: "Mobile",
  };

  return (
    <div
      className={`flex h-full flex-col bg-white text-slate-900 ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-900/10 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-3.5 w-3.5 text-[#4f46e5]" />
          <span className="text-[12px] font-semibold tracking-tight text-slate-900">
            Comments
          </span>
          <span className="rounded-full border border-slate-900/8 bg-[#f5f6f9] px-1.5 py-0.5 text-[10px] font-medium text-slate-600 tabular-nums">
            {counts.open} open
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void handleSync()}
            title="Sync client review comments"
            className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-900/[0.06] hover:text-slate-900"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowComments(true);
              setActiveTool("comment");
            }}
            title="Pin new comment (C)"
            className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-indigo-50 hover:text-indigo-600"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close comments panel"
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-900/[0.06] hover:text-slate-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="border-b border-slate-900/10 px-3 py-2">
        <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-900/8 bg-[#f5f6f9] p-0.5">
          {(
            [
              { key: "open", label: "Open", count: counts.open },
              { key: "resolved", label: "Resolved", count: counts.resolved },
              { key: "all", label: "All", count: counts.all },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`flex items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                filter === tab.key
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              <span>{tab.label}</span>
              <span className="text-[10px] text-slate-400 tabular-nums">
                {tab.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Threads List */}
      <div className="flex-1 divide-y divide-slate-900/8 overflow-y-auto">
        {filteredThreads.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-12 text-center">
            <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-full border border-slate-900/10 bg-[#f5f6f9] text-slate-400">
              <MessageSquare className="h-4 w-4" />
            </div>
            <p className="text-[12px] font-semibold text-slate-800">
              No {filter === "all" ? "" : `${filter} `}threads
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Press <kbd className="rounded border border-slate-900/12 bg-[#f5f6f9] px-1 py-0.5 font-mono text-[10px] text-slate-700">C</kbd> and click any artboard to pin feedback.
            </p>
          </div>
        ) : (
          filteredThreads.map((thread) => {
            const firstMsg = thread.messages[0];
            const page = doc.pages.find((p) => p.id === thread.pageId);
            const isSelected = activeCommentId === thread.id;
            const replyCount = Math.max(0, thread.messages.length - 1);

            return (
              <div
                key={thread.id}
                role="button"
                tabIndex={0}
                onClick={() => handleJumpToThread(thread)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleJumpToThread(thread);
                  }
                }}
                className={`group cursor-pointer px-3.5 py-3 transition-colors ${
                  isSelected
                    ? "bg-indigo-50/80"
                    : "hover:bg-[#f5f6f9]"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold ${
                      thread.resolved
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : getAvatarTone(firstMsg?.author ?? "Designer")
                    }`}
                  >
                    {thread.resolved ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      getInitials(firstMsg?.author ?? "?")
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-semibold text-slate-900">
                        {firstMsg?.author ?? "Reviewer"}
                      </span>
                      <span className="shrink-0 text-[10px] text-slate-400 tabular-nums">
                        {formatRelativeTime(thread.createdAt)}
                      </span>
                    </div>

                    <p className="mt-1 line-clamp-2 text-[11.5px] leading-[1.45] text-slate-600">
                      {firstMsg?.text}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate rounded border border-slate-900/8 bg-[#f5f6f9] px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {page?.name ?? "Page"}
                        </span>
                        <span className="rounded border border-slate-900/8 bg-[#f5f6f9] px-1.5 py-0.5 text-[10px] text-slate-500">
                          {bpLabel[thread.breakpoint]}
                        </span>
                        {replyCount > 0 && (
                          <span className="text-[10px] text-slate-500 tabular-nums">
                            {replyCount} {replyCount === 1 ? "reply" : "replies"}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void toggleResolveComment(thread.id);
                        }}
                        title={thread.resolved ? "Reopen" : "Resolve"}
                        className="flex h-5 w-5 items-center justify-center rounded text-slate-400 opacity-0 transition-all group-hover:opacity-100 hover:bg-emerald-50 hover:text-emerald-600"
                      >
                        {thread.resolved ? (
                          <RotateCcw className="h-3 w-3" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export const CommentsDrawer = CommentsPanel;
