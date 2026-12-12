import { NextResponse } from "next/server";
import {
  deleteProject,
  getDefaultProject,
  getProject,
  saveProject,
} from "@/lib/storage/repository";
import type { DesignDocument } from "@/types/document";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (id === "default") {
    const project = await getDefaultProject();
    return NextResponse.json({ project });
  }
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }
  return NextResponse.json({ project });
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  try {
    const body = (await req.json()) as { project: DesignDocument };
    if (!body?.project || body.project.id !== id) {
      return NextResponse.json({ error: "Project ID mismatch" }, { status: 400 });
    }
    const saved = await saveProject(body.project);
    return NextResponse.json({ project: saved });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save project" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ok = await deleteProject(id);
  if (!ok) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
