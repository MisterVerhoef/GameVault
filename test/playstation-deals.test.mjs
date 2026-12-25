import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { loadTsModule } from "../scripts/load-ts-module.mjs";

const {
  assertCategoryGridRetrieve,
  assertPlayStationExperience,
} = loadTsModule("src/data/playstation-deals-schema.ts");

const {
  classifyPlayStationProductKind,
  parsePlayStationEuroPrice,
  playStationDealsFromCategoryGrid,
  playStationDealFromGridRow,
} = loadTsModule("src/data/playstation-deals-normalize.ts");

const fixturesDir = new URL("./fixtures/", import.meta.url);

function readJson(name) {
  return JSON.parse(readFileSync(new URL(name, fixturesDir), "utf8"));
}

test("parses Dutch PlayStation euro prices", () => {
  assert.equal(parsePlayStationEuroPrice("€79,99"), 79.99);
  assert.equal(parsePlayStationEuroPrice("€7,49"), 7.49);
  assert.equal(parsePlayStationEuroPrice("not-a-price"), null);
});

test("validates category grid page shape", () => {
  const page = readJson("playstation-category-grid-page1.json");
  const grid = assertCategoryGridRetrieve(page);
  assert.equal(grid.products?.length, 24);
});

test("normalizes category grid products into deals", () => {
  const page = readJson("playstation-category-grid-page1.json");
  const grid = assertCategoryGridRetrieve(page);
  const gameIds = new Map([
    ["EP1004-CUSA08519_00-REDEMPTIONFULL02", "42"],
  ]);
  const deals = playStationDealsFromCategoryGrid(grid, gameIds);
  assert.ok(deals.length >= 20);
  const matched = deals.find((deal) => deal.productId === "EP1004-CUSA08519_00-REDEMPTIONFULL02");
  assert.ok(matched);
  assert.equal(matched.gameId, "42");
  assert.equal(matched.platform, "playstation");
  assert.equal(matched.currency, "EUR");
  assert.ok(matched.discountPercent > 0);
  assert.ok(matched.platformTags.includes("PS4") || matched.platformTags.includes("PS5"));
});

test("classifies DLC add-ons separately from full games", () => {
  assert.equal(classifyPlayStationProductKind({ storeDisplayClassification: "ADD_ON_PACK" }), "dlc");
  assert.equal(classifyPlayStationProductKind({ storeDisplayClassification: "FULL_GAME" }), "game");
  const grid = assertCategoryGridRetrieve(readJson("playstation-category-grid-page1.json"));
  const game = grid.products.find((row) => row.storeDisplayClassification === "FULL_GAME");
  assert.ok(game);
  assert.equal(classifyPlayStationProductKind(game), "game");
});

test("schema failure surfaces as validation error for fallbacks", () => {
  assert.throws(() => assertCategoryGridRetrieve({ data: { categoryGridRetrieve: { pageInfo: "bad" } } }));
  assert.throws(() => assertPlayStationExperience({ data: {} }));
});

