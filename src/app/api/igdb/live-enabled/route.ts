import { igdbLiveEnabled } from "@/lib/igdb/live-enabled";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public runtime signal (a boolean only, never the credentials) so statically
 * prerendered pages like "/" can enable live IGDB search when the server has it
 * configured. The build-time value cannot be trusted: build and runtime env
 * may differ (e.g. IGDB_MOCK is only set on the test webServer).
 */
export async function GET() {
  return Response.json(
    { enabled: igdbLiveEnabled() },
    { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } },
  );
}
