import { test, expect } from "@playwright/test";

async function pageOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

const LAYOUT_ALIGN_WIDTHS = [1265, 1580, 1920, 2560];

// Fixed store-offer fixtures for the wishlist price tests. The checked-in
// public/catalog/store-offers.json is refreshed by the weekly sync, so these
// tests intercept the catalogue fetch and the live-price overlay instead of
// depending on whatever the current sync produced.
function storeOffer(store, platform, productId, url, price, regularPrice, history) {
  return {
    store,
    platform,
    productId,
    url,
    title: "Cyberpunk 2077",
    price,
    regularPrice,
    currency: "EUR",
    match: "external-id",
    score: 1,
    checkedAt: "2026-11-10",
    history,
  };
}

function storeOffersDocument(offers) {
  return {
    schemaVersion: 1,
    region: "NL",
    currency: "EUR",
    generatedAt: "2026-11-10T00:00:00.000Z",
    games: { "1877": { offers, misses: { nintendo: "2026-11-10" } } },
  };
}

// PlayStation is the unique lowest current price; GOG has no usable price.
const WISHLIST_STORE_OFFERS = storeOffersDocument([
  storeOffer("xbox", "Xbox", "BX3M8L83BBRW", "https://www.xbox.com/nl-nl/games/store/game/BX3M8L83BBRW", 59.99, 59.99, [["2026-11-10", 5999]]),
  storeOffer("playstation", "PS5", "EP4497-PPSA04029_00-0000000000000N22", "https://store.playstation.com/nl-nl/concept/234567", 49.99, 49.99, [["2026-11-10", 4999]]),
  storeOffer("steam", "PC", "1091500", "https://store.steampowered.com/app/1091500", 59.99, 59.99, [["2026-11-10", 5999]]),
  storeOffer("epic", "PC", "cyberpunk-2077", "https://store.epicgames.com/en-US/p/cyberpunk-2077", 59.99, 59.99, [["2026-11-10", 5999]]),
  storeOffer("gog", "PC", "cyberpunk_2077_game", "https://www.gog.com/en/game/cyberpunk_2077_game", null, null, undefined),
]);

// Xbox and Steam tie for the lowest current price, like the real sync data.
const TIED_LOWEST_STORE_OFFERS = storeOffersDocument([
  storeOffer("xbox", "Xbox", "BX3M8L83BBRW", "https://www.xbox.com/nl-nl/games/store/game/BX3M8L83BBRW", 17.99, 59.99, [["2026-11-23", 1799]]),
  storeOffer("playstation", "PS5", "EP4497-PPSA04029_00-0000000000000N22", "https://store.playstation.com/nl-nl/concept/234567", 49.99, 49.99, [["2026-11-10", 4999]]),
  storeOffer("steam", "PC", "1091500", "https://store.steampowered.com/app/1091500", 17.99, 59.99, [["2026-11-23", 1799]]),
  storeOffer("epic", "PC", "cyberpunk-2077", "https://store.epicgames.com/en-US/p/cyberpunk-2077", 59.99, 59.99, [["2026-11-10", 5999]]),
  storeOffer("gog", "PC", "cyberpunk_2077_game", "https://www.gog.com/en/game/cyberpunk_2077_game", null, null, undefined),
]);

async function mockStorePriceRequests(page, offersDocument) {
  await page.route("**/catalog/store-offers.json", (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify(offersDocument) }),
  );
  await page.route("**/api/store-prices/live", (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ offers: {} }) }),
  );
}

async function seedWishlistedCyberpunk(page, theme) {
  await page.addInitScript((storedTheme) => {
    localStorage.setItem("gamevault.library.v1", JSON.stringify({
      "1877": { status: "wishlist", progress: 0, updatedAt: "2026-11-10T00:00:00.000Z" },
    }));
    localStorage.setItem("gamevault-theme", storedTheme);
  }, theme);
}

