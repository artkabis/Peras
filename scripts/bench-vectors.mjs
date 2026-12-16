// Decision 0078, vectors written by hand: its registered measure in Node.
// With --floors, W2's floor: the dot product and the sum of squares of two
// arrays of f32 (bench/vectors/dot.peras, Peras today, built for production,
// `--allocator tlsf`, twice: v0 and v0′, the A/A control, finding M042),
// against F (bench/vectors/dot-floor.wat, written by hand, four partial sums
// in one f32x4). In one process:
//   1. The same result: v0 gives the sum in the order its loop adds, F the
//      four partial sums added lane by lane; each compared with the same
//      order computed here in f32 (Math.fround at each step), before any time.
//   2. Time: each version runs dot then sumsq, `reps` times a round, run
//      twice before it is timed (the warm-up); the order alternated round by
//      round; --rounds rounds (21) in --runs runs (3); the ratios to v0 round
//      by round, their median and 95 % interval by bootstrap
//      (scripts/stats.mjs).
//   3. Bytes shipped: each module's size.
//
// Usage: node scripts/bench-vectors.mjs --floors [--check] [--rounds N] [--runs N]
//        --check: 2^12 elements, one round, one run, nothing written.
// Writes bench/vectors/dot-floors.json (every round's raw time) and
// DOT-FLOORS.md, unless --check.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const argv = process.argv.slice(2);
const known = ["--check", "--floors", "--rounds", "--runs"];
for (const [i, a] of argv.entries())
  if (!known.includes(a) && !["--rounds", "--runs"].includes(argv[i - 1] ?? ""))
    throw new Error(`bench-vectors: unknown argument ${a}`);
if (!argv.includes("--floors"))
  throw new Error("bench-vectors: only --floors is registered so far (decision 0078)");
const arg = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? (argv[i + 1] ?? fallback) : fallback;
};
const check = argv.includes("--check");
const ROUNDS = check ? 1 : Number(arg("--rounds", "21"));
const RUNS = check ? 1 : Number(arg("--runs", "3"));
const N = check ? 1 << 12 : 1 << 20;
const REPS = check ? 2 : 20;
const root = join(import.meta.dirname, "..");
const work = join(root, "target", "bench-vectors");
const out = join(root, "bench", "vectors");
const perasc = join(root, "target", "release", "perasc");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

/** @param {string} cmd @param {string[]} args */
function sh(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: "utf8", cwd: root });
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
}

for (const dir of ["v0", "v0b"])
  sh(perasc, [
    "build",
    join(out, "dot.peras"),
    "--out",
    join(work, dir),
    "--allocator",
    "tlsf",
    "--color",
    "never",
  ]);
sh("cargo", [
  "run",
  "--release",
  "-q",
  "-p",
  "perasc-runtime",
  "--example",
  "wat2wasm",
  "--",
  join(out, "dot-floor.wat"),
  join(work, "f.wasm"),
]);

/** The inputs, the same for every version. @param {number} i */
const inA = (i) => Math.fround((((i * 7919) % 1000) - 500) / 1000);
/** @param {number} i */
const inB = (i) => Math.fround((((i * 104729) % 997) - 498) / 997);

// The results each version must give, in f32, in its own order.
let scalarDot = 0;
let scalarSq = 0;
for (let i = 0; i < N; i++) {
  scalarDot = Math.fround(scalarDot + Math.fround(inA(i) * inB(i)));
  scalarSq = Math.fround(scalarSq + Math.fround(inA(i) * inA(i)));
}
const laneDot = [0, 0, 0, 0];
const laneSq = [0, 0, 0, 0];
for (let i = 0; i < N; i++) {
  const k = i % 4;
  laneDot[k] = Math.fround((laneDot[k] ?? 0) + Math.fround(inA(i) * inB(i)));
  laneSq[k] = Math.fround((laneSq[k] ?? 0) + Math.fround(inA(i) * inA(i)));
}
/** @param {number[]} l */
const added = (l) =>
  Math.fround(Math.fround(Math.fround((l[0] ?? 0) + (l[1] ?? 0)) + (l[2] ?? 0)) + (l[3] ?? 0));

/** @typedef {{ run: () => number, want: number }} Version */
/** @typedef {{ dot: (a: unknown, b: unknown) => number, sumsq: (a: unknown) => number, __perasHeap: { array: (k: string, n: number) => { view: () => Float32Array } } }} PerasModule */

