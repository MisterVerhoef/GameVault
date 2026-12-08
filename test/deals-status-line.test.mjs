import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { loadTsModule } from "../scripts/load-ts-module.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// --- Component loading (adapted from test/format-helpers.test.mjs) ----------
// DealsScreen is a real client component tree; it is rendered below through
// renderToStaticMarkup with only next/navigation stubbed via Module._load.

Module._extensions[".tsx"] = (loadedModule, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  loadedModule._compile(compiled, filename);
};

const previousResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (typeof request === "string" && request.startsWith("@/")) {
    const base = path.join(root, "src", request.slice(2));
    for (const ext of [".tsx", ".ts", ".js", "/index.tsx", "/index.ts"]) {
      if (fs.existsSync(base + ext)) {
        request = base + ext;
        break;
      }
    }
  }
  return previousResolveFilename.call(this, request, ...rest);
};

const previousLoad = Module._load;
Module._load = function (request, ...rest) {
  if (request === "next/navigation") {
    return {
      useRouter: () => ({ replace() {}, push() {}, prefetch() {}, back() {} }),
      useSearchParams: () => new URLSearchParams(),
      usePathname: () => "/deals",
      redirect: () => { throw new Error("NEXT_REDIRECT"); },
      notFound: () => { throw new Error("NEXT_NOT_FOUND"); },
    };
  }
  return previousLoad.call(this, request, ...rest);
};

function loadTsx(relativePath) {
  const sourcePath = path.join(root, relativePath);
  if (Module._cache[sourcePath]) return Module._cache[sourcePath].exports;
  const compiled = ts.transpileModule(fs.readFileSync(sourcePath, "utf8"), {
    compilerOptions: {
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const loaded = new Module(sourcePath);
  loaded.filename = sourcePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(sourcePath));
  Module._cache[sourcePath] = loaded;
  loaded._compile(compiled, sourcePath);
  return loaded.exports;
}

const { formatDealsTimeAmsterdam, buildPlayStationDealsStatusLine } = loadTsModule(
  "src/data/deals-status-line.ts",
);
const DealsScreen = loadTsx("src/components/DealsScreen.tsx").default;
const { ThemeProvider } = loadTsx("src/context/ThemeContext.tsx");

// --- Helpers ---------------------------------------------------------------

const ISO_PATTERN = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** Renders the real DealsScreen for platform "ps" and returns the header status <p> HTML. */
function renderPsStatusLine(playstation) {
  const xbox = {
    source: "microsoft-reco",
    status: "live",
    updatedAt: "2026-12-08T12:00:00.000Z",
    deals: [],
  };
  const html = renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(DealsScreen, {
        platform: "ps",
        xbox,
        playstation,
        xboxPublisherOptions: [],
        psPublisherOptions: [],
        urlPublishers: {
          publisherSlugs: [],
          xboxPublisherStash: [],
          psPublisherStash: [],
          droppedCount: 0,
        },
        preserveQuery: {},
      }),
    ),
  );
  const match = html.match(/<p class="max-w-3xl[^"]*">([\s\S]*?)<\/p>/);
  assert.ok(match, "expected the deals header status paragraph in the rendered output");
  return match[1];
}

/** Visible text of an HTML fragment (tags and their attributes stripped). */
function visibleText(fragment) {
  return fragment.replace(/<[^>]+>/g, "");
}

function timeAttribute(fragment, name) {
  const match = fragment.match(new RegExp(`<time[^>]*\\s${name}="([^"]*)"`, "i"));
  return match ? match[1] : null;
}

