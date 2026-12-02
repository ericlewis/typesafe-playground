import { serverRateLimiter } from "./serverRateLimit";
import type { ProviderUsage } from "../types/usage";
import { reportedTokens } from "./estimateCost";
import { readBoundedBody, validatePayload } from "./api";

export const DEFAULT_TYPESAFE_API_URL = "https://api.typesafe.ai/v1/systemone";

export class JevProviderError extends Error {
  constructor(
    message: string,
    public status: number,
    public usage?: ProviderUsage,
  ) {
    super(message);
  }
}

/** Resolves the upstream System One URL from `TYPESAFE_API_URL` or defaults to TypeSafe's endpoint. */
export function resolveTypesafeApiUrl(): string {
  const raw = process.env.TYPESAFE_API_URL?.trim();
  if (!raw) return DEFAULT_TYPESAFE_API_URL;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new JevProviderError("Invalid TYPESAFE_API_URL on the server.", 503);
  }
  if (!["http:", "https:"].includes(parsed.protocol))
    throw new JevProviderError("Invalid TYPESAFE_API_URL on the server.", 503);
  return parsed.toString();
}

/** Returns true when `TYPESAFE_API_URL` is a valid HTTP(S) URL different from the default TypeSafe endpoint. */
export function isCustomTypesafeApiUrl(): boolean {
  const raw = process.env.TYPESAFE_API_URL?.trim();
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return (
      ["http:", "https:"].includes(parsed.protocol) &&
      parsed.toString() !== DEFAULT_TYPESAFE_API_URL
    );
  } catch {
    return false;
  }
}

/** Returns true when a server API key or valid custom upstream URL is configured. */
export function isServerJevConfigured(): boolean {
  return !!process.env.TYPESAFE_API_KEY?.trim() || isCustomTypesafeApiUrl();
}

/** Returns true when `TYPESAFE_DISABLE_RATE_LIMIT` opts out of playground rate limits. */
export function isRateLimitDisabled(): boolean {
  const raw = process.env.TYPESAFE_DISABLE_RATE_LIMIT?.trim().toLowerCase();
  return raw === "1" || raw === "true";
}

const ALLOWED_HERB_HEADER_MODELS = new Set([
  "herb-latest",
  "herb-150m",
  "herb-380m",
  "herb-380m-latest",
  "herb-omni",
  "herb-omni-340m",
  "herb-omni-latest",
  "herb-omni-v3",
  "herb-omni-v3-latest",
  "herb-240m-vl",
]);

export interface HerbResponseTelemetry {
  upstream: string | null;
  upstreamMs: number | null;
  upstreamMsRaw: string | null;
  cache: string | null;
  serverTiming: string | null;
  truncated: boolean | null;
  maxSeqLen: number | null;
  droppedStateTokens: number | null;
}

function parseOptionalIntHeader(raw: string | null): number | null {
  if (raw === null) return null;
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isInteger(num) ? num : null;
}

export function extractHerbResponseTelemetry(headers: Headers): HerbResponseTelemetry {
  const upstream = headers.get("x-herb-upstream");
  const upstreamMsRaw = headers.get("x-herb-upstream-ms");
  const upstreamMs =
    upstreamMsRaw && Number.isFinite(Number(upstreamMsRaw)) ? Number(upstreamMsRaw) : null;
  const cache = headers.get("x-herb-cache");
  const serverTiming = headers.get("server-timing");
  const truncRaw = headers.get("x-herb-truncated");
  const truncated = truncRaw === "true" ? true : truncRaw === "false" ? false : null;
  return {
    upstream,
    upstreamMs,
    upstreamMsRaw,
    cache,
    serverTiming,
    truncated,
    maxSeqLen: parseOptionalIntHeader(headers.get("x-herb-max-seq-len")),
    droppedStateTokens: parseOptionalIntHeader(headers.get("x-herb-dropped-state-tokens")),
  };
}

export function attachHerbResponseHeaders(
  responseHeaders: Record<string, string>,
  telemetry: Partial<HerbResponseTelemetry>,
): void {
  if (telemetry.upstream) responseHeaders["X-Herb-Upstream"] = telemetry.upstream;
  if (telemetry.upstreamMsRaw) {
    responseHeaders["X-Herb-Upstream-Ms"] = telemetry.upstreamMsRaw;
  } else if (telemetry.upstreamMs != null) {
    responseHeaders["X-Herb-Upstream-Ms"] = String(telemetry.upstreamMs);
  }
  if (telemetry.cache) responseHeaders["X-Herb-Cache"] = telemetry.cache;
  if (telemetry.serverTiming) responseHeaders["Server-Timing"] = telemetry.serverTiming;
  if (typeof telemetry.truncated === "boolean") {
    responseHeaders["X-Herb-Truncated"] = telemetry.truncated ? "true" : "false";
  }
  if (telemetry.maxSeqLen != null) {
    responseHeaders["X-Herb-Max-Seq-Len"] = String(telemetry.maxSeqLen);
  }
  if (telemetry.droppedStateTokens != null) {
    responseHeaders["X-Herb-Dropped-State-Tokens"] = String(telemetry.droppedStateTokens);
  }
}

