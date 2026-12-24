// Decision 0083: memory streamed by proximity, under its registered protocol
// (docs/en/decisions/0083-memory-streamed-by-proximity.md). Four policies,
// n0, p0, l1 and s1 (bench/proximity), on decision 0082's store of squares
// of the game's city, whose kernel is taken from examples/game/src/game.peras
// when the bench runs. Each policy is built by `perasc build` (release, the
// direct backend, `--allocator tlsf`, the production build) into target/proximity.
//
//   1. Counts: each policy on J1 and on J2 with seeds 1, 2 and 3, a budget
//      of 200, run twice (they must agree), then of 300 for the counts only;
//      in view, missed, drawn for nothing, the waits; K1's check of every
//      square kept against the kernel alone.
//   2. Times: five rounds of J1, the order alternated, p0 twice (the A/A),
//      each run a fresh instance; each frame timed, the store drawing, and
//      again the policy alone (nothing drawn); the store's memory every 600
//      frames and the JavaScript heap at the start and the end.
//
// Usage: node --expose-gc scripts/bench-proximity.mjs [--check] [--rounds N]
//        --check: 600 frames, one round, nothing written.
// Writes bench/proximity/results.json otherwise.
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const argv = process.argv.slice(2);
for (const [i, a] of argv.entries())
  if (!["--check", "--rounds"].includes(a) && !(argv[i - 1] === "--rounds" && /^\d+$/.test(a))) {
    console.error(`bench-proximity: unknown argument ${a}`);
    process.exit(2);
  }
const check = argv.includes("--check");
const at = argv.indexOf("--rounds");
const ROUNDS = check ? 1 : at >= 0 ? Number(argv[at + 1]) : 5;
const FRAMES = check ? 600 : 7200;
const CHUNK = 600;
const POLICIES = ["n0", "p0", "l1", "s1"];
const root = process.cwd();
const work = join(root, "target", "proximity");
const perasc = join(root, "target", "release", "perasc");

/**
 * @param {string} cmd
 * @param {string[]} args
 * @returns {string}
 */
function sh(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: root, encoding: "utf8", timeout: 600_000 });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")}: ${r.stdout}${r.stderr}`);
  return r.stdout.trim();
}

rmSync(work, { recursive: true, force: true });
const src = join(work, "src");
mkdirSync(src, { recursive: true });
cpSync(join(root, "bench", "proximity"), src, { recursive: true });
const game = readFileSync(join(root, "examples", "game", "src", "game.peras"), "utf8");
const pieces = ["ushr", "rnd", "cbox", "cbuilding", "city"].map((name) => {
  const found = new RegExp(`^(?:export )?fn ${name}\\(.*?^\\}\\n`, "ms").exec(game);
  if (!found) throw new Error(`game.peras has no ${name}`);
  return found[0].startsWith("export") || name !== "city" ? found[0] : `export ${found[0]}`;
});
writeFileSync(
  join(src, "city.peras"),
  `// From examples/game/src/game.peras.\n${pieces.join("\n")}`,
);
for (const p of POLICIES)
  sh(perasc, [
    "build",
    join(src, `policy-${p}.apeiron`),
    "--allocator",
    "tlsf",
    "--out",
    join(work, "build", p),
  ]);

/**
 * @typedef {{ start: (b: number, j: number, s: number) => number, step: (paint: boolean) => number,
 *   report: () => number[], check: () => boolean }} Policy
 * @typedef {{ array: (k: string, v: number[]) => { view: () => Float64Array } }} Heap
 */

/**
 * An ES module, by its path.
 * @param {string} path
 * @returns {Promise<unknown>}
 */
const load = (path) => import(pathToFileURL(path).href);

let copies = 0;
/**
 * A fresh instance of policy `p`, and a reader of its store's pages.
 * @param {string} p
 * @returns {Promise<{ policy: Policy, pages: () => number }>}
 */
async function fresh(p) {
  const dir = join(work, "run", `${p}-${String(copies++)}`);
  cpSync(join(work, "build", p), dir, { recursive: true });
  const policy = /** @type {Policy} */ (await load(join(dir, `policy-${p}.js`)));
  const store = /** @type {{ __perasHeap: Heap }} */ (await load(join(dir, "store.js")));
  const probe = store.__perasHeap.array("f64", [0]);
  return { policy, pages: () => probe.view().buffer.byteLength / 65536 };
}

/**
 * The counts of a journey.
 * @param {string} p
 * @param {number} budget
 * @param {number} journey
 * @param {number} seed
 */
async function counts(p, budget, journey, seed) {
  const { policy } = await fresh(p);
  policy.start(budget, journey, seed);
  for (let f = 0; f < FRAMES; f++) policy.step(true);
  const [inView = 0, missed = 0, forNothing = 0, drawn = 0, waits = 0, wait50 = 0, wait95 = 0] =
    policy.report();
  return {
    inView,
    missed,
    missRate: missed / inView,
    forNothing,
    drawn,
    waits,
    wait50,
    wait95,
    ok: policy.check(),
  };
}

/**
 * One timed flight of J1, drawing or not.
 * @param {string} p
 * @param {boolean} paint
 */
