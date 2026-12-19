import type { MetadataRoute } from "next";

/**
 * Crawler rules for robots.txt. The /game/<id> pages are on-demand ISR renders
 * (only the prerendered ids below are cheap), so crawlers are pointed at the
 * prerendered pages only; everything else on /game/ and /api/ is off-limits.
 * Users are unaffected: robots.txt only steers crawlers, and every game stays
 * reachable through the catalogue and the live IGDB search API.
 */
export function buildRobotsRules(prerenderedGameIds: readonly string[]): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: prerenderedGameIds.map((id) => `/game/${id}$`),
      disallow: ["/api/", "/game/", "/*?q=", "/*?search=", "/deals?*"],
    },
  };
}
