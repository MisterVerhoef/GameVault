import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTsModule } from "../scripts/load-ts-module.mjs";

const { createBrowseCatalogue, buildLibraryView, readHomeQuery } = loadTsModule(
  "src/data/library-view.ts",
);
const { shouldQueryIgdbLiveSearch } = loadTsModule("src/data/hybrid-search.ts");

function game(overrides) {
  return {
    id: "id",
    slug: "slug",
    title: "Title",
    platforms: ["PC"],
    genres: ["Action"],
    ...overrides,
  };
}

const records = [
  game({ id: "zelda-totk", slug: "zelda-totk", title: "The Legend of Zelda: Tears of the Kingdom" }),
  game({ id: "zelda-botw", slug: "zelda-botw", title: "The Legend of Zelda: Breath of the Wild" }),
  game({ id: "mario-odyssey", slug: "mario-odyssey", title: "Super Mario Odyssey" }),
];

function catalogue() {
  return createBrowseCatalogue(
    { schemaVersion: 1, games: records },
    {
      schemaVersion: 1,
      games: records.map((record) => ({
        id: record.id,
        terms: `${record.id} ${record.title}`.toLowerCase(),
      })),
    },
  );
}

test("search-from-URL keeps the term and still triggers live IGDB when the catalogue has no match", () => {
  const query = readHomeQuery({ search: "Some Obscure Game Not In Catalogue" });
  assert.equal(query.search, "Some Obscure Game Not In Catalogue");

  const view = buildLibraryView(catalogue(), query, []);
  assert.equal(view.searching, true);
  assert.equal(view.trimmedSearch, "Some Obscure Game Not In Catalogue");
  assert.ok(view.wall, "expected a search wall for the URL search term");
  // Findability rule: a title missing from the catalogue must still query live IGDB,
  // never render a not-found state.
  assert.equal(shouldQueryIgdbLiveSearch(view.trimmedSearch, view.wall.games), true);
});

test("the default static view never drops or invents a search term", () => {
  const query = readHomeQuery({});
  assert.equal(query.search, "");

  const view = buildLibraryView(catalogue(), query, []);
  assert.equal(view.searching, false);
  assert.equal(view.trimmedSearch, "");
  assert.equal(view.wall, null);
});

test("a URL search that is in the catalogue still renders the search wall", () => {
  const query = readHomeQuery({ search: "Tears of the Kingdom" });
  const view = buildLibraryView(catalogue(), query, []);
  assert.equal(view.searching, true);
  assert.equal(view.trimmedSearch, "Tears of the Kingdom");
  assert.ok(view.wall);
  assert.ok(view.wall.games.length > 0);
});
