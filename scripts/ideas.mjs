// Asks the ideas (docs/en/ideas.md): what the owner proposed, or a conversation
// reached, that Peras does not do yet. By default the ideas still alive, open,
// waiting for the owner or planned, by their section, id, date and first
// sentence, then their state; --all every one; words narrow to the ideas whose
// text holds each of them, letter case aside. With --check it reads both
// languages and fails when an id repeats, a state opens with no known word, or
// the two pages disagree on an idea's id or state (run by `pnpm run check`),
// or when either page speaks of money: funding stays out of this public
// repository (the owner, 2026-12-07), so the words below fail the check.
// The owner, 2026-12-07: ideas said in a conversation must not be lost when its
// context is summarized. No dependencies: runs on a bare Node install.
//
// Usage: node scripts/ideas.mjs [--all] [--fr] [--check] [word ...]

import { readFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const all = args.includes("--all");
const fr = args.includes("--fr");
const check = args.includes("--check");
const words = args.filter((a) => !a.startsWith("--")).map((w) => w.toLowerCase());

/** @typedef {{ section: string, id: string, said: string, idea: string, from: string, state: string }} Idea */

/**
 * The ideas of one language's page.
 * @param {"en" | "fr"} lang
 * @returns {Idea[]}
 */
function read(lang) {
  const page = readFileSync(join(import.meta.dirname, "..", "docs", lang, "ideas.md"), "utf8");
  /** @type {Idea[]} */
  const ideas = [];
  let section = "";
  for (const line of page.split("\n")) {
    if (line.startsWith("## ")) section = line.slice(3).trim();
    const cells = line.split(" | ").map((c) => c.replace(/^\|\s*|\s*\|$/g, "").trim());
    const [id, said, idea, from, state] = cells;
    if (cells.length < 5 || id === undefined || !/^I\d{3}$/.test(id)) continue;
    ideas.push({
      section,
      id,
      said: said ?? "",
      idea: idea ?? "",
      from: from ?? "",
      state: state ?? "",
    });
  }
  if (ideas.length === 0) throw new Error(`no idea read in docs/${lang}/ideas.md`);
  return ideas;
}

const kinds = {
  en: [
    ["open", /^Open\b/],
    ["waiting", /^Waiting\b/],
    ["planned", /^Planned\b/],
    ["done", /^Done\b/],
    ["dropped", /^Dropped\b/],
  ],
  fr: [
    ["open", /^Ouverte\b/],
    ["waiting", /^En attente\b/],
    ["planned", /^Prévue\b/],
    ["done", /^Faite\b/],
    ["dropped", /^Abandonnée\b/],
  ],
};
/** @param {Idea} i @param {"en" | "fr"} lang */
const kind = (i, lang) =>
  kinds[lang].find(([, re]) => /** @type {RegExp} */ (re).test(i.state))?.[0];
/** @param {Idea} i @param {"en" | "fr"} lang */
const alive = (i, lang) => {
  const k = kind(i, lang);
  return (
    k === "open" ||
    k === "waiting" ||
    k === "planned" ||
    (lang === "en" ? /\bopen for\b/i : /\bouverte pour\b/i).test(i.state)
  );
};

// Words of money, in English and French. Generic on purpose: naming a programme
// here would itself write it into the public repository.
const money = [
  /\bfund(s|ed|ing|raising)?\b/i,
  /\bgrants?\b/i,
  /\bsubsid/i,
  /\bsponsor/i,
  /\binvest(or|ors|ment|ments)\b/i,
  /\bdonations?\b/i,
  /\btax credits?\b/i,
  /\bmoney\b/i,
  /\bfinanc/i,
  /\bsubvention/i,
  /\bbourses?\b/i,
  /\bcrédits? d.impôt/i,
  /\bmécén|\bmécène/i,
  /\bfonds\b/i,
  /\bargent\b/i,
  /\binvestisseur/i,
  /\blevée de fonds/i,
  /[€$£]\s?\d|\d\s?(k|M)?\s?[€$£]|\b\d+\s?(k|M)?(EUR|USD)\b/,
];

if (check) {
  const en = read("en");
  const frIdeas = read("fr");
  const problems = [];
  for (const [lang, list] of /** @type {const} */ ([
    ["en", en],
    ["fr", frIdeas],
  ])) {
    const seen = new Set();
    for (const i of list) {
      if (seen.has(i.id)) problems.push(`${lang}: ${i.id} appears twice`);
      seen.add(i.id);
      if (kind(i, lang) === undefined)
        problems.push(`${lang}: ${i.id}'s state opens with no known word`);
    }
  }
  for (const lang of /** @type {const} */ (["en", "fr"])) {
    const page = readFileSync(join(import.meta.dirname, "..", "docs", lang, "ideas.md"), "utf8");
    page.split("\n").forEach((line, n) => {
      const hit = money.find((re) => re.test(line));
      if (hit !== undefined) {
        problems.push(
          `${lang}: line ${String(n + 1)} speaks of money (${String(hit)}): funding stays out of this public repository; ask the owner where it goes`,
        );
      }
    });
  }
  const ids = (/** @type {Idea[]} */ l) => l.map((i) => i.id).join(" ");
  if (ids(en) !== ids(frIdeas))
    problems.push("the English and French pages do not list the same ideas in the same order");
  en.forEach((i, n) => {
    const f = frIdeas[n];
    if (f?.id === i.id && kind(i, "en") !== kind(f, "fr")) {
      problems.push(
        `${i.id} is ${String(kind(i, "en"))} in English, ${String(kind(f, "fr"))} in French`,
      );
    }
  });
  if (problems.length > 0) {
    for (const p of problems) console.error(`ideas: ${p}`);
    process.exit(1);
  }
  console.log(`ideas: ${String(en.length)} in both languages, each with a known state.`);
} else {
  const lang = fr ? "fr" : "en";
  const ideas = read(lang);
  const chosen = ideas.filter(
    (i) =>
      (all || alive(i, lang)) &&
      words.every((w) => `${i.id} ${i.idea} ${i.from} ${i.state}`.toLowerCase().includes(w)),
  );
  /** @param {string} text */
  const first = (text) => (/^.*?[.:;?](\s|$)/.exec(text)?.[0] ?? text).trim();
  for (const i of chosen) {
    console.log(`${i.id} (${i.said}, ${i.section}): ${first(i.idea)}`);
    console.log(`  ${i.state}`);
  }
  console.log(
    `${String(chosen.length)} of ${String(ideas.length)} ideas${all ? "" : ", alive"}${words.length > 0 ? `, holding ${words.join(", ")}` : ""}.`,
  );
}
