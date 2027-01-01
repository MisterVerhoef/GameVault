import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fetchAllDealsGridPages, fetchDealsCategoryId } from "./playstation-deals-graphql";
import { buildPlayStationStoreIdGameIndex } from "./playstation-deals-match";
import { playStationDealsFromCategoryGrid } from "./playstation-deals-normalize";
import type { PlayStationDealsPayload } from "./playstation-deals-types";

/**
 * A committed snapshot older than this is NOT current and must not be presented as live.
 * The snapshot workflow refreshes once a day, so 26h (daily snapshot + 2h slack) keeps a
 * daily snapshot fresh and never triggers live fetches.
 */
export const PS_DEALS_MAX_AGE_MS = 26 * 60 * 60 * 1000;
/** Hard timeout for a single live PlayStation Store fetch. */
export const PS_LIVE_FETCH_TIMEOUT_MS = 20_000;
/** In-memory reuse window for a successful live fetch. */
export const PS_LIVE_MEMO_MS = 30 * 60 * 1000;
/** After a failed live fetch, do not retry live for this long. */
export const PS_LIVE_FAILURE_BACKOFF_MS = 5 * 60 * 1000;

/** A snapshot generatedAt more than this far in the future is treated as invalid. */
const FUTURE_GENERATED_AT_TOLERANCE_MS = 5 * 60 * 1000;

const SNAPSHOT_FILE = join(process.cwd(), "public/catalog/playstation-deals-snapshot.json");

export interface PlayStationDealsSnapshotFile {
  schemaVersion: 1;
  region: "NL";
  generatedAt: string;
  deals: PlayStationDealsPayload["deals"];
}

export interface LoadPlayStationDealsDeps {
  now?: () => number;
  readSnapshot?: () => PlayStationDealsSnapshotFile | null;
  fetchLive?: (signal: AbortSignal) => Promise<PlayStationDealsPayload>;
}

interface LiveMemoEntry {
  payload: PlayStationDealsPayload;
  fetchedAt: number;
}

let liveMemo: LiveMemoEntry | null = null;
let lastLiveFailureAt: number | null = null;
/** Concurrent requests share one live fetch instead of each hitting the PlayStation Store. */
let liveInFlight: Promise<PlayStationDealsPayload> | null = null;

export function resetPlayStationDealsMemoryForTests(): void {
  liveMemo = null;
  lastLiveFailureAt = null;
  liveInFlight = null;
}

function unavailablePayload(message: string): PlayStationDealsPayload {
  return {
    source: "unavailable",
    status: "unavailable",
    updatedAt: new Date().toISOString(),
    deals: [],
    error: message,
  };
}

function readE2eFixtureFile(variant: "smoke" | "unavailable"): PlayStationDealsPayload | null {
  const fileName = variant === "unavailable"
    ? "playstation-deals-e2e-unavailable.json"
    : "playstation-deals-e2e-smoke.json";
  const path = join(process.cwd(), "test/fixtures", fileName);
  try {
    return JSON.parse(readFileSync(path, "utf8")) as PlayStationDealsPayload;
  } catch {
    return null;
  }
}

/** E2E fixture variant selected purely by env var (see playwright.config.mjs webServer env). */
function e2eFixtureVariant(): "smoke" | "unavailable" | null {
  const value = process.env.GAMEVAULT_E2E_PLAYSTATION_DEALS;
  if (value === "unavailable") return "unavailable";
  if (value === "1") return "smoke";
  return null;
}

export function readPlayStationDealsSnapshot(): PlayStationDealsSnapshotFile | null {
  try {
    const file = JSON.parse(readFileSync(SNAPSHOT_FILE, "utf8")) as PlayStationDealsSnapshotFile;
    if (file.schemaVersion !== 1 || file.region !== "NL" || !Array.isArray(file.deals)) return null;
    return file;
  } catch {
    return null;
  }
}

function isSnapshotFresh(snapshot: PlayStationDealsSnapshotFile, nowMs: number): boolean {
  if (snapshot.deals.length === 0) return false;
  const generatedAtMs = Date.parse(snapshot.generatedAt);
  if (Number.isNaN(generatedAtMs)) return false;
  if (generatedAtMs - nowMs > FUTURE_GENERATED_AT_TOLERANCE_MS) return false;
  return nowMs - generatedAtMs <= PS_DEALS_MAX_AGE_MS;
}