test("gv-layout-01: header, hero, and row headings share one container inset", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Featured Games", exact: true })).toBeVisible();

  for (const width of LAYOUT_ALIGN_WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    const edges = await page.evaluate(() => {
      const logo = document.querySelector('a[aria-label="GameVault home"]')?.getBoundingClientRect();
      const hero = document
        .querySelector('section a[aria-label^="Open "]')
        ?.getBoundingClientRect();
      const featured = [...document.querySelectorAll("h2")]
        .find((heading) => heading.textContent?.trim() === "Featured Games")
        ?.getBoundingClientRect();
      return {
        logoX: logo?.x ?? 0,
        heroX: hero?.x ?? 0,
        featuredX: featured?.x ?? 0,
      };
    });

    expect(edges.logoX, `logo inset at ${width}px`).toBeGreaterThan(0);
    expect(Math.abs(edges.logoX - edges.heroX), `logo vs hero at ${width}px`).toBeLessThanOrEqual(2);
    expect(Math.abs(edges.logoX - edges.featuredX), `logo vs featured heading at ${width}px`).toBeLessThanOrEqual(2);
    expect(Math.abs(edges.heroX - edges.featuredX), `hero vs featured heading at ${width}px`).toBeLessThanOrEqual(2);
  }
});

test("gv-layout-02: row scrollers align first card with row title", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Featured Games", exact: true })).toBeVisible();

  for (const width of [1920, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    const edges = await page.evaluate(() => {
      const featuredHeading = [...document.querySelectorAll("h2")].find(
        (heading) => heading.textContent?.trim() === "Featured Games",
      );
      const section = featuredHeading?.closest("section");
      const firstCard = section?.querySelector("[data-roving-card]");
      return {
        titleX: featuredHeading?.getBoundingClientRect().x ?? 0,
        cardX: firstCard?.getBoundingClientRect().x ?? 0,
      };
    });
    expect(Math.abs(edges.titleX - edges.cardX), `featured card inset at ${width}px`).toBeLessThanOrEqual(2);
  }
});

test("header does not overflow and keeps both bars intact", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("header")).toBeVisible();

  for (const width of [320, 480, 600, 700, 768, 900, 1024, 1100, 1200, 1280, 1366, 1440, 1536, 1600]) {
    await page.setViewportSize({ width, height: 800 });
    const metrics = await page.evaluate(() => {
      const doc = document.documentElement;
      const nav = document.querySelector('nav[aria-label="Main"]');
      const menu = document.querySelector('button[aria-label="Menu"]');
      const logo = document.querySelector('a[aria-label="GameVault home"]')?.getBoundingClientRect();
      const discover = [...document.querySelectorAll('nav[aria-label="Main"] a')]
        .find((link) => link.textContent.trim() === "Discover")
        ?.getBoundingClientRect();
      const navVisible = Boolean(nav && getComputedStyle(nav).display !== "none");
      const discoverVisible = Boolean(discover && discover.width > 0 && discover.height > 0);
      let overlap = false;
      if (logo && discover && discoverVisible) {
        overlap = !(
          logo.right <= discover.left + 0.5
          || discover.right <= logo.left + 0.5
          || logo.bottom <= discover.top
          || discover.bottom <= logo.top
        );
      }
      return {
        overflow: doc.scrollWidth - doc.clientWidth,
        navVisible,
        discoverVisible,
        menuVisible: Boolean(menu && getComputedStyle(menu).display !== "none"),
        overlap,
        logoWidth: logo ? logo.width : 0,
      };
    });

    expect(metrics.overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
    if (width >= 1024) {
      expect(metrics.navVisible, `desktop nav at ${width}px`).toBe(true);
      expect(metrics.discoverVisible, `Discover at ${width}px`).toBe(true);
      expect(metrics.menuVisible, `hamburger at ${width}px`).toBe(false);
      expect(metrics.overlap, `logo overlaps Discover at ${width}px`).toBe(false);
      expect(metrics.logoWidth, `logo collapsed at ${width}px`).toBeGreaterThan(120);
    } else {
      expect(metrics.menuVisible, `compact menu at ${width}px`).toBe(true);
      expect(metrics.navVisible, `desktop nav at ${width}px`).toBe(false);
    }
  }

  await page.setViewportSize({ width: 700, height: 800 });
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const mobile = page.getByRole("navigation", { name: "Mobile" });
  await expect(mobile.getByRole("link", { name: "Discover" })).toBeVisible();
  await expect(mobile.getByRole("button", { name: "PlayStation" })).toBeVisible();
  expect(await pageOverflow(page)).toBeLessThanOrEqual(1);
});

