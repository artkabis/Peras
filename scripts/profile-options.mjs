// Where W2 and W3 of decision 0028 spend their time in an owned module, found
// by removal (finding F220): each variant of bench/options/profile leaves out
// or replaces one step, and the time it saves is that step's cost. Not a
// measure under a protocol: a profile, to choose what to register next. Each
// variant is built for production (`--allocator tlsf`), its reference twice
// (an A/A) and as a managed module; every one gives its expected result
// before any time is taken, then they alternate their order round by round,
// two calls of warm-up each, the ratio to the reference taken round by round,
// its median and 95 % interval by scripts/stats.mjs.
// Usage: node scripts/profile-options.mjs [--check] [--rounds N]
//        --check: the results only, one small round.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const root = join(import.meta.dirname, "..");
const work = join(root, "target", "profile-options");
const perasc = join(root, "target", "release", "perasc");
const check = process.argv.includes("--check");
const at = process.argv.indexOf("--rounds");
const rounds = check ? 1 : Number(at > 0 ? process.argv[at + 1] : 21);
const n = check ? 1000 : 1_000_000;
rmSync(work, { recursive: true, force: true });

/** Each group: its reference, then each variant, what it shows, the result it gives for 1,000. @type {[string, [string, string, number][]][]} */
const groups = [
  [
    "W2, every line good, 1,000,000 rows",
    [
      ["w2v0", "the reference: a row holding a string made by a template", 5897],
      ["w2v1", "a literal in place of the template", 5997],
      ["w2v2", "no string in the row", 5897],
      ["w2v3", "the template alone, no row nor option", 5897],
      ["w2v4", "the number written into text alone", 5897],
    ],
  ],
  [
    "W3, 1,000,000 lookups, nine in ten found",
    [
      ["w3v0", "the reference: the string read from the map", 7290],
      ["w3v1", "lengths in the map, no string copied out of it", 7290],
      ["w3v2", "no string in the loop, the lookup alone", 7290],
    ],
  ],
];

/**
 * Builds a variant, owned or managed, and loads it.
 * @param {string} name
 * @param {boolean} managed
 * @param {string} tag
 * @returns {Promise<(n: number) => number>}
 */
async function build(name, managed, tag) {
  const dir = join(work, `${name}-${tag}`);
  mkdirSync(dir, { recursive: true });
  let file = join(root, "bench", "options", "profile", `${name}.peras`);
  const args = ["build"];
  if (managed) {
    const copy = join(dir, `${name}.apeiron`);
    copyFileSync(file, copy);
    file = copy;
  }
  args.push(file, "--out", dir, "--color", "never");
  if (!managed) args.push("--allocator", "tlsf");
  const r = spawnSync(perasc, args, { encoding: "utf8" });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${name} (${tag}) does not build:\n${r.stderr}`);
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(join(dir, `${name}.js`)).href);
  return /** @type {{ w: (n: number) => number }} */ (loaded).w;
}

console.log(
  `Machine: ${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores; Node ${process.version}; ${String(rounds)} rounds, the order alternating, two calls of warm-up each.`,
);
for (const [label, variants] of groups) {
  const [reference] = variants;
  if (reference === undefined) continue;
  /** @type {[string, string, number, (n: number) => number][]} */
  const versions = [];
  for (const [name, what, expected] of variants) {
    versions.push([name, what, expected, await build(name, false, "owned")]);
  }
  versions.push([
    `${reference[0]} again`,
    "the A/A",
    reference[2],
    await build(reference[0], false, "again"),
  ]);
  versions.push([
    `${reference[0]} managed`,
    "the same source in JavaScript",
    reference[2],
    await build(reference[0], true, "managed"),
  ]);
  for (const [name, , expected, w] of versions) {
    const got = [w(1000), w(1000)];
    if (got[0] !== expected || got[1] !== expected) {
      throw new Error(`${name} gives ${got.join(" then ")}, not ${String(expected)}`);
    }
  }
  /** @type {number[][]} */
  const times = versions.map(() => []);
  for (let round = 0; round < rounds; round++) {
    const order = versions.map((_, i) => i);
    if (round % 2 === 1) order.reverse();
    for (const i of order) {
      const w = versions[i]?.[3];
      if (w === undefined) continue;
      w(n);
      w(n);
      const start = performance.now();
      w(n);
      times[i]?.push(performance.now() - start);
    }
  }
  console.log(`\n### ${label}\n`);
  console.log("| Variant | What it shows | ms, median | / reference, median (95 % interval) |");
  console.log("| --- | --- | --: | --- |");
  const base = times[0] ?? [];
  versions.forEach(([name, what], i) => {
    const t = times[i] ?? [];
    const b = bootstrapMedian(ratios(t, base));
    console.log(
      `| ${name} | ${what} | ${median(t).toFixed(2)} | ${b.median.toFixed(3)} (${b.low.toFixed(3)} to ${b.high.toFixed(3)}) |`,
    );
  });
}
