import { NextResponse } from "next/server";
import {
  addCommentReplyByShareId,
  addCommentThreadByShareId,
  getProjectByShareId,
  setCommentResolvedByShareId,
} from "@/lib/storage/repository";
import type { BreakpointKey, CommentThread } from "@/types/document";

export async function GET(
  _req: Request,
  context: { params: Promise<{ shareId: string }> }
) {
  const { shareId } = await context.params;
  const project = await getProjectByShareId(shareId);
  if (!project) {
    return NextResponse.json({ error: "Shared prototype not found" }, { status: 404 });
  }
  return NextResponse.json({ comments: project.comments });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ shareId: string }> }
) {
  const { shareId } = await context.params;
  try {
    const body = (await req.json()) as {
      action?: "create" | "reply";
      threadId?: string;
      pageId?: string;
      breakpoint?: BreakpointKey;
      anchorNodeId?: string | null;
      x?: number;
      y?: number;
      author: string;
      text: string;
    };

    if (!body.text?.trim()) {
      return NextResponse.json({ error: "Comment text is required" }, { status: 400 });
    }

    const author = body.author?.trim() || "Guest Reviewer";
    const now = new Date().toISOString();

    if (body.action === "reply" && body.threadId) {
      const comments = await addCommentReplyByShareId(shareId, body.threadId, {
        id: `msg-${Math.random().toString(36).slice(2, 9)}`,
        author,
        text: body.text.trim(),
        createdAt: now,
      });
      if (!comments) {
        return NextResponse.json({ error: "Shared prototype not found" }, { status: 404 });
      }
      return NextResponse.json({ comments });
    }

    const thread: CommentThread = {
      id: `cmt-${Math.random().toString(36).slice(2, 9)}`,
      pageId: body.pageId ?? "page-home",
      breakpoint: body.breakpoint ?? "desktop",
      anchorNodeId: body.anchorNodeId ?? null,
      x: typeof body.x === "number" ? body.x : 120,
      y: typeof body.y === "number" ? body.y : 120,
      resolved: false,
      createdAt: now,
      messages: [
        {
          id: `msg-${Math.random().toString(36).slice(2, 9)}`,
          author,
          text: body.text.trim(),
          createdAt: now,
        },
      ],
    };

    const comments = await addCommentThreadByShareId(shareId, thread);
    if (!comments) {
      return NextResponse.json({ error: "Shared prototype not found" }, { status: 404 });
    }
    return NextResponse.json({ comments, thread }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save comment" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ shareId: string }> }
) {
  const { shareId } = await context.params;
  try {
    const body = (await req.json()) as { threadId: string; resolved: boolean };
    const comments = await setCommentResolvedByShareId(
      shareId,
      body.threadId,
      Boolean(body.resolved)
    );
    if (!comments) {
      return NextResponse.json({ error: "Shared prototype not found" }, { status: 404 });
    }
    return NextResponse.json({ comments });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update comment" },
      { status: 500 }
    );
  }
}
