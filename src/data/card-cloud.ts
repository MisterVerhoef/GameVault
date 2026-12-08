import type { CatalogueCard } from "./catalogue-card";

const XBOX_CLOUD_SERVICE_NAME = "Xbox Cloud Gaming";

/**
 * Whether a card should render the generic round cloud icon. Cards whose
 * "cloud-gaming" Xbox Series feature is shown already carry an "Xbox Cloud"
 * pill, so the generic icon would duplicate it.
 */
export function showGenericCloudBadge(game: CatalogueCard): boolean {
  return (game.cloudServices?.length ?? 0) > 0 && !game.xboxSeriesFeatures?.includes("cloud-gaming");
}

/**
 * Cloud services to name in a card's accessible label. When the Xbox feature
 * list already names Xbox Cloud Gaming, drop it here so it is mentioned once.
 */
export function cardCloudServiceNames(game: CatalogueCard): readonly string[] {
  const services = game.cloudServices ?? [];
  if (game.xboxSeriesFeatures?.includes("cloud-gaming")) {
    return services.filter((name) => name !== XBOX_CLOUD_SERVICE_NAME);
  }
  return services;
}
