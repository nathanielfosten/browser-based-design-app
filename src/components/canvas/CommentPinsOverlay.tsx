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
  const cleaned = name.trim();
  if (!cleaned) return "?";
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

const AVATAR_PALETTE = [
  "bg-[#5e72ff]/25 text-[#a5b4fc] border-[#5e72ff]/40",
  "bg-[#a855f7]/25 text-[#d8b4fe] border-[#a855f7]/40",
  "bg-[#10b981]/25 text-[#6ee7b7] border-[#10b981]/40",
  "bg-[#f59e0b]/25 text-[#fcd34d] border-[#f59e0b]/40",
  "bg-[#ec4899]/25 text-[#f9a8d4] border-[#ec4899]/40",
  "bg-[#06b6d4]/25 text-[#67e8f9] border-[#06b6d4]/40",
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
          <div className="flex items-center gap-1.5 rounded-full border border-[#5e72ff]/40 bg-[#12141a]/95 px-2.5 py-1 text-[11px] font-medium text-[#c7d0ff] shadow-lg backdrop-blur-md whitespace-nowrap">
            <MessageSquarePlus className="h-3 w-3 text-[#5e72ff]" />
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
                    ? "border-emerald-400 bg-emerald-500/30 text-emerald-200 shadow-[0_6px_20px_rgba(16,185,129,0.35)] scale-110"
                    : "border-emerald-500/50 bg-[#12141a]/95 text-emerald-400 opacity-80 hover:opacity-100 hover:scale-105 shadow-[0_4px_14px_rgba(0,0,0,0.45)]"
                  : isActive
                    ? "border-white/70 bg-[#5e72ff] text-white shadow-[0_0_0_4px_rgba(94,114,255,0.28),0_8px_22px_rgba(0,0,0,0.55)] scale-110"
                    : "border-white/25 bg-[#5e72ff] text-white shadow-[0_6px_18px_rgba(94,114,255,0.4)] hover:scale-110 hover:bg-[#6e80ff]"
              }`}
            >
              {thread.resolved ? (
                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
              ) : (
                <span>{pinNumber}</span>
              )}

              {/* Reply count micro-badge */}
              {thread.messages.length > 1 && !thread.resolved && (
                <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-[#0b0c0f] bg-[#181b23] px-1 text-[9px] font-semibold tabular-nums text-[#f2f4f8]">
                  {thread.messages.length}
                </span>
              )}
            </button>

            {/* Floating Thread Popover */}
            {isActive && (
              <div
                className={`absolute -top-8 w-[312px] overflow-hidden rounded-xl border border-white/[0.10] bg-[#12141a]/98 text-[#f2f4f8] shadow-[0_20px_54px_rgba(0,0,0,0.72)] backdrop-blur-xl ${
                  flipLeft ? "right-4" : "left-9"
                }`}
                onWheel={stopCanvasPropagation}
              >
                {/* Popover Header */}
                <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] bg-[#181b23]/80 px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums ${
                        thread.resolved
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-[#5e72ff]/25 text-[#a5b4fc]"
                      }`}
                    >
                      {thread.resolved ? <Check className="h-3 w-3" /> : `#${pinNumber}`}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-medium text-[#f2f4f8]">
                          {thread.resolved ? "Resolved" : "Open thread"}
                        </span>
                        {anchoredNode && (
                          <button
                            type="button"
                            onClick={() => setSelectedNodeIds([anchoredNode.id], breakpoint)}
                            className="truncate max-w-[110px] rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-[#9aa2b1] hover:bg-[#5e72ff]/20 hover:text-[#c7d0ff] transition-colors"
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
                          ? "text-emerald-400 hover:bg-emerald-500/15"
                          : "text-[#9aa2b1] hover:bg-white/[0.08] hover:text-emerald-400"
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
                      className="flex h-6 w-6 items-center justify-center rounded-md text-[#9aa2b1] transition-colors hover:bg-red-500/15 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveCommentId(null)}
                      title="Close"
                      className="flex h-6 w-6 items-center justify-center rounded-md text-[#9aa2b1] transition-colors hover:bg-white/[0.08] hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Messages List */}
                <div className="max-h-[240px] space-y-3 overflow-y-auto px-3 py-3">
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
                          <span className="truncate text-[11px] font-medium text-[#f2f4f8]">
                            {msg.author}
                          </span>
                          <span className="shrink-0 text-[10px] tabular-nums text-[#666e7e]">
                            {formatRelativeTime(msg.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap break-words text-[12px] leading-[1.45] text-[#c7cdd9]">
                          {msg.text}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Reply Composer */}
                <div className="border-t border-white/[0.08] bg-[#161922] p-2.5">
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <span className="text-[10px] uppercase tracking-wider text-[#666e7e]">
                      As
                    </span>
                    <input
                      type="text"
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      onBlur={() => saveAuthor(authorName)}
                      placeholder="Your name"
                      className="flex-1 rounded bg-transparent px-1 py-0.5 text-[11px] font-medium text-[#cbd2df] outline-none hover:bg-white/[0.04] focus:bg-[#181b23] focus:ring-1 focus:ring-[#5e72ff]/60"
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
                      className="min-h-[34px] flex-1 resize-none rounded-lg border border-white/[0.08] bg-[#0f1117] px-2.5 py-1.5 text-[12px] text-[#f2f4f8] placeholder-[#666e7e] outline-none focus:border-[#5e72ff]/70"
                    />
                    <button
                      type="button"
                      disabled={!replyText.trim() || isSubmitting}
                      onClick={() => void handleReplySubmit(thread.id)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5e72ff] text-white transition-all hover:bg-[#6e80ff] disabled:cursor-not-allowed disabled:opacity-40"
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
          <div className="flex h-7 w-7 -translate-y-full items-center justify-center rounded-full rounded-bl-[3px] border border-white/60 bg-[#5e72ff] text-white shadow-[0_0_0_4px_rgba(94,114,255,0.28),0_8px_20px_rgba(0,0,0,0.55)]">
            <MessageSquarePlus className="h-3.5 w-3.5" />
          </div>

          {/* Composer Card */}
          <div
            className={`absolute -top-8 w-[300px] overflow-hidden rounded-xl border border-[#5e72ff]/40 bg-[#12141a]/98 text-[#f2f4f8] shadow-[0_20px_54px_rgba(0,0,0,0.72)] backdrop-blur-xl ${
              draft.x > artboardWidth * 0.6 ? "right-4" : "left-9"
            }`}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#181b23]/80 px-3 py-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#5e72ff]" />
                <span className="text-[11px] font-medium text-[#f2f4f8]">
                  New Comment
                </span>
                {draft.anchorNodeId && nodes[draft.anchorNodeId] && (
                  <span className="truncate rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-[#9aa2b1]">
                    {nodes[draft.anchorNodeId].name}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="flex h-5 w-5 items-center justify-center rounded text-[#9aa2b1] hover:bg-white/[0.08] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-2.5 p-3">
              <div>
                <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-[#666e7e]">
                  Author
                </label>
                <input
                  type="text"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  onBlur={() => saveAuthor(authorName)}
                  placeholder="Your name"
                  className="w-full rounded-lg border border-white/[0.08] bg-[#181b23] px-2.5 py-1.5 text-[12px] text-[#f2f4f8] placeholder-[#666e7e] outline-none focus:border-[#5e72ff]/70"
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
                  className="w-full resize-none rounded-lg border border-white/[0.08] bg-[#0f1117] px-2.5 py-2 text-[12px] leading-[1.45] text-[#f2f4f8] placeholder-[#666e7e] outline-none focus:border-[#5e72ff]/70"
                />
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <span className="flex items-center gap-1 text-[10px] text-[#666e7e]">
                  <CornerDownLeft className="h-3 w-3" />
                  <span>⌘Enter to post</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDraft(null)}
                    className="rounded-lg px-2.5 py-1 text-[11px] font-medium text-[#9aa2b1] hover:bg-white/[0.06] hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!draftText.trim() || isSubmitting}
                    onClick={() => void handleCreateThread()}
                    className="rounded-lg bg-[#5e72ff] px-3 py-1 text-[11px] font-medium text-white shadow-sm transition-colors hover:bg-[#6e80ff] disabled:cursor-not-allowed disabled:opacity-40"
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
      className={`flex h-full flex-col bg-[#12141a] text-[#f2f4f8] ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/[0.08] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-3.5 w-3.5 text-[#5e72ff]" />
          <span className="text-[12px] font-semibold tracking-tight">
            Comments
          </span>
          <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[#9aa2b1]">
            {counts.open} open
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void handleSync()}
            title="Sync client review comments"
            className="flex h-6 w-6 items-center justify-center rounded-md text-[#9aa2b1] hover:bg-white/[0.08] hover:text-white transition-colors"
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
            className="flex h-6 w-6 items-center justify-center rounded-md text-[#9aa2b1] hover:bg-[#5e72ff]/20 hover:text-[#a5b4fc] transition-colors"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close comments panel"
              className="flex h-6 w-6 items-center justify-center rounded-md text-[#9aa2b1] hover:bg-white/[0.08] hover:text-white transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="border-b border-white/[0.08] px-3 py-2">
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0f1117] p-0.5 border border-white/[0.06]">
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
                  ? "bg-[#181b23] text-[#f2f4f8] shadow-sm"
                  : "text-[#9aa2b1] hover:text-[#f2f4f8]"
              }`}
            >
              <span>{tab.label}</span>
              <span className="text-[10px] tabular-nums text-[#666e7e]">
                {tab.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Threads List */}
      <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
        {filteredThreads.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-12 text-center">
            <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.08] bg-[#181b23] text-[#666e7e]">
              <MessageSquare className="h-4 w-4" />
            </div>
            <p className="text-[12px] font-medium text-[#cbd2df]">
              No {filter === "all" ? "" : `${filter} `}threads
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#666e7e]">
              Press <kbd className="rounded bg-white/[0.08] px-1 py-0.5 font-mono text-[10px] text-[#cbd2df]">C</kbd> and click any artboard to pin feedback.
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
                    ? "bg-[#5e72ff]/12"
                    : "hover:bg-white/[0.03]"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold ${
                      thread.resolved
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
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
                      <span className="truncate text-[11px] font-medium text-[#f2f4f8]">
                        {firstMsg?.author ?? "Reviewer"}
                      </span>
                      <span className="shrink-0 text-[10px] tabular-nums text-[#666e7e]">
                        {formatRelativeTime(thread.createdAt)}
                      </span>
                    </div>

                    <p className="mt-1 line-clamp-2 text-[11.5px] leading-[1.45] text-[#aeb6c6]">
                      {firstMsg?.text}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="truncate rounded bg-[#181b23] border border-white/[0.06] px-1.5 py-0.5 text-[10px] text-[#9aa2b1]">
                          {page?.name ?? "Page"}
                        </span>
                        <span className="rounded bg-[#181b23] border border-white/[0.06] px-1.5 py-0.5 text-[10px] text-[#666e7e]">
                          {bpLabel[thread.breakpoint]}
                        </span>
                        {replyCount > 0 && (
                          <span className="text-[10px] tabular-nums text-[#8390a8]">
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
                        className="opacity-0 group-hover:opacity-100 flex h-5 w-5 items-center justify-center rounded text-[#9aa2b1] hover:bg-white/[0.08] hover:text-emerald-400 transition-all"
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