/** Maps default `jev-*` / `herb-latest` identifiers using `X-Herb-Model` or `TYPESAFE_MODEL`. */
export function resolveUpstreamModel(
  requestedModel: string,
  headerModel?: string | null,
): string {
  const cleanHeader = headerModel?.trim().toLowerCase() ?? "";
  if (
    cleanHeader &&
    ALLOWED_HERB_HEADER_MODELS.has(cleanHeader) &&
    (/^(?:jev|herb)-latest$/i.test(requestedModel) ||
      /^jev-/i.test(requestedModel) ||
      !requestedModel.trim())
  )
    return cleanHeader;
  const configured = process.env.TYPESAFE_MODEL?.trim();
  if (configured && /^jev-/i.test(requestedModel)) return configured;
  return requestedModel;
}

/** Server/CLI transport. Keys stay out of model payloads and responses. */
export async function serverJevTransport(
  value: unknown,
  signal?: AbortSignal,
  override?: string | null,
  modelOverride?: string | null,
) {
  const payload = validatePayload(value);
  const key = override?.trim() || process.env.TYPESAFE_API_KEY?.trim() || "";
  if (
    override !== undefined &&
    override !== null &&
    (!override.trim() ||
      !/^[\x21-\x7e]+$/.test(override.trim()) ||
      override.length > 1024)
  )
    throw new JevProviderError("Invalid API key override.", 400);
  const upstreamUrl = resolveTypesafeApiUrl();
  const customUpstream = upstreamUrl !== DEFAULT_TYPESAFE_API_URL;
  if (!key && !customUpstream)
    throw new JevProviderError(
      "Configure the Herb endpoint on the server to run live requests.",
      503,
    );
  if (signal?.aborted)
    throw new JevProviderError("Request cancelled before sending.", 499);
  const permit = isRateLimitDisabled()
    ? null
    : serverRateLimiter.acquire(key || `custom-endpoint:${upstreamUrl}`);
  if (permit && !permit.allowed)
    throw new JevProviderError(
      "Playground server safety limit reached (60 requests/minute, 2 concurrent per server instance). No request was sent to Herb. Retry after the displayed cooldown.",
      429,
      {
        attempted: false,
        inputTokens: null,
        outputTokens: null,
        status: 429,
        retryAt: permit.report.retryAt,
        rateLimit: permit.report,
      },
    );
  try {
    const resolvedModel = resolveUpstreamModel(payload.model, modelOverride);
    const upstreamPayload = {
      ...payload,
      model: resolvedModel,
    };
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-Herb-Model": resolvedModel,
    };
    if (key) headers.Authorization = `Bearer ${key}`;
    const upstream = await fetch(upstreamUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(upstreamPayload),
      signal: AbortSignal.any([
        ...(signal ? [signal] : []),
        AbortSignal.timeout(45000),
      ]),
      cache: "no-store",
    });
    if (!upstream.ok) {
      const retry = upstream.headers.get("retry-after");
      const retryMs =
        retry && /^\d+(?:\.\d+)?$/.test(retry)
          ? Date.now() + Number(retry) * 1000
          : retry
            ? Date.parse(retry)
            : NaN;
      const retryAt =
        Number.isFinite(retryMs) &&
        retryMs > Date.now() &&
        retryMs < 8640000000000000
          ? new Date(retryMs).toISOString()
          : null;
      await upstream.body?.cancel();
      throw new JevProviderError(
        upstream.status === 429
          ? "Herb rate limit reached. Live Herb calls are paused; see usage for reset information."
          : upstream.status === 402
            ? "Herb endpoint quota requires attention (HTTP 402)."
            : `Herb returned HTTP ${upstream.status}. Check your endpoint configuration or try again.`,
        [429, 402].includes(upstream.status) ? upstream.status : 502,
        {
          inputTokens: null,
          outputTokens: null,
          attempted: true,
          status: upstream.status,
          retryAt,
        },
      );
    }
    const data = JSON.parse(
      await readBoundedBody(upstream.body, 2 * 1024 * 1024),
    );
    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data) ||
      !data.answers ||
      typeof data.answers !== "object" ||
      Array.isArray(data.answers)
    )
      throw Error("Invalid upstream response.");
    const telemetry = extractHerbResponseTelemetry(upstream.headers);
    return {
      ...data,
      _playgroundUsage: {
        inputTokens: reportedTokens(data.usage?.input_tokens),
        outputTokens: reportedTokens(data.usage?.output_tokens),
        attempted: true,
        status: upstream.status,
        retryAt: null,
        model: typeof data.model === "string" ? data.model : resolvedModel,
        upstream: telemetry.upstream,
        upstreamMs: telemetry.upstreamMs,
        cache: telemetry.cache,
        truncated: telemetry.truncated,
        maxSeqLen: telemetry.maxSeqLen,
        droppedStateTokens: telemetry.droppedStateTokens,
        ...(permit ? { rateLimit: permit.report } : {}),
      } satisfies ProviderUsage,
    };
  } catch (e) {
    if (e instanceof JevProviderError) throw e;
    throw new JevProviderError(
      "Herb could not complete this request. Please try again.",
      502,
      {
        inputTokens: null,
        outputTokens: null,
        attempted: true,
        status: 502,
        retryAt: null,
      },
    );
  } finally {
    permit?.release();
  }
}
