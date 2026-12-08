import assert from "node:assert/strict";
import { test } from "node:test";
import { Linter } from "eslint";
import plugin from "../eslint/no-pasted-igdb-game-type.mjs";

const linter = new Linter({ configType: "flat" });

const config = [
  {
    files: ["**/*.{ts,tsx,mjs}"],
    plugins: { gamevault: plugin },
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
    },
    rules: { "gamevault/no-pasted-igdb-game-type": "error" },
  },
];

function lint(code, filename) {
  return linter.verify(code, config, { filename });
}

test("rejects the games category filter that emptied live search before #108", () => {
  const messages = lint(
    'const body = ["where category = (0,8,9,10,11) & version_parent = null;"].join(" ");',
    "src/lib/igdb/client.ts",
  );
  assert.ok(messages.some((message) => message.messageId === "deprecatedCategory"));
});

test("rejects the publisher game_type id list pasted in #118", () => {
  const messages = lint(
    "const body = `where (game_type != (3,5,6,7,11,12,14) | game_type = null);`;",
    "src/lib/igdb/client.ts",
  );
  assert.ok(messages.some((message) => message.messageId === "pastedIds"));
});

test("allows the spaced id array the clause is built from", () => {
  const messages = lint(
    "export const ids = [3, 5, 6, 7, 11, 12, 14];",
    "src/lib/igdb/search-hit-types.ts",
  );
  assert.deepEqual(
    messages.filter((message) => message.severity === 2),
    [],
  );
});

test("does not treat a non-IGDB category field as the removed games filter", () => {
  const messages = lint('const note = "category = website";', "src/data/websites.ts");
  assert.deepEqual(
    messages.filter((message) => message.severity === 2),
    [],
  );
});
