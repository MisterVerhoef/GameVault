import { readFileSync } from "node:fs";
import { join } from "node:path";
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

function readCatalog(
  fileName:
    "browse-index.json" | "search-index.json" | "cloud-streaming.json" | "play-anywhere.json",
) {
  return JSON.parse(readFileSync(join(process.cwd(), "public/catalog", fileName), "utf8"));
}

/** Card and search records for list pages. The full games index stays off this path. */
export function getBrowseCatalogue(): BrowseCatalogue {
  if (!catalogue) {
    // Badge data must be registered before any server-side card is built.
    registerCloudStreamingCatalogue(readCatalog("cloud-streaming.json"));
    registerPlayAnywhereCatalogue(readCatalog("play-anywhere.json"));
    catalogue = createBrowseCatalogue(
      readCatalog("browse-index.json") as BrowseIndexFile,
      readCatalog("search-index.json") as SearchIndexFile,
    );
  }
  return catalogue;
}
