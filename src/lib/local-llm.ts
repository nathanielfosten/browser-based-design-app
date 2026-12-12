import { jsonrepair } from "jsonrepair";
import {
  aiBlueprintSchema,
  type AIBlueprintResponse,
} from "@/lib/ai-variations";
import type {
  FreeformLlmStudioTurn,
  FreeformVariationPayload,
} from "@/lib/freeform-ai-tree";
import {
  formatSingleSeededDirection,
  type CreativeSeedRoll,
} from "@/lib/creative-seed";

export function defaultMlxOrigin(env: NodeJS.ProcessEnv = process.env): string {
  if (env.STUDIO_MLX_ORIGIN?.trim()) {
    return env.STUDIO_MLX_ORIGIN.trim().replace(/\/+$/, "");
  }
  const host = env.STUDIO_MLX_HOST?.trim() || "127.0.0.1";
  const port = Number(env.STUDIO_MLX_PORT || 8089);
  return `http://${host}:${Number.isInteger(port) && port > 0 ? port : 8089}`;
}

export const DEFAULT_MLX_BASE_URL = "http://127.0.0.1:8089/v1";
export const DEFAULT_MLX_MODEL_ID = "qwen4-35b-a3b";
export const DEFAULT_OLLAMA_BASE_URL = "http://127.0.0.1:11434/v1";
export const DEFAULT_LMSTUDIO_BASE_URL = "http://127.0.0.1:1234/v1";

export const INSTALLED_QWEN_PRESETS = [
  {
    runtime: "mlx" as const,
    label: "Apple MLX (:8089) · Qwen 4 35B-A3B",
    baseUrl: DEFAULT_MLX_BASE_URL,
    model: DEFAULT_MLX_MODEL_ID,
  },
  {
    runtime: "ollama" as const,
    label: "Ollama (:11434) · qwen3.6:latest",
    baseUrl: DEFAULT_OLLAMA_BASE_URL,
    model: "qwen3.6:latest",
  },
  {
    runtime: "lmstudio" as const,
    label: "LM Studio (:1234) · Qwen3-Coder-Next-MLX-4bit",
    baseUrl: DEFAULT_LMSTUDIO_BASE_URL,
    model: "lmstudio-community/Qwen3-Coder-Next-MLX-4bit",
  },
];

export interface LocalRuntimeProbe {
  runtime: "mlx" | "ollama" | "lmstudio" | "custom";
  baseUrl: string;
  online: boolean;
  modelReady?: boolean;
  alias?: string;
  quantization?: string;
  models: string[];
  recommendedModel: string | null;
}

export interface LocalDiscoveryResult {
  endpoints: LocalRuntimeProbe[];
  best: {
    runtime: "mlx" | "ollama" | "lmstudio" | "custom";
    baseUrl: string;
    model: string;
    displayLabel: string;
    quantization?: string;
  } | null;
}

function normalizeBaseUrl(raw?: string): string {
  const trimmed = (raw ?? "").trim().replace(/\/+$/, "");
  if (!trimmed) return DEFAULT_MLX_BASE_URL;
  if (trimmed.endsWith("/v1")) return trimmed;
  return `${trimmed}/v1`;
}

