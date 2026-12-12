import { NextResponse } from "next/server";
import { createProject, listProjects } from "@/lib/storage/repository";

export async function GET() {
  const projects = await listProjects();
  return NextResponse.json({ projects });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { mode?: "starter" | "blank"; name?: string };
    const doc = await createProject(body.mode ?? "blank", body.name);
    return NextResponse.json({ project: doc }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create project" },
      { status: 400 }
    );
  }
}
