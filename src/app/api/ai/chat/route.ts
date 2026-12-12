import { NextResponse } from "next/server";
import { generateObject } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type {
  AIProviderSettings,
  ComponentDefinition,
  DesignTokens,
  SceneNode,
  StudioSpace,
} from "@/types/document";
import { createDefaultTokens } from "@/data/starter-project";
import {
  aiBlueprintSchema,
  generateLocalThreeVariations,
  hydrateAiBlueprintToNodes,
  type AIVariationContext,
} from "@/lib/ai-variations";

interface ChatRequestBody {
  prompt?: string;
  context?: {
    space?: StudioSpace;
    pageId?: string;
    targetParentId?: string | null;
    replaceNodeId?: string | null;
    selectedNode?: SceneNode | null;
    tokens?: DesignTokens;
    components?: Record<string, ComponentDefinition>;
  };
  aiSettings?: Partial<AIProviderSettings>;
}

type ResolvedProvider =
  | { kind: "anthropic"; apiKey: string; modelId: string; label: string }
  | { kind: "google"; apiKey: string; modelId: string; label: string }
  | { kind: "openai"; apiKey: string; modelId: string; label: string }
  | { kind: "local"; label: "Local Studio" };

function resolveProvider(settings?: Partial<AIProviderSettings>): ResolvedProvider {
  const pref = settings?.provider ?? "auto";
  const byokKey = settings?.apiKey?.trim() ?? "";
  const modelOverride = settings?.model?.trim() ?? "";

  if (pref === "local") {
    return { kind: "local", label: "Local Studio" };
  }

  const envAnthropic = process.env.ANTHROPIC_API_KEY?.trim() ?? "";
  const envGoogle = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ?? "";
  const envOpenAI = process.env.OPENAI_API_KEY?.trim() ?? "";

  if (pref === "anthropic") {
    const key = byokKey || envAnthropic;
    if (key) {
      return {
        kind: "anthropic",
        apiKey: key,
        modelId: modelOverride || "claude-3-5-sonnet-latest",
        label: "Claude",
      };
    }
  }

  if (pref === "google") {
    const key = byokKey || envGoogle;
    if (key) {
      return {
        kind: "google",
        apiKey: key,
        modelId: modelOverride || "gemini-2.5-flash",
        label: "Gemini",
      };
    }
  }

  if (pref === "openai") {
    const key = byokKey || envOpenAI;
    if (key) {
      return {
        kind: "openai",
        apiKey: key,
        modelId: modelOverride || "gpt-4o-mini",
        label: "OpenAI",
      };
    }
  }

  // Auto mode: detect BYOK key prefix first, then check .env.local keys in priority order
  if (byokKey) {
    if (byokKey.startsWith("sk-ant-")) {
      return {
        kind: "anthropic",
        apiKey: byokKey,
        modelId: modelOverride || "claude-3-5-sonnet-latest",
        label: "Claude",
      };
    }
    if (byokKey.startsWith("AIza")) {
      return {
        kind: "google",
        apiKey: byokKey,
        modelId: modelOverride || "gemini-2.5-flash",
        label: "Gemini",
      };
    }
    return {
      kind: "openai",
      apiKey: byokKey,
      modelId: modelOverride || "gpt-4o-mini",
      label: "OpenAI",
    };
  }

  if (envAnthropic) {
    return {
      kind: "anthropic",
      apiKey: envAnthropic,
      modelId: modelOverride || "claude-3-5-sonnet-latest",
      label: "Claude",
    };
  }
  if (envGoogle) {
    return {
      kind: "google",
      apiKey: envGoogle,
      modelId: modelOverride || "gemini-2.5-flash",
      label: "Gemini",
    };
  }
  if (envOpenAI) {
    return {
      kind: "openai",
      apiKey: envOpenAI,
      modelId: modelOverride || "gpt-4o-mini",
      label: "OpenAI",
    };
  }

  return { kind: "local", label: "Local Studio" };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ChatRequestBody;
    const prompt = body.prompt?.trim();
    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }

    const context: AIVariationContext = {
      space: body.context?.space ?? "pages",
      pageId: body.context?.pageId ?? "page-home",
      targetParentId: body.context?.targetParentId ?? null,
      replaceNodeId: body.context?.replaceNodeId ?? null,
      selectedNode: body.context?.selectedNode ?? null,
      tokens: body.context?.tokens ?? createDefaultTokens(),
      components: body.context?.components ?? {},
    };

    const resolved = resolveProvider(body.aiSettings);

    if (resolved.kind === "local") {
      const localResult = generateLocalThreeVariations(prompt, context);
      return NextResponse.json(localResult);
    }

    try {
      const model =
        resolved.kind === "anthropic"
          ? createAnthropic({ apiKey: resolved.apiKey })(resolved.modelId)
          : resolved.kind === "google"
            ? createGoogleGenerativeAI({ apiKey: resolved.apiKey })(resolved.modelId)
            : createOpenAI({ apiKey: resolved.apiKey })(resolved.modelId);

      const tokenSummary = [
        `Colors: ${context.tokens.colors.map((c) => `${c.name}(${c.cssVar}=${c.value})`).join(", ")}`,
        `Typography: ${context.tokens.typography.map((t) => `${t.name}(${t.fontFamily} ${t.fontSize}px)`).join(", ")}`,
        `Components: ${Object.values(context.components ?? {}).map((c) => c.name).join(", ") || "None"}`,
      ].join("\n");

      const selectionInfo = context.selectedNode
        ? `Currently selected layer: "${context.selectedNode.name}" (${context.selectedNode.type}).`
        : `Active space: ${context.space}, Page: ${context.pageId}.`;

      const systemPrompt = [
        "You are Atelier's Principal Design Director & Frontend Architect.",
        "Your mandate: ALWAYS produce exactly 3 visually distinct, studio-grade UI layout variations (Option A: editorial, Option B: minimal, Option C: bold).",
        "All copy should feel crisp, authentic, product-ready (never lorem ipsum), and tailored specifically to the user's request.",
        "Vary layoutMode across the 3 variations (e.g. grid-3, grid-2, split, centered, bento, strip) so the designer has genuinely different architectural choices to compare side by side.",
        selectionInfo,
        "Active Design System Tokens:",
        tokenSummary,
      ].join("\n");

      const { object } = await generateObject({
        model,
        schema: aiBlueprintSchema,
        system: systemPrompt,
        prompt: `Design 3 distinct art-directed variations for: "${prompt}"`,
      });

      const hydrated = hydrateAiBlueprintToNodes(
        object,
        prompt,
        context,
        resolved.label
      );

      return NextResponse.json(hydrated);
    } catch (llmError) {
      console.warn(
        `[Atelier AI] Provider ${resolved.label} failed, falling back to Local Studio Engine:`,
        llmError
      );
      const fallback = generateLocalThreeVariations(prompt, context);
      return NextResponse.json({
        ...fallback,
        provider: "Local Studio (Fallback)",
      });
    }
  } catch (err) {
    console.error("[Atelier AI] Unexpected error:", err);
    const fallback = generateLocalThreeVariations("Custom section", {
      space: "pages",
      pageId: "page-home",
      targetParentId: null,
      tokens: createDefaultTokens(),
    });
    return NextResponse.json(fallback);
  }
}
