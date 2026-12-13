import { NextResponse } from "next/server";
import { generateText } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type {
  AIProviderSettings,
  ComponentDefinition,
  DesignTokens,
  DirectNodePatch,
  SceneNode,
} from "@/types/document";
import { createDefaultTokens } from "@/data/starter-project";
import {
  callLocalQwenDirectPatches,
  enforceTargetStateOnPatches,
  parseDeterministicDirectPatches,
  resolveStructuralPatchOps,
  type AnnotationApplyResult,
  type AnnotationEditItem,
} from "@/lib/direct-component-editor";
import {
  formatComponentCatalogForPrompt,
  type ComponentCatalogEntry,
} from "@/lib/freeform-ai-tree";
import {
  DEFAULT_MLX_BASE_URL,
  DEFAULT_MLX_MODEL_ID,
  discoverLocalEndpoints,
  extractJsonFromLlmOutput,
} from "@/lib/local-llm";

interface EditComponentRequest {
  componentId?: string | null;
  componentName?: string;
  subtreeNodes?: Record<string, SceneNode>;
  annotations?: AnnotationEditItem[];
  tokens?: DesignTokens;
  componentCatalog?: ComponentCatalogEntry[];
  components?: Record<string, ComponentDefinition>;
  aiSettings?: Partial<AIProviderSettings>;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as EditComponentRequest;
    const componentId = body.componentId ?? null;
    const componentName = body.componentName ?? "Component";
    const subtreeNodes = body.subtreeNodes ?? {};
    const annotations = Array.isArray(body.annotations) ? body.annotations : [];
    const tokens = body.tokens ?? createDefaultTokens();
    const componentCatalog = Array.isArray(body.componentCatalog) ? body.componentCatalog : [];
    const components = body.components ?? undefined;

    if (annotations.length === 0) {
      return NextResponse.json({ error: "No annotations provided" }, { status: 400 });
    }

    const allPatches: DirectNodePatch[] = [];
    const results: AnnotationApplyResult["results"] = [];
    const remainingForLlm: AnnotationEditItem[] = [];

    // 1. Apply deterministic direct edits immediately (100% accurate, <5ms, works offline/online)
    for (const ann of annotations) {
      const det = parseDeterministicDirectPatches(
        ann,
        subtreeNodes,
        tokens,
        componentCatalog,
        componentId,
        components
      );
      if (det && det.patches.length > 0) {
        allPatches.push(...det.patches);
        results.push({
          annotationId: ann.id,
          status: "applied",
          summary: det.summary,
        });
      } else {
        remainingForLlm.push(ann);
      }
    }

    if (remainingForLlm.length === 0) {
      return NextResponse.json({
        patches: allPatches,
        results,
        provider: "Direct Patch Engine",
      } satisfies AnnotationApplyResult);
    }

    // 2. For creative / nuanced annotations, route to live Apple MLX Qwen 4 or configured cloud provider
    const settings = body.aiSettings;
    const pref = settings?.provider ?? "local-qwen";
    const byokKey = settings?.apiKey?.trim() ?? "";
    const modelOverride = settings?.model?.trim() ?? "";
    const baseUrlOverride =
      settings?.baseUrl?.trim() ||
      process.env.STUDIO_MLX_ORIGIN?.trim() ||
      process.env.LOCAL_LLM_BASE_URL?.trim() ||
      "";

    let llmProviderLabel = "Direct Patch Engine";

