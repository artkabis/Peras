// Decision 0077, structures shared or copied in a managed module: its
// registered measure. W1 is decision 0046's A1 (bench/next/notes.ts and
// notes.apeiron, 2,000 notes), W2 the same notes then changed in place in a
// copy (bench/share/notes2.ts and notes2.apeiron). Each Peras version is
// built for production (`--allocator tlsf`) with PERAS_PROTO_SHARE set to its
// option (s0 today, s1 copy where taken, s2 share the types never changed in
// place, s3 copy on write); with --floors, W1 alone, against the floors
// written by hand from s0's module, each an exact replacement of its text:
// s2's floor, `copy()` of the notes written `notes.slice()`; s1's, s0 with
// `search`'s result copied as s1 would; s3's, s2's floor again (A1 writes no
// note, so no check is ever reached). Then, in Node, in one process:
//   1. The same result: every version gives the TypeScript's, twice.
//   2. Time: the TypeScript, each version and the TypeScript again (the A/A
//      control, finding M042), the order alternated round by round, each
//      version run twice before it is timed (the warm-up); --rounds rounds
//      (21) in --runs runs (3); the median of the ratios to the TypeScript,
//      round by round, and its 95 % interval by bootstrap (scripts/stats.mjs).
//   3. Memory: the JavaScript heap retained after `run`, after a forced
//      collection, in bytes. Bytes shipped: each module's size.
// Before them, W3 (bench/share/probe.apeiron, finding F357's cases and the
// ways a write reaches a structure): each option's managed module gives the
// owned module's results, or the run stops; s0's, known wrong, is recorded.
//
// Usage: node scripts/bench-share.mjs [--check] [--floors] [--options s0,s1,s2,s3]
//        [--rounds N] [--runs N]
//        --check: small sizes, one round, one run, nothing written.
// The decision landed s2 at the next commit after `27e623b`, and the compiler
// no longer reads PERAS_PROTO_SHARE: every option now builds s2's module. To
// measure the options again, run this script at `27e623b`.
// Writes bench/share/results.json (every round's raw time) and RESULTS.md, or
// floors.json and FLOORS.md with --floors, unless --check.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const argv = process.argv.slice(2);
const known = ["--check", "--floors", "--options", "--rounds", "--runs"];
for (const a of argv)
  if (a.startsWith("--") && !known.includes(a)) throw new Error(`unknown argument ${a}`);
const arg = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? (argv[i + 1] ?? fallback) : fallback;
};
const check = argv.includes("--check");
const floors = argv.includes("--floors");
const ROUNDS = check ? 1 : Number(arg("--rounds", "21"));
const RUNS = check ? 1 : Number(arg("--runs", "3"));
const OPTIONS = arg("--options", "s0,s1,s2,s3").split(",");
const root = join(import.meta.dirname, "..");
const work = join(root, "target", "bench-share");
const out = join(root, "bench", "share");
const perasc = join(root, "target", "release", "perasc");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

setFlagsFromString("--expose-gc");
/** @type {unknown} */
const gcAny = runInNewContext("gc");
const gc = /** @type {() => void} */ (gcAny);

/** @typedef {{ run(n: number): string }} Program */

