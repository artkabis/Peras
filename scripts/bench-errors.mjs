// Decision 0093, three errors no longer silent: its registered measure.
//
//   node scripts/bench-errors.mjs            the measure: three runs, each in
//                                            a process of its own
//   node scripts/bench-errors.mjs --check    every version built and compared,
//                                            one small round, nothing written
//
// Versions, each a perasc named by its commit and built once in its own
// folder (M009, M029): `before`, at BEFORE; `now`, at NOW, with the four
// changes; and the two options not chosen, at PROTO, the last commit that
// holds them (F328): `all`, with PERAS_PROTO_READS=all (c1, every read looked
// at), and `both`, with PERAS_PROTO_GIVEN=both (b2, what JavaScript gives
// refused in production too).
//
// Timed, each a block of calls, the order of the versions turned at every
// round (G7), `before` loaded twice as the A/A (G5), the results of every
// version compared first (G8):
//   1. production, `before` and `now`: tiny, piece, words, render;
//   2. debug, `before`, `now` and `all`: seven of the browser's kernels, the
//      one left out timing a call alone, render, the hand of the two
//      infinities, and a frame of the cave and of the pond;
//   3. a call with values: id, count, counts, sum; debug `now` against
//      `before`, production `both` against `now`.
// Weighed: the bytes of the loader, compressed too, and of the .wasm, of
// `calls.peras` in production.
// Writes bench/errors/results.json, every round in it, and RESULTS.md.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const BEFORE = "f13aaad";
const NOW = "0cedca3";
const PROTO = "9637898";
const args = process.argv.slice(2);
const known = ["--check", "--run"];
const strange = args.find((a, i) => !known.includes(a) && args[i - 1] !== "--run");
if (strange !== undefined) throw new Error(`an option it does not know: ${strange}`);
const check = args.includes("--check");
const runAt = args.indexOf("--run");
const rounds = check ? 1 : 21;
const warm = check ? 0 : 8;

const root = join(import.meta.dirname, "..");
const bench = join(root, "bench", "errors");
const work = join(root, "target", "errors");

/** @param {string} command @param {string[]} given @param {object} [more] */
function run(command, given, more = {}) {
  const r = spawnSync(command, given, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, ...more });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${command} ${given.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
}

/** The perasc of a commit, built once in its own folder. @param {string} ref */
function perascAt(ref) {
  const sha = run("git", ["rev-parse", ref]);
  const perasc = join(work, sha, "release", "perasc");
  if (!existsSync(perasc)) {
    const tree = join(work, "src", sha);
    if (!existsSync(tree)) run("git", ["worktree", "add", "--detach", tree, sha]);
    const env = { ...process.env, CARGO_TARGET_DIR: join(work, sha) };
    run("cargo", ["build", "--release", "-q", "-p", "perasc"], { cwd: tree, env });
    run("git", ["worktree", "remove", "--force", tree]);
  }
  return perasc;
}

const SOURCES = [
  "bench/errors/calls.peras",
  "bench/browser/kernels.peras",
  "examples/mnemosyne/src/markdown.peras",
  "bench/cave/cave.peras",
  "bench/lanterns/pond.peras",
  "examples/infinities/src/matter.peras",
];
const VERSIONS = {
  "before production": { ref: BEFORE, allocator: "tlsf", env: {} },
  "now production": { ref: NOW, allocator: "tlsf", env: {} },
  "both production": { ref: PROTO, allocator: "tlsf", env: { PERAS_PROTO_GIVEN: "both" } },
  "before debug": { ref: BEFORE, allocator: "debug", env: {} },
  "now debug": { ref: NOW, allocator: "debug", env: {} },
  "all debug": { ref: PROTO, allocator: "debug", env: { PERAS_PROTO_READS: "all" } },
};
/** @typedef {keyof typeof VERSIONS} Version */
/** @param {string} version */
const folder = (version) => join(work, "out", version.replace(" ", "-"));

if (runAt < 0) {
  for (const [name, { ref, allocator, env }] of Object.entries(VERSIONS)) {
    const perasc = perascAt(ref);
    rmSync(folder(name), { recursive: true, force: true });
    mkdirSync(folder(name), { recursive: true });
    for (const source of SOURCES)
      run(perasc, ["build", source, "--out", folder(name), "--allocator", allocator], {
        env: { ...process.env, ...env },
      });
  }
}

/** @typedef {{ view(): Float64Array | Int32Array | Uint16Array, release(): void }} Held */
/** @typedef {Record<string, (...args: unknown[]) => unknown> & { __perasHeap: { array(kind: string, init: unknown): Held } }} Module */
/** @param {string} version @param {string} stem @param {number} copy @returns {Promise<Module>} */
const load = async (version, stem, copy) => {
  /** @type {unknown} */
  const m = await import(
    `${pathToFileURL(join(folder(version), `${stem}.js`)).href}?copy=${String(copy)}`
  );
  return /** @type {Module} */ (m);
};

