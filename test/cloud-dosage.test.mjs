import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTsModule } from "../scripts/load-ts-module.mjs";

const {
  CLOUD_DOSAGE_FEED_TO_SERVICE,
  cloudDosageServiceEntry,
  matchCloudDosageGames,
  mergeCloudDosageGames,
  parseCloudDosageGame,
  steamAppIdsFromGame,
} = loadTsModule("src/data/cloud-dosage.ts");
const { cloudServicesForGame, indexCloudStreaming } = loadTsModule("src/data/cloud-streaming.ts");

test("parses Cloud Dosage records: release_date year, external ids, service urls", () => {
  const record = parseCloudDosageGame({
    id: "123",
    title: "Halo Infinite",
    release_date: "20211208",
    publisher: "Xbox Game Studios",
    url: "https://clouddosage.com/games/halo-infinite",
    cloud_services: ["gfn"],
    service_urls: {
      gfn: "https://play.geforcenow.com/games?game-id=abc",
      luna: "http://insecure.example/luna",
    },
    external_ids: { steam_id: "1240440", igdb_id: "108537" },
  }, "gfn");
  assert.deepEqual(record, {
    title: "Halo Infinite",
    year: 2021,
    url: "https://clouddosage.com/games/halo-infinite",
    serviceUrl: "https://play.geforcenow.com/games?game-id=abc",
    igdbId: "108537",
    steamId: "1240440",
  });

  const luna = parseCloudDosageGame({
    title: "Halo Infinite",
    release_date: "2021",
    service_urls: { luna: "https://luna.amazon.com/game/halo-infinite" },
    external_ids: { igdb_id: 108537 },
  }, "luna");
  assert.deepEqual(luna, {
    title: "Halo Infinite",
    year: 2021,
    serviceUrl: "https://luna.amazon.com/game/halo-infinite",
    igdbId: "108537",
  });

  assert.equal(parseCloudDosageGame({ title: "No Date", release_date: "unknown" }, "gfn").year, undefined);
  assert.equal(parseCloudDosageGame({ title: "Bad Url", url: "http://example.com", service_urls: { gfn: "ftp://x" } }, "gfn").url, undefined);
  assert.equal(parseCloudDosageGame({ title: "Bad Url", url: "http://example.com", service_urls: { gfn: "ftp://x" } }, "gfn").serviceUrl, undefined);
  assert.equal(parseCloudDosageGame({ release_date: "20211208" }, "gfn"), undefined);
  assert.equal(parseCloudDosageGame(null, "gfn"), undefined);
});

test("collects Steam app ids from externalIds and Steam website URLs", () => {
  const ids = steamAppIdsFromGame({
    externalIds: [{ store: "steam", id: "1240440" }, { store: "epic", id: "ignored" }],
    websites: [{ url: "https://store.steampowered.com/app/1562430/Cyberpunk_2077/" }],
  });
  assert.deepEqual([...ids].sort(), ["1240440", "1562430"]);
});

test("igdb stable id match wins over title, even when titles differ", () => {
  const games = [{ id: "108537", title: "Totally Different Name", releaseYear: 2021 }];
  const candidates = [
    parseCloudDosageGame({ title: "Halo Infinite", release_date: "20211208", external_ids: { igdb_id: "108537" } }, "gfn"),
  ];
  const matches = matchCloudDosageGames(games, candidates);
  assert.equal(matches.get("108537").match, "external-id");
  assert.equal(matches.get("108537").record.title, "Halo Infinite");
});

test("steam stable id match wins over title, even when titles differ", () => {
  const games = [{
    id: "999",
    title: "Renamed Game",
    releaseYear: 2020,
    externalIds: [{ store: "steam", id: "1240440" }],
    websites: [{ url: "https://store.steampowered.com/app/1240440/" }],
  }];
  const candidates = [
    parseCloudDosageGame({ title: "Halo Infinite", release_date: "20211208", external_ids: { steam_id: "1240440" } }, "luna"),
  ];
  const matches = matchCloudDosageGames(games, candidates);
  assert.equal(matches.get("999").match, "external-id");
  assert.equal(matches.get("999").record.title, "Halo Infinite");
});

test("exact title with year within two years matches as exact-title", () => {
  const games = [{ id: "1", title: "Hades", releaseYear: 2020 }];
  const candidates = [
    parseCloudDosageGame({ title: "Hades", release_date: "20180920" }, "gfn"),
    parseCloudDosageGame({ title: "Hades II", release_date: "20240515" }, "gfn"),
  ];
  const matches = matchCloudDosageGames(games, candidates);
  assert.equal(matches.get("1").match, "exact-title");
  assert.equal(matches.get("1").record.year, 2018);
});

test("title match with year difference over two years does not match", () => {
  const games = [{ id: "1", title: "Hades", releaseYear: 2020 }];
  const candidates = [parseCloudDosageGame({ title: "Hades", release_date: "20170901" }, "gfn")];
  assert.equal(matchCloudDosageGames(games, candidates).has("1"), false);
});

test("never matches fuzzy or partial titles, and ambiguous duplicates stay unmatched", () => {
  const candidates = [
    parseCloudDosageGame({ title: "Halo Infinite", release_date: "20211208" }, "gfn"),
    parseCloudDosageGame({ title: "Halo", release_date: "20010000" }, "gfn"),
    parseCloudDosageGame({ title: "Halo", release_date: "20011115" }, "gfn"),
  ];
  const games = [
    { id: "1", title: "Halo", releaseYear: 2001 }, // ambiguous duplicate exact title
    { id: "2", title: "Halo Infinit", releaseYear: 2021 }, // typo
    { id: "3", title: "Halo 5", releaseYear: 2015 }, // partial/similar only
  ];
  const matches = matchCloudDosageGames(games, candidates);
  assert.equal(matches.size, 0);
});

