import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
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