// The inputs, the same for every version, from one seeded stream.
let seed = 7;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const small = check ? 0.02 : 1;
const some = (/** @type {number} */ n) => Math.max(1, Math.round(n * small));
const floats = Float64Array.from({ length: some(100000) }, random);
const ints = Int32Array.from({ length: some(100000) }, () => (random() * 2 ** 31) | 0);
const list = Array.from({ length: some(100000) }, (_, i) => i % 1000);
const rows = Array.from({ length: some(1000) }, (_, i) => ({
  id: i,
  count: i % 7,
  ratio: i / 3,
  on: i % 2 === 0,
}));
const text = Array.from(
  { length: some(20000) },
  () => ["to", "be", "or", "not", "alpha", "beta"][Math.floor(random() * 6)],
).join(" ");
const markdown = Array.from(
  { length: some(400) },
  (_, i) =>
    `# Title ${String(i)}\n\nSome *text* with \`code\` and a [link](http://a.b/${String(i)}).\n\n- one\n- two **bold**\n`,
).join("\n");

/** What each program does to a module: a block of calls, and its result.
 * @type {Record<string, { stem: string, calls?: number, make: (m: Module) => () => unknown }>} */
const PROGRAMS = {
  tiny: { stem: "calls", calls: 20000, make: (m) => many(some(20000), (i) => m.tiny?.(i)) },
  piece: {
    stem: "calls",
    calls: 4000,
    make: (m) => many(some(4000), (i) => m.piece?.("a,bb,ccc", i % 3)),
  },
  words: { stem: "kernels", make: (m) => many(some(8), () => m.words?.(text)) },
  render: { stem: "markdown", make: (m) => () => m.render?.(markdown) },
  particles: {
    stem: "kernels",
    make: (m) => {
      const [xs, vs] = [m.__perasHeap.array("f64", floats), m.__perasHeap.array("f64", floats)];
      return () => {
        xs.view().set(floats);
        vs.view().set(floats);
        return m.particles?.(xs, vs, 4);
      };
    },
  },
  grayscale: {
    stem: "kernels",
    make: (m) => {
      const px = m.__perasHeap.array("i32", ints);
      return () => {
        px.view().set(ints);
        return m.grayscale?.(px);
      };
    },
  },
  nbody: { stem: "kernels", make: (m) => () => m.nbody?.(some(100), 60) },
  hash64: { stem: "kernels", make: (m) => () => m.hash64?.(some(1000000)) },
  sorted: {
    stem: "kernels",
    make: (m) => {
      const xs = m.__perasHeap.array("f64", floats);
      return () => {
        xs.view().set(floats);
        return m.sorted?.(xs);
      };
    },
  },
  mandel: { stem: "kernels", make: (m) => () => m.mandel?.(check ? 16 : 200) },
  hand: {
    stem: "matter",
    make: (m) => {
      const out = m.__perasHeap.array("u16", 4 * some(16384));
      return () => {
        m.hand?.(out, some(16384));
        return hashed(out.view());
      };
    },
  },
  cave: {
    stem: "cave",
    make: (m) => {
      const px = m.__perasHeap.array("i32", 480 * 270);
      let t = 0;
      return () => {
        m.draw?.(px, t++, 0);
        return hashed(px.view());
      };
    },
  },
  pond: {
    stem: "pond",
    make: (m) => {
      const [w, h] = check ? [32, 18] : [192, 108];
      const px = m.__perasHeap.array("i32", w * h);
      const depth = m.__perasHeap.array("f64", w * h);
      const light = m.__perasHeap.array("f64", 3 * w * h);
      let t = 0;
      return () => [m.render?.(px, depth, light, w, h, 12, t++), hashed(px.view())];
    },
  },
  id: { stem: "calls", calls: 20000, make: (m) => many(some(20000), (i) => m.id?.(i)) },
  count: {
    stem: "calls",
    calls: 20000,
    make: (m) => many(some(20000), (i) => m.count?.(rows[i % rows.length])),
  },
  counts: { stem: "calls", calls: 10, make: (m) => many(some(10), () => m.counts?.(rows)) },
  sum: { stem: "calls", calls: 1, make: (m) => () => m.sum?.(list) },
};

/** @param {number} n @param {(i: number) => unknown} call */
function many(n, call) {
  return () => {
    let last;
    for (let i = 0; i < n; i++) last = call(i);
    return last;
  };
}
/** @param {Float64Array | Int32Array | Uint16Array} xs */
function hashed(xs) {
  let h = 0;
  for (const x of xs) h = (Math.imul(h, 31) + x) | 0;
  return h;
}