/** @param {string} file @param {string} tag */
function transpile(file, tag) {
  const source = readFileSync(join(root, file), "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  const path = join(work, `${tag}.mjs`);
  writeFileSync(path, js);
  return path;
}

/** The Peras version under an option, built for production. @param {string} file @param {string} tag @param {string} option */
function build(file, tag, option) {
  const dir = join(work, tag);
  /** @type {Record<string, string | undefined>} */
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!k.startsWith("PERAS_PROTO_")) env[k] = v;
  env.PERAS_PROTO_SHARE = option;
  const r = spawnSync(
    perasc,
    ["build", join(root, file), "--out", dir, "--allocator", "tlsf", "--color", "never"],
    {
      encoding: "utf8",
      env,
    },
  );
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${tag}: ${r.stderr}`);
  const name = file.split("/").pop()?.replace(".apeiron", "") ?? "";
  return join(dir, `${name}.js`);
}

const DEEP =
  "notes.map(($c0) => ({ id: $c0.id, title: $c0.title, body: $c0.body, tags: $c0.tags.slice(), updated: $c0.updated }))";
/** A floor: s0's module with one exact replacement. @param {string} from @param {string} tag @param {string} old @param {string} now */
function floor(from, tag, old, now) {
  const text = readFileSync(from, "utf8");
  if (text.split(old).length !== 2)
    throw new Error(`${tag}: the text to replace is not there once`);
  const path = from.replace(/\.js$/, `-${tag}.js`);
  writeFileSync(path, text.replace(old, now));
  return path;
}

const programs = [
  {
    label: "W1, A1, the notes",
    ts: "bench/next/notes.ts",
    peras: "bench/next/notes.apeiron",
    size: 2000,
    small: 200,
  },
  {
    label: "W2, notes changed in a copy",
    ts: "bench/share/notes2.ts",
    peras: "bench/share/notes2.apeiron",
    size: 2000,
    small: 200,
  },
].filter((_, i) => !floors || i === 0);

/** @type {Record<string, unknown>} */
const record = {
  commit: "",
  machine: "",
  node: process.version,
  rust: "",
  rounds: ROUNDS,
  runs: RUNS,
  programs: {},
};
record.commit = spawnSync("git", ["rev-parse", "--short", "HEAD"], {
  encoding: "utf8",
  cwd: root,
}).stdout.trim();
record.machine = `${cpus()[0]?.model ?? "?"}, ${String(cpus().length)} cores`;
record.rust = spawnSync("rustc", ["--version"], { encoding: "utf8" }).stdout.trim();
const lines = [];
if (!floors) {
  const probe = "bench/share/probe.apeiron";
  const dir = join(work, "w3-owned");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "probe.peras"), readFileSync(join(root, probe)));
  const r = spawnSync(
    perasc,
    ["build", join(dir, "probe.peras"), "--out", dir, "--color", "never"],
    {
      encoding: "utf8",
    },
  );
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`W3, owned: ${r.stderr}`);
  /** @typedef {{ default?: () => Promise<unknown>, probe(): string, written(): string }} Probe */
  /** @param {string} file */
  const results = async (file) => {
    /** @type {unknown} */
    const loaded = await import(pathToFileURL(file).href);
    const m = /** @type {Probe} */ (loaded);
    if (m.default !== undefined) await m.default();
    return `${m.probe()} / ${m.written()}`;
  };
  const owned = await results(join(dir, "probe.js"));
  /** @type {Record<string, string>} */
  const w3 = { owned };
  for (const o of OPTIONS) {
    w3[o] = await results(build(probe, `w3-${o}`, o));
    if (o !== "s0" && w3[o] !== owned)
      throw new Error(`W3: ${o} gives ${w3[o]}, the owned mode ${owned}`);
  }
  record.w3 = w3;
  lines.push("### W3, F357's cases", "", "| Version | Results |", "| --- | --- |");
  for (const [name, got] of Object.entries(w3)) lines.push(`| ${name} | ${got} |`);
  lines.push("");
}
for (const p of programs) {
  const n = check ? p.small : p.size;
  /** @type {[string, string][]} */
  const files = [
    ["TypeScript", transpile(p.ts, `${p.label.slice(0, 2)}-ts`)],
    ["TypeScript again", transpile(p.ts, `${p.label.slice(0, 2)}-ts-again`)],
  ];
  const s0 = build(p.peras, `${p.label.slice(0, 2)}-s0`, "s0");
  if (floors) {
    files.push(["s0", s0]);
    files.push([
      "s1's floor",
      floor(
        s0,
        "f1",
        "  return found;\n}",
        `  return found.map(($c0) => ({ id: $c0.id, title: $c0.title, body: $c0.body, tags: $c0.tags.slice(), updated: $c0.updated }));\n}`,
      ),
    ]);
    files.push(["s2's floor", floor(s0, "f2", DEEP, "notes.slice()")]);
    files.push(["s3's floor", floor(s0, "f3", DEEP, "notes.slice()")]);
  } else
    for (const o of OPTIONS)
      files.push([o, o === "s0" ? s0 : build(p.peras, `${p.label.slice(0, 2)}-${o}`, o)]);
  /** @type {Record<string, Program>} */
  const mods = {};
  for (const [name, file] of files) {
    /** @type {unknown} */
    const loaded = await import(pathToFileURL(file).href);
    mods[name] = /** @type {Program} */ (loaded);
  }
  const want = mods.TypeScript?.run(n);
  for (const [name] of files) {
    const a = mods[name]?.run(n);
    const b = mods[name]?.run(n);
    if (a !== want || b !== want)
      throw new Error(
        `${p.label}, ${name}: ${String(a)} then ${String(b)}, the TypeScript ${String(want)}`,
      );
  }
  /** @type {Record<string, number[][]>} */
  const times = {};
  for (const [name] of files) times[name] = [];
  for (let run = 0; run < RUNS; run++) {
    /** @type {Record<string, number[]>} */
    const t = {};
    for (const [name] of files) t[name] = [];
    for (let round = 0; round < ROUNDS; round++) {
      const order = round % 2 === 0 ? files : [...files].reverse();
      for (const [name] of order) {
        const m = mods[name];
        m?.run(n);
        m?.run(n);
        const start = performance.now();
        m?.run(n);
        t[name]?.push(performance.now() - start);
      }
    }
    for (const [name] of files) times[name]?.push(t[name] ?? []);
  }
  /** @type {Record<string, number>} */
  const retained = {};
  for (const [name] of files) {
    gc();
    const before = process.memoryUsage().heapUsed;
    const keep = mods[name]?.run(n);
    gc();
    retained[name] = process.memoryUsage().heapUsed - before;
    if (keep === undefined) throw new Error("no result");
  }
  /** @type {Record<string, number>} */
  const bytes = {};
  for (const [name, file] of files) bytes[name] = statSync(file).size;
  /** @type {Record<string, unknown>} */ (record.programs)[p.label] = {
    size: n,
    times,
    retained,
    bytes,
  };
  lines.push(
    `### ${p.label}, ${n.toLocaleString("en")}`,
    "",
    "| Version | Median of the ratios to the TypeScript, by run | 95 % interval, all rounds | Heap retained, bytes | Bytes shipped |",
    "| --- | --- | --- | ---: | ---: |",
  );
  const base = times.TypeScript ?? [];
  for (const [name] of files) {
    if (name === "TypeScript") continue;
    const all = (times[name] ?? []).flatMap((r, i) => ratios(r, base[i] ?? []));
    const byRun = (times[name] ?? [])
      .map((r, i) => median(ratios(r, base[i] ?? [])).toFixed(3))
      .join(", ");
    const b = bootstrapMedian(all);
    lines.push(
      `| ${name} | ${byRun} | ${b.median.toFixed(3)} (${b.low.toFixed(3)} to ${b.high.toFixed(3)}) | ${String(retained[name])} | ${String(bytes[name])} |`,
    );
  }
  lines.push("");
}
const head = [
  floors ? "# Decision 0077: the floors" : "# Decision 0077: the options",
  "",
  `Generated by \`node scripts/bench-share.mjs${floors ? " --floors" : ""}\`, for [decision 0077](../../docs/en/decisions/0077-structures-shared-or-copied.md), at \`${String(record.commit)}\`.`,
  "",
  `Machine: ${String(record.machine)}; Node ${process.version}; ${String(record.rust)}; ${String(ROUNDS)} rounds in ${String(RUNS)} runs; Peras built for production. Each version gives the TypeScript's result, twice.`,
  "",
];
console.log([...head, ...lines].join("\n"));
if (!check) {
  writeFileSync(
    join(out, floors ? "floors.json" : "results.json"),
    `${JSON.stringify(record, null, 1)}\n`,
  );
  writeFileSync(join(out, floors ? "FLOORS.md" : "RESULTS.md"), [...head, ...lines].join("\n"));
}