/** Peras: its arrays made in the module's memory, lent at each call. @param {string} dir @returns {Promise<Version>} */
async function peras(dir) {
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(join(work, dir, "dot.js")).href);
  const m = /** @type {PerasModule} */ (loaded);
  const a = m.__perasHeap.array("f32", N);
  const b = m.__perasHeap.array("f32", N);
  const va = a.view();
  const vb = b.view();
  for (let i = 0; i < N; i++) {
    va[i] = inA(i);
    vb[i] = inB(i);
  }
  return {
    run: () => m.dot(a, b) + m.sumsq(a),
    want: Math.fround(scalarDot) + Math.fround(scalarSq),
  };
}

/** F: the floor, its arrays at fixed offsets of its memory. @returns {Promise<Version>} */
async function floor() {
  // The WebAssembly global, typed for what this script uses.
  /** @typedef {{ instantiate(bytes: Uint8Array): Promise<{ instance: { exports: unknown } }> }} WasmApi */
  const global = /** @type {unknown} */ (Reflect.get(globalThis, "WebAssembly"));
  const { instance } = await /** @type {WasmApi} */ (global).instantiate(
    readFileSync(join(work, "f.wasm")),
  );
  const e =
    /** @type {{ memory: { buffer: ArrayBuffer }, dot: (a: number, b: number, n: number) => number, sumsq: (a: number, n: number) => number }} */ (
      instance.exports
    );
  const pa = 0;
  const pb = 4 * N;
  const f = new Float32Array(e.memory.buffer);
  for (let i = 0; i < N; i++) {
    f[i] = inA(i);
    f[N + i] = inB(i);
  }
  return {
    run: () => e.dot(pa, pb, N) + e.sumsq(pa, N),
    want: added(laneDot) + added(laneSq),
  };
}

/** @type {Record<string, Version>} */
const versions = { v0: await peras("v0"), "v0′": await peras("v0b"), F: await floor() };
for (const [name, v] of Object.entries(versions))
  for (let k = 0; k < 2; k++)
    if (v.run() !== v.want)
      throw new Error(`${name} gives ${String(v.run())}, its order gives ${String(v.want)}`);

/** @type {Record<string, number[][]>} */
const times = Object.fromEntries(Object.keys(versions).map((n) => [n, []]));
const names = Object.keys(versions);
for (let run = 0; run < RUNS; run++) {
  for (const n of names) times[n]?.push([]);
  for (let round = 0; round < ROUNDS; round++) {
    const order = (round + run) % 2 === 0 ? names : [...names].reverse();
    for (const n of order) {
      const v = /** @type {Version} */ (versions[n]);
      v.run();
      v.run();
      const t = performance.now();
      for (let k = 0; k < REPS; k++) v.run();
      times[n]?.[run]?.push(performance.now() - t);
    }
  }
  console.log(`run ${String(run + 1)} of ${String(RUNS)} done`);
}

const commit = sh("git", ["rev-parse", "--short", "HEAD"]).trim();
const machine = `${cpus()[0]?.model ?? "?"}, ${String(cpus().length)} cores`;
const base = times.v0 ?? [];
const bytes = {
  v0: statSync(join(work, "v0", "dot.wasm")).size + statSync(join(work, "v0", "dot.js")).size,
  F: statSync(join(work, "f.wasm")).size,
};
const rows = ["v0′", "F"].map((n) => {
  const all = (times[n] ?? []).flatMap((r, i) => ratios(r, base[i] ?? []));
  const byRun = (times[n] ?? []).map((r, i) => median(ratios(r, base[i] ?? [])).toFixed(3));
  const b = bootstrapMedian(all);
  return `| ${n} / v0 | ${byRun.join(", ")} | ${b.median.toFixed(3)} (${b.low.toFixed(3)} to ${b.high.toFixed(3)}) |`;
});
const text = [
  "# Decision 0078: W2's floor, a reduction of floats",
  "",
  `Generated by \`node scripts/bench-vectors.mjs --floors\`, for [decision 0078](../../docs/en/decisions/0078-vectors-written-by-hand.md), at \`${commit}\`: the dot product and the sum of squares of two arrays of ${N.toLocaleString("en")} f32, ${String(REPS)} calls of each a round, ${String(ROUNDS)} rounds in ${String(RUNS)} runs, the order alternated.`,
  "",
  `Machine: ${machine}; Node ${process.version}. Each version gave the sum its order of additions gives, twice, before it was timed. Bytes: v0 ${String(bytes.v0)} (its .wasm and .js), F ${String(bytes.F)}.`,
  "",
  "| Ratio of time | Median, by run | Median (95 % interval), all rounds |",
  "| --- | --- | --- |",
  ...rows,
  "",
].join("\n");
console.log(text);
if (!check) {
  writeFileSync(
    join(out, "dot-floors.json"),
    `${JSON.stringify({ commit, machine, node: process.version, n: N, reps: REPS, times })}\n`,
  );
  writeFileSync(join(out, "DOT-FLOORS.md"), text);
}
