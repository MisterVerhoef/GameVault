import {
  matchCloudTitle,
  normalizeCloudTitle,
  parseSteamAppId,
  type CloudMatch,
  type CloudStreamingService,
} from "./cloud-streaming";
import { steamAppIds } from "./store-match";

/**
 * Cloud Dosage (https://clouddosage.com/cloud-games-api/) feed support.
 * Pure matching/parsing logic only: the API key never lives in src/, fetching
 * happens exclusively in scripts/enrich-cloud.mjs during the scheduled sync.
 */

export type CloudDosageFeedKey = "gfn" | "luna";

export type CloudDosageServiceId = "geforce-now" | "amazon-luna";

export const CLOUD_DOSAGE_FEED_KEYS: readonly CloudDosageFeedKey[] = ["gfn", "luna"];

export const CLOUD_DOSAGE_FEED_TO_SERVICE: Record<CloudDosageFeedKey, CloudDosageServiceId> = {
  gfn: "geforce-now",
  luna: "amazon-luna",
};

export const CLOUD_DOSAGE_SERVICE_IDS: readonly CloudDosageServiceId[] = ["geforce-now", "amazon-luna"];

export const CLOUD_DOSAGE_FALLBACK_URLS: Record<CloudDosageServiceId, string> = {
  "geforce-now": "https://play.geforcenow.com/",
  "amazon-luna": "https://luna.amazon.com/",
};

export interface CloudDosageRecord {
  igdbId?: string;
  steamId?: string;
  title: string;
  year?: number;
  url?: string;
  serviceUrl?: string;
}

function httpsUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function numericId(value: unknown): string | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const id = String(value).trim();
  return /^\d+$/.test(id) ? id : undefined;
}

/** Normalize one Cloud Dosage game_list record. Returns undefined when no title is present. */
export function parseCloudDosageGame(raw: unknown, feedKey: CloudDosageFeedKey): CloudDosageRecord | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const item = raw as Record<string, unknown>;
  const title = typeof item.title === "string" ? item.title.trim() : "";
  if (!title) return undefined;
  const record: CloudDosageRecord = { title };
  if (typeof item.release_date === "string") {
    const year = Number.parseInt(item.release_date.slice(0, 4), 10);
    if (item.release_date.length >= 4 && Number.isInteger(year) && year >= 1970 && year <= 2100) {
      record.year = year;
    }
  }
  const externalIds = item.external_ids;
  if (externalIds && typeof externalIds === "object" && !Array.isArray(externalIds)) {
    const ids = externalIds as Record<string, unknown>;
    const igdbId = numericId(ids.igdb_id);
    if (igdbId) record.igdbId = igdbId;
    const steamId = numericId(ids.steam_id);
    if (steamId) record.steamId = steamId;
  }
  const url = httpsUrl(item.url);
  if (url) record.url = url;
  const serviceUrls = item.service_urls;
  if (serviceUrls && typeof serviceUrls === "object" && !Array.isArray(serviceUrls)) {
    const serviceUrl = httpsUrl((serviceUrls as Record<string, unknown>)[feedKey]);
    if (serviceUrl) record.serviceUrl = serviceUrl;
  }
  return record;
}

export interface CloudDosageCatalogueGame {
  id: string;
  title: string;
  releaseYear?: number;
  websites?: { url: string }[];
  externalIds?: { store: string; id: string }[];
}

/** Steam app ids from externalIds plus Steam website URLs. */
export function steamAppIdsFromGame(game: {
  websites?: { url: string }[];
  externalIds?: { store: string; id: string }[];
}): Set<string> {
  const ids = new Set<string>();
  for (const entry of game.externalIds ?? []) {
    if (entry.store !== "steam") continue;
    for (const id of steamAppIds(String(entry.id))) ids.add(id);
  }
  for (const site of game.websites ?? []) {
    const id = parseSteamAppId(site.url);
    if (id) ids.add(id);
  }
  return ids;
}

export interface CloudDosageMatch {
  record: CloudDosageRecord;
  match: CloudMatch;
}

/**
 * Match catalogue games against Cloud Dosage records. Stable ids (igdb_id,
 * steam_id) win and suppress title matching; otherwise an exact normalized
 * title within a two-year window is accepted only when unambiguous.
 */
