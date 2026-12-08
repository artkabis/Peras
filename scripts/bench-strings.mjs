// Decision 0065's measure: strings across the wall between JavaScript and
// WebAssembly. Step 1 of its protocol, before any time is taken: the edges of
// a string given to a module and given back (bench/strings/edges.peras),
// under every option, each giving s0's results, with no block left but those
// of the calls that stop (finding F319), and a slot lent twice giving a block
// of its own. Step 2: the workloads X1 to X5 (bench/strings/workloads.peras
// and workloads.ts), in ASCII and in accented text, each version checked to
// give s0's result twice, then timed in one process, the order alternating
// round by round, two calls of warm-up a version each round; the ratio to s0
// and to TypeScript taken round by round, its median and 95 % interval by
// scripts/stats.mjs.
//
// Usage: node scripts/bench-strings.mjs [--check] [--aa] [--rounds N] [--blocks B] [--mirror] [--only x1-ascii,…]
//        --check: every step at small sizes, one round, nothing written;
//        --aa: s0 against itself, three runs, the noise first (aa.json, AA.md);
//        otherwise every option, the floors aside (results.json, RESULTS.md),
//        in bench/strings/crossing; --blocks B times N × B rounds of a B-th of
//        each workload, written beside as aa-bB.json, results-bB.json;
//        --mirror loads each version twice, in order and in reverse, and
//        times either in turn (-m in the names written).
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { TextEncoder } from "node:util";
import { gzipSync } from "node:zlib";
import ts from "typescript";
import { bootstrapMedian, draws, median, ratios } from "./stats.mjs";

const root = join(import.meta.dirname, "..");
const perasc = join(root, "target", "release", "perasc");
const work = join(root, "target", "bench-strings");
const out = join(root, "bench", "strings", "crossing");
const args = process.argv.slice(2);
const check = args.includes("--check");
const aa = args.includes("--aa");
/** @param {string} name @param {string} fallback */
const arg = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? (args[i + 1] ?? fallback) : fallback;
};
const rounds = check ? 1 : Number(arg("--rounds", "21"));
// Each workload cut into this many parts, a round timing one part, so that
// the two calls of a pair are close in time and the rounds many (decision
// 0065's departure of 2026-12-07); under --check, two, to reach the path.
const blocks = check ? 2 : Number(arg("--blocks", "1"));
// Each version loaded twice, in the order of the versions and then in the
// reverse, the rounds timing either instance in turn, so that every version
// has the same place on average (finding M061); under --check, too.
const mirror = check || args.includes("--mirror");
const only = arg("--only", "").split(",").filter(Boolean);
const options = ["s0", "a1", "a2", "a3", "s1", "s2", "s3", "s3b"];
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

/**
 * A Peras module built under an option, its glue opened so that the edges
 * can lend a slot twice: the lending functions exported, when it has them.
 * @param {string} source @param {string} option @param {string} [as] its folder
 */