function pickPreferredQwenModel(models: string[], preferredModel?: string): string | null {
  if (models.length === 0) return null;
  if (preferredModel) {
    const exact = models.find(
      (m) => m.toLowerCase() === preferredModel.trim().toLowerCase()
    );
    if (exact) return exact;
    const partial = models.find((m) =>
      m.toLowerCase().includes(preferredModel.trim().toLowerCase())
    );
    if (partial) return partial;
  }

  const qwenPriority = [
    /qwen4/i,
    /qwen3\.8/i,
    /qwen3\.6/i,
    /qwen3-coder/i,
    /qwen3\.5/i,
    /qwen3/i,
    /qwen/i,
  ];
  for (const rx of qwenPriority) {
    const match = models.find((m) => rx.test(m));
    if (match) return match;
  }
  return models[0];
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 1500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "GET",
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function probeMlxServer(
  baseUrl: string,
  preferredModel?: string
): Promise<LocalRuntimeProbe> {
  const normalized = normalizeBaseUrl(baseUrl);
  const origin = normalized.replace(/\/v1$/, "");

  const [statusData, v1Data] = await Promise.all([
    fetchJsonWithTimeout<{
      ok?: boolean;
      alias?: string;
      quantization?: string;
      modelReady?: boolean;
      loadedModel?: string | null;
    }>(`${origin}/studio/status`),
    fetchJsonWithTimeout<{ data?: Array<{ id?: string; loaded?: boolean }> }>(
      `${normalized}/models`
    ),
  ]);

  const models: string[] = [];
  if (statusData?.alias) models.push(statusData.alias);
  if (v1Data?.data && Array.isArray(v1Data.data)) {
    for (const item of v1Data.data) {
      if (item?.id) models.push(item.id);
    }
  }

  const uniqueModels = Array.from(new Set(models));
  const online = Boolean(statusData?.ok || v1Data !== null);
  const recommended =
    (statusData?.alias && (!preferredModel || preferredModel === statusData.alias)
      ? statusData.alias
      : pickPreferredQwenModel(uniqueModels, preferredModel)) ??
    statusData?.alias ??
    null;

  return {
    runtime: "mlx",
    baseUrl: normalized,
    online,
    modelReady: statusData?.modelReady ?? online,
    alias: statusData?.alias,
    quantization: statusData?.quantization,
    models: uniqueModels,
    recommendedModel: recommended,
  };
}

async function probeOpenAICompatible(
  baseUrl: string,
  runtime: "ollama" | "lmstudio" | "custom",
  preferredModel?: string
): Promise<LocalRuntimeProbe> {
  const normalized = normalizeBaseUrl(baseUrl);
  const models: string[] = [];

  const v1Data = await fetchJsonWithTimeout<{ data?: Array<{ id?: string }> }>(
    `${normalized}/models`
  );
  if (v1Data?.data && Array.isArray(v1Data.data)) {
    for (const item of v1Data.data) {
      if (item?.id) models.push(item.id);
    }
  }

  if (runtime === "ollama" && models.length === 0) {
    const rootUrl = normalized.replace(/\/v1$/, "");
    const tags = await fetchJsonWithTimeout<{ models?: Array<{ name?: string }> }>(
      `${rootUrl}/api/tags`
    );
    if (tags?.models && Array.isArray(tags.models)) {
      for (const m of tags.models) {
        if (m?.name) models.push(m.name);
      }
    }
  }

  const uniqueModels = Array.from(new Set(models));
  const online = v1Data !== null || uniqueModels.length > 0;

  return {
    runtime,
    baseUrl: normalized,
    online,
    models: uniqueModels,
    recommendedModel: pickPreferredQwenModel(uniqueModels, preferredModel),
  };
}

export async function discoverLocalEndpoints(
  preferredBaseUrl?: string,
  preferredModel?: string
): Promise<LocalDiscoveryResult> {
  const mlxBase = `${defaultMlxOrigin()}/v1`;
  const targets: Array<{
    runtime: "mlx" | "ollama" | "lmstudio" | "custom";
    baseUrl: string;
  }> = [];
  const seen = new Set<string>();

  const pushTarget = (
    runtime: "mlx" | "ollama" | "lmstudio" | "custom",
    rawUrl: string
  ) => {
    const norm = normalizeBaseUrl(rawUrl);
    if (seen.has(norm)) return;
    seen.add(norm);
    targets.push({ runtime, baseUrl: norm });
  };

  if (preferredBaseUrl?.trim()) {
    const normPref = normalizeBaseUrl(preferredBaseUrl);
    const rt = normPref.includes(":8089")
      ? "mlx"
      : normPref.includes(":11434")
        ? "ollama"
        : normPref.includes(":1234")
          ? "lmstudio"
          : "custom";
    pushTarget(rt, normPref);
  }
  // Always prioritize Apple Silicon Local MLX (:8089) first
  pushTarget("mlx", mlxBase);
  pushTarget("ollama", DEFAULT_OLLAMA_BASE_URL);
  pushTarget("lmstudio", DEFAULT_LMSTUDIO_BASE_URL);

  const endpoints = await Promise.all(
    targets.map((t) =>
      t.runtime === "mlx"
        ? probeMlxServer(t.baseUrl, preferredModel)
        : probeOpenAICompatible(t.baseUrl, t.runtime, preferredModel)
    )
  );

  // Pick Apple MLX first if online & ready, otherwise any online Qwen runtime
  const mlxOnline = endpoints.find(
    (e) => e.runtime === "mlx" && e.online && e.recommendedModel
  );
  const fallbackOnline =
    endpoints.find(
      (e) => e.online && e.recommendedModel && /qwen/i.test(e.recommendedModel)
    ) ?? endpoints.find((e) => e.online && e.recommendedModel);

  const winner = mlxOnline ?? fallbackOnline;

  const best =
    winner && winner.recommendedModel
      ? {
          runtime: winner.runtime,
          baseUrl: winner.baseUrl,
          model: winner.recommendedModel,
          displayLabel:
            winner.runtime === "mlx"
              ? `Qwen MLX (${winner.alias ?? winner.recommendedModel.split("/").pop()})`
              : `Qwen (${winner.recommendedModel.split("/").pop()})`,
          quantization: winner.quantization,
        }
      : null;

  return { endpoints, best };
}

// Strict JSON Schema for Apple Silicon MLX `response_format: { type: "json_schema" }`
export const ATELIER_BLUEPRINT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "sectionName", "variations"],
  properties: {
    summary: { type: "string" },
    sectionName: { type: "string" },
    variations: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "optionKey",
          "directionName",
          "subtitle",
          "rationale",
          "visualStyle",
          "layoutMode",
          "eyebrow",
          "headline",
          "subheadline",
          "items",
        ],
        properties: {
          optionKey: { type: "string", enum: ["A", "B", "C"] },
          directionName: { type: "string" },
          subtitle: { type: "string" },
          rationale: { type: "string" },
          visualStyle: { type: "string", enum: ["editorial", "minimal", "bold"] },
          layoutMode: {
            type: "string",
            enum: ["grid-3", "grid-2", "split", "centered", "bento", "strip"],
          },
          eyebrow: { type: "string" },
          headline: { type: "string" },
          subheadline: { type: "string" },
          primaryCta: { type: "string" },
          secondaryCta: { type: "string" },
          items: {
            type: "array",
            minItems: 1,
            maxItems: 6,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["title", "description"],
              properties: {
                eyebrow: { type: "string" },
                title: { type: "string" },
                priceOrMetric: { type: "string" },
                description: { type: "string" },
                bullets: {
                  type: "array",
                  maxItems: 5,
                  items: { type: "string" },
                },
                ctaLabel: { type: "string" },
                highlighted: { type: "boolean" },
              },
            },
          },
        },
      },
    },
  },
} as const;

