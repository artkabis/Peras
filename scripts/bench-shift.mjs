// Decision 0079, `>>>`, the unsigned shift: its registered measure.
// bench/shift/shift.ts is the TypeScript the ports are written from (the
// game's mulberry32, Mnemosyne's lowbias32, the game's noise from a seed);
// bench/shift/u0.peras, u1.peras and u2.peras its ports under each option,
// u2 built with PERAS_PROTO_SHR=u2. In one process:
//   1. Right: every port gives TypeScript's results for 10^5 inputs and the
//      edge cases (0, -1, 2^31 - 1, -2^31…), owned with the debug and the
//      TLSF allocators, and managed (the same text as a .apeiron).
//   2. Ease: per port, the tokens changed from the TypeScript (an edit
//      distance on the tokens of each function's body), and its lines.
//   3. Speed: mulberry32 and lowbias32, 10^6 calls a round, owned for
//      production, u0 built twice (the A/A control); the order alternated;
//      --rounds rounds (21) in --runs runs (3); the ratios to u0 round by
//      round, their median and 95 % interval (scripts/stats.mjs).
//   4. Bytes: each owned module's .wasm.
//
// The decision landed u1, the owner's choice, at the next commit after
// `1d03d61`: the compiler no longer reads PERAS_PROTO_SHR, and u2's port,
// kept as written, no longer builds; this script measures u0 and u1. To
// measure u2 again, run it at `1d03d61`.
//
// Usage: node scripts/bench-shift.mjs [--check] [--rounds N] [--runs N]
//        --check: 10^3 inputs, 10^4 calls, one round, one run, nothing written.
// Writes bench/shift/results.json (every round's raw time) and RESULTS.md,
// unless --check.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const argv = process.argv.slice(2);
const known = ["--check", "--rounds", "--runs"];
for (const [i, a] of argv.entries())
  if (!known.includes(a) && !["--rounds", "--runs"].includes(argv[i - 1] ?? ""))
    throw new Error(`bench-shift: unknown argument ${a}`);
const arg = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? (argv[i + 1] ?? fallback) : fallback;
};
const check = argv.includes("--check");
const ROUNDS = check ? 1 : Number(arg("--rounds", "21"));
const RUNS = check ? 1 : Number(arg("--runs", "3"));
const INPUTS = check ? 1000 : 100000;
const CALLS = check ? 10000 : 1000000;
const root = join(import.meta.dirname, "..");
const dir = join(root, "bench", "shift");
const work = join(root, "target", "bench-shift");
const perasc = join(root, "target", "release", "perasc");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

/** @param {string} cmd @param {string[]} args @param {Record<string, string>} [extra] */
function sh(cmd, args, extra = {}) {
  /** @type {Record<string, string | undefined>} */
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!k.startsWith("PERAS_PROTO_")) env[k] = v;
  const r = spawnSync(cmd, args, { encoding: "utf8", cwd: root, env: { ...env, ...extra } });
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
}

const OPTIONS = ["u0", "u1"];
/** The port of an option built in a mode. @param {string} option @param {string} tag @param {string[]} flags @param {string} ext */
function build(option, tag, flags, ext) {
  const out = join(work, tag);
  mkdirSync(out, { recursive: true });
  const source = join(out, `shift${ext}`);
  copyFileSync(join(dir, `${option}.peras`), source);
  sh(perasc, ["build", source, "--out", out, "--color", "never", ...flags]);
  return join(out, "shift.js");
}