function build(source, option, as = option) {
  const name = (source.split("/").pop() ?? "").replace(/\.peras$/, "");
  const dir = join(work, `${name}-${as}`);
  const r = spawnSync(
    perasc,
    ["build", join(root, source), "--allocator", "tlsf", "--out", dir, "--color", "never"],
    { encoding: "utf8", env: { ...process.env, PERAS_PROTO_STRINGS: option } },
  );
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${option}: ${r.stdout}${r.stderr}`);
  const glue = readFileSync(join(dir, `${name}.js`), "utf8");
  const wasm = readFileSync(join(dir, `${name}.wasm`));
  // The module's memory, read by the measure only, as bench-inline.mjs reads it.
  const measured = glue.replace(
    "export const __perasHeap = {",
    "export const __perasHeap = {\n  memory: () => $runtime.memory.buffer.byteLength,",
  );
  if (measured === glue) throw new Error(`${option}: no __perasHeap in the glue`);
  const opened = join(dir, `${name}.open.mjs`);
  writeFileSync(
    opened,
    `${measured}\nexport const $open = typeof $lendStr === "function" ? { lend: $lendStr, end: $endStr } : null;\n`,
  );
  return {
    js: opened,
    size: {
      wasm: wasm.length,
      wasmGzip: gzipSync(wasm).length,
      glue: glue.length,
      glueGzip: gzipSync(glue).length,
    },
  };
}

/** @param {string} file @param {string} [query] @returns {Promise<unknown>} */
async function load(file, query = "") {
  /** @type {unknown} */
  const loaded = await import(`${pathToFileURL(file).href}${query}`);
  return loaded;
}

/**
 * @typedef {{
 *   len(s: string | Uint8Array): number,
 *   two(a: string, b: string): number,
 *   same(s: string): string,
 *   echo(s: string): string,
 *   grow(s: string, n: number): number,
 *   fail(s: string): number,
 *   __perasHeap: { live(): number },
 *   $open: { lend(text: string, slot: number): number, end(slot: number, h: number): void } | null,
 * }} Edges
 */

// Every text an edge needs: empty, one character of two and of four bytes,
// lone surrogates, a byte order mark at the start, ASCII, accented, long.
const texts = [
  "",
  "a",
  "é",
  "😀",
  "\uD800",
  "abc\uD83Dx",
  "﻿abc",
  "x".repeat(100),
  "àéèùç ".repeat(20),
  `ligne é😀 ${"a".repeat(40)}`.repeat(100),
];

/** @param {() => unknown} f */
const outcome = (f) => {
  try {
    return f();
  } catch (e) {
    return `throws ${e instanceof Error ? e.constructor.name : typeof e}`;
  }
};

/**
 * The edges' results on one module, and what is left alive.
 * @param {Edges} m
 */
function edges(m) {
  const live = m.__perasHeap.live();
  /** @type {unknown[]} */
  const results = [];
  let stops = 0;
  for (const t of texts) {
    results.push(m.len(t), m.two(t, `${t}z`), m.same(t), m.echo(t));
    results.push(m.grow(t, 1 + (t.length % 7) * 40000));
    const stopped = outcome(() => m.fail(t));
    if (typeof stopped === "string") stops += 1;
    results.push(stopped, m.len(t));
  }
  results.push(m.len(new TextEncoder().encode("bytes é")));
  results.push(
    outcome(() => m.len(new Uint8Array([0xff, 0x41]))),
    m.len("after"),
  );
  // An area grown, given one byte, then grown again with accented text.
  results.push(m.len("y".repeat(10000)), m.len("q"), m.len("é".repeat(5000)));
  let lent = "no area";
  if (m.$open !== null) {
    const first = m.$open.lend("first", 0);
    const second = m.$open.lend("second, while the first is lent", 0);
    lent = first === second ? "the same block lent twice" : "a block of its own";
    m.$open.end(0, second);
    m.$open.end(0, first);
    if (m.len("after the nesting") !== 17) lent += ", then wrong";
  }
  return { results, left: m.__perasHeap.live() - live - stops, lent };
}

const reference = edges(
  /** @type {Edges} */ (await load(build("bench/strings/edges.peras", "s0").js)),
);
let failed = false;
for (const option of options) {
  const m = /** @type {Edges} */ (await load(build("bench/strings/edges.peras", option).js));
  const r = edges(m);
  const same = JSON.stringify(r.results) === JSON.stringify(reference.results);
  const area = m.$open !== null;
  const ok = same && r.left === 0 && (!area || r.lent === "a block of its own");
  if (!ok) failed = true;
  console.log(
    `${option}: ${same ? "s0's results" : "results NOT s0's"} (${String(r.results.length)}), ${String(r.left)} block(s) left beyond the calls that stop, ${r.lent}`,
  );
}
if (failed) {
  console.error("decision 0065: an option does not keep every edge");
  process.exit(1);
}
console.log("decision 0065, step 1: every option keeps every edge.");

// Step 2: the workloads. Their texts, drawn from a seeded stream, the same at
// every run: keys of 8 to 24 characters, 1,000 distinct, the sixteen that
// route() knows among them; lines of a CSV of sales of about 60 bytes; a
// paragraph of about 4 KiB.
const draw = draws(65);
/** @template T @param {T[]} xs @returns {T} */
const pick = (xs) => /** @type {T} */ (xs[Math.floor(draw() * xs.length)]);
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
  while (new TextEncoder().encode(text).length < 4096) text += sentence;
  return text;
}

/** @param {string} text */
const sha = (text) => createHash("sha256").update(text).digest("hex").slice(0, 16);

/**
 * @typedef {{
 *   route(k: string): number, parse(l: string): number, label(i: number): string,
 *   labelFr(i: number): string, shout(t: string): string, one(k: string): number,
 *   many(k: string[]): number, joined(t: string): number,
 * }} Workloads
 */

/**
 * Each workload, its texts made once, a call that does one part of its work
 * and gives a digest of every result of that part, so that two versions
 * that differ in one result give two digests.
 * @type {Record<string, () => (m: Workloads) => (part: number) => string>}
 */
const workloads = {};
const scale = check ? 100 : 1;
/** The bounds of a part of n. @param {number} n @param {number} part */
const span = (n, part) => [Math.floor((n * part) / blocks), Math.floor((n * (part + 1)) / blocks)];
/** @template T @param {T[]} xs @param {number} part */
const share = (xs, part) => {
  const [a, b] = span(xs.length, part);
  return xs.slice(a, b);
};
for (const kind of /** @type {const} */ (["ascii", "fr"])) {
  workloads[`x1-${kind}`] = () => {
    const all = keys(kind, 1_000_000 / scale);
    const parts = Array.from({ length: blocks }, (_, p) => share(all, p));
    return (m) => (part) => {
      let h = 0;
      for (const k of parts[part] ?? []) h = (Math.imul(h, 31) + m.route(k)) | 0;
      return String(h);
    };
  };
  workloads[`x2-${kind}`] = () => {
    const all = lines(kind, 200_000 / scale);
    const parts = Array.from({ length: blocks }, (_, p) => share(all, p));
    return (m) => (part) => {
      let total = 0;
      for (const l of parts[part] ?? []) total += m.parse(l);
      return String(total);
    };
  };
  workloads[`x3-${kind}`] = () => {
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
  workloads[`x4-${kind}`] = () => {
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
      return `${String(total)} ${sha(last)}`;
    };
  };
  // X5: the keys of X1 in batches of 1,000, one by one, as an array, and
  // joined by "\n" in the call, as a user joins them today.
  /**
   * @param {(m: Workloads, batch: string[]) => number} way
   * @returns {() => (m: Workloads) => (part: number) => string}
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
  workloads[`x5-one-${kind}`] = batched((m, b) => {
    let t = 0;
    for (const k of b) t += m.one(k);
    return t;
  });
  workloads[`x5-many-${kind}`] = batched((m, b) => m.many(b));
  workloads[`x5-joined-${kind}`] = batched((m, b) => m.joined(b.join("\n")));
}

/** The TypeScript as JavaScript. */
function transpile() {
  const js = ts.transpileModule(readFileSync(join(root, "bench/strings/workloads.ts"), "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  const file = join(work, "workloads-ts.mjs");
  writeFileSync(file, js);
  return file;
}

/** @typedef {{ memory(): number }} Heap */
/** @typedef {{ modules: Workloads[], heap: Heap | null, size: Record<string, number> | null }} Version */

const everyVersion = aa
  ? ["s0", "s0 again"]
  : ["s0", "s0 again", ...options.slice(1), "s4 floor", "typescript"];

/**
 * s4's floor (bench/strings/s4-floor.wat), assembled by the workspace's own
 * WebAssembly text parser and instantiated with the `wasm:js-string`
 * builtins, behind a module of its own so that it can be loaded twice.
 */
function floor() {
  const dir = join(work, "s4-floor");
  mkdirSync(dir, { recursive: true });
  const wasm = join(dir, "s4-floor.wasm");
  const r = spawnSync(
    "cargo",
    [
      "run",
      "-q",
      "--release",
      "-p",
      "perasc-runtime",
      "--example",
      "wat2wasm",
      "--",
      join(root, "bench/strings/s4-floor.wat"),
      wasm,
    ],
    { encoding: "utf8", cwd: root },
  );
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`s4 floor: ${r.stdout}${r.stderr}`);
  const js = join(dir, "s4-floor.mjs");
  writeFileSync(
    js,
    `import { readFileSync } from "node:fs";\nconst bytes = readFileSync(new URL("./s4-floor.wasm", import.meta.url));\nconst { instance } = await WebAssembly.instantiate(bytes, {}, { builtins: ["js-string"], importedStringConstants: "'" });\nexport const { route, parse, label, labelFr, shout, one, joined } = instance.exports;\n`,
  );
  const bytes = readFileSync(wasm);
  return {
    js,
    size: { wasm: bytes.length, wasmGzip: gzipSync(bytes).length, glue: 0, glueGzip: 0 },
  };
}

/** The function of the module a program calls. @param {string} program */
const needs = (program) =>
  ({ x1: "route", x2: "parse", x3: "label", x4: "shout" })[program.slice(0, 2)] ??
  (program.startsWith("x5-one") ? "one" : program.startsWith("x5-many") ? "many" : "joined");
/** @type {Record<string, Version>} */
const versions = {};
/** @type {Record<string, string>} */
const files = {};
for (const k of everyVersion) {
  if (k === "typescript") {
    files[k] = transpile();
    versions[k] = { modules: [], heap: null, size: null };
    continue;
  }
  if (k === "s4 floor") {
    const f = floor();
    files[k] = f.js;
    versions[k] = { modules: [], heap: null, size: f.size };
    continue;
  }
  // "s0 again" is s0 built a second time, in a folder of its own.
  const b = build(
    "bench/strings/workloads.peras",
    k === "s0 again" ? "s0" : k,
    k.replace(" ", "-"),
  );
  files[k] = b.js;
  versions[k] = { modules: [], heap: null, size: b.size };
}
// The instances, loaded in the versions' order, then, under --mirror, again
// in the reverse; a query makes the second import a module of its own.
for (const [copy, order] of (mirror
  ? [everyVersion, [...everyVersion].reverse()]
  : [everyVersion]
).entries()) {
  for (const k of order) {
    const v = /** @type {Version} */ (versions[k]);
    const m = /** @type {Workloads & { __perasHeap?: Heap }} */ (
      await load(files[k] ?? "", copy === 0 ? "" : "?copy=1")
    );
    v.modules.push(m);
    if (copy === 0) v.heap = m.__perasHeap ?? null;
  }
}

const commit = spawnSync("git", ["-C", root, "rev-parse", "--short", "HEAD"], {
  encoding: "utf8",
}).stdout.trim();
const rustc = spawnSync("rustc", ["--version"], { encoding: "utf8" }).stdout.trim();
/** @type {Record<string, unknown>} */
const results = {
  decision: "0065",
  commit,
  machine: `${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores`,
  node: process.version,
  rust: rustc,
  build: "perasc build --allocator tlsf (release compiler)",
  rounds,
  blocks,
  mirror,
  warmup: "two calls a version each round",
  versions: everyVersion,
  programs: {},
};
const md = [
  `Machine: ${String(results.machine)}; Node ${process.version}; ${rustc}; commit \`${commit}\`; ${String(rounds * blocks)} rounds${blocks > 1 ? `, each 1/${String(blocks)} of the workload (${String(rounds)} × ${String(blocks)} blocks)` : ""}, the order alternating, two calls of warm-up a version each round.`,
  "",
];
const chosen = Object.keys(workloads).filter((p) => only.length === 0 || only.includes(p));
let mismatch = false;
for (const name of chosen) {
  // A floor takes part only in the workloads it holds (s4: not X5 as an array).
  const all = everyVersion;
  const fn = needs(name);
  const names = all.filter((k) => {
    /** @type {Record<string, unknown> | undefined} */
    const m = versions[k]?.modules[0];
    return typeof m?.[fn] === "function";
  });
  const make = workloads[name]?.();
  if (make === undefined) continue;
  /** @type {Record<string, ((part: number) => string)[]>} */
  const calls = Object.fromEntries(
    names.map((k) => [k, (versions[k]?.modules ?? []).map((m) => make(m))]),
  );
  /** Every part's digest, in order. @param {string} k @param {number} copy */
  const whole = (k, copy) => {
    const call = calls[k]?.[copy];
    return call === undefined
      ? undefined
      : Array.from({ length: blocks }, (_, p) => call(p)).join(" ");
  };
  // 1. The same result, twice, as s0's, before any time is taken, by every
  // instance.
  const want = whole("s0", 0);
  for (const k of names) {
    for (let copy = 0; copy < (mirror ? 2 : 1); copy++) {
      const a = whole(k, copy);
      const b = whole(k, copy);
      if (a !== want || b !== want) {
        console.error(
          `${name}, ${k} (${String(copy)}): ${String(a)}, then ${String(b)}; s0 ${String(want)}`,
        );
        mismatch = true;
      }
    }
  }
  if (mismatch) continue;
  console.log(`${name}: every version gives s0's result twice.`);
  // 2. The time; under --check, one round at a hundredth of the sizes,
  // through every line that makes the tables (finding M060).
  const runs = aa ? 3 : 1;
  /** @type {Record<string, unknown>[]} */
  const series = [];
  for (let run = 0; run < runs; run++) {
    /** @type {Record<string, number[]>} */
    const times = Object.fromEntries(names.map((k) => [k, []]));
    /** @type {Record<string, number>} */
    const cpu = Object.fromEntries(names.map((k) => [k, 0]));
    /** @type {Record<string, number>} */
    const wall = Object.fromEntries(names.map((k) => [k, 0]));
    const samples = rounds * blocks;
    for (let round = 0; round < samples; round++) {
      // Under --mirror, each part four rounds in a row: both orders, both
      // instances, so that neither the order nor the instance goes with a
      // part; otherwise the order alternates and the parts follow each other.
      const turn = round % 2 === 0 ? names : [...names].reverse();
      const copy = mirror ? Math.floor(round / 2) % 2 : 0;
      const part = mirror ? Math.floor(round / 4) % blocks : round % blocks;
      for (const k of turn) {
        const call = calls[k]?.[copy];
        if (call === undefined) continue;
        call(part);
        call(part);
        const c0 = process.cpuUsage();
        const t0 = performance.now();
        call(part);
        const t = performance.now() - t0;
        const c = process.cpuUsage(c0);
        times[k]?.push(t);
        cpu[k] = (cpu[k] ?? 0) + (c.user + c.system) / 1000;
        wall[k] = (wall[k] ?? 0) + t;
      }
      process.stdout.write(
        `\r${name}, run ${String(run + 1)} of ${String(runs)}: round ${String(round + 1)} of ${String(samples)}`,
      );
    }
    process.stdout.write("\n");
    const shortest = Math.min(...names.map((k) => median(times[k] ?? [])));
    if (!check && shortest < 2)
      console.warn(`${name}: a block of ${shortest.toFixed(2)} ms, under the floor of 2 ms`);
    /** @type {Record<string, unknown>} */
    const row = {};
    md.push(`### ${name}${runs > 1 ? `, A/A run ${String(run + 1)}` : ""}`, "");
    md.push(
      "| Version | ms, median | / s0, median (95 % interval) | / TypeScript, median (95 % interval) | CPU / wall | Memory at the end | .wasm (gzip) | Glue (gzip) |",
      "| --- | --: | --- | --- | --: | --: | --: | --: |",
    );
    for (const k of names) {
      const r = bootstrapMedian(ratios(times[k] ?? [], times.s0 ?? []));
      const t = times.typescript ? bootstrapMedian(ratios(times[k] ?? [], times.typescript)) : null;
      const v = versions[k];
      const memory = v?.heap?.memory() ?? null;
      row[k] = {
        times: times[k],
        median: median(times[k] ?? []),
        toS0: r,
        toTypeScript: t,
        cpuOverWall: (cpu[k] ?? 0) / (wall[k] ?? 1),
        memory,
        size: v?.size ?? null,
      };
      const iv = (/** @type {{ median: number, low: number, high: number }} */ x) =>
        `${x.median.toFixed(3)} (${x.low.toFixed(3)} to ${x.high.toFixed(3)})`;
      md.push(
        `| ${k} | ${median(times[k] ?? []).toFixed(2)} | ${iv(r)} | ${t ? iv(t) : "–"} | ${((cpu[k] ?? 0) / (wall[k] ?? 1)).toFixed(2)} | ${memory === null ? "–" : `${String(memory / 1024)} KiB`} | ${v?.size ? `${String(v.size.wasm)} (${String(v.size.wasmGzip)})` : "–"} | ${v?.size ? `${String(v.size.glue)} (${String(v.size.glueGzip)})` : "–"} |`,
      );
    }
    md.push("");
    series.push(row);
  }
  if (aa) {
    const controls = series.map(
      (s) =>
        /** @type {{ toS0: { median: number, low: number, high: number, halfWidth: number } } | undefined} */ (
          s["s0 again"]
        )?.toS0 ?? { median: Number.NaN, low: Number.NaN, high: Number.NaN, halfWidth: Number.NaN },
    );
    const halves = controls.map((c) => c.halfWidth);
    // A bias (finding M061): when every run's control leaves out 1, the
    // distance of the median of their medians to 1; it widens every
    // interval of the program, both ways, before a threshold is read.
    const biased = controls.every((c) => c.low > 1 || c.high < 1);
    const bias = biased ? Math.abs(median(controls.map((c) => c.median)) - 1) : 0;
    const largest = Math.max(...halves);
    /** @type {Record<string, unknown>} */ (results.noise ??= {})[name] = {
      halfWidth: largest,
      bias,
      margin: largest + bias,
    };
    md.push(
      `Smallest detectable effect for ${name} at ${String(rounds * blocks)} rounds: ${largest.toFixed(4)}, the largest half-width of three A/A runs; bias ${bias.toFixed(4)}${biased ? ", every run's control leaving out 1" : ""}; margin ${(largest + bias).toFixed(4)}.`,
      "",
    );
    console.log(
      `${name}: A/A half-widths ${halves.map((h) => h.toFixed(4)).join(", ")}; bias ${bias.toFixed(4)}; margin ${(largest + bias).toFixed(4)}`,
    );
  }
  /** @type {Record<string, unknown>} */ (results.programs)[name] = series;
}
if (mismatch) {
  console.error("decision 0065: a version does not give s0's result");
  process.exit(1);
}
if (!check) {
  mkdirSync(out, { recursive: true });
  const tag = `${blocks > 1 ? `-b${String(blocks)}` : ""}${mirror ? "-m" : ""}`;
  const json = `${aa ? "aa" : "results"}${tag}.json`;
  const flags = `${aa ? " --aa" : ""}${blocks > 1 ? ` --blocks ${String(blocks)}` : ""}${mirror ? " --mirror" : ""}`;
  writeFileSync(join(out, json), `${JSON.stringify(results)}\n`);
  writeFileSync(
    join(out, `${aa ? "AA" : "RESULTS"}${tag}.md`),
    `# Strings across the wall${aa ? ": the noise first" : ""}\n\nGenerated by \`node scripts/bench-strings.mjs${flags}\`, for [decision 0065](../../../docs/en/decisions/0065-strings-across-the-wall.md); every round's raw time is in [${json}](${json}).\n\n${md.join("\n")}`,
  );
}
console.log(md.join("\n"));
