// Where Peras wins, computed from the repository's results files, with the
// limit of each beside it: the READMEs, the site's page and the observatory
// show these and nothing typed by hand (test/wins.test.ts fails otherwise;
// `node examples/observatory/why.mts` writes the READMEs' and the pages' tables).
import { bugs, candle, cores, data, demo, kernels, stream, tally } from "./recorded.ts";

export type Lang = "en" | "fr";

/** The results files a win is read from, by their path in the repository. */
export const SOURCES = [
  "bench/candle/RESULTS.md",
  "bench/browser/RESULTS.md",
  "bench/stream/RESULTS.md",
  "bench/demo/RESULTS.md",
  "bench/data/RESULTS.md",
  "bench/frame/PARALLEL.md",
  "bench/web-bugs/RESULTS.md",
] as const;
export type Files = Record<(typeof SOURCES)[number], string>;

export interface Win {
  /** What Peras does better, in a few words. */
  what: Record<Lang, string>;
  /** The figure, the headline. */
  figure: Record<Lang, string>;
  /** Against what it is measured, and what it does not show. */
  limit: Record<Lang, string>;
  /** The results files, paths in the repository. */
  sources: string[];
}

const num = (x: number, lang: Lang, digits = 1) => {
  const s = x.toFixed(digits);
  return lang === "fr" ? s.replace(".", ",") : s;
};
const both = (f: (lang: Lang) => string): Record<Lang, string> => ({ en: f("en"), fr: f("fr") });

