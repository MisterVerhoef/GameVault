import assert from "node:assert/strict";
import { test } from "node:test";
import { Linter } from "eslint";
import plugin from "../eslint/no-hand-rolled-page-shell.mjs";

const linter = new Linter({ configType: "flat" });

const config = [
  {
    files: ["**/*.tsx"],
    plugins: { gamevault: plugin },
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: { "gamevault/no-hand-rolled-page-shell": "error" },
  },
];

function lint(code) {
  return linter.verify(code, config, { filename: "page.tsx" });
}

test("rejects the page shell copied back in #118 after gv-layout-01", () => {
  const messages = lint(`
    export function PublisherBar() {
      return <div className="mx-auto flex h-14 max-w-[1920px] items-center gap-4 px-4 sm:px-6 lg:px-8" />;
    }
  `);
  assert.ok(messages.some((message) => message.messageId === "copiedWidth"));
  assert.ok(messages.some((message) => message.messageId === "copiedInset"));
});

test("rejects the hero max-width that #116 stacked on gv-layout-container", () => {
  const messages = lint(`
    export function Hero() {
      return (
        <div className="gv-layout-container relative grid min-[1921px]:mx-auto min-[1921px]:max-w-[1680px] min-[1921px]:gap-6" />
      );
    }
  `);
  assert.ok(messages.some((message) => message.messageId === "secondMaxWidth"));
});

test("rejects the publisher games grid that stops after the 24px inset", () => {
  const messages = lint(`
    export function Wall() {
      return (
        <div className="grid grid-cols-2 gap-3 px-4 sm:grid-cols-3 sm:px-6 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8" />
      );
    }
  `);
  assert.ok(messages.some((message) => message.messageId === "partialInset"));
  assert.equal(
    messages.some((message) => message.messageId === "copiedInset"),
    false,
  );
});

test("accepts a publisher games grid inside the shared page shell", () => {
  const messages = lint(`
    export function Wall() {
      return (
        <div className="gv-layout-container grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8" />
      );
    }
  `);
  assert.deepEqual(messages, []);
});

test("accepts the shared page shell", () => {
  const messages = lint(`
    export function Bar() {
      return <div className="gv-layout-container flex h-14 items-center gap-4" />;
    }
  `);
  assert.deepEqual(messages, []);
});