/** How many blocks a round of each program of production is: some 5 ms. In the
 * first run, kept in bench/errors/first, a round was one block of 0.4 to 1.3 ms,
 * and `words` differed from itself by 10 %. The second, in bench/errors/second,
 * is of a1 as it was first written.
 * @type {Record<string, number>} */
const TURNS = { tiny: 10, piece: 4, words: 14, render: 5 };
/** @type {{ part: string, programs: string[], versions: Version[], turns?: typeof TURNS }[]} */
const PARTS = [
  {
    part: "production",
    programs: ["tiny", "piece", "words", "render"],
    versions: ["before production", "now production"],
    turns: TURNS,
  },
  {
    part: "debug",
    programs: [
      "particles",
      "grayscale",
      "nbody",
      "hash64",
      "sorted",
      "mandel",
      "words",
      "render",
      "hand",
      "cave",
      "pond",
    ],
    versions: ["before debug", "now debug", "all debug"],
  },
  {
    part: "values, debug",
    programs: ["id", "count", "counts", "sum"],
    versions: ["before debug", "now debug"],
  },
  {
    part: "values, production",
    programs: ["id", "count", "counts", "sum"],
    versions: ["now production", "both production"],
  },
];

/** One run: each part's programs, every round's time by version, the first
 * version of a part twice, `again` its second copy. @param {number} k */
async function timed(k) {
  /** @type {Record<string, Record<string, Record<string, number[]>>>} */
  const out = {};
  for (const { part, programs, versions, turns = {} } of PARTS) {
    const names = [...versions, "again"];
    // Each run loads the versions from another one on (M061).
    const order = names.map((_, i) => names[(i + k) % names.length] ?? "");
    out[part] = {};
    for (const program of programs) {
      const { stem, make } = PROGRAMS[program] ?? { stem: "", make: () => () => undefined };
      /** @type {Map<string, () => unknown>} */
      const blocks = new Map();
      for (const [i, name] of order.entries())
        blocks.set(
          name,
          make(await load(name === "again" ? (versions[0] ?? "") : name, stem, 10 * k + i)),
        );
      const results = [...blocks].map(([name, block]) => [
        name,
        JSON.stringify(block(), (_, v) =>
          typeof v === "bigint" ? String(v) : /** @type {unknown} */ (v),
        ),
      ]);
      if (new Set(results.map(([, r]) => r)).size !== 1)
        throw new Error(
          `${part}, ${program}: the versions differ, ${JSON.stringify(results).slice(0, 400)}`,
        );
      /** @type {Record<string, number[]>} */
      const times = Object.fromEntries(names.map((n) => [n, []]));
      for (let round = -warm; round < rounds; round++)
        for (let i = 0; i < order.length; i++) {
          const name = order[(i + round + warm) % order.length] ?? "";
          const start = performance.now();
          for (let turn = 0; turn < (turns[program] ?? 1); turn++) blocks.get(name)?.();
          if (round >= 0) times[name]?.push(performance.now() - start);
        }
      /** @type {Record<string, Record<string, number[]>>} */ (out[part])[program] = times;
    }
  }
  return out;
}

if (runAt >= 0) {
  console.log(JSON.stringify(await timed(Number(args[runAt + 1]))));
  process.exit(0);
}
if (check) {
  await timed(0);
  console.log("bench-errors: every version builds and gives the same results.");
  process.exit(0);
}

/** @type {Record<string, Record<string, Record<string, number[]>>>[]} */
const runs = [];
for (const k of [0, 1, 2]) {
  /** @type {unknown} */
  const out = JSON.parse(run(process.execPath, [import.meta.filename, "--run", String(k)]));
  runs.push(/** @type {(typeof runs)[number]} */ (out));
  console.log(`run ${String(k + 1)} of 3 done`);
}

// The report.
/** Every round of the three runs. @param {string} part @param {string} program @param {string} version */
const all = (part, program, version) => runs.flatMap((r) => r[part]?.[program]?.[version] ?? []);
/** The median of the ratios round by round, and its interval.
 * @param {string} part @param {string} program @param {string} version @param {string} to */
const against = (part, program, version, to) =>
  bootstrapMedian(ratios(all(part, program, version), all(part, program, to)));
const x = (/** @type {number} */ n) => n.toFixed(3);
/** @param {{ median: number, low: number, high: number }} b */
const shown = (b) => `${x(b.median)} (${x(b.low)} to ${x(b.high)})`;
/** The smallest effect the A/A of a program tells from nothing, the widest of
 * its three runs. @param {string} part @param {string} program @param {string} first */
const least = (part, program, first) =>
  Math.max(
    ...runs.map((r) => {
      const [a, b] = [r[part]?.[program]?.again ?? [], r[part]?.[program]?.[first] ?? []];
      const { low, high } = bootstrapMedian(ratios(a, b));
      return Math.max(Math.abs(low - 1), Math.abs(high - 1));
    }),
  );
