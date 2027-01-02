import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTsModule } from "../scripts/load-ts-module.mjs";
import "./screenshot-srcset.test.mjs";

const { compactBrowseCover, expandBrowseCover } = loadTsModule("src/data/browse-cover.ts");
const { createBrowseCatalogue } = loadTsModule("src/data/library-view.ts");

const IGDB_COVER_BIG = "https://images.igdb.com/igdb/image/upload/t_cover_big/co1a2b3.jpg";

test("compact and expand round-trip an IGDB t_cover_big URL through a hash", () => {
  const compact = compactBrowseCover(IGDB_COVER_BIG);
  assert.deepEqual(compact, { coverId: "co1a2b3" });
  assert.equal(expandBrowseCover(compact), IGDB_COVER_BIG);
  assert.deepEqual(expandBrowseCover(compactBrowseCover(IGDB_COVER_BIG)), IGDB_COVER_BIG);
});

test("compact keeps a non-IGDB URL in cover unchanged", () => {
  const url = "https://example.com/covers/game.jpg";
  assert.deepEqual(compactBrowseCover(url), { cover: url });
  assert.equal(expandBrowseCover(compactBrowseCover(url)), url);
});

test("compact keeps a different IGDB t_ size URL in cover unchanged", () => {
  const url = "https://images.igdb.com/igdb/image/upload/t_thumb/co1a2b3.jpg";
  assert.deepEqual(compactBrowseCover(url), { cover: url });
  assert.equal(expandBrowseCover(compactBrowseCover(url)), url);
});

test("compact and expand handle undefined without inventing a cover", () => {
  assert.deepEqual(compactBrowseCover(undefined), {});
  assert.equal(expandBrowseCover({}), undefined);
  assert.equal(expandBrowseCover(compactBrowseCover(undefined)), undefined);
});

function record(overrides) {
  return {
    id: "id",
    slug: "slug",
    title: "Title",
    platforms: ["PC"],
    ...overrides,
  };
}

test("createBrowseCatalogue expands coverId and still accepts legacy cover records", () => {
  const catalogue = createBrowseCatalogue(
    {
      schemaVersion: 1,
      games: [
        record({ id: "compact", coverId: "co1a2b3" }),
        record({ id: "legacy", cover: IGDB_COVER_BIG }),
        record({ id: "external", cover: "https://example.com/cover.jpg" }),
        record({ id: "none" }),
      ],
    },
    null,
  );
  assert.equal(catalogue.byId.get("compact").cover, IGDB_COVER_BIG);
  assert.equal(catalogue.byId.get("legacy").cover, IGDB_COVER_BIG);
  assert.equal(catalogue.byId.get("external").cover, "https://example.com/cover.jpg");
  assert.equal(catalogue.byId.get("none").cover, undefined);
});
