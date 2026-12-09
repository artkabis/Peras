// Decision 0065's workloads and their timing, written once for both engines:
// scripts/bench-strings.mjs imports it in Node, and serves it to Chromium
// (--browser), whose page imports it beside the modules. Nothing here reads
// Node: the digest of a text and the processor's time are given by the
// caller, the processor's time only where the engine has it.
import { draws, median } from "./stats.mjs";

/**
 * @typedef {{
 *   route(k: string): number, parse(l: string): number, label(i: number): string,
 *   labelFr(i: number): string, shout(t: string): string, one(k: string): number,
 *   many(k: string[]): number, joined(t: string): number,
 * }} Workloads
 */
/** @typedef {(m: Workloads) => (part: number) => string} Make */

const words = {
  ascii: [
    "alpha",
    "nova",
    "star",
    "orbit",
    "comet",
    "lyra",
    "vega",
    "deneb",
    "sirius",
    "rigel",
    "zeta",
    "halo",
  ],
  fr: [
    "étoile",
    "été",
    "forêt",
    "rivière",
    "château",
    "cœur",
    "ça",
    "noël",
    "île",
    "pâte",
    "déjà",
    "où",
  ],
};
const known = {
  ascii: [
    "alpha-centauri",
    "betelgeuse",
    "cassiopeia-a",
    "deneb-algedi",
    "epsilon-eridani",
    "fomalhaut-b",
    "gliese-581-g",
    "hadar-proxima",
  ],
  fr: [
    "étoile-polaire",
    "véga-de-la-lyre",
    "bételgeuse-rouge",
    "aldébaran",
    "procyon-éclat",
    "régulus-du-lion",
    "antarès-écarlate",
    "fomalhaut-austral",
  ],
};
const sales = {
  ascii: {
    cities: ["Lyon", "Nantes", "Lille", "Brest", "Metz", "Rouen"],
    things: ["widget-blue-large", "lamp-steel-small", "chair-oak-dining", "mug-white-classic"],
    depots: ["warehouse-north-07", "warehouse-south-12", "depot-east-03"],
  },
  fr: {
    cities: ["Besançon", "Orléans", "Nîmes", "Béziers", "Évreux", "Agen"],
    things: ["théière-émaillée", "lampe-acier-forgé", "chaise-chêne-bâtie", "tasse-crème-dorée"],
    depots: ["entrepôt-nord-07", "entrepôt-sud-12", "dépôt-est-03"],
  },
};

/** The function of the module a program calls. @param {string} program */
export const needs = (program) =>
  ({ x1: "route", x2: "parse", x3: "label", x4: "shout" })[program.slice(0, 2)] ??
  (program.startsWith("x6-shout")
    ? "shout"
    : program.startsWith("x5-one")
      ? "one"
      : program.startsWith("x5-many")
        ? "many"
        : "joined");

/** Decision 0066's X6: the lengths of a walk, in UTF-8 bytes. */
export const x6Lengths = [16, 64, 256, 1024, 4096, 16384];

/**
 * Each workload, its texts drawn from a seeded stream when it is made, the
 * same at every run if the programs are made in the same order: keys of 8 to
 * 24 characters, 1,000 distinct, the sixteen that route() knows among them;
 * lines of a CSV of sales of about 60 bytes; a paragraph of about 4 KiB. A
 * workload gives a call that does one part of its work and gives a digest of
 * every result of that part, so that two versions that differ in one result
 * give two digests.
 * @param {{ scale: number, blocks: number, digest: (text: string) => string }} o
 * @returns {Record<string, () => Make>}
 */
