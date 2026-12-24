// Decision 0078, vectors written by hand: its registered measure in Node.
// Each Peras version is built for production (`--allocator tlsf`); v0, the
// program as Peras writes it today, is built twice, v0 and v0′, the A/A
// control (finding M042).
//   W2, a reduction of floats: the dot product and the sum of squares of two
//   arrays of f32 (bench/vectors/dot.peras, v0), against V1 (dot-v1.peras,
//   four partial sums in one f32x4) and F (dot-floor.wat, the floor written
//   by hand, the same four partial sums).
//   W3, a loop the vectorizer already takes: y = a·x + y over f32
//   (saxpy.peras, v0), against V1 (saxpy-v1.peras, its lanes by hand).
//   V1b, decision 0078's v1b: dot-v1b.peras and saxpy-v1b.peras, their loops
//   written i + 3 < xs.length so that their lanes' bounds are proved.
// With --floors, W2 alone with v0, v0′ and F (the floors, measured first).
// In one process:
//   1. The same result: each version gives, twice, what its order of
//      additions gives, computed here in f32 (Math.fround at each step), and
//      for W3 every element of y, before any time.
//   2. Time: each version runs its program `reps` times a round, run twice
//      before it is timed (the warm-up); the order alternated round by
//      round; --rounds rounds (21) in --runs runs (3); the ratios to v0
//      round by round, their median and 95 % interval by bootstrap
//      (scripts/stats.mjs).
//   3. Bytes shipped: each module's size.
//
// Usage: node scripts/bench-vectors.mjs [--floors] [--check] [--rounds N] [--runs N]
//        --check: 2^12 elements, one round, one run, nothing written.
// Writes bench/vectors/results.json (every round's raw time) and RESULTS.md,
// or dot-floors.json and DOT-FLOORS.md with --floors, unless --check.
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
const arg = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? (argv[i + 1] ?? fallback) : fallback;
};
const check = argv.includes("--check");
const floors = argv.includes("--floors");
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

/** A Peras version built for production. @param {string} file @param {string} dir */
function build(file, dir) {
  sh(perasc, [
    "build",
    join(out, file),
    "--out",
    join(work, dir),
    "--allocator",
    "tlsf",
    "--color",
    "never",
  ]);
  return join(work, dir, file.replace(".peras", ".js"));
}

/** The inputs, the same for every version. @param {number} i */
const inA = (i) => Math.fround((((i * 7919) % 1000) - 500) / 1000);
/** @param {number} i */
const inB = (i) => Math.fround((((i * 104729) % 997) - 498) / 997);

// W2's results, in f32, in each order.
let scalarDot = 0;
let scalarSq = 0;
const laneDot = [0, 0, 0, 0];
const laneSq = [0, 0, 0, 0];
for (let i = 0; i < N; i++) {
  const p = Math.fround(inA(i) * inB(i));
  const q = Math.fround(inA(i) * inA(i));
  scalarDot = Math.fround(scalarDot + p);
  scalarSq = Math.fround(scalarSq + q);
  laneDot[i % 4] = Math.fround((laneDot[i % 4] ?? 0) + p);
  laneSq[i % 4] = Math.fround((laneSq[i % 4] ?? 0) + q);
}
/** @param {number[]} l */
const added = (l) =>
  Math.fround(Math.fround(Math.fround((l[0] ?? 0) + (l[1] ?? 0)) + (l[2] ?? 0)) + (l[3] ?? 0));

/** @typedef {{ run: () => number, want: number }} Version */
/** @typedef {{ view: () => Float32Array }} Lent */
/** @typedef {{ dot: (a: Lent, b: Lent) => number, sumsq: (a: Lent) => number, saxpy: (k: number, x: Lent, y: Lent) => void, __perasHeap: { array: (k: string, n: number) => Lent } }} PerasModule */

/** @param {string} file @returns {Promise<PerasModule>} */
async function load(file) {
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(file).href);
  return /** @type {PerasModule} */ (loaded);
}

/** Two arrays made in the module's memory, filled with the inputs. @param {PerasModule} m */
function arrays(m) {
  const a = m.__perasHeap.array("f32", N);
  const b = m.__perasHeap.array("f32", N);
  const va = a.view();
  const vb = b.view();
  for (let i = 0; i < N; i++) {
    va[i] = inA(i);
    vb[i] = inB(i);
  }
  return { a, b };
}

/** W2 in Peras. @param {string} file @param {number} want @returns {Promise<Version>} */
async function dotPeras(file, want) {
  const m = await load(file);
  const { a, b } = arrays(m);
  return { run: () => m.dot(a, b) + m.sumsq(a), want };
}

/** W3 in Peras: every element of y checked after one call, then y set back;
 * timed, the call alone, y growing by a·x at each. @param {string} file @returns {Promise<Version>} */
async function saxpyPeras(file) {
  const m = await load(file);
  const { a, b } = arrays(m);
  m.saxpy(0.75, a, b);
  const v = b.view();
  for (let i = 0; i < N; i++) {
    const want = Math.fround(Math.fround(Math.fround(0.75) * inA(i)) + inB(i));
    if (v[i] !== want)
      throw new Error(`${file}: y[${String(i)}] is ${String(v[i])}, not ${String(want)}`);
    v[i] = inB(i);
  }
  return {
    run: () => {
      m.saxpy(0.75, a, b);
      return 0;
    },
    want: 0,
  };
}

/** F: the floor, its arrays at fixed offsets of its memory. @returns {Promise<Version>} */
async function dotFloor() {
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
  const f = new Float32Array(e.memory.buffer);
  for (let i = 0; i < N; i++) {
    f[i] = inA(i);
    f[N + i] = inB(i);
  }
  return {
    run: () => e.dot(0, 4 * N, N) + e.sumsq(0, N),
    want: added(laneDot) + added(laneSq),
  };
}

