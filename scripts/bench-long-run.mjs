// Finding M045: an hour of fireflies, 216,000 frames, under TLSF (a0, today)
// and under decision 0043's arena (a1, the compiler at d59e034); the protocol
// is bench/arena/LONG.md, registered before any measure.
//
// Each source is given `start`, the frames already run, so that each chunk
// carries on from the last rather than repeat the first. The versions run in
// one process, each in its own module, chunk by chunk, the order alternating;
// after each chunk: its time, the module's memory, the blocks alive.
//
// Usage: node scripts/bench-long-run.mjs [--check]
//        --check: 3 chunks of 10 frames, totals checked, nothing written.
// Writes bench/arena/long.json otherwise, every chunk of every version.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const check = process.argv.includes("--check");
const CHUNKS = check ? 3 : 216;
const FRAMES = check ? 10 : 1000;
const N = 10_000;
const ARENA_REF = "d59e034";
const root = join(import.meta.dirname, "..");
const work = join(root, "target", "long-run");

/** @param {string} command @param {string[]} args @param {Record<string, string>} [env] @param {string} [cwd] */
function run(command, args, env = {}, cwd = root) {
  const done = spawnSync(command, args, { cwd, encoding: "utf8", env: { ...process.env, ...env } });
  if (done.status !== 0) throw new Error(`${command} ${args.join(" ")}: ${done.stderr}`);
  return done.stdout;
}

/** The perasc of today's tree, or of a commit, each built once in its own target. @param {string | undefined} ref */
function perascOf(ref) {
  if (ref === undefined) {
    run("cargo", ["build", "--release", "-q", "-p", "perasc"]);
    return join(root, "target", "release", "perasc");
  }
  const tree = join(work, "src", ref);
  if (!existsSync(tree)) run("git", ["worktree", "add", "--detach", tree, ref]);
  const target = join(work, "cargo", ref);
  run("cargo", ["build", "--release", "-q", "-p", "perasc"], { CARGO_TARGET_DIR: target }, tree);
  return join(target, "release", "perasc");
}

/** The source given `start`, the rest unchanged. @param {string} text */
function carryOn(text) {
  const head = "export fn run(n: i32, frames: i32): f64 {";
  const side = "  const side = 64;";
  if (!text.includes(head) || !text.includes(side)) throw new Error("the fireflies changed");
  return text.replace(head, "export fn run(n: i32, frames: i32, start: i32): f64 {").replace(
    side,
    `  for (let i = 0; i < n; i++) {
    xs[i] = (xs[i] + 0.0037 * start.toF64()) % 1;
    ys[i] = (ys[i] + 0.0021 * start.toF64()) % 1;
  }
${side}`,
  );
}

/** @typedef {{ run(n: number, frames: number, start: number): number, __perasHeap: { live(): number, memory(): number } }} Loaded */

/**
 * Builds one version and loads it, the module's memory exposed.
 * @param {string} perasc @param {string} source @param {Record<string, string>} env @param {string} as
 * @returns {Promise<Loaded>}
 */
async function build(perasc, source, env, as) {
  const dir = join(work, "build", as);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "frame.peras");
  writeFileSync(file, carryOn(readFileSync(source, "utf8")));
  run(perasc, ["build", file, "--allocator", "tlsf", "--out", dir, "--color", "never"], env);
  const js = join(dir, "frame.js");
  const text = readFileSync(js, "utf8").replace(
    "export const __perasHeap = {",
    "export const __perasHeap = {\n  memory: () => $runtime.memory.buffer.byteLength,",
  );
  const measured = join(dir, "frame.measure.mjs");
  writeFileSync(measured, text);
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(measured).href);
  return /** @type {Loaded} */ (loaded);
}

mkdirSync(work, { recursive: true });
const today = perascOf(undefined);
const arena = perascOf(ARENA_REF);
const dir = join(root, "bench", "arena");
/** @type {Record<string, Loaded>} */
const versions = {
  a0: await build(today, join(dir, "frame.peras"), {}, "a0"),
  "a0 again": await build(today, join(dir, "frame.peras"), {}, "a0-again"),
  a1: await build(arena, join(dir, "a1", "frame.peras"), { PERAS_PROTO_ARENA: "a1" }, "a1"),
};
const names = Object.keys(versions);
/** @type {Record<string, { ms: number, memory: number, live: number }[]>} */
const chunks = Object.fromEntries(names.map((n) => [n, []]));
let failed = false;
for (let c = 0; c < CHUNKS; c++) {
  /** @type {number | undefined} */
  let total;
  for (const name of c % 2 === 0 ? names : [...names].reverse()) {
    const m = versions[name];
    if (m === undefined) continue;
    const t0 = performance.now();
    const got = m.run(N, FRAMES, c * FRAMES);
    const ms = performance.now() - t0;
    chunks[name]?.push({ ms, memory: m.__perasHeap.memory(), live: m.__perasHeap.live() });
    total ??= got;
    if (got !== total) {
      console.error(`chunk ${String(c)}, ${name}: another total`);
      failed = true;
    }
  }
}

/** @param {number[]} xs */
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? Number.NaN;
const edge = Math.min(10, CHUNKS);
/** @param {string} name */
const drift = (name) => {
  const ms = (chunks[name] ?? []).map((x) => x.ms);
  const base = ms.length > 2 * edge ? ms.slice(edge, 2 * edge) : ms.slice(0, edge);
  return median(ms.slice(-edge)) / median(base);
};
const lines = [
  "| Version | Memory after chunk 1 | Memory after chunk 10 | Memory at the end (peak) | Blocks alive, at most | Last 10 chunks / chunks 11 to 20 | Median chunk |",
  "| --- | --- | --- | --- | --- | --- | --- |",
];
for (const name of names) {
  const xs = chunks[name] ?? [];
  lines.push(
    `| ${name} | ${String((xs[0]?.memory ?? 0) / 1024)} KiB | ${String((xs[Math.min(9, xs.length - 1)]?.memory ?? 0) / 1024)} KiB | ${String((xs.at(-1)?.memory ?? 0) / 1024)} KiB | ${String(Math.max(...xs.map((x) => x.live)))} | ${drift(name).toFixed(3)} | ${median(xs.map((x) => x.ms)).toFixed(1)} ms |`,
  );
}
console.log(
  `${cpus()[0]?.model ?? ""}, Node ${process.version}; ${String(CHUNKS)} chunks of ${String(FRAMES)} frames, ${String(N)} fireflies\n${lines.join("\n")}`,
);
if (failed) process.exit(1);
if (!check)
  writeFileSync(
    join(dir, "long.json"),
    `${JSON.stringify({ machine: cpus()[0]?.model, node: process.version, chunks }, null, 1)}\n`,
  );