/** The wins, in the order they are shown; one missing figure leaves its win out. */
export function wins(files: Files): Win[] {
  const out: Win[] = [];
  const zoom = candle(files["bench/candle/RESULTS.md"]);
  const usualZoom = zoom.find((m) => m.against === "usual")?.peras.median;
  const tunedZoom = zoom.find((m) => m.against === "tuned")?.peras.median;
  if (usualZoom !== undefined && tunedZoom !== undefined) {
    out.push({
      what: {
        en: "Computes with less processor time",
        fr: "Calcule avec moins de temps processeur",
      },
      figure: both((l) =>
        l === "en"
          ? `the garden's zoom, **${num(1 / usualZoom, l)} times less** processor time`
          : `le zoom du jardin, **${num(1 / usualZoom, l)} fois moins** de temps processeur`,
      ),
      limit: both((l) =>
        l === "en"
          ? `against TypeScript as usually written; against TypeScript tuned by hand, ${num(tunedZoom, l, 2)} of its time`
          : `face au TypeScript tel qu’on l’écrit ; face au TypeScript optimisé à la main, ${num(tunedZoom, l, 2)} de son temps`,
      ),
      sources: ["bench/candle/RESULTS.md"],
    });
  }
  const k = kernels(files["bench/browser/RESULTS.md"]);
  const hash = k.find((m) => m.label === "kernel: hash64")?.peras.median;
  const gray = k.find((m) => m.label === "kernel: grayscale")?.peras.median;
  const calls = k.find((m) => m.label === "kernel: calls")?.peras.median;
  if (hash !== undefined && gray !== undefined && calls !== undefined) {
    out.push({
      what: {
        en: "Beats JavaScript written by an expert",
        fr: "Bat le JavaScript écrit par un expert",
      },
      figure: both((l) =>
        l === "en"
          ? `hashing **${num(1 / hash, l)} times faster**, an image in grey **${num(1 / gray, l)} times**`
          : `un hachage **${num(1 / hash, l)} fois plus rapide**, une image en gris **${num(1 / gray, l)} fois**`,
      ),
      limit: both((l) =>
        l === "en"
          ? `in Chromium, against the fastest JavaScript measured; behind it on calls, ${num(calls, l, 2)} times its time`
          : `sous Chromium, face au JavaScript le plus rapide mesuré ; derrière lui sur les appels, ${num(calls, l, 2)} fois son temps`,
      ),
      sources: ["bench/browser/RESULTS.md"],
    });
  }
  const streams = stream(files["bench/stream/RESULTS.md"]);
  const demos = demo(files["bench/demo/RESULTS.md"]);
  const s = streams.find((m) => m.against === "usual")?.peras.median;
  const d = demos.find((m) => m.against === "usual")?.peras.median;
  const st = streams.find((m) => m.against === "tuned")?.peras.median;
  const dt = demos.find((m) => m.against === "tuned")?.peras.median;
  if (s !== undefined && d !== undefined && st !== undefined && dt !== undefined) {
    out.push({
      what: { en: "Streams and animates faster", fr: "Lit un flux et anime plus vite" },
      figure: both((l) =>
        l === "en"
          ? `a CSV stream **${num(1 / s, l)} times faster**, 1,500,000 particles **${num(1 / d, l)} times**`
          : `un flux CSV **${num(1 / s, l)} fois plus rapide**, 1 500 000 particules **${num(1 / d, l)} fois**`,
      ),
      limit: both((l) =>
        l === "en"
          ? `against TypeScript as usually written; against TypeScript tuned by hand, ${num(1 / st, l)} and ${num(1 / dt, l)} times`
          : `face au TypeScript tel qu’on l’écrit ; face au TypeScript optimisé à la main, ${num(1 / st, l)} et ${num(1 / dt, l)} fois`,
      ),
      sources: ["bench/stream/RESULTS.md", "bench/demo/RESULTS.md"],
    });
  }
  const dd = data(files["bench/data/RESULTS.md"]);
  if (dd !== undefined) {
    out.push({
      what: { en: "Holds less memory on data", fr: "Tient moins de mémoire sur les données" },
      figure: both((l) =>
        l === "en"
          ? `a dashboard over 4,000,000 rows, **${num(dd.memory, l, 2)} of the memory** at its peak, **${num(dd.speed, l, 2)} times the speed**`
          : `un tableau de bord sur 4 000 000 lignes, **${num(dd.memory, l, 2)} de la mémoire** à son pic, **${num(dd.speed, l, 2)} fois la vitesse**`,
      ),
      limit: both((l) =>
        l === "en"
          ? `against TypeScript written plainly; TypeScript optimized by hand is ${num(dd.behindTuned, l)} times faster, and Peras ships ${num(dd.bytes, l)} times the bytes`
          : `face au TypeScript écrit simplement ; le TypeScript optimisé à la main est ${num(dd.behindTuned, l)} fois plus rapide, et Peras livre ${num(dd.bytes, l)} fois les octets`,
      ),
      sources: ["bench/data/RESULTS.md"],
    });
  }
  const c = cores(files["bench/frame/PARALLEL.md"]);
  const onUsual = c.find((m) => m.against !== "tuned")?.peras.median;
  const onWorkers = c.find((m) => m.against === "tuned")?.peras.median;
  if (onUsual !== undefined && onWorkers !== undefined) {
    out.push({
      what: { en: "Uses every core in two lines", fr: "Utilise tous les cœurs en deux lignes" },
      figure: both((l) =>
        l === "en"
          ? `a full frame on four cores, **${num(1 / onUsual, l)} times faster** than TypeScript, with \`parallel for\``
          : `une image pleine sur quatre cœurs, **${num(1 / onUsual, l)} fois plus rapide** que TypeScript, avec \`parallel for\``,
      ),
      limit: both((l) =>
        l === "en"
          ? `against TypeScript on one thread; TypeScript split between Web Workers by hand, about 25 lines, is ${num(onWorkers, l, 2)} times faster still`
          : `face à TypeScript sur un fil ; TypeScript réparti à la main entre des Web Workers, environ 25 lignes, reste ${num(onWorkers, l, 2)} fois plus rapide`,
      ),
      sources: ["bench/frame/PARALLEL.md"],
    });
  }
  const b = bugs(files["bench/web-bugs/RESULTS.md"]);
  if (b.length > 0) {
    const t = tally(b, "typescript");
    const p = tally(b, "peras");
    out.push({
      what: {
        en: "Stops the bugs TypeScript lets through",
        fr: "Arrête les bogues que TypeScript laisse passer",
      },
      figure: both((l) =>
        l === "en"
          ? `of ${String(b.length)} bugs of web applications, **${String(p.silent)} silent** where TypeScript leaves ${String(t.silent)}; listeners and timers left running stopped at compile time`
          : `sur ${String(b.length)} bogues d’applications web, **${String(p.silent)} silencieux** là où TypeScript en laisse ${String(t.silent)} ; écouteurs et minuteurs oubliés arrêtés à la compilation`,
      ),
      limit: both((l) =>
        l === "en"
          ? `against TypeScript at its strictest with typescript-eslint; stopped at compile time ${String(p.compile)} against ${String(t.compile)}, at run time ${String(p.run)} against ${String(t.run)}`
          : `face à TypeScript à son plus strict avec typescript-eslint ; arrêtés à la compilation ${String(p.compile)} contre ${String(t.compile)}, à l’exécution ${String(p.run)} contre ${String(t.run)}`,
      ),
      sources: ["bench/web-bugs/RESULTS.md"],
    });
  }
  return out;
}

/** The table of the wins in Markdown, its links relative to `base` (`""` at the root, `"../../"` from docs/<lang>/). */
export function table(list: readonly Win[], lang: Lang, base: string): string {
  const head =
    lang === "en"
      ? "| Peras | Measured | Against what, and its limit |\n| --- | --- | --- |"
      : "| Peras | Mesuré | Face à quoi, et sa limite |\n| --- | --- | --- |";
  const word = lang === "en" ? "results" : "résultats";
  const rows = list.map((w) => {
    const links = w.sources.map((s) => `[${word}](${base}${s})`).join(", ");
    return `| **${w.what[lang]}** | ${w.figure[lang]} | ${w.limit[lang]} (${links}) |`;
  });
  return [head, ...rows].join("\n");
}

export const START =
  "<!-- why:start: generated from the results files by `node examples/observatory/why.mts`; do not edit by hand -->";
export const END = "<!-- why:end -->";

/** `text` with its block between START and END replaced by `block`; undefined when it has none. */
export function replaceBlock(text: string, block: string): string | undefined {
  const a = text.indexOf(START);
  const b = text.indexOf(END);
  if (a < 0 || b < a) return undefined;
  // Prettier would align the table's columns: the block keeps the table as written.
  return `${text.slice(0, a + START.length)}\n\n<!-- prettier-ignore-start -->\n\n${block}\n\n<!-- prettier-ignore-end -->\n\n${text.slice(b)}`;
}