async function timed(p, paint) {
  const { policy, pages } = await fresh(p);
  const gc = /** @type {{ gc?: () => void }} */ (globalThis).gc;
  gc?.();
  const heap = [process.memoryUsage().heapUsed];
  policy.start(200, 1, 1);
  const times = new Float64Array(FRAMES);
  /** @type {number[]} */
  const mem = [];
  for (let f = 0; f < FRAMES; f++) {
    const t0 = performance.now();
    policy.step(paint);
    times[f] = performance.now() - t0;
    if ((f + 1) % CHUNK === 0) mem.push(pages());
  }
  gc?.();
  heap.push(process.memoryUsage().heapUsed);
  const sorted = [...times].sort((a, b) => a - b);
  return {
    median: median(sorted),
    p99: sorted[Math.floor(sorted.length * 0.99)] ?? Number.NaN,
    missedFrames: sorted.filter((t) => t > 8).length,
    pages: mem,
    heap,
  };
}

// 1. Counts.
/** @type {Record<string, Record<string, Awaited<ReturnType<typeof counts>>>>} */
const tables = {};
const journeys = /** @type {const} */ ([
  ["J1", 1, 1],
  ["J2-1", 2, 1],
  ["J2-2", 2, 2],
  ["J2-3", 2, 3],
]);
for (const budget of [200, 300]) {
  for (const [name, journey, seed] of journeys) {
    const row = /** @type {Record<string, Awaited<ReturnType<typeof counts>>>} */ ({});
    for (const p of POLICIES) {
      const a = await counts(p, budget, journey, seed);
      const b = await counts(p, budget, journey, seed);
      if (JSON.stringify(a) !== JSON.stringify(b))
        throw new Error(`${p} ${name}: two runs disagree`);
      if (!a.ok) throw new Error(`${p} ${name}: a square kept is not the kernel's (K1)`);
      row[p] = a;
    }
    tables[`${name} B=${String(budget)}`] = row;
    console.log(`${name} B=${String(budget)}`);
    for (const p of POLICIES) {
      const c = row[p];
      if (c)
        console.log(
          `  ${p}  missed ${c.missRate.toFixed(5)}  drawn for nothing ${String(c.forNothing)}  drawn ${String(c.drawn)}  wait ${String(c.wait50)} / ${String(c.wait95)}`,
        );
    }
  }
}

// 2. Times.
/** @type {Record<string, Awaited<ReturnType<typeof timed>>[]>} */
const runs = { n0: [], p0: [], p0b: [], l1: [], s1: [] };
/** @type {Record<string, Awaited<ReturnType<typeof timed>>[]>} */
const alone = { n0: [], p0: [], l1: [], s1: [] };
for (let r = 0; r < ROUNDS; r++) {
  const order = ["n0", "p0", "l1", "s1", "p0b"];
  if (r % 2 === 1) order.reverse();
  for (const name of order) {
    const p = name === "p0b" ? "p0" : name;
    runs[name]?.push(await timed(p, true));
    if (name !== "p0b") alone[p]?.push(await timed(p, false));
  }
  console.log(`round ${String(r + 1)}/${String(ROUNDS)}`);
}
/** @param {string} name */
const medians = (name) => (runs[name] ?? []).map((x) => x.median);
const aa = bootstrapMedian(ratios(medians("p0b"), medians("p0")));
for (const p of POLICIES) {
  const ratio = bootstrapMedian(ratios(medians(p), medians("p0")));
  const missed = (runs[p] ?? []).map((x) => x.missedFrames);
  const pages = (runs[p] ?? []).flatMap((x) => x.pages);
  console.log(
    `${p}  ms a frame ${median(medians(p)).toFixed(4)}  /p0 ${ratio.median.toFixed(3)} (${ratio.low.toFixed(3)} to ${ratio.high.toFixed(3)})  p99 ${median((runs[p] ?? []).map((x) => x.p99)).toFixed(3)}  policy alone ${median((alone[p] ?? []).map((x) => x.median)).toFixed(4)}  frames missed ${missed.join(",")}  pages ${String(Math.min(...pages))}-${String(Math.max(...pages))}`,
  );
}
console.log(`A/A p0b/p0 ${aa.median.toFixed(3)} (${aa.low.toFixed(3)} to ${aa.high.toFixed(3)})`);

if (!check) {
  const out = {
    protocol: "docs/en/decisions/0083-memory-streamed-by-proximity.md",
    date: new Date().toISOString(),
    commit: sh("git", ["rev-parse", "HEAD"]),
    machine: `${cpus()[0]?.model ?? "?"} (${String(cpus().length)} cores), ${process.platform}`,
    node: process.version,
    perasc: sh(perasc, ["--version"]),
    build:
      "perasc build --allocator tlsf (production: integers wrap, no memory checks), release compiler, direct backend",
    frames: FRAMES,
    tables,
    runs,
    alone,
    aa,
  };
  writeFileSync(join(root, "bench", "proximity", "results.json"), JSON.stringify(out));
  console.log("written bench/proximity/results.json");
}
