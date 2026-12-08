import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTsModule } from "./load-ts-module.mjs";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const outPath = join(root, "public/catalog/playstation-deals-snapshot.json");
const fromFixture = process.argv.includes("--from-fixture");

const parsedMin = Number.parseInt(process.env.PS_DEALS_MIN ?? "", 10);
/** Minimum live deals required before the snapshot may be overwritten (env PS_DEALS_MIN for tests). */
const MIN_LIVE_DEALS = Number.isNaN(parsedMin) ? 100 : parsedMin;

const { assertCategoryGridRetrieve } = loadTsModule("src/data/playstation-deals-schema.ts");
const { playStationDealsFromCategoryGrid } = loadTsModule("src/data/playstation-deals-normalize.ts");
const { buildPlayStationStoreIdGameIndex } = loadTsModule("src/data/playstation-deals-match.ts");
const { fetchPlayStationDealsLive } = loadTsModule("src/data/playstation-deals-fetch.ts");

function writeSnapshotAtomically(deals, generatedAt) {
  const file = {
    schemaVersion: 1,
    region: "NL",
    generatedAt,
    deals,
  };
  const tmpPath = `${outPath}.${process.pid}.tmp`;
  writeFileSync(tmpPath, `${JSON.stringify(file)}\n`, "utf8");
  renameSync(tmpPath, outPath);
}

async function main() {
  if (fromFixture) {
    console.warn(
      "WARNING: --from-fixture writes the static test fixture, NOT a real refresh from the live PlayStation Store. Use it for local development only.",
    );
    const page = JSON.parse(
      readFileSync(join(root, "test/fixtures/playstation-category-grid-page1.json"), "utf8"),
    );
    const grid = assertCategoryGridRetrieve(page);
    const deals = playStationDealsFromCategoryGrid(grid, buildPlayStationStoreIdGameIndex());
    const generatedAt = "2026-11-18T06:30:00.000Z";
    writeSnapshotAtomically(deals, generatedAt);
    console.log(`Wrote ${deals.length} deals from fixture to ${outPath}`);
    return;
  }

  const payload = await fetchPlayStationDealsLive();
  if (!Array.isArray(payload.deals)) {
    console.error(
      `Refusing to write snapshot: live payload.deals is not an array (got ${typeof payload.deals}). Existing file left untouched.`,
    );
    process.exitCode = 1;
    return;
  }
  if (payload.deals.length < MIN_LIVE_DEALS) {
    console.error(
      `Refusing to write snapshot: live fetch returned only ${payload.deals.length} deals (minimum ${MIN_LIVE_DEALS}). Existing file left untouched.`,
    );
    process.exitCode = 1;
    return;
  }
  const generatedAt = payload.lastUpdated ?? payload.updatedAt;
  writeSnapshotAtomically(payload.deals, generatedAt);
  console.log(`Wrote ${payload.deals.length} live deals to ${outPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
