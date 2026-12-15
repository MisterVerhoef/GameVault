import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadTsModule } from "../scripts/load-ts-module.mjs";

const { resolveGameLookup } = loadTsModule("src/lib/igdb/game-lookup.ts");
const { TtlCache } = loadTsModule("src/lib/igdb/ttl-cache.ts");

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const fakeGame = { id: "1942", title: "Fake Quest" };

test("catalogue hit resolves found without calling live IGDB", async () => {
  let liveCalls = 0;
  const result = await resolveGameLookup({
    id: "1942",
    catalogueGame: fakeGame,
    fetchLive: async () => {
      liveCalls += 1;
      return "not-found";
    },
  });
  assert.equal(result.status, "found");
  assert.equal(result.game, fakeGame);
  assert.equal(liveCalls, 0);
});

test("non-catalogue numeric id found via live IGDB stays findable", async () => {
  const liveGame = { id: "777", title: "Live Only Game" };
  let liveCalls = 0;
  const result = await resolveGameLookup({
    id: "777",
    catalogueGame: undefined,
    fetchLive: async (id) => {
      liveCalls += 1;
      assert.equal(id, "777");
      return liveGame;
    },
  });
  assert.equal(result.status, "found");
  assert.equal(result.game, liveGame);
  assert.equal(liveCalls, 1);
});

test("live IGDB answering not-found resolves not-found", async () => {
  const result = await resolveGameLookup({
    id: "999999",
    catalogueGame: undefined,
    fetchLive: async () => "not-found",
  });
  assert.equal(result.status, "not-found");
});

test("non-numeric id resolves not-found without calling live IGDB", async () => {
  let liveCalls = 0;
  const result = await resolveGameLookup({
    id: "not-a-number",
    catalogueGame: undefined,
    fetchLive: async () => {
      liveCalls += 1;
      return fakeGame;
    },
  });
  assert.equal(result.status, "not-found");
  assert.equal(liveCalls, 0);
});

test("transient live failure resolves error, never not-found", async () => {
  const result = await resolveGameLookup({
    id: "1942",
    catalogueGame: undefined,
    fetchLive: async () => {
      throw new Error("IGDB HTTP 429");
    },
  });
  assert.equal(result.status, "error");
  assert.notEqual(result.status, "not-found");
});

test("no file under src/ contains the string \"Niet in catalogus\"", () => {
  const stack = [path.join(root, "src")];
  const offenders = [];
  while (stack.length > 0) {
    const entry = stack.pop();
    const stat = fs.statSync(entry);
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(entry)) stack.push(path.join(entry, child));
      continue;
    }
    if (!/\.(ts|tsx|js|jsx|mjs|css|json|md)$/.test(entry)) continue;
    const contents = fs.readFileSync(entry, "utf8");
    if (contents.includes("Niet in catalogus")) offenders.push(path.relative(root, entry));
  }
  assert.deepEqual(offenders, []);
});

test("failure cache suppresses repeat live calls within TTL and retries after TTL", async () => {
  // Mirrors the failure-cache gate in src/lib/igdb/client.ts fetchIgdbGameLookup.
  const failureCache = new TtlCache({ hitTtlMs: 60, missTtlMs: 60, maxEntries: 16 });
  let liveCalls = 0;
  const fetchLive = async (id) => {
    if (failureCache.get(id) !== undefined) {
      throw new Error("IGDB temporarily unavailable");
    }
    try {
      liveCalls += 1;
      throw new Error("IGDB HTTP 500");
    } catch (error) {
      failureCache.set(id, true, true);
      throw error;
    }
  };

  const first = await resolveGameLookup({ id: "1942", fetchLive });
  assert.equal(first.status, "error");
  assert.equal(liveCalls, 1);

  const second = await resolveGameLookup({ id: "1942", fetchLive });
  assert.equal(second.status, "error");
  assert.equal(liveCalls, 1, "second lookup within TTL must not call live IGDB again");

  await new Promise((resolve) => setTimeout(resolve, 80));

  const third = await resolveGameLookup({ id: "1942", fetchLive });
  assert.equal(third.status, "error");
  assert.equal(liveCalls, 2, "lookup after TTL must call live IGDB again");
});

