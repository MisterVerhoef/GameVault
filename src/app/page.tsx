import HomeScreen from "@/components/HomeScreen";
import { getBrowseCatalogue } from "@/data/browse-server";
import { buildLibraryView, readHomeQuery } from "@/data/library-view";
import { igdbLiveEnabled } from "@/lib/igdb/live-enabled";

export default function Home() {
  // Static default view; HomeScreen derives the real view from the URL on the client.
  const initialView = buildLibraryView(getBrowseCatalogue(), readHomeQuery({}), []);

  return <HomeScreen initialView={initialView} igdbLiveEnabled={igdbLiveEnabled()} />;
}
