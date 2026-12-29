// The chart of the compiler's history (docs/assets/history.en.svg and .fr.svg),
// drawn from bench/history/results.json and nothing typed by hand: for each
// program, its time over TypeScript's by the compiler of November, or by the
// first that runs it, then by today's; every version between is a faint dot.
// Usage: node scripts/history-chart.mjs [--check]
//        --check: nothing written; fails if a chart is not what the results say.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
/** @typedef {{ median: number, low: number, high: number }} Ratio */
/** @typedef {{ from: string, gain?: Ratio, again?: Ratio, ratios: Record<string, Ratio | undefined> }} Program */
/** @typedef {{ versions: { commit: string, date: string }[], measured: Record<string, Program> }} Results */
/** @type {unknown} */
const parsed = JSON.parse(readFileSync(join(root, "bench", "history", "results.json"), "utf8"));
const results = /** @type {Results} */ (parsed);

/** What each program is, for a reader. @type {Record<string, [string, string]>} */
const NAMES = {
  particles: ["1,000,000 particles", "1 000 000 de particules"],
  grayscale: ["an image in grey", "une image en gris"],
  nbody: ["bodies attracting each other", "des corps qui s’attirent"],
  hash64: ["hashing in 64 bits", "un hachage en 64 bits"],
  sort: ["sorting 1,000,000 numbers", "le tri d’un million de nombres"],
  mandel: ["the Mandelbrot set", "l’ensemble de Mandelbrot"],
  words: ["counting words", "un compte de mots"],
  calls: ["1,000,000 short calls", "un million d’appels brefs"],
  garden: ["the garden of Apeiron", "le jardin d’Apeiron"],
  dashboard: ["a dashboard from a CSV", "un tableau de bord sur un CSV"],
  stream: ["a stream of CSV", "un flux CSV"],
  animation: ["an animation of particles", "une animation de particules"],
  plasma: ["a full frame of pixels", "une image pleine"],
  notes: ["a list of notes", "une liste de notes"],
  ledger: ["a ledger read from CSV", "un registre lu en CSV"],
  scene: ["a scene of particles", "une scène de particules"],
  routes: ["a route finder", "une recherche d’itinéraire"],
};
const WORDS = {
  en: {
    title: "The same programs, by November’s compiler and by today’s",
    lead: "Time over TypeScript’s as usually written, in one page of one browser: only the compiler changes.",
    then: "12 November, or the first version that runs it",
    between: "versions between",
    now: "today",
    faster: "← Peras faster",
    slower: "Peras slower →",
    since: "since",
  },
  fr: {
    title: "Les mêmes programmes, par le compilateur de novembre et par celui d’aujourd’hui",
    lead: "Temps rapporté à celui de TypeScript tel qu’on l’écrit, dans une même page : seul le compilateur change.",
    then: "12 novembre, ou la première version qui l’exécute",
    between: "versions entre les deux",
    now: "aujourd’hui",
    faster: "← Peras plus rapide",
    slower: "Peras plus lent →",
    since: "depuis le",
  },
};
const INK = "#14140f";
const MUTED = "#55534c";
const LINE = "#dcd9cf";
const GROUND = "#f6f4ee";
const PERAS = "#1f6fd0";

