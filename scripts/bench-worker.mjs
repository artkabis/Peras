// Decision 0058, a module imported in a worker (finding F315): the messages
// a page posts to a module worker while the Peras module it imports loads.
// Three options, in Chromium, in one process (finding M017):
//   f0     the loader as it is, the worker importing the module with
//          import(), started once and awaited in its listener (the way of
//          decision 0052's example);
//   f1     `perasc build --worker` (PERAS_PROTO_WORKER=f1), a static import;
//   f2     every loader holds the messages in a worker (PERAS_PROTO_WORKER=f2),
//          a static import;
//   vite   f2's loader as vite-plugin-peras rewrites it (its moduleCode),
//          a static import.
// 1. The messages: the page posts 100 numbers as soon as the worker is made;
//    each answer is add(n, 1); every round must get the 100, in order.
// 2. The time from the worker made to its 100th answer, each round in a new
//    page, the order of the versions alternated, f0 timed against itself
//    (A/A), three runs; each version over f0 round by round, the median and
//    its 95 % interval.
// 3. The bytes of each loader. 4. The lines of each worker.
// 5. The main thread: a page that imports the module and calls it at the top
//    level of its own module gets the answer at once.
//
// Usage: node scripts/bench-worker.mjs [--check] [--rounds N] [--runs N]
//        --check: one round, one run, the messages and the main thread
//        checked, nothing written.
// Writes bench/worker/results.json and RESULTS.md, unless --check.

import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { cpus } from "node:os";
import { extname, join } from "node:path";
import { chromium } from "playwright";
import { moduleCode, splitLoader } from "../packages/vite-plugin-peras/src/index.ts";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const check = process.argv.includes("--check");
/** @param {string} flag @param {number} fallback */
const number = (flag, fallback) => {
  const at = process.argv.indexOf(flag);
  return at < 0 ? fallback : Number(process.argv[at + 1]);
};
const ROUNDS = check ? 1 : number("--rounds", 21);
const RUNS = check ? 1 : number("--runs", 3);
const MESSAGES = 100;

const root = join(import.meta.dirname, "..");
const out = join(root, "target", "bench-worker");
const perasc = join(root, "target", "release", "perasc");
const source = join(root, "bench", "worker", "add.peras");

/**
 * Builds the module into `dir`, the prototype named in PERAS_PROTO_WORKER.
 * @param {string} dir @param {string} proto @param {string[]} extra
 */
const build = (dir, proto, extra) => {
  mkdirSync(dir, { recursive: true });
  const made = spawnSync(
    perasc,
    ["build", source, "--out", dir, "--allocator", "tlsf", "--color", "never", ...extra],
    { encoding: "utf8", env: { ...process.env, PERAS_PROTO_WORKER: proto } },
  );
  if (made.status !== 0) throw new Error(`perasc (${proto}): ${made.stderr}`);
};
build(join(out, "f0"), "", []);
build(join(out, "f1"), "f1", ["--worker"]);
build(join(out, "f2"), "f2", []);
// vite: f2's loader rewritten by the plugin, its .wasm fetched beside it.
{
  const dir = join(out, "vite");
  mkdirSync(dir, { recursive: true });
  const wasm = readFileSync(join(out, "f2", "add.wasm"));
  const parts = splitLoader(readFileSync(join(out, "f2", "add.js"), "utf8"));
  const code = moduleCode(
    { wasm, ...parts, dts: "", inputs: [] },
    'new URL("./add.wasm", import.meta.url)',
  );
  writeFileSync(join(dir, "add.js"), code);
  writeFileSync(join(dir, "add.wasm"), wasm);
}