test("a game matched by stable id does not also match by title", () => {
  const games = [{ id: "108537", title: "Halo Infinite", releaseYear: 2021 }];
  const candidates = [
    parseCloudDosageGame({ title: "Halo Infinite", release_date: "20211208", external_ids: { igdb_id: "108537" } }, "gfn"),
    parseCloudDosageGame({ title: "Halo Infinite", release_date: "20211208" }, "gfn"),
  ];
  const matches = matchCloudDosageGames(games, candidates);
  assert.equal(matches.get("108537").match, "external-id");
  assert.equal(matches.get("108537").record.igdbId, "108537");
});

test("service entries use the service url when https and the fallback otherwise", () => {
  const withUrl = cloudDosageServiceEntry("gfn", "external-id", { title: "A", serviceUrl: "https://play.geforcenow.com/games?game-id=x" }, "2026-12-15");
  assert.deepEqual(withUrl, {
    id: "geforce-now",
    name: "GeForce NOW",
    tier: "GeForce NOW membership (Free, Performance or Ultimate)",
    requiresOwnership: true,
    storeRequirement: "GeForce NOW membership and ownership of the game in a supported store (such as Steam, Epic Games Store or Ubisoft Connect)",
    url: "https://play.geforcenow.com/games?game-id=x",
    match: "external-id",
    checkedAt: "2026-12-15",
  });
  const fallbackGfn = cloudDosageServiceEntry("gfn", "exact-title", { title: "A" }, "2026-12-15");
  assert.equal(fallbackGfn.url, "https://play.geforcenow.com/");
  const luna = cloudDosageServiceEntry("luna", "exact-title", { title: "A", serviceUrl: "https://luna.amazon.com/game/a" }, "2026-12-15");
  assert.equal(luna.id, "amazon-luna");
  assert.equal(luna.name, "Amazon Luna");
  assert.equal(luna.requiresOwnership, false);
  assert.equal(luna.url, "https://luna.amazon.com/game/a");
  assert.equal(cloudDosageServiceEntry("luna", "exact-title", { title: "A" }, "2026-12-15").url, "https://luna.amazon.com/");
  assert.equal(CLOUD_DOSAGE_FEED_TO_SERVICE.gfn, "geforce-now");
  assert.equal(CLOUD_DOSAGE_FEED_TO_SERVICE.luna, "amazon-luna");
});

test("merge keeps previous entries for a failed feed and replaces them for a successful feed", () => {
  const previousGeforce = {
    id: "geforce-now",
    name: "GeForce NOW",
    url: "https://play.geforcenow.com/",
    match: "external-id",
    checkedAt: "2026-01-01",
  };
  const previousLuna = {
    id: "amazon-luna",
    name: "Amazon Luna",
    url: "https://luna.amazon.com/",
    match: "exact-title",
    checkedAt: "2026-01-01",
  };
  const previousGames = {
    "10": { services: [previousGeforce, previousLuna] },
    "20": { services: [previousLuna] },
  };
  const freshGeforce = new Map([["20", {
    id: "geforce-now",
    name: "GeForce NOW",
    url: "https://play.geforcenow.com/games?game-id=y",
    match: "external-id",
    checkedAt: "2026-12-15",
  }]]);

  // Both feeds failed: previous entries are retained exactly, nothing fresh is added.
  const bothFailed = mergeCloudDosageGames(previousGames, ["10", "20"], {}, { "geforce-now": false, "amazon-luna": false });
  assert.deepEqual(bothFailed["10"].services.map((s) => s.id), ["geforce-now", "amazon-luna"]);
  assert.equal(bothFailed["10"].services[0].checkedAt, "2026-01-01");
  assert.deepEqual(bothFailed["20"].services.map((s) => s.id), ["amazon-luna"]);

  // gfn succeeded with a fresh match for game 20, luna failed: game 10 loses geforce-now
  // (successful feed replaces) but keeps its previous amazon-luna; game 20 gets the fresh
  // geforce-now plus its retained amazon-luna.
  const okGfn = mergeCloudDosageGames(previousGames, ["10", "20"], { "geforce-now": freshGeforce }, { "geforce-now": true, "amazon-luna": false });
  assert.deepEqual(okGfn["10"].services.map((s) => s.id), ["amazon-luna"]);
  assert.deepEqual(okGfn["20"].services.map((s) => s.id), ["geforce-now", "amazon-luna"]);
  assert.equal(okGfn["20"].services[0].url, "https://play.geforcenow.com/games?game-id=y");
  assert.equal(okGfn["20"].services[0].checkedAt, "2026-12-15");
  assert.equal(okGfn["20"].services[1].checkedAt, "2026-01-01");
});

test("indexCloudStreaming keeps geforce-now and amazon-luna entries in service order", () => {
  const index = indexCloudStreaming({
    schemaVersion: 1,
    region: "NL",
    generatedAt: "2026-12-15T00:00:00.000Z",
    games: {
      "1": {
        services: [
          { id: "amazon-luna", name: "Amazon Luna", url: "https://luna.amazon.com/", match: "exact-title", checkedAt: "2026-12-15" },
          { id: "geforce-now", name: "GeForce NOW", url: "https://play.geforcenow.com/", match: "external-id", checkedAt: "2026-12-15" },
          { id: "ps-plus", name: "PlayStation Plus cloud streaming", url: "https://www.playstation.com/nl-nl/ps-plus/", match: "exact-title", checkedAt: "2026-12-15" },
        ],
      },
    },
  });
  assert.deepEqual(
    cloudServicesForGame(index, "1").map((service) => service.id),
    ["ps-plus", "geforce-now", "amazon-luna"],
  );
});