export function matchCloudDosageGames(
  games: readonly CloudDosageCatalogueGame[],
  candidates: readonly CloudDosageRecord[],
): Map<string, CloudDosageMatch> {
  const byIgdbId = new Map<string, CloudDosageRecord>();
  const bySteamId = new Map<string, CloudDosageRecord>();
  const byTitle = new Map<string, { record: CloudDosageRecord; view: { id: string; title: string; year?: number } }[]>();
  for (const candidate of candidates) {
    if (candidate.igdbId && !byIgdbId.has(candidate.igdbId)) byIgdbId.set(candidate.igdbId, candidate);
    if (candidate.steamId && !bySteamId.has(candidate.steamId)) bySteamId.set(candidate.steamId, candidate);
    const title = normalizeCloudTitle(candidate.title);
    if (!title) continue;
    const entry = {
      record: candidate,
      view: {
        id: candidate.igdbId ?? candidate.steamId ?? candidate.title,
        title: candidate.title,
        ...(candidate.year != null ? { year: candidate.year } : {}),
      },
    };
    const bucket = byTitle.get(title);
    if (bucket) bucket.push(entry);
    else byTitle.set(title, [entry]);
  }

  const matches = new Map<string, CloudDosageMatch>();
  for (const game of games) {
    const gameId = String(game.id);
    const igdbHit = byIgdbId.get(gameId);
    if (igdbHit) {
      matches.set(gameId, { record: igdbHit, match: "external-id" });
      continue;
    }
    let steamHit: CloudDosageRecord | undefined;
    for (const id of steamAppIdsFromGame(game)) {
      const hit = bySteamId.get(id);
      if (hit) {
        steamHit = hit;
        break;
      }
    }
    if (steamHit) {
      matches.set(gameId, { record: steamHit, match: "external-id" });
      continue;
    }
    const title = normalizeCloudTitle(game.title);
    const bucket = title ? byTitle.get(title) ?? [] : [];
    const matched = matchCloudTitle(
      { title: game.title, releaseYear: game.releaseYear },
      bucket.map((entry) => entry.view),
    );
    if (matched) {
      const entry = bucket.find((item) => item.view.id === matched.id);
      if (entry) matches.set(gameId, { record: entry.record, match: "exact-title" });
    }
  }
  return matches;
}

/**
 * Merge freshly matched Cloud Dosage services into the per-game output. A
 * failed feed keeps that service's previous entries; a successful feed
 * replaces them (games without a fresh match lose the service).
 */
export function mergeCloudDosageGames(
  previousGames: Readonly<Record<string, { services?: readonly CloudStreamingService[] } | undefined>>,
  gameIds: readonly string[],
  fresh: Partial<Record<CloudDosageServiceId, ReadonlyMap<string, CloudStreamingService>>>,
  feedOk: Record<CloudDosageServiceId, boolean>,
): Record<string, { services: CloudStreamingService[] }> {
  const merged: Record<string, { services: CloudStreamingService[] }> = {};
  for (const gameId of gameIds) {
    const services: CloudStreamingService[] = [];
    for (const serviceId of CLOUD_DOSAGE_SERVICE_IDS) {
      if (feedOk[serviceId]) {
        const entry = fresh[serviceId]?.get(gameId);
        if (entry) services.push(entry);
      } else {
        const prior = previousGames[gameId]?.services?.find((item) => item.id === serviceId);
        if (prior) services.push(prior);
      }
    }
    if (services.length > 0) merged[gameId] = { services };
  }
  return merged;
}

/** Build the output service record for one Cloud Dosage feed key. */
export function cloudDosageServiceEntry(
  feedKey: CloudDosageFeedKey,
  match: CloudMatch,
  record: CloudDosageRecord,
  checkedAt: string,
): CloudStreamingService {
  if (feedKey === "gfn") {
    return {
      id: "geforce-now",
      name: "GeForce NOW",
      tier: "GeForce NOW membership (Free, Performance or Ultimate)",
      requiresOwnership: true,
      storeRequirement: "GeForce NOW membership and ownership of the game in a supported store (such as Steam, Epic Games Store or Ubisoft Connect)",
      url: record.serviceUrl ?? CLOUD_DOSAGE_FALLBACK_URLS["geforce-now"],
      match,
      checkedAt,
    };
  }
  return {
    id: "amazon-luna",
    name: "Amazon Luna",
    tier: "Luna subscription or channel",
    requiresOwnership: false,
    storeRequirement: "Amazon Luna subscription or channel required (Netherlands)",
    url: record.serviceUrl ?? CLOUD_DOSAGE_FALLBACK_URLS["amazon-luna"],
    match,
    checkedAt,
  };
}
