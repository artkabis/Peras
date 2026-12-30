// Where Peras wins, computed from the repository's results files, with the
// limit of each beside it: the READMEs, the site's page and the observatory
// show these and nothing typed by hand (test/wins.test.ts fails otherwise;
// `node examples/observatory/why.mts` writes the READMEs' and the pages' tables).
// Each figure is the median of the passes of its measure, and the one it
// replaced, of November 2026, stands beside it (decision 0054, C3).
import { bugs, candle, cores, data, demo, kernels, stream, tally, type Stop } from "./recorded.ts";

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
export type Source = (typeof SOURCES)[number];
export type Files = Record<Source, string>;

/** Where the passes of the last measure are, the last of them at the top. */
export const PASSES = ["2026-12/run-1/", "2026-12/run-2/", ""] as const;
/** Where the figures they replaced are. */
export const BEFORE = "2026-11/";
/** `bench/x/RESULTS.md` in a folder beside it. */
export const beside = (source: string, folder: string) => source.replace(/([^/]+)$/, `${folder}$1`);

/** A number over the passes of its measure: their median, their least and their most. */
export interface Spread {
  mid: number;
  low: number;
  high: number;
}
/** The numbers one pass gives, each Peras's against its rival's. */
export type Numbers = Record<
  | "zoomUsual"
  | "zoomTuned"
  | "hash"
  | "gray"
  | "calls"
  | "stream"
  | "streamTuned"
  | "demo"
  | "demoTuned"
  | "dataSpeed"
  | "dataMemory"
  | "dataBehind"
  | "dataBytes"
  | "cores"
  | "workers",
  number
>;
export type Figures = Record<keyof Numbers, Spread>;

const found = (x: number | undefined, what: string): number => {
  if (x === undefined || !Number.isFinite(x)) throw new Error(`no figure for ${what}`);
  return x;
};

/** The numbers of one pass, from its pages. */
export function figures(files: Files): Numbers {
  const zoom = candle(files["bench/candle/RESULTS.md"]);
  const k = kernels(files["bench/browser/RESULTS.md"]);
  const streams = stream(files["bench/stream/RESULTS.md"]);
  const demos = demo(files["bench/demo/RESULTS.md"]);
  const d = data(files["bench/data/RESULTS.md"]);
  const c = cores(files["bench/frame/PARALLEL.md"]);
  const usual = (list: ReturnType<typeof candle>) =>
    list.find((m) => m.against !== "tuned")?.peras.median;
  const tuned = (list: ReturnType<typeof candle>) =>
    list.find((m) => m.against === "tuned")?.peras.median;
  const kernel = (name: string) => k.find((m) => m.label === `kernel: ${name}`)?.peras.median;
  return {
    zoomUsual: found(usual(zoom), "the garden's zoom"),
    zoomTuned: found(tuned(zoom), "the garden's zoom, tuned"),
    hash: found(kernel("hash64"), "hash64"),
    gray: found(kernel("grayscale"), "grayscale"),
    calls: found(kernel("calls"), "calls"),
    stream: found(usual(streams), "the stream"),
    streamTuned: found(tuned(streams), "the stream, tuned"),
    demo: found(usual(demos), "the particles"),
    demoTuned: found(tuned(demos), "the particles, tuned"),
    dataSpeed: found(d?.speed, "the dashboard's speed"),
    dataMemory: found(d?.memory, "the dashboard's memory"),
    dataBehind: found(d?.behindTuned, "the dashboard, tuned"),
    dataBytes: found(d?.bytes, "the dashboard's bytes"),
    cores: found(usual(c), "the frame on several cores"),
    workers: found(tuned(c), "the frame against workers"),
  };
}

/** Each number over the passes. */
export function middle(passes: readonly Numbers[]): Figures {
  const first = passes[0];
  if (first === undefined) throw new Error("no pass");
  const keys = Object.keys(first) as (keyof Numbers)[];
  return Object.fromEntries(
    keys.map((key) => {
      const xs = passes.map((p) => p[key]).sort((a, b) => a - b);
      return [key, { mid: xs[Math.floor((xs.length - 1) / 2)], low: xs[0], high: xs.at(-1) }];
    }),
  ) as Figures;
}