/** Nanoseconds a call, the median. @param {string} part @param {string} program @param {string} version */
const each = (part, program, version) =>
  (median(all(part, program, version)) * 1e6) /
  ((PROGRAMS[program]?.calls ?? 1) * (part === "production" ? (TURNS[program] ?? 1) : 1));

/** @type {Record<string, { js: number, gzip: number, wasm: number }>} */
const bytes = {};
for (const name of ["before production", "now production", "both production"]) {
  const js = readFileSync(join(folder(name), "calls.js"));
  const wasm = readFileSync(join(folder(name), "calls.wasm"));
  bytes[name] = { js: js.length, gzip: gzipSync(js, { level: 9 }).length, wasm: wasm.length };
}

/** @param {string[]} head @param {string[][]} body */
const table = (head, body) =>
  [head, head.map(() => "---"), ...body].map((r) => `| ${r.join(" | ")} |`).join("\n");
const production = PARTS[0]?.programs ?? [];
const debug = PARTS[1]?.programs ?? [];
const values = PARTS[2]?.programs ?? [];
const nowDebug = debug.map((p) => against("debug", p, "now debug", "before debug"));
const allDebug = debug.map((p) => against("debug", p, "all debug", "before debug"));
const middle = (/** @type {{ median: number }[]} */ bs) => median(bs.map((b) => b.median));
const machine = `${cpus()[0]?.model ?? "?"}, ${String(cpus().length)} threads, Node ${process.versions.node} (V8 ${process.versions.v8})`;
const shas = {
  proto: PROTO,
  before: run("git", ["rev-parse", "--short", BEFORE]),
  now: run("git", ["rev-parse", "--short", NOW]),
};
const report = `# Three errors no longer silent: the measure

Generated by \`node scripts/bench-errors.mjs\` ([decision 0093](../../docs/en/decisions/0093-errors-no-longer-silent.md)), on ${new Date().toISOString().slice(0, 10)}: ${machine}. perasc before at ${shas.before}, now at ${shas.now}, and at ${shas.proto} the two options not chosen. Three runs of ${String(rounds)} rounds, ${String(warm)} of warm-up before each not counted; a ratio is the median of the ratios round by round, its 95 % interval beside it, "least" the smallest effect the A/A of its rounds tells from nothing.

## A production build, the calls an error stops given their blocks back

${table(
  ["program", "before, ms a round", "now / before", "least", "before, ns a call", "now, ns a call"],
  production.map((p) => [
    p,
    median(all("production", p, "before production")).toFixed(2),
    shown(against("production", p, "now production", "before production")),
    x(least("production", p, "before production")),
    PROGRAMS[p]?.calls ? each("production", p, "before production").toFixed(0) : "",
    PROGRAMS[p]?.calls ? each("production", p, "now production").toFixed(0) : "",
  ]),
)}

## A debug build, everything against the one before

${table(
  ["program", "before, ms", "now / before (c2)", "every read looked at / before (c1)", "least"],
  debug.map((p, i) => [
    p,
    median(all("debug", p, "before debug")).toFixed(2),
    shown(nowDebug[i] ?? { median: 0, low: 0, high: 0 }),
    shown(allDebug[i] ?? { median: 0, low: 0, high: 0 }),
    x(least("debug", p, "before debug")),
  ]),
)}

The median program: ${x(middle(nowDebug))} now, ${x(middle(allDebug))} with every read looked at.

## A call given values, in nanoseconds

${table(
  [
    "call",
    "debug, before",
    "debug, now (b1)",
    "production, now",
    "production, refused too (b2)",
    "b2 / now",
  ],
  values.map((p) => [
    p,
    each("values, debug", p, "before debug").toFixed(0),
    each("values, debug", p, "now debug").toFixed(0),
    each("values, production", p, "now production").toFixed(0),
    each("values, production", p, "both production").toFixed(0),
    shown(against("values, production", p, "both production", "now production")),
  ]),
)}

## Bytes of \`calls.peras\` in production

${table(
  ["build", "loader", "loader, compressed", ".wasm"],
  Object.entries(bytes).map(([name, b]) => [name, String(b.js), String(b.gzip), String(b.wasm)]),
)}
`;
writeFileSync(join(bench, "RESULTS.md"), report);
writeFileSync(
  join(bench, "results.json"),
  `${JSON.stringify({ machine, before: shas.before, now: shas.now, rounds, warm, bytes, runs }, (_, v) => (typeof v === "number" ? Number(v.toFixed(5)) : /** @type {unknown} */ (v)))}\n`,
);
run("pnpm", [
  "exec",
  "prettier",
  "--write",
  join(bench, "RESULTS.md"),
  join(bench, "results.json"),
]);
console.log(report);
