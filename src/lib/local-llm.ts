import {
  aiBlueprintSchema,
  type AIBlueprintResponse,
} from "@/lib/ai-variations";

export const DEFAULT_OLLAMA_BASE_URL = "http://127.0.0.1:11434/v1";
export const DEFAULT_LMSTUDIO_BASE_URL = "http://127.0.0.1:1234/v1";

export const INSTALLED_QWEN_PRESETS = [
  {
    runtime: "ollama" as const,
    label: "Ollama · qwen3.6:latest",
    baseUrl: DEFAULT_OLLAMA_BASE_URL,
    model: "qwen3.6:latest",
  },
  {
    runtime: "lmstudio" as const,
    label: "LM Studio · Qwen3-Coder-Next-MLX-4bit",
    baseUrl: DEFAULT_LMSTUDIO_BASE_URL,
    model: "lmstudio-community/Qwen3-Coder-Next-MLX-4bit",
  },
  {
    runtime: "lmstudio" as const,
    label: "LM Studio · Qwen3.5-35B-A3B-GGUF",
    baseUrl: DEFAULT_LMSTUDIO_BASE_URL,
    model: "lmstudio-community/Qwen3.5-35B-A3B-GGUF",
  },
];

export interface LocalRuntimeProbe {
  runtime: "ollama" | "lmstudio" | "custom";
  baseUrl: string;
  online: boolean;
  models: string[];
  recommendedModel: string | null;
}

export interface LocalDiscoveryResult {
  endpoints: LocalRuntimeProbe[];
  best: {
    runtime: "ollama" | "lmstudio" | "custom";
    baseUrl: string;
    model: string;
  } | null;
}

