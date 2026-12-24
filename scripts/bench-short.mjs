// Decision 0087's addendum, finding F381: a managed module that takes the
// bytes of short texts, its helpers reading short ASCII ones themselves,
// against the same module with the helpers of before put back. Three programs,
// each TypeScript's and Peras's in bench/bytes/short.*: `short`, 100,000 ASCII
// keys; `accented`, the same keys ending in `é`, the most work thrown away;
// `long`, one text of a megabyte, which must not change.
//
// Usage: node scripts/bench-short.mjs [--check]
//        --check: small texts, one round, nothing written.
// Writes bench/bytes/SHORT.md, unless --check.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const argv = process.argv.slice(2);
for (const a of argv) if (a !== "--check") throw new Error(`bench-short: unknown argument ${a}`);
const check = argv.length > 0;
const [ROUNDS, RUNS, KEYS] = check ? [1, 1, 1000] : [21, 8, 100000];
const root = join(import.meta.dirname, "..");
const work = join(root, "target", "bench-short");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
/** @param {string} cmd @param {string[]} args */
function sh(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: "utf8", cwd: root });
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
}
/** @typedef {{ short(text: string): number }} Module */

const BEFORE = "const $bytes = (s) => new TextEncoder().encode(s);";
const file = join(work, "m.apeiron");
writeFileSync(file, readFileSync(join(root, "bench", "bytes", "short.peras")));
sh(join(root, "target", "release", "perasc"), [
  "build",
  file,
  "--out",
  work,
  "--allocator",
  "tlsf",
]);
const after = readFileSync(join(work, "m.js"), "utf8");
if (after.includes("$ov(")) throw new Error("a debug build is timed (M084)");
const before = after.replace(/^const \$bytes = .*$/m, () => BEFORE);
if (before === after) throw new Error("the helper of before was not put back");
const typescript = ts.transpileModule(
  readFileSync(join(root, "bench", "bytes", "short.ts"), "utf8"),
  {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  },
).outputText;
/** @type {Record<string, string>} */
const sources = { TypeScript: typescript, before, "before′": before, after, "after′": after };
const names = Object.keys(sources);
for (const [i, n] of names.entries())
  writeFileSync(join(work, `${String(i)}.mjs`), sources[n] ?? "");

const key = (/** @type {number} */ i) => `k${String(i)}:${["x", "yy", "zzz"][i % 3] ?? ""}`;
const texts = {
  short: Array.from({ length: KEYS }, (_, i) => key(i)).join("\n"),
  accented: Array.from({ length: KEYS }, (_, i) => `${key(i)}é`).join("\n"),
  long: Array.from({ length: KEYS }, (_, i) => key(i)).join(";"),
};
const PROGRAMS = /** @type {(keyof typeof texts)[]} */ (Object.keys(texts));
/** @type {Record<string, Record<string, number[][]>>} */
const times = Object.fromEntries(
  PROGRAMS.map((p) => [p, Object.fromEntries(names.map((n) => [n, []]))]),
);
for (let run = 0; run < RUNS; run++) {
  // Loaded again at each run, from another one (M061).
  /** @type {Record<string, Module>} */
  const timed = {};
  for (let i = 0; i < names.length; i++) {
    const at = (i + run * 2) % names.length;
    const url = `${pathToFileURL(join(work, `${String(at)}.mjs`)).href}?run=${String(run)}`;
    /** @type {unknown} */
    const loaded = await import(url);
    timed[names[at] ?? ""] = /** @type {Module} */ (loaded);
  }
  for (const p of PROGRAMS) {
    // TypeScript's reads units, not bytes: no reference for an accent.
    const here = names.filter((n) => p !== "accented" || n !== "TypeScript");
    const wanted = timed.before?.short(texts[p]);
    for (const n of here) {
      if (timed[n]?.short(texts[p]) !== wanted) throw new Error(`${n}: ${p} differs`);
      times[p]?.[n]?.push([]);
    }
    for (let round = -2; round < ROUNDS; round++) {
      const turn = ((round + 2 + run * 5) * 3) % here.length;
      const order = here.map((_, i) => here[(i + turn) % here.length] ?? "");
      if (round % 2 === 1) order.reverse();
      for (const n of order) {
        const from = performance.now();
        timed[n]?.short(texts[p]);
        const ms = performance.now() - from;
        if (round >= 0) times[p]?.[n]?.[run]?.push(ms);
      }
    }
  }
}
const f3 = (/** @type {number} */ v) => v.toFixed(3);
/** @param {string} p @param {string} a @param {string} b */
const ratio = (p, a, b) => {
  const x = (times[p]?.[a] ?? []).flat();
  const y = (times[p]?.[b] ?? []).flat();
  if (x.length === 0 || y.length === 0) return "–";
  const r = bootstrapMedian(ratios(x, y));
  return `${f3(r.median)} (${f3(r.low)} to ${f3(r.high)})`;
};
const PAIRS = [
  ["before′", "before"],
  ["after′", "after"],
  ["after", "before"],
  ["before", "TypeScript"],
  ["after", "TypeScript"],
];
const report = [
  "# Decision 0087's addendum: the bytes of short texts (F381)",
  "",
  `Generated by \`node scripts/bench-short.mjs\`${check ? " --check" : ""}; ${cpus()[0]?.model ?? "?"}, ${String(cpus().length)} cores, Node ${process.versions.node}; commit \`${sh("git", ["rev-parse", "--short", "HEAD"]).trim()}\`; ${String(RUNS)} runs of ${String(ROUNDS)} rounds; managed modules, production builds. Ratios of times, 95 % intervals; times in ms.`,
  "",
  `| | ${PROGRAMS.join(" | ")} |`,
  "| --- | --: | --: | --: |",
  ...PAIRS.map(
    ([a = "", b = ""]) => `| ${a} / ${b} | ${PROGRAMS.map((p) => ratio(p, a, b)).join(" | ")} |`,
  ),
  ...names.map((n) => {
    const cells = PROGRAMS.map((p) => (times[p]?.[n] ?? []).flat());
    return `| ${n}, ms | ${cells.map((t) => (t.length === 0 ? "–" : median(t).toFixed(2))).join(" | ")} |`;
  }),
  "",
];
console.log(report.join("\n"));
if (!check) {
  const out = join(root, "bench", "bytes", "SHORT.md");
  writeFileSync(out, report.join("\n"));
  sh("pnpm", ["exec", "prettier", "--write", out]);
}