// --- gv-139-03: a transient IGDB failure must never become a cached 404 ---
// next/cache's unstable_cache needs a Next server; stub it as a pass-through
// so the real fetchIgdbGameLookup code path (mocked fetch) runs in Node.
const nodeRequire = Module.createRequire(import.meta.url);
const nextCachePath = nodeRequire.resolve("next/cache");
nodeRequire.cache[nextCachePath] = {
  id: nextCachePath,
  filename: nextCachePath,
  loaded: true,
  exports: { unstable_cache: (fn) => fn },
};

const igdbClient = loadTsModule("src/lib/igdb/client.ts");

function mockIgdbFetch({ igdbResponse }) {
  return async (url) => {
    if (String(url).includes("id.twitch.tv")) {
      return { ok: true, json: async () => ({ access_token: "tok", expires_in: 3600 }) };
    }
    return igdbResponse();
  };
}

test("gv-139-03: while IGDB fails, repeated lookups (also after the 30s memo TTL) never produce not-found", async () => {
  process.env.IGDB_CLIENT_ID = "test-client-id";
  process.env.IGDB_CLIENT_SECRET = "test-secret";
  delete process.env.IGDB_MOCK;

  let igdbCalls = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = mockIgdbFetch({
    igdbResponse: () => {
      igdbCalls += 1;
      return { ok: false, status: 500, text: async () => "igdb down" };
    },
  });

  const realNow = Date.now;
  const base = realNow();
  const id = "99999999";
  const lookup = () =>
    resolveGameLookup({ id, catalogueGame: undefined, fetchLive: igdbClient.fetchIgdbGameLookup });

  try {
    // Repeated calls while IGDB is down: every one is an error, never not-found.
    for (let i = 0; i < 3; i += 1) {
      const result = await lookup();
      assert.equal(result.status, "error", `call ${i} must be an error while IGDB fails`);
    }
    assert.ok(igdbCalls >= 1, "first lookup must have attempted IGDB");
    const callsAfterMemo = igdbCalls;

    // Past the 30s failure-memo TTL the lookup retries IGDB and still fails.
    Date.now = () => base + 31_000;
    const afterTtl = await lookup();
    assert.equal(afterTtl.status, "error", "lookup after the memo TTL must still be an error");
    assert.ok(igdbCalls > callsAfterMemo, "lookup after the memo TTL must re-request IGDB");

    // A null in the shared live-game cache (written by a transient failure on
    // the other fetch path) must never be read as a confirmed not-found.
    igdbClient.__testLiveGameCache().set(id, null, false);
    Date.now = () => base + 62_000;
    const poisoned = await lookup();
    assert.equal(poisoned.status, "error", "a failure-cached null must never become not-found");
    await assert.rejects(igdbClient.fetchIgdbGameLookup(id), /igdb/i);
  } finally {
    Date.now = realNow;
    globalThis.fetch = realFetch;
    delete process.env.IGDB_CLIENT_ID;
    delete process.env.IGDB_CLIENT_SECRET;
  }
});

test("gv-139-03: only a confirmed empty IGDB answer yields not-found", async () => {
  process.env.IGDB_CLIENT_ID = "test-client-id";
  process.env.IGDB_CLIENT_SECRET = "test-secret";
  delete process.env.IGDB_MOCK;

  const realFetch = globalThis.fetch;
  globalThis.fetch = mockIgdbFetch({
    igdbResponse: () => ({ ok: true, json: async () => [] }),
  });

  try {
    const result = await resolveGameLookup({
      id: "77777777",
      catalogueGame: undefined,
      fetchLive: igdbClient.fetchIgdbGameLookup,
    });
    assert.equal(result.status, "not-found", "IGDB answering OK with zero results is a real 404");
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.IGDB_CLIENT_ID;
    delete process.env.IGDB_CLIENT_SECRET;
  }
});