function normalizeBaseUrl(raw?: string): string {
  const trimmed = (raw ?? "").trim().replace(/\/+$/, "");
  if (!trimmed) return DEFAULT_OLLAMA_BASE_URL;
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
    /qwen3\.6/i,
    /qwen3-coder/i,
    /qwen3\.5/i,
    /qwen3/i,
    /qwen2\.5-coder/i,
    /qwen/i,
  ];
  for (const rx of qwenPriority) {
    const match = models.find((m) => rx.test(m));
    if (match) return match;
  }
  return models[0];
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 1300): Promise<T | null> {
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

async function probeOpenAICompatible(
  baseUrl: string,
  runtime: "ollama" | "lmstudio" | "custom",
  preferredModel?: string
): Promise<LocalRuntimeProbe> {
  const normalized = normalizeBaseUrl(baseUrl);
  const models: string[] = [];

  // Try standard OpenAI-compatible /v1/models first
  const v1Data = await fetchJsonWithTimeout<{ data?: Array<{ id?: string }> }>(
    `${normalized}/models`
  );
  if (v1Data?.data && Array.isArray(v1Data.data)) {
    for (const item of v1Data.data) {
      if (item?.id) models.push(item.id);
    }
  }

  // Also check Ollama's native /api/tags endpoint if probing Ollama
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
  const targets: Array<{ runtime: "ollama" | "lmstudio" | "custom"; baseUrl: string }> = [];
  const seen = new Set<string>();

  const pushTarget = (runtime: "ollama" | "lmstudio" | "custom", rawUrl: string) => {
    const norm = normalizeBaseUrl(rawUrl);
    if (seen.has(norm)) return;
    seen.add(norm);
    targets.push({ runtime, baseUrl: norm });
  };

  if (preferredBaseUrl?.trim()) {
    const normPref = normalizeBaseUrl(preferredBaseUrl);
    const rt = normPref.includes(":11434")
      ? "ollama"
      : normPref.includes(":1234")
        ? "lmstudio"
        : "custom";
    pushTarget(rt, normPref);
  }
  pushTarget("ollama", DEFAULT_OLLAMA_BASE_URL);
  pushTarget("lmstudio", DEFAULT_LMSTUDIO_BASE_URL);

  const endpoints = await Promise.all(
    targets.map((t) => probeOpenAICompatible(t.baseUrl, t.runtime, preferredModel))
  );

  // Pick best online endpoint (preferring one with a Qwen model loaded)
  const onlineWithModel =
    endpoints.find((e) => e.online && e.recommendedModel && /qwen/i.test(e.recommendedModel)) ??
    endpoints.find((e) => e.online && e.recommendedModel);

  const best =
    onlineWithModel && onlineWithModel.recommendedModel
      ? {
          runtime: onlineWithModel.runtime,
          baseUrl: onlineWithModel.baseUrl,
          model: onlineWithModel.recommendedModel,
        }
      : null;

  return { endpoints, best };
}

export function extractJsonFromLlmOutput(raw: string): unknown {
  // Strip Qwen3 / DeepSeek / reasoning <think>...</think> blocks
  let cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();

  // Strip fenced ```json ... ``` blocks if present
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    cleaned = fenceMatch[1].trim();
  }

  // Extract outermost JSON object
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

  // Ensure exactly 3 variations (duplicate/adapt if local model returned 1 or 2)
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
                rec.subheadline ?? "Token-bound Auto Layout module crafted by local Qwen."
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
      headline: String(rec.headline ?? "Crafted with local Qwen"),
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
        "Generated 3 art-directed variations with your local Qwen model. Compare them side-by-side and click **Pick Winner** to commit."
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
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (params.apiKey?.trim()) {
    headers.Authorization = `Bearer ${params.apiKey.trim()}`;
  }

  const schemaExample = JSON.stringify(
    {
      summary: "One crisp sentence explaining the 3 directions.",
      sectionName: "Pricing Section",
      variations: [
        {
          optionKey: "A",
          directionName: "Editorial Contrast",
          subtitle: "High-craft serif hierarchy",
          rationale: "Pairs Display XL typography with spacious 3-column rhythm.",
          visualStyle: "editorial",
          layoutMode: "grid-3",
          eyebrow: "PRICING",
          headline: "Clear plans for modern teams",
          subheadline: "Start free and scale smoothly.",
          primaryCta: "Start Free",
          secondaryCta: "Book Demo",
          items: [
            {
              eyebrow: "STARTER",
              title: "Studio",
              priceOrMetric: "$29/mo",
              description: "Everything a small team needs.",
              bullets: ["Unlimited pages", "Live tokens", "React export"],
              ctaLabel: "Choose Studio",
              highlighted: false,
            },
          ],
        },
      ],
    },
    null,
    2
  );

  const messages = [
    {
      role: "system",
      content: `${params.systemPrompt}\n\nCRITICAL OUTPUT CONTRACT:\nReturn ONLY valid JSON matching this exact shape (with exactly 3 items inside "variations" for optionKey "A", "B", and "C"). Do not include markdown fences or commentary outside JSON.\n\nExample JSON shape:\n${schemaExample}`,
    },
    {
      role: "user",
      content: `${params.userPrompt}\n\nReturn strictly valid JSON with 3 variations (A, B, C).`,
    },
  ];

  const attempt = async (useJsonFormat: boolean) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 90_000);
    try {
      const payload: Record<string, unknown> = {
        model: params.modelId,
        messages,
        temperature: 0.7,
        stream: false,
      };
      if (useJsonFormat) {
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
        throw new Error(`HTTP ${res.status}: ${errText.slice(0, 200)}`);
      }
      return (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
    } finally {
      clearTimeout(timer);
    }
  };

  let data: { choices?: Array<{ message?: { content?: string } }> };
  try {
    data = await attempt(true);
  } catch {
    // Some local OpenAI-compatible servers don't support response_format: json_object
    data = await attempt(false);
  }

  const content = data.choices?.[0]?.message?.content ?? "";
  if (!content.trim()) {
    throw new Error("Local Qwen returned an empty completion");
  }

  const rawJson = extractJsonFromLlmOutput(content);
  const normalized = normalizeBlueprintPayload(rawJson);
  if (!normalized) {
    throw new Error("Local Qwen JSON did not match the 3-variation blueprint schema");
  }

  return normalized;
}
