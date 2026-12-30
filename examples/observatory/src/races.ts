// The measures as races (idea I135): in each, all leave together, go at their
// measured speed, and stop when the first arrives. Where code optimized by hand
// goes faster than Peras, it is seen to, in the picture itself.
import { both, inverse, num, type Figures, type Lang, type Source, type Spread } from "./wins.ts";

export interface Race {
  name: Record<Lang, string>;
  /** How far each has gone when the first arrives, 0 to 1. */
  peras: number;
  /** TypeScript as usually written, where it was measured. */
  usual?: number;
  /** Code optimized by hand. */
  tuned: number;
  first: "peras" | "tuned";
  /** How many times as fast the first goes: as TypeScript as usually written
   * where it was measured, else as code optimized by hand; as Peras, when it is
   * Peras that comes second. */
  figure: Record<Lang, string>;
  /** Of what the figure is: faster, or less. */
  how: Record<Lang, string>;
  /** Against whom the figure is, and what else is to be known. */
  said: Record<Lang, string>;
  source: Source;
}

/** The speed of each rival over Peras's: a time of Peras over the rival's is that. */
interface Run {
  name: Record<Lang, string>;
  usual?: Spread;
  tuned: Spread;
  /** Who the second is, where it is not TypeScript optimized by hand. */
  hand?: Record<Lang, string>;
  /** What is raced is processor time: less of it is said, not faster. */
  time?: true;
  source: Source;
}

/** The range of the passes, where it is over 10 %, on one line. */
const range = (x: Spread, lang: Lang): string =>
  x.high > 1.1 * x.low
    ? ` (${num(x.low, lang)}\u00a0${lang === "en" ? "to" : "à"}\u00a0${num(x.high, lang)})`
    : "";

const FASTEST = {
  en: "the fastest JavaScript measured",
  fr: "JavaScript le plus rapide mesuré",
};

function race({ name, usual, tuned, hand, time, source }: Run): Race {
  const top = Math.max(1, tuned.mid, usual?.mid ?? 0);
  const first = tuned.mid > 1 ? "tuned" : "peras";
  const [overUsual, overTuned] = [usual && inverse(usual), inverse(tuned)];
  const ahead = first === "tuned" ? tuned : (overUsual ?? overTuned);
  return {
    name,
    peras: 1 / top,
    ...(usual && { usual: usual.mid / top }),
    tuned: tuned.mid / top,
    first,
    figure: both((l) => `${num(ahead.mid, l)} ${l === "en" ? "times" : "fois"}`),
    how: time ? { en: "less", fr: "moins" } : { en: "as fast", fr: "plus vite" },
    said: both((l) => {
      const en = l === "en";
      if (overUsual === undefined)
        return `${en ? "against" : "face au"} ${FASTEST[l]}${range(ahead, l)}`;
      if (first === "tuned") {
        const n = num(overUsual.mid, l);
        return en
          ? `where Peras ${time ? `takes ${n} times less than` : `goes ${n} times as fast as`} TypeScript as usually written`
          : `où Peras ${time ? `en prend ${n} fois moins` : `va ${n} fois plus vite`} que le TypeScript tel qu’on l’écrit`;
      }
      const by = hand?.[l] ?? (en ? "optimized by hand" : "optimisé à la main");
      const level = tuned.low <= 1 && tuned.high >= 1;
      const second = level
        ? `${en ? "level with" : "à égalité avec"} ${by}`
        : `${by}, ${num(overTuned.mid, l)} ${en ? "times" : "fois"}${range(overTuned, l)}`;
      return en
        ? `against TypeScript as usually written${range(ahead, l)}; ${second}`
        : `face au TypeScript tel qu’on l’écrit${range(ahead, l)} ; ${second}`;
    }),
    source,
  };
}

/** The races, those Peras wins first, and in each the widest gap first. */
export function races(f: Figures): Race[] {
  const all = (
    [
      {
        name: { en: "1,500,000 particles", fr: "1 500 000 particules" },
        usual: f.demo,
        tuned: f.demoTuned,
        source: "bench/demo/RESULTS.md",
      },
      {
        name: { en: "A hash", fr: "Un hachage" },
        tuned: f.hash,
        source: "bench/browser/RESULTS.md",
      },
      {
        name: { en: "A CSV stream", fr: "Un flux CSV" },
        usual: f.stream,
        tuned: f.streamTuned,
        source: "bench/stream/RESULTS.md",
      },
      {
        name: { en: "An image turned gray", fr: "Une image en gris" },
        tuned: f.gray,
        source: "bench/browser/RESULTS.md",
      },
      {
        name: { en: "An image on four cores", fr: "Une image sur quatre cœurs" },
        usual: f.cores,
        tuned: f.workers,
        hand: { en: "Web Workers written by hand", fr: "des Web Workers écrits à la main" },
        source: "bench/frame/PARALLEL.md",
      },
      {
        name: {
          en: "A dashboard over 4,000,000 rows",
          fr: "Un tableau de bord sur 4 000 000 lignes",
        },
        usual: inverse(f.dataSpeed),
        tuned: f.dataBehind,
        source: "bench/data/RESULTS.md",
      },
      {
        name: { en: "Short calls", fr: "Des appels brefs" },
        tuned: f.calls,
        source: "bench/browser/RESULTS.md",
      },
      {
        name: {
          en: "The garden’s zoom, in processor time",
          fr: "Le zoom du jardin, en temps processeur",
        },
        usual: f.zoomUsual,
        tuned: f.zoomTuned,
        time: true,
        source: "bench/candle/RESULTS.md",
      },
    ] satisfies Run[]
  ).map(race);
  const gap = (r: Race): number =>
    r.first === "tuned" ? r.tuned / r.peras : r.peras / (r.usual ?? r.tuned);
  return all.sort((a, b) => a.first.localeCompare(b.first) || gap(b) - gap(a));
}