// The workers: f0 imports in its listener, the others statically.
const WORKERS = {
  // As decision 0052's example does: the import started once, each message
  // awaiting the same promise, which keeps their order. An import() made at
  // each message gives every answer but in another order (tried on
  // 2026-12-02, recorded in the decision).
  dynamic: `const loaded = import("./add.js");
addEventListener("message", async (e) => {
  const { add } = await loaded;
  postMessage(add(e.data, 1));
});
`,
  static: `import { add } from "./add.js";
addEventListener("message", (e) => postMessage(add(e.data, 1)));
`,
};
const PAGE = `<!doctype html><meta charset="utf-8"><script type="module">
const t0 = performance.now();
const w = new Worker("./worker.js", { type: "module" });
const got = [];
window.__done = new Promise((resolve) => {
  w.onmessage = (e) => {
    got.push(e.data);
    if (got.length === ${String(MESSAGES)}) resolve({ ms: performance.now() - t0, got });
  };
  setTimeout(() => resolve({ ms: Number.NaN, got }), 5000);
});
for (let i = 0; i < ${String(MESSAGES)}; i++) w.postMessage(i);
</script>
`;
const MAIN = `<!doctype html><meta charset="utf-8"><script type="module">
import { add } from "./add.js";
window.__main = add(41, 1);
</script>
`;
/** @type {Record<string, { dir: string, worker: "dynamic" | "static" }>} */
const VERSIONS = {
  f0: { dir: "f0", worker: "dynamic" },
  "f0 again": { dir: "f0", worker: "dynamic" },
  f1: { dir: "f1", worker: "static" },
  f2: { dir: "f2", worker: "static" },
  vite: { dir: "vite", worker: "static" },
};
for (const v of Object.values(VERSIONS)) {
  writeFileSync(join(out, v.dir, "worker.js"), WORKERS[v.worker]);
  writeFileSync(join(out, v.dir, "index.html"), PAGE);
  writeFileSync(join(out, v.dir, "main.html"), MAIN);
}