export function stripThinkingTags(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<think>[\s\S]*$/gi, "")
    .trim();
}

function tryCloseTruncatedJson(input: string): string | null {
  let inString = false;
  let escape = false;
  const stack: string[] = [];
  let lastValidEnd = -1;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === "\\" && inString) {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === "{") stack.push("}");
    else if (ch === "[") stack.push("]");
    else if (ch === "}" || ch === "]") {
      if (stack.length > 0 && stack[stack.length - 1] === ch) {
        stack.pop();
        lastValidEnd = i;
        if (stack.length === 0) {
          return input.slice(0, i + 1);
        }
      }
    }
  }

  if (lastValidEnd > 0 && stack.length > 0) {
    // Re-scan up to lastValidEnd to compute exact unclosed containers
    const prefix = input.slice(0, lastValidEnd + 1);
    const remStack: string[] = [];
    let sInStr = false;
    let sEsc = false;
    for (let i = 0; i < prefix.length; i++) {
      const ch = prefix[i];
      if (sEsc) {
        sEsc = false;
        continue;
      }
      if (ch === "\\" && sInStr) {
        sEsc = true;
        continue;
      }
      if (ch === '"') {
        sInStr = !sInStr;
        continue;
      }
      if (sInStr) continue;
      if (ch === "{") remStack.push("}");
      else if (ch === "[") remStack.push("]");
      else if (ch === "}" || ch === "]") {
        if (remStack.length > 0 && remStack[remStack.length - 1] === ch) {
          remStack.pop();
        }
      }
    }
    return prefix.replace(/,\s*$/, "") + remStack.reverse().join("");
  }

  return null;
}

export function extractJsonFromLlmOutput(raw: string): unknown {
  let cleaned = stripThinkingTags(raw);

  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    cleaned = fenceMatch[1].trim();
  }

  const firstBrace = cleaned.indexOf("{");
  if (firstBrace !== -1) {
    const lastBrace = cleaned.lastIndexOf("}");
    cleaned =
      lastBrace > firstBrace
        ? cleaned.slice(firstBrace, lastBrace + 1)
        : cleaned.slice(firstBrace);
  }

  // Attempt 1: direct strict parse
  try {
    return JSON.parse(cleaned);
  } catch {
    // continue to battle-tested jsonrepair
  }

  // Attempt 2: jsonrepair handles missing commas, unquoted keys, single quotes,
  // trailing commas, unescaped newlines, and truncated tails reliably
  try {
    return JSON.parse(jsonrepair(cleaned));
  } catch {
    // continue to balanced truncation fallback
  }

  // Attempt 3: balanced truncation closure + jsonrepair
  const closed = tryCloseTruncatedJson(cleaned);
  if (closed) {
    return JSON.parse(jsonrepair(closed));
  }

  throw new Error("Could not repair or parse model JSON output");
}

const VALID_STYLES = ["editorial", "minimal", "bold"] as const;
const VALID_LAYOUTS = ["grid-3", "grid-2", "split", "centered", "bento", "strip"] as const;
const OPTION_KEYS = ["A", "B", "C"] as const;

function coerceStyle(val: unknown, idx: number): (typeof VALID_STYLES)[number] {
  const str = String(val ?? "").toLowerCase();
  if (str.includes("editorial") || str.includes("serif")) return "editorial";
  if (str.includes("minimal") || str.includes("swiss") || str.includes("clean")) return "minimal";
  if (str.includes("bold") || str.includes("bento") || str.includes("glass")) return "bold";
  return VALID_STYLES[idx % 3];
}

