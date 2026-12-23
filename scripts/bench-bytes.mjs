// Decision 0087, bytes read in managed modules: its registered measure.
// T1 to T5 are decision 0086's (bench/utf8/programs.ts and b1.peras); T6 is
// bench/bytes/short.ts and short.peras; T4e, percent-encoding by
// `encodeURIComponent`, e1.peras and e2.peras. In one process:
//   1. Right: each program equal to TypeScript's in every mode, and 10^5
//      texts from a seed, broken pairs among them, against the engine's
//      encodeURIComponent.
//   2. Ease: the tokens changed from the TypeScript for T4 and T4e.
//   3. Speed, production builds: managed under v0 (today's copy), v1 (none
//      where the bytes are only read) and v1w1 (toText by `set`, what the
//      compiler writes), against TypeScript; T4e managed and owned.
//      TypeScript and v1w1 each twice (the A/A), the order alternated,
//      --rounds rounds (21) in --runs runs (3), a bootstrap's 95 % interval.
// v0 and v1 are v1w1's module with today's helpers put back, which is all
// that differs; --before <perasc> checks it against the compiler of 349dd94.
//
// Usage: node scripts/bench-bytes.mjs [--check] [--rounds N] [--runs N] [--before perasc]
//        --check: texts of 10 KB, 10^3 texts, one round, nothing written.
// Writes bench/bytes/results.json (every round's time) and RESULTS.md, unless
// --check.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { bootstrapMedian, draws, median, ratios } from "./stats.mjs";

const argv = process.argv.slice(2);
const valued = ["--rounds", "--runs", "--before"];
for (const [i, a] of argv.entries())
  if (a !== "--check" && !valued.includes(a) && !valued.includes(argv[i - 1] ?? ""))
    throw new Error(`bench-bytes: unknown argument ${a}`);
const arg = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? (argv[i + 1] ?? fallback) : fallback;
};
const check = argv.includes("--check");
const ROUNDS = check ? 1 : Number(arg("--rounds", "21"));
const RUNS = check ? 1 : Number(arg("--runs", "3"));
const SIZE = check ? 10000 : 1000000;
const TEXTS = check ? 1000 : 100000;
const before = arg("--before", "");
const root = join(import.meta.dirname, "..");
const dir = join(root, "bench", "bytes");
const work = join(root, "target", "bench-bytes");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
const read = (/** @type {string} */ name) => readFileSync(join(root, "bench", name), "utf8");

/** @param {string} cmd @param {string[]} args */
function sh(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: "utf8", cwd: root });
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
}

const PROGRAMS = /** @type {const} */ (["rows", "tokens", "base64", "percent", "keys", "short"]);
/** @typedef {typeof PROGRAMS[number]} Program */
/** @typedef {Partial<Record<Program, (text: string) => number | string>>} Module */
/** @param {string} file @returns {Promise<unknown>} */
const load = (file) => import(pathToFileURL(file).href);

