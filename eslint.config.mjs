import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import gamevault from "./eslint/no-hand-rolled-page-shell.mjs";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  {
    plugins: { gamevault },
    rules: {
      "gamevault/no-hand-rolled-page-shell": "error",
    },
  },
  {
    files: ["test/**", "e2e/**"],
    rules: {
      "gamevault/no-hand-rolled-page-shell": "off",
    },
  },
]);

export default eslintConfig;