/** Stale committed-snapshot fallback; never reports status "live". */
function staleSnapshotFallback(
  snapshot: PlayStationDealsSnapshotFile | null,
): PlayStationDealsPayload {
  if (snapshot && snapshot.deals.length > 0) {
    return {
      source: "catalog-snapshot",
      status: "cached",
      updatedAt: snapshot.generatedAt,
      lastUpdated: snapshot.generatedAt,
      deals: snapshot.deals,
      error: "Live PlayStation Store refresh failed; showing the stale saved snapshot.",
    };
  }
  return unavailablePayload(
    "PlayStation Store deals could not be loaded and the committed snapshot is missing or empty.",
  );
}

/** Committed-catalogue fallback when live fetching fails. Never writes to the data cache. */
export function playStationDealsFallbackFromError(error: unknown): PlayStationDealsPayload {
  const message = error instanceof Error ? error.message : "PlayStation Store deals could not be loaded";
  console.warn(`[playstation-deals] ${message}`);
  return staleSnapshotFallback(readPlayStationDealsSnapshot());
}

/** Live fetch against the PlayStation Store category grid; throws on failure. No data-cache involvement. */
export async function fetchPlayStationDealsLive(options?: { signal?: AbortSignal }): Promise<PlayStationDealsPayload> {
  const gameIdByStoreId = buildPlayStationStoreIdGameIndex();
  const categoryId = await fetchDealsCategoryId({ signal: options?.signal });
  const pages = await fetchAllDealsGridPages(categoryId, { signal: options?.signal });
  const deals = pages.flatMap((page) => playStationDealsFromCategoryGrid(page, gameIdByStoreId));
  const updatedAt = new Date().toISOString();
  return {
    source: "playstation-category-grid",
    status: "live",
    updatedAt,
    lastUpdated: updatedAt,
    deals,
  };
}

/**
 * Resolve /deals PlayStation data: prefer the committed snapshot when fresh, otherwise try a
 * time-boxed live fetch (memoized in memory), and finally fall back to the stale snapshot.
 * Never writes to the Next.js Data Cache and never throws.
 */
export async function loadPlayStationDeals(deps?: LoadPlayStationDealsDeps): Promise<PlayStationDealsPayload> {
  const now = deps?.now ?? Date.now;
  const readSnapshot = deps?.readSnapshot ?? readPlayStationDealsSnapshot;
  const fetchLive = deps?.fetchLive ?? ((signal: AbortSignal) => fetchPlayStationDealsLive({ signal }));

  const nowMs = now();
  const snapshot = readSnapshot();

  if (snapshot && isSnapshotFresh(snapshot, nowMs)) {
    return {
      source: "catalog-snapshot",
      status: "live",
      updatedAt: snapshot.generatedAt,
      lastUpdated: snapshot.generatedAt,
      deals: snapshot.deals,
    };
  }

  if (liveMemo && nowMs - liveMemo.fetchedAt <= PS_LIVE_MEMO_MS) {
    return liveMemo.payload;
  }

  if (lastLiveFailureAt !== null && nowMs - lastLiveFailureAt < PS_LIVE_FAILURE_BACKOFF_MS) {
    return staleSnapshotFallback(snapshot);
  }

  if (!liveInFlight) {
    liveInFlight = runTimeBoxedLiveFetch(fetchLive, now).finally(() => {
      liveInFlight = null;
    });
  }
  try {
    return await liveInFlight;
  } catch (error) {
    lastLiveFailureAt = now();
    const message = error instanceof Error ? error.message : "Live PlayStation Store fetch failed";
    console.warn(`[playstation-deals] ${message}`);
    return staleSnapshotFallback(snapshot);
  }
}

async function runTimeBoxedLiveFetch(
  fetchLive: (signal: AbortSignal) => Promise<PlayStationDealsPayload>,
  now: () => number,
): Promise<PlayStationDealsPayload> {
  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      controller.abort();
      reject(new Error(`Live PlayStation Store fetch timed out after ${PS_LIVE_FETCH_TIMEOUT_MS}ms`));
    }, PS_LIVE_FETCH_TIMEOUT_MS);
  });
  try {
    const payload = await Promise.race([fetchLive(controller.signal), timeoutPromise]);
    if (payload.deals.length === 0) {
      throw new Error("Live PlayStation Store fetch returned no deals");
    }
    liveMemo = { payload, fetchedAt: now() };
    return payload;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function getPlayStationDeals(): Promise<PlayStationDealsPayload> {
  const variant = e2eFixtureVariant();
  if (variant) {
    const fixture = readE2eFixtureFile(variant);
    if (fixture) return fixture;
  }

  return loadPlayStationDeals();
}
