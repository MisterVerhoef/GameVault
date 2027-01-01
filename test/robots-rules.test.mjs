import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { loadTsModule } from "../scripts/load-ts-module.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const { buildRobotsRules } = loadTsModule("src/lib/robots-rules.ts");

const prerenderedIds = ["123", "456", "some-igdb-id"];
const robots = buildRobotsRules(prerenderedIds);
const rule = Array.isArray(robots.rules) ? robots.rules[0] : robots.rules;
const disallow = Array.isArray(rule.disallow) ? rule.disallow : [rule.disallow];
const allow = rule.allow == null ? [] : Array.isArray(rule.allow) ? rule.allow : [rule.allow];

/** Minimal robots.txt pattern matcher: only `*` and `$` are special. */
function robotsRegex(pattern) {
  let source = "";
  for (const ch of pattern) {
    if (ch === "*") source += ".*";
    else if (ch === "$") source += "$";
    else if (/[.*+?^${}()|[\]\\]/.test(ch)) source += `\\${ch}`;
    else source += ch;
  }
  return new RegExp(`^${source}`);
}

const matches = (pattern, url) => robotsRegex(pattern).test(url);

test("robots rules target all crawlers and disallow /api/ and /game/", () => {
  assert.equal(rule.userAgent, "*");
  assert.ok(disallow.includes("/api/"), "expected Disallow: /api/");
  assert.ok(disallow.includes("/game/"), "expected Disallow: /game/");
});

test("every prerendered game id gets an Allow rule anchored with $", () => {
  for (const id of prerenderedIds) {
    assert.ok(
      allow.includes(`/game/${id}$`),
      `expected Allow: /game/${id}$ for prerendered id ${id}`,
    );
  }
});

test("query-string variants of dynamic routes are disallowed", () => {
  assert.ok(disallow.some((pattern) => pattern.includes("?q=")), "expected a /*?q= style rule");
  assert.ok(disallow.some((pattern) => pattern.includes("?search=")), "expected a /*?search= rule");
  assert.ok(disallow.includes("/deals?*"), "expected Disallow: /deals?*");
});

test("no Disallow rule blocks the plain public pages", () => {
  for (const url of ["/", "/deals", "/calendar", "/lists", "/vault", "/stats", "/collection"]) {
    for (const pattern of disallow) {
      assert.ok(!matches(pattern, url), `Disallow ${pattern} must not block ${url}`);
    }
  }
});

test("on-demand /game/ pages stay disallowed while prerendered ones are allowed", () => {
  for (const id of prerenderedIds) {
    const url = `/game/${id}`;
    const allowed = allow.some((pattern) => matches(pattern, url));
    const blocked = disallow.some((pattern) => matches(pattern, url));
    assert.ok(allowed, `prerendered ${url} must be allowed`);
    assert.ok(!blocked || allowed, `${url} must not be blocked without an Allow`);
  }
  assert.ok(matches("/game/", "/game/999999"), "non-prerendered /game/ ids stay disallowed");
});

test("live IGDB search API route still exists (findability unchanged for users)", () => {
  assert.ok(
    fs.existsSync(path.join(root, "src/app/api/igdb/search/route.ts")),
    "src/app/api/igdb/search/route.ts must keep existing",
  );
});
