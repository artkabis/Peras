// Asks the decisions (docs/en/decisions) without reading them: each one's
// number, title and status line, the verdict a decision states first. Words
// given narrow the list to the decisions whose title and status hold every
// one of them, letter case aside; with --body, to those whose whole text
// holds them. So `node scripts/decisions.mjs mcp` answers what decision 0057
// chose in one line instead of a page (the owner, 2026-12-07: find what the
// project knows in few tokens). No dependencies: runs on a bare Node install.
//
// Usage: node scripts/decisions.mjs [--body] [--fr] [--full] [word ...]

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const body = args.includes("--body");
const fr = args.includes("--fr");
const full = args.includes("--full");
const words = args.filter((a) => !a.startsWith("--")).map((w) => w.toLowerCase());
const dir = join(import.meta.dirname, "..", "docs", fr ? "fr" : "en", "decisions");
const files = readdirSync(dir)
  .filter((f) => /^\d{4}-.*\.md$/.test(f))
  .sort();
if (files.length === 0) throw new Error(`no decision read in ${dir}`);

const statusLine = fr ? /^_Statut\s*:/ : /^_Status:/;
let shown = 0;
for (const file of files) {
  const text = readFileSync(join(dir, file), "utf8");
  const lines = text.split("\n");
  const title = (lines[0] ?? "").replace(/^#\s*/, "");
  const status = (lines.find((l) => statusLine.test(l)) ?? "_no status line_")
    .replace(/^_|_$/g, "")
    .trim();
  const haystack = (body ? text : `${title} ${status}`).toLowerCase();
  if (!words.every((w) => haystack.includes(w))) continue;
  shown += 1;
  const said = full || status.length <= 320 ? status : `${status.slice(0, 317)}...`;
  console.log(`${title}\n  ${said}\n  docs/${fr ? "fr" : "en"}/decisions/${file}`);
}
console.log(
  `${String(shown)} of ${String(files.length)} decisions${words.length > 0 ? `, holding ${words.join(", ")}${body ? " in their text" : ""}` : ""}.`,
);
