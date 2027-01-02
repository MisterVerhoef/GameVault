import type { NextConfig } from "next";

const gamesIndexInclude = "./data/catalog/games-index.json";

const nextConfig: NextConfig = {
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
  // Public logo/icon assets are not content-hashed: cache for a day, revalidate for a week.
  async headers() {
    return [
      {
        source: "/platforms/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        source: "/studios/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};

export default nextConfig;