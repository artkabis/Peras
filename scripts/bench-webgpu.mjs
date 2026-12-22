// Decision 0084: a bridge to WebGPU, under its registered protocol
// (docs/en/decisions/0084-a-bridge-to-webgpu.md). The scene of
// bench/webgpu, its kernel built by `perasc build --allocator tlsf` (the
// production build) into target/webgpu, served from this process and run in
// Chromium with WebGPU (SwiftShader here). Each run is a fresh page, so a
// fresh instance of the module; five rounds, the order alternated, g0 run
// twice for the A/A. S1: 65,536 particles, 3,600 frames; S2: 262,144, 1,200.
//
// Usage: node scripts/bench-webgpu.mjs [--check] [--rounds N]
//        --check: one round of 120 frames each, nothing written.
// Writes bench/webgpu/results.json otherwise.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { cpus } from "node:os";
import { extname, join, normalize } from "node:path";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const argv = process.argv.slice(2);
for (const [i, a] of argv.entries())
  if (!["--check", "--rounds"].includes(a) && !(argv[i - 1] === "--rounds" && /^\d+$/.test(a))) {
    console.error(`bench-webgpu: unknown argument ${a}`);
    process.exit(2);
  }
const check = argv.includes("--check");
const at = argv.indexOf("--rounds");
const ROUNDS = check ? 1 : at >= 0 ? Number(argv[at + 1]) : 5;
const SCENES = check
  ? [
      ["S1", 65536, 120],
      ["S2", 262144, 120],
    ]
  : [
      ["S1", 65536, 3600],
      ["S2", 262144, 1200],
    ];
const root = process.cwd();
const work = join(root, "target", "webgpu");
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
mkdirSync(work, { recursive: true });
sh(perasc, [
  "build",
  join(root, "bench", "webgpu", "particles.peras"),
  "--allocator",
  "tlsf",
  "--out",
  work,
]);
cpSync(join(root, "bench", "webgpu", "scene.js"), join(work, "scene.js"));
writeFileSync(
  join(work, "index.html"),
  '<!doctype html><meta charset="utf-8"><canvas width="256" height="256"></canvas><script type="module" src="./scene.js"></script>',
);

/** @type {Record<string, string>} */
const types = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/"));
  if (path === "/favicon.ico") {
    res.writeHead(204).end();
    return;
  }
  const file = join(work, path === "/" ? "index.html" : path);
  if (!file.startsWith(work) || !existsSync(file)) {
    res.writeHead(404).end();
    return;
  }
  // Isolated across origins, so that performance.now() is precise to a few
  // microseconds rather than a tenth of a millisecond.
  res.writeHead(200, {
    "content-type": types[extname(file)] ?? "application/octet-stream",
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-embedder-policy": "require-corp",
  });
  res.end(readFileSync(file));
});
await new Promise((ok) => {
  server.listen(0, "127.0.0.1", () => {
    ok(undefined);
  });
});
const address = /** @type {import("node:net").AddressInfo} */ (server.address());
const url = `http://127.0.0.1:${String(address.port)}/`;

const { chromium } = await import("playwright");
const browser = await chromium.launch({
  executablePath: process.env.PERAS_CHROMIUM ?? "/opt/pw-browsers/chromium",
  args: ["--enable-unsafe-webgpu", "--js-flags=--expose-gc", "--enable-precise-memory-info"],
});
const engine = browser.version();

/** @typedef {{ ok: boolean, median: number, p99: number, heaps: number[], pages: number[], frames: number, allocated: number, isolated: boolean }} Run */

/**
 * One run of `option` on a fresh page.
 * @param {string} option
 * @param {number} n
 * @param {number} frames
 * @returns {Promise<Run>}
 */
async function run(option, n, frames) {
  const page = await browser.newPage();
  /** @type {string[]} */
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto(url);
  await page.waitForFunction("window.ready === true", null, { timeout: 60_000 });
  /** @type {unknown} */
  let got;
  try {
    got = await page.evaluate(
      `window.run(${JSON.stringify(option)}, ${String(n)}, ${String(frames)})`,
    );
  } catch (e) {
    throw new Error(`${option}: ${String(e)}; ${errors.join("; ")}`, { cause: e });
  }
  const result = /** @type {Run} */ (got);
  await page.close();
  if (errors.length) throw new Error(`${option}: ${errors.join("; ")}`);
  if (!result.ok) throw new Error(`${option}: the GPU's buffers are not the module's arrays (K1)`);
  if (result.frames !== frames) throw new Error(`${option}: ${String(result.frames)} frames`);
  if (!result.isolated) throw new Error(`${option}: the page is not isolated, its clock is coarse`);
  return result;
}

/** @type {Record<string, Record<string, Run[]>>} */
const all = {};
for (const [scene, n, frames] of /** @type {[string, number, number][]} */ (SCENES)) {
  /** @type {Record<string, Run[]>} */
  const runs = { g0: [], g1: [], g2: [], g0b: [] };
  for (let r = 0; r < ROUNDS; r++) {
    const order = ["g0", "g1", "g2", "g0b"];
    if (r % 2 === 1) order.reverse();
    for (const name of order) runs[name]?.push(await run(name === "g0b" ? "g0" : name, n, frames));
    console.log(`${scene} round ${String(r + 1)}/${String(ROUNDS)}`);
  }
  all[scene] = runs;
  /** @param {string} k */
  const meds = (k) => (runs[k] ?? []).map((x) => x.median);
  const aa = bootstrapMedian(ratios(meds("g0b"), meds("g0")));
  for (const k of ["g0", "g1", "g2"]) {
    const ratio = bootstrapMedian(ratios(meds(k), meds("g0")));
    const growth = (runs[k] ?? []).map((x) => (x.heaps.at(-1) ?? 0) - (x.heaps[1] ?? 0));
    const allocated = (runs[k] ?? []).map((x) => x.allocated / x.frames);
    const pages = (runs[k] ?? []).flatMap((x) => x.pages);
    console.log(
      `${scene} ${k}  ms ${median(meds(k)).toFixed(3)}  /g0 ${ratio.median.toFixed(3)} (${ratio.low.toFixed(3)} to ${ratio.high.toFixed(3)})  p99 ${median((runs[k] ?? []).map((x) => x.p99)).toFixed(3)}  heap growth ${String(Math.round(median(growth) / 1024))} KB  allocated ${String(Math.round(median(allocated)))} B a frame  pages ${String(Math.min(...pages))}-${String(Math.max(...pages))}`,
    );
  }
  console.log(
    `${scene} A/A g0b/g0 ${aa.median.toFixed(3)} (${aa.low.toFixed(3)} to ${aa.high.toFixed(3)})`,
  );
}
await browser.close();
server.close();

if (!check) {
  const out = {
    protocol: "docs/en/decisions/0084-a-bridge-to-webgpu.md",
    date: new Date().toISOString(),
    commit: sh("git", ["rev-parse", "HEAD"]),
    machine: `${cpus()[0]?.model ?? "?"} (${String(cpus().length)} cores), ${process.platform}`,
    chromium: engine,
    perasc: sh(perasc, ["--version"]),
    build: "perasc build --allocator tlsf (production), release compiler, direct backend",
    scenes: SCENES,
    runs: all,
  };
  writeFileSync(join(root, "bench", "webgpu", "results.json"), JSON.stringify(out));
  console.log("written bench/webgpu/results.json");
}
