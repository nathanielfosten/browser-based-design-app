import { NextResponse } from "next/server";
import { getProjectByShareId } from "@/lib/storage/repository";

export async function GET(
  _req: Request,
  context: { params: Promise<{ shareId: string }> }
) {
  const { shareId } = await context.params;
  const project = await getProjectByShareId(shareId);
  if (!project) {
    return NextResponse.json({ error: "Shared prototype not found" }, { status: 404 });
  }
  return NextResponse.json({ project });
}
