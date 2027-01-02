import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { loadTsModule } from "../scripts/load-ts-module.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadTsx(relativePath) {
  const sourcePath = path.join(root, relativePath);
  const compiled = ts.transpileModule(fs.readFileSync(sourcePath, "utf8"), {
    compilerOptions: {
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const loaded = new Module(sourcePath);
  loaded.filename = sourcePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(sourcePath));
  const previous = Module._resolveFilename;
  Module._resolveFilename = function (request, ...rest) {
    if (typeof request === "string" && request.startsWith("@/")) {
      request = path.join(root, "src", request.slice(2));
    }
    return previous.call(this, request, ...rest);
  };
  try {
    loaded._compile(compiled, sourcePath);
  } finally {
    Module._resolveFilename = previous;
  }
  return loaded.exports;
}

const { screenshotSources } = loadTsModule("src/data/screenshot-srcset.ts");
const { default: ScreenshotImage } = loadTsx("src/components/ScreenshotImage.tsx");

const HUGE = "https://images.igdb.com/igdb/image/upload/t_screenshot_huge/sc1a2b3.jpg";
const MED = "https://images.igdb.com/igdb/image/upload/t_screenshot_med/sc1a2b3.jpg";
const BIG = "https://images.igdb.com/igdb/image/upload/t_screenshot_big/sc1a2b3.jpg";
const SIZES = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw";

test("screenshotSources builds med/big/huge srcSet with t_screenshot_big fallback", () => {
  assert.deepEqual(screenshotSources(HUGE), {
    src: BIG,
    srcSet: `${MED} 555w, ${BIG} 940w, ${HUGE} 1280w`,
  });
});

test("screenshotSources ignores non-IGDB and other IGDB size URLs", () => {
  assert.equal(screenshotSources("https://example.com/store/screenshot.jpg"), undefined);
  assert.equal(
    screenshotSources("https://images.igdb.com/igdb/image/upload/t_screenshot_big/sc1a2b3.jpg"),
    undefined,
  );
  assert.equal(
    screenshotSources("https://images.igdb.com/igdb/image/upload/t_cover_big/co1a2b3.jpg"),
    undefined,
  );
  assert.equal(screenshotSources(`${HUGE}?x=1`), undefined);
});

test("ScreenshotImage renders responsive img for IGDB huge screenshots", () => {
  const html = renderToStaticMarkup(
    React.createElement(ScreenshotImage, {
      src: HUGE,
      alt: "Game screenshot",
      className: "object-cover",
      sizes: SIZES,
    }),
  );
  assert.match(html, /^<img/);
  assert.ok(html.includes(`src="${BIG}"`));
  assert.ok(html.includes(`srcSet="${MED} 555w, ${BIG} 940w, ${HUGE} 1280w"`));
  assert.ok(html.includes(`sizes="${SIZES}"`));
  assert.ok(html.includes('alt="Game screenshot"'));
  assert.ok(html.includes('loading="lazy"'));
  assert.ok(html.includes('decoding="async"'));
  assert.ok(html.includes('class="object-cover"'));
  assert.ok(html.includes("position:absolute"));
  assert.ok(html.includes("height:100%"));
  assert.ok(html.includes("width:100%"));
});

test("ScreenshotImage keeps other URLs unchanged with no srcSet", () => {
  const url = "https://example.com/store/screenshot.jpg";
  const html = renderToStaticMarkup(
    React.createElement(ScreenshotImage, {
      src: url,
      alt: "Store screenshot",
      className: "object-cover",
      sizes: SIZES,
    }),
  );
  assert.ok(html.includes(`src="${url}"`));
  assert.ok(!html.includes("srcSet"));
  assert.ok(!html.includes("sizes="));
  assert.ok(html.includes('alt="Store screenshot"'));
  assert.ok(html.includes('loading="lazy"'));
  assert.ok(html.includes('decoding="async"'));
});
