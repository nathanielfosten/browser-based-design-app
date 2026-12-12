"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  CornerDownLeft,
  Maximize2,
  MessageSquare,
  MessageSquarePlus,
  Monitor,
  RefreshCw,
  RotateCcw,
  Send,
  Smartphone,
  Tablet,
  X,
} from "lucide-react";
import type {
  BreakpointKey,
  CommentThread,
  DesignDocument,
  PrototypeInteraction,
} from "@/types/document";
import { BREAKPOINT_WIDTHS } from "@/types/document";
import {
  compileInteractiveStateCss,
  compileTokensToCssVariables,
} from "@/lib/css-compiler";
import { PrototypeNodeRenderer } from "@/components/prototype/PrototypeNodeRenderer";

export interface ClientPrototypeViewerProps {
  initialDoc: DesignDocument;
}

type ViewportMode = "fit" | BreakpointKey;
type TransitionPhase = "idle" | "out-fade" | "out-slide" | "in-slide";
type CommentFilter = "open" | "resolved" | "all";

const GUEST_NAME_KEY = "atelier_guest_reviewer_name";

const PRELOADED_FONTS = new Set([
  "DM Sans",
  "Instrument Serif",
  "Inter",
  "JetBrains Mono",
  "Playfair Display",
  "Plus Jakarta Sans",
  "Space Grotesk",
  "Syne",
]);

