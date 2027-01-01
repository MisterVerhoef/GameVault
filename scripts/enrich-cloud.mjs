import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gamesIndexPath } from "./catalogue-paths.mjs";
import { loadTsModule } from "./load-ts-module.mjs";

const {
  matchCloudTitle,
  normalizeCloudTitle,
  parsePlayStationConceptId,
  parseSteamAppId,
} = loadTsModule("src/data/cloud-streaming.ts");
const {
  CLOUD_DOSAGE_FEED_KEYS,
  CLOUD_DOSAGE_FEED_TO_SERVICE,
  cloudDosageServiceEntry,
  matchCloudDosageGames,
  mergeCloudDosageGames,
  parseCloudDosageGame,
} = loadTsModule("src/data/cloud-dosage.ts");

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cataloguePath = gamesIndexPath(root);
const outputPath = path.join(root, "public", "catalog", "cloud-streaming.json");
const today = new Date().toISOString().slice(0, 10);
const xboxUrl = "https://www.xbox.com/play";
const boosteroidUrl = "https://boosteroid.com/";
const psPlusUrl = "https://www.playstation.com/nl-nl/ps-plus/";
const cloudDosageBaseUrl = "https://api.clouddosage.com";
const cloudDosageMaxPages = 200;

async function fetchText(url) {
  const response = await fetch(url, {
    headers: { "user-agent": "GameVault catalogue enrichment (+https://github.com/MisterVerhoef/GameVault)" },
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response.text();
}

async function fetchJson(url) {
  return JSON.parse(await fetchText(url));
}

function collectStrings(value, output = []) {
  if (typeof value === "string") output.push(value);
  else if (Array.isArray(value)) for (const item of value) collectStrings(item, output);
  else if (value && typeof value === "object") {
    for (const item of Object.values(value)) collectStrings(item, output);
  }
  return output;
}

function xboxIdsFromSigl(payload) {
  const ids = collectStrings(payload)
    .map((value) => value.trim().toUpperCase())
    .filter((value) => /^[0-9A-Z]{12}$/.test(value));
  return new Set(ids);
}

function portalRecords(payload, output = []) {
  if (Array.isArray(payload)) {
    for (const item of payload) portalRecords(item, output);
    return output;
  }
  if (!payload || typeof payload !== "object") return output;
  const record = payload;
  const title = record.title ?? record.name ?? record.gameTitle ?? record.productName ?? record.Title ?? record.n;
  if (typeof title === "string" && title.trim()) {
    const yearValue = record.releaseYear ?? record.release_year ?? record.year ?? record.y ?? record.releaseDate ?? record.release_date ?? record.d;
    const parsedYear = typeof yearValue === "number"
      ? yearValue
      : typeof yearValue === "string" ? Number.parseInt(yearValue.slice(0, 4), 10) : NaN;
    const urlValue = record.url ?? record.u;
    const urlConcept = typeof urlValue === "string" ? parsePlayStationConceptId(urlValue) : undefined;
    const idValue = record.conceptId ?? record.concept_id ?? record.psStoreId ?? record.ps_store_id ?? urlConcept ?? record.id;
    const id = idValue == null ? undefined : String(idValue).trim();
    output.push({
      id: id && /^\d+$/.test(id) ? id : undefined,
      title: title.trim(),
      ...(Number.isInteger(parsedYear) && parsedYear >= 1970 && parsedYear <= 2100 ? { year: parsedYear } : {}),
    });
  }
  for (const value of Object.values(record)) {
    if (value && typeof value === "object") portalRecords(value, output);
  }
  return output;
}

function steamIds(game) {
  const ids = new Set();
  for (const site of game.websites ?? []) {
    const id = parseSteamAppId(site.url);
    if (id) ids.add(id);
  }
  return ids;
}

function playStationIds(game) {
  const ids = new Set();
  for (const entry of game.externalIds ?? []) {
    if (entry.store === "playstation") {
      const id = String(entry.id);
      if (id.startsWith("concept:") && /^\d+$/.test(id.slice("concept:".length))) ids.add(id.slice("concept:".length));
    }
  }
  for (const site of game.websites ?? []) {
    const id = parsePlayStationConceptId(site.url);
    if (id) ids.add(id);
  }
  return ids;
}

function xboxIds(game) {
  return new Set((game.externalIds ?? [])
    .filter((entry) => entry.store === "xbox")
    .map((entry) => String(entry.id).toUpperCase()));
}

function service(id, name, match, url, details = {}) {
  return {
    id,
    name,
    ...details,
    url,
    match,
    checkedAt: today,
  };
}

async function loadXboxCloudIds() {
  const url = "https://catalog.gamepass.com/sigls/v2?id=29a81209-df6f-41fd-a528-2ae6b91f719c&market=NL&language=nl-NL";
  const ids = xboxIdsFromSigl(await fetchJson(url));
  if (ids.size === 0) throw new Error("The Xbox Cloud Gaming SIGL feed contained no product ids.");
  return ids;
}

async function loadBoosteroidSteamIds() {
  const urls = [
    "https://store.steampowered.com/curator/45507051/ajaxgetfilteredrecommendations/render/?query=&start=0&count=1000&tagids=&sort=recent&types=0",
    "https://store.steampowered.com/curator/45507051/ajaxgetfilteredrecommendations/?query=&start=0&count=1000&tagid=0",
    "https://store.steampowered.com/curator/45507051/",
  ];
  let lastError;
  for (const url of urls) {
    try {
      const body = await fetchText(url);
      const ids = new Set();
      for (const match of body.matchAll(/(?:data-ds-appid|data-appid|\/app\/)(?:\s*=\s*\\?["']?)?(\d{2,10})/g)) ids.add(match[1]);
      for (const match of body.matchAll(/"appid"\s*:\s*(\d{2,10})/g)) ids.add(match[1]);
      if (ids.size > 0) return ids;
      lastError = new Error("The Boosteroid Steam curator page contained no Steam app ids.");
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error("Unable to load the Boosteroid Steam curator list.");
}

async function loadPlayStationPlusGames() {
  const payload = await fetchJson("https://portaldb.dev/games.json");
  const records = portalRecords(payload);
  const deduped = new Map();
  for (const record of records) {
    const key = `${record.id ?? ""}:${normalizeCloudTitle(record.title)}:${record.year ?? ""}`;
    if (!deduped.has(key)) deduped.set(key, record);
  }
  const candidates = [...deduped.values()];
  if (candidates.length === 0) throw new Error("The PortalDB feed contained no recognizable game records.");
  return candidates;
}

async function fetchCloudDosagePage(feedKey, offset) {
  const url = `${cloudDosageBaseUrl}/games?service=${feedKey}&offset=${offset}`;
  const response = await fetch(url, {
    headers: {
      "user-agent": "GameVault catalogue enrichment (+https://github.com/MisterVerhoef/GameVault)",
      "X-API-Key": process.env.CLOUD_DOSAGE_API_KEY,
    },
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} for the Cloud Dosage ${feedKey} feed`);
  return response.json();
}

async function loadCloudDosageFeed(feedKey) {
  if (!process.env.CLOUD_DOSAGE_API_KEY) throw new Error("CLOUD_DOSAGE_API_KEY is not set.");
  const records = [];
  let total = Number.POSITIVE_INFINITY;
  let offset = 0;
  for (let page = 0; page < cloudDosageMaxPages && records.length < total; page++) {
    const payload = await fetchCloudDosagePage(feedKey, offset);
    if (!payload || payload.status !== "success" || !Array.isArray(payload.game_list)) {
      throw new Error(`Cloud Dosage ${feedKey} feed returned an unexpected response (status: ${payload?.status ?? "missing"}).`);
    }
    if (typeof payload.total_results === "number" && Number.isFinite(payload.total_results)) {
      total = payload.total_results;
    }
    const pageRecords = payload.game_list
      .map((item) => parseCloudDosageGame(item, feedKey))
      .filter((record) => record !== undefined);
    if (pageRecords.length === 0 && records.length < total) {
      throw new Error(`Cloud Dosage ${feedKey} feed returned an empty page before the end.`);
    }
    records.push(...pageRecords);
    const nextOffset = Number.parseInt(payload.offset, 10);
    const step = payload.game_list.length > 0 ? payload.game_list.length : 0;
    offset = Number.isInteger(nextOffset) && nextOffset > offset ? nextOffset : offset + step;
    if (step === 0) break;
  }
  if (records.length < total) {
    throw new Error(`Cloud Dosage ${feedKey} feed stopped after ${records.length} of ${total} results.`);
  }
  if (records.length === 0) throw new Error(`Cloud Dosage ${feedKey} feed contained no game records.`);
  return records;
}

async function loadXboxProductDetails(ids) {
  const details = new Map();
  for (let offset = 0; offset < ids.length; offset += 20) {
    const chunk = ids.slice(offset, offset + 20);
    const url = `https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=${encodeURIComponent(chunk.join(","))}&market=NL&languages=nl-NL&MS-CV=GameVault1`;
    const payload = await fetchJson(url);
    for (const product of payload.Products ?? []) {
      const id = String(product.ProductId ?? product.BigId ?? "").toUpperCase();
      if (!id) continue;
      const localized = product.LocalizedProperties?.[0] ?? {};
      details.set(id, {
        title: localized.ProductTitle,
        url: product.MarketProperties?.[0]?.Link,
      });
    }
  }
  return details;
}

const catalogue = JSON.parse(fs.readFileSync(cataloguePath, "utf8"));
const games = Array.isArray(catalogue.games) ? catalogue.games : [];
const previous = fs.existsSync(outputPath)
  ? JSON.parse(fs.readFileSync(outputPath, "utf8"))
  : { schemaVersion: 1, region: "NL", games: {} };
const previousGames = previous.games ?? {};
const feeds = {
  xbox: { ok: false, value: null },
  boosteroid: { ok: false, value: null },
  psPlus: { ok: false, value: null },
  gfn: { ok: false, value: null },
  luna: { ok: false, value: null },
};

for (const [key, loader] of [
  ["xbox", loadXboxCloudIds],
  ["boosteroid", loadBoosteroidSteamIds],
  ["psPlus", loadPlayStationPlusGames],
  ["gfn", () => loadCloudDosageFeed("gfn")],
  ["luna", () => loadCloudDosageFeed("luna")],
]) {
  try {
    feeds[key].value = await loader();
    feeds[key].ok = true;
    console.log(`${key}: loaded ${feeds[key].value.size ?? feeds[key].value.length} source records`);
  } catch (error) {
    console.warn(`Warning: ${key} feed failed; retaining its previous matches: ${error instanceof Error ? error.message : String(error)}`);
  }
}

const psByConcept = new Map();
const psByTitle = new Map();
if (feeds.psPlus.ok) {
  for (const candidate of feeds.psPlus.value) {
    if (candidate.id) {
      const bucket = psByConcept.get(candidate.id);
      if (bucket) bucket.push(candidate);
      else psByConcept.set(candidate.id, [candidate]);
    }
    const title = normalizeCloudTitle(candidate.title);
    if (!title) continue;
    const bucket = psByTitle.get(title);
    if (bucket) bucket.push(candidate);
    else psByTitle.set(title, [candidate]);
  }
}

let xboxDetails = new Map();
if (feeds.xbox.ok) {
  try {
    xboxDetails = await loadXboxProductDetails([...feeds.xbox.value]);
    console.log(`xbox: loaded ${xboxDetails.size} product detail records`);
  } catch (error) {
    console.warn(`Warning: Xbox product details unavailable; using the generic Xbox Cloud Gaming link: ${error instanceof Error ? error.message : String(error)}`);
  }
}

const dosageMatches = {
  "geforce-now": null,
  "amazon-luna": null,
};
const usedDosageRecords = {
  "geforce-now": new Set(),
  "amazon-luna": new Set(),
};
for (const feedKey of CLOUD_DOSAGE_FEED_KEYS) {
  const serviceId = CLOUD_DOSAGE_FEED_TO_SERVICE[feedKey];
  if (!feeds[feedKey].ok) continue;
  const matches = matchCloudDosageGames(games, feeds[feedKey].value);
  const entries = new Map();
  for (const [gameId, { record, match }] of matches) {
    entries.set(gameId, cloudDosageServiceEntry(feedKey, match, record, today));
    usedDosageRecords[serviceId].add(record);
  }
  dosageMatches[serviceId] = entries;
  console.log(`${feedKey}: matched ${entries.size} catalogue games from ${feeds[feedKey].value.length} source records`);
}
const dosageByGame = mergeCloudDosageGames(
  previousGames,
  games.map((game) => game.id),
  dosageMatches,
  {
    "geforce-now": feeds.gfn.ok,
    "amazon-luna": feeds.luna.ok,
  },
);

const gamesOutput = {};
const counts = {
  "xbox-cloud": { matched: 0, "external-id": 0, "exact-title": 0 },
  boosteroid: { matched: 0, "external-id": 0, "exact-title": 0 },
  "ps-plus": { matched: 0, "external-id": 0, "exact-title": 0 },
  "geforce-now": { matched: 0, "external-id": 0, "exact-title": 0 },
  "amazon-luna": { matched: 0, "external-id": 0, "exact-title": 0 },
};
const usedXboxIds = new Set();
const usedBoosteroidIds = new Set();
const usedPlayStationConceptIds = new Set();
const usedPlayStationTitleCandidates = new Set();

function retainPrevious(gameId, serviceId, target) {
  const prior = previousGames[gameId]?.services?.find((item) => item.id === serviceId);
  if (prior) target.push(prior);
}

for (const game of games) {
  const services = [];
  if (feeds.xbox.ok) {
    const id = [...xboxIds(game)].find((value) => feeds.xbox.value.has(value));
    if (id) {
      usedXboxIds.add(id);
      const detail = xboxDetails.get(id);
      const targetUrl = typeof detail?.url === "string" && detail.url.startsWith("https://") ? detail.url : xboxUrl;
      services.push(service(
        "xbox-cloud",
        "Xbox Cloud Gaming",
        "external-id",
        targetUrl,
        { tier: "Game Pass Ultimate", requiresOwnership: false, storeRequirement: "Game Pass Ultimate; ownership may apply to eligible stream-your-own-game titles" },
      ));
    }
  } else retainPrevious(game.id, "xbox-cloud", services);

  if (feeds.boosteroid.ok) {
    const id = [...steamIds(game)].find((value) => feeds.boosteroid.value.has(value));
    if (id) {
      usedBoosteroidIds.add(id);
      services.push(service(
        "boosteroid",
        "Boosteroid",
        "external-id",
        boosteroidUrl,
        { tier: "Boosteroid subscription", requiresOwnership: true, storeRequirement: "Boosteroid subscription and ownership of the game on a supported store" },
      ));
    }
  } else retainPrevious(game.id, "boosteroid", services);

  if (feeds.psPlus.ok) {
    const ids = playStationIds(game);
    let matchedConcept = false;
    for (const id of ids) {
      if (!psByConcept.has(id)) continue;
      usedPlayStationConceptIds.add(id);
      matchedConcept = true;
    }
    let matched;
    let match = "external-id";
    if (matchedConcept) {
      matched = true;
    } else {
      const title = normalizeCloudTitle(game.title);
      const bucket = title ? psByTitle.get(title) ?? [] : [];
      matched = matchCloudTitle({ title: game.title, releaseYear: game.releaseYear }, bucket);
      match = "exact-title";
      if (matched) usedPlayStationTitleCandidates.add(matched);
    }
    if (matched) {
      services.push(service(
        "ps-plus",
        "PlayStation Plus cloud streaming",
        match,
        psPlusUrl,
        { tier: "PlayStation Plus Premium", requiresOwnership: false, storeRequirement: "PlayStation Plus Premium subscription; availability varies by title and region" },
      ));
    }
  } else retainPrevious(game.id, "ps-plus", services);

  services.push(...(dosageByGame[game.id]?.services ?? []));

  const unique = [...new Map(services.map((entry) => [entry.id, entry])).values()];
  if (unique.length > 0) {
    gamesOutput[game.id] = { services: unique };
    for (const entry of unique) {
      counts[entry.id].matched += 1;
      counts[entry.id][entry.match] += 1;
    }
  }
}

const ordered = Object.fromEntries(Object.keys(gamesOutput).sort().map((id) => [id, gamesOutput[id]]));
const document = {
  schemaVersion: 1,
  region: "NL",
  generatedAt: new Date().toISOString(),
  games: ordered,
};
const temporary = `${outputPath}.tmp`;
fs.writeFileSync(temporary, `${JSON.stringify(document)}\n`);
fs.renameSync(temporary, outputPath);

function idFeedStats(feed, used) {
  if (!feed.ok) return { sourceRecords: null, matchedSourceRecords: null, missedSourceRecords: null };
  let missedSourceRecords = 0;
  for (const id of feed.value) if (!used.has(id)) missedSourceRecords += 1;
  return {
    sourceRecords: feed.value.size,
    matchedSourceRecords: feed.value.size - missedSourceRecords,
    missedSourceRecords,
  };
}

let psPlusMissed = null;
if (feeds.psPlus.ok) {
  psPlusMissed = 0;
  for (const candidate of feeds.psPlus.value) {
    const byId = Boolean(candidate.id && usedPlayStationConceptIds.has(candidate.id));
    const byTitle = usedPlayStationTitleCandidates.has(candidate);
    if (!byId && !byTitle) psPlusMissed += 1;
  }
}

function dosageFeedStats(feedKey, used) {
  if (!feeds[feedKey].ok) return { sourceRecords: null, matchedSourceRecords: null, missedSourceRecords: null };
  return {
    sourceRecords: feeds[feedKey].value.length,
    matchedSourceRecords: used.size,
    missedSourceRecords: feeds[feedKey].value.length - used.size,
  };
}

const sources = {
  "xbox-cloud": idFeedStats(feeds.xbox, usedXboxIds),
  boosteroid: idFeedStats(feeds.boosteroid, usedBoosteroidIds),
  "ps-plus": feeds.psPlus.ok
    ? {
      sourceRecords: feeds.psPlus.value.length,
      matchedSourceRecords: feeds.psPlus.value.length - psPlusMissed,
      missedSourceRecords: psPlusMissed,
    }
    : { sourceRecords: null, matchedSourceRecords: null, missedSourceRecords: null },
  "geforce-now": dosageFeedStats("gfn", usedDosageRecords["geforce-now"]),
  "amazon-luna": dosageFeedStats("luna", usedDosageRecords["amazon-luna"]),
};

console.log(JSON.stringify({
  coverage: counts,
  sources,
  gamesWithCloudStreaming: Object.keys(ordered).length,
  failedFeeds: Object.entries(feeds).filter(([, feed]) => !feed.ok).map(([name]) => name),
  bytes: fs.statSync(outputPath).size,
}, null, 2));
