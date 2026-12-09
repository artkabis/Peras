// Decision 0054, C2, tested on data: what a protocol of N rounds can tell
// from noise. Each program is built twice, the same compiler and the same
// source, for production (--allocator tlsf); both modules must give the same
// result; then N rounds in one process, the order alternating round by
// round, the ratio of the second to the first taken round by round. The 95 %
// interval of the median ratio is a bootstrap of 10,000 resamples, seeded,
// as decision 0015's; its half-width is the smallest effect such a protocol
// can tell apart from noise, on this machine, for this program.
//
// Usage: node scripts/aa-control.mjs [--rounds N] [--out file.json] [--check]
//        --check: 3 rounds of small sizes, nothing written.
// Every round's raw time is written to the JSON, with the commit, the
// machine and Node's version (decision 0054, C1).
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";

const check = process.argv.includes("--check");
const argument = (/** @type {string} */ name) => {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const ROUNDS = check ? 3 : Number(argument("--rounds") ?? 21);
const RESAMPLES = 10000;
const out = argument("--out");
const root = join(import.meta.dirname, "..");
const perasc = join(root, "target", "release", "perasc");
const work = join(root, "target", "aa-control");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

/** @typedef {{ run?: (n: number) => string, render?: (p: unknown, w: number, h: number, z: number, x: number, y: number) => number, __perasHeap: { array: (k: string, n: number) => { view: () => Int32Array, release: () => void } } }} Module */

/** @param {string} file @returns {Promise<Module>} */
async function load(file) {
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(file).href);
  return /** @type {Module} */ (loaded);
}

/** @param {string} source @param {string} as @returns {string} */
function build(source, as) {
  const dir = join(work, as);
  const r = spawnSync(
    perasc,
    ["build", join(root, source), "--out", dir, "--allocator", "tlsf", "--color", "never"],
    { encoding: "utf8" },
  );
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${source}: ${r.stderr}`);
  const name =
    source
      .split("/")
      .pop()
      ?.replace(/\.peras$/, "") ?? "";
  return join(dir, `${name}.js`);
}

const side = check ? 64 : 1024;
/** @type {Record<string, { source: string, run: (m: Module) => string }>} */
const programs = {
  P2: { source: "bench/frame/plasma-f3.peras", run: (m) => String(m.run?.(check ? 2 : 120)) },
  garden: {
    source: "bench/garden/garden.peras",
    run: (m) => {
      const pixels = m.__perasHeap.array("i32", side * side);
      m.render?.(pixels, side, side, 4, 0.37, 0.83);
      const view = pixels.view();
      let h = 0;
      for (const v of view) h = (h * 31 + v) | 0;
      pixels.release();
      return String(h);
    },
  },
};

let seed = 54;
const random = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
/** @param {number[]} xs */
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const k = s.length;
  return k % 2 === 1 ? (s[(k - 1) / 2] ?? NaN) : ((s[k / 2 - 1] ?? NaN) + (s[k / 2] ?? NaN)) / 2;
};

const commit = spawnSync("git", ["rev-parse", "--short", "HEAD"], {
  cwd: root,
  encoding: "utf8",
}).stdout.trim();
/** @type {Record<string, unknown>} */
const results = {};
for (const [name, program] of Object.entries(programs)) {
  const a = await load(build(program.source, `${name}-a`));
  const b = await load(build(program.source, `${name}-b`));
  if (program.run(a) !== program.run(b)) throw new Error(`${name}: the two builds differ`);
  /** @type {number[]} */
  const ta = [];
  /** @type {number[]} */
  const tb = [];
  for (let round = 0; round < ROUNDS; round++) {
    const order =
      round % 2 === 0
        ? [
            [a, ta],
            [b, tb],
          ]
        : [
            [b, tb],
            [a, ta],
          ];
    for (const [m, times] of /** @type {[Module, number[]][]} */ (order)) {
      const t0 = performance.now();
      program.run(m);
      times.push(performance.now() - t0);
    }
  }
  const ratios = tb.map((t, i) => t / (ta[i] ?? NaN));
  const boots = Array.from({ length: RESAMPLES }, () =>
    median(
      Array.from(
        { length: ratios.length },
        () => ratios[Math.floor(random() * ratios.length)] ?? NaN,
      ),
    ),
  ).sort((x, y) => x - y);
  const low = boots[Math.floor(RESAMPLES * 0.025)] ?? NaN;
  const high = boots[Math.ceil(RESAMPLES * 0.975) - 1] ?? NaN;
  results[name] = {
    source: program.source,
    first: ta,
    second: tb,
    ratios,
    median: median(ratios),
    least: Math.min(...ratios),
    most: Math.max(...ratios),
    interval95: [low, high],
    halfWidth: (high - low) / 2,
  };
  console.log(
    `${name}: median ${median(ratios).toFixed(3)} (${Math.min(...ratios).toFixed(3)} to ${Math.max(...ratios).toFixed(3)}), 95 % interval ${low.toFixed(3)} to ${high.toFixed(3)}, half-width ${((high - low) / 2).toFixed(3)}`,
  );
}
const machine = `${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores`;
console.log(`${machine}; Node ${process.version}; ${String(ROUNDS)} rounds; at ${commit}`);
if (!check && out !== undefined) {
  writeFileSync(
    out,
    `${JSON.stringify({ machine, node: process.version, commit, rounds: ROUNDS, resamples: RESAMPLES, seed: 54, programs: results }, null, 1)}\n`,
  );
}
