// Decision 0059, generics and methods across files, point 2: a program in two
// files and the same program in one compile to modules whose run takes the
// same time. bench/generics/main.peras imports a generic stack from
// bench/generics/lib/stack.peras and uses it with numbers and strings (step
// (b), b1); bench/generics/local.peras, with a structure and an enumeration
// of its own (b2, `--program local`). The one-file program is both files
// joined, the import taken out. Each built for production (TLSF,
// finding M029); in Node, in one process (finding M017): rounds alternating
// their order, the one-file module timed against itself (A/A), three runs,
// a warm-up discarded; each over the one-file module round by round, the
// median of the ratios and its 95 % interval. The results are checked
// equal first.
//
// Usage: node scripts/bench-generics.mjs [--check] [--program main|local]
//        [--rounds N] [--runs N]
//        --check: one round, one run, the results checked, nothing written;
//        both programs unless --program names one.
// Writes bench/generics/results.json and RESULTS.md for main, and
// results-local.json and RESULTS-local.md for local, unless --check.

import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const check = process.argv.includes("--check");
/** @param {string} flag @param {number} fallback */
const number = (flag, fallback) => {
  const at = process.argv.indexOf(flag);
  return at < 0 ? fallback : Number(process.argv[at + 1]);
};
const ROUNDS = check ? 1 : number("--rounds", 21);
const RUNS = check ? 1 : number("--runs", 3);
const N = check ? 1000 : 200_000;
const named = process.argv.indexOf("--program");
const PROGRAMS =
  named < 0 ? (check ? ["main", "local"] : ["main"]) : [process.argv[named + 1] ?? ""];
for (const p of PROGRAMS) {
  if (p !== "main" && p !== "local") throw new Error(`--program ${p}: main or local`);
}

const root = join(import.meta.dirname, "..");
const bench = join(root, "bench", "generics");
const out = join(root, "target", "bench-generics");
const perasc = join(root, "target", "release", "perasc");

/** @param {string} source @param {string} dir */
const build = (source, dir) => {
  const made = spawnSync(
    perasc,
    ["build", source, "--out", dir, "--allocator", "tlsf", "--color", "never"],
    { encoding: "utf8" },
  );
  if (made.status !== 0) throw new Error(`perasc ${source}: ${made.stderr}`);
};
/** @param {string} program */
const measure = async (program) => {
  build(join(bench, `${program}.peras`), join(out, program, "two"));
  mkdirSync(join(out, program, "one-src"), { recursive: true });
  const joined = [
    readFileSync(join(bench, "lib", "stack.peras"), "utf8"),
    readFileSync(join(bench, `${program}.peras`), "utf8").replace(
      'import { Stack } from "./lib/stack.peras";\n',
      "",
    ),
  ].join("\n");
  writeFileSync(join(out, program, "one-src", `${program}.peras`), joined);
  build(join(out, program, "one-src", `${program}.peras`), join(out, program, "one"));

  /** @typedef {(n: number) => number} Run */
  /** @param {string} dir @returns {Promise<Run>} */
  const load = async (dir) => {
    /** @type {unknown} */
    const loaded = await import(pathToFileURL(join(out, program, dir, `${program}.js`)).href);
    return /** @type {{ run: Run }} */ (loaded).run;
  };
  const two = await load("two");
  const one = await load("one");
  for (const n of [0, 1, 7, 40, N]) {
    if (two(n) !== one(n))
      throw new Error(`run(${String(n)}): two files ${String(two(n))}, one file ${String(one(n))}`);
  }

  /** @type {Record<string, () => number>} */
  const VERSIONS = { one: () => one(N), "one again": () => one(N), two: () => two(N) };
  const names = Object.keys(VERSIONS);
  /** @type {Record<string, number[]>} */
  const times = Object.fromEntries(names.map((n) => [n, /** @type {number[]} */ ([])]));
  /** @type {number[]} */
  const noise = [];
  for (let run = 0; run < RUNS; run++) {
    for (const n of names) VERSIONS[n]?.();
    /** @type {Record<string, number[]>} */
    const local = Object.fromEntries(names.map((n) => [n, /** @type {number[]} */ ([])]));
    for (let r = 0; r < ROUNDS; r++) {
      for (const n of r % 2 === 0 ? names : [...names].reverse()) {
        const t0 = performance.now();
        VERSIONS[n]?.();
        local[n]?.push(performance.now() - t0);
      }
    }
    for (const n of names) times[n]?.push(...(local[n] ?? []));
    noise.push(bootstrapMedian(ratios(local["one again"] ?? [], local.one ?? [])).halfWidth);
  }

  /** @param {{ median: number, low: number, high: number }} c */
  const ci = (c) => `${c.median.toFixed(3)} (${c.low.toFixed(3)} to ${c.high.toFixed(3)})`;
  const figures = Object.fromEntries(
    names.map((n) => [
      n,
      {
        over: bootstrapMedian(ratios(times[n] ?? [], times.one ?? [])),
        ms: median(times[n] ?? []),
      },
    ]),
  );
  const bytes = {
    two: statSync(join(out, program, "two", `${program}.wasm`)).size,
    one: statSync(join(out, program, "one", `${program}.wasm`)).size,
  };
  const lines = [
    program === "main"
      ? "# Generics and methods across files"
      : "# Generics and methods across files: a type of the importing file",
    "",
    `Generated by \`node scripts/bench-generics.mjs${program === "main" ? "" : " --program local"}\`, for [decision 0059](../../docs/en/decisions/0059-generics-and-methods-across-files.md). ${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores; Node ${process.version}; built for production; \`run(${String(N)})\`; ${String(ROUNDS)} rounds, ${String(RUNS)} runs.`,
    "",
    `The same results on \`run\` of 0, 1, 7, 40 and ${String(N)}. The modules: two files ${String(bytes.two)} bytes, one file ${String(bytes.one)}.`,
    "",
    "| Version | over one file | ms |",
    "| --- | --- | --- |",
    ...names.map(
      (n) =>
        `| ${n} | ${ci(figures[n]?.over ?? { median: 0, low: 0, high: 0 })} | ${(figures[n]?.ms ?? 0).toFixed(3)} |`,
    ),
    "",
    `The noise, one file against itself, each run's half-width: ${noise.map((x) => x.toFixed(3)).join(", ")}.`,
    "",
  ];
  console.log(lines.join("\n"));
  if (!check) {
    mkdirSync(bench, { recursive: true });
    writeFileSync(
      join(bench, program === "main" ? "results.json" : "results-local.json"),
      `${JSON.stringify({ n: N, rounds: ROUNDS, runs: RUNS, figures, noise, bytes })}\n`,
    );
    writeFileSync(
      join(bench, program === "main" ? "RESULTS.md" : "RESULTS-local.md"),
      `${lines.join("\n")}\n`,
    );
  }
};

for (const program of PROGRAMS) await measure(program);