/** A time over a rival's as a speed over it, and back. */
export const inverse = (x: Spread): Spread => ({
  mid: 1 / x.mid,
  low: 1 / x.high,
  high: 1 / x.low,
});
const exact = (x: number): Spread => ({ mid: x, low: x, high: x });

export interface Win {
  /** What Peras does better, in a few words. */
  what: Record<Lang, string>;
  /** The figure, the headline. */
  figure: Record<Lang, string>;
  /** The numbers the headline says, and how many decimals it gives them. */
  numbers: Spread[];
  digits: number;
  /** Against what it is measured, and what it does not show. */
  limit: Record<Lang, string>;
  /** The results files, paths in the repository. */
  sources: string[];
}

export const num = (x: number, lang: Lang, digits = 1): string => {
  const s = x.toFixed(digits);
  return lang === "fr" ? s.replace(".", ",") : s;
};
/** A number with the range of its passes, where that is over 10 %. */
const ranged = (x: Spread, lang: Lang, digits = 1) =>
  x.high > 1.1 * x.low
    ? `${num(x.mid, lang, digits)} (${num(x.low, lang, digits)} ${lang === "en" ? "to" : "à"} ${num(x.high, lang, digits)})`
    : num(x.mid, lang, digits);
/** A time over a rival's, in words that hold on both sides of 1. */
const share = (x: Spread, lang: Lang) => {
  const words =
    lang === "en"
      ? x.mid < 1
        ? "of its time"
        : "times its time"
      : x.mid < 1
        ? "de son temps"
        : "fois son temps";
  const range =
    x.high > 1.1 * x.low
      ? ` (${num(x.low, lang, 2)} ${lang === "en" ? "to" : "à"} ${num(x.high, lang, 2)})`
      : "";
  return `${num(x.mid, lang, 2)} ${words}${range}`;
};
export const both = (f: (lang: Lang) => string): Record<Lang, string> => ({
  en: f("en"),
  fr: f("fr"),
});

