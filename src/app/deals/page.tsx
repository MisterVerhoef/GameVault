import type { Metadata } from "next";
import DealsScreen from "@/components/DealsScreen";
import { getPlayStationDeals } from "@/data/playstation-deals-fetch";
import { listPlayStationDealPublishers } from "@/data/playstation-deals-normalize";
import { getXboxDeals } from "@/data/xbox-deals-fetch";
import { listXboxDealPublishers } from "@/data/xbox-deals-normalize";

// Matches the 3 h window of the underlying Xbox/PlayStation deals fetches.
export const revalidate = 10800;

export const metadata: Metadata = {
  title: "Deals · GameVault",
  description:
    "Xbox and PlayStation Store deals in the Netherlands, with GameVault catalogue links when available.",
};

export default async function DealsPage() {
  // Platform, publisher filters and the clean-publisher redirect are derived
  // from the URL on the client (DealsScreen), so this page can stay ISR.
  const [xbox, playstation] = await Promise.all([
    getXboxDeals(),
    getPlayStationDeals(),
  ]);
  const xboxPublisherOptions = listXboxDealPublishers(xbox.deals);
  const psPublisherOptions = listPlayStationDealPublishers(playstation.deals);

  return (
    <DealsScreen
      xbox={xbox}
      playstation={playstation}
      xboxPublisherOptions={xboxPublisherOptions}
      psPublisherOptions={psPublisherOptions}
    />
  );
}
