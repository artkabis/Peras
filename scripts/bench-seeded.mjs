// Decision 0085, constants and seeded random numbers: its registered measure.
// bench/seeded/constants.ts and random.ts are the TypeScript the ports are
// written from; n0, n1 and n2.peras the constants under each option; g1, g2
// and g3.peras the generators, as a package would hold them, and
// programs.peras the programs R1 to R3 that draw from one. In one process:
//   1. Right: C1 to C4 and 10^6 draws of each generator for five seeds, and
//      R1 to R3, equal to TypeScript's, owned with the debug and the TLSF
//      allocators, and managed (the same text as a .apeiron); each constant's
//      bits are the end-to-end test's (constants.test.ts).
//   2. Ease: the tokens changed from the TypeScript for each of C1 to C4 (an
//      edit distance), and the lines.
//   3. Quality, on TypeScript's generators once 1 holds: 2^24 draws for each
//      of five seeds, chi-square of each byte and of the lowest bit's pairs,
//      and of the first draw's high byte over 65,536 successive seeds.
//   4. Speed: R1 to R3, the generator imported (pkg) against the same one
//      written in the program (own), own built twice (the A/A), then the
//      three imported ones against each other; the order alternated,
//      --rounds rounds (21) in --runs runs (3), each ratio by the median of
//      its rounds and a bootstrap's 95 % interval (scripts/stats.mjs).
//   5. Bytes: each owned module's .wasm.
//
// The decision landed n1 and g2 at the commit after `afb878b`: the compiler no
// longer knows `i32.MIN`, and n2's port, kept as written, no longer builds;
// this script measures n0 and n1. To measure n2 again, run it at `afb878b`.
//
// Usage: node scripts/bench-seeded.mjs [--check] [--rounds N] [--runs N]
//        --check: 10^3 draws, 2^16 for the quality, one round, nothing written.
// Writes bench/seeded/results.json (every round's time) and RESULTS.md,
// unless --check.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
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
    throw new Error(`bench-seeded: unknown argument ${a}`);
const arg = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? (argv[i + 1] ?? fallback) : fallback;
};
const check = argv.includes("--check");
const ROUNDS = check ? 1 : Number(arg("--rounds", "21"));
const RUNS = check ? 1 : Number(arg("--runs", "3"));
const DRAWS = check ? 1000 : 1000000;
const QUALITY = check ? 65536 : 16777216;
const SEEDS = [0, 1, 42, -2147483648, -1];
const root = join(import.meta.dirname, "..");
const dir = join(root, "bench", "seeded");
const work = join(root, "target", "bench-seeded");
const perasc = join(root, "target", "release", "perasc");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
const read = (/** @type {string} */ name) => readFileSync(join(dir, name), "utf8");

/** @param {string} cmd @param {string[]} args */
function sh(cmd, args) {
  /** @type {Record<string, string | undefined>} */
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!k.startsWith("PERAS_PROTO_")) env[k] = v;
  const r = spawnSync(cmd, args, { encoding: "utf8", cwd: root, env });
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
}
/** @param {string} file @returns {Promise<unknown>} */
const load = (file) => import(pathToFileURL(file).href);
/**
 * @typedef {{ smallest(xs: number[]): number, largest(xs: number[]): number,
 *   mean(xs: number[]): number, wave(t: number): number }} Constants
 * @typedef {"sum" | "shuffle" | "pi"} Program
 * @typedef {Record<Program, (seed: number, n: number) => number>
 *   & { draws(seed: number, n: number): number[] }} Programs
 * @typedef {{ bits(): number }} Generator
 * @typedef {Record<string, new (seed: number) => Generator>
 *   & Record<Program, (r: Generator, n: number) => number>} Random
 */

