// Decision 0052, L3, the spring of Mnemosyne: what a page does with a long
// conversation once it has it. Five versions (examples/mnemosyne/pages):
// A all at once, B A with content-visibility, C a window on the memory, D C
// with the parsing in a JavaScript worker, E D with that worker in Peras.
//
// 1. The same HTML (G8): the TypeScript renderer and the Peras module, built
//    for production, give the same HTML for every message of every size.
// 2. The journey, in Chromium, a fresh context a page: open at the last
//    message, a key typed at once, and, at 5,000 messages, the history
//    climbed to the first message over ten seconds and back.
// 3. The probes: the time to a usable field, the long tasks, the main
//    thread's busy time and the heap (DevTools Protocol), the frames late
//    while climbing, the window of messages in the page.
// 4. Rounds alternating their order; A run twice as A and "A again", the A/A
//    control; the median of each ratio to A round by round with its 95 %
//    interval, and each probe's growth exponent over the sizes.
//
// Usage: node scripts/bench-mnemosyne.mjs [--check] [--rounds N]
//   --check: 200 messages, one round, a climb of one second, nothing kept.
// Writes target/mnemosyne-run/results.json while it runs; at the end, the
// results and bench/mnemosyne/RESULTS.md.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { cpus } from "node:os";
import { extname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import ts from "typescript";
import { bootstrapMedian, exponent, median, ratios } from "./stats.mjs";

/** @typedef {{ version: string, size: number, painted: number, firstKey: number, usable: number, tasks: { start: number, duration: number }[], frames: number[], climbStart: number, windows: { at: number, first: number, last: number }[], workerMemory: number }} Probes */
/** @typedef {{ __mn?: Probes, __mnClimb?: (ms: number) => Promise<void> }} Scope */
/** @typedef {(text: string) => string} Render */

const check = process.argv.includes("--check");
const roundsAt = process.argv.indexOf("--rounds");
const ROUNDS = check ? 1 : Number(roundsAt > 0 ? process.argv[roundsAt + 1] : 21);
const SIZES = check ? [200] : [500, 5000, 20000];
const CLIMB_SIZE = check ? 200 : 5000;
const CLIMB_MS = check ? 1000 : 10000;
const VERSIONS = ["A", "A again", "B", "C", "D", "E"];
const root = join(import.meta.dirname, "..");
const app = join(root, "examples", "mnemosyne");
const site = join(root, "target", "mnemosyne-site");
const run = join(root, "target", "mnemosyne-run");
const perasc = join(root, "target", "release", "perasc");

// 1. The site: the TypeScript transpiled, the Peras built, the conversations.
rmSync(site, { recursive: true, force: true });
mkdirSync(join(site, "pages"), { recursive: true });
mkdirSync(join(site, "src"), { recursive: true });
/** @param {string} from @param {string} to */
function transpile(from, to) {
  const out = ts.transpileModule(readFileSync(from, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  });
  writeFileSync(to, out.outputText.replaceAll(/(from\s+"[^"]+)\.ts"/g, '$1.js"'));
}
for (const f of readdirSync(join(app, "pages")).filter((f) => f.endsWith(".ts")))
  transpile(join(app, "pages", f), join(site, "pages", f.replace(/\.ts$/, ".js")));
transpile(join(app, "src", "markdown.ts"), join(site, "src", "markdown.js"));
copyFileSync(join(app, "pages", "index.html"), join(site, "pages", "index.html"));
const built = spawnSync(
  perasc,
  [
    "build",
    join(app, "src", "markdown.peras"),
    "--out",
    join(site, "pages"),
    "--allocator",
    "tlsf",
    "--color",
    "never",
  ],
  { encoding: "utf8" },
);
if (built.status !== 0) throw new Error(`perasc: ${built.stderr}`);
const loader = join(site, "pages", "markdown.js");
writeFileSync(
  loader,
  readFileSync(loader, "utf8").replace(
    "export const __perasHeap = {",
    "export const __perasHeap = {\n  memory: () => $runtime.memory.buffer.byteLength,",
  ),
);
/** @param {string} file @returns {Promise<unknown>} */
async function load(file) {
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(file).href);
  return loaded;
}
const { conversation } =
  /** @type {{ conversation: (seed: number, n: number) => { text: string }[] }} */ (
    await load(join(app, "src", "conversation.ts"))
  );
/** @type {Record<number, string[]>} */
const texts = {};
for (const n of SIZES) {
  texts[n] = conversation(54, n).map((m) => m.text);
  writeFileSync(join(site, "pages", `conv-${String(n)}.json`), JSON.stringify(texts[n]));
}

// The same HTML (G8), checked before any time is taken.
const tsRender = /** @type {{ render: Render }} */ (await load(join(site, "src", "markdown.js")))
  .render;
const perasRender = /** @type {{ render: Render }} */ (await load(loader)).render;
/** @type {Record<number, string>} */
const digests = {};
for (const n of SIZES) {
  const a = createHash("sha256");
  const b = createHash("sha256");
  for (const t of texts[n] ?? []) {
    a.update(tsRender(t));
    b.update(perasRender(t));
  }
  const [da, db] = [a.digest("hex"), b.digest("hex")];
  if (da !== db) throw new Error(`${String(n)} messages: the two renderers differ`);
  digests[n] = da;
}

// 2. The journey.
/** @type {Record<string, string>} */
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".json": "application/json",
  ".wasm": "application/wasm",
};
const server = createServer((req, res) => {
  const path = join(site, decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/"));
  try {
    const body = readFileSync(path);
    res.writeHead(200, {
      "content-type": types[extname(path)] ?? "application/octet-stream",
    });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((ok) => {
  server.listen(0, "127.0.0.1", () => {
    ok(undefined);
  });
});
const address = server.address();
const port = typeof address === "object" && address !== null ? address.port : 0;
const executablePath = process.env.PERAS_CHROMIUM;
const browser = await chromium.launch(executablePath === undefined ? {} : { executablePath });

/** @param {import("playwright").CDPSession} cdp */
async function metrics(cdp) {
  const { metrics: list } = await cdp.send("Performance.getMetrics");
  return Object.fromEntries(list.map((m) => [m.name, m.value]));
}

/** @param {string} version @param {number} n */
async function journey(version, n) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  const v = version === "A again" ? "A" : version;
  await page.goto(`http://127.0.0.1:${String(port)}/pages/index.html?v=${v}&n=${String(n)}`, {
    waitUntil: "commit",
  });
  // A key, again until the page has taken one: one sent before the field
  // exists is lost; one sent while the page is blocked waits in its queue.
  const deadline = Date.now() + 180_000;
  for (;;) {
    const state = await page.evaluate(() => {
      const scope = /** @type {Scope} */ (/** @type {unknown} */ (globalThis));
      return { key: scope.__mn?.firstKey ?? -1, usable: scope.__mn?.usable ?? -1 };
    });
    if (state.usable >= 0) break;
    if (Date.now() > deadline)
      throw new Error(`${version} at ${String(n)}: no usable field; ${errors.join("; ")}`);
    if (state.key < 0) await page.keyboard.press("KeyM");
    await sleep(20);
  }
  const opened = await metrics(cdp);
  let climbed = null;
  if (n === CLIMB_SIZE) {
    await page.evaluate(async (ms) => {
      await /** @type {Scope} */ (/** @type {unknown} */ (globalThis)).__mnClimb?.(ms);
    }, CLIMB_MS);
    climbed = await metrics(cdp);
  }
  const mn = /** @type {Probes} */ (
    await page.evaluate(() => /** @type {Scope} */ (/** @type {unknown} */ (globalThis)).__mn)
  );
  await context.close();
  if (errors.length > 0) throw new Error(`${version} at ${String(n)}: ${errors.join("; ")}`);
  const opening = mn.tasks.filter((t) => t.start < mn.usable);
  const climbing = mn.climbStart >= 0 ? mn.tasks.filter((t) => t.start >= mn.climbStart) : [];
  return {
    usable: mn.usable,
    painted: mn.painted,
    firstKey: mn.firstKey,
    openingTasks: opening.length,
    openingTaskMs: opening.reduce((s, t) => s + t.duration, 0),
    climbTasks: climbing.length,
    climbTaskMs: climbing.reduce((s, t) => s + t.duration, 0),
    // A frame is late when it was dropped: its interval more than 1.5 times
    // the run's median interval (departure: the registered 16.7 ms counted
    // the clock's jitter, 16.8 ms, as late).
    framesLate: mn.frames.filter((f) => f > 1.5 * median(mn.frames)).length,
    frames: mn.frames.length,
    busyOpening: (opened.TaskDuration ?? 0) * 1000,
    busyClimb:
      climbed === null ? null : ((climbed.TaskDuration ?? 0) - (opened.TaskDuration ?? 0)) * 1000,
    heap: opened.JSHeapUsedSize ?? 0,
    nodes: opened.Nodes ?? 0,
    workerMemory: mn.workerMemory,
    tasks: mn.tasks,
    windows: mn.windows,
    frameIntervals: mn.frames,
    climbStart: mn.climbStart,
  };
}

mkdirSync(run, { recursive: true });
const commit = spawnSync("git", ["rev-parse", "--short", "HEAD"], {
  cwd: root,
  encoding: "utf8",
}).stdout.trim();
const record = {
  commit,
  machine: `${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores`,
  node: process.version,
  chromium: browser.version(),
  rounds: ROUNDS,
  sizes: SIZES,
  climb: { size: CLIMB_SIZE, ms: CLIMB_MS },
  digests,
  /** @type {Record<string, Record<string, unknown[]>>} */
  runs: {},
};
for (const n of SIZES) {
  record.runs[String(n)] = Object.fromEntries(VERSIONS.map((v) => [v, []]));
}
// A journey of each version, discarded: the first pages of a fresh browser
// pay its cold start (decision 0052's record, departures before the measure).
for (const v of VERSIONS) await journey(v, SIZES[0] ?? 500);
for (let round = 0; round < ROUNDS; round++) {
  const order = round % 2 === 0 ? VERSIONS : [...VERSIONS].reverse();
  for (const n of SIZES) {
    for (const v of order) {
      const r = await journey(v, n);
      record.runs[String(n)]?.[v]?.push(r);
      console.log(
        `round ${String(round + 1)}, ${String(n)}, ${v}: usable ${r.usable.toFixed(0)} ms, ${String(r.openingTasks)} long tasks`,
      );
    }
    writeFileSync(join(run, "results.json"), JSON.stringify(record));
  }
}
await browser.close();
server.close();

// 4. The figures.
/** @param {number} n @param {string} v @param {string} key */
const series = (n, v, key) =>
  /** @type {Record<string, number>[]} */ (record.runs[String(n)]?.[v] ?? []).map((r) =>
    Number(r[key]),
  );
const f = (/** @type {number} */ x, d = 3) => (Number.isFinite(x) ? x.toFixed(d) : "–");
const ci = (/** @type {{ median: number, low: number, high: number }} */ c) =>
  `${f(c.median)} (${f(c.low)} to ${f(c.high)})`;
const lines = [
  "# The spring of Mnemosyne: the measure",
  "",
  `Generated by \`node scripts/bench-mnemosyne.mjs\`, for [decision 0052](../../docs/en/decisions/0052-beside-javascript.md)'s L3, at \`${commit}\`. ${record.machine}; Node ${record.node}; Chromium ${record.chromium}; ${String(ROUNDS)} rounds, the order alternating; every round's raw probes in [results.json](results.json).`,
  "",
  `The same HTML in both renderers at every size (SHA-256 of the conversation's HTML at ${String(SIZES.at(-1))} messages: \`${(digests[SIZES.at(-1) ?? 0] ?? "").slice(0, 16)}…\`).`,
  "",
];
for (const n of SIZES) {
  lines.push(`## ${n.toLocaleString("en")} messages`, "");
  lines.push(
    "| Version | Time to a usable field, ms, median | / A, median (95 %) | Long tasks while opening, ms | In the page, nodes | Heap, MiB |",
    "| --- | ---: | --- | ---: | ---: | ---: |",
  );
  for (const v of VERSIONS) {
    const usable = series(n, v, "usable");
    const r = bootstrapMedian(ratios(usable, series(n, "A", "usable")));
    lines.push(
      `| ${v} | ${f(median(usable), 0)} | ${v === "A" ? "1" : ci(r)} | ${f(median(series(n, v, "openingTaskMs")), 0)} | ${f(median(series(n, v, "nodes")), 0)} | ${f(median(series(n, v, "heap")) / 1048576, 1)} |`,
    );
  }
  lines.push("");
}
lines.push(
  `## The climb, ${CLIMB_SIZE.toLocaleString("en")} messages, ${String(CLIMB_MS / 1000)} s up and back`,
  "",
);
lines.push(
  "| Version | Long tasks, ms, median | / C, median (95 %) | Frames late (> 16.7 ms) | Busy, ms |",
  "| --- | ---: | --- | ---: | ---: |",
);
for (const v of VERSIONS) {
  const t = series(CLIMB_SIZE, v, "climbTaskMs");
  const r = bootstrapMedian(ratios(t, series(CLIMB_SIZE, "C", "climbTaskMs")));
  lines.push(
    `| ${v} | ${f(median(t), 0)} | ${ci(r)} | ${f(median(series(CLIMB_SIZE, v, "framesLate")), 0)} | ${f(median(series(CLIMB_SIZE, v, "busyClimb")), 0)} |`,
  );
}
lines.push("");
if (SIZES.length > 1) {
  lines.push(
    "## How the time to a usable field grows",
    "",
    "| Version | k of t ≈ c · n^k (95 %) |",
    "| --- | --- |",
  );
  for (const v of VERSIONS) {
    const e = exponent(
      SIZES,
      SIZES.map((n) => series(n, v, "usable")),
    );
    lines.push(`| ${v} | ${f(e.k)} (${f(e.low)} to ${f(e.high)}) |`);
  }
  lines.push("");
}
console.log(lines.join("\n"));
if (!check) {
  const out = join(root, "bench", "mnemosyne");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "results.json"), `${JSON.stringify(record)}\n`);
  writeFileSync(join(out, "RESULTS.md"), `${lines.join("\n")}\n`);
}