export function workloads({ scale, blocks, digest }) {
  const draw = draws(65);
  /** @template T @param {T[]} xs @returns {T} */
  const pick = (xs) => /** @type {T} */ (xs[Math.floor(draw() * xs.length)]);
  /** @param {"ascii" | "fr"} kind */
  function pool(kind) {
    const keys = new Set(known[kind]);
    while (keys.size < 1000) {
      const want = 8 + Math.floor(draw() * 17);
      let k = pick(words[kind]);
      while (k.length < want) k += `-${pick(words[kind])}`;
      keys.add(k.slice(0, 24));
    }
    return [...keys];
  }
  /** @param {"ascii" | "fr"} kind @param {number} n */
  function keys(kind, n) {
    const p = pool(kind);
    return Array.from({ length: n }, () => pick(p));
  }
  /** @param {"ascii" | "fr"} kind @param {number} n */
  function lines(kind, n) {
    const s = sales[kind];
    return Array.from(
      { length: n },
      (_, i) =>
        `2026-12-${String(1 + (i % 28)).padStart(2, "0")},${pick(s.cities)},${pick(s.things)},${String(1 + Math.floor(draw() * 20))},${String(100 + Math.floor(draw() * 99900))},${pick(s.depots)}`,
    );
  }
  /** @param {"ascii" | "fr"} kind */
  function paragraph(kind) {
    const sentence =
      kind === "ascii"
        ? "The lanterns drift over the pond, and the garden keeps its quiet count of every light. "
        : "Les lanternes dérivent sur l’étang, et le jardin garde le compte paisible de chaque lueur. ";
    let text = "";
    while (new globalThis.TextEncoder().encode(text).length < 4096) text += sentence;
    return text;
  }
  /** The bounds of a part of n. @param {number} n @param {number} part */
  const span = (n, part) => [
    Math.floor((n * part) / blocks),
    Math.floor((n * (part + 1)) / blocks),
  ];
  /** @template T @param {T[]} xs @param {number} part */
  const share = (xs, part) => {
    const [a, b] = span(xs.length, part);
    return xs.slice(a, b);
  };
  /** @type {Record<string, () => Make>} */
  const all = {};
  for (const kind of /** @type {const} */ (["ascii", "fr"])) {
    all[`x1-${kind}`] = () => {
      const ks = keys(kind, 1_000_000 / scale);
      const parts = Array.from({ length: blocks }, (_, p) => share(ks, p));
      return (m) => (part) => {
        let h = 0;
        for (const k of parts[part] ?? []) h = (Math.imul(h, 31) + m.route(k)) | 0;
        return String(h);
      };
    };
    all[`x2-${kind}`] = () => {
      const ls = lines(kind, 200_000 / scale);
      const parts = Array.from({ length: blocks }, (_, p) => share(ls, p));
      return (m) => (part) => {
        let total = 0;
        for (const l of parts[part] ?? []) total += m.parse(l);
        return String(total);
      };
    };
    all[`x3-${kind}`] = () => {
      const n = 1_000_000 / scale;
      return (m) => (part) => {
        let h = 0;
        const [from, to] = span(n, part);
        for (let i = from ?? 0; i < (to ?? 0); i++) {
          const s = kind === "ascii" ? m.label(i) : m.labelFr(i);
          h = (Math.imul(h, 31) + s.length * 65536 + s.charCodeAt(s.length - 1)) | 0;
        }
        return String(h);
      };
    };
    all[`x4-${kind}`] = () => {
      const text = paragraph(kind);
      const n = 10_000 / scale;
      return (m) => (part) => {
        let total = 0;
        let last = "";
        const [from, to] = span(n, part);
        for (let i = from ?? 0; i < (to ?? 0); i++) {
          last = m.shout(text);
          total += last.length;
        }
        return `${String(total)} ${digest(last)}`;
      };
    };
    // X5: the keys of X1 in batches of 1,000, one by one, as an array, and
    // joined by "\n" in the call, as a user joins them today.
    /**
     * @param {(m: Workloads, batch: string[]) => number} way
     * @returns {() => Make}
     */
    const batched = (way) => () => {
      const ks = keys(kind, 1_000_000 / scale);
      /** @type {string[][]} */
      const batches = [];
      for (let i = 0; i < ks.length; i += 1000) batches.push(ks.slice(i, i + 1000));
      const parts = Array.from({ length: blocks }, (_, p) => share(batches, p));
      return (m) => (part) => {
        let total = 0;
        for (const b of parts[part] ?? []) total += way(m, b);
        return String(total);
      };
    };
    all[`x5-one-${kind}`] = batched((m, b) => {
      let t = 0;
      for (const k of b) t += m.one(k);
      return t;
    });
    all[`x5-many-${kind}`] = batched((m, b) => m.many(b));
    all[`x5-joined-${kind}`] = batched((m, b) => m.joined(b.join("\n")));
    // X6 (decision 0066): shout() and joined() over texts of one length, 4
    // MiB of text given in all at each length; a text is cut at a character
    // so that it holds at most its length in UTF-8 bytes.
    for (const length of x6Lengths) {
      const calls = Math.round((4 * 1024 * 1024) / length / scale);
      /** @param {string} t */
      const bytes = (t) => new globalThis.TextEncoder().encode(t).length;
      /** @param {string} t */
      const cut = (t) => {
        let x = t;
        while (bytes(x) > length) x = x.slice(0, -1);
        return x;
      };
      all[`x6-shout-${String(length)}-${kind}`] = () => {
        const para = paragraph(kind);
        const text = cut(para.repeat(Math.ceil(length / 4096) + 1));
        return (m) => (part) => {
          let total = 0;
          let last = "";
          const [from, to] = span(calls, part);
          for (let i = from ?? 0; i < (to ?? 0); i++) {
            last = m.shout(text);
            total += last.length;
          }
          return `${String(total)} ${digest(last)}`;
        };
      };
      all[`x6-joined-${String(length)}-${kind}`] = () => {
        const ks = keys(kind, 4096);
        let text = ks[0] ?? "";
        for (let i = 1; bytes(`${text}\n${ks[i % ks.length] ?? ""}`) <= length; i++)
          text += `\n${ks[i % ks.length] ?? ""}`;
        text = cut(text);
        return (m) => (part) => {
          let total = 0;
          const [from, to] = span(calls, part);
          for (let i = from ?? 0; i < (to ?? 0); i++) total += m.joined(text);
          return String(total);
        };
      };
    }
  }
  return all;
}