// The TypeScript, transpiled as written.
const tsPath = join(work, "shift-ts.mjs");
writeFileSync(
  tsPath,
  ts.transpileModule(readFileSync(join(dir, "shift.ts"), "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText,
);

/** @typedef {{ mulberry32(x: number): number, lowbias32(x: number): number, noise(x: number): number }} Shift */
/** @param {string} file @returns {Promise<Shift>} */
async function load(file) {
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(file).href);
  return /** @type {Shift} */ (loaded);
}
const reference = await load(tsPath);

// 1. Right.
const inputs = [0, -1, 1, 2147483647, -2147483648, 917, 0x6d2b79f5];
let s = 12345;
while (inputs.length < INPUTS) {
  s = (Math.imul(s, 1664525) + 1013904223) | 0;
  inputs.push(s);
}
/** @type {Record<string, string>} */
const right = {};
for (const option of OPTIONS)
  for (const [mode, flags, ext] of /** @type {[string, string[], string][]} */ ([
    ["debug", [], ".peras"],
    ["tlsf", ["--allocator", "tlsf"], ".peras"],
    ["managed", [], ".apeiron"],
  ])) {
    const m = await load(build(option, `${option}-${mode}`, flags, ext));
    let differ = 0;
    for (const x of inputs) {
      if (m.mulberry32(x) !== reference.mulberry32(x)) differ++;
      if (m.lowbias32(x >>> 0) !== reference.lowbias32(x)) differ++;
      if (m.noise(x) !== reference.noise(x)) differ++;
    }
    if (differ > 0) throw new Error(`${option}, ${mode}: ${String(differ)} results differ`);
    right[`${option} ${mode}`] = `${String(inputs.length * 3)} equal`;
  }

// 2. Ease: tokens of each function's body, then an edit distance.
/** @param {string} text */
const tokens = (text) =>
  text
    .replace(/\/\/[^\n]*/g, "")
    .match(/0x[0-9a-fA-F]+|[0-9]+(\.[0-9]+)?|[A-Za-z_$][A-Za-z0-9_$]*|>>>|>>|<<|[^\s\w]/g) ?? [];
/** @param {string[]} a @param {string[]} b */
function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row.push(
        Math.min(
          (prev[j] ?? 0) + 1,
          (row[j - 1] ?? 0) + 1,
          (prev[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
        ),
      );
    prev = row;
  }
  return prev[b.length] ?? 0;
}
/** The text of each function, by name. @param {string} text */
const functions = (text) => {
  /** @type {Record<string, string>} */
  const out = {};
  for (const m of text.matchAll(/(?:function|fn) (\w+)\(([^]*?)\n\}/g))
    out[m[1] ?? ""] = m[2] ?? "";
  return out;
};
const tsText = functions(readFileSync(join(dir, "shift.ts"), "utf8"));
/** @type {Record<string, Record<string, number>>} */
const ease = {};
for (const option of OPTIONS) {
  const ported = functions(readFileSync(join(dir, `${option}.peras`), "utf8"));
  /** @type {Record<string, number>} */
  const changed = {};
  for (const name of ["mulberry32", "lowbias32", "noise"])
    changed[name] = distance(tokens(tsText[name] ?? ""), tokens(ported[name] ?? ""));
  ease[option] = changed;
}

// 3. Speed and 4. bytes.
/** @type {Record<string, Shift>} */
const timed = {};
/** @type {Record<string, number>} */
const bytes = {};
for (const [name, option] of /** @type {[string, string][]} */ ([
  ["u0", "u0"],
  ["u0′", "u0"],
  ["u1", "u1"],
])) {
  const tag = `time-${name === "u0′" ? "u0b" : name}`;
  const file = build(option, tag, ["--allocator", "tlsf"], ".peras");
  timed[name] = await load(file);
  bytes[name] = statSync(file.replace(".js", ".wasm")).size;
}
/** @type {Record<string, Record<string, number[][]>>} */
const times = {};
const names = Object.keys(timed);
for (const f of /** @type {const} */ (["mulberry32", "lowbias32"])) {
  /** @type {Record<string, number[][]>} */
  const t = Object.fromEntries(names.map((n) => [n, []]));
  for (let run = 0; run < RUNS; run++) {
    for (const n of names) t[n]?.push([]);
    for (let round = 0; round < ROUNDS; round++) {
      const order = (round + run) % 2 === 0 ? names : [...names].reverse();
      for (const n of order) {
        const m = /** @type {Shift} */ (timed[n]);
        let sink = 0;
        for (let k = 0; k < 2000; k++) sink += m[f](k);
        const start = performance.now();
        for (let k = 0; k < CALLS; k++) sink += m[f](k);
        t[n]?.[run]?.push(performance.now() - start);
        if (Number.isNaN(sink)) throw new Error("the sum is not a number");
      }
    }
  }
  times[f] = t;
  console.log(`${f}: timed`);
}

const commit = sh("git", ["rev-parse", "--short", "HEAD"]).trim();
const machine = `${cpus()[0]?.model ?? "?"}, ${String(cpus().length)} cores`;
const lines = [
  "# Decision 0079: `>>>`, the options",
  "",
  `Generated by \`node scripts/bench-shift.mjs\`, for [decision 0079](../../docs/en/decisions/0079-unsigned-shift.md), at \`${commit}\`. Machine: ${machine}; Node ${process.version}.`,
  "",
  "## Right",
  "",
  "| Port, mode | Results equal to TypeScript's |",
  "| --- | --- |",
  ...Object.entries(right).map(([k, v]) => `| ${k} | ${v} |`),
  "",
  "## Ease: tokens changed from the TypeScript",
  "",
  "| Option | mulberry32 | lowbias32 | noise | All |",
  "| --- | ---: | ---: | ---: | ---: |",
  ...OPTIONS.map((o) => {
    const e = ease[o] ?? {};
    const all = (e.mulberry32 ?? 0) + (e.lowbias32 ?? 0) + (e.noise ?? 0);
    return `| ${o} | ${String(e.mulberry32)} | ${String(e.lowbias32)} | ${String(e.noise)} | ${String(all)} |`;
  }),
  "",
  `## Speed, ${CALLS.toLocaleString("en")} calls a round, ${String(ROUNDS)} rounds in ${String(RUNS)} runs`,
  "",
  `Bytes of each .wasm: ${names.map((n) => `${n} ${String(bytes[n])}`).join(", ")}.`,
  "",
];
for (const [f, t] of Object.entries(times)) {
  const base = t.u0 ?? [];
  lines.push(
    `### ${f}`,
    "",
    "| Ratio of time | Median, by run | Median (95 % interval) |",
    "| --- | --- | --- |",
  );
  for (const n of names) {
    if (n === "u0") continue;
    const all = (t[n] ?? []).flatMap((r, i) => ratios(r, base[i] ?? []));
    const byRun = (t[n] ?? []).map((r, i) => median(ratios(r, base[i] ?? [])).toFixed(3));
    const b = bootstrapMedian(all);
    lines.push(
      `| ${n} / u0 | ${byRun.join(", ")} | ${b.median.toFixed(3)} (${b.low.toFixed(3)} to ${b.high.toFixed(3)}) |`,
    );
  }
  lines.push("");
}
const text = lines.join("\n");
console.log(text);
if (!check) {
  writeFileSync(
    join(dir, "results.json"),
    `${JSON.stringify({ commit, machine, node: process.version, rounds: ROUNDS, runs: RUNS, calls: CALLS, right, ease, bytes, times })}\n`,
  );
  writeFileSync(join(dir, "RESULTS.md"), text);
}