/** The wins, in the order they are shown; the bugs' page is the same at every pass. */
export function wins(f: Figures, webBugs: string): Win[] {
  const b = bugs(webBugs);
  const t: Record<Stop, number> = tally(b, "typescript");
  const p: Record<Stop, number> = tally(b, "peras");
  return [
    {
      what: {
        en: "Computes with less processor time",
        fr: "Calcule avec moins de temps processeur",
      },
      figure: both((l) =>
        l === "en"
          ? `the garden's zoom, **${num(1 / f.zoomUsual.mid, l)} times less** processor time`
          : `le zoom du jardin, **${num(1 / f.zoomUsual.mid, l)} fois moins** de temps processeur`,
      ),
      limit: both((l) =>
        l === "en"
          ? `against TypeScript as usually written; against TypeScript tuned by hand, ${share(f.zoomTuned, l)}`
          : `face au TypeScript tel qu’on l’écrit ; face au TypeScript optimisé à la main, ${share(f.zoomTuned, l)}`,
      ),
      numbers: [inverse(f.zoomUsual)],
      digits: 1,
      sources: ["bench/candle/RESULTS.md"],
    },
    {
      what: {
        en: "Beats JavaScript written by an expert",
        fr: "Bat le JavaScript écrit par un expert",
      },
      figure: both((l) =>
        l === "en"
          ? `hashing **${num(1 / f.hash.mid, l)} times faster**, an image in grey **${num(1 / f.gray.mid, l)} times**`
          : `un hachage **${num(1 / f.hash.mid, l)} fois plus rapide**, une image en gris **${num(1 / f.gray.mid, l)} fois**`,
      ),
      limit: both((l) =>
        l === "en"
          ? `in Chromium, against the fastest JavaScript measured; on short calls, ${share(f.calls, l)}`
          : `sous Chromium, face au JavaScript le plus rapide mesuré ; sur des appels brefs, ${share(f.calls, l)}`,
      ),
      numbers: [inverse(f.hash), inverse(f.gray)],
      digits: 1,
      sources: ["bench/browser/RESULTS.md"],
    },
    {
      what: { en: "Streams and animates faster", fr: "Lit un flux et anime plus vite" },
      figure: both((l) =>
        l === "en"
          ? `a CSV stream **${num(1 / f.stream.mid, l)} times faster**, 1,500,000 particles **${num(1 / f.demo.mid, l)} times**`
          : `un flux CSV **${num(1 / f.stream.mid, l)} fois plus rapide**, 1 500 000 particules **${num(1 / f.demo.mid, l)} fois**`,
      ),
      limit: both((l) =>
        l === "en"
          ? `against TypeScript as usually written; against TypeScript tuned by hand, ${ranged(inverse(f.streamTuned), l)} and ${ranged(inverse(f.demoTuned), l)} times`
          : `face au TypeScript tel qu’on l’écrit ; face au TypeScript optimisé à la main, ${ranged(inverse(f.streamTuned), l)} et ${ranged(inverse(f.demoTuned), l)} fois`,
      ),
      numbers: [inverse(f.stream), inverse(f.demo)],
      digits: 1,
      sources: ["bench/stream/RESULTS.md", "bench/demo/RESULTS.md"],
    },
    {
      what: { en: "Holds less memory on data", fr: "Tient moins de mémoire sur les données" },
      figure: both((l) =>
        l === "en"
          ? `a dashboard over 4,000,000 rows, **${num(f.dataMemory.mid, l, 2)} of the memory** at its peak, **${num(f.dataSpeed.mid, l, 2)} times the speed**`
          : `un tableau de bord sur 4 000 000 lignes, **${num(f.dataMemory.mid, l, 2)} de la mémoire** à son pic, **${num(f.dataSpeed.mid, l, 2)} fois la vitesse**`,
      ),
      limit: both((l) =>
        l === "en"
          ? `against TypeScript written plainly; TypeScript optimized by hand is ${ranged(f.dataBehind, l)} times faster, and Peras ships ${ranged(f.dataBytes, l)} times the bytes`
          : `face au TypeScript écrit simplement ; le TypeScript optimisé à la main est ${ranged(f.dataBehind, l)} fois plus rapide, et Peras livre ${ranged(f.dataBytes, l)} fois les octets`,
      ),
      numbers: [f.dataMemory, f.dataSpeed],
      digits: 2,
      sources: ["bench/data/RESULTS.md"],
    },
    {
      what: { en: "Uses every core in two lines", fr: "Utilise tous les cœurs en deux lignes" },
      figure: both((l) =>
        l === "en"
          ? `a full frame on four cores, **${num(1 / f.cores.mid, l)} times faster** than TypeScript, with \`parallel for\``
          : `une image pleine sur quatre cœurs, **${num(1 / f.cores.mid, l)} fois plus rapide** que TypeScript, avec \`parallel for\``,
      ),
      limit: both((l) =>
        l === "en"
          ? `against TypeScript on one thread; against TypeScript split between Web Workers by hand, about 25 lines, ${share(f.workers, l)}`
          : `face à TypeScript sur un fil ; face à TypeScript réparti à la main entre des Web Workers, environ 25 lignes, ${share(f.workers, l)}`,
      ),
      numbers: [inverse(f.cores)],
      digits: 1,
      sources: ["bench/frame/PARALLEL.md"],
    },
    {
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
      numbers: [exact(p.silent)],
      digits: 0,
      sources: ["bench/web-bugs/RESULTS.md"],
    },
  ];
}

/**
 * What stands beside a win's headline, in parentheses: from the least to the
 * most the passes gave, where that is over 10 %, and what it said in `then`.
 */
