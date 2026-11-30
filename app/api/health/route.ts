import {
  isRateLimitDisabled,
  isServerJevConfigured,
} from "../../../lib/serverJev";

export const dynamic = "force-dynamic";
export function GET() {
  return Response.json(
    {
      ok: true,
      configured: isServerJevConfigured(),
      ...(isRateLimitDisabled() ? { unthrottled: true } : {}),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
