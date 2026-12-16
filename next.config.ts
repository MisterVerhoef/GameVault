import type { NextConfig } from "next";

const gamesIndexInclude = "./data/catalog/games-index.json";

// E2E-only routes are named route.e2e.ts. They become routes only when the
// "e2e.ts" page extension is enabled: in `next dev`, or in a build made for
// the e2e suite (GAMEVAULT_INCLUDE_E2E_ROUTES=1). Production builds, including
// Vercel, leave them out.
const includeE2eRoutes =
  process.env.NODE_ENV === "development" || process.env.GAMEVAULT_INCLUDE_E2E_ROUTES === "1";

const nextConfig: NextConfig = {
  pageExtensions: includeE2eRoutes ? ["tsx", "ts", "jsx", "js", "e2e.ts"] : ["tsx", "ts", "jsx", "js"],
  // The dev server binds to 0.0.0.0 while browsers open 127.0.0.1.
  allowedDevOrigins: ["127.0.0.1"],
  // List pages read browse/search JSON at runtime; the full games index is server-only on disk.
  outputFileTracingIncludes: {
    "/api/igdb/search": ["./public/catalog/search-index.json", "./test/fixtures/igdb-live-mock.json"],
    "/api/igdb/similar-games": [
      "./public/catalog/search-index.json",
      "./test/fixtures/igdb-live-mock.json",
      gamesIndexInclude,
    ],
    "/api/store-prices/live": [gamesIndexInclude],
    "/api/e2e/deals": [
      gamesIndexInclude,
      "./test/fixtures/xbox-deals-e2e-smoke.json",
      "./test/fixtures/xbox-deals-e2e.json",
      "./test/fixtures/playstation-deals-e2e-smoke.json",
      "./test/fixtures/playstation-deals-e2e-unavailable.json",
    ],
    "/game/[id]": [
      "./public/catalog/search-index.json",
      "./test/fixtures/igdb-live-mock.json",
      gamesIndexInclude,
    ],
    "/studio/[id]": [gamesIndexInclude],
    "/publisher/[id]": [gamesIndexInclude],
    "/franchise/[id]": [gamesIndexInclude],
    "/collection/[id]": [gamesIndexInclude],
    "/deals": [gamesIndexInclude, "./public/catalog/playstation-deals-snapshot.json"],
    "/": ["./public/catalog/browse-index.json", "./public/catalog/search-index.json"],
    "/vault": ["./public/catalog/browse-index.json"],
    "/lists": ["./public/catalog/browse-index.json"],
    "/stats": ["./public/catalog/browse-index.json"],
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.igdb.com",
      },
      {
        protocol: "https",
        hostname: "**.igdb.com",
      },
      {
        protocol: "https",
        hostname: "cdn.cloudflare.steamstatic.com",
      },
      {
        protocol: "https",
        hostname: "shared.akamai.steamstatic.com",
      },
      {
        protocol: "https",
        hostname: "placehold.co",
      },
      {
        protocol: "https",
        hostname: "store-images.s-microsoft.com",
      },
      {
        protocol: "https",
        hostname: "image.api.playstation.com",
      },
      {
        protocol: "https",
        hostname: "www.nintendo.com",
      },
    ],
  },
};

export default nextConfig;