const js = ts.transpileModule(`${read("utf8/programs.ts")}\n${read("bytes/short.ts")}`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
for (const name of ["ts", "ts-again"]) writeFileSync(join(work, `${name}.mjs`), js);
const reference = /** @type {Required<Module>} */ (await load(join(work, "ts.mjs")));

// The texts, drawn from a seed as decision 0086 draws them.
const next = draws(87);
const pick = (/** @type {string[]} */ xs) => xs[Math.floor(next() * xs.length)] ?? "";
const words = "le quartier Éloïse façade naïve œuvre 42 const fn return ✨ 🌊 🦉 été à Noël".split(
  " ",
);
/** @param {(i: number) => string} line @param {number} size */
const lines = (line, size) => {
  /** @type {string[]} */
  const out = [];
  for (let n = 0, i = 0; n < size; i++) {
    const l = line(i);
    out.push(l);
    n += l.length + 1;
  }
  return `${out.join("\n")}\n`;
};
const source = ["bench/chars/s0.peras", "bench/chars/floor.peras", "bench/seeded/programs.peras"]
  .map((f) => readFileSync(join(root, f), "utf8"))
  .join("\n");
const address = () =>
  Array.from({ length: 2 + Math.floor(next() * 4) }, () => pick(words)).join(
    pick([" ", "/", "&", "="]),
  );
const keys = Array.from(
  { length: SIZE / 10 },
  (_, i) => `k${String(i)}:${pick(["x", "yy", "zzz"])}`,
).join("\n");
/** @type {Record<Program, string>} */
const texts = {
  rows: lines(
    (i) => `${String(i)},${pick(["Lyon", "Paris", "Brest"])},${(next() * 1000).toFixed(2)}`,
    SIZE,
  ),
  tokens: source.repeat(Math.ceil(SIZE / source.length)).slice(0, SIZE),
  base64: lines(() => Array.from({ length: 12 }, () => pick(words)).join(" "), SIZE),
  percent: Array.from({ length: SIZE / 100 }, address).join("\n"),
  keys: `${keys}\n`,
  short: keys,
};

const all = `${read("utf8/b1.peras")}\n${read("bytes/short.peras")}`;
/** The module's JavaScript. @param {string} tag @param {string} text @param {string} ext @param {string} allocator @param {string} [perasc] */
function build(tag, text, ext, allocator, perasc = join(root, "target", "release", "perasc")) {
  const out = join(work, tag);
  mkdirSync(out, { recursive: true });
  const file = join(out, `m${ext}`);
  writeFileSync(file, text);
  sh(perasc, ["build", file, "--out", out, "--color", "never", "--allocator", allocator]);
  return join(out, "m.js");
}

// 1. Right.
/** @type {Record<string, string>} */
const right = {};
const MODES = /** @type {[string, string, string][]} */ ([
  ["debug", "debug", ".peras"],
  ["production", "tlsf", ".peras"],
  ["managed, debug", "debug", ".apeiron"],
  ["managed", "tlsf", ".apeiron"],
]);
const drawn = Array.from({ length: TEXTS }, () => {
  const units = Array.from({ length: Math.floor(next() * 12) }, () => {
    const most = pick(["128", "2048", "65536", "1114112"]);
    return String.fromCodePoint(Math.floor(next() * Number(most)));
  });
  return units.join("");
});
const engine = drawn.map((t) => encodeURIComponent(t.toWellFormed()));
for (const [mode, allocator, ext] of MODES) {
  const tag = mode.replace(", ", "-");
  const uri = /** @type {{ encoded(text: string): string }} */ (
    await load(build(`uri-${tag}`, read("bytes/uri.peras"), ext, allocator))
  );
  for (const [i, t] of drawn.entries())
    if (uri.encoded(t) !== engine[i]) throw new Error(`${mode}: ${JSON.stringify(t)} differs`);
  const modules = /** @type {[string, Module][]} */ ([
    ["T1 to T6", await load(build(`all-${tag}`, all, ext, allocator))],
    ["e1", await load(build(`e1-${tag}`, read("bytes/e1.peras"), ext, allocator))],
    ["e2", await load(build(`e2-${tag}`, read("bytes/e2.peras"), ext, allocator))],
  ]);
  for (const [name, m] of modules)
    for (const p of PROGRAMS) {
      // An i32 a debug build checks holds the sums of a tenth of the text.
      const text = texts[p].slice(0, texts[p].lastIndexOf("\n", SIZE / 10) + 1);
      const run = m[p];
      if (run !== undefined && run(text) !== reference[p](text))
        throw new Error(`${name}, ${mode}: ${p} differs`);
    }
  right[mode] = `T1 to T6, e1 and e2 equal; ${String(TEXTS)} texts encoded as the engine does`;
}

// 2. Ease.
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
/** T4 of a file of five programs. @param {string} text */
const fourth = (text) => /\/\/ T4:[^\n]*\n([^]*?)\n\/\/ T5:/.exec(text)?.[1] ?? "";
const written = tokensOf(fourth(read("utf8/programs.ts")));
/** @type {Record<string, number>} */
const ease = {
  "T4, the loop": distance(written, tokensOf(fourth(read("utf8/b1.peras")))),
  "T4e, e1": distance(written, tokensOf(read("bytes/e1.peras"))),
  "T4e, e2": distance(written, tokensOf(read("bytes/e2.peras"))),
};

// 3. Speed.
const COPY =
  "const $utf8 = (s) => { const b = new TextEncoder().encode(s), out = new Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b[i]; return out; };";
const TEXT =
  'const $text = (xs) => { try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(new Uint8Array(xs)); } catch { return undefined; } };';
const built = readFileSync(build("v1w1", all, ".apeiron", "tlsf"), "utf8");
if (built.includes("$ov(")) throw new Error("a debug build is timed (M084)");
const v1 = built.replace(/^const \$text = .*$/m, () => TEXT);
const v0 = v1.replace(/^const \$bytes = .*$/m, () => COPY).replaceAll("$bytes(", "$utf8(");
if (v1 === built || v0 === v1) throw new Error("a helper was not put back");
if (before !== "") {
  const old = readFileSync(build("before", all, ".apeiron", "tlsf", before), "utf8");
  if (old !== v0) throw new Error(`v0 is not what ${before} writes`);
  console.log(`v0 is what ${before} writes, byte for byte`);
}
/** @param {string} name @param {string} text */
const module = async (name, text) => {
  writeFileSync(join(work, `${name}.mjs`), text);
  return /** @type {Module} */ (await load(join(work, `${name}.mjs`)));
};
const e2 = read("bytes/e2.peras");
/** @type {Record<string, Module>} */
const timed = {
  TypeScript: reference,
  "TypeScript′": /** @type {Module} */ (await load(join(work, "ts-again.mjs"))),
  v0: await module("v0", v0),
  v1: await module("v1", v1),
  v1w1: await module("built", built),
  "v1w1′": await module("built-again", built),
  T4e: /** @type {Module} */ (await load(build("e2", e2, ".apeiron", "tlsf"))),
  owned: /** @type {Module} */ (await load(build("owned", all, ".peras", "tlsf"))),
  "T4e owned": /** @type {Module} */ (await load(build("e2-owned", e2, ".peras", "tlsf"))),
};
const names = Object.keys(timed);
/** @type {Record<string, Record<string, number[][]>>} */
const times = {};
for (const p of PROGRAMS) {
  const present = names.filter((n) => timed[n]?.[p] !== undefined);
  /** @type {Record<string, number[][]>} */
  const t = Object.fromEntries(present.map((n) => [n, []]));
  for (let run = 0; run < RUNS; run++) {
    for (const n of present) t[n]?.push([]);
    for (let round = -2; round < ROUNDS; round++) {
      const turn = ((round + 2 + run * 5) * 3) % present.length;
      const order = present.map((_, i) => present[(i + turn) % present.length] ?? "");
      if (round % 2 === 1) order.reverse();
      for (const n of order) {
        const start = performance.now();
        timed[n]?.[p]?.(texts[p]);
        const ms = performance.now() - start;
        if (round >= 0) t[n]?.[run]?.push(ms);
      }
    }
  }
  times[p] = t;
}
/** @param {Program} p @param {string} a @param {string} b */
const ratio = (p, a, b) => {
  const x = times[p]?.[a];
  const y = times[p]?.[b];
  if (x === undefined || y === undefined) return undefined;
  return {
    ...bootstrapMedian(ratios(x.flat(), y.flat())),
    runs: x.map((r, i) => median(ratios(r, y[i] ?? []))),
  };
};
const PAIRS = /** @type {[string, string][]} */ ([
  ["TypeScript′", "TypeScript"],
  ["v1w1′", "v1w1"],
  ["v0", "TypeScript"],
  ["v1", "TypeScript"],
  ["v1w1", "TypeScript"],
  ["v1", "v0"],
  ["v1w1", "v1"],
  ["v1w1", "v0"],
  ["T4e", "TypeScript"],
  ["T4e", "v0"],
  ["T4e owned", "owned"],
  ["T4e owned", "TypeScript"],
]);
const speed = Object.fromEntries(
  PAIRS.map(([a, b]) => [
    `${a} / ${b}`,
    Object.fromEntries(PROGRAMS.map((p) => [p, ratio(p, a, b)])),
  ]),
);

const f3 = (/** @type {number} */ v) => v.toFixed(3);
const head = `| | ${PROGRAMS.map((p, i) => `T${String(i + 1)}, ${p}`).join(" | ")} |`;
const rule = `| --- | ${PROGRAMS.map(() => "--:").join(" | ")} |`;
/** @param {(p: Program) => string | undefined} cell */
const row = (cell) => PROGRAMS.map((p) => cell(p) ?? "–").join(" | ");
const report = [
  "# Decision 0087: bytes read in managed modules",
  "",
  `Generated by \`node scripts/bench-bytes.mjs\`${check ? " --check" : ""}; ${cpus()[0]?.model ?? "?"}, ${String(cpus().length)} cores, Node ${process.versions.node}; commit \`${sh("git", ["rev-parse", "--short", "HEAD"]).trim()}\`; ${String(RUNS)} runs of ${String(ROUNDS)} rounds; production builds.`,
  "",
  "v0 copies the bytes of a text, v1 does not where they are only read, w1 is `toText` by `set`; T4e is T4 by `encodeURIComponent`. Managed modules, unless said owned.",
  "",
  "## Right",
  "",
  "| Mode | Against TypeScript and the engine |",
  "| --- | --- |",
  ...Object.entries(right).map(([k, v]) => `| ${k} | ${v} |`),
  "",
  "## Ease: tokens changed from T4's TypeScript",
  "",
  ...Object.entries(ease).map(([k, v]) => `- ${k}: ${String(v)}`),
  "",
  "## Speed: ratios of times, 95 % intervals",
  "",
  head,
  rule,
  ...Object.entries(speed).map(
    ([k, v]) =>
      `| ${k} | ${row((p) => {
        const r = v[p];
        return r === undefined ? undefined : `${f3(r.median)} (${f3(r.low)} to ${f3(r.high)})`;
      })} |`,
  ),
  "",
  "## Median times, ms",
  "",
  head,
  rule,
  ...names.map(
    (n) =>
      `| ${n} | ${row((p) => {
        const t = times[p]?.[n];
        return t === undefined ? undefined : median(t.flat()).toFixed(2);
      })} |`,
  ),
  "",
];
console.log(report.join("\n"));
if (!check) {
  writeFileSync(join(dir, "RESULTS.md"), report.join("\n"));
  writeFileSync(
    join(dir, "results.json"),
    `${JSON.stringify({ machine: cpus()[0]?.model, node: process.versions.node, right, ease, speed, times })}\n`,
  );
  sh("pnpm", ["exec", "prettier", "--write", join(dir, "RESULTS.md"), join(dir, "results.json")]);
}
