import { test, expect } from "@playwright/test";

test("Xbox Series game page shows Play Anywhere row and names Xbox Cloud Gaming once", async ({ page }) => {
  await page.goto("/game/14593");
  const section = page.getByRole("region", { name: /Xbox Series X\|S features/i });
  await expect(section).toBeVisible();
  await expect(section.getByText("Xbox Play Anywhere")).toBeVisible();
  await expect(section.getByText("Xbox Cloud Gaming", { exact: true })).toHaveCount(0);
  await expect(page.locator("main").getByText("Xbox Cloud Gaming", { exact: true })).toHaveCount(1);
});

test("Forza Horizon 5 game page mentions Xbox Cloud Gaming exactly once in main", async ({ page }) => {
  await page.goto("/game/141503");
  const main = page.locator("main");
  await expect(main.getByText("Xbox Cloud Gaming", { exact: true })).toHaveCount(1);
  await expect(main.getByRole("link", { name: "Xbox Cloud Gaming", exact: true })).toBeVisible();
});

test("game page with Play Anywhere only still shows the Xbox Series features section", async ({ page }) => {
  await page.goto("/game/1877");
  const section = page.getByRole("region", { name: /Xbox Series X\|S features/i });
  await expect(section).toBeVisible();
  await expect(section.getByText("Xbox Play Anywhere")).toBeVisible();
});

test("browse cards show one cloud indicator: the Xbox Cloud pill, not the cloud streaming icon", async ({ page }) => {
  await page.goto("/?platform=Xbox&variant=Xbox%20Series&search=Forza+Horizon+5");
  const forza = page.getByRole("link", { name: /Forza Horizon 5/ }).first();
  await expect(forza).toBeVisible({ timeout: 20_000 });
  await expect(forza.getByText("Xbox Cloud", { exact: true })).toBeVisible();
  await expect(forza.getByLabel(/Cloud streaming available/i)).toHaveCount(0);
});

test("IGDB-only Xbox Series page resolves Play Anywhere from mocked Display Catalog", async ({ page }) => {
  await page.goto("/game/999999002");
  const section = page.getByRole("region", { name: /Xbox Series X\|S features/i });
  await expect(section).toBeVisible();
  await expect(section.getByText("Xbox Play Anywhere")).toBeVisible();
});

test("rail card Play Anywhere pill shows visible Anywhere text without ellipsis at 200% zoom", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto("/?platform=Xbox&variant=Xbox%20Series");
  await page.evaluate(() => {
    document.documentElement.style.zoom = "2";
  });
  const pill = page.locator("button[data-roving-card]").getByLabel("Xbox Play Anywhere, supported").first();
  await expect(pill).toBeVisible();
  await expect(pill).toContainText("Anywhere");
  await expect(pill).not.toContainText("…");
});

test("search card Play Anywhere pill has visible Anywhere text and the link name includes Xbox Play Anywhere", async ({ page }) => {
  await page.goto("/?platform=Xbox&variant=Xbox%20Series&search=Forza+Horizon+5");
  const card = page.getByRole("link", { name: /Forza Horizon 5, Xbox Play Anywhere/i }).first();
  await expect(card).toBeVisible({ timeout: 20_000 });
  await expect(card).toHaveAccessibleName(/Xbox Play Anywhere/);
  const pill = card.getByTestId("xbox-play-anywhere-pill");
  await expect(pill).toBeVisible();
  await expect(pill).toContainText("Anywhere");
  await expect(pill).not.toContainText("…");
});