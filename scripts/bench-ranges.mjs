// Decision 0088, ranges, filled arrays and the index: its registered measure.
// bench/ranges/programs.ts is the TypeScript; today.peras its port by i0, f0
// and r0; one.peras by i1, f1 and r1; two.peras by i1, f2 and r2; new.peras by
// what lands, i1 and f2. The prototypes of f1, r1 and r2 left the compiler:
// perasc at f560359 builds one.peras and two.peras, and timed them there
// (bench/ranges/first). Their tokens are still counted. In one process:
//   1. Right: each program equal to TypeScript's, owned on both allocators,
//      no block left, and managed, in debug and for production.
//   2. Ease: the tokens changed from the TypeScript (an edit distance), and
//      the tokens written, program by program.
//   3. Bytes: the owned module of each program alone, today's and the new.
//   4. Speed, production builds: TypeScript, today's and the new, each twice
//      (the A/A), the order alternated, --rounds rounds (21) in --runs runs
//      (8), every version loaded again at each, in another order (M061), a bootstrap's 95 % interval (scripts/stats.mjs).
//
// Usage: node scripts/bench-ranges.mjs [--check] [--rounds N] [--runs N] [--perasc path]
//        --check: 10^4 elements, one round, nothing written.
// Writes bench/ranges/results.json (every round's time) and RESULTS.md, unless
// --check.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const argv = process.argv.slice(2);
const valued = ["--rounds", "--runs", "--perasc"];
for (const [i, a] of argv.entries())
  if (a !== "--check" && !valued.includes(a) && !valued.includes(argv[i - 1] ?? ""))
    throw new Error(`bench-ranges: unknown argument ${a}`);
const arg = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? (argv[i + 1] ?? fallback) : fallback;
};
const check = argv.includes("--check");
const ROUNDS = check ? 1 : Number(arg("--rounds", "21"));
const RUNS = check ? 1 : Number(arg("--runs", "8"));
const SIZE = check ? 10000 : 1000000;
const root = join(import.meta.dirname, "..");
const perasc = arg("--perasc", join(root, "target", "release", "perasc"));
const dir = join(root, "bench", "ranges");
const work = join(root, "target", "bench-ranges");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
const read = (/** @type {string} */ name) => readFileSync(join(dir, name), "utf8");

/** @param {string} cmd @param {string[]} args */
function sh(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: "utf8", cwd: root });
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
}

/** The parts of the decision, and the programs of each. */
const PARTS = /** @type {const} */ ({
  "the index": ["weighted", "fixed", "third"],
  "filled arrays": ["zeros", "flags", "squares", "names", "small"],
  "a range": ["product", "triangle"],
});
const PROGRAMS = Object.values(PARTS).flat();
/** @typedef {typeof PROGRAMS[number]} Program */
/** @typedef {Record<Program, (n: number) => number> & { setup(n: number): number, __perasHeap?: { live(): number } }} Module */
/** @param {string} file @param {string} [query] @returns {Promise<Module>} */
const load = async (file, query = "") => {
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(file).href + query);
  const m = /** @type {Module} */ (loaded);
  m.setup(SIZE);
  return m;
};