export function before(w: Win, then: readonly Win[], lang: Lang): string {
  const and = lang === "en" ? " and " : " et ";
  const say = (x: number) => num(x, lang, w.digits);
  const said = (of: Win) => of.numbers.map((n) => say(n.mid)).join(and);
  const parts: string[] = [];
  if (w.numbers.some((n) => n.high > 1.1 * n.low)) {
    const to = lang === "en" ? " to " : " à ";
    const ranges = w.numbers.map((n) => `${say(n.low)}${to}${say(n.high)}`).join(and);
    parts.push(lang === "en" ? `${ranges} over the passes` : `${ranges} selon le passage`);
  }
  const old = then.find((x) => x.what.en === w.what.en);
  if (old !== undefined) {
    if (said(old) === said(w)) {
      parts.push(lang === "en" ? "the same in November" : "de même en novembre");
    } else parts.push(lang === "en" ? `${said(old)} in November` : `${said(old)} en novembre`);
  }
  return parts.length === 0 ? "" : ` (${parts.join(lang === "en" ? "; " : " ; ")})`;
}

/** The days the passes ran, `on 29 December 2026` or `from … to …`. */
export function days(dates: readonly string[], lang: Lang): string {
  const sorted = [...new Set(dates.map((d) => d.slice(0, 10)))].sort();
  const say = (d: string | undefined) =>
    new Date(`${d ?? ""}T12:00:00Z`).toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  const [first, last] = [sorted[0], sorted.at(-1)];
  if (first === last) return lang === "en" ? `on ${say(first)}` : `le ${say(first)}`;
  return lang === "en" ? `from ${say(first)} to ${say(last)}` : `du ${say(first)} au ${say(last)}`;
}

/**
 * The wins in Markdown, a list that stays readable on a narrow screen, where
 * a table of three columns does not; links relative to `base` (`""` at the
 * root, `"../../"` from docs/<lang>/). Each headline is followed by what it
 * said in `then`, and the list opens on the days it was measured.
 */
export function table(
  list: readonly Win[],
  then: readonly Win[],
  dates: readonly string[],
  lang: Lang,
  base: string,
): string {
  const word = lang === "en" ? "results" : "résultats";
  const when =
    lang === "en"
      ? `_Measured ${days(dates, lang)}, the median of ${String(PASSES.length)} passes; in parentheses, their range where it passes 10 %, and the same measure in November 2026, kept beside each results file._`
      : `_Mesuré ${days(dates, lang)}, la médiane de ${String(PASSES.length)} passages ; entre parenthèses, leur étendue là où elle dépasse 10 %, et la même mesure en novembre 2026, gardée à côté de chaque fichier de résultats._`;
  const lines = list.map((w) => {
    const links = w.sources.map((s) => `[${word}](${base}${s})`).join(", ");
    const limit = w.limit[lang].charAt(0).toUpperCase() + w.limit[lang].slice(1);
    return `- **${w.what[lang]}**${lang === "fr" ? " :" : ":"} ${w.figure[lang]}${before(w, then, lang)}.  \n  _${limit}_ (${links}).`;
  });
  return `${when}\n\n${lines.join("\n")}`;
}

/** The page's JSON, where its run is written (scripts/run-record.mjs). */
const json = (page: string) =>
  page.replace("RESULTS.md", "results.json").replace("PARALLEL.md", "parallel.json");

/** The wins now and before, and the numbers they are written from, by a reader
 * of the repository's files. */
export function load(read: (path: string) => string): {
  now: Win[];
  then: Win[];
  figures: Figures;
} {
  const files = (folder: string) =>
    Object.fromEntries(SOURCES.map((s) => [s, read(beside(s, folder))])) as Files;
  const bugsOf = (folder: string) => files(folder)["bench/web-bugs/RESULTS.md"];
  const today = middle(PASSES.map((folder) => figures(files(folder))));
  return {
    now: wins(today, bugsOf("")),
    then: wins(middle([figures(files(BEFORE))]), bugsOf(BEFORE)),
    figures: today,
  };
}

/** The date of every run behind the wins. */
export function dates(read: (path: string) => string): string[] {
  return PASSES.flatMap((folder) =>
    SOURCES.map((s) => (JSON.parse(read(json(beside(s, folder)))) as { date: string }).date),
  );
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
