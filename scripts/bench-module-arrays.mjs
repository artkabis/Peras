// Decision 0082, P2: the store of 200 squares of the game's city, under c0
// (the managed policy keeps the slots and gives them at every call, copied
// into the store's memory and back) and c2 (the store keeps them in a module
// variable, the policy passes it numbers). The protocol is
// docs/en/decisions/0082-arrays-a-module-keeps.md, registered before any
// measure.
//
// The sources are bench/module-arrays; the city kernel and what it calls are
// taken from examples/game/src/game.peras when the bench runs, never copied
// into the repository. Each version is built by `perasc build` (release,
// the direct backend, `--allocator tlsf`, the production build) into target/module-arrays.
// A round runs 7,200 frames of each version, in chunks of 600, each version
// a fresh instance (its own copy of the build), the order alternated round
// by round, and c0 timed twice (the A/A, finding M042). After each chunk:
// its time and the store's WebAssembly memory, in pages.
//
// Usage: node scripts/bench-module-arrays.mjs [--check] [--rounds N]
//        --check: one round of 1,200 frames, nothing written.
// Writes bench/module-arrays/results.json otherwise.
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { bootstrapMedian, ratios } from "./stats.mjs";

const argv = process.argv.slice(2);
for (const [i, a] of argv.entries())
  if (!["--check", "--rounds"].includes(a) && !(argv[i - 1] === "--rounds" && /^\d+$/.test(a))) {
    console.error(`bench-module-arrays: unknown argument ${a}`);
    process.exit(2);
  }
const check = argv.includes("--check");
const at = argv.indexOf("--rounds");
const ROUNDS = check ? 1 : at >= 0 ? Number(argv[at + 1]) : 5;
const FRAMES = check ? 1200 : 7200;
const CHUNK = 600;
const root = process.cwd();
const work = join(root, "target", "module-arrays");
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

// The city kernel, from the game, with what it calls.
rmSync(work, { recursive: true, force: true });
const src = join(work, "src");
mkdirSync(src, { recursive: true });
cpSync(join(root, "bench", "module-arrays"), src, { recursive: true });
const game = readFileSync(join(root, "examples", "game", "src", "game.peras"), "utf8");
const pieces = ["ushr", "rnd", "cbox", "cbuilding", "city"].map((name) => {
  const found = new RegExp(`^(?:export )?fn ${name}\\(.*?^\\}\\n`, "ms").exec(game);
  if (!found) throw new Error(`game.peras has no ${name}`);
  return found[0].startsWith("export")
    ? found[0]
    : name === "city"
      ? `export ${found[0]}`
      : found[0];
});
writeFileSync(
  join(src, "city.peras"),
  `// From examples/game/src/game.peras.\n${pieces.join("\n")}`,
);

/** @type {Record<string, string>} */
const policies = { c0: "policy-c0", c2: "policy-c2" };
for (const [v, policy] of Object.entries(policies)) {
  sh(perasc, [
    "build",
    join(src, `${policy}.apeiron`),
    "--allocator",
    "tlsf",
    "--out",
    join(work, "build", v),
  ]);
}

/** @typedef {{ start: () => number, run: (n: number) => number, sum: () => number }} Policy */
/** @typedef {{ chunks: number[], pages: number[], drawn: number, sum: number, heap: number[] }} Run */

/**
 * An ES module, by its path.
 * @param {string} path
 * @returns {Promise<unknown>}
 */
const load = (path) => import(pathToFileURL(path).href);

let copies = 0;
/**
 * A fresh instance of version `v`: its build copied, then imported.
 * @param {string} v
 * @returns {Promise<{ policy: Policy, pages: () => number }>}
 */
async function fresh(v) {
  const dir = join(work, "run", `${v}-${String(copies++)}`);
  cpSync(join(work, "build", v), dir, { recursive: true });
  const policy = /** @type {Policy} */ (await load(join(dir, `${policies[v] ?? ""}.js`)));
  /** @typedef {{ array: (k: string, v: number[]) => { view: () => Float64Array } }} Heap */
  const store = /** @type {{ __perasHeap: Heap }} */ (await load(join(dir, `store-${v}.js`)));
  const probe = store.__perasHeap.array("f64", [0]);
  return { policy, pages: () => probe.view().buffer.byteLength / 65536 };
}

