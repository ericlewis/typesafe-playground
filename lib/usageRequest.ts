import { browserRequestQueue } from "./browserRequestQueue";
import { jevHeaders } from "./api-key";
import { recordLastTelemetry } from "./herbModel";
import {
  assertUsageAvailable,
  recordUsage,
  usageContext,
} from "./logUsageEntry";
import type { ProviderUsage } from "../types/usage";
import { workspaceIdFromPath } from "./routes";
/** One instrumentation point for every browser-to-Jev transport. */
export async function usageRequest(
  endpoint: string,
  payload: unknown,
  signal?: AbortSignal,
  options: { mock?: boolean; example?: string } = {},
) {
  if (options.mock) return sendUsageRequest(endpoint, payload, signal, options);
  assertUsageAvailable();
  const key = jevHeaders()["X-TypeSafe-API-Key"];
  return browserRequestQueue.run(() => {
    assertUsageAvailable();
    if (jevHeaders()["X-TypeSafe-API-Key"] !== key)
      throw Error(
        "API key changed while queued. Run again with the selected key.",
      );
    if (signal?.aborted) throw signal.reason;
    return sendUsageRequest(endpoint, payload, signal, options);
  }, signal);
}
async function sendUsageRequest(
  endpoint: string,
  payload: unknown,
  signal?: AbortSignal,
  options: { mock?: boolean; example?: string } = {},
) {
  const context = usageContext();
  const example =
    options.example ??
    (typeof window !== "undefined"
      ? workspaceIdFromPath(window.location.pathname)
      : "unknown");
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: options.mock
        ? { "Content-Type": "application/json" }
        : jevHeaders(),
      body: JSON.stringify(payload),
      signal,
    });
  } catch (e) {
    if (!options.mock)
      recordUsage(
        payload,
        null,
        signal?.aborted ? "cancelled" : "failed",
        endpoint,
        context,
        example,
      );
    throw e;
  }
  let data: any;
  let invalidBody = false;
  try {
    data = await response.json();
  } catch {
    invalidBody = true;
    data = { error: `Request failed (${response.status}): invalid response.` };
  }
  if (!options.mock) {
    const upstreamHeader = response.headers.get("X-Herb-Upstream");
    const upstreamMsHeader = response.headers.get("X-Herb-Upstream-Ms");
    const cacheHeader = response.headers.get("X-Herb-Cache");
    const report: ProviderUsage = data?._playgroundUsage ?? {
      inputTokens: data?.usage?.input_tokens ?? null,
      outputTokens: data?.usage?.output_tokens ?? null,
      attempted: true,
      status: response.status,
      retryAt: null,
      model: typeof data?.model === "string" ? data.model : null,
      upstream: upstreamHeader,
      upstreamMs:
        upstreamMsHeader && Number.isFinite(Number(upstreamMsHeader))
          ? Number(upstreamMsHeader)
          : null,
      cache: cacheHeader,
    };
    recordLastTelemetry({
      model:
        report.model ??
        (typeof data?.model === "string" ? data.model : null),
      upstream: report.upstream ?? upstreamHeader,
      upstreamMs:
        report.upstreamMs ??
        (upstreamMsHeader && Number.isFinite(Number(upstreamMsHeader))
          ? Number(upstreamMsHeader)
          : null),
      cache: report.cache ?? cacheHeader,
    });
    recordUsage(
      payload,
      report,
      signal?.aborted
        ? "cancelled"
        : response.ok && !invalidBody
          ? "success"
          : "failed",
      endpoint,
      context,
      example,
    );
  }
  if (!response.ok || invalidBody)
    throw Error(data.error || `Request failed (${response.status}).`);
  return data;
}