/**
 * One program: every version's instances checked to give the first's result twice,
 * then timed. Under mirror, each part four rounds in a row: both orders,
 * both instances, so that neither the order nor the instance goes with a
 * part; otherwise the order alternates and the parts follow each other. Two
 * calls of the same part as warm-up before each timed call.
 * @param {{
 *   name: string, make: Make, modules: Record<string, Workloads[]>, names: string[],
 *   rounds: number, blocks: number, mirror: boolean, runs: number,
 *   cpu: (() => number) | null, progress: (line: string) => void,
 * }} o
 * @returns {{ mismatch: string[], series: { times: Record<string, number[]>, cpu: Record<string, number> | null, wall: Record<string, number> }[] }}
 */
export function runProgram({
  name,
  make,
  modules,
  names,
  rounds,
  blocks,
  mirror,
  runs,
  cpu,
  progress,
}) {
  /** @type {Record<string, ((part: number) => string)[]>} */
  const calls = Object.fromEntries(names.map((k) => [k, (modules[k] ?? []).map((m) => make(m))]));
  /** Every part's digest, in order. @param {string} k @param {number} copy */
  const whole = (k, copy) => {
    const call = calls[k]?.[copy];
    return call === undefined
      ? undefined
      : Array.from({ length: blocks }, (_, p) => call(p)).join(" ");
  };
  const want = whole(names[0] ?? "", 0);
  /** @type {string[]} */
  const mismatch = [];
  for (const k of names) {
    for (let copy = 0; copy < (mirror ? 2 : 1); copy++) {
      const a = whole(k, copy);
      const b = whole(k, copy);
      if (a !== want || b !== want)
        mismatch.push(
          `${name}, ${k} (${String(copy)}): ${String(a)}, then ${String(b)}; ${String(names[0])} ${String(want)}`,
        );
    }
  }
  if (mismatch.length > 0) return { mismatch, series: [] };
  const series = [];
  for (let run = 0; run < runs; run++) {
    /** @type {Record<string, number[]>} */
    const times = Object.fromEntries(names.map((k) => [k, []]));
    /** @type {Record<string, number>} */
    const busy = Object.fromEntries(names.map((k) => [k, 0]));
    /** @type {Record<string, number>} */
    const wall = Object.fromEntries(names.map((k) => [k, 0]));
    const samples = rounds * blocks;
    for (let round = 0; round < samples; round++) {
      const turn = round % 2 === 0 ? names : [...names].reverse();
      const copy = mirror ? Math.floor(round / 2) % 2 : 0;
      const part = mirror ? Math.floor(round / 4) % blocks : round % blocks;
      for (const k of turn) {
        const call = calls[k]?.[copy];
        if (call === undefined) continue;
        call(part);
        call(part);
        const c0 = cpu === null ? 0 : cpu();
        const t0 = performance.now();
        call(part);
        const t = performance.now() - t0;
        const c = cpu === null ? 0 : cpu() - c0;
        times[k]?.push(t);
        busy[k] = (busy[k] ?? 0) + c;
        wall[k] = (wall[k] ?? 0) + t;
      }
      progress(
        `${name}, run ${String(run + 1)} of ${String(runs)}: round ${String(round + 1)} of ${String(samples)}`,
      );
    }
    series.push({ times, cpu: cpu === null ? null : busy, wall });
  }
  return { mismatch, series };
}

/** The shortest median of a run, in ms. @param {Record<string, number[]>} times */
export const shortest = (times) => Math.min(...Object.values(times).map((t) => median(t)));
