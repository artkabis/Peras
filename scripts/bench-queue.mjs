// Decision 0089, a queue: its registered measure. bench/queue/programs.ts is
// the TypeScript, by push and shift; today.peras its port by d0, an index that
// advances or a ring; names.peras by JavaScript's names, d1 and d2; floor.peras
// the floor of d3, on two programs. In one
// process:
//   1. Right: each program equal to TypeScript's, owned on both allocators,
//      no block left, and managed, in debug and for production.
//   2. Ease: the tokens changed from the TypeScript (an edit distance).
//   3. Memory: the pages of a module that serves a queue of 100,000, after a
//      thousand and after a million.
//   4. Speed, production builds: TypeScript and d0 each twice (the A/A), d1
//      and d2, the order alternated, --rounds rounds (21) in --runs runs (8),
//      every version loaded again at each, in another order (M061), a
//      bootstrap's 95 % interval (scripts/stats.mjs).
// d1 in a managed module is d2's with the engine's array put back; in an owned
// one, it is built by the compiler of 3208bf2, given as --d1 <perasc>.
//
// Usage: node scripts/bench-queue.mjs [--check] [--rounds N] [--runs N] [--d1 perasc]
//        --check: small sizes, one round, nothing written.
// Writes bench/queue/results.json (every round's time) and RESULTS.md, unless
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
const valued = ["--rounds", "--runs", "--d1"];
for (const [i, a] of argv.entries())
  if (a !== "--check" && !valued.includes(a) && !valued.includes(argv[i - 1] ?? ""))
    throw new Error(`bench-queue: unknown argument ${a}`);
const arg = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? (argv[i + 1] ?? fallback) : fallback;
};
const check = argv.includes("--check");
const ROUNDS = check ? 1 : Number(arg("--rounds", "21"));
const RUNS = check ? 1 : Number(arg("--runs", "8"));
const root = join(import.meta.dirname, "..");
const perasc = join(root, "target", "release", "perasc");
const before = arg("--d1", "");
const dir = join(root, "bench", "queue");
const work = join(root, "target", "bench-queue");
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

/** How many turns each program takes: of the long queue, few, since the
 * engine's `shift` takes some 15 µs there. */
const TURNS = check
  ? { search: 1, samples: 10000, waiting: 100, words: 1000, history: 10000 }
  : { search: 1, samples: 1000000, waiting: 10000, words: 300000, history: 300000 };
const PROGRAMS = /** @type {(keyof typeof TURNS)[]} */ (Object.keys(TURNS));
/** @typedef {typeof PROGRAMS[number]} Program */
/** @typedef {Record<Program, (n: number) => number> & { __perasHeap?: { live(): number, array(kind: string, n: number): { view(): Uint8Array } } }} Module */
/** @param {string} file @param {string} [query] @returns {Promise<Module>} */
const load = async (file, query = "") => {
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(file).href + query);
  return /** @type {Module} */ (loaded);
};