test("live fetch throws on network failure", async () => {
  const { fetchPlayStationDealsLive } = loadTsModule("src/data/playstation-deals-fetch.ts");
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("network down");
  };
  try {
    await assert.rejects(
      () => fetchPlayStationDealsLive(),
      /network down/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("snapshot fallback is unavailable when snapshot is missing", () => {
  const tmp = mkdtempSync(join(tmpdir(), "gv-ps-deals-"));
  const prev = process.cwd();
  process.chdir(tmp);
  try {
    const { playStationDealsFallbackFromError } = loadTsModule("src/data/playstation-deals-fetch.ts");
    const payload = playStationDealsFallbackFromError(new Error("live down"));
    assert.equal(payload.status, "unavailable");
    assert.equal(payload.deals.length, 0);
    assert.match(payload.error ?? "", /snapshot is missing/i);
  } finally {
    process.chdir(prev);
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("snapshot fallback returns cached payload when snapshot exists", () => {
  const tmp = mkdtempSync(join(tmpdir(), "gv-ps-deals-"));
  const prev = process.cwd();
  process.chdir(tmp);
  try {
    mkdirSync(join(tmp, "public/catalog"), { recursive: true });
    writeFileSync(
      join(tmp, "public/catalog/playstation-deals-snapshot.json"),
      JSON.stringify({
        schemaVersion: 1,
        region: "NL",
        generatedAt: "2026-01-01T00:00:00.000Z",
        deals: [
          {
            platform: "playstation",
            productId: "EP9000-PPSA00000_00-TESTDEAL000000",
            conceptId: null,
            title: "Cached Deal",
            coverUrl: null,
            price: 9.99,
            regularPrice: 19.99,
            discountPercent: 50,
            currency: "EUR",
            productKind: "game",
            platformTags: ["PS5"],
            psPlusPrice: null,
            storeUrl: "https://store.playstation.com/nl-nl/product/EP9000-PPSA00000_00-TESTDEAL000000",
            gameId: null,
          },
        ],
      }),
      "utf8",
    );
    const { playStationDealsFallbackFromError } = loadTsModule("src/data/playstation-deals-fetch.ts");
    const payload = playStationDealsFallbackFromError(new Error("broken"));
    assert.equal(payload.status, "cached");
    assert.equal(payload.source, "catalog-snapshot");
    assert.equal(payload.deals[0].title, "Cached Deal");
    assert.equal(payload.lastUpdated, "2026-01-01T00:00:00.000Z");
  } finally {
    process.chdir(prev);
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("keeps PS Plus price separate when tied to subscription", () => {
  const deal = playStationDealFromGridRow({
    __typename: "Product",
    id: "EP9000-PPSA00000_00-TESTSUB0000000",
    name: "Plus Sale",
    platforms: ["PS5"],
    storeDisplayClassification: "FULL_GAME",
    price: {
      basePrice: "€39,99",
      discountedPrice: "€19,99",
      isTiedToSubscription: true,
      discountText: "-50%",
    },
  }, new Map());
  assert.ok(deal);
  assert.equal(deal.psPlusPrice, 19.99);
  assert.equal(deal.price, 39.99);
  assert.equal(deal.regularPrice, 39.99);
});

const {
  PS_DEALS_MAX_AGE_MS,
  PS_LIVE_MEMO_MS,
  PS_LIVE_FAILURE_BACKOFF_MS,
  loadPlayStationDeals,
  resetPlayStationDealsMemoryForTests,
} = loadTsModule("src/data/playstation-deals-fetch.ts");

const {
  fetchAllDealsGridPages,
  mapWithConcurrency,
} = loadTsModule("src/data/playstation-deals-graphql.ts");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function makeDeal(title, productId) {
  return {
    platform: "playstation",
    productId,
    conceptId: null,
    title,
    coverUrl: null,
    price: 9.99,
    regularPrice: 19.99,
    discountPercent: 50,
    currency: "EUR",
    productKind: "game",
    platformTags: ["PS5"],
    psPlusPrice: null,
    storeUrl: `https://store.playstation.com/nl-nl/product/${productId}`,
    gameId: null,
  };
}

function makeSnapshot(generatedAt, dealCount = 1) {
  return {
    schemaVersion: 1,
    region: "NL",
    generatedAt,
    deals: Array.from({ length: dealCount }, (_, i) =>
      makeDeal(`Cached Deal ${i}`, `EP9000-PPSA00000_00-TESTDEAL00000${i}`),
    ),
  };
}

function makeLivePayload(nowMs) {
  const iso = new Date(nowMs).toISOString();
  return {
    source: "playstation-category-grid",
    status: "live",
    updatedAt: iso,
    lastUpdated: iso,
    deals: [makeDeal("Live Deal", "EP9000-PPSA00000_00-LIVEDEAL000000")],
  };
}

const NOW_MS = Date.parse("2026-06-01T12:00:00.000Z");

test("stale snapshot older than the cache window is never presented as live", async () => {
  const ages = [
    PS_DEALS_MAX_AGE_MS + 1,
    27 * 60 * 60 * 1000,
    5 * 24 * 60 * 60 * 1000,
    20 * 24 * 60 * 60 * 1000,
  ];
  for (const age of ages) {
    resetPlayStationDealsMemoryForTests();
    const generatedAt = new Date(NOW_MS - age).toISOString();
    let fetchCalls = 0;
    const result = await loadPlayStationDeals({
      now: () => NOW_MS,
      readSnapshot: () => makeSnapshot(generatedAt, 1),
      fetchLive: async () => {
        fetchCalls += 1;
        throw new Error("live fetch failed");
      },
    });
    assert.notEqual(result.status, "live", `age ${age}ms must not be live`);
    assert.equal(result.status, "cached");
    assert.equal(result.lastUpdated, generatedAt);
    assert.match(result.error ?? "", /stale/i);
    assert.equal(result.deals.length, 1);
    assert.equal(fetchCalls, 1);
  }
});

test("snapshot within the cache window is served as live without calling fetchLive", async () => {
  for (const age of [PS_DEALS_MAX_AGE_MS, 60 * 1000]) {
    resetPlayStationDealsMemoryForTests();
    const generatedAt = new Date(NOW_MS - age).toISOString();
    let fetchCalls = 0;
    const result = await loadPlayStationDeals({
      now: () => NOW_MS,
      readSnapshot: () => makeSnapshot(generatedAt, 1),
      fetchLive: async () => {
        fetchCalls += 1;
        throw new Error("fetchLive must not be called for a fresh snapshot");
      },
    });
    assert.equal(result.status, "live");
    assert.equal(fetchCalls, 0);
    assert.equal(result.updatedAt, generatedAt);
    assert.equal(result.lastUpdated, generatedAt);
  }
});

test("PS_DEALS_MAX_AGE_MS is 26 hours (daily snapshot plus 2h slack)", () => {
  assert.equal(PS_DEALS_MAX_AGE_MS, 26 * 60 * 60 * 1000);
});

test("a 25h old snapshot is still fresh and does not trigger a live fetch", async () => {
  resetPlayStationDealsMemoryForTests();
  const generatedAt = new Date(NOW_MS - 25 * 60 * 60 * 1000).toISOString();
  let fetchCalls = 0;
  const result = await loadPlayStationDeals({
    now: () => NOW_MS,
    readSnapshot: () => makeSnapshot(generatedAt, 1),
    fetchLive: async () => {
      fetchCalls += 1;
      throw new Error("fetchLive must not be called for a 25h old snapshot");
    },
  });
  assert.equal(result.status, "live");
  assert.equal(result.source, "catalog-snapshot");
  assert.equal(fetchCalls, 0);
  assert.equal(result.lastUpdated, generatedAt);
});

test("a 27h old snapshot is stale and triggers a live fetch", async () => {
  resetPlayStationDealsMemoryForTests();
  const generatedAt = new Date(NOW_MS - 27 * 60 * 60 * 1000).toISOString();
  let fetchCalls = 0;
  const result = await loadPlayStationDeals({
    now: () => NOW_MS,
    readSnapshot: () => makeSnapshot(generatedAt, 1),
    fetchLive: async () => {
      fetchCalls += 1;
      throw new Error("live down");
    },
  });
  assert.equal(fetchCalls, 1);
  assert.notEqual(result.status, "live");
  assert.equal(result.status, "cached");
  assert.equal(result.lastUpdated, generatedAt);
});

test("a snapshot exactly at the 26h boundary is fresh (<= comparison)", async () => {
  resetPlayStationDealsMemoryForTests();
  const generatedAt = new Date(NOW_MS - PS_DEALS_MAX_AGE_MS).toISOString();
  let fetchCalls = 0;
  const result = await loadPlayStationDeals({
    now: () => NOW_MS,
    readSnapshot: () => makeSnapshot(generatedAt, 1),
    fetchLive: async () => {
      fetchCalls += 1;
      throw new Error("fetchLive must not be called at the exact boundary");
    },
  });
  assert.equal(result.status, "live");
  assert.equal(fetchCalls, 0);
  assert.equal(result.lastUpdated, generatedAt);
});

test("snapshot refresh workflow runs exactly once per day at 05:23 UTC", () => {
  const workflowUrl = new URL("../.github/workflows/playstation-deals-refresh.yml", import.meta.url);
  const workflow = readFileSync(workflowUrl, "utf8");
  assert.ok(!workflow.includes("*/6"), "workflow must not use a */6 schedule");
  const cronMatch = workflow.match(/cron:\s*"([^"]+)"/);
  assert.ok(cronMatch, "workflow must declare a schedule cron");
  const fields = cronMatch[1].trim().split(/\s+/);
  assert.equal(fields.length, 5, "cron must have 5 fields");
  const [minute, hour, dayOfMonth, month, dayOfWeek] = fields;
  assert.equal(cronMatch[1], "23 5 * * *");
  // Fixed minute and hour with wildcard day fields => exactly one run per day, at 05:23 UTC.
  const runsPerDay =
    (minute === "*" ? 60 : minute.includes(",") || minute.includes("/") || minute.includes("-") ? null : 1) *
    (hour === "*" ? 24 : hour.includes(",") || hour.includes("/") || hour.includes("-") ? null : 1);
  assert.ok(dayOfMonth === "*" && month === "*" && dayOfWeek === "*", "day fields must be wildcards");
  assert.equal(runsPerDay, 1, "cron must parse to exactly one run per day");
});

test("invalid, future, or empty snapshots are not served as live from the file", async () => {
  const cases = [
    { snapshot: makeSnapshot("not-a-date", 1), expectedStatus: "cached" },
    { snapshot: makeSnapshot(new Date(NOW_MS + 6 * 60 * 1000).toISOString(), 1), expectedStatus: "cached" },
    { snapshot: makeSnapshot(new Date(NOW_MS - 1000).toISOString(), 0), expectedStatus: "unavailable" },
  ];
  for (const { snapshot, expectedStatus } of cases) {
    resetPlayStationDealsMemoryForTests();
    let fetchCalls = 0;
    const result = await loadPlayStationDeals({
      now: () => NOW_MS,
      readSnapshot: () => snapshot,
      fetchLive: async () => {
        fetchCalls += 1;
        throw new Error("live down");
      },
    });
    assert.equal(fetchCalls, 1, "fetchLive must be awaited for a non-fresh snapshot");
    assert.notEqual(result.status, "live");
    assert.equal(result.status, expectedStatus);
  }
});

test("live memo is reused within its window and never reported as current past it", async () => {
  resetPlayStationDealsMemoryForTests();
  let now = NOW_MS;
  let fetchCalls = 0;
  let failLive = false;
  const generatedAt = new Date(NOW_MS - PS_DEALS_MAX_AGE_MS - 1000).toISOString();
  const snapshot = makeSnapshot(generatedAt, 1);
  const deps = () => ({
    now: () => now,
    readSnapshot: () => snapshot,
    fetchLive: async () => {
      fetchCalls += 1;
      if (failLive) throw new Error("live down");
      return makeLivePayload(now);
    },
  });

  const first = await loadPlayStationDeals(deps());
  assert.equal(first.status, "live");
  assert.equal(first.source, "playstation-category-grid");
  assert.equal(first.updatedAt, new Date(NOW_MS).toISOString());
  assert.equal(first.lastUpdated, new Date(NOW_MS).toISOString());
  assert.equal(fetchCalls, 1);

  now = NOW_MS + PS_LIVE_MEMO_MS - 1000;
  const second = await loadPlayStationDeals(deps());
  assert.equal(second.status, "live");
  assert.equal(fetchCalls, 1, "memo within PS_LIVE_MEMO_MS must not refetch");

  now = NOW_MS + PS_LIVE_MEMO_MS + 1000;
  const third = await loadPlayStationDeals(deps());
  assert.equal(third.status, "live");
  assert.equal(fetchCalls, 2, "expired memo with an old snapshot must fetch again");

  now = NOW_MS + 2 * PS_LIVE_MEMO_MS + 2000;
  failLive = true;
  const fourth = await loadPlayStationDeals(deps());
  assert.notEqual(fourth.status, "live", "memo older than the window must not be returned as current");
  assert.equal(fourth.status, "cached");
});

test("failed live fetch backs off before the next attempt", async () => {
  resetPlayStationDealsMemoryForTests();
  let now = NOW_MS;
  let fetchCalls = 0;
  const snapshot = makeSnapshot(new Date(NOW_MS - PS_DEALS_MAX_AGE_MS - 1).toISOString(), 1);
  const deps = () => ({
    now: () => now,
    readSnapshot: () => snapshot,
    fetchLive: async () => {
      fetchCalls += 1;
      throw new Error("live down");
    },
  });

  const first = await loadPlayStationDeals(deps());
  assert.equal(first.status, "cached");
  assert.equal(fetchCalls, 1);

  now = NOW_MS + PS_LIVE_FAILURE_BACKOFF_MS - 1;
  const second = await loadPlayStationDeals(deps());
  assert.equal(fetchCalls, 1, "backoff window must suppress a new live fetch");
  assert.equal(second.status, "cached");

  now = NOW_MS + PS_LIVE_FAILURE_BACKOFF_MS + 1;
  const third = await loadPlayStationDeals(deps());
  assert.equal(fetchCalls, 2, "after the backoff a new live fetch must be attempted");
  assert.equal(third.status, "cached");
});

test("concurrent loadPlayStationDeals calls share one in-flight live fetch", async () => {
  resetPlayStationDealsMemoryForTests();
  const snapshot = makeSnapshot(new Date(NOW_MS - PS_DEALS_MAX_AGE_MS - 1).toISOString(), 1);
  let fetchCalls = 0;
  const fetchLive = async () => {
    fetchCalls += 1;
    await sleep(10);
    return makeLivePayload(NOW_MS);
  };
  const deps = {
    now: () => NOW_MS,
    readSnapshot: () => snapshot,
    fetchLive,
  };
  const [a, b] = await Promise.all([
    loadPlayStationDeals(deps),
    loadPlayStationDeals(deps),
  ]);
  assert.equal(fetchCalls, 1);
  assert.equal(a.status, "live");
  assert.equal(b.status, "live");
});

test("missing snapshot and failing live fetch yields unavailable with no deals", async () => {
  resetPlayStationDealsMemoryForTests();
  const result = await loadPlayStationDeals({
    now: () => NOW_MS,
    readSnapshot: () => null,
    fetchLive: async () => {
      throw new Error("live down");
    },
  });
  assert.equal(result.status, "unavailable");
  assert.deepEqual(result.deals, []);
});

function gridPage(offset, { size = 24, totalCount = 4752, isLast = false } = {}) {
  const page = JSON.parse(JSON.stringify(readJson("playstation-category-grid-page1.json")));
  page.data.categoryGridRetrieve.id = `page-${offset}`;
  page.data.categoryGridRetrieve.pageInfo = { offset, size, isLast, totalCount };
  return page;
}

function offsetFromUrl(url) {
  const variables = JSON.parse(new URL(String(url)).searchParams.get("variables"));
  return variables.pageArgs.offset;
}

function stubFetch(handler) {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return handler(url, init);
  };
  return {
    calls,
    restore() {
      globalThis.fetch = originalFetch;
    },
  };
}

test("fetchAllDealsGridPages keeps page order, caps pages, and bounds concurrency", async () => {
  const totalCount = 4752;
  const requestedOffsets = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const stub = stubFetch(async (url) => {
    const offset = offsetFromUrl(url);
    requestedOffsets.push(offset);
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await sleep(Math.floor(Math.random() * 16));
    inFlight -= 1;
    return { ok: true, status: 200, json: async () => gridPage(offset, { totalCount }) };
  });
  try {
    const pages = await fetchAllDealsGridPages("category-id");
    assert.equal(requestedOffsets.length, 50, "totalCount 4752 must hit the 50-page cap");
    assert.equal(pages.length, 50);
    const expectedOffsets = Array.from({ length: 50 }, (_, i) => i * 24);
    assert.deepEqual(pages.map((page) => page.id), expectedOffsets.map((o) => `page-${o}`));
    assert.deepEqual(pages.map((page) => page.pageInfo?.offset), expectedOffsets);
    assert.ok(maxInFlight > 1, `expected concurrent requests, max was ${maxInFlight}`);
    assert.ok(maxInFlight <= 6, `concurrency must stay <= 6, max was ${maxInFlight}`);
  } finally {
    stub.restore();
  }
});

test("fetchAllDealsGridPages requests exactly the pages it needs", async () => {
  const small = stubFetch(async (url) => {
    const offset = offsetFromUrl(url);
    return { ok: true, status: 200, json: async () => gridPage(offset, { totalCount: 100 }) };
  });
  try {
    const pages = await fetchAllDealsGridPages("category-id");
    assert.equal(small.calls.length, 5, "totalCount 100 with size 24 means exactly 5 pages");
    assert.equal(pages.length, 5);
  } finally {
    small.restore();
  }

  const last = stubFetch(async (url) => {
    const offset = offsetFromUrl(url);
    return { ok: true, status: 200, json: async () => gridPage(offset, { totalCount: 100, isLast: true }) };
  });
  try {
    const pages = await fetchAllDealsGridPages("category-id");
    assert.equal(last.calls.length, 1, "isLast on the first page means exactly 1 request");
    assert.equal(pages.length, 1);
  } finally {
    last.restore();
  }
});

test("fetchAllDealsGridPages retries transient page failures and names the offset on permanent ones", async () => {
  let attemptsAt24 = 0;
  const flaky = stubFetch(async (url) => {
    const offset = offsetFromUrl(url);
    if (offset === 24) {
      attemptsAt24 += 1;
      if (attemptsAt24 === 1) {
        return { ok: false, status: 503, json: async () => ({}) };
      }
    }
    return { ok: true, status: 200, json: async () => gridPage(offset, { totalCount: 100 }) };
  });
  try {
    const pages = await fetchAllDealsGridPages("category-id");
    assert.equal(pages.length, 5);
    assert.equal(attemptsAt24, 2, "a single HTTP 503 must be retried once");
  } finally {
    flaky.restore();
  }

  const alwaysDown = stubFetch(async (url) => {
    const offset = offsetFromUrl(url);
    if (offset === 24) {
      return { ok: false, status: 500, json: async () => ({}) };
    }
    return { ok: true, status: 200, json: async () => gridPage(offset, { totalCount: 100 }) };
  });
  try {
    await assert.rejects(
      () => fetchAllDealsGridPages("category-id"),
      /offset 24/,
    );
  } finally {
    alwaysDown.restore();
  }

  let notFoundCalls = 0;
  const notFound = stubFetch(async (url) => {
    const offset = offsetFromUrl(url);
    if (offset === 24) {
      notFoundCalls += 1;
      return { ok: false, status: 404, json: async () => ({}) };
    }
    return { ok: true, status: 200, json: async () => gridPage(offset, { totalCount: 100 }) };
  });
  try {
    await assert.rejects(() => fetchAllDealsGridPages("category-id"), /offset 24/);
    assert.equal(notFoundCalls, 1, "HTTP 404 must not be retried");
  } finally {
    notFound.restore();
  }
});

test("mapWithConcurrency preserves order, respects the limit, and stops after a failure", async () => {
  const items = Array.from({ length: 20 }, (_, i) => i);
  let inFlight = 0;
  let maxInFlight = 0;
  const results = await mapWithConcurrency(items, 4, async (item) => {
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await sleep(Math.floor(Math.random() * 10));
    inFlight -= 1;
    return item * 2;
  });
  assert.deepEqual(results, items.map((item) => item * 2));
  assert.ok(maxInFlight > 1, `expected concurrency, max was ${maxInFlight}`);
  assert.ok(maxInFlight <= 4, `limit must be respected, max was ${maxInFlight}`);

  const started = [];
  await assert.rejects(
    () =>
      mapWithConcurrency(items, 2, async (item) => {
        started.push(item);
        if (item === 2) throw new Error(`boom-${item}`);
        await sleep(10);
        return item;
      }),
    /boom-2/,
  );
  assert.ok(started.length < items.length, "no new items may start after a failure");
  assert.ok(!started.includes(items.length - 1));
});

test("committed snapshot parses and is stored one deal per line", () => {
  const snapshotUrl = new URL("../public/catalog/playstation-deals-snapshot.json", import.meta.url);
  const raw = readFileSync(snapshotUrl, "utf8");
  const snapshot = JSON.parse(raw);
  assert.equal(snapshot.schemaVersion, 1);
  assert.equal(snapshot.region, "NL");
  assert.ok(!Number.isNaN(Date.parse(snapshot.generatedAt)), "generatedAt must be a parseable date");
  assert.ok(Array.isArray(snapshot.deals) && snapshot.deals.length > 0);

  const dealLines = raw.split("\n").filter((line) => line.startsWith("    {"));
  assert.equal(dealLines.length, snapshot.deals.length, "each deal must be on its own indented line");
  assert.ok(raw.endsWith("\n"), "file must end with a trailing newline");

  const { readPlayStationDealsSnapshot } = loadTsModule("src/data/playstation-deals-fetch.ts");
  const fromReader = readPlayStationDealsSnapshot();
  assert.ok(fromReader);
  assert.equal(fromReader.deals.length, snapshot.deals.length);
});

test("PlayStation deals fetching never writes to the Next.js data cache", async () => {
  const stub = stubFetch(async (url) => {
    const offset = offsetFromUrl(url);
    return { ok: true, status: 200, json: async () => gridPage(offset, { totalCount: 100 }) };
  });
  try {
    await fetchAllDealsGridPages("category-id");
    assert.ok(stub.calls.length > 0);
    for (const call of stub.calls) {
      assert.equal(call.init.cache, "no-store");
      assert.equal(call.init.next, undefined);
    }
  } finally {
    stub.restore();
  }

  const srcDir = new URL("../src/data/", import.meta.url);
  for (const name of ["playstation-deals-fetch.ts", "playstation-deals-graphql.ts"]) {
    const source = readFileSync(new URL(name, srcDir), "utf8");
    assert.ok(!source.includes("unstable_cache"), `${name} must not use unstable_cache`);
    assert.ok(!source.includes("revalidate"), `${name} must not use revalidate`);
  }
});