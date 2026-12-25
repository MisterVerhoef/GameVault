import HomeScreen from "@/components/HomeScreen";
import { getBrowseCatalogue } from "@/data/browse-server";
import { buildLibraryView, readHomeQuery } from "@/data/library-view";
import { igdbLiveEnabled } from "@/lib/igdb/live-enabled";

/**
 * Runs while the static HTML is still parsing, before first paint: when the
 * URL carries a search term (?search= / ?q=), flag the document so the home
 * hero is never painted and the results skeleton shows from the first frame.
 */
const markUrlSearchScript = `try{var p=new URLSearchParams(window.location.search);var s=p.get("search")||p.get("q");if(s&&s.trim())document.documentElement.classList.add("gv-url-search")}catch(e){}`;

export default function Home() {
  // Static default view; HomeScreen derives the real view from the URL on the client.
  const initialView = buildLibraryView(getBrowseCatalogue(), readHomeQuery({}), []);

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: markUrlSearchScript }} />
      <HomeScreen initialView={initialView} igdbLiveEnabled={igdbLiveEnabled()} />
    </>
  );
}
