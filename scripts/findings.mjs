// Asks the findings (docs/en/findings.md) what is still to be done: each
// finding whose status says it is open, or every finding with --all, by its
// section, its id, its date and its first sentence, then its status. Words
// given narrow the list to the findings whose text holds every one of them,
// letter case aside, so that a study of the compiler's size finds F231 with
// `node scripts/findings.mjs compiler size` (the owner, 2026-12-02: a cost
// accepted is kept so that it can be asked for when the language is optimized).
// No dependencies: runs on a bare Node install.
//
// Usage: node scripts/findings.mjs [--all] [--fr] [word ...]

import { readFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const all = args.includes("--all");
const fr = args.includes("--fr");
const words = args.filter((a) => !a.startsWith("--")).map((w) => w.toLowerCase());
const page = readFileSync(
  join(import.meta.dirname, "..", "docs", fr ? "fr" : "en", "findings.md"),
  "utf8",
);

/** @typedef {{ section: string, id: string, found: string, finding: string, evidence: string, status: string }} Finding */
/** @type {Finding[]} */
const findings = [];
let section = "";
for (const line of page.split("\n")) {
  if (line.startsWith("## ")) section = line.slice(3).trim();
  const cells = line.split(" | ").map((c) => c.replace(/^\|\s*|\s*\|$/g, "").trim());
  const [id, found, finding, evidence, status] = cells;
  if (cells.length < 5 || !id || !/^[FM]\d{3}$/.test(id)) continue;
  findings.push({
    section,
    id,
    found: found ?? "",
    finding: finding ?? "",
    evidence: evidence ?? "",
    status: status ?? "",
  });
}
if (findings.length === 0) throw new Error("no finding read: has the page's table changed?");

// A status that opens with "Open", or a part said to stay open ("still open",
// "A1's copies of the notes stay open"): an entry partly done is open.
const open = fr
  ? /^ouvert|(toujours|encore|reste|restent) ouverte?s?/i
  : /^open|(still|stays?|remains?) open/i;
const chosen = findings.filter(
  (f) =>
    (all || open.test(f.status)) &&
    words.every((w) => `${f.id} ${f.finding} ${f.evidence} ${f.status}`.toLowerCase().includes(w)),
);
/** @param {string} text */
const first = (text) => (/^.*?[.:;](\s|$)/.exec(text)?.[0] ?? text).trim();
for (const f of chosen) {
  console.log(`${f.id} (${f.found}, ${f.section}): ${first(f.finding)}`);
  console.log(`  ${f.status}`);
}
console.log(
  `${String(chosen.length)} of ${String(findings.length)} findings${all ? "" : ", open"}${words.length > 0 ? `, holding ${words.join(", ")}` : ""}.`,
);
