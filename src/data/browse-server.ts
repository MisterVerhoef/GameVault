import { readFileSync } from "node:fs";
import { join } from "node:path";
import cloudStreamingCatalogue from "../../public/catalog/cloud-streaming.json";
import playAnywhereCatalogue from "../../public/catalog/play-anywhere.json";
import {
  createBrowseCatalogue,
  registerCloudStreamingCatalogue,
  registerPlayAnywhereCatalogue,
  type BrowseCatalogue,
  type BrowseIndexFile,
  type SearchIndexFile,
} from "./library-view";

let catalogue: BrowseCatalogue | null = null;

// Server-only: this reads the catalogue from disk. Client list pages fetch the same files.

function readCatalog(fileName: "browse-index.json" | "search-index.json") {
  return JSON.parse(readFileSync(join(process.cwd(), "public/catalog", fileName), "utf8"));
}

/** Card and search records for list pages. The full games index stays off this path. */
export function getBrowseCatalogue(): BrowseCatalogue {
  if (!catalogue) {
    // Badge data is statically imported so the Next.js file trace bundles it; it must
    // be registered before any server-side card is built.
    registerCloudStreamingCatalogue(cloudStreamingCatalogue);
    registerPlayAnywhereCatalogue(playAnywhereCatalogue);
    catalogue = createBrowseCatalogue(
      readCatalog("browse-index.json") as BrowseIndexFile,
      readCatalog("search-index.json") as SearchIndexFile,
    );
  }
  return catalogue;
}
