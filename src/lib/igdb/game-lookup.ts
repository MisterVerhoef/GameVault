import type { Game } from "@/data/games";

export type GameLookupResult =
  | { status: "found"; game: Game }
  | { status: "not-found" }
  | { status: "error" };

/**
 * Live IGDB lookup contract used by {@link resolveGameLookup}: resolves to a
 * game or to "not-found" when IGDB definitively has no such id, and throws
 * on transient failures (HTTP 429/5xx, network or token errors).
 */
export type LiveGameLookup = (id: string) => Promise<Game | "not-found">;

export interface ResolveGameLookupArgs {
  id: string;
  catalogueGame?: Game | null;
  fetchLive: LiveGameLookup;
}

/**
 * Pure resolution for /game/[id]: a catalogue hit is always findable without
 * touching IGDB, a non-numeric id can never exist on IGDB, and a transient
 * live failure surfaces as "error" instead of a cached not-found.
 */
export async function resolveGameLookup({
  id,
  catalogueGame,
  fetchLive,
}: ResolveGameLookupArgs): Promise<GameLookupResult> {
  if (catalogueGame) return { status: "found", game: catalogueGame };
  if (!/^\d+$/.test(id)) return { status: "not-found" };
  try {
    const live = await fetchLive(id);
    if (live === "not-found") return { status: "not-found" };
    return { status: "found", game: live };
  } catch {
    return { status: "error" };
  }
}