function loadGuestName(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(GUEST_NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

function persistGuestName(name: string) {
  if (typeof window === "undefined") return;
  try {
    if (name.trim()) {
      window.localStorage.setItem(GUEST_NAME_KEY, name.trim());
    }
  } catch {
    // ignore
  }
}

function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return "?";
  const parts = cleaned
    .split(/\s+/)
    .map((p) => p.replace(/[^a-zA-Z0-9]/g, ""))
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

const AVATAR_TONES = [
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
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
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

interface GuestDraftPin {
  x: number;
  y: number;
  anchorNodeId: string | null;
}

export function ClientPrototypeViewer({ initialDoc }: ClientPrototypeViewerProps) {
  const [doc] = useState<DesignDocument>(initialDoc);
  const [comments, setComments] = useState<CommentThread[]>(initialDoc.comments ?? []);
  const [activePageId, setActivePageId] = useState<string>(
    initialDoc.pages[0]?.id ?? ""
  );
  const [viewportMode, setViewportMode] = useState<ViewportMode>("fit");
  const [windowWidth, setWindowWidth] = useState<number>(1440);

  // Page navigation transition state
  const [transitionPhase, setTransitionPhase] = useState<TransitionPhase>("idle");
  const [highlightHotspots, setHighlightHotspots] = useState(false);

  // Review UI state
  const [pageMenuOpen, setPageMenuOpen] = useState(false);
  const [commentMode, setCommentMode] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [commentFilter, setCommentFilter] = useState<CommentFilter>("open");
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [draftPin, setDraftPin] = useState<GuestDraftPin | null>(null);

  // Guest identity & forms
  const [guestName, setGuestName] = useState("");
  const [draftText, setDraftText] = useState("");
  const [replyText, setReplyText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const artboardRef = useRef<HTMLDivElement | null>(null);
  const draftTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const guestNameInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hotspotTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2400);
  }, []);

  // Load saved guest reviewer name + track window width for Fit mode
  useEffect(() => {
    setGuestName(loadGuestName());
    const updateWidth = () => setWindowWidth(window.innerWidth);
    updateWidth();
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  // Dynamically load any extra Google Fonts referenced in the document
  useEffect(() => {
    const fonts = new Set<string>();
    for (const t of doc.tokens.typography) {
      if (t.fontFamily && !PRELOADED_FONTS.has(t.fontFamily)) {
        fonts.add(t.fontFamily);
      }
    }
    for (const n of Object.values(doc.nodes)) {
      const fam = n.text?.style.fontFamily;
      if (fam && !PRELOADED_FONTS.has(fam)) {
        fonts.add(fam);
      }
    }
    if (fonts.size === 0) return;

    const query = Array.from(fonts)
      .map((f) => `family=${encodeURIComponent(f)}:ital,wght@0,300..800;1,300..800`)
      .join("&");
    const linkId = "atelier-prototype-extra-fonts";
    let link = document.getElementById(linkId) as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement("link");
      link.id = linkId;
      link.rel = "stylesheet";
      document.head.appendChild(link);
    }
    link.href = `https://fonts.googleapis.com/css2?${query}&display=swap`;
  }, [doc]);

  // Keyboard shortcuts: C to toggle Comment Mode, Escape to dismiss
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        if (draftPin) {
          setDraftPin(null);
        } else if (activeThreadId) {
          setActiveThreadId(null);
        } else if (pageMenuOpen) {
          setPageMenuOpen(false);
        } else if (commentMode) {
          setCommentMode(false);
        }
        return;
      }

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === "c") {
        e.preventDefault();
        setCommentMode((prev) => {
          const next = !prev;
          if (!next) setDraftPin(null);
          return next;
        });
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commentMode, draftPin, activeThreadId, pageMenuOpen]);

  // Focus composer input when draft pin opens
  useEffect(() => {
    if (!draftPin) return;
    requestAnimationFrame(() => {
      if (!guestName.trim()) {
        guestNameInputRef.current?.focus();
      } else {
        draftTextareaRef.current?.focus();
      }
    });
  }, [draftPin, guestName]);

  const activePage = useMemo(
    () => doc.pages.find((p) => p.id === activePageId) ?? doc.pages[0],
    [doc.pages, activePageId]
  );

  // Effective breakpoint resolved from viewportMode (or responsive window width in Fit mode)
  const effectiveBreakpoint: BreakpointKey = useMemo(() => {
    if (viewportMode !== "fit") return viewportMode;
    const available = drawerOpen ? Math.max(360, windowWidth - 340) : windowWidth;
    if (available < 640) return "mobile";
    if (available < 1024) return "tablet";
    return "desktop";
  }, [viewportMode, windowWidth, drawerOpen]);

  const artboardWidthPx = useMemo(() => {
    if (viewportMode === "fit") return null;
    return BREAKPOINT_WIDTHS[viewportMode];
  }, [viewportMode]);

  const compiledCss = useMemo(() => {
    const vars = compileTokensToCssVariables(doc.tokens, ".prototype-doc-root");
    const states = compileInteractiveStateCss(doc.nodes, ".prototype-doc-root");
    return `${vars}\n\n${states}`;
  }, [doc.tokens, doc.nodes]);

  // Comments visible on the current page & breakpoint
  const visiblePageThreads = useMemo(() => {
    if (!activePage) return [];
    return comments
      .filter((c) => c.pageId === activePage.id && c.breakpoint === effectiveBreakpoint)
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
  }, [comments, activePage, effectiveBreakpoint]);

  const commentCounts = useMemo(() => {
    const open = comments.filter((c) => !c.resolved).length;
    return {
      open,
      resolved: comments.length - open,
      all: comments.length,
    };
  }, [comments]);

  const filteredDrawerThreads = useMemo(() => {
    return comments
      .filter((c) => {
        if (commentFilter === "open") return !c.resolved;
        if (commentFilter === "resolved") return c.resolved;
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }, [comments, commentFilter]);

  // Navigate cleanly with Fade / Slide / Instant transition
  const navigateToPage = useCallback(
    (targetPageId: string, transition: PrototypeInteraction["transition"] = "fade") => {
      const exists = doc.pages.some((p) => p.id === targetPageId);
      if (!exists) return;

      setActiveThreadId(null);
      setDraftPin(null);
      setPageMenuOpen(false);

      if (targetPageId === activePageId) {
        stageRef.current?.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      if (transition === "instant") {
        setActivePageId(targetPageId);
        stageRef.current?.scrollTo({ top: 0, behavior: "auto" });
        return;
      }

      setTransitionPhase(transition === "slide" ? "out-slide" : "out-fade");
      window.setTimeout(() => {
        setActivePageId(targetPageId);
        stageRef.current?.scrollTo({ top: 0, behavior: "auto" });
        if (transition === "slide") {
          setTransitionPhase("in-slide");
          requestAnimationFrame(() => {
            requestAnimationFrame(() => setTransitionPhase("idle"));
          });
        } else {
          setTransitionPhase("idle");
        }
      }, 150);
    },
    [doc.pages, activePageId]
  );

  const handleInteraction = useCallback(
    (interaction: PrototypeInteraction) => {
      if (commentMode) return;

      if (interaction.action === "navigate") {
        navigateToPage(interaction.targetId, interaction.transition);
        return;
      }

      if (interaction.action === "scrollTo") {
        const el = document.getElementById(`proto-node-${interaction.targetId}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        return;
      }

      if (interaction.action === "url" && interaction.targetId.trim()) {
        const raw = interaction.targetId.trim();
        const safeUrl =
          raw.startsWith("http://") || raw.startsWith("https://")
            ? raw
            : `https://${raw}`;
        window.open(safeUrl, "_blank", "noopener,noreferrer");
      }
    },
    [commentMode, navigateToPage]
  );

  // Clicking non-interactive area: in comment mode, drop pin; otherwise softly pulse clickable hotspots
  const handleArtboardClick = (e: React.MouseEvent<HTMLDivElement>) => {
    setPageMenuOpen(false);

    if (!commentMode) {
      if (activeThreadId) {
        setActiveThreadId(null);
        return;
      }
      setHighlightHotspots(true);
      if (hotspotTimerRef.current) clearTimeout(hotspotTimerRef.current);
      hotspotTimerRef.current = setTimeout(() => setHighlightHotspots(false), 680);
      return;
    }

    const container = artboardRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const x = Math.round(Math.max(12, Math.min(rect.width - 12, e.clientX - rect.left)));
    const y = Math.round(Math.max(12, e.clientY - rect.top));

    let anchorNodeId: string | null = null;
    if (typeof document !== "undefined" && document.elementsFromPoint) {
      const stack = document.elementsFromPoint(e.clientX, e.clientY);
      for (const el of stack) {
        if (el.hasAttribute("data-proto-comment-ui")) continue;
        const matched = el.closest("[data-node-id]");
        if (matched) {
          anchorNodeId = matched.getAttribute("data-node-id");
          break;
        }
      }
    }

    setActiveThreadId(null);
    setDraftText("");
    setDraftPin({ x, y, anchorNodeId });
  };

  // Refresh comments from disk API
  const refreshComments = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch(
        `/api/share/${encodeURIComponent(doc.shareId)}/comments`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as { comments: CommentThread[] };
        setComments(data.comments ?? []);
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [doc.shareId]);

  // Create new guest comment via Share API
  const handleCreateGuestComment = async () => {
    if (!draftPin || !draftText.trim() || !activePage || isSubmitting) return;
    const finalAuthor = guestName.trim() || "Guest Reviewer";
    persistGuestName(finalAuthor);
    setIsSubmitting(true);

    try {
      const res = await fetch(
        `/api/share/${encodeURIComponent(doc.shareId)}/comments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "create",
            pageId: activePage.id,
            breakpoint: effectiveBreakpoint,
            anchorNodeId: draftPin.anchorNodeId,
            x: draftPin.x,
            y: draftPin.y,
            author: finalAuthor,
            text: draftText.trim(),
          }),
        }
      );

      if (res.ok) {
        const data = (await res.json()) as {
          comments: CommentThread[];
          thread?: CommentThread;
        };
        setComments(data.comments ?? []);
        setDraftPin(null);
        setDraftText("");
        if (data.thread) {
          setActiveThreadId(data.thread.id);
        }
        showToast("Comment pinned & synced");
      } else {
        showToast("Failed to save comment");
      }
    } catch {
      showToast("Network error saving comment");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Reply to an existing thread via Share API
  const handleGuestReply = async (threadId: string) => {
    if (!replyText.trim() || isSubmitting) return;
    const finalAuthor = guestName.trim() || "Guest Reviewer";
    persistGuestName(finalAuthor);
    setIsSubmitting(true);

    try {
      const res = await fetch(
        `/api/share/${encodeURIComponent(doc.shareId)}/comments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "reply",
            threadId,
            author: finalAuthor,
            text: replyText.trim(),
          }),
        }
      );

      if (res.ok) {
        const data = (await res.json()) as { comments: CommentThread[] };
        setComments(data.comments ?? []);
        setReplyText("");
      } else {
        showToast("Failed to post reply");
      }
    } catch {
      showToast("Network error posting reply");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Resolve / Reopen thread via Share API
  const handleToggleResolve = async (thread: CommentThread) => {
    const nextResolved = !thread.resolved;
    setComments((prev) =>
      prev.map((c) => (c.id === thread.id ? { ...c, resolved: nextResolved } : c))
    );

    try {
      const res = await fetch(
        `/api/share/${encodeURIComponent(doc.shareId)}/comments`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ threadId: thread.id, resolved: nextResolved }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as { comments: CommentThread[] };
        setComments(data.comments ?? []);
        showToast(nextResolved ? "Thread resolved" : "Thread reopened");
      }
    } catch {
      // optimistic state kept
    }
  };

  // Click thread in drawer -> switch page & breakpoint if needed, open pin, scroll smoothly
  const handleJumpToThread = (thread: CommentThread) => {
    if (thread.pageId !== activePageId) {
      setActivePageId(thread.pageId);
    }
    if (thread.breakpoint !== effectiveBreakpoint) {
      setViewportMode(thread.breakpoint);
    }
    setDraftPin(null);
    setActiveThreadId(thread.id);

    requestAnimationFrame(() => {
      setTimeout(() => {
        const pinEl = document.querySelector(`[data-proto-pin="${thread.id}"]`);
        if (pinEl) {
          pinEl.scrollIntoView({ behavior: "smooth", block: "center" });
        } else if (stageRef.current) {
          stageRef.current.scrollTo({
            top: Math.max(0, thread.y - 180),
            behavior: "smooth",
          });
        }
      }, 60);
    });
  };

  const transitionStyle: React.CSSProperties = useMemo(() => {
    if (transitionPhase === "out-fade") {
      return {
        opacity: 0,
        transition: "opacity 150ms ease",
      };
    }
    if (transitionPhase === "out-slide") {
      return {
        opacity: 0,
        transform: "translateX(-18px)",
        transition: "opacity 150ms ease, transform 150ms ease",
      };
    }
    if (transitionPhase === "in-slide") {
      return {
        opacity: 0,
        transform: "translateX(18px)",
        transition: "none",
      };
    }
    return {
      opacity: 1,
      transform: "translateX(0px)",
      transition: "opacity 200ms ease, transform 200ms ease",
    };
  }, [transitionPhase]);

  const currentArtboardWidth =
    artboardWidthPx ?? artboardRef.current?.offsetWidth ?? windowWidth;

  return (
    <div className="relative flex h-screen w-screen overflow-hidden bg-[#E5E7EC] text-slate-900">
      {/* Live compiled tokens + interactive :hover/:active/:focus CSS */}
      <style dangerouslySetInnerHTML={{ __html: compiledCss }} />

      {/* Main Scrollable Prototype Stage */}
      <div
        ref={stageRef}
        className="relative flex-1 overflow-y-auto overflow-x-auto scroll-smooth"
      >
        {/* Top Banner when Guest Comment Mode is Active */}
        {commentMode && (
          <div className="sticky top-4 z-40 flex justify-center pointer-events-none px-4">
            <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-indigo-200 bg-white/95 px-3.5 py-1.5 text-[11.5px] font-medium text-indigo-900 shadow-xl backdrop-blur-xl">
              <MessageSquarePlus className="h-3.5 w-3.5 text-indigo-600" />
              <span>Comment Mode — click anywhere on the prototype to pin feedback</span>
              <button
                type="button"
                onClick={() => {
                  setCommentMode(false);
                  setDraftPin(null);
                }}
                className="ml-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors"
              >
                Done (Esc)
              </button>
            </div>
          </div>
        )}

        {/* Centered Artboard Frame */}
        <div
          className={`flex min-h-full justify-center ${
            viewportMode === "fit" ? "p-0 pb-28" : "px-6 pt-8 pb-32"
          }`}
        >
          <div
            ref={artboardRef}
            onClick={handleArtboardClick}
            className={`prototype-doc-root relative bg-white transition-[width] duration-200 ${
              commentMode ? "cursor-crosshair" : ""
            } ${
              viewportMode === "fit"
                ? "w-full min-h-screen"
                : "shrink-0 rounded-xl border border-slate-900/10 shadow-[0_20px_60px_rgba(15,23,42,0.12)]"
            }`}
            style={{
              width: artboardWidthPx ? `${artboardWidthPx}px` : "100%",
              ...transitionStyle,
            }}
          >
            {/* Live HTML/CSS/SVG Prototype Tree */}
            {activePage && (
              <div
                className={
                  viewportMode === "fit"
                    ? "w-full"
                    : "w-full overflow-hidden rounded-xl"
                }
              >
                <PrototypeNodeRenderer
                  nodeId={activePage.rootNodeId}
                  doc={doc}
                  page={activePage}
                  breakpoint={effectiveBreakpoint}
                  onInteraction={handleInteraction}
                  disableInteractions={commentMode}
                  highlightHotspots={highlightHotspots}
                />
              </div>
            )}

            {/* Floating Pinned Comments Layer */}
            <div
              data-proto-comment-ui="true"
              className="pointer-events-none absolute inset-0 z-30"
            >
              {visiblePageThreads.map((thread, idx) => {
                const isActive = activeThreadId === thread.id;
                const flipLeft = thread.x > currentArtboardWidth * 0.58;
                const pinNum = idx + 1;
                const firstAuthor = thread.messages[0]?.author ?? "Reviewer";
                const anchoredNode = thread.anchorNodeId
                  ? doc.nodes[thread.anchorNodeId]
                  : null;

                return (
                  <div
                    key={thread.id}
                    data-proto-pin={thread.id}
                    data-proto-comment-ui="true"
                    className="pointer-events-auto absolute"
                    style={{
                      left: `${Math.min(thread.x, Math.max(20, currentArtboardWidth - 20))}px`,
                      top: `${thread.y}px`,
                      zIndex: isActive ? 60 : 35,
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {/* Teardrop Comment Pin */}
                    <button
                      type="button"
                      onClick={() => {
                        setDraftPin(null);
                        setReplyText("");
                        setActiveThreadId(isActive ? null : thread.id);
                      }}
                      title={`${firstAuthor}: ${thread.messages[0]?.text ?? ""}`}
                      className={`group relative flex h-7 w-7 -translate-y-full items-center justify-center rounded-full rounded-bl-[3px] border text-[11px] font-semibold tabular-nums transition-all duration-150 ${
                        thread.resolved
                          ? isActive
                            ? "border-emerald-500 bg-emerald-600 text-white shadow-lg scale-110"
                            : "border-emerald-300 bg-white text-emerald-700 opacity-85 hover:opacity-100 hover:scale-105 shadow-md"
                          : isActive
                            ? "border-white bg-indigo-600 text-white shadow-[0_0_0_4px_rgba(79,70,229,0.25),0_8px_20px_rgba(15,23,42,0.2)] scale-110"
                            : "border-white bg-indigo-600 text-white shadow-lg hover:scale-110 hover:bg-indigo-700"
                      }`}
                    >
                      {thread.resolved ? (
                        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                      ) : (
                        <span>{pinNum}</span>
                      )}
                      {thread.messages.length > 1 && !thread.resolved && (
                        <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-slate-900/12 bg-white px-1 text-[9px] font-semibold tabular-nums text-slate-800 shadow-xs">
                          {thread.messages.length}
                        </span>
                      )}
                    </button>

                    {/* Floating Thread Reply Popover */}
                    {isActive && (
                      <div
                        className={`absolute -top-8 w-[316px] overflow-hidden rounded-xl border border-slate-900/12 bg-white/98 text-slate-900 shadow-2xl backdrop-blur-xl ${
                          flipLeft ? "right-4" : "left-9"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-slate-900/8 bg-[#F8F9FB] px-3 py-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums ${
                                thread.resolved
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : "bg-indigo-50 text-indigo-700 border border-indigo-200"
                              }`}
                            >
                              {thread.resolved ? (
                                <Check className="h-3 w-3" />
                              ) : (
                                `#${pinNum}`
                              )}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-900">
                              {thread.resolved ? "Resolved" : "Open"}
                            </span>
                            {anchoredNode && (
                              <span className="truncate max-w-[120px] rounded border border-slate-900/8 bg-white px-1.5 py-0.5 text-[10px] text-slate-600">
                                {anchoredNode.name}
                              </span>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleResolve(thread)}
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
                              onClick={() => setActiveThreadId(null)}
                              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-slate-900/6 hover:text-slate-900 transition-colors"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Messages */}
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
                                  <span className="truncate text-[11px] font-semibold text-slate-900">
                                    {msg.author}
                                  </span>
                                  <span className="shrink-0 text-[10px] tabular-nums text-slate-400">
                                    {formatRelativeTime(msg.createdAt)}
                                  </span>
                                </div>
                                <p className="mt-1 whitespace-pre-wrap break-words text-[12px] leading-[1.45] text-slate-600">
                                  {msg.text}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Guest Reply Box */}
                        <div className="space-y-2 border-t border-slate-900/8 bg-[#F8F9FB] p-2.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              Name
                            </span>
                            <input
                              type="text"
                              value={guestName}
                              onChange={(e) => setGuestName(e.target.value)}
                              onBlur={() => persistGuestName(guestName)}
                              placeholder="Your Name (e.g. Alex)"
                              className="flex-1 rounded border border-slate-900/10 bg-white px-2 py-0.5 text-[11px] text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500"
                            />
                          </div>
                          <div className="flex items-end gap-1.5">
                            <textarea
                              rows={2}
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              onKeyDown={(e) => {
                                if (
                                  e.key === "Enter" &&
                                  (e.metaKey || e.ctrlKey || !e.shiftKey)
                                ) {
                                  e.preventDefault();
                                  void handleGuestReply(thread.id);
                                }
                              }}
                              placeholder="Add a reply..."
                              className="min-h-[34px] flex-1 resize-none rounded-lg border border-slate-900/10 bg-white px-2.5 py-1.5 text-[12px] text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500"
                            />
                            <button
                              type="button"
                              disabled={!replyText.trim() || isSubmitting}
                              onClick={() => void handleGuestReply(thread.id)}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
                              title="Send reply"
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

              {/* Floating New Guest Comment Composer */}
              {draftPin && (
                <div
                  data-proto-comment-ui="true"
                  className="pointer-events-auto absolute z-[70]"
                  style={{
                    left: `${draftPin.x}px`,
                    top: `${draftPin.y}px`,
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex h-7 w-7 -translate-y-full items-center justify-center rounded-full rounded-bl-[3px] border border-white bg-indigo-600 text-white shadow-[0_0_0_4px_rgba(79,70,229,0.25),0_8px_20px_rgba(15,23,42,0.2)]">
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                  </div>

                  <div
                    className={`absolute -top-8 w-[310px] overflow-hidden rounded-xl border border-indigo-200 bg-white/98 text-slate-900 shadow-2xl backdrop-blur-xl ${
                      draftPin.x > currentArtboardWidth * 0.58 ? "right-4" : "left-9"
                    }`}
                  >
                    <div className="flex items-center justify-between border-b border-slate-900/8 bg-[#F8F9FB] px-3 py-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-600" />
                        <span className="text-[11px] font-semibold text-slate-900">
                          Pin Feedback
                        </span>
                        {draftPin.anchorNodeId && doc.nodes[draftPin.anchorNodeId] && (
                          <span className="truncate rounded border border-slate-900/8 bg-white px-1.5 py-0.5 text-[10px] text-slate-600">
                            {doc.nodes[draftPin.anchorNodeId].name}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setDraftPin(null)}
                        className="flex h-5 w-5 items-center justify-center rounded text-slate-500 hover:bg-slate-900/6 hover:text-slate-900"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="space-y-2.5 p-3">
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Your Name
                        </label>
                        <input
                          ref={guestNameInputRef}
                          type="text"
                          value={guestName}
                          onChange={(e) => setGuestName(e.target.value)}
                          onBlur={() => persistGuestName(guestName)}
                          placeholder="e.g. Sora (Client)"
                          className="w-full rounded-lg border border-slate-900/10 bg-[#F4F5F8] px-2.5 py-1.5 text-[12px] text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:bg-white"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Comment
                        </label>
                        <textarea
                          ref={draftTextareaRef}
                          rows={3}
                          value={draftText}
                          onChange={(e) => setDraftText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                              e.preventDefault();
                              void handleCreateGuestComment();
                            }
                          }}
                          placeholder="Share feedback on this layout, copy, or interaction..."
                          className="w-full resize-none rounded-lg border border-slate-900/10 bg-[#F4F5F8] px-2.5 py-2 text-[12px] leading-[1.45] text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:bg-white"
                        />
                      </div>

                      <div className="flex items-center justify-between pt-0.5">
                        <span className="flex items-center gap-1 text-[10px] text-slate-400">
                          <CornerDownLeft className="h-3 w-3" />
                          <span>⌘Enter</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDraftPin(null)}
                            className="rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-900/6 hover:text-slate-900"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={!draftText.trim() || isSubmitting}
                            onClick={() => void handleCreateGuestComment()}
                            className="rounded-lg bg-indigo-600 px-3 py-1 text-[11px] font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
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
          </div>
        </div>
      </div>

      {/* Collapsible Right Review Comments Drawer */}
      {drawerOpen && (
        <aside className="z-40 flex h-full w-[332px] shrink-0 flex-col border-l border-slate-900/10 bg-white text-slate-900 shadow-[-16px_0_48px_rgba(15,23,42,0.10)]">
          <div className="flex items-center justify-between border-b border-slate-900/8 px-4 py-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-indigo-600" />
              <span className="text-[12.5px] font-semibold tracking-tight text-slate-900">
                Review Comments
              </span>
              <span className="rounded-full border border-slate-900/8 bg-[#F4F5F8] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-600">
                {commentCounts.open} open
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void refreshComments()}
                title="Refresh comments"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-900/6 hover:text-slate-900 transition-colors"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                />
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                title="Close drawer"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-900/6 hover:text-slate-900 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="border-b border-slate-900/8 px-3 py-2.5">
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-900/10 bg-[#F4F5F8] p-0.5">
              {(
                [
                  { id: "open", label: "Open", count: commentCounts.open },
                  { id: "resolved", label: "Resolved", count: commentCounts.resolved },
                  { id: "all", label: "All", count: commentCounts.all },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCommentFilter(tab.id)}
                  className={`flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-semibold transition-colors ${
                    commentFilter === tab.id
                      ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-900/10"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="text-[10px] tabular-nums opacity-70">
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Comments List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-900/8">
            {filteredDrawerThreads.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-slate-900/10 bg-[#F4F5F8] text-slate-400">
                  <MessageSquare className="h-4 w-4" />
                </div>
                <p className="text-[12px] font-semibold text-slate-800">
                  No {commentFilter === "all" ? "" : `${commentFilter} `}comments
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  Press <kbd className="rounded border border-slate-900/10 bg-[#F4F5F8] px-1 py-0.5 font-mono text-[10px] text-slate-700">C</kbd> or click Comment Mode in the floating pill to pin feedback anywhere.
                </p>
              </div>
            ) : (
              filteredDrawerThreads.map((thread) => {
                const first = thread.messages[0];
                const page = doc.pages.find((p) => p.id === thread.pageId);
                const isSelected = activeThreadId === thread.id;
                const replies = Math.max(0, thread.messages.length - 1);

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
                    className={`group cursor-pointer px-4 py-3 transition-colors ${
                      isSelected ? "bg-indigo-50/75" : "hover:bg-[#F8F9FB]"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold ${
                          thread.resolved
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : getAvatarTone(first?.author ?? "Guest")
                        }`}
                      >
                        {thread.resolved ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          getInitials(first?.author ?? "?")
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[11.5px] font-semibold text-slate-900">
                            {first?.author ?? "Guest Reviewer"}
                          </span>
                          <span className="shrink-0 text-[10px] tabular-nums text-slate-400">
                            {formatRelativeTime(thread.createdAt)}
                          </span>
                        </div>

                        <p className="mt-1 line-clamp-2 text-[11.5px] leading-[1.45] text-slate-600">
                          {first?.text}
                        </p>

                        <div className="mt-2 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="truncate rounded border border-slate-900/8 bg-[#F4F5F8] px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                              {page?.name ?? "Page"}
                            </span>
                            <span className="rounded border border-slate-900/8 bg-[#F4F5F8] px-1.5 py-0.5 text-[10px] capitalize text-slate-500">
                              {thread.breakpoint}
                            </span>
                            {replies > 0 && (
                              <span className="text-[10px] tabular-nums text-slate-500">
                                {replies} {replies === 1 ? "reply" : "replies"}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleToggleResolve(thread);
                            }}
                            title={thread.resolved ? "Reopen" : "Resolve"}
                            className="opacity-0 group-hover:opacity-100 flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-emerald-50 hover:text-emerald-600 transition-all"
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

          {/* Drawer Footer CTA */}
          <div className="border-t border-slate-900/8 bg-[#F8F9FB] p-3">
            <button
              type="button"
              onClick={() => {
                setCommentMode(true);
                showToast("Click anywhere on the prototype to pin feedback");
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2 text-[11.5px] font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span>Pin New Comment</span>
            </button>
          </div>
        </aside>
      )}

      {/* Minimal Floating Bottom Review Pill (Crisp Frosted White Studio Pill) */}
      <div
        className="pointer-events-none fixed bottom-5 z-50 flex justify-center px-4 transition-all duration-200"
        style={{
          left: 0,
          right: drawerOpen ? "332px" : 0,
        }}
      >
        <div className="pointer-events-auto relative flex items-center gap-1.5 rounded-full border border-slate-900/12 bg-white/95 px-2.5 py-1.5 text-slate-800 shadow-2xl backdrop-blur-xl">
          {/* Project Name + Page Switcher Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setPageMenuOpen((v) => !v)}
              className="flex items-center gap-2 rounded-full px-2.5 py-1 text-[11.5px] font-medium text-slate-900 hover:bg-slate-900/6 transition-colors"
            >
              <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-600 shadow-[0_0_8px_rgba(79,70,229,0.55)]" />
              <span className="hidden sm:inline max-w-[150px] truncate text-slate-500">
                {doc.name}
              </span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <span className="max-w-[130px] truncate font-semibold text-slate-900">
                {activePage?.name ?? "Home"}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>

            {pageMenuOpen && (
              <div className="absolute bottom-full left-0 mb-2.5 w-56 overflow-hidden rounded-xl border border-slate-900/12 bg-white/98 p-1 text-slate-900 shadow-2xl backdrop-blur-xl">
                <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Prototype Pages ({doc.pages.length})
                </div>
                {doc.pages.map((p) => {
                  const isCurrent = p.id === activePage?.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => navigateToPage(p.id, "fade")}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] transition-colors ${
                        isCurrent
                          ? "bg-indigo-50 text-indigo-800"
                          : "text-slate-700 hover:bg-[#F4F5F8]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{p.name}</div>
                        <div className="truncate font-mono text-[10px] text-slate-400">
                          {p.slug}
                        </div>
                      </div>
                      {isCurrent && <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="h-4 w-px bg-slate-900/10" />

          {/* Viewport Switcher (Desktop / Tablet / Mobile / Fit) */}
          <div className="flex items-center gap-0.5 rounded-full border border-slate-900/8 bg-[#F4F5F8] p-0.5">
            {(
              [
                { id: "desktop", label: "Desktop 1440", icon: Monitor },
                { id: "tablet", label: "Tablet 834", icon: Tablet },
                { id: "mobile", label: "Mobile 390", icon: Smartphone },
                { id: "fit", label: "Fit Width", icon: Maximize2 },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = viewportMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setViewportMode(id)}
                  title={label}
                  className={`flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-semibold transition-all ${
                    active
                      ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-900/10"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">
                    {id === "fit"
                      ? "Fit"
                      : id === "desktop"
                        ? "1440"
                        : id === "tablet"
                          ? "834"
                          : "390"}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="h-4 w-px bg-slate-900/10" />

          {/* Comment Mode Toggle (C) */}
          <button
            type="button"
            onClick={() => {
              setCommentMode((prev) => {
                const next = !prev;
                if (!next) setDraftPin(null);
                return next;
              });
            }}
            title="Toggle Comment Mode (C)"
            className={`flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-semibold transition-all ${
              commentMode
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-700 hover:bg-slate-900/6 hover:text-slate-900"
            }`}
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Comment</span>
            <kbd
              className={`rounded px-1 py-0.2 font-mono text-[9.5px] ${
                commentMode
                  ? "bg-white/20 text-white"
                  : "bg-slate-900/8 text-slate-500"
              }`}
            >
              C
            </kbd>
          </button>

          {/* Comments Drawer Toggle + Open Count */}
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            title="Toggle Comments Drawer"
            className={`flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-semibold transition-colors ${
              drawerOpen
                ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200"
                : "text-slate-700 hover:bg-slate-900/6 hover:text-slate-900"
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span className="tabular-nums">{commentCounts.open}</span>
          </button>

          <div className="hidden sm:block h-4 w-px bg-slate-900/10" />

          {/* Subtle Open in Studio Link */}
          <Link
            href="/"
            className="hidden sm:flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-900/6 hover:text-slate-900 transition-colors"
          >
            <span>Open in Studio</span>
            <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* Subtle Floating Toast */}
      {toast && (
        <div className="pointer-events-none fixed bottom-20 left-1/2 z-50 -translate-x-1/2">
          <div className="rounded-full border border-slate-900/12 bg-white/95 px-3.5 py-1.5 text-[11.5px] font-semibold text-slate-900 shadow-xl backdrop-blur-md">
            {toast}
          </div>
        </div>
      )}
    </div>
  );
}
