import { resolveTypesafeApiUrl } from "../../../lib/serverJev";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface HerbModelCatalogEntry {
  id: string;
  name: string;
  description: string;
  release_date?: string;
  capabilities?: Record<string, boolean>;
}

const FALLBACK_MODELS: readonly HerbModelCatalogEntry[] = [
  {
    id: "herb-latest",
    name: "herb-latest",
    description: "Alias for herb-150m.",
    release_date: "2026-12-01",
  },
  {
    id: "herb-150m",
    name: "herb-150m",
    description: "herb-150m typed decision model (noul, choice, score, span, router).",
    release_date: "2026-12-01",
  },
  {
    id: "herb-380m",
    name: "herb-380m",
    description: "herb-380m flagship text decision model (47.92 o1 / 48.64 o4 DI 0.3, 4.34 ms L4).",
    release_date: "2026-12-01",
  },
  {
    id: "herb-omni",
    name: "herb-omni",
    description: "Alias for herb-omni-340m.",
    release_date: "2026-12-01",
  },
  {
    id: "herb-omni-v3",
    name: "herb-omni-v3",
    description: "herb-omni-v3 EarlyInline multimodal model (vision, audio, cross-ref 2D box).",
    release_date: "2026-12-02",
  },
  {
    id: "herb-omni-340m",
    name: "herb-omni-340m",
    description: "herb-omni-340m multimodal decision model (text, vision, audio; noul, choice, score, box).",
    release_date: "2026-12-01",
  },
];

function resolveModelsUrl(): string {
  try {
    const apiUrl = resolveTypesafeApiUrl();
    return new URL("/v1/models", apiUrl).toString();
  } catch {
    return "https://herb.ericlewis.ai/v1/models";
  }
}

function normalizeModels(raw: unknown): HerbModelCatalogEntry[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { models?: unknown }).models)
      ? (raw as { models: unknown[] }).models
      : [];

  const seen = new Set<string>();
  const out: HerbModelCatalogEntry[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const name =
      typeof rec.name === "string" && rec.name.trim()
        ? rec.name.trim()
        : typeof rec.id === "string" && rec.id.trim()
          ? rec.id.trim()
          : "";
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const entry: HerbModelCatalogEntry = {
      id: name,
      name,
      description:
        typeof rec.description === "string" ? rec.description.trim() : "",
    };
    if (typeof rec.release_date === "string" && rec.release_date.trim()) {
      entry.release_date = rec.release_date.trim();
    }
    if (rec.capabilities && typeof rec.capabilities === "object" && !Array.isArray(rec.capabilities)) {
      entry.capabilities = rec.capabilities as Record<string, boolean>;
    }
    out.push(entry);
  }
  return out;
}

export async function GET(request: Request) {
  const upstreamUrl = resolveModelsUrl();
  const key =
    request.headers.get("x-typesafe-api-key")?.trim() ||
    process.env.TYPESAFE_API_KEY?.trim() ||
    "";

  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (key) headers.Authorization = `Bearer ${key}`;

    const upstream = await fetch(upstreamUrl, {
      method: "GET",
      headers,
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(8000)]),
      cache: "no-store",
    });

    if (upstream.ok) {
      const payload = await upstream.json();
      const models = normalizeModels(payload);
      if (models.length > 0) {
        return Response.json(
          {
            models,
            source: "live",
          },
          {
            headers: {
              "Cache-Control": "public, max-age=30, stale-while-revalidate=60",
            },
          },
        );
      }
    }
  } catch {
    /* fall through to graceful fallback */
  }

  return Response.json(
    {
      models: FALLBACK_MODELS,
      source: "fallback",
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