const scalar = Math.fround(scalarDot) + Math.fround(scalarSq);
const lanes = added(laneDot) + added(laneSq);
/** @type {{ label: string, versions: Record<string, Version>, bytes: Record<string, number> }[]} */
const programs = [];
{
  const v0 = build("dot.peras", "dot-v0");
  const v0b = build("dot.peras", "dot-v0b");
  /** @type {Record<string, Version>} */
  const versions = { v0: await dotPeras(v0, scalar), "v0′": await dotPeras(v0b, scalar) };
  /** @type {Record<string, number>} */
  const bytes = { v0: statSync(v0.replace(".js", ".wasm")).size };
  if (!floors) {
    const v1 = build("dot-v1.peras", "dot-v1");
    versions.V1 = await dotPeras(v1, lanes);
    bytes.V1 = statSync(v1.replace(".js", ".wasm")).size;
    const v1b = build("dot-v1b.peras", "dot-v1b");
    versions.V1b = await dotPeras(v1b, lanes);
    bytes.V1b = statSync(v1b.replace(".js", ".wasm")).size;
  }
  versions.F = await dotFloor();
  bytes.F = statSync(join(work, "f.wasm")).size;
  programs.push({ label: "W2, a reduction of floats", versions, bytes });
}
if (!floors) {
  const v0 = build("saxpy.peras", "saxpy-v0");
  const v0b = build("saxpy.peras", "saxpy-v0b");
  const v1 = build("saxpy-v1.peras", "saxpy-v1");
  const v1b = build("saxpy-v1b.peras", "saxpy-v1b");
  programs.push({
    label: "W3, a loop the vectorizer takes",
    versions: {
      v0: await saxpyPeras(v0),
      "v0′": await saxpyPeras(v0b),
      V1: await saxpyPeras(v1),
      V1b: await saxpyPeras(v1b),
    },
    bytes: {
      v0: statSync(v0.replace(".js", ".wasm")).size,
      V1: statSync(v1.replace(".js", ".wasm")).size,
      V1b: statSync(v1b.replace(".js", ".wasm")).size,
    },
  });
}

for (const p of programs)
  for (const [name, v] of Object.entries(p.versions))
    for (let k = 0; k < 2; k++) {
      const got = v.run();
      if (got !== v.want)
        throw new Error(`${p.label}, ${name}: ${String(got)}, its order gives ${String(v.want)}`);
    }

const commit = sh("git", ["rev-parse", "--short", "HEAD"]).trim();
const machine = `${cpus()[0]?.model ?? "?"}, ${String(cpus().length)} cores`;
/** @type {Record<string, Record<string, number[][]>>} */
const record = {};
const lines = [];
for (const p of programs) {
  const names = Object.keys(p.versions);
  /** @type {Record<string, number[][]>} */
  const times = Object.fromEntries(names.map((n) => [n, []]));
  for (let run = 0; run < RUNS; run++) {
    for (const n of names) times[n]?.push([]);
    for (let round = 0; round < ROUNDS; round++) {
      const order = (round + run) % 2 === 0 ? names : [...names].reverse();
      for (const n of order) {
        const v = /** @type {Version} */ (p.versions[n]);
        v.run();
        v.run();
        const t = performance.now();
        for (let k = 0; k < REPS; k++) v.run();
        times[n]?.[run]?.push(performance.now() - t);
      }
    }
    console.log(`${p.label}: run ${String(run + 1)} of ${String(RUNS)} done`);
  }
  record[p.label] = times;
  const base = times.v0 ?? [];
  lines.push(
    `### ${p.label}`,
    "",
    `Bytes of each module's .wasm: ${Object.entries(p.bytes)
      .map(([n, b]) => `${n} ${String(b)}`)
      .join(", ")}.`,
    "",
    "| Ratio of time | Median, by run | Median (95 % interval), all rounds |",
    "| --- | --- | --- |",
  );
  for (const n of names) {
    if (n === "v0") continue;
    const all = (times[n] ?? []).flatMap((r, i) => ratios(r, base[i] ?? []));
    const byRun = (times[n] ?? []).map((r, i) => median(ratios(r, base[i] ?? [])).toFixed(3));
    const b = bootstrapMedian(all);
    lines.push(
      `| ${n} / v0 | ${byRun.join(", ")} | ${b.median.toFixed(3)} (${b.low.toFixed(3)} to ${b.high.toFixed(3)}) |`,
    );
  }
  lines.push("");
}
const text = [
  floors
    ? "# Decision 0078: W2's floor, a reduction of floats"
    : "# Decision 0078: the options, W2 and W3",
  "",
  `Generated by \`node scripts/bench-vectors.mjs${floors ? " --floors" : ""}\`, for [decision 0078](../../docs/en/decisions/0078-vectors-written-by-hand.md), at \`${commit}\`: arrays of ${N.toLocaleString("en")} f32, ${String(REPS)} calls a round, ${String(ROUNDS)} rounds in ${String(RUNS)} runs, the order alternated.`,
  "",
  `Machine: ${machine}; Node ${process.version}. Each version gave what its order of additions gives, twice, before it was timed.`,
  "",
  ...lines,
].join("\n");
console.log(text);
if (!check) {
  const stem = floors ? "dot-floors" : "results";
  writeFileSync(
    join(out, `${stem}.json`),
    `${JSON.stringify({ commit, machine, node: process.version, n: N, reps: REPS, times: record })}\n`,
  );
  writeFileSync(join(out, floors ? "DOT-FLOORS.md" : "RESULTS.md"), text);
}