const types = /** @type {Record<string, string>} */ ({
  ".html": "text/html",
  ".js": "text/javascript",
  ".wasm": "application/wasm",
});
const server = createServer((req, res) => {
  const path = join(out, (req.url ?? "/").split("?")[0] ?? "/");
  try {
    const body = readFileSync(path);
    res.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(0);
const address = server.address();
const port = typeof address === "object" && address ? address.port : 0;
// PERAS_CHROMIUM names the Chromium to use; without it, Playwright's own.
const executablePath = process.env.PERAS_CHROMIUM;
const browser = await chromium.launch(executablePath === undefined ? {} : { executablePath });

/** One round of a version: its time to the last answer, and whether all came, in order. @param {string} dir */
const round = async (dir) => {
  const page = await browser.newPage();
  await page.goto(`http://localhost:${String(port)}/${dir}/index.html`);
  /** @type {{ ms: number, got: number[] }} */
  const result = await page.evaluate(
    () =>
      /** @type {{ __done: Promise<{ ms: number, got: number[] }> }} */ (
        /** @type {unknown} */ (globalThis)
      ).__done,
  );
  await page.close();
  const inOrder = result.got.length === MESSAGES && result.got.every((x, i) => x === i + 1);
  return { ms: result.ms, received: result.got.length, inOrder };
};

const names = Object.keys(VERSIONS);
/** @type {Record<string, number[]>} */
const times = Object.fromEntries(names.map((n) => [n, /** @type {number[]} */ ([])]));
/** @type {Record<string, { rounds: number, all: number, received: number[] }>} */
const messages = Object.fromEntries(
  names.map((n) => [n, { rounds: 0, all: 0, received: /** @type {number[]} */ ([]) }]),
);
/** @type {number[]} */
const noise = [];
for (let run = 0; run < RUNS; run++) {
  /** @type {Record<string, number[]>} */
  const local = Object.fromEntries(names.map((n) => [n, /** @type {number[]} */ ([])]));
  // A warm-up of each version, discarded.
  for (const n of names) await round(VERSIONS[n]?.dir ?? "");
  for (let r = 0; r < ROUNDS; r++) {
    const order = r % 2 === 0 ? names : [...names].reverse();
    for (const n of order) {
      const got = await round(VERSIONS[n]?.dir ?? "");
      local[n]?.push(got.ms);
      const m = messages[n];
      if (m) {
        m.rounds += 1;
        if (got.inOrder) m.all += 1;
        m.received.push(got.received);
      }
    }
  }
  for (const n of names) times[n]?.push(...(local[n] ?? []));
  noise.push(bootstrapMedian(ratios(local["f0 again"] ?? [], local.f0 ?? [])).halfWidth);
}

// 5. The main thread.
/** @type {Record<string, unknown>} */
const main = {};
for (const dir of ["f0", "f1", "f2", "vite"]) {
  const page = await browser.newPage();
  await page.goto(`http://localhost:${String(port)}/${dir}/main.html`);
  /** @returns {unknown} */
  const read = () =>
    /** @type {{ __main?: unknown }} */ (/** @type {unknown} */ (globalThis)).__main;
  await page.waitForFunction(read, null, { timeout: 5000 });
  main[dir] = await page.evaluate(read);
  await page.close();
}
await browser.close();
server.close();

/** @param {{ median: number, low: number, high: number }} c */
const ci = (c) => `${c.median.toFixed(3)} (${c.low.toFixed(3)} to ${c.high.toFixed(3)})`;
const lines = [
  "# A module in a worker",
  "",
  `Generated by \`node scripts/bench-worker.mjs\`, for [decision 0058](../../docs/en/decisions/0058-a-module-in-a-worker.md). ${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores; Node ${process.version}; Chromium ${browser.version()}; the module built for production; ${String(ROUNDS)} rounds, ${String(RUNS)} runs, each round a new page.`,
  "",
  "## 1. The messages",
  "",
  `${String(MESSAGES)} numbers posted as soon as the worker is made; the rounds in which every answer came back, in order, and the answers received in each.`,
  "",
  "| Version | rounds with all, in order | answers received, least |",
  "| --- | --- | --- |",
];
for (const n of names) {
  const m = messages[n];
  lines.push(
    `| ${n} | ${String(m?.all ?? 0)} of ${String(m?.rounds ?? 0)} | ${String(Math.min(...(m?.received ?? [0])))} |`,
  );
}
lines.push(
  "",
  "## 2. The time",
  "",
  "From the worker made to its 100th answer, each version over f0 round by round, the median of the ratios (95 % interval), the runs pooled; its median time in ms.",
  "",
  "| Version | over f0 | ms |",
  "| --- | --- | --- |",
);
/** @type {Record<string, unknown>} */
const figures = {};
for (const n of names) {
  const t = times[n] ?? [];
  const over = bootstrapMedian(ratios(t, times.f0 ?? []));
  figures[n] = { over, ms: median(t) };
  lines.push(`| ${n} | ${ci(over)} | ${median(t).toFixed(2)} |`);
}
const bytes = Object.fromEntries(
  ["f0", "f1", "f2", "vite"].map((d) => [d, statSync(join(out, d, "add.js")).size]),
);
lines.push(
  "",
  `The noise, f0 against itself, each run's half-width: ${noise.map((x) => x.toFixed(3)).join(", ")}.`,
  "",
  "## 3 to 5. Bytes, lines and the main thread",
  "",
  `- The loader's bytes: f0 ${String(bytes.f0)}, f1 ${String(bytes.f1)}, f2 ${String(bytes.f2)}, as Vite writes f2 ${String(bytes.vite)}.`,
  `- The worker's lines: f0 ${String(WORKERS.dynamic.trim().split("\n").length)}, with import() in its listener; f1, f2 and Vite ${String(WORKERS.static.trim().split("\n").length)}, a static import.`,
  `- The main thread, \`add(41, 1)\` at the top level of the page's module: ${Object.entries(main)
    .map(([k, v]) => `${k} ${JSON.stringify(v)}`)
    .join(", ")}.`,
  "",
);
console.log(lines.join("\n"));
// The registered checks: the static imports get every answer, f0 too, and
// the main thread answers 42 with every loader.
const failed = [
  ...names.filter((n) => (messages[n]?.all ?? 0) !== (messages[n]?.rounds ?? -1)),
  ...Object.entries(main)
    .filter(([, v]) => v !== 42)
    .map(([k]) => `${k} main thread`),
];
if (failed.length > 0) throw new Error(`decision 0058: ${failed.join(", ")} failed`);
if (!check) {
  const dir = join(root, "bench", "worker");
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "results.json"),
    `${JSON.stringify({ rounds: ROUNDS, runs: RUNS, messages, figures, noise, bytes, main })}\n`,
  );
  writeFileSync(join(dir, "RESULTS.md"), `${lines.join("\n")}\n`);
}
