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
//          [--versions A,B,...] [--out DIR] [--report FILE]
//   --check: 200 messages, one round, a climb of one second, nothing kept.
//   --versions: the versions measured, "X again" an A/A control of X.
//   --out: the directory under bench/mnemosyne the results go to.
//   --report: no measure; the figures again from a results.json.
// Writes target/mnemosyne-run/results.json while it runs; at the end, the
// results and RESULTS.md in bench/mnemosyne (or its --out directory), and
// the observatory's scene.json (scripts/mnemosyne-scene.mjs).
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
import { scene } from "./mnemosyne-scene.mjs";
import { bootstrapMedian, exponent, median, ratios } from "./stats.mjs";

/** @typedef {{ version: string, size: number, painted: number, firstKey: number, usable: number, tasks: { start: number, duration: number }[], frames: number[], climbStart: number, windows: { at: number, first: number, last: number }[], workerMemory: number, workerParse: number, readable: number }} Probes */
/** @typedef {{ __mn?: Probes, __mnClimb?: (ms: number) => Promise<void> }} Scope */
/** @typedef {(text: string) => string} Render */
/** @typedef {{ commit: string, machine: string, node: string, chromium: string, rounds: number, sizes: number[], climb: { size: number, ms: number }, digests: Record<number, string>, runs: Record<string, Record<string, unknown[]>> }} Run */