function timeLabel(fragment) {
  const match = fragment.match(/<time[^>]*>([\s\S]*?)<\/time>/i);
  return match ? match[1] : null;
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

// --- Rendered status line ----------------------------------------------------

test("stale PS status line (rendered) says 'Outdated prices from' / 'live update failed', never 'Live', and dates the <time> to the data timestamp", () => {
  const ts = "2026-12-07T10:00:00.000Z";
  const line = renderPsStatusLine({
    source: "catalog-snapshot",
    status: "cached",
    updatedAt: ts,
    lastUpdated: ts,
    deals: [],
  });
  assert.match(line, /Outdated prices from/);
  assert.match(line, /live update failed/);
  assert.doesNotMatch(line, /Live/, "stale line must not contain a capital-L 'Live'");
  assert.doesNotMatch(line, /Cached snapshot/);
  assert.doesNotMatch(visibleText(line), ISO_PATTERN, "visible text must not contain an ISO timestamp");
  assert.equal(timeAttribute(line, "datetime"), ts, "<time> datetime must equal the snapshot generatedAt");
  assert.equal(timeLabel(line), "7 dec 2026, 11:00", "Amsterdam label (UTC+1 in December)");
});

test("stale PS status line falls back to updatedAt when lastUpdated is missing", () => {
  const ts = "2026-12-07T10:00:00.000Z";
  const line = renderPsStatusLine({
    source: "catalog-snapshot",
    status: "cached",
    updatedAt: ts,
    deals: [],
  });
  assert.match(line, /Outdated prices from/);
  assert.match(line, /live update failed/);
  assert.doesNotMatch(line, /Live/);
  assert.doesNotMatch(line, /Cached snapshot/);
  assert.doesNotMatch(visibleText(line), ISO_PATTERN);
  assert.equal(timeAttribute(line, "datetime"), ts);
  assert.equal(timeLabel(line), "7 dec 2026, 11:00");
});

test("fresh PS status line (rendered) says 'Live PlayStation Store NL deals · Last updated' with the live timestamp", () => {
  const ts = "2026-12-08T12:13:11.478Z";
  const line = renderPsStatusLine({
    source: "catalog-snapshot",
    status: "live",
    updatedAt: ts,
    lastUpdated: ts,
    deals: [],
  });
  assert.match(line, /Live PlayStation Store NL deals · Last updated/);
  assert.equal(timeAttribute(line, "datetime"), ts);
  assert.equal(timeLabel(line), "8 dec 2026, 13:13");
});

test("unavailable PS status line has no 'Live' and no ISO timestamp", () => {
  const line = buildPlayStationDealsStatusLine({ status: "unavailable" });
  assert.doesNotMatch(line.text, /Live/);
  assert.doesNotMatch(line.text, ISO_PATTERN);
  assert.equal(line.dateTime, null);
  assert.equal(line.label, null);
});

// --- Formatter ---------------------------------------------------------------

test("formatDealsTimeAmsterdam renders Amsterdam time (summer CEST = UTC+2)", () => {
  assert.equal(formatDealsTimeAmsterdam("2026-07-01T10:00:00.000Z"), "1 jul 2026, 12:00");
  assert.equal(formatDealsTimeAmsterdam("2026-12-07T10:00:00.000Z"), "7 dec 2026, 11:00");
});

test("formatDealsTimeAmsterdam returns null for null, undefined, and invalid input", () => {
  assert.equal(formatDealsTimeAmsterdam(null), null);
  assert.equal(formatDealsTimeAmsterdam(undefined), null);
  assert.equal(formatDealsTimeAmsterdam("not-a-date"), null);
});

// --- Data layer --------------------------------------------------------------

test("loadPlayStationDeals with a 20-day-old snapshot and failing live fetch returns cached data pinned to the snapshot timestamp", async () => {
  const {
    loadPlayStationDeals,
    resetPlayStationDealsMemoryForTests,
  } = loadTsModule("src/data/playstation-deals-fetch.ts");
  resetPlayStationDealsMemoryForTests();
  const nowMs = Date.parse("2026-12-08T12:13:11.478Z");
  const generatedAt = new Date(nowMs - 20 * 24 * 60 * 60 * 1000).toISOString();
  const snapshot = {
    schemaVersion: 1,
    region: "NL",
    generatedAt,
    deals: [makeDeal("Cached Deal", "EP9000-PPSA00000_00-TESTDEAL000000")],
  };
  const result = await loadPlayStationDeals({
    now: () => nowMs,
    readSnapshot: () => snapshot,
    fetchLive: async () => {
      throw new Error("live fetch failed");
    },
  });
  assert.equal(result.status, "cached");
  assert.equal(result.updatedAt, generatedAt, "updatedAt must be the snapshot generatedAt, not render time");
  assert.equal(result.lastUpdated, generatedAt, "lastUpdated must be the snapshot generatedAt, not render time");
  assert.doesNotMatch(result.error ?? "", ISO_PATTERN, "error must not leak an ISO timestamp");
});

// --- Source guards -----------------------------------------------------------

test("DealsScreen wires the PS status line as before + <time dateTime> + after and contains no 'Cached snapshot' literal", () => {
  const source = fs.readFileSync(path.join(root, "src/components/DealsScreen.tsx"), "utf8");
  assert.ok(!source.includes("Cached snapshot"), "DealsScreen must not contain the literal 'Cached snapshot'");
  assert.match(source, /\{psStatusLine\.before\}/);
  assert.match(source, /<time dateTime=\{psStatusLine\.dateTime \?\? undefined\}>/);
  assert.match(source, /\{psStatusLine\.after\}/);
  const psBranch = source.slice(source.indexOf("platform === \"ps\" && psStatusLine"));
  assert.ok(psBranch.length > 0);
  assert.doesNotMatch(psBranch.slice(0, psBranch.indexOf(") : (") + 1), /"Live/);
});
