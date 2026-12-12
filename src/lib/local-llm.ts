import {
  aiBlueprintSchema,
  type AIBlueprintResponse,
} from "@/lib/ai-variations";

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

export function extractJsonFromLlmOutput(raw: string): unknown {
  let cleaned = stripThinkingTags(raw);

  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    cleaned = fenceMatch[1].trim();
  }

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  return JSON.parse(cleaned);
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