function coerceLayout(val: unknown, idx: number): (typeof VALID_LAYOUTS)[number] {
  const str = String(val ?? "").toLowerCase();
  for (const layout of VALID_LAYOUTS) {
    if (str === layout) return layout;
  }
  if (str.includes("3")) return "grid-3";
  if (str.includes("2")) return "grid-2";
  if (str.includes("split")) return "split";
  if (str.includes("bento")) return "bento";
  if (str.includes("strip") || str.includes("row")) return "strip";
  if (str.includes("center")) return "centered";
  const defaults: Array<(typeof VALID_LAYOUTS)[number]> = ["grid-3", "split", "bento"];
  return defaults[idx % 3];
}

export function normalizeBlueprintPayload(raw: unknown): AIBlueprintResponse | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const rawVars = Array.isArray(obj.variations) ? obj.variations : [];
  if (rawVars.length === 0) return null;

  const padded = [...rawVars];
  while (padded.length < 3) {
    padded.push(rawVars[padded.length % rawVars.length]);
  }

  const normalizedVariations = padded.slice(0, 3).map((v, idx) => {
    const rec = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    const rawItems = Array.isArray(rec.items) ? rec.items : [];
    const items = (
      rawItems.length > 0
        ? rawItems
        : [
            {
              title: String(rec.headline ?? "Featured Module"),
              description: String(
                rec.subheadline ?? "Token-bound Auto Layout module crafted by Local MLX Qwen."
              ),
            },
          ]
    )
      .slice(0, 6)
      .map((item) => {
        const ir = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
        const bullets = Array.isArray(ir.bullets)
          ? ir.bullets.map((b) => String(b)).filter(Boolean).slice(0, 5)
          : undefined;
        return {
          eyebrow: ir.eyebrow ? String(ir.eyebrow) : undefined,
          title: String(ir.title ?? "Feature"),
          priceOrMetric: ir.priceOrMetric ? String(ir.priceOrMetric) : undefined,
          description: String(ir.description ?? "Designed in Auto Layout with live design tokens."),
          bullets: bullets && bullets.length > 0 ? bullets : undefined,
          ctaLabel: ir.ctaLabel ? String(ir.ctaLabel) : undefined,
          highlighted: typeof ir.highlighted === "boolean" ? ir.highlighted : undefined,
        };
      });

    return {
      optionKey: OPTION_KEYS[idx],
      directionName: String(
        rec.directionName ??
          (idx === 0 ? "Editorial Contrast" : idx === 1 ? "Swiss Minimal" : "Bento Glass")
      ),
      subtitle: String(rec.subtitle ?? "Auto Layout direction"),
      rationale: String(
        rec.rationale ??
          "Structured with Flexbox & Grid Auto Layout and bound directly to your design tokens."
      ),
      visualStyle: coerceStyle(rec.visualStyle, idx),
      layoutMode: coerceLayout(rec.layoutMode, idx),
      eyebrow: String(rec.eyebrow ?? "ART DIRECTION"),
      headline: String(rec.headline ?? "Crafted with Local Qwen MLX"),
      subheadline: String(
        rec.subheadline ??
          "Compare all three directions side by side and commit your favorite directly into the artboard."
      ),
      primaryCta: rec.primaryCta ? String(rec.primaryCta) : undefined,
      secondaryCta: rec.secondaryCta ? String(rec.secondaryCta) : undefined,
      items,
    };
  });

  const candidate = {
    summary: String(
      obj.summary ??
        "Generated 3 art-directed variations with your Local MLX Qwen model. Compare them side-by-side and click **Pick Winner** to commit."
    ),
    sectionName: String(obj.sectionName ?? "AI Generated Section"),
    variations: normalizedVariations,
  };

  const parsed = aiBlueprintSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

