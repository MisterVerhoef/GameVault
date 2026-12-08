import assert from "node:assert/strict";
import { test } from "node:test";
import { Linter } from "eslint";
import plugin from "../eslint/no-explicit-any-disable.mjs";

const linter = new Linter({ configType: "flat" });

const config = [
  {
    files: ["**/*.{ts,tsx,mjs}"],
    plugins: { gamevault: plugin },
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
    },
    rules: { "gamevault/no-explicit-any-disable": "error" },
  },
];

function lint(code, filename) {
  return linter.verify(code, config, { filename });
}

test("rejects the no-explicit-any disable added with the IGDB mappers", () => {
  const messages = lint(
    [
      "// eslint-disable-next-line @typescript-eslint/no-explicit-any",
      "export function mapIgdbApiRecord(record) {",
      "  return record;",
      "}",
    ].join("\n"),
    "src/lib/igdb/map-record.mjs",
  );
  assert.ok(messages.some((message) => message.messageId === "disabled"));
});

test("accepts a mapper that does not disable the any check", () => {
  const messages = lint(
    [
      "export function mapIgdbApiRecord(record) {",
      "  return record;",
      "}",
    ].join("\n"),
    "src/lib/igdb/map-record.mjs",
  );
  assert.deepEqual(
    messages.filter((message) => message.severity === 2),
    [],
  );
});