const js = ts.transpileModule(read("programs.ts"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
for (const name of ["ts", "ts-again"]) writeFileSync(join(work, `${name}.mjs`), js);

/** The module's JavaScript. @param {string} tag @param {string} text @param {string} ext @param {string} allocator @param {string} [compiler] */
function build(tag, text, ext, allocator, compiler = perasc) {
  const out = join(work, tag);
  mkdirSync(out, { recursive: true });
  const file = join(out, `m${ext}`);
  writeFileSync(file, text);
  sh(compiler, ["build", file, "--out", out, "--color", "never", "--allocator", allocator]);
  return join(out, "m.js");
}
const today = read("today.peras");
const named = read("names.peras");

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
    ["names", named],
  ])) {
    const m = await load(build(`right-${name}-${mode.replace(", ", "-")}`, text, ext, allocator));
    const before = m.__perasHeap?.live();
    for (const p of PROGRAMS)
      if (m[p](TURNS[p]) !== reference[p](TURNS[p]))
        throw new Error(`${name}, ${mode}: ${p} differs`);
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
/** @type {Record<string, Record<string, number>>} */
const ease = Object.fromEntries(
  PROGRAMS.map((p) => {
    const written = tokensOf(program(typescript, p));
    const changed = (/** @type {string} */ text) => distance(written, tokensOf(program(text, p)));
    return [p, { today: changed(today), names: changed(named) }];
  }),
);

// 3. Memory.
/** @type {Record<string, number>} */
const pages = {};
for (const served of [1000, 1000000]) {
  const m = await load(build(`pages-${String(served)}`, named, ".peras", "tlsf"));
  m.waiting(served);
  pages[String(served)] = (m.__perasHeap?.array("u8", 1).view().buffer.byteLength ?? 0) / 65536;
}

// 4. Speed.
/** The file of each version timed. @type {[string, string][]} */
const versions = [
  ["TypeScript", join(work, "ts.mjs")],
  ["TypeScript′", join(work, "ts-again.mjs")],
];
for (const [name, text, ext, compiler] of /** @type {[string, string, string, string][]} */ ([
  ["owned d0", today, ".peras", perasc],
  ["owned d0′", today, ".peras", perasc],
  ["owned d2", named, ".peras", perasc],
  ["d3 floor", read("floor.peras"), ".peras", perasc],
  ...(before === "" ? [] : [["owned d1", named, ".peras", before]]),
  ["managed d0", today, ".apeiron", perasc],
  ["managed d2", named, ".apeiron", perasc],
])) {
  const tag = `time-${name.replace("′", "-b").replace(" ", "-")}`;
  const file = build(tag, text, ext, "tlsf", compiler);
  if (ext === ".apeiron" && readFileSync(file, "utf8").includes("$ov("))
    throw new Error("a debug build is timed (M084)");
  versions.push([name, file]);
  if (name === "managed d2") {
    const queue = readFileSync(file, "utf8");
    const native = queue.replace(/new \$Queue\((.*)\);$/gm, "$1;");
    if (native === queue) throw new Error("no queue in d2's module");
    writeFileSync(file.replace("m.js", "native.mjs"), native);
    versions.push(["managed d1", file.replace("m.js", "native.mjs")]);
  }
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
    const here = names.filter((n) => p in (timed[n] ?? {}));
    for (const n of here) t[n]?.push([]);
    for (let round = -2; round < ROUNDS; round++) {
      const turn = ((round + 2 + run * 5) * 3) % here.length;
      const order = here.map((_, i) => here[(i + turn) % here.length] ?? "");
      if (round % 2 === 1) order.reverse();
      for (const n of order) {
        const from = performance.now();
        timed[n]?.[p](TURNS[p]);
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
  if (x.length === 0 || y.length === 0) return undefined;
  return {
    ...bootstrapMedian(ratios(x.flat(), y.flat())),
    runs: x.map((r, i) => median(ratios(r, y[i] ?? []))),
  };
};
const PAIRS = /** @type {[string, string][]} */ ([
  ["TypeScript′", "TypeScript"],
  ["owned d0′", "owned d0"],
  ["owned d1", "owned d0"],
  ["owned d2", "owned d0"],
  ["d3 floor", "owned d0"],
  ["owned d1", "TypeScript"],
  ["owned d2", "TypeScript"],
  ["managed d0", "TypeScript"],
  ["managed d1", "TypeScript"],
  ["managed d2", "TypeScript"],
]).filter(([a]) => names.includes(a));
const speed = Object.fromEntries(
  PROGRAMS.map((p) => [
    p,
    Object.fromEntries(PAIRS.map(([a, b]) => [`${a} / ${b}`, ratio(p, a, b)])),
  ]),
);

const f3 = (/** @type {number} */ v) => v.toFixed(3);
/** @param {string[]} cells */
const line = (cells) => `| ${cells.join(" | ")} |`;
const head = [line(["", ...PROGRAMS]), `| --- | ${PROGRAMS.map(() => "--:").join(" | ")} |`];
const report = [
  "# Decision 0089: a queue",
  "",
  `Generated by \`node scripts/bench-queue.mjs\`${check ? " --check" : ""}; ${cpus()[0]?.model ?? "?"}, ${String(cpus().length)} cores, Node ${process.versions.node}; commit \`${sh("git", ["rev-parse", "--short", "HEAD"]).trim()}\`; ${String(RUNS)} runs of ${String(ROUNDS)} rounds; turns ${Object.values(TURNS).join(", ")}; production builds.`,
  "",
  "d0 is written by hand, an index or a ring; d1 is `shift` moving every element, d2 moving them seldom; the floor of d3 is a ring of its own type, in Peras.",
  "",
  "## Right",
  "",
  ...Object.entries(right).map(([k, v]) => `- ${k}: ${v}`),
  "",
  "## Ease: tokens changed from the TypeScript",
  "",
  ...head,
  ...["today", "names"].map((v) => line([v, ...PROGRAMS.map((p) => String(ease[p]?.[v]))])),
  "",
  "## Memory: pages of 64 KiB, a queue of 100,000 numbers, 6.1 pages",
  "",
  ...Object.entries(pages).map(([served, n]) => `- after ${served} served: ${String(n)}`),
  "",
  "## Speed: ratios of times, 95 % intervals",
  "",
  ...head,
  ...PAIRS.map(([a, b]) =>
    line([
      `${a} / ${b}`,
      ...PROGRAMS.map((p) => {
        const r = ratio(p, a, b);
        return r === undefined ? "–" : `${f3(r.median)} (${f3(r.low)} to ${f3(r.high)})`;
      }),
    ]),
  ),
  "",
  "## Median times, ms",
  "",
  ...head,
  ...names.map((n) =>
    line([
      n,
      ...PROGRAMS.map((p) => {
        const t = (times[p]?.[n] ?? []).flat();
        return t.length === 0 ? "–" : median(t).toFixed(2);
      }),
    ]),
  ),
  "",
];
console.log(report.join("\n"));
if (!check) {
  writeFileSync(join(dir, "RESULTS.md"), report.join("\n"));
  writeFileSync(
    join(dir, "results.json"),
    `${JSON.stringify({ machine: cpus()[0]?.model, node: process.versions.node, right, ease, pages, speed, times })}\n`,
  );
  sh("pnpm", ["exec", "prettier", "--write", join(dir, "RESULTS.md"), join(dir, "results.json")]);
}
