import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTsModule } from "../scripts/load-ts-module.mjs";

const {
  createBrowseCatalogue,
  toCard,
  registerCloudStreamingCatalogue,
  registerPlayAnywhereCatalogue,
} = loadTsModule("src/data/library-view.ts");

function record(overrides) {
  return {
    id: "id",
    slug: "slug",
    title: "Title",
    platforms: ["Xbox"],
    ...overrides,
  };
}

function catalogueWith(games) {
  return createBrowseCatalogue({ schemaVersion: 1, games }, null);
}

test("cards carry no cloud or Play Anywhere badges when the badge catalogues are empty", () => {
  // Register empty catalogues so this test does not depend on execution order.
  registerCloudStreamingCatalogue({
    schemaVersion: 1,
    region: "NL",
    generatedAt: "2026-01-01T00:00:00.000Z",
    games: {},
  });
  registerPlayAnywhereCatalogue({
    schemaVersion: 1,
    region: "NL",
    generatedAt: "2026-01-01T00:00:00.000Z",
    games: {},
  });

  const catalogue = catalogueWith([
    record({ id: "badge-game", platformVariants: ["Xbox Series"] }),
  ]);
  const card = toCard(catalogue.byId.get("badge-game"));
  assert.deepEqual(card.cloudServices, []);
  assert.equal(card.xboxSeriesFeatures, undefined);
});

test("registering badge catalogues adds cloud and Play Anywhere badges to matching cards", () => {
  registerCloudStreamingCatalogue({
    schemaVersion: 1,
    region: "NL",
    generatedAt: "2026-01-01T00:00:00.000Z",
    games: {
      "badge-game": {
        services: [
          {
            id: "xbox-cloud",
            name: "Xbox Cloud Gaming",
            url: "https://www.xbox.com/play",
            match: "external-id",
            checkedAt: "2026-01-01",
          },
        ],
      },
    },
  });
  registerPlayAnywhereCatalogue({
    schemaVersion: 1,
    region: "NL",
    generatedAt: "2026-01-01T00:00:00.000Z",
    games: {
      "badge-game": {
        playAnywhere: true,
        xboxProductId: "BX1234",
        match: "external-id",
        checkedAt: "2026-01-01",
      },
    },
  });

  const catalogue = catalogueWith([
    record({ id: "badge-game", platformVariants: ["Xbox Series"] }),
    record({ id: "other-game", platformVariants: ["Xbox Series"] }),
  ]);
  const card = toCard(catalogue.byId.get("badge-game"));
  assert.deepEqual(card.cloudServices, ["Xbox Cloud Gaming"]);
  assert.deepEqual(card.xboxSeriesFeatures, ["play-anywhere", "cloud-gaming"]);

  const other = toCard(catalogue.byId.get("other-game"));
  assert.deepEqual(other.cloudServices, []);
  assert.equal(other.xboxSeriesFeatures, undefined);
});
