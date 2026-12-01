import {
  isRateLimitDisabled,
  isServerJevConfigured,
} from "../../../lib/serverJev";
import { isLocalBrowserDisabled } from "../../../lib/browserRunOrigin";

export const dynamic = "force-dynamic";
export function GET() {
  return Response.json(
    {
      ok: true,
      configured: isServerJevConfigured(),
      ...(isRateLimitDisabled() ? { unthrottled: true } : {}),
      ...(isLocalBrowserDisabled() ? { localBrowserDisabled: true } : {}),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