/** The TypeScript of a file, transpiled as written. @param {string} name */
function transpiled(name) {
  const path = join(work, name.replace(".ts", "-ts.mjs"));
  writeFileSync(
    path,
    ts.transpileModule(read(name), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText,
  );
  return load(path);
}
const constants = /** @type {Constants} */ (await transpiled("constants.ts"));
const random = /** @type {Random} */ (await transpiled("random.ts"));
const CLASSES = /** @type {const} */ ({ g1: "Mulberry32", g2: "Sfc32", g3: "Xoshiro128" });
/** @typedef {keyof typeof CLASSES} G */
const GENERATORS = /** @type {G[]} */ (Object.keys(CLASSES));
/** @param {G} g @param {number} seed */
const reference = (g, seed) => new random[CLASSES[g]](seed);

const PROGRAMS = /** @type {const} */ (["sum", "shuffle", "pi"]);
const MODES = /** @type {[string, string[], string][]} */ ([
  ["debug", [], ".peras"],
  ["tlsf", ["--allocator", "tlsf"], ".peras"],
  ["managed", [], ".apeiron"],
]);
/** @param {string} tag @param {Record<string, string>} files @param {string} main @param {string[]} flags @param {string} ext */
function build(tag, files, main, flags, ext) {
  const out = join(work, tag);
  mkdirSync(out, { recursive: true });
  for (const [name, text] of Object.entries(files))
    writeFileSync(join(out, `${name}${ext}`), text.replaceAll('.peras"', `${ext}"`));
  sh(perasc, ["build", join(out, `${main}${ext}`), "--out", out, "--color", "never", ...flags]);
  return join(out, `${main}.js`);
}
const programs = read("programs.peras");
/** The programs with their generator imported, or in the same file. @param {G} g @param {boolean} own */
const sources = (g, own) => {
  const text = read(`${g}.peras`);
  /** @type {Record<string, string>} */
  const files = own
    ? { programs: programs.replace(/import [^\n]*\n/, text.replaceAll("export ", "")) }
    : { programs, random: text };
  return files;
};

// 1. Right.
/** @type {Record<string, string>} */
const right = {};
const measures = [3, -1.5, Number.NaN, 8, 0.25, Number.NaN, -0];
for (const [mode, flags, ext] of MODES) {
  for (const n of ["n0", "n1"]) {
    const file = build(`${n}-${mode}`, { [n]: read(`${n}.peras`) }, n, flags, ext);
    const m = /** @type {Constants} */ (await load(file));
    const pairs = [
      [m.smallest([3, -1.5, 8]), constants.smallest([3, -1.5, 8])],
      [m.smallest([]), constants.smallest([])],
      [m.largest([-7, -3, -2147483648]), constants.largest([-7, -3, -2147483648])],
      [m.mean(measures), constants.mean(measures)],
      ...[0, 0.1, 0.25, 7.3].map((t) => [m.wave(t), constants.wave(t)]),
    ];
    for (const [a, b] of pairs)
      if (!Object.is(a, b)) throw new Error(`${n}, ${mode}: ${String(a)} for ${String(b)}`);
    right[`${n} ${mode}`] = `${String(pairs.length)} equal`;
  }
  for (const g of GENERATORS) {
    const file = build(`${g}-${mode}`, sources(g, false), "programs", flags, ext);
    const m = /** @type {Programs} */ (await load(file));
    let equal = 0;
    for (const seed of SEEDS) {
      const r = reference(g, seed);
      for (const x of m.draws(seed, DRAWS)) {
        if (x !== r.bits()) throw new Error(`${g}, ${mode}, seed ${String(seed)}: a draw differs`);
        equal++;
      }
      for (const p of PROGRAMS)
        if (m[p](seed, 1000) !== random[p](reference(g, seed), 1000))
          throw new Error(`${g}, ${mode}, seed ${String(seed)}: ${p} differs`);
    }
    right[`${g} ${mode}`] = `${String(equal)} draws equal`;
  }
}

// 2. Ease.
/** @param {string} text */
const tokens = (text) =>
  text
    .replace(/\/\/[^\n]*/g, "")
    .match(/0x[0-9a-fA-F]+|[0-9]+(\.[0-9]+)?|[A-Za-z_$][A-Za-z0-9_$]*|[^\s\w]/g) ?? [];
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
/** The text of C1 to C4. @param {string} text */
const parts = (text) => text.split(/\/\/ C\d:[^\n]*\n/).slice(1);
const written = parts(read("constants.ts"));
/** @type {Record<string, { changed: number[], lines: number }>} */
const ease = {};
for (const n of ["n0", "n1"]) {
  const ported = parts(read(`${n}.peras`));
  ease[n] = {
    changed: written.map((w, i) => distance(tokens(w), tokens(ported[i] ?? ""))),
    lines: ported
      .join("")
      .split("\n")
      .filter((l) => l.trim() !== "").length,
  };
}

// 3. Quality. The p-value of a chi-square by Wilson and Hilferty's cube root,
// both tails: too even is a flaw too.
/** @param {number} x */
const upper = (x) => {
  // the normal's tail, by the continued fraction of erfc for large x
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * (z / Math.SQRT2));
  const y =
    t *
    Math.exp(
      -(z * z) / 2 -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x > 0 ? y / 2 : 1 - y / 2;
};
/** @param {Float64Array} cells */
const p = (cells) => {
  let n = 0;
  for (const c of cells) n += c;
  const e = n / cells.length;
  let x = 0;
  for (const c of cells) x += (c - e) ** 2 / e;
  const k = cells.length - 1;
  const z = (Math.cbrt(x / k) - (1 - 2 / (9 * k))) / Math.sqrt(2 / (9 * k));
  return 2 * Math.min(upper(z), 1 - upper(z));
};
/** @type {Record<string, Record<string, number[]>>} */
const quality = {};
for (const g of GENERATORS) {
  /** @type {Record<string, number[]>} */
  const q = { "byte 0": [], "byte 1": [], "byte 2": [], "byte 3": [], "lowest bit, pairs": [] };
  for (const seed of SEEDS) {
    const r = reference(g, seed);
    const b = [0, 1, 2, 3].map(() => new Float64Array(256));
    const [b0, b1, b2, b3] =
      /** @type {[Float64Array, Float64Array, Float64Array, Float64Array]} */ (b);
    const pairs = new Float64Array(4);
    let last = 0;
    for (let i = 0; i < QUALITY; i++) {
      const x = r.bits();
      b0[x & 255]++;
      b1[(x >>> 8) & 255]++;
      b2[(x >>> 16) & 255]++;
      b3[x >>> 24]++;
      if (i & 1) pairs[last * 2 + (x & 1)]++;
      else last = x & 1;
    }
    b.forEach((c, i) => q[`byte ${String(i)}`]?.push(p(c)));
    q["lowest bit, pairs"]?.push(p(pairs));
  }
  const first = new Float64Array(256);
  for (let seed = 0; seed < 65536; seed++) first[reference(g, seed).bits() >>> 24]++;
  q["first draw of 65,536 seeds"] = [p(first)];
  quality[g] = q;
}

// 4. Speed and 5. bytes.
/** @type {Record<string, Programs>} */
const timed = {};
/** @type {Record<string, number>} */
const bytes = {};
for (const g of GENERATORS)
  for (const [name, own] of /** @type {[string, boolean][]} */ ([
    ["own", true],
    ["own′", true],
    ["pkg", false],
    ["pkg′", false],
  ])) {
    const tag = `time-${g}-${name.replace("′", "b")}`;
    const file = build(tag, sources(g, own), "programs", ["--allocator", "tlsf"], ".peras");
    timed[`${g} ${name}`] = /** @type {Programs} */ (await load(file));
    bytes[`${g} ${name}`] = statSync(file.replace(".js", ".wasm")).size;
  }
const names = Object.keys(timed);
/** @type {Record<string, Record<string, number[][]>>} */
const times = {};
const SIZES = { sum: DRAWS, shuffle: DRAWS / 10, pi: DRAWS };
for (const f of PROGRAMS) {
  /** @type {Record<string, number[][]>} */
  const t = Object.fromEntries(names.map((n) => [n, []]));
  for (let run = 0; run < RUNS; run++) {
    for (const n of names) t[n]?.push([]);
    for (let round = -2; round < ROUNDS; round++) {
      // each version starts a round in its turn; the two first rounds warm up
      const turn = ((round + 2 + run * 5) * 7) % names.length;
      const order = names.map((_, i) => names[(i + turn) % names.length] ?? "");
      if (round % 2 === 1) order.reverse();
      for (const n of order) {
        const start = performance.now();
        timed[n]?.[f](42, SIZES[f]);
        const ms = performance.now() - start;
        if (round >= 0) t[n]?.[run]?.push(ms);
      }
    }
  }
  times[f] = t;
}
/** @param {string} f @param {string} a @param {string} b */
const ratio = (f, a, b) => {
  const flat = (/** @type {string} */ n) => (times[f]?.[n] ?? []).flat();
  const all = bootstrapMedian(ratios(flat(a), flat(b)));
  const runs = (times[f]?.[a] ?? []).map((r, i) => median(ratios(r, times[f]?.[b]?.[i] ?? [])));
  return { ...all, runs };
};
/** @type {Record<string, Record<string, ReturnType<typeof ratio>>>} */
const speed = {};
for (const f of PROGRAMS) {
  /** @type {Record<string, ReturnType<typeof ratio>>} */
  const s = {};
  for (const g of GENERATORS) {
    s[`${g}: own′ / own (A/A)`] = ratio(f, `${g} own′`, `${g} own`);
    s[`${g}: pkg / own`] = ratio(f, `${g} pkg`, `${g} own`);
  }
  s["g1: pkg′ / pkg (A/A)"] = ratio(f, "g1 pkg′", "g1 pkg");
  s["g2 / g1"] = ratio(f, "g2 pkg", "g1 pkg");
  s["g3 / g1"] = ratio(f, "g3 pkg", "g1 pkg");
  s["g3 / g2"] = ratio(f, "g3 pkg", "g2 pkg");
  speed[f] = s;
}

const x = (/** @type {number} */ v) => v.toFixed(3);
const lines = [
  "# Decision 0085: constants and seeded random numbers",
  "",
  `Generated by \`node scripts/bench-seeded.mjs\`${check ? " --check" : ""}; ${cpus()[0]?.model ?? "?"}, ${String(cpus().length)} cores, Node ${process.versions.node}; commit \`${sh("git", ["rev-parse", "--short", "HEAD"]).trim()}\`; ${String(RUNS)} runs of ${String(ROUNDS)} rounds.`,
  "",
  "## Right",
  "",
  "| Version | Against TypeScript |",
  "| --- | --- |",
  ...Object.entries(right).map(([k, v]) => `| ${k} | ${v} |`),
  "",
  "## Ease: tokens changed from the TypeScript",
  "",
  "| Option | C1, smallest | C2, largest | C3, mean | C4, wave | Total | Lines |",
  "| --- | --: | --: | --: | --: | --: | --: |",
  ...Object.entries(ease).map(
    ([k, v]) =>
      `| ${k} | ${v.changed.map(String).join(" | ")} | ${String(v.changed.reduce((a, b) => a + b, 0))} | ${String(v.lines)} |`,
  ),
  "",
  `## Quality: the least p of a test over its seeds, ${String(QUALITY)} draws each`,
  "",
  `| Test | ${GENERATORS.join(" | ")} |`,
  `| --- | ${GENERATORS.map(() => "--:").join(" | ")} |`,
  ...Object.keys(quality.g1 ?? {}).map(
    (k) =>
      `| ${k} | ${GENERATORS.map((g) => Math.min(...(quality[g]?.[k] ?? [])).toPrecision(2)).join(" | ")} |`,
  ),
  "",
  "## Speed: ratios of times, 95 % intervals",
  "",
  "| Ratio | R1, sum | R2, shuffle | R3, pi |",
  "| --- | --: | --: | --: |",
  ...Object.keys(speed.sum ?? {}).map(
    (k) =>
      `| ${k} | ${PROGRAMS.map((f) => {
        const r = speed[f]?.[k];
        return r === undefined ? "?" : `${x(r.median)} (${x(r.low)} to ${x(r.high)})`;
      }).join(" | ")} |`,
  ),
  "",
  "| Median time, imported | R1 | R2 | R3 |",
  "| --- | --: | --: | --: |",
  ...GENERATORS.map(
    (g) =>
      `| ${g} | ${PROGRAMS.map((f) => `${median((times[f]?.[`${g} pkg`] ?? []).flat()).toFixed(2)} ms`).join(" | ")} |`,
  ),
  "",
  "## Bytes of the module",
  "",
  "| Generator | In the program | Imported |",
  "| --- | --: | --: |",
  ...GENERATORS.map(
    (g) => `| ${g} | ${String(bytes[`${g} own`])} | ${String(bytes[`${g} pkg`])} |`,
  ),
  "",
];
console.log(lines.join("\n"));
if (!check) {
  writeFileSync(join(dir, "RESULTS.md"), lines.join("\n"));
  writeFileSync(
    join(dir, "results.json"),
    `${JSON.stringify({ machine: cpus()[0]?.model, node: process.versions.node, right, ease, quality, speed, bytes, times })}\n`,
  );
  sh("pnpm", ["exec", "prettier", "--write", join(dir, "RESULTS.md"), join(dir, "results.json")]);
}
