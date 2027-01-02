import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTsModule } from "../scripts/load-ts-module.mjs";
import "./badge-catalogue.test.mjs";

const { showGenericCloudBadge, cardCloudServiceNames } = loadTsModule("src/data/card-cloud.ts");
const { hasKnownXboxSeriesFeature } = loadTsModule("src/data/xbox-series-features.ts");
const { searchCardAccessibleName } = loadTsModule("src/data/search-card-label.ts");

test("showGenericCloudBadge hides the generic icon when the Xbox Cloud pill is shown", () => {
  const forza = {
    id: "141503",
    title: "Forza Horizon 5",
    cloudServices: ["Xbox Cloud Gaming", "PlayStation Plus cloud streaming"],
    xboxSeriesFeatures: ["play-anywhere", "cloud-gaming"],
  };
  assert.equal(showGenericCloudBadge(forza), false);
});

test("showGenericCloudBadge keeps the icon for other cloud services without the Xbox feature", () => {
  const cyberpunk = {
    id: "1877",
    title: "Cyberpunk 2077",
    cloudServices: ["Boosteroid", "PlayStation Plus cloud streaming"],
    xboxSeriesFeatures: ["play-anywhere"],
  };
  assert.equal(showGenericCloudBadge(cyberpunk), true);
  assert.equal(showGenericCloudBadge({ id: "1", title: "A", cloudServices: ["Boosteroid"] }), true);
});

test("showGenericCloudBadge is false without cloud services", () => {
  assert.equal(showGenericCloudBadge({ id: "1", title: "A" }), false);
  assert.equal(showGenericCloudBadge({ id: "1", title: "A", cloudServices: [] }), false);
  assert.equal(
    showGenericCloudBadge({ id: "1", title: "A", cloudServices: [], xboxSeriesFeatures: ["cloud-gaming"] }),
    false,
  );
});

test("cardCloudServiceNames drops Xbox Cloud Gaming when the Xbox feature names it", () => {
  const forza = {
    id: "141503",
    title: "Forza Horizon 5",
    cloudServices: ["Xbox Cloud Gaming", "PlayStation Plus cloud streaming"],
    xboxSeriesFeatures: ["play-anywhere", "cloud-gaming"],
  };
  assert.deepEqual(cardCloudServiceNames(forza), ["PlayStation Plus cloud streaming"]);
});

test("cardCloudServiceNames keeps all services without the Xbox cloud feature", () => {
  const cyberpunk = {
    id: "1877",
    title: "Cyberpunk 2077",
    cloudServices: ["Xbox Cloud Gaming"],
    xboxSeriesFeatures: ["play-anywhere"],
  };
  assert.deepEqual(cardCloudServiceNames(cyberpunk), ["Xbox Cloud Gaming"]);
  assert.deepEqual(cardCloudServiceNames({ id: "1", title: "A" }), []);
});

test("hasKnownXboxSeriesFeature ignores a supported Cloud Gaming row covered by the cloud section", () => {
  assert.equal(
    hasKnownXboxSeriesFeature({ playAnywhere: "supported", cloudGaming: "supported" }),
    true,
  );
  assert.equal(
    hasKnownXboxSeriesFeature({ playAnywhere: "unknown", cloudGaming: "supported" }),
    false,
  );
  assert.equal(
    hasKnownXboxSeriesFeature({ playAnywhere: "unknown", cloudGaming: "unsupported" }),
    true,
  );
  assert.equal(hasKnownXboxSeriesFeature(null), false);
});

test("search card accessible name still mentions Xbox Cloud Gaming exactly once", () => {
  const forza = {
    id: "141503",
    title: "Forza Horizon 5",
    cloudServices: ["Xbox Cloud Gaming", "PlayStation Plus cloud streaming"],
    xboxSeriesFeatures: ["play-anywhere", "cloud-gaming"],
  };
  const name = searchCardAccessibleName(forza, "Forza Horizon 5");
  assert.equal(name, "Forza Horizon 5, Xbox Play Anywhere, Xbox Cloud Gaming");
  assert.equal(name.split("Xbox Cloud Gaming").length - 1, 1);
});