/** @param {"en" | "fr"} lang */
function chart(lang) {
  const w = WORDS[lang];
  const at = lang === "en" ? 0 : 1;
  const order = results.versions.map((v) => v.commit);
  const last = order.at(-1) ?? "";
  const rows = Object.entries(results.measured)
    .map(([name, p]) => ({
      name,
      from: p.from,
      then: p.ratios[p.from]?.median ?? Number.NaN,
      now: p.ratios[last]?.median ?? Number.NaN,
      between: order
        .slice(order.indexOf(p.from) + 1, -1)
        .map((c) => p.ratios[c]?.median)
        .filter((x) => x !== undefined),
    }))
    .sort((a, b) => a.now - b.now);
  const left = 312;
  const width = 900;
  const right = width - 118;
  const top = 96;
  const step = 27;
  const height = top + rows.length * step + 44;
  const all = rows.flatMap((r) => [r.then, r.now, ...r.between]);
  const lo = 2 ** Math.floor(Math.log2(Math.min(...all)));
  const hi = 2 ** Math.ceil(Math.log2(Math.max(...all)));
  const x = (/** @type {number} */ v) =>
    left + (Math.log2(v / lo) / Math.log2(hi / lo)) * (right - left);
  const say = (/** @type {number} */ v) => {
    const s = v < 0.095 ? v.toFixed(3) : v.toFixed(2);
    return lang === "fr" ? s.replace(".", ",") : s;
  };
  const day = (/** @type {string} */ commit) =>
    new Date(
      `${results.versions.find((v) => v.commit === commit)?.date ?? ""}T12:00:00Z`,
    ).toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  /** @type {string[]} */
  const out = [];
  const n = (/** @type {number} */ v) => String(Math.round(v * 10) / 10);
  const text = (
    /** @type {number} */ px,
    /** @type {number} */ py,
    /** @type {string} */ body,
    more = "",
  ) => out.push(`<text x="${n(px)}" y="${n(py)}"${more}>${body}</text>`);
  text(16, 26, w.title, ' font-size="16" font-weight="600"');
  text(16, 46, w.lead, ` fill="${MUTED}"`);
  // What each mark is.
  out.push(`<circle cx="22" cy="65" r="5" fill="none" stroke="${MUTED}" stroke-width="1.5"/>`);
  text(33, 69, w.then, ` fill="${MUTED}"`);
  out.push(`<circle cx="366" cy="65" r="2" fill="${MUTED}"/>`);
  text(375, 69, w.between, ` fill="${MUTED}"`);
  out.push(`<circle cx="538" cy="65" r="6" fill="${PERAS}"/>`);
  text(550, 69, w.now, ` fill="${MUTED}"`);
  for (let v = lo; v <= hi; v *= 2) {
    const one = v === 1;
    out.push(
      `<line x1="${n(x(v))}" x2="${n(x(v))}" y1="${n(top - 4)}" y2="${n(height - 34)}" stroke="${one ? MUTED : LINE}"${one ? ' stroke-width="1.5" stroke-dasharray="6 4"' : ""}/>`,
    );
    text(
      x(v),
      height - 18,
      one ? "TypeScript" : v < 1 ? `1/${String(1 / v)}` : String(v),
      ` text-anchor="middle" fill="${MUTED}"`,
    );
  }
  text(left, height - 3, w.faster, ` fill="${MUTED}"`);
  text(right, height - 3, w.slower, ` text-anchor="end" fill="${MUTED}"`);
  rows.forEach((r, i) => {
    const y = top + 12 + i * step;
    const from = r.from === "7bfd693" ? "" : ` (${w.since} ${day(r.from)})`;
    text(16, y + 4, NAMES[r.name]?.[at] ?? r.name);
    if (from !== "")
      text(left - 8, y + 4, from.trim(), ` text-anchor="end" fill="${MUTED}" font-size="10"`);
    out.push(
      `<line x1="${n(x(r.then))}" x2="${n(x(r.now))}" y1="${n(y)}" y2="${n(y)}" stroke="${PERAS}" stroke-width="2" stroke-linecap="round" opacity="0.45"/>`,
    );
    for (const b of r.between)
      out.push(`<circle cx="${n(x(b))}" cy="${n(y)}" r="2" fill="${MUTED}"/>`);
    out.push(
      `<circle cx="${n(x(r.then))}" cy="${n(y)}" r="5" fill="${GROUND}" stroke="${MUTED}" stroke-width="1.5"/>`,
      `<circle cx="${n(x(r.now))}" cy="${n(y)}" r="6" fill="${PERAS}" stroke="${GROUND}" stroke-width="2"/>`,
    );
    text(right + 14, y + 4, `${say(r.then)} → <tspan font-weight="600">${say(r.now)}</tspan>`);
  });
  const label = `${w.title}. ${rows.map((r) => `${NAMES[r.name]?.[at] ?? r.name} ${say(r.then)} → ${say(r.now)}`).join("; ")}.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(width)} ${String(height)}" width="${String(width)}" height="${String(height)}" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" font-size="12" fill="${INK}" role="img" aria-label="${label}">\n<rect width="100%" height="100%" rx="8" fill="${GROUND}"/>\n${out.join("\n")}\n</svg>\n`;
}

let stale = 0;
for (const lang of /** @type {const} */ (["en", "fr"])) {
  const file = join(root, "docs", "assets", `history.${lang}.svg`);
  const svg = chart(lang);
  if (process.argv.includes("--check")) {
    if (readFileSync(file, "utf8") !== svg) {
      console.error(
        `docs/assets/history.${lang}.svg is not what the results say; run node scripts/history-chart.mjs`,
      );
      stale++;
    }
  } else {
    writeFileSync(file, svg);
    console.log(`wrote docs/assets/history.${lang}.svg`);
  }
}
if (stale > 0) process.exit(1);
if (process.argv.includes("--check")) console.log("the history's charts are what the results say");