    try {
      if (pref === "anthropic" || pref === "google" || pref === "openai") {
        const envKey =
          pref === "anthropic"
            ? process.env.ANTHROPIC_API_KEY
            : pref === "google"
              ? process.env.GOOGLE_GENERATIVE_AI_API_KEY
              : process.env.OPENAI_API_KEY;
        const apiKey = byokKey || envKey?.trim() || "";
        if (apiKey) {
          const model =
            pref === "anthropic"
              ? createAnthropic({ apiKey })(modelOverride || "claude-3-5-sonnet-latest")
              : pref === "google"
                ? createGoogleGenerativeAI({ apiKey })(modelOverride || "gemini-2.5-flash")
                : createOpenAI({ apiKey })(modelOverride || "gpt-4o-mini");

          const { text } = await generateText({
            model,
            system:
              'Apply surgical JSON patches to the specified nodeIds. Return ONLY valid JSON: {"patches":[{"nodeId":"...","styles":{...},"stateStyles":{"hover":{...}},"text":{...},"stack":{...},"grid":{...},"replaceWithInstance":{"componentId":"...","propOverrides":{...}},"cloneChild":{"sourceNodeId":"...","name":"...","textOverrides":["..."]},"appendNodes":[{...}]}],"summaries":{"<annotationId>":"short summary"}}.\nUse `cloneChild` to add a style-matched sibling card/tier with fresh copy, or `appendNodes` to generate brand-new Auto Layout elements.\nReusable Component Library:\n' +
              formatComponentCatalogForPrompt(componentCatalog, componentId),
            prompt: JSON.stringify({
              componentName,
              annotations: remainingForLlm,
              nodes: Object.values(subtreeNodes),
            }),
          });
          const parsed = extractJsonFromLlmOutput(text) as {
            patches?: unknown[];
            summaries?: Record<string, string>;
          };
          const valid = enforceTargetStateOnPatches(
            resolveStructuralPatchOps(
              Array.isArray(parsed?.patches) ? parsed.patches : [],
              subtreeNodes,
              tokens,
              components
            ),
            remainingForLlm,
            subtreeNodes
          );
          allPatches.push(...valid);
          llmProviderLabel = pref === "anthropic" ? "Claude" : pref === "google" ? "Gemini" : "OpenAI";
          for (const ann of remainingForLlm) {
            results.push({
              annotationId: ann.id,
              status: valid.length > 0 ? "applied" : "error",
              summary:
                parsed?.summaries?.[ann.id] ??
                (valid.length > 0 ? `Updated ${ann.targetNodeName}` : "No matching patch produced"),
            });
          }
          return NextResponse.json({
            patches: allPatches,
            results,
            provider: llmProviderLabel,
          } satisfies AnnotationApplyResult);
        }
      }

      if (pref !== "local") {
        const discovery = await discoverLocalEndpoints(
          baseUrlOverride || DEFAULT_MLX_BASE_URL,
          modelOverride || DEFAULT_MLX_MODEL_ID
        );
        const targetBase = discovery.best?.baseUrl ?? (baseUrlOverride || DEFAULT_MLX_BASE_URL);
        const targetModel = discovery.best?.model ?? (modelOverride || DEFAULT_MLX_MODEL_ID);
        llmProviderLabel = discovery.best?.displayLabel ?? `Qwen MLX (${targetModel})`;

        const llmRes = await callLocalQwenDirectPatches({
          baseUrl: targetBase,
          modelId: targetModel,
          apiKey: byokKey || "local-mlx",
          componentName,
          activeComponentId: componentId,
          subtreeNodes,
          annotations: remainingForLlm,
          tokens,
          componentCatalog,
          components,
        });

        allPatches.push(...llmRes.patches);
        for (const ann of remainingForLlm) {
          results.push({
            annotationId: ann.id,
            status: llmRes.patches.length > 0 ? "applied" : "error",
            summary:
              llmRes.summaries[ann.id] ??
              (llmRes.patches.length > 0
                ? `Updated ${ann.targetNodeName}`
                : "Could not map edit directly"),
          });
        }
        return NextResponse.json({
          patches: allPatches,
          results,
          provider: llmProviderLabel,
        } satisfies AnnotationApplyResult);
      }
    } catch (err) {
      console.warn("[Edit Component] LLM direct patch failed:", err);
    }

    // Graceful fallback if offline & instruction wasn't recognized deterministically
    for (const ann of remainingForLlm) {
      results.push({
        annotationId: ann.id,
        status: "error",
        summary: `Try a concrete style/copy edit (e.g. "text to white", "padding 24px", "change text to '...'") or ensure MLX is running.`,
      });
    }

    return NextResponse.json({
      patches: allPatches,
      results,
      provider: "Direct Patch Engine",
    } satisfies AnnotationApplyResult);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to edit component" },
      { status: 500 }
    );
  }
}