const js = ts.transpileModule(read("programs.ts"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
for (const name of ["ts", "ts-again"]) writeFileSync(join(work, `${name}.mjs`), js);

/** The module's JavaScript. @param {string} tag @param {string} text @param {string} ext @param {string} allocator */
function build(tag, text, ext, allocator) {
  const out = join(work, tag);
  mkdirSync(out, { recursive: true });
  const file = join(out, `m${ext}`);
  writeFileSync(file, text);
  sh(perasc, ["build", file, "--out", out, "--color", "never", "--allocator", allocator]);
  return join(out, "m.js");
}
const today = read("today.peras");
const one = read("one.peras");
const two = read("two.peras");
const landed = read("new.peras");
const wasm = (/** @type {string} */ file) => readFileSync(file.replace(/js$/, "wasm"));
// 1. Right.
const reference = await load(join(work, "ts.mjs"));
/** @type {Record<string, string>} */
const right = {};
for (const [mode, allocator, ext] of /** @type {[string, string, string][]} */ ([
  ["debug", "debug", ".peras"],
  ["production", "tlsf", ".peras"],
  ["managed, debug", "debug", ".apeiron"],
  ["managed", "tlsf", ".apeiron"],
]))
  for (const [name, text] of /** @type {[string, string][]} */ ([
    ["today", today],
    ["new", landed],
  ])) {
    const m = await load(build(`right-${name}-${mode.replace(", ", "-")}`, text, ext, allocator));
    const before = m.__perasHeap?.live();
    for (const p of PROGRAMS)
      if (m[p](SIZE) !== reference[p](SIZE)) throw new Error(`${name}, ${mode}: ${p} differs`);
    if (m.__perasHeap?.live() !== before) throw new Error(`${name}, ${mode}: a block is left`);
    right[`${name}, ${mode}`] = `${String(PROGRAMS.length)} programs equal`;
  }

// 2. Ease, and 3. bytes.
/** @param {string} text */
const tokensOf = (text) =>
  text
    .replace(/\/\/[^\n]*/g, "")
    .match(/"(\\.|[^"])*"|0x[0-9a-fA-F]+|[0-9]+(\.[0-9]+)?|[A-Za-z_$][A-Za-z0-9_$]*|[^\s\w]/g) ??
  [];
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
/** The text of a program. @param {string} text @param {string} name */
const program = (text, name) =>
  new RegExp(`export (?:fn|function) ${name}\\([^]*?\\n\\}\\n`).exec(text)?.[0] ?? "";
const typescript = read("programs.ts");
const start = today.slice(0, today.indexOf("\nexport fn weighted"));
/** @type {Record<string, Record<string, { changed: number, written: number }>>} */
const ease = {};
/** @type {Record<string, { today: number, new: number }>} */
const bytes = {};
for (const p of PROGRAMS) {
  const reference = tokensOf(program(typescript, p));
  ease[p] = Object.fromEntries(
    Object.entries({ today, one, two }).map(([name, text]) => {
      const tokens = tokensOf(program(text, p));
      return [name, { changed: distance(reference, tokens), written: tokens.length }];
    }),
  );
  const size = (/** @type {string} */ tag, /** @type {string} */ text) =>
    wasm(build(`size-${tag}-${p}`, `${start}\n${program(text, p)}`, ".peras", "tlsf")).length;
  bytes[p] = { today: size("today", today), new: size("new", landed) };
}

// 4. Speed.
/** The file of each version timed. @type {[string, string][]} */
const versions = [
  ["TypeScript", join(work, "ts.mjs")],
  ["TypeScript′", join(work, "ts-again.mjs")],
];
for (const [name, text, ext] of /** @type {[string, string, string][]} */ ([
  ["owned today", today, ".peras"],
  ["owned today′", today, ".peras"],
  ["owned new", landed, ".peras"],
  ["managed today", today, ".apeiron"],
  ["managed today′", today, ".apeiron"],
  ["managed new", landed, ".apeiron"],
])) {
  const file = build(`time-${name.replace("′", "-b").replace(" ", "-")}`, text, ext, "tlsf");
  if (ext === ".apeiron" && readFileSync(file, "utf8").includes("$ov("))
    throw new Error("a debug build is timed (M084)");
  versions.push([name, file]);
}
const names = versions.map(([n]) => n);
/** @type {Record<string, Record<string, number[][]>>} */
const times = Object.fromEntries(
  PROGRAMS.map((p) => [p, Object.fromEntries(names.map((n) => [n, []]))]),
);
for (let run = 0; run < RUNS; run++) {
  // Every version loaded again, each run from another one: two instances of
  // one module do not time alike, by their place in the loading (M061).
  /** @type {Record<string, Module>} */
  const timed = {};
  for (let i = 0; i < versions.length; i++) {
    const [name, file] = versions[(i + run * 3) % versions.length] ?? ["", ""];
    timed[name] = await load(file, `?run=${String(run)}`);
  }
  for (const p of PROGRAMS) {
    const t = times[p] ?? {};
    for (const n of names) t[n]?.push([]);
    for (let round = -2; round < ROUNDS; round++) {
      const turn = ((round + 2 + run * 5) * 3) % names.length;
      const order = names.map((_, i) => names[(i + turn) % names.length] ?? "");
      if (round % 2 === 1) order.reverse();
      for (const n of order) {
        const from = performance.now();
        timed[n]?.[p](SIZE);
        const ms = performance.now() - from;
        if (round >= 0) t[n]?.[run]?.push(ms);
      }
    }
  }
}
/** @param {string} p @param {string} a @param {string} b */
const ratio = (p, a, b) => {
  const x = times[p]?.[a] ?? [];
  const y = times[p]?.[b] ?? [];
  return {
    ...bootstrapMedian(ratios(x.flat(), y.flat())),
    runs: x.map((r, i) => median(ratios(r, y[i] ?? []))),
  };
};
const PAIRS = /** @type {[string, string][]} */ ([
  ["TypeScript′", "TypeScript"],
  ["owned today′", "owned today"],
  ["owned new", "owned today"],
  ["owned new", "TypeScript"],
  ["managed today′", "managed today"],
  ["managed new", "managed today"],
  ["managed new", "TypeScript"],
]);
const speed = Object.fromEntries(
  PROGRAMS.map((p) => [
    p,
    Object.fromEntries(PAIRS.map(([a, b]) => [`${a} / ${b}`, ratio(p, a, b)])),
  ]),
);

const f3 = (/** @type {number} */ v) => v.toFixed(3);
/** @param {string[]} cells */
const line = (cells) => `| ${cells.join(" | ")} |`;
const sum = (
  /** @type {readonly string[]} */ ps,
  /** @type {string} */ v,
  /** @type {"changed" | "written"} */ k,
) => String(ps.reduce((s, p) => s + (ease[p]?.[v]?.[k] ?? 0), 0));
const report = [
  "# Decision 0088: ranges, filled arrays and the index",
  "",
  `Generated by \`node scripts/bench-ranges.mjs\`${check ? " --check" : ""}; ${cpus()[0]?.model ?? "?"}, ${String(cpus().length)} cores, Node ${process.versions.node}; commit \`${sh("git", ["rev-parse", "--short", "HEAD"]).trim()}\`; ${String(RUNS)} runs of ${String(ROUNDS)} rounds; ${String(SIZE)} elements; production builds.`,
  "",
  "Today is i0, f0 and r0; the new is i1 and f2, its loops counted as today's.",
  "",
  "## Right",
  "",
  ...Object.entries(right).map(([k, v]) => `- ${k}: ${v}`),
  "",
  "## Ease: tokens changed from the TypeScript (tokens written)",
  "",
  line(["", "today", "i1, f1, r1", "i1, f2, r2"]),
  "| --- | --: | --: | --: |",
  ...PROGRAMS.map((p) =>
    line([
      p,
      ...["today", "one", "two"].map(
        (v) => `${String(ease[p]?.[v]?.changed)} (${String(ease[p]?.[v]?.written)})`,
      ),
    ]),
  ),
  ...Object.entries(PARTS).map(([part, ps]) =>
    line([
      `**${part}**`,
      ...["today", "one", "two"].map((v) => `${sum(ps, v, "changed")} (${sum(ps, v, "written")})`),
    ]),
  ),
  "",
  "## Speed: ratios of times, 95 % intervals",
  "",
  line(["", ...PAIRS.map(([a, b]) => `${a} / ${b}`)]),
  `| --- | ${PAIRS.map(() => "--:").join(" | ")} |`,
  ...PROGRAMS.map((p) =>
    line([
      p,
      ...Object.values(speed[p] ?? {}).map(
        (r) => `${f3(r.median)} (${f3(r.low)} to ${f3(r.high)})`,
      ),
    ]),
  ),
  "",
  "## Median times, ms",
  "",
  line(["", ...names]),
  `| --- | ${names.map(() => "--:").join(" | ")} |`,
  ...PROGRAMS.map((p) =>
    line([p, ...names.map((n) => median((times[p]?.[n] ?? []).flat()).toFixed(2))]),
  ),
  "",
  "## Bytes of the owned module of each program alone",
  "",
  line(["", "today", "new", "ratio"]),
  "| --- | --: | --: | --: |",
  ...Object.entries(bytes).map(([p, b]) =>
    line([p, String(b.today), String(b.new), f3(b.new / b.today)]),
  ),
  "",
];
console.log(report.join("\n"));
if (!check) {
  writeFileSync(join(dir, "RESULTS.md"), report.join("\n"));
  writeFileSync(
    join(dir, "results.json"),
    `${JSON.stringify({ machine: cpus()[0]?.model, node: process.versions.node, right, ease, bytes, speed, times })}\n`,
  );
  sh("pnpm", ["exec", "prettier", "--write", join(dir, "RESULTS.md"), join(dir, "results.json")]);
}
