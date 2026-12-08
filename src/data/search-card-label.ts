import type { CatalogueCard } from "./catalogue-card";
import { normalizeTitle } from "./store-match";

/** Show release year when multiple search cards share the same title. */
export function searchCardLabel(
  game: CatalogueCard,
  games: readonly CatalogueCard[],
): string {
  const norm = normalizeTitle(game.title);
  const peers = games.filter((peer) => normalizeTitle(peer.title) === norm);
  if (peers.length > 1 && game.releaseYear != null) {
    return `${game.title} (${game.releaseYear})`;
  }
  return game.title;
}

const XBOX_FEATURE_NAMES = {
  "play-anywhere": "Xbox Play Anywhere",
  "cloud-gaming": "Xbox Cloud Gaming",
} as const;

/**
 * Accessible name for search-result card links: the visible label plus each
 * Xbox Series feature named once. Used only for aria-label, never for the
 * visible card text.
 */
export function searchCardAccessibleName(
  game: CatalogueCard,
  label: string,
): string {
  const features = [...new Set(game.xboxSeriesFeatures ?? [])];
  if (features.length === 0) return label;
  return `${label}, ${features.map((feature) => XBOX_FEATURE_NAMES[feature]).join(", ")}`;
}