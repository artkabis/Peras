// Writes the list of where Peras wins (src/wins.ts) into the READMEs and the
// site's "Why Peras" pages, between their markers, from the results files:
// the median of the passes, with the figure of November beside each.
// Usage: node examples/observatory/why.mts [--check]
//        --check: nothing written; fails if a list is not what the results say.
import { readFileSync, writeFileSync } from "node:fs";
import { dates, load, replaceBlock, table, type Lang } from "./src/wins.ts";

const root = new URL("../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");
const { now, then } = load(read);
const ran = dates(read);
export const TARGETS: [string, Lang, string][] = [
  ["README.md", "en", ""],
  ["README.fr.md", "fr", ""],
  ["docs/en/why.md", "en", "../../"],
  ["docs/fr/why.md", "fr", "../../"],
];
let stale = 0;
for (const [path, lang, base] of TARGETS) {
  const text = read(path);
  const next = replaceBlock(text, table(now, then, ran, lang, base));
  if (next === undefined) throw new Error(`${path}: no block between the why markers`);
  if (next === text) continue;
  if (process.argv.includes("--check")) {
    console.error(
      `${path}: its list is not what the results say; run node examples/observatory/why.mts`,
    );
    stale++;
  } else {
    writeFileSync(new URL(path, root), next);
    console.log(`wrote ${path}`);
  }
}
if (stale > 0) process.exit(1);
