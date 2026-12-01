import { serverJevTransport, JevProviderError } from "../../../lib/serverJev";
import { readBoundedBody, validatePayload } from "../../../lib/api";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  let sameOrigin = true;
  try {
    if (origin)
      sameOrigin =
        new URL(origin).host ===
          (request.headers.get("host") || new URL(request.url).host) &&
        ["http:", "https:"].includes(new URL(origin).protocol);
  } catch {
    sameOrigin = false;
  }
  if (!sameOrigin || request.headers.get("sec-fetch-site") === "cross-site")
    return Response.json(
      { error: "Cross-origin requests are not allowed." },
      { status: 403 },
    );
  if (!request.headers.get("content-type")?.includes("application/json"))
    return Response.json({ error: "Use application/json." }, { status: 415 });
  let payload;
  try {
    payload = validatePayload(
      JSON.parse(await readBoundedBody(request.body, 512 * 1024)),
    );
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error ? error.message : "Invalid request.",
        _playgroundUsage: { attempted: false },
      },
      { status: 400 },
    );
  }
  try {
    const result = await serverJevTransport(
      payload,
      request.signal,
      request.headers.get("x-typesafe-api-key"),
      request.headers.get("x-herb-model"),
    );
    const responseHeaders: Record<string, string> = {
      "Cache-Control": "no-store",
    };
    const usage = result?._playgroundUsage;
    if (usage?.upstream) responseHeaders["X-Herb-Upstream"] = usage.upstream;
    if (usage?.upstreamMs != null)
      responseHeaders["X-Herb-Upstream-Ms"] = String(usage.upstreamMs);
    if (usage?.cache) responseHeaders["X-Herb-Cache"] = usage.cache;
    return Response.json(result, { headers: responseHeaders });
  } catch (error) {
    return Response.json(
      {
        _playgroundUsage:
          error instanceof JevProviderError
            ? (error.usage ?? { attempted: false })
            : { attempted: false },
        error:
          error instanceof JevProviderError
            ? error.message
            : "Herb could not complete this request. Please try again.",
      },
      {
        status: error instanceof JevProviderError ? error.status : 502,
        headers: {
          "Cache-Control": "no-store",
          ...(error instanceof JevProviderError && error.usage?.retryAt
            ? {
                "Retry-After": String(
                  Math.max(
                    1,
                    Math.ceil(
                      (Date.parse(error.usage.retryAt) - Date.now()) / 1000,
                    ),
                  ),
                ),
              }
            : {}),
        },
      },
    );
  }
}
