// The public figures and their age (decision 0054, C1 and C3; finding M110).
// Every page of results the READMEs and the site's pages link must have the
// record of its run beside it, a JSON with its date, its commit, its machine
// and its rounds; a page written before that rule is an exception, listed here
// with its day, and leaves the list when its benchmark is run again.
// Usage: node scripts/check-claims.mjs [--late]
//        --late: also fails when a page that says what Peras gives today is
//        over 30 days old, and names it: the weekly job runs it.
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

const DAYS = 30;
const root = join(import.meta.dirname, "..");
const PAGES = [
  "README.md",
  "README.fr.md",
  "docs/en/why.md",
  "docs/fr/why.md",
  "docs/en/garden.md",
  "docs/fr/garden.md",
];

/**
 * What a decision measured to choose between options: its record, not a claim
 * on Peras today. Its day is part of what it says.
 * @type {Record<string, string>}
 */
const RECORDS = {
  "bench/arena/RESULTS.md": "2026-11-24",
  "bench/arena/LONG.md": "2026-11-30",
  "bench/putback/RESULTS.md": "2026-11-30",
};

/** The JSON of a page's run. @param {string} page */
const recordOf = (page) =>
  join(
    dirname(page),
    basename(page, ".md") === "RESULTS"
      ? "results.json"
      : `${basename(page, ".md").toLowerCase()}.json`,
  );

/** The pages of results, by the pages that link them. @type {Map<string, string[]>} */
const linked = new Map();
for (const page of PAGES) {
  const text = readFileSync(join(root, page), "utf8");
  for (const [, target] of text.matchAll(/\]\(([^)#\s]*bench\/[^)#\s]*\.md)/g)) {
    const path = join(dirname(page), target ?? "");
    if (path === "bench/README.md" || path === "bench/README.fr.md") continue;
    linked.set(path, [...(linked.get(path) ?? []), page]);
  }
}

/** @type {string[]} */
const wrong = [];
/** @type {{ page: string, day: string, age: number }[]} */
const claims = [];
for (const page of [...linked.keys()].sort()) {
  const record = RECORDS[page];
  if (record !== undefined) {
    console.log(`${record}  ${page}: a decision's record`);
    continue;
  }
  const file = join(root, recordOf(page));
  if (!existsSync(file)) {
    wrong.push(`${page}: no ${recordOf(page)} beside it`);
    continue;
  }
  /** @type {unknown} */
  const parsed = JSON.parse(readFileSync(file, "utf8"));
  const run = /** @type {Record<string, unknown>} */ (parsed);
  const missing = ["date", "commit", "rounds"].filter((k) => run[k] === undefined);
  const machine = run.machine ?? run.environment;
  if (machine === undefined) missing.push("machine");
  // The stream's record names its rounds in its design.
  if (run.design !== undefined) missing.splice(missing.indexOf("rounds"), 1);
  if (missing.length > 0) {
    wrong.push(`${recordOf(page)}: no ${missing.join(", ")}`);
    continue;
  }
  const day = String(run.date).slice(0, 10);
  const age = Math.floor((Date.now() - Date.parse(day)) / 86_400_000);
  claims.push({ page, day, age });
  console.log(`${day}  ${page}: ${String(age)} days, commit ${String(run.commit).slice(0, 7)}`);
}
for (const w of wrong) console.error(w);
const late = claims.filter((c) => c.age > DAYS);
if (late.length > 0) {
  const say = process.argv.includes("--late") ? console.error : console.log;
  say(`${String(late.length)} pages over ${String(DAYS)} days old: run their scripts again`);
}
if (wrong.length > 0 || (late.length > 0 && process.argv.includes("--late"))) process.exit(1);
console.log(`${String(claims.length)} pages of results, each with the record of its run`);