export async function callLocalQwenBlueprint(params: {
  baseUrl: string;
  modelId: string;
  apiKey?: string;
  systemPrompt: string;
  userPrompt: string;
  timeoutMs?: number;
}): Promise<AIBlueprintResponse> {
  const baseUrl = normalizeBaseUrl(params.baseUrl);
  const endpoint = `${baseUrl}/chat/completions`;
  const isMlx = baseUrl.includes(":8089");

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const effectiveKey = params.apiKey?.trim() || (isMlx ? "local-mlx" : "");
  if (effectiveKey) {
    headers.Authorization = `Bearer ${effectiveKey}`;
  }

  const exampleShape = JSON.stringify({
    summary: "1 crisp sentence explaining the 3 art directions.",
    sectionName: "Lighting Hero",
    variations: [
      {
        optionKey: "A",
        directionName: "Editorial Contrast",
        subtitle: "Serif lead + spacious grid",
        rationale: "Why this direction works.",
        visualStyle: "editorial",
        layoutMode: "split",
        eyebrow: "EYEBROW",
        headline: "Compelling headline",
        subheadline: "Concise supporting copy.",
        primaryCta: "Primary CTA",
        secondaryCta: "Secondary CTA",
        items: [
          {
            eyebrow: "01",
            title: "Item Title",
            priceOrMetric: "Optional metric",
            description: "Concise item description.",
            bullets: ["Point 1", "Point 2"],
            ctaLabel: "Optional CTA",
            highlighted: true,
          },
        ],
      },
    ],
  });

  const messages = [
    {
      role: "system",
      content: `${params.systemPrompt}\n\nCRITICAL OUTPUT CONTRACT:\nReturn ONLY a single raw JSON object (no markdown fences, no commentary) matching this exact structure with EXACTLY 3 objects inside "variations" (optionKey "A", "B", "C"; visualStyle: "editorial" | "minimal" | "bold"; layoutMode: "grid-3" | "grid-2" | "split" | "centered" | "bento" | "strip"; 2-3 items per variation). Keep copy crisp and concise.\nSchema example: ${exampleShape}`,
    },
    {
      role: "user",
      content: `${params.userPrompt}\n\nOutput ONLY valid JSON with 3 variations (A, B, C).`,
    },
  ];

  const attempt = async (mode: "plain" | "json_object") => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 180_000);
    try {
      const payload: Record<string, unknown> = {
        model: params.modelId,
        messages,
        temperature: 0.65,
        top_p: 0.9,
        max_tokens: 2600,
        stream: false,
        enable_thinking: false,
      };

      if (mode === "json_object") {
        payload.response_format = { type: "json_object" };
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status}: ${errText.slice(0, 240)}`);
      }
      return (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
    } finally {
      clearTimeout(timer);
    }
  };

  let data: { choices?: Array<{ message?: { content?: string } }> };
  if (isMlx) {
    // Apple Silicon MLX tokenizer runs fastest & cleanest without response_format grammar overhead
    data = await attempt("plain");
  } else {
    try {
      data = await attempt("json_object");
    } catch {
      data = await attempt("plain");
    }
  }

  const content = data.choices?.[0]?.message?.content ?? "";
  if (!content.trim()) {
    throw new Error("Local MLX Qwen returned an empty completion");
  }

  const rawJson = extractJsonFromLlmOutput(content);
  const normalized = normalizeBlueprintPayload(rawJson);
  if (!normalized) {
    throw new Error("Local MLX Qwen JSON did not match the 3-variation blueprint schema");
  }

  return normalized;
}

export interface LocalChatHistoryEntry {
  role: "user" | "assistant";
  content: string;
}

export async function callLocalQwenChatReply(params: {
  baseUrl: string;
  modelId: string;
  apiKey?: string;
  systemPrompt: string;
  userPrompt: string;
  history?: LocalChatHistoryEntry[];
  timeoutMs?: number;
}): Promise<string> {
  const baseUrl = normalizeBaseUrl(params.baseUrl);
  const endpoint = `${baseUrl}/chat/completions`;
  const isMlx = baseUrl.includes(":8089");

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const effectiveKey = params.apiKey?.trim() || (isMlx ? "local-mlx" : "");
  if (effectiveKey) {
    headers.Authorization = `Bearer ${effectiveKey}`;
  }

  const sanitizedHistory = (params.history ?? [])
    .filter(
      (entry): entry is LocalChatHistoryEntry =>
        (entry.role === "user" || entry.role === "assistant") &&
        typeof entry.content === "string" &&
        entry.content.trim().length > 0
    )
    .slice(-8)
    .map((entry) => ({
      role: entry.role,
      content: entry.content.trim(),
    }));

  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: params.systemPrompt },
    ...sanitizedHistory,
    { role: "user", content: params.userPrompt },
  ];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 90_000);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: params.modelId,
        messages,
        temperature: 0.45,
        top_p: 0.9,
        max_tokens: 700,
        stream: false,
        enable_thinking: false,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status}: ${errText.slice(0, 240)}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = data.choices?.[0]?.message?.content ?? "";
    const cleaned = stripThinkingTags(rawContent);
    if (!cleaned) {
      throw new Error("Local MLX Qwen returned an empty conversational reply");
    }
    return cleaned;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Unified, freeform Qwen 4 MLX design-director turn!
 * Generates each variation (A, B, C) as a focused, compact single-tree call that shares
 * an identical system prompt prefix (taking full advantage of Apple Silicon MLX APC caching!).
 * This avoids giant 10KB JSON syntax failures while maximizing creative fidelity per direction.
 */
export async function callLocalQwenFreeformTurn(params: {
  baseUrl: string;
  modelId: string;
  apiKey?: string;
  systemPrompt: string;
  userPrompt: string;
  history?: LocalChatHistoryEntry[];
  forceBuild?: boolean;
  seedRoll?: CreativeSeedRoll;
  timeoutMs?: number;
}): Promise<FreeformLlmStudioTurn> {
  const baseUrl = normalizeBaseUrl(params.baseUrl);
  const endpoint = `${baseUrl}/chat/completions`;
  const isMlx = baseUrl.includes(":8089");

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const effectiveKey = params.apiKey?.trim() || (isMlx ? "local-mlx" : "");
  if (effectiveKey) {
    headers.Authorization = `Bearer ${effectiveKey}`;
  }

  const sanitizedHistory = (params.history ?? [])
    .filter(
      (entry): entry is LocalChatHistoryEntry =>
        (entry.role === "user" || entry.role === "assistant") &&
        typeof entry.content === "string" &&
        entry.content.trim().length > 0
    )
    .slice(-6)
    .map((entry) => ({
      role: entry.role,
      content: entry.content.trim().slice(0, 450),
    }));

  // Neutral minimal single-variation schema (shared prefix across calls A, B, C -> 100% MLX APC cache hit!)
  const singleSchemaExample = JSON.stringify({
    kind: "variation",
    label: "<Direction Name>",
    subtitle: "<3-5 word visual summary>",
    rationale: "<1 crisp sentence on why this craft direction works>",
    tree: {
      type: "stack",
      name: "Root",
      direction: "row",
      gap: "12px",
      padding: "16px 24px",
      align: "center",
      justify: "center",
      width: "hug",
      styles: {
        background: "var(--color-surface)",
        borderRadius: "8px",
        borderWidth: 1,
        borderColor: "var(--color-border)",
      },
      hoverStyles: { borderColor: "var(--color-accent)" },
      children: [
        {
          type: "text",
          name: "Label",
          content: "Action",
          fontSize: 14,
          fontWeight: 600,
          color: "var(--color-text)",
        },
      ],
    },
  });

  const sharedSystemPrompt = [
    params.systemPrompt,
    "",
    "SINGLE-VARIATION OUTPUT CONTRACT — Return ONLY a single raw JSON object (no markdown fences, no commentary outside JSON):",
    '- For a design variation: {"kind":"variation","label":"...","subtitle":"...","rationale":"...","tree":{...}}',
    params.forceBuild
      ? ""
      : '- ONLY if the user message is conversational feedback/critique/rejection/question (NOT a design request): {"kind":"reply","message":"Your concise, helpful response"}',
    "",
    "DESIGN & AUTO-LAYOUT RULES:",
    '- MATCH EXACT ELEMENT SCALE: button -> single standalone button (width: "hug", 2–5 nodes); input -> standalone input (width: 340–400); toast/badge/toggle -> compact widget (width: "hug" or 300–420); hero/navbar/pricing/section -> full-width (width: "fill", 8–14 crisp, high-impact nodes).',
    "- STAY HARMONIOUS WITH ACTIVE DESIGN SYSTEM TOKENS (`var(--color-accent)`, `var(--color-surface)`, `var(--color-canvas)`, `var(--color-text)`, `var(--color-border)`, active font families) while faithfully executing the specific rolled art-direction brief in the user message.",
    '- COMPONENT REUSE (CRITICAL): Whenever a design needs a Button/CTA, Badge, Metric, or Card that ALREADY EXISTS in the Reusable Component Library listed above, DO NOT rebuild it from scratch — emit a live nested Component Instance node: `{"type":"instance","componentId":"<exact id>","props":{"<propKey>":"<contextual label>"}}`!',
    "- STRICT AUTO LAYOUT NODE DSL: `type`: \"stack\" | \"grid\" | \"text\" | \"vector\" | \"instance\". Stacks: `direction` (\"row\"|\"col\"), `gap`, `padding`, `align`, `justify`, `width` (\"hug\"|\"fill\"|number), `height` (\"hug\"|\"fill\"|number), `styles`, `hoverStyles`, `shader`, `fx`, `motion`, `widget`, `dials`, `children`. Grids: `columns`, `gap`, `padding`, `width`, `styles`, `shader`, `fx`, `motion`, `dials`, `children`. Text: `content`, `fontFamily`, `fontSize`, `fontWeight`, `letterSpacing`, `lineHeight`, `color`, `motion`. Vector: `pathData`, `viewBox`, `fill`, `stroke`, `strokeWidth`, `width`, `height`, `motion`. Instance: `componentId`, `props`, `motion`.",
    "- Output compact, minified single-line JSON (no pretty-printing whitespace) with crisp, authentic copy (never lorem ipsum).",
    `Schema reference: ${singleSchemaExample}`,
  ]
    .filter(Boolean)
    .join("\n");

  const runSingleCall = async (
    slotIdx: 0 | 1 | 2,
    temperatureOverride?: number
  ): Promise<
    | { kind: "reply"; message: string }
    | { kind: "variation"; payload: FreeformVariationPayload }
  > => {
    const slotBrief = params.seedRoll
      ? formatSingleSeededDirection(params.seedRoll, slotIdx)
      : `Craft Variation ${["A", "B", "C"][slotIdx]} with a bold, distinctive studio aesthetic.`;

    const userMessage = [
      `DESIGN REQUEST: "${params.userPrompt}"`,
      "",
      slotBrief,
      "",
      "Return ONLY the single JSON object for this ONE variation.",
    ].join("\n");

    // CRITICAL: Pass conversation history to ALL 3 variations so Options B and C
    // always have the exact same context as Option A (never hallucinating unrelated cards!)
    const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
      { role: "system", content: sharedSystemPrompt },
      ...sanitizedHistory,
      { role: "user", content: userMessage },
    ];

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 90_000);
    try {
      const derivedSeed = params.seedRoll
        ? (params.seedRoll.seed + slotIdx * 7919) >>> 0
        : undefined;

      const requestBody: Record<string, unknown> = {
        model: params.modelId,
        messages,
        temperature: temperatureOverride ?? params.seedRoll?.temperature ?? 0.6,
        top_p: 0.92,
        max_tokens: 2200,
        stream: false,
        enable_thinking: false,
      };
      if (derivedSeed !== undefined) {
        requestBody.seed = derivedSeed;
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status}: ${errText.slice(0, 240)}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const raw = data.choices?.[0]?.message?.content ?? "";
      if (!raw.trim()) {
        throw new Error("Local MLX Qwen returned an empty response");
      }

      try {
        const parsed = extractJsonFromLlmOutput(raw) as Record<string, unknown>;
        if (
          slotIdx === 0 &&
          !params.forceBuild &&
          (parsed?.kind === "reply" ||
            (typeof parsed?.message === "string" && !parsed?.tree && !parsed?.root && !Array.isArray(parsed?.variations)))
        ) {
          return {
            kind: "reply",
            message: String(parsed.message ?? stripThinkingTags(raw)),
          };
        }

        // Accept either single-variation shape `{ label, tree }` or wrapped `{ variations: [v] }`
        if (parsed?.tree || parsed?.root) {
          return {
            kind: "variation",
            payload: parsed as unknown as FreeformVariationPayload,
          };
        }
        if (Array.isArray(parsed?.variations)) {
          const first = (parsed.variations as FreeformVariationPayload[]).find(
            (v) => v && (v.tree || v.root)
          );
          if (first) {
            return { kind: "variation", payload: first };
          }
        }
        throw new Error("Missing `tree` node in single-variation JSON");
      } catch (parseErr) {
        const textOnly = stripThinkingTags(raw);
        const looksLikeJson =
          /^\s*[{[]/.test(textOnly) ||
          /"tree"\s*:/.test(textOnly) ||
          /"variations"\s*:/.test(textOnly);
        if (slotIdx === 0 && textOnly && !params.forceBuild && !looksLikeJson) {
          return { kind: "reply", message: textOnly };
        }
        throw parseErr;
      }
    } finally {
      clearTimeout(timer);
    }
  };

  const collected: FreeformVariationPayload[] = [];
  const slots: Array<0 | 1 | 2> = [0, 1, 2];
  let lastError: unknown = null;

  for (const slotIdx of slots) {
    try {
      const outcome = await runSingleCall(slotIdx);
      if (outcome.kind === "reply") {
        return { kind: "reply", message: outcome.message };
      }
      collected.push(outcome.payload);
    } catch (err) {
      lastError = err;
      // Network/connection errors should fail fast without retrying 3x
      const msg = err instanceof Error ? err.message : String(err);
      if (/fetch failed|ECONNREFUSED|ENOTFOUND|network/i.test(msg)) {
        throw err;
      }
      // Single clean retry at lower temperature for just this 1 variation
      try {
        const retryOutcome = await runSingleCall(slotIdx, 0.35);
        if (retryOutcome.kind === "reply") {
          return { kind: "reply", message: retryOutcome.message };
        }
        collected.push(retryOutcome.payload);
      } catch (retryErr) {
        lastError = retryErr;
        console.warn(`[Studio AI] Variation ${["A", "B", "C"][slotIdx]} failed after retry:`, retryErr);
      }
    }
  }

  if (collected.length === 0) {
    throw lastError instanceof Error
      ? lastError
      : new Error("Local MLX Qwen produced no valid variations");
  }

  const labels = collected
    .map((v, i) => v.label?.trim() || params.seedRoll?.directions[i]?.movement.name || `Option ${i + 1}`)
    .join(", ");
  const seedTag = params.seedRoll ? ` (${params.seedRoll.seedCode})` : "";

  return {
    kind: "variations",
    summary: `Crafted ${collected.length} distinct art-directed variations${seedTag}: ${labels}.`,
    variations: collected,
  };
}

/**
 * Surgically fixes or remakes a SINGLE option (Option A, B, or C) inside an active exploration
 * without regenerating or disturbing the other two options!
 */
export async function callLocalQwenSingleOptionFix(params: {
  baseUrl: string;
  modelId: string;
  apiKey?: string;
  systemPrompt: string;
  originalPrompt: string;
  optionLetter: "A" | "B" | "C";
  existingOptionLabel: string;
  existingOptionSubtitle?: string;
  userFeedback: string;
  history?: LocalChatHistoryEntry[];
  seedRoll?: CreativeSeedRoll;
  slotIdx: 0 | 1 | 2;
  timeoutMs?: number;
}): Promise<FreeformVariationPayload> {
  const baseUrl = normalizeBaseUrl(params.baseUrl);
  const endpoint = `${baseUrl}/chat/completions`;
  const isMlx = baseUrl.includes(":8089");

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const effectiveKey = params.apiKey?.trim() || (isMlx ? "local-mlx" : "");
  if (effectiveKey) {
    headers.Authorization = `Bearer ${effectiveKey}`;
  }

  const sanitizedHistory = (params.history ?? [])
    .filter(
      (entry): entry is LocalChatHistoryEntry =>
        (entry.role === "user" || entry.role === "assistant") &&
        typeof entry.content === "string" &&
        entry.content.trim().length > 0
    )
    .slice(-6)
    .map((entry) => ({
      role: entry.role,
      content: entry.content.trim().slice(0, 450),
    }));

  const slotBrief = params.seedRoll
    ? formatSingleSeededDirection(params.seedRoll, params.slotIdx)
    : `Keep strong visual polish aligned with Option ${params.optionLetter}.`;

  const systemContract = [
    params.systemPrompt,
    "",
    `ACTION: Surgically FIX / REMAKE ONLY Option ${params.optionLetter} ("${params.existingOptionLabel}") of the active exploration for "${params.originalPrompt}".`,
    "Return ONLY a single raw minified JSON object (no markdown fences, no commentary):",
    '{"kind":"variation","label":"...","subtitle":"...","rationale":"...","tree":{...}}',
    '- COMPONENT REUSE (CRITICAL): Whenever the design uses a Button/CTA, Badge, Metric, or Card from the Reusable Component Library above, emit a live Component Instance `{"type":"instance","componentId":"<exact id>","props":{"<propKey>":"<label>"}}` instead of rebuilding it!',
    '- Keep Auto Layout crisp and clean: use 2-col or 3-col grids only with explicit gap (>=16px), clear padding, proper width ("fill" for sections, "hug" for buttons/widgets), and 8–14 clean nodes for sections.',
    "- STRICT AUTO LAYOUT NODE DSL: `type`: \"stack\" | \"grid\" | \"text\" | \"vector\" | \"instance\".",
  ].join("\n");

  const userMsg = [
    `ORIGINAL DESIGN REQUEST: "${params.originalPrompt}"`,
    `CURRENT OPTION ${params.optionLetter}: "${params.existingOptionLabel}"${params.existingOptionSubtitle ? ` (${params.existingOptionSubtitle})` : ""}`,
    `USER FIX / REMAKE FEEDBACK: "${params.userFeedback}"`,
    "",
    "Direction guidance (adapt to address the user's feedback cleanly without layout bugs):",
    slotBrief,
    "",
    `Return ONLY the single JSON object replacing Option ${params.optionLetter}.`,
  ].join("\n");

  const attempt = async (temperature: number): Promise<FreeformVariationPayload> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 90_000);
    try {
      const requestBody: Record<string, unknown> = {
        model: params.modelId,
        messages: [
          { role: "system", content: systemContract },
          ...sanitizedHistory,
          { role: "user", content: userMsg },
        ],
        temperature,
        top_p: 0.9,
        max_tokens: 2400,
        stream: false,
        enable_thinking: false,
      };
      if (params.seedRoll) {
        requestBody.seed = (params.seedRoll.seed + params.slotIdx * 7919) >>> 0;
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status}: ${errText.slice(0, 240)}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const raw = data.choices?.[0]?.message?.content ?? "";
      const parsed = extractJsonFromLlmOutput(raw) as Record<string, unknown>;
      if (parsed?.tree || parsed?.root) {
        return parsed as unknown as FreeformVariationPayload;
      }
      if (Array.isArray(parsed?.variations)) {
        const first = (parsed.variations as FreeformVariationPayload[]).find(
          (v) => v && (v.tree || v.root)
        );
        if (first) return first;
      }
      throw new Error("Single-option fix JSON missing `tree`");
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    return await attempt(0.5);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/fetch failed|ECONNREFUSED|ENOTFOUND|network/i.test(msg)) {
      throw err;
    }
    return await attempt(0.3);
  }
}
