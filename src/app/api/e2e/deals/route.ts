import { getPlayStationDeals } from "@/data/playstation-deals-fetch";
import { listPlayStationDealPublishers } from "@/data/playstation-deals-normalize";
import { getXboxDeals } from "@/data/xbox-deals-fetch";
import { listXboxDealPublishers } from "@/data/xbox-deals-normalize";

export const runtime = "nodejs";

/**
 * E2E-only deals fixture endpoint. Returns the same props the static /deals page
 * would have baked when GAMEVAULT_E2E_*_DEALS env vars are set (playwright webServer
 * env), so the ISR page can stay static. 404 in production (no env vars set).
 */
export async function GET() {
  const e2eXbox = process.env.GAMEVAULT_E2E_XBOX_DEALS === "1";
  const e2ePs = process.env.GAMEVAULT_E2E_PLAYSTATION_DEALS;
  if (!e2eXbox && e2ePs !== "1" && e2ePs !== "unavailable") {
    return new Response(null, { status: 404 });
  }
  const [xbox, playstation] = await Promise.all([
    getXboxDeals(),
    getPlayStationDeals(),
  ]);
  return Response.json({
    xbox,
    playstation,
    xboxPublisherOptions: listXboxDealPublishers(xbox.deals),
    psPublisherOptions: listPlayStationDealPublishers(playstation.deals),
  });
}
