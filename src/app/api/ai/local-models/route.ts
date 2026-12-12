import { NextResponse } from "next/server";
import { discoverLocalEndpoints } from "@/lib/local-llm";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const baseUrl = searchParams.get("baseUrl") ?? process.env.LOCAL_LLM_BASE_URL ?? undefined;
  const model = searchParams.get("model") ?? process.env.LOCAL_LLM_MODEL ?? undefined;

  const discovery = await discoverLocalEndpoints(baseUrl, model);
  return NextResponse.json(discovery);
}
