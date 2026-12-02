import {
  isRateLimitDisabled,
  isServerJevConfigured,
  resolveTypesafeApiUrl,
  DEFAULT_TYPESAFE_API_URL,
} from "../../../lib/serverJev";
import { serverRateLimiter } from "../../../lib/serverRateLimit";
import { reportedTokens } from "../../../lib/estimateCost";
import type { ProviderUsage } from "../../../types/usage";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const MAX_ASSETS = 8;
const ALLOWED_OMNI_MODELS = new Set([
  "herb-omni",
  "herb-omni-340m",
  "herb-omni-latest",
  "herb-omni-v3",
  "herb-omni-v3-latest",
  "ericlewis/herb-omni-v3",
]);
const ALLOWED_IMAGE_FORMATS = new Set([
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "bmp",
]);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

function validateOmniRequest(raw: unknown) {
  if (!isPlainObject(raw)) throw Error("Invalid request JSON object.");
  const questions = raw.questions;
  if (
    !isPlainObject(questions) ||
    !Object.keys(questions).length ||
    Object.keys(questions).length > 32
  ) {
    throw Error("Provide between 1 and 32 typed questions.");
  }

  let hasBox = false;
  for (const [qid, q] of Object.entries(questions)) {
    if (!qid.trim() || !isPlainObject(q)) {
      throw Error("Every question must be a named object.");
    }
    const qType = typeof q.type === "string" ? q.type.trim().toLowerCase() : "";
    if (!["noul", "choice", "score", "box"].includes(qType)) {
      throw Error(`Unsupported question type "${qType}" for "${qid}".`);
    }
    if (typeof q.instructions !== "string" || !q.instructions.trim()) {
      throw Error(`Question "${qid}" needs instructions.`);
    }
    if (qType === "box") hasBox = true;
    if (qType === "choice") {
      if (!isPlainObject(q.criteria) || Object.keys(q.criteria).length < 2) {
        throw Error(`Choice question "${qid}" needs at least 2 criteria.`);
      }
    }
    if (qType === "score") {
      if (!Array.isArray(q.criteria) || q.criteria.length < 2) {
        throw Error(`Score question "${qid}" needs at least 2 levels.`);
      }
    }
  }

  const rawModel =
    typeof raw.model === "string" && raw.model.trim()
      ? raw.model.trim().toLowerCase()
      : "herb-omni";
  const model = ALLOWED_OMNI_MODELS.has(rawModel) ? rawModel : "herb-omni";

  if (raw.box_zoom !== undefined && typeof raw.box_zoom !== "boolean") {
    throw Error("Optional 'box_zoom' must be a boolean.");
  }

  let hasImage = false;
  let hasAudio = false;
  const requiredParts = new Set<string>();
  if (raw.assets !== undefined) {
    if (!isPlainObject(raw.assets)) throw Error("Assets must be an object.");
    const assetEntries = Object.entries(raw.assets);
    if (assetEntries.length > MAX_ASSETS) {
      throw Error(`Attach at most ${MAX_ASSETS} media assets per request.`);
    }
    for (const [assetName, spec] of assetEntries) {
      if (!isPlainObject(spec)) {
        throw Error(`Asset "${assetName}" must be an object.`);
      }
      if (typeof spec.part === "string" && spec.part.trim()) {
        requiredParts.add(spec.part.trim());
      }
      if (spec.type === "image") {
        hasImage = true;
        const fmt = typeof spec.format === "string" ? spec.format.toLowerCase() : "";
        if (!ALLOWED_IMAGE_FORMATS.has(fmt)) {
          throw Error(
            `Image asset "${assetName}" format must be png, jpg, jpeg, webp, gif, or bmp.`,
          );
        }
      } else if (spec.type === "audio") {
        hasAudio = true;
      } else {
        throw Error(`Unsupported asset type for "${assetName}".`);
      }
    }
  }

  return {
    payload: { ...raw, model },
    model,
    hasImage,
    hasAudio,
    hasBox,
    requiredParts,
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

  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    return Response.json(
      { error: "Use multipart/form-data with a JSON 'request' field." },
      { status: 415 },
    );
  }

  const contentLength = Number.parseInt(
    request.headers.get("content-length") || "",
    10,
  );
  if (Number.isFinite(contentLength) && contentLength > MAX_UPLOAD_BYTES) {
    return Response.json(
      { error: "Upload exceeds the 15 MiB limit." },
      { status: 413 },
    );
  }

  if (!isServerJevConfigured()) {
    return Response.json(
      { error: "Configure the Herb endpoint on the server to run live requests." },
      { status: 503 },
    );
  }

  let incomingForm: FormData;
  try {
    incomingForm = await request.formData();
  } catch {
    return Response.json(
      { error: "Could not parse multipart form payload." },
      { status: 400 },
    );
  }

  const reqField = incomingForm.get("request");
  if (typeof reqField !== "string" || !reqField.trim()) {
    return Response.json(
      { error: "Missing JSON 'request' part." },
      { status: 400 },
    );
  }

  let validated: ReturnType<typeof validateOmniRequest>;
  try {
    validated = validateOmniRequest(JSON.parse(reqField));
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Invalid request payload." },
      { status: 400 },
    );
  }

  const outboundForm = new FormData();
  outboundForm.append("request", JSON.stringify(validated.payload));

  let totalMediaBytes = 0;
  const attachedParts = new Set<string>();
  for (const [key, value] of incomingForm.entries()) {
    if (key === "request") continue;
    if (value instanceof Blob) {
      totalMediaBytes += value.size;
      if (totalMediaBytes > MAX_UPLOAD_BYTES) {
        return Response.json(
          { error: "Attached media exceeds the 15 MiB limit." },
          { status: 413 },
        );
      }
      const fileName =
        typeof (value as File).name === "string" && (value as File).name
          ? (value as File).name
          : key;
      outboundForm.append(key, value, fileName);
      attachedParts.add(key);
    }
  }

  for (const reqPart of validated.requiredParts) {
    if (!attachedParts.has(reqPart)) {
      return Response.json(
        { error: `Missing multipart attachment for declared asset part "${reqPart}".` },
        { status: 400 },
      );
    }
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
    : serverRateLimiter.acquire(key || `omni:${upstreamUrl}`);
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

  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
      "X-Herb-Model": validated.model,
    };
    if (key) headers.Authorization = `Bearer ${key}`;
    if (validated.hasImage || validated.hasBox) {
      headers["TypeSafe-Danger-Zone-Images"] = "true";
    }
    if (validated.hasAudio) {
      headers["TypeSafe-Danger-Zone-Audio"] = "true";
    }

    const upstream = await fetch(upstreamUrl, {
      method: "POST",
      headers,
      body: outboundForm,
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(60000)]),
      cache: "no-store",
    });

    if (!upstream.ok) {
      const txt = await upstream.text().catch(() => "");
      return Response.json(
        {
          error: `Herb Omni returned HTTP ${upstream.status}${txt ? `: ${txt.slice(0, 220)}` : ""}`,
        },
        {
          status: upstream.status === 429 || upstream.status === 400 ? upstream.status : 502,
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

    const usageReport: ProviderUsage = {
      inputTokens: reportedTokens(data?.usage?.input_tokens),
      outputTokens: reportedTokens(data?.usage?.output_tokens),
      attempted: true,
      status: upstream.status,
      retryAt: null,
      model: typeof data?.model === "string" ? data.model : validated.model,
      upstream: upstreamTarget,
      upstreamMs,
      cache: cacheStatus,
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
            : "Herb Omni request failed. Please try again.",
      },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  } finally {
    permit?.release();
  }
}
