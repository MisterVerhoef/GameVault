import type { IgdbSearchHit } from "./types";

/**
 * IGDB `game_type` ids dropped from live search and publisher lists:
 * bundle, mod, episode, season, port, fork, update.
 * This is the only copy of the list. Query text is built from it.
 */
export const IGDB_LIVE_SEARCH_EXCLUDED_GAME_TYPE_IDS = [3, 5, 6, 7, 11, 12, 14] as const;

export const IGDB_LIVE_SEARCH_EXCLUDED_GAME_TYPES: ReadonlySet<number> = new Set(
  IGDB_LIVE_SEARCH_EXCLUDED_GAME_TYPE_IDS,
);

/** Apicalypse fragment: keep legacy null types, drop the excluded ids above. */
export function igdbExcludedGameTypeClause(): string {
  const ids = IGDB_LIVE_SEARCH_EXCLUDED_GAME_TYPE_IDS.join(",");
  return `(game_type = null | game_type != (${ids}))`;
}

/** IGDB DLC-like types routed to the search DLC section. */
export const IGDB_LIVE_SEARCH_DLC_GAME_TYPES = new Set([1, 2, 13]);

export function isExcludedIgdbLiveSearchGameType(gameType: number | undefined): boolean {
  return gameType != null && IGDB_LIVE_SEARCH_EXCLUDED_GAME_TYPES.has(gameType);
}

export function isIgdbDlcSearchHit(hit: Pick<IgdbSearchHit, "gameType">): boolean {
  return hit.gameType != null && IGDB_LIVE_SEARCH_DLC_GAME_TYPES.has(hit.gameType);
}

export function partitionIgdbSearchHits(hits: readonly IgdbSearchHit[]): {
  games: IgdbSearchHit[];
  dlc: IgdbSearchHit[];
} {
  const games: IgdbSearchHit[] = [];
  const dlc: IgdbSearchHit[] = [];
  for (const hit of hits) {
    if (isIgdbDlcSearchHit(hit)) {
      dlc.push(hit);
    } else {
      games.push(hit);
    }
  }
  return { games, dlc };
}