/**
 * @param {string} v
 * @returns {Promise<Run>}
 */
async function flight(v) {
  const { policy, pages } = await fresh(v);
  const gc = /** @type {{ gc?: () => void }} */ (globalThis).gc;
  gc?.();
  const heap = [process.memoryUsage().heapUsed];
  policy.start();
  /** @type {number[]} */
  const chunks = [];
  /** @type {number[]} */
  const mem = [];
  let drawn = 0;
  for (let done = 0; done < FRAMES; done += CHUNK) {
    const t0 = performance.now();
    drawn = policy.run(CHUNK);
    chunks.push((performance.now() - t0) / CHUNK);
    mem.push(pages());
  }
  gc?.();
  heap.push(process.memoryUsage().heapUsed);
  return { chunks, pages: mem, drawn, sum: policy.sum(), heap };
}

/** @type {{ order: string[], c0: Run, c0b: Run, c2: Run }[]} */
const rounds = [];
for (let r = 0; r < ROUNDS; r++) {
  const order = r % 2 === 0 ? ["c0", "c2", "c0b"] : ["c0b", "c2", "c0"];
  /** @type {Record<string, Run>} */
  const got = {};
  for (const name of order) {
    console.log(`round ${String(r + 1)}/${String(ROUNDS)}: ${name}`);
    got[name] = await flight(name === "c0b" ? "c0" : name);
  }
  const c0 = got.c0;
  const c0b = got.c0b;
  const c2 = got.c2;
  if (!c0 || !c0b || !c2) throw new Error("a version did not run");
  // The same squares drawn, the same bytes in them (K1).
  if (c0.drawn !== c2.drawn || c0.sum !== c2.sum || c0b.sum !== c0.sum)
    throw new Error(`round ${String(r + 1)}: the versions do not draw the same`);
  rounds.push({ order, c0, c0b, c2 });
}

/** @param {Run} run */
const perFrame = (run) => run.chunks.reduce((a, b) => a + b, 0) / run.chunks.length;
const c0 = rounds.map((r) => perFrame(r.c0));
const c0b = rounds.map((r) => perFrame(r.c0b));
const c2 = rounds.map((r) => perFrame(r.c2));
const speed = bootstrapMedian(ratios(c2, c0));
const aa = bootstrapMedian(ratios(c0b, c0));
const flat = rounds.every((r) => r.c2.pages.every((p) => p === r.c2.pages[0]));
console.log(`\nms a frame, c0: ${c0.map((x) => x.toFixed(3)).join(", ")}`);
console.log(`ms a frame, c2: ${c2.map((x) => x.toFixed(4)).join(", ")}`);
console.log(
  `c2/c0 ${speed.median.toFixed(4)} (${speed.low.toFixed(4)} to ${speed.high.toFixed(4)}); A/A c0b/c0 ${aa.median.toFixed(3)} (${aa.low.toFixed(3)} to ${aa.high.toFixed(3)})`,
);
console.log(
  `pages, c2: ${rounds.map((r) => r.c2.pages.join(" ")).join(" | ")}; c0: ${rounds.map((r) => r.c0.pages.join(" ")).join(" | ")}`,
);
console.log(`c2's memory flat after the first reading: ${flat ? "yes" : "no"}`);

if (!check) {
  const out = {
    protocol: "docs/en/decisions/0082-arrays-a-module-keeps.md, P2",
    date: new Date().toISOString(),
    commit: sh("git", ["rev-parse", "HEAD"]),
    machine: `${cpus()[0]?.model ?? "?"} (${String(cpus().length)} cores), ${process.platform}`,
    node: process.version,
    perasc: sh(perasc, ["--version"]),
    build:
      "perasc build --allocator tlsf (production: integers wrap, no memory checks), release compiler, direct backend",
    frames: FRAMES,
    chunk: CHUNK,
    speed,
    aa,
    flat,
    rounds,
  };
  writeFileSync(join(root, "bench", "module-arrays", "results.json"), JSON.stringify(out));
  console.log("written bench/module-arrays/results.json");
}