const check = process.argv.includes("--check");
const roundsAt = process.argv.indexOf("--rounds");
const ROUNDS = check ? 1 : Number(roundsAt > 0 ? process.argv[roundsAt + 1] : 21);
const SIZES = check ? [200] : [500, 5000, 20000];
const CLIMB_SIZE = check ? 200 : 5000;
const CLIMB_MS = check ? 1000 : 10000;
/** @param {string} flag */
const arg = (flag) => {
  const i = process.argv.indexOf(flag);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const VERSIONS = (arg("--versions") ?? "A,A again,B,C,D,E").split(",");
const root = join(import.meta.dirname, "..");
const outDir = join(root, "bench", "mnemosyne", arg("--out") ?? "");
const reportFrom = arg("--report");
if (reportFrom !== undefined) {
  /** @type {unknown} */
  const saved = JSON.parse(readFileSync(reportFrom, "utf8"));
  report(/** @type {Run} */ (saved), outDir);
  process.exit(0);
}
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
  const v = version.replace(/ again$/, "");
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
  // The newest message readable, then, for D and E, the worker's whole
  // reading, H11's quantity: a version that never shows its text fails here
  // rather than being timed (finding F310).
  for (;;) {
    const state = await page.evaluate(() => {
      const mn = /** @type {Scope} */ (/** @type {unknown} */ (globalThis)).__mn;
      return { readable: mn?.readable ?? -1, parsed: mn?.workerParse ?? -1 };
    });
    if (state.readable >= 0 && (state.parsed >= 0 || !(v === "D" || v === "E"))) break;
    if (Date.now() > deadline)
      throw new Error(`${version} at ${String(n)}: no readable message or no worker's end`);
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
    readable: mn.readable,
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
    workerParse: mn.workerParse,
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
report(record, check ? null : outDir);
// The observatory's third scene replays the median rounds of this run.
if (!check && arg("--out") === undefined)
  writeFileSync(
    join(outDir, "scene.json"),
    `${JSON.stringify(scene(/** @type {import("./mnemosyne-scene.mjs").Full} */ (/** @type {unknown} */ (record))))}\n`,
  );

/**
 * The record kept in the repository: each round's figures, no list. The
 * lists of a journey (its long tasks, its windows, its frames, which only the
 * scene replays) stay in target/mnemosyne-run/results.json, written again by
 * each run: kept here they made 12 MB of JSON (finding M052).
 * @param {Run} record
 * @returns {Run}
 */
function compact(record) {
  /** @type {Run["runs"]} */
  const runs = {};
  for (const [n, versions] of Object.entries(record.runs)) {
    runs[n] = Object.fromEntries(
      Object.entries(versions).map(([v, rounds]) => [
        v,
        rounds.map((r) =>
          Object.fromEntries(
            Object.entries(/** @type {Record<string, unknown>} */ (r)).filter(
              ([, x]) => !Array.isArray(x),
            ),
          ),
        ),
      ]),
    );
  }
  return { ...record, runs };
}

/**
 * The tables of RESULTS.md, from a record; written to `dir` unless it is null.
 * @param {Run} record
 * @param {string | null} dir
 */
function report(record, dir) {
  const sizes = record.sizes;
  const versions = Object.keys(record.runs[String(sizes[0])] ?? {});
  const ref = versions.includes("A") ? "A" : (versions[0] ?? "A");
  /** @param {number} n @param {string} v @param {string} key */
  const series = (n, v, key) =>
    /** @type {Record<string, number>[]} */ (record.runs[String(n)]?.[v] ?? []).map((r) =>
      Number(r[key]),
    );
  const f = (/** @type {number} */ x, d = 3) => (Number.isFinite(x) ? x.toFixed(d) : "–");
  const ci = (/** @type {{ median: number, low: number, high: number }} */ c, d = 3) =>
    `${f(c.median, d)} (${f(c.low, d)} to ${f(c.high, d)})`;
  const lines = [
    "# The spring of Mnemosyne: the measure",
    "",
    `Generated by \`node scripts/bench-mnemosyne.mjs\`, for [decision 0052](${dir !== null && dir !== join(root, "bench", "mnemosyne") ? "../" : ""}../../docs/en/decisions/0052-beside-javascript.md)'s L3, at \`${record.commit}\`. ${record.machine}; Node ${record.node}; Chromium ${record.chromium}; ${String(record.rounds)} rounds, the order alternating, one journey of each version first, discarded; every round's raw probes in [results.json](results.json). Each figure is a median with its 95 % interval, by a bootstrap of 10,000 resamples (\`scripts/stats.mjs\`); a ratio is taken round by round.`,
    "",
    `The same HTML in both renderers at every size (SHA-256 of the conversation's HTML at ${String(sizes.at(-1))} messages: \`${(record.digests[sizes.at(-1) ?? 0] ?? "").slice(0, 16)}…\`).`,
    "",
  ];
  for (const n of sizes) {
    lines.push(`## ${n.toLocaleString("en")} messages`, "");
    lines.push(
      `| Version | Time to a usable field, ms (95 %) | / ${ref}, round by round (95 %) | Newest message readable, ms (95 %) | Long tasks while opening, ms | In the page, nodes | Heap, MiB |`,
      "| --- | --- | --- | --- | ---: | ---: | ---: |",
    );
    for (const v of versions) {
      const usable = series(n, v, "usable");
      const r = bootstrapMedian(ratios(usable, series(n, ref, "usable")));
      lines.push(
        `| ${v} | ${ci(bootstrapMedian(usable), 0)} | ${v === ref ? "1" : ci(r)} | ${ci(bootstrapMedian(series(n, v, "readable")), 0)} | ${f(median(series(n, v, "openingTaskMs")), 0)} | ${f(median(series(n, v, "nodes")), 0)} | ${f(median(series(n, v, "heap")) / 1048576, 1)} |`,
      );
    }
    lines.push("");
  }
  const C = record.climb.size;
  if (versions.some((v) => series(C, v, "frames").some((x) => x > 0))) {
    lines.push(
      `## The climb, ${C.toLocaleString("en")} messages, ${String(record.climb.ms / 1000)} s up and back`,
      "",
      "| Version | Long tasks, ms (95 %) | Frames dropped, > 1.5 × the median interval (95 %) | Busy, ms (95 %) |",
      "| --- | --- | --- | --- |",
    );
    for (const v of versions) {
      lines.push(
        `| ${v} | ${ci(bootstrapMedian(series(C, v, "climbTaskMs")), 0)} | ${ci(bootstrapMedian(series(C, v, "framesLate")), 0)} | ${ci(bootstrapMedian(series(C, v, "busyClimb")), 0)} |`,
      );
    }
    lines.push("");
  }
  const workers = versions.filter((v) =>
    series(sizes[0] ?? 0, v, "workerParse").some((x) => x >= 0),
  );
  if (workers.length > 0) {
    lines.push(
      "## The worker's reading, H11",
      "",
      "The time the worker spends in `render` over the whole conversation, on its own clock.",
      "",
      `| Size | ${workers.map((v) => `${v}, ms (95 %)`).join(" | ")} | E / D, round by round (95 %) |`,
      `| ---: | ${workers.map(() => "---").join(" | ")} | --- |`,
    );
    for (const n of sizes) {
      const ed = bootstrapMedian(
        ratios(series(n, "E", "workerParse"), series(n, "D", "workerParse")),
      );
      lines.push(
        `| ${n.toLocaleString("en")} | ${workers.map((v) => ci(bootstrapMedian(series(n, v, "workerParse")), 1)).join(" | ")} | ${ci(ed)} |`,
      );
    }
    lines.push("");
  }
  if (sizes.length > 1) {
    lines.push(
      "## How the time to a usable field grows",
      "",
      "| Version | k of t ≈ c · n^k (95 %) |",
      "| --- | --- |",
    );
    for (const v of versions) {
      const e = exponent(
        sizes,
        sizes.map((n) => series(n, v, "usable")),
      );
      lines.push(`| ${v} | ${f(e.k)} (${f(e.low)} to ${f(e.high)}) |`);
    }
    lines.push("");
  }
  console.log(lines.join("\n"));
  if (dir !== null) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "results.json"), `${JSON.stringify(compact(record))}\n`);
    writeFileSync(join(dir, "RESULTS.md"), `${lines.join("\n")}\n`);
  }
}
