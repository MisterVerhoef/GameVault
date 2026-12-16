import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { loadTsModule } from "../scripts/load-ts-module.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = path.join(root, "src/app");

function listFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(full));
    else files.push(full);
  }
  return files;
}

const ROUTE_FILE = /^route\.(.+)$/;

test("routes under src/app/api/e2e use the e2e-only extension route.e2e.ts", () => {
  const e2eApiDir = path.join(appDir, "api/e2e");
  if (!fs.existsSync(e2eApiDir)) return;
  for (const file of listFiles(e2eApiDir)) {
    const match = ROUTE_FILE.exec(path.basename(file));
    if (!match) continue;
    assert.equal(
      match[1],
      "e2e.ts",
      `${path.relative(root, file)} is an e2e-only route and must be named route.e2e.ts so production builds leave it out`,
    );
  }
});

test("every route.e2e.* file lives under src/app/api/e2e", () => {
  for (const file of listFiles(appDir)) {
    const match = ROUTE_FILE.exec(path.basename(file));
    if (match && match[1].startsWith("e2e.")) {
      assert.ok(
        file.startsWith(path.join(appDir, "api/e2e") + path.sep),
        `${path.relative(root, file)} uses the e2e-only extension outside src/app/api/e2e`,
      );
    }
  }
});

async function pageExtensionsFor(env) {
  const saved = { NODE_ENV: process.env.NODE_ENV, FLAG: process.env.GAMEVAULT_INCLUDE_E2E_ROUTES };
  try {
    process.env.NODE_ENV = env.NODE_ENV;
    if (env.GAMEVAULT_INCLUDE_E2E_ROUTES === undefined) delete process.env.GAMEVAULT_INCLUDE_E2E_ROUTES;
    else process.env.GAMEVAULT_INCLUDE_E2E_ROUTES = env.GAMEVAULT_INCLUDE_E2E_ROUTES;
    const loaded = loadTsModule("next.config.ts");
    const config = loaded.default ?? loaded;
    return config.pageExtensions ?? ["tsx", "ts", "jsx", "js"];
  } finally {
    process.env.NODE_ENV = saved.NODE_ENV;
    if (saved.FLAG === undefined) delete process.env.GAMEVAULT_INCLUDE_E2E_ROUTES;
    else process.env.GAMEVAULT_INCLUDE_E2E_ROUTES = saved.FLAG;
  }
}

test("production builds do not register the e2e page extension", async () => {
  const extensions = await pageExtensionsFor({ NODE_ENV: "production" });
  assert.ok(!extensions.includes("e2e.ts"), `production pageExtensions include e2e.ts: ${extensions.join(", ")}`);
});

test("e2e builds and next dev register the e2e page extension", async () => {
  const e2eBuild = await pageExtensionsFor({ NODE_ENV: "production", GAMEVAULT_INCLUDE_E2E_ROUTES: "1" });
  assert.ok(e2eBuild.includes("e2e.ts"), "e2e build must include e2e.ts");
  const dev = await pageExtensionsFor({ NODE_ENV: "development" });
  assert.ok(dev.includes("e2e.ts"), "next dev must include e2e.ts");
});

test("the e2e workflow builds with the e2e-only routes enabled", () => {
  const workflow = fs.readFileSync(path.join(root, ".github/workflows/e2e.yml"), "utf8");
  assert.match(workflow, /GAMEVAULT_INCLUDE_E2E_ROUTES:\s*["']?1["']?/);
});
