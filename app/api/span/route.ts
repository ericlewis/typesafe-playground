import {
  isRateLimitDisabled,
  resolveTypesafeApiUrl,
  DEFAULT_TYPESAFE_API_URL,
} from "../../../lib/serverJev";
import { serverRateLimiter } from "../../../lib/serverRateLimit";
import { reportedTokens } from "../../../lib/estimateCost";
import { readBoundedBody } from "../../../lib/api";
import { SPAN_MODES, type SpanMode } from "../../../lib/span-presets";
import type { ProviderUsage } from "../../../types/usage";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BODY_BYTES = 512 * 1024;
const MODEL_SLUG_RE = /^[a-z0-9][a-z0-9._/-]{1,63}$/i;
const ALLOWED_MODES = new Set<string>(SPAN_MODES);

class ValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

function resolveDotPath(obj: Record<string, unknown>, path: string): unknown {
  let cur: unknown = obj;
  for (const part of path.split(".")) {
    if (!isPlainObject(cur) || !(part in cur)) return undefined;
    cur = cur[part];
  }
  return cur;
}

function validateSpanRequest(raw: unknown) {
  if (!isPlainObject(raw)) {
    throw new ValidationError("Invalid request JSON object.", 400);
  }
  const { state, questions } = raw;
  if (typeof state !== "string" && !isPlainObject(state)) {
    throw new ValidationError("Field 'state' must be a string or JSON object.", 400);
  }
  if (
    !isPlainObject(questions) ||
    !Object.keys(questions).length ||
    Object.keys(questions).length > 32
  ) {
    throw new ValidationError("Provide between 1 and 32 typed questions.", 400);
  }

  for (const [qid, q] of Object.entries(questions)) {
    if (!qid.trim() || !isPlainObject(q)) {
      throw new ValidationError("Every question must be a named object.", 400);
    }
    const qType = typeof q.type === "string" ? q.type.trim().toLowerCase() : "";
    if (!["span", "noul", "choice", "score"].includes(qType)) {
      throw new ValidationError(
        `Unsupported question type "${qType}" for "${qid}".`,
        400,
      );
    }
    if (typeof q.instructions !== "string" || !q.instructions.trim()) {
      throw new ValidationError(`Question "${qid}" needs instructions.`, 400);
    }
    if (qType === "span") {
      if (q.mode !== undefined) {
        if (typeof q.mode !== "string" || !ALLOWED_MODES.has(q.mode.trim().toLowerCase())) {
          throw new ValidationError(
            `Question "${qid}" has invalid span mode "${String(q.mode)}".`,
            400,
          );
        }
      }
      if (isPlainObject(state)) {
        const target = typeof q.target === "string" ? q.target.trim() : "";
        if (!target) {
          throw new ValidationError(
            `Span question "${qid}" requires a non-empty 'target' string path when 'state' is an object.`,
            422,
          );
        }
        const resolved = resolveDotPath(state, target);
        if (typeof resolved !== "string") {
          throw new ValidationError(
            `Span question "${qid}" target "${target}" must resolve to a string in 'state'.`,
            422,
          );
        }
      }
      if (q.threshold !== undefined) {
        if (typeof q.threshold !== "number" || !Number.isFinite(q.threshold) || q.threshold < 0.05 || q.threshold > 0.99) {
          throw new ValidationError(
            `Span question "${qid}" threshold must be a number in [0.05, 0.99].`,
            400,
          );
        }
      }
      if (q.max_spans !== undefined) {
        if (typeof q.max_spans !== "number" || !Number.isInteger(q.max_spans) || q.max_spans < 1 || q.max_spans > 64) {
          throw new ValidationError(
            `Span question "${qid}" max_spans must be an integer in [1, 64].`,
            400,
          );
        }
      }
      if (q.allow_overlap !== undefined && typeof q.allow_overlap !== "boolean") {
        throw new ValidationError(
          `Span question "${qid}" allow_overlap must be a boolean.`,
          400,
        );
      }
      if (q.labels !== undefined && q.labels !== null) {
        if (!isPlainObject(q.labels)) {
          throw new ValidationError(
            `Span question "${qid}" labels must be a label -> description object.`,
            400,
          );
        }
      }
    } else if (qType === "choice") {
      if (!isPlainObject(q.criteria) || Object.keys(q.criteria).length < 2) {
        throw new ValidationError(`Choice question "${qid}" needs at least 2 criteria.`, 400);
      }
    } else if (qType === "score") {
      if (!Array.isArray(q.criteria) || q.criteria.length < 2) {
        throw new ValidationError(`Score question "${qid}" needs at least 2 levels.`, 400);
      }
    }
  }

  const rawModel =
    typeof raw.model === "string" && raw.model.trim()
      ? raw.model.trim()
      : "herb-latest";
  const model = MODEL_SLUG_RE.test(rawModel) ? rawModel : "herb-latest";

  let adapter: string | undefined;
  if (raw.adapter !== undefined && raw.adapter !== null) {
    if (typeof raw.adapter !== "string" || !raw.adapter.trim()) {
      throw new ValidationError("Optional 'adapter' must be a non-empty string.", 400);
    }
    adapter = raw.adapter.trim();
  }

  const normalizedPayload: Record<string, unknown> = {
    ...raw,
    model,
  };
  if (adapter) normalizedPayload.adapter = adapter;

  return {
    payload: normalizedPayload,
    model,
    adapter,
    modes: Object.values(questions)
      .filter((q): q is Record<string, unknown> => isPlainObject(q) && q.type === "span")
      .map((q) => (typeof q.mode === "string" ? q.mode.trim().toLowerCase() : "custom") as SpanMode),
  };
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  let sameOrigin = true;
  try {
    if (origin) {
      sameOrigin =
        new URL(origin).host ===
          (request.headers.get("host") || new URL(request.url).host) &&
        ["http:", "https:"].includes(new URL(origin).protocol);
    }
  } catch {
    sameOrigin = false;
  }
  if (!sameOrigin || request.headers.get("sec-fetch-site") === "cross-site") {
    return Response.json(
      { error: "Cross-origin requests are not allowed." },
      { status: 403 },
    );
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return Response.json({ error: "Use application/json." }, { status: 415 });
  }

  let validated: ReturnType<typeof validateSpanRequest>;
  try {
    const rawBody = await readBoundedBody(request.body, MAX_BODY_BYTES);
    validated = validateSpanRequest(JSON.parse(rawBody));
  } catch (err) {
    const status = err instanceof ValidationError ? err.status : 400;
    return Response.json(
      {
        error: err instanceof Error ? err.message : "Invalid span request.",
        _playgroundUsage: { attempted: false },
      },
      { status },
    );
  }

  const upstreamUrl = resolveTypesafeApiUrl();
  const key =
    request.headers.get("x-typesafe-api-key")?.trim() ||
    process.env.TYPESAFE_API_KEY?.trim() ||
    "";
  if (!key && upstreamUrl === DEFAULT_TYPESAFE_API_URL) {
    return Response.json(
      { error: "Configure TYPESAFE_API_URL or TYPESAFE_API_KEY on the server." },
      { status: 503 },
    );
  }

  const permit = isRateLimitDisabled()
    ? null
    : serverRateLimiter.acquire(key || `span:${upstreamUrl}`);
  if (permit && !permit.allowed) {
    return Response.json(
      {
        error: "Playground server safety limit reached. Retry after cooldown.",
        _playgroundUsage: {
          attempted: false,
          inputTokens: null,
          outputTokens: null,
          status: 429,
          retryAt: permit.report.retryAt,
          rateLimit: permit.report,
        },
      },
      { status: 429 },
    );
  }

  const startedAt = Date.now();
  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-Herb-Model": validated.model,
    };
    if (key) headers.Authorization = `Bearer ${key}`;
    const bypassCache =
      request.headers.get("cache-control")?.toLowerCase().includes("no-store") ||
      request.headers.get("x-herb-no-store") === "1";
    if (bypassCache) headers["Cache-Control"] = "no-store";

    const upstream = await fetch(upstreamUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(validated.payload),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(60000)]),
      cache: "no-store",
    });

    const clientMs = Date.now() - startedAt;

    if (!upstream.ok) {
      const txt = await upstream.text().catch(() => "");
      const status =
        upstream.status === 400 || upstream.status === 422 || upstream.status === 429
          ? upstream.status
          : 502;
      return Response.json(
        {
          error: `Herb Span returned HTTP ${upstream.status}${txt ? `: ${txt.slice(0, 260)}` : ""}`,
          _playgroundUsage: {
            attempted: true,
            status: upstream.status,
            clientMs,
          },
        },
        {
          status,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }

    const data = await upstream.json();
    const upstreamTarget = upstream.headers.get("x-herb-upstream");
    const upstreamMsRaw = upstream.headers.get("x-herb-upstream-ms");
    const upstreamMs =
      upstreamMsRaw && Number.isFinite(Number(upstreamMsRaw))
        ? Number(upstreamMsRaw)
        : null;
    const cacheStatus = upstream.headers.get("x-herb-cache");
    const serverTiming = upstream.headers.get("server-timing");

    const responseHeaders: Record<string, string> = {
      "Cache-Control": "no-store",
    };
    if (upstreamTarget) responseHeaders["X-Herb-Upstream"] = upstreamTarget;
    if (upstreamMsRaw) responseHeaders["X-Herb-Upstream-Ms"] = upstreamMsRaw;
    if (cacheStatus) responseHeaders["X-Herb-Cache"] = cacheStatus;
    if (serverTiming) responseHeaders["Server-Timing"] = serverTiming;

    const usageReport: ProviderUsage & { serverTiming?: string | null; clientMs?: number } = {
      inputTokens: reportedTokens(data?.usage?.input_tokens),
      outputTokens: reportedTokens(data?.usage?.output_tokens),
      attempted: true,
      status: upstream.status,
      retryAt: null,
      model: typeof data?.model === "string" ? data.model : validated.model,
      upstream: upstreamTarget,
      upstreamMs,
      cache: cacheStatus,
      serverTiming,
      clientMs,
      ...(permit ? { rateLimit: permit.report } : {}),
    };

    return Response.json(
      {
        ...data,
        _serverTiming: serverTiming,
        _playgroundUsage: usageReport,
      },
      { headers: responseHeaders },
    );
  } catch (err) {
    return Response.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Herb Span request failed. Please try again.",
      },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  } finally {
    permit?.release();
  }
}