for (const theme of ["light", "dark"]) {
  test(`wishlist prices compare in two columns (${theme})`, async ({ page }) => {
    await seedWishlistedCyberpunk(page, theme);
    await mockStorePriceRequests(page, WISHLIST_STORE_OFFERS);
    await page.setViewportSize({ width: theme === "light" ? 390 : 420, height: 900 });
    await page.goto("/vault?status=wishlist");
    await expect(page.locator("html")).toHaveClass(new RegExp(`\\b${theme}\\b`));

    const prices = page.getByRole("list", { name: "Cyberpunk 2077 store prices" });
    await expect(prices).toBeVisible();
    await expect(prices.getByRole("listitem")).toHaveCount(5);
    const lowest = prices.getByRole("link", { name: /Lowest current price/ });
    await expect(lowest).toBeVisible();
    await expect(lowest.getByText("Lowest", { exact: true })).toBeVisible();
    await expect(lowest.locator(".tabular-nums")).toHaveText(/49,99/);
    await expect(prices.getByText(/Lowest recorded/)).toHaveCount(4);
    await expect(prices.getByText("Price unavailable")).toBeVisible();

    const boxes = await prices.getByRole("listitem").evaluateAll((items) =>
      items.slice(0, 2).map((item) => {
        const box = item.getBoundingClientRect();
        return { x: box.x, y: box.y, width: box.width };
      }),
    );
    expect(Math.abs(boxes[0].y - boxes[1].y), "prices share a row").toBeLessThan(8);
    expect(boxes[1].x, "second price sits to the right").toBeGreaterThan(boxes[0].x + boxes[0].width * 0.5);

    const cover = await page.locator('[data-card-id="1877"]').boundingBox();
    const listBox = await prices.boundingBox();
    expect(cover).toBeTruthy();
    expect(listBox).toBeTruthy();
    expect(listBox.width).toBeGreaterThan(cover.width + 24);

    const priceColor = await lowest.locator(".tabular-nums").evaluate((element) => getComputedStyle(element).color);
    const background = await page.locator("body").evaluate((element) => getComputedStyle(element).backgroundColor);
    expect(priceColor).not.toBe(background);
    if (theme === "light") expect(priceColor).toBe("rgb(24, 24, 27)");
    if (theme === "dark") expect(priceColor).toBe("rgb(244, 244, 245)");
    expect(await pageOverflow(page)).toBeLessThanOrEqual(1);
  });
}

test("wishlist prices mark every store tied for lowest without overflow", async ({ page }) => {
  await seedWishlistedCyberpunk(page, "light");
  await mockStorePriceRequests(page, TIED_LOWEST_STORE_OFFERS);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/vault?status=wishlist");

  const prices = page.getByRole("list", { name: "Cyberpunk 2077 store prices" });
  await expect(prices).toBeVisible();
  await expect(prices.getByRole("listitem")).toHaveCount(5);
  const lowest = prices.getByRole("link", { name: /Lowest current price/ });
  await expect(lowest).toHaveCount(2);
  await expect(lowest.nth(0)).toBeVisible();
  await expect(lowest.nth(1)).toBeVisible();
  await expect(lowest.getByText("Lowest", { exact: true })).toHaveCount(2);
  await expect(lowest.nth(0).locator(".tabular-nums").first()).toHaveText(/17,99/);
  await expect(lowest.nth(1).locator(".tabular-nums").first()).toHaveText(/17,99/);
  expect(await pageOverflow(page)).toBeLessThanOrEqual(1);
});
