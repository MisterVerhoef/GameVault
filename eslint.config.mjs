import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import gamevaultIgdb from "./eslint/no-pasted-igdb-game-type.mjs";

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
    plugins: { gamevault: gamevaultIgdb },
    rules: {
      "gamevault/no-pasted-igdb-game-type": "error",
    },
  },
  {
    files: ["test/**", "e2e/**"],
    rules: {
      "gamevault/no-pasted-igdb-game-type": "off",
    },
  },
]);

export default eslintConfig;
