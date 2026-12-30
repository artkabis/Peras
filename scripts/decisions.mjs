// Asks the decisions (docs/en/decisions) without reading them: each one's
// number, title and status line, the verdict a decision states first. Words
// given narrow the list to the decisions whose title and status hold every
// one of them, letter case aside; with --body, to those whose whole text
// holds them. So `node scripts/decisions.mjs mcp` answers what decision 0057
// chose in one line instead of a page (the owner, 2026-12-07: find what the
// project knows in few tokens). A decision that leaves something to do opens
// its status by **open** (**ouverte** in French): --open lists those alone,
// and --check fails on a page without a status, on one that says "To come"
// and is not open, and on two languages that disagree (finding M130). No
// dependencies: runs on a bare Node install.
//
// Usage: node scripts/decisions.mjs [--open] [--body] [--fr] [--full] [word ...]
//        node scripts/decisions.mjs --check

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const body = args.includes("--body");
const fr = args.includes("--fr");
const full = args.includes("--full");
const openOnly = args.includes("--open");
const words = args.filter((a) => !a.startsWith("--")).map((w) => w.toLowerCase());
/** @param {string} lang */
const folder = (lang) => join(import.meta.dirname, "..", "docs", lang, "decisions");
const dir = folder(fr ? "fr" : "en");
const files = readdirSync(dir)
  .filter((f) => /^\d{4}-.*\.md$/.test(f))
  .sort();
if (files.length === 0) throw new Error(`no decision read in ${dir}`);

const statusLine = /^_Statu[st]\s*:/;
const isOpen = /^_Statu[st]\s*:\s*\*\*(open|ouverte)\*\*/;

if (args.includes("--check")) {
  /** @type {string[]} */
  const problems = [];
  /** @type {string[]} */
  const open = [];
  for (const file of files) {
    const states = ["en", "fr"].map((lang) => {
      const text = readFileSync(join(folder(lang), file), "utf8");
      const status = text.split("\n").find((l) => statusLine.test(l));
      if (status === undefined) problems.push(`docs/${lang}/decisions/${file}: no status line`);
      const state = isOpen.test(status ?? "");
      if (/^_(To come|À venir)/m.test(text) && !state)
        problems.push(`docs/${lang}/decisions/${file}: something is to come, and it is not open`);
      return state;
    });
    if (states[0] !== states[1]) problems.push(`${file}: open in one language alone`);
    if (states[0]) open.push(file.slice(0, 4));
  }
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log(
    `decisions: ${String(files.length)}, each with its status, ${String(open.length)} open: ${open.join(", ")}.`,
  );
  process.exit(0);
}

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
  if (openOnly && !isOpen.test(`_${status}`)) continue;
  shown += 1;
  const said = full || status.length <= 320 ? status : `${status.slice(0, 317)}...`;
  console.log(`${title}\n  ${said}\n  docs/${fr ? "fr" : "en"}/decisions/${file}`);
}
console.log(
  `${String(shown)} of ${String(files.length)} decisions${openOnly ? ", open" : ""}${words.length > 0 ? `, holding ${words.join(", ")}${body ? " in their text" : ""}` : ""}.`,
);
