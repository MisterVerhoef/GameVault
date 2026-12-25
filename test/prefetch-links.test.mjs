import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function listTsxFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listTsxFiles(full));
    else if (entry.name.endsWith(".tsx")) files.push(full);
  }
  return files;
}

/** Extract every <Link ...> opening tag, tolerating multi-line attributes. */
function linkOpeningTags(source) {
  const tags = [];
  let index = source.indexOf("<Link");
  while (index !== -1) {
    const next = source[index + 5];
    if (next === undefined || /[\s/>]/.test(next)) {
      let depth = 0;
      let quote = null;
      let end = index + 5;
      for (; end < source.length; end++) {
        const ch = source[end];
        if (quote) {
          if (ch === quote && source[end - 1] !== "\\") quote = null;
          continue;
        }
        if (ch === '"' || ch === "'" || ch === "`") quote = ch;
        else if (ch === "{" || ch === "(" || ch === "[") depth++;
        else if (ch === "}" || ch === ")" || ch === "]") depth--;
        else if (ch === ">" && depth === 0) break;
      }
      tags.push({ tag: source.slice(index, end + 1), index });
      index = source.indexOf("<Link", end);
    } else {
      index = source.indexOf("<Link", index + 5);
    }
  }
  return tags;
}

test("every <Link> to /game/... opts out of prefetching", () => {
  const offenders = [];
  for (const file of listTsxFiles(path.join(root, "src"))) {
    const source = fs.readFileSync(file, "utf8");
    for (const { tag, index } of linkOpeningTags(source)) {
      if (!tag.includes("/game/")) continue;
      if (tag.includes("prefetch={false}")) continue;
      const line = source.slice(0, index).split("\n").length;
      offenders.push(`${path.relative(root, file)}:${line}`);
    }
  }
  assert.deepEqual(offenders, [], `game links without prefetch={false}: ${offenders.join(", ")}`);
});
