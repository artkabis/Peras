// The harmony of the spheres (decision 0075): Pythagorean spheres added one
// at a time as voices of an AudioWorklet until the first dropout, in
// TypeScript as usually written (A), TypeScript written for speed (B), Peras
// (C), the floor written by hand in WebAssembly (F), and A and C again as
// controls (A2, C2), each in a fresh page of Chromium, at real time.
//
// Before any time is taken, every version renders one second offline and
// gives the same bytes (G8). Then, per run: P1, the voices held, every
// version in every round, untraced; then P2, every version at half of A's
// median voices held, 20 seconds traced: each quantum's
// AudioWorkletHandler::Process, the collector's events on the audio thread,
// the dropouts Chromium counts, the worklet's heap read on its own session.
//
// Usage: node scripts/bench-spheres.mjs [--check] [--runs N] [--rounds N] [--out DIR] [--scene]
// --check runs every line with one small round (P1 bounded at 16 spheres,
// P2 at 8 spheres for one second) and writes its tables to a temporary
// folder. --scene builds the versions and serves the scene's page, drawn
// from bench/spheres/results.json, without measuring. An unknown argument
// stops it (finding M067). PERAS_CHROMIUM names the browser (default
// /opt/pw-browsers/chromium).
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { cpus, tmpdir } from "node:os";
import { extname, join } from "node:path";
import { Buffer } from "node:buffer";
import { clearTimeout, setTimeout } from "node:timers";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";
import ts from "typescript";
import { minify } from "vite";

const { fetch, WebSocket } = globalThis;

/**
 * @typedef {{ held: number, quanta: number, time: number, bound?: string }} Ramp
 * @typedef {{ usedSize: number, totalSize: number, backingStorageSize: number, module: number }} Heap
 * @typedef {{ quanta: number, worst: number, worstHeld: number, worstStart: number, p99: number,
 *   p999: number, p99Held: number, p999Held: number, median: number, late: number, gcCount: number,
 *   gcSum: number, gcLongest: number, gcQuanta: number, gcLoading: number, deopts: number }} Traced
 * @typedef {Traced & { underruns: number, voices: number, heap: Heap }} Hold
 * @typedef {{ run: number, spheres: number, p1: Record<string, Ramp>[], p2: Record<string, Hold>[] }} Run
 * @typedef {{ ph: string, name: string, cat?: string, ts: number, dur?: number, tid: number,
 *   args?: { name?: string } }} TraceEvent
 * @typedef {{ median: number, low: number, high: number, n: number }} Interval
 * @typedef {{ claim: string, verdict: string, sde?: number, runs?: (Interval & { verdict: string })[] }} Verdict
 */

const root = join(import.meta.dirname, "..");
const bench = join(root, "bench", "spheres");
const perasc = join(root, "target", "release", "perasc");

// --- Arguments ----------------------------------------------------------------
const argv = process.argv.slice(2);
let check = false;
let runs = 3;
let rounds = 7;
let out = bench;
let scene = false;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "--check") check = true;
  else if (a === "--runs") runs = Number(argv[++i]);
  else if (a === "--rounds") rounds = Number(argv[++i]);
  else if (a === "--out") out = String(argv[++i]);
  else if (a === "--scene") scene = true;
  else {
    console.error(`bench-spheres: unknown argument ${String(a)}`);
    process.exit(2);
  }
}
if (check) {
  runs = 1;
  rounds = 1;
  out = mkdtempSync(join(tmpdir(), "bench-spheres-"));
}
const RAMP_MAX = check ? 16 : 4096;
const RAMP_SECONDS = 90;
const HOLD_SECONDS = check ? 1 : 20;
const EVERY = 8;
const QUANTUM_US = (128 / 48000) * 1e6;
const START_QUANTA = 375;

/** The versions, in the protocol's order; each is a folder of the site. */
const versions = [
  { id: "A", processor: "spheres.ts", kind: "ts" },
  { id: "A2", processor: "spheres.ts", kind: "ts" },
  { id: "B", processor: "spheres-fast.ts", kind: "ts" },
  { id: "C", processor: "spheres-peras.ts", kind: "peras" },
  { id: "C2", processor: "spheres-peras.ts", kind: "peras" },
  { id: "F", processor: "spheres-floor.ts", kind: "floor" },
];

/** @param {string} command @param {string[]} args @param {{ cwd?: string }} [options] */
function sh(command, args, options = {}) {
  const r = spawnSync(command, args, { encoding: "utf8", maxBuffer: 1 << 26, ...options });
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${command} ${args.join(" ")}: ${r.stdout}${r.stderr}`);
  return r.stdout.trim();
}

// --- Build ---------------------------------------------------------------------
const work = join(root, "target", "bench-spheres");
const site = join(work, "site");
rmSync(work, { recursive: true, force: true });
mkdirSync(join(site, "scene"), { recursive: true });

/** @param {string} name */
const transpiled = (name) =>
  ts.transpileModule(readFileSync(join(bench, name), "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;

const built = join(work, "peras");
sh(perasc, ["build", join(bench, "spheres.peras"), "--allocator", "tlsf", "--out", built]);
const perasWasm = readFileSync(join(built, "spheres.wasm"));
const perasLoader = readFileSync(join(built, "spheres.js"), "utf8");
const declared = readFileSync(join(built, "spheres.d.ts"), "utf8");
for (const name of ["birth", "render", "__perasHeap"])
  if (!declared.includes(name)) throw new Error(`perasc's spheres.d.ts declares no ${name}`);
const assemble = ["run", "-q", "--release", "-p", "perasc-runtime", "--example", "wat2wasm", "--"];
sh("cargo", [...assemble, join(bench, "spheres-floor.wat"), join(work, "floor.wasm")], {
  cwd: root,
});
const floorWasm = readFileSync(join(work, "floor.wasm"));

for (const v of versions) {
  const d = join(site, v.id);
  mkdirSync(d);
  writeFileSync(join(d, "processor.js"), transpiled(v.processor));
  writeFileSync(join(d, "probe.js"), transpiled("probe.ts"));
  if (v.kind !== "ts") {
    writeFileSync(join(d, "shim.js"), transpiled("shim.ts"));
    const wasm = v.kind === "peras" ? perasWasm : floorWasm;
    const text = JSON.stringify(wasm.toString("base64"));
    writeFileSync(join(d, "bytes.js"), `export default ${text};\n`);
  }
  if (v.kind === "peras") writeFileSync(join(d, "spheres-module.js"), perasLoader);
}
writeFileSync(join(site, "index.html"), readFileSync(join(bench, "harness.html")));
writeFileSync(join(site, "scene", "index.html"), readFileSync(join(bench, "scene", "index.html")));
/** @param {string} from */
const sceneResults = (from) => {
  writeFileSync(join(site, "scene", "results.json"), readFileSync(from));
};

// --- Server --------------------------------------------------------------------
/** @type {Record<string, string>} */
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".wasm": "application/wasm",
  ".json": "application/json",
};
const server = createServer((req, res) => {
  const path = decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/");
  const file = join(site, path.endsWith("/") ? `${path}index.html` : path);
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
  try {
    const body = readFileSync(file);
    res.setHeader("Content-Type", types[extname(file)] ?? "application/octet-stream");
    res.end(body);
  } catch {
    res.statusCode = 404;
    res.end();
  }
});
await new Promise((resolve) => {
  server.listen(0, "127.0.0.1", () => {
    resolve(undefined);
  });
});
const address = server.address();
if (address === null || typeof address === "string") throw new Error("no port");
const origin = `http://127.0.0.1:${String(address.port)}`;
if (scene) {
  try {
    sceneResults(join(bench, "results.json"));
  } catch {
    console.log("no bench/spheres/results.json yet: the page shows the spheres without figures");
  }
  console.log(`the scene: ${origin}/scene/ (Ctrl+C to stop)`);
  await new Promise(() => undefined);
}

// --- Browser, and the DevTools protocol to reach the worklet ------------------
const executablePath = process.env.PERAS_CHROMIUM ?? "/opt/pw-browsers/chromium";
const debugPort = 9300 + (process.pid % 600);
const browser = await chromium.launch({
  executablePath,
  args: [
    "--autoplay-policy=no-user-gesture-required",
    `--remote-debugging-port=${String(debugPort)}`,
  ],
});
const version = /** @type {{ webSocketDebuggerUrl: string }} */ (
  await (await fetch(`http://127.0.0.1:${String(debugPort)}/json/version`)).json()
);
const socket = new WebSocket(version.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.onopen = resolve;
  socket.onerror = reject;
});
let lastId = 0;
/** @type {Map<number, (d: { result?: unknown, error?: { message: string } }) => void>} */
const pending = new Map();
/** @type {{ method?: string, params?: { sessionId: string, targetInfo: { type: string } } }[]} */
const events = [];
socket.onmessage = (/** @type {{ data: unknown }} */ m) => {
  const raw = /** @type {unknown} */ (JSON.parse(String(m.data)));
  const d = /** @type {{ id?: number, result?: unknown, error?: { message: string } }} */ (raw);
  const answer = d.id === undefined ? undefined : pending.get(d.id);
  if (answer !== undefined && d.id !== undefined) {
    pending.delete(d.id);
    answer(d);
  } else events.push(/** @type {(typeof events)[number]} */ (d));
};
/**
 * A command of the DevTools protocol, bounded at 10 s.
 * @param {string} method @param {object} params @param {string} [sessionId]
 * @returns {Promise<unknown>}
 */
const send = (method, params, sessionId) =>
  new Promise((resolve, reject) => {
    const id = ++lastId;
    const timer = setTimeout(() => {
      reject(new Error(`CDP ${method}: no answer in 10 s`));
    }, 10000);
    pending.set(id, (d) => {
      clearTimeout(timer);
      if (d.error) reject(new Error(`${method}: ${d.error.message}`));
      else resolve(d.result);
    });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });

/** A fresh page, attached so that its worklet's session can be reached. */
async function freshPage() {
  const page = await browser.newPage();
  page.on("pageerror", (e) => {
    console.error(`page error: ${e.message}`);
  });
  await page.goto(`${origin}/`);
  const targets =
    /** @type {{ targetInfos: { type: string, url: string, targetId: string }[] }} */ (
      await send("Target.getTargets", {})
    );
  const target = targets.targetInfos.find((t) => t.type === "page" && t.url === `${origin}/`);
  if (target === undefined) throw new Error("the page is not a target");
  const { sessionId } = /** @type {{ sessionId: string }} */ (
    await send("Target.attachToTarget", { targetId: target.targetId, flatten: true })
  );
  events.length = 0;
  const auto = { autoAttach: true, waitForDebuggerOnStart: false, flatten: true };
  await send("Target.setAutoAttach", auto, sessionId);
  /** The worklet's heap and its module's memory. @returns {Promise<Heap>} */
  const worklet = async () => {
    const e = events.find(
      (x) => x.method === "Target.attachedToTarget" && x.params?.targetInfo.type === "worklet",
    );
    const s = e?.params?.sessionId;
    if (s === undefined) throw new Error("no worklet attached");
    const heap = /** @type {Omit<Heap, "module">} */ (await send("Runtime.getHeapUsage", {}, s));
    const expression = "globalThis.spheresMemory?.() ?? 0";
    const mem = /** @type {{ result: { value: number } }} */ (
      await send("Runtime.evaluate", { expression }, s)
    );
    return { ...heap, module: mem.result.value };
  };
  const close = async () => {
    await send("Target.detachFromTarget", { sessionId }).catch(() => undefined);
    await page.close();
  };
  return { page, worklet, close };
}

/** @template T @param {number} ms @param {Promise<T>} p @param {string} what @returns {Promise<T>} */
const bounded = (ms, p, what) =>
  Promise.race([
    p,
    new Promise((_, reject) =>
      setTimeout(() => {
        reject(new Error(`${what}: over ${String(ms / 1000)} s`));
      }, ms),
    ),
  ]);

// --- The machine -----------------------------------------------------------------
const machine = {
  cpu: cpus()[0]?.model ?? "?",
  cores: cpus().length,
  chromium: browser.version(),
  node: process.version,
  perasc: sh(perasc, ["--version"]),
  commit: sh("git", ["rev-parse", "HEAD"], { cwd: root }),
  dirty: sh("git", ["status", "--porcelain"], { cwd: root }) !== "",
  date: new Date().toISOString(),
};
const at = `${machine.commit.slice(0, 7)}${machine.dirty ? " (dirty)" : ""}`;
const cores = String(machine.cores);
console.log(
  `machine: ${machine.cpu}, ${cores} cores, Chromium ${machine.chromium}, ${machine.perasc}, ${at}`,
);

// --- G8: the same samples ---------------------------------------------------------
/** @type {Record<string, { hash: string, rms: number }>} */
const same = {};
for (const v of versions) {
  const p = await freshPage();
  const call = /** @type {Promise<unknown>} */ (
    p.page.evaluate(`offline(${JSON.stringify(v.id)})`)
  );
  same[v.id] = /** @type {{ hash: string, rms: number }} */ (
    await bounded(30000, call, `offline ${v.id}`)
  );
  await p.close();
}
const hashes = new Set(Object.values(same).map((x) => x.hash));
for (const [id, x] of Object.entries(same))
  if (!(x.rms > 1e-4)) throw new Error(`${id} is silent (RMS ${String(x.rms)})`);
if (hashes.size !== 1) throw new Error(`the versions differ: ${JSON.stringify(same)}`);
const hash = [...hashes][0] ?? "";
const ids = versions.map((v) => v.id).join(", ");
console.log(`same samples: ${ids}, SHA-256 ${hash.slice(0, 16)}…`);

// --- Probes -------------------------------------------------------------------------
/** The order of round r: a rotation one further each round, backward every other. */
const order = (/** @type {number} */ r) => {
  const o = versions.map((_, i) => versions[(i + r) % versions.length] ?? versions[0]);
  return r % 2 === 1 ? o.reverse() : o;
};

/** @param {string} id @returns {Promise<Ramp>} */
async function ramp(id) {
  const p = await freshPage();
  try {
    const call = `ramp(${JSON.stringify(id)}, ${String(RAMP_MAX)}, ${String(RAMP_SECONDS)})`;
    const bound = (RAMP_SECONDS + 30) * 1000;
    return /** @type {Ramp} */ (await bounded(bound, p.page.evaluate(call), `P1 ${id}`));
  } finally {
    await p.close();
  }
}

const categories = [
  "audio",
  "webaudio",
  "disabled-by-default-webaudio.audionode",
  "v8",
  "disabled-by-default-v8.gc",
  "toplevel",
  "__metadata",
];

/** @param {string} id @param {number} spheres @returns {Promise<Hold>} */
async function hold(id, spheres) {
  const p = await freshPage();
  try {
    await browser.startTracing(p.page, { categories });
    const call = `hold(${JSON.stringify(id)}, ${String(spheres)}, ${String(HOLD_SECONDS)})`;
    const bound = ((spheres * EVERY) / 375 + HOLD_SECONDS + 30) * 1000;
    const page = /** @type {{ underruns: number, voices: number }} */ (
      await bounded(bound, /** @type {Promise<unknown>} */ (p.page.evaluate(call)), `P2 ${id}`)
    );
    // The trace stops before the heap is read: the reading runs on the audio thread.
    const raw = /** @type {unknown} */ (JSON.parse((await browser.stopTracing()).toString("utf8")));
    const trace = /** @type {{ traceEvents: TraceEvent[] }} */ (raw);
    const heap = await p.worklet();
    await p.page.evaluate("stop()");
    return { ...page, heap, ...readTrace(trace.traceEvents, spheres) };
  } finally {
    await p.close();
  }
}

/** @param {number[]} xs @param {number} q */
const quantile = (xs, q) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? NaN;
};

/**
 * The quanta and the collector's events of the audio thread.
 * @param {TraceEvent[]} trace @param {number} spheres @returns {Traced}
 */
function readTrace(trace, spheres) {
  /** @type {Set<number>} */
  const audio = new Set();
  for (const e of trace)
    if (e.ph === "M" && e.name === "thread_name" && e.args?.name === "Realtime AudioWorklet thread")
      audio.add(e.tid);
  const complete = trace.filter((e) => e.ph === "X" && audio.has(e.tid));
  const quanta = complete
    .filter((e) => e.name === "AudioWorkletHandler::Process")
    .sort((a, b) => a.ts - b.ts);
  if (quanta.length < START_QUANTA)
    throw new Error(`the trace holds ${String(quanta.length)} quanta`);
  const durations = quanta.map((e) => e.dur ?? 0);
  const held = durations.slice(spheres * EVERY);
  // The collector: every complete event of the audio thread of a gc category,
  // or a pause V8 names, merged where they nest.
  const pause = /^(MinorGC|MajorGC|V8\.GCScavenger|V8\.GCFinalizeMC|V8\.GCIncrementalMarking)/;
  const gc = complete
    .filter((e) => (e.cat ?? "").includes("v8.gc") || pause.test(e.name))
    .map((e) => ({ from: e.ts, to: e.ts + (e.dur ?? 0) }))
    .sort((a, b) => a.from - b.from);
  /** @type {{ from: number, to: number }[]} */
  const merged = [];
  for (const iv of gc) {
    const last = merged.at(-1);
    if (last !== undefined && iv.from <= last.to) last.to = Math.max(last.to, iv.to);
    else merged.push({ ...iv });
  }
  // Before the first quantum, the module loads: reported apart, not the probe's.
  const first = quanta[0]?.ts ?? 0;
  const loading = merged.filter((iv) => iv.to <= first).length;
  merged.splice(0, loading);
  const pauses = merged.map((iv) => iv.to - iv.from);
  const hit = quanta.filter((q) =>
    merged.some((iv) => iv.from < q.ts + (q.dur ?? 0) && iv.to > q.ts),
  ).length;
  return {
    quanta: quanta.length,
    worst: Math.max(...durations),
    worstHeld: Math.max(...held),
    worstStart: Math.max(...durations.slice(0, START_QUANTA)),
    p99: quantile(durations, 0.99),
    p999: quantile(durations, 0.999),
    p99Held: quantile(held, 0.99),
    p999Held: quantile(held, 0.999),
    median: quantile(held, 0.5),
    late: durations.filter((d) => d > QUANTUM_US).length,
    gcCount: pauses.length,
    gcSum: pauses.reduce((a, b) => a + b, 0),
    gcLongest: pauses.length === 0 ? 0 : Math.max(...pauses),
    gcQuanta: hit,
    gcLoading: loading,
    deopts: complete.filter((e) => e.name === "V8.DeoptimizeCode").length,
  };
}

// --- Statistics -------------------------------------------------------------------
/** A small seeded generator (mulberry32), so that the intervals are the same each time. */
const rng = (/** @type {number} */ seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const median = (/** @type {number[]} */ xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? (s[m] ?? NaN) : ((s[m - 1] ?? NaN) + (s[m] ?? NaN)) / 2;
};
/**
 * The median of the ratios and its 95 % interval, by a bootstrap of the rounds.
 * @param {number[]} ratios @returns {Interval}
 */
function interval(ratios) {
  const finite = ratios.filter((x) => Number.isFinite(x));
  if (finite.length === 0) return { median: NaN, low: NaN, high: NaN, n: 0 };
  const next = rng(75);
  const meds = [];
  for (let k = 0; k < 10000; k++)
    meds.push(median(finite.map(() => finite[Math.floor(next() * finite.length)] ?? NaN)));
  meds.sort((a, b) => a - b);
  const n = finite.length;
  return { median: median(finite), low: meds[249] ?? NaN, high: meds[9749] ?? NaN, n };
}

// --- Runs ---------------------------------------------------------------------------
/** @type {Run[]} */
const done = [];
for (let run = 1; run <= runs; run++) {
  const label = (/** @type {string} */ probe, /** @type {number} */ r) =>
    `run ${String(run)} ${probe} round ${String(r + 1)}/${String(rounds)}`;
  /** @type {Record<string, Ramp>[]} */
  const p1 = [];
  for (let r = 0; r < rounds; r++) {
    /** @type {Record<string, Ramp>} */
    const row = {};
    for (const v of order(r)) {
      const x = await ramp(v.id);
      row[v.id] = x;
      const bound = x.bound === undefined ? "" : ` (bound: ${x.bound})`;
      console.log(`${label("P1", r)} ${v.id}: ${String(x.held)} voices held${bound}`);
    }
    p1.push(row);
  }
  const heldA = median(p1.map((row) => row.A?.held ?? NaN));
  const spheres = check ? 8 : Math.max(1, Math.floor(0.5 * heldA));
  /** @type {Record<string, Hold>[]} */
  const p2 = [];
  for (let r = 0; r < rounds; r++) {
    /** @type {Record<string, Hold>} */
    const row = {};
    for (const v of order(r)) {
      const x = await hold(v.id, spheres);
      row[v.id] = x;
      const gc = `gc ${String(x.gcCount)} (+${String(x.gcLoading)} loading)`;
      const late = `late ${String(x.late)}, dropouts ${String(x.underruns)}`;
      const times = `median ${String(x.median)} µs, worst ${String(x.worst)} µs`;
      console.log(`${label("P2", r)} ${v.id} at ${String(spheres)}: ${times}, ${late}, ${gc}`);
    }
    p2.push(row);
  }
  done.push({ run, spheres, p1, p2 });
}
await browser.close();
socket.close();

// --- Figures, noise, verdicts -----------------------------------------------------
/** @param {Hold} h */
const memory = (h) => h.heap.totalSize + h.heap.module;
/** @type {Record<string, (x: Hold) => number>} */
const steady = {
  worst: (x) => x.worst,
  median: (x) => x.median,
  p999: (x) => x.p999,
  memory,
};
/**
 * Ratios of a figure, round by round, of version x over version y.
 * @param {Run} run @param {string} name @param {string} x @param {string} y
 */
const ratios = (run, name, x, y) => {
  if (name === "held") return run.p1.map((row) => (row[x]?.held ?? NaN) / (row[y]?.held ?? NaN));
  const f = steady[name];
  if (f === undefined) throw new Error(`no figure ${name}`);
  return run.p2.map((row) => {
    const a = row[x];
    const b = row[y];
    return a === undefined || b === undefined ? NaN : f(a) / f(b);
  });
};
/** @type {Record<string, number>} */
const sde = {};
for (const name of ["held", ...Object.keys(steady)]) {
  let d = 0;
  for (const run of done)
    for (const [x, y] of [
      ["A2", "A"],
      ["C2", "C"],
    ]) {
      const iv = interval(ratios(run, name, x ?? "", y ?? ""));
      d = Math.max(d, Math.abs(1 - iv.low), Math.abs(iv.high - 1));
    }
  sde[name] = d;
}
/**
 * A verdict on a ratio: "holds" when the interval is on its side of the threshold, "refuted"
 * when on the other, the same on every run; undetermined otherwise, or inside the noise.
 * @param {string} name @param {string} x @param {string} y @param {"≥" | "≤"} side
 * @param {number} threshold @returns {Verdict}
 */
function onRatio(name, x, y, side, threshold) {
  const noise = sde[name] ?? Infinity;
  const per = done.map((run) => {
    const iv = interval(ratios(run, name, x, y));
    let verdict = "undetermined";
    if (Math.abs(1 - threshold) <= noise) verdict = "undetermined";
    else if (side === "≥" ? iv.low >= threshold : iv.high <= threshold) verdict = "holds";
    else if (side === "≥" ? iv.high < threshold : iv.low > threshold) verdict = "refuted";
    return { ...iv, verdict };
  });
  const first = per[0]?.verdict ?? "undetermined";
  const verdict = per.every((p) => p.verdict === first) ? first : "undetermined";
  const claim = `${name} ${x}/${y} ${side} ${String(threshold)}`;
  return { claim, sde: noise, runs: per, verdict };
}
const comment = (/** @type {string} */ t) =>
  t === "" || t.startsWith("//") || t.startsWith(";;") || t.startsWith("/*") || t.startsWith("*");
/** Every non-blank line that is not a comment. @param {string[]} files */
const lines = (files) =>
  files
    .map((f) => readFileSync(join(bench, f), "utf8").split("\n"))
    .flat()
    .filter((l) => !comment(l.trim())).length;
/** @type {Record<string, number>} */
const code = {
  A: lines(["spheres.ts"]),
  B: lines(["spheres-fast.ts"]),
  C: lines(["spheres.peras", "spheres-peras.ts", "shim.ts"]),
  F: lines(["spheres-floor.wat", "spheres-floor.ts", "shim.ts"]),
};
const gz = (/** @type {string | Uint8Array} */ x) => gzipSync(x, { level: 9 }).length;
const min = async (/** @type {string} */ file) =>
  (await minify(file, readFileSync(file, "utf8"))).code;
/** @type {Record<string, { raw: number, gzip: number }>} */
const bytes = {};
for (const id of ["A", "B", "C", "F"]) {
  const d = join(site, id);
  const files = ["processor.js", "probe.js"];
  if (id === "C" || id === "F") files.push("shim.js");
  if (id === "C") files.push("spheres-module.js");
  let js = "";
  for (const f of files) js += await min(join(d, f));
  const wasm = id === "C" ? perasWasm : id === "F" ? floorWasm : new Uint8Array(0);
  const zipped = gz(js) + (wasm.length === 0 ? 0 : gz(wasm));
  bytes[id] = { raw: Buffer.byteLength(js) + wasm.length, gzip: zipped };
}
const allRounds = done.flatMap((run) => run.p2);
/** @param {string} id @param {(x: Hold) => number} f */
const column = (id, f) =>
  allRounds.flatMap((row) => {
    const x = row[id];
    return x === undefined ? [] : [f(x)];
  });
const memC = median(column("C", memory));
const memA = median(column("A", memory));
const linesC = code.C ?? Infinity;
const linesA = code.A ?? 0;
/** @type {Record<string, Verdict>} */
const verdicts = {
  H1: onRatio("held", "C", "A", "≥", 1.1),
  H2: onRatio("held", "C", "B", "≥", 1.05),
  H3a: onRatio("worst", "C", "A", "≤", 0.8),
  H3b: onRatio("worst", "C", "B", "≤", 0.8),
  H4: {
    claim: "C: no deadline missed, no dropout, in any P2 round",
    verdict: column("C", (x) => x.late + x.underruns).every((n) => n === 0) ? "holds" : "refuted",
  },
  H5: {
    claim: "C: no collector's event on the audio thread in any P2 probe",
    verdict: column("C", (x) => x.gcCount).every((n) => n === 0) ? "holds" : "refuted",
  },
  H6: onRatio("median", "C", "A", "≤", 0.9),
  H7: onRatio("median", "C", "F", "≤", 1.1),
  H8: {
    claim: `C's memory (${String(memC)} B) ≤ 1.10 × A's (${String(memA)} B) or A's + 64 KiB`,
    verdict: memC <= Math.max(1.1 * memA, memA + 65536) ? "holds" : "refuted",
  },
  H9: {
    claim: `C's lines (${String(linesC)}) ≤ 1.25 × A's (${String(linesA)})`,
    verdict: linesC <= 1.25 * linesA ? "holds" : "refuted",
  },
};
/** Reported beside, judged by no hypothesis. */
const reported = {
  medianCB: done.map((run) => interval(ratios(run, "median", "C", "B"))),
  worstCF: done.map((run) => interval(ratios(run, "worst", "C", "F"))),
  heldBA: done.map((run) => interval(ratios(run, "held", "B", "A"))),
  heldCF: done.map((run) => interval(ratios(run, "held", "C", "F"))),
};
const protocol = "docs/en/decisions/0075-harmony-of-the-spheres.md";
const summary = { protocol, machine, same, runs: done, sde, verdicts, reported, code, bytes };

// --- Tables -------------------------------------------------------------------------
const f3 = (/** @type {number | undefined} */ x) =>
  x !== undefined && Number.isFinite(x) ? x.toFixed(3) : "—";
const ms = (/** @type {number} */ us) => (us / 1000).toFixed(3);
const ivText = (/** @type {Interval[]} */ ivs) =>
  ivs.map((p) => `${f3(p.median)} [${f3(p.low)}, ${f3(p.high)}]`).join("; ");
const command = `node scripts/bench-spheres.mjs${check ? " --check" : ""}`;
const md = [
  "# The harmony of the spheres: results",
  "",
  `Decision 0075's protocol, [${protocol}](../../${protocol}). Written by \`${command}\`; every round's figures are in \`results.json\`.`,
  "",
  `Machine: ${machine.cpu}, ${cores} cores; Chromium ${machine.chromium}; Node ${machine.node}; ${machine.perasc}; commit \`${at}\`; ${machine.date}. ${String(runs)} runs of ${String(rounds)} rounds.`,
  "",
  `Same samples (G8): every version's second rendered offline has the SHA-256 \`${hash}\`.`,
  "",
  "## Per version, medians over every round",
  "",
  "| Version | Voices held (P1) | Median quantum (ms) | Worst quantum (ms) | Worst, first second (ms) | 99.9th percentile (ms) | Deadlines missed | Dropouts | Collector's events in the probe (sum, ms), and while loading | Memory (KiB) | Lines | Bytes gzip |",
  "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
];
for (const v of versions) {
  const p1 = done.flatMap((run) => run.p1.map((row) => row[v.id]?.held ?? NaN));
  const m = (/** @type {(x: Hold) => number} */ f) => median(column(v.id, f));
  const sum = (/** @type {(x: Hold) => number} */ f) => column(v.id, f).reduce((a, b) => a + b, 0);
  const base = v.id.replace("2", "");
  const gc = `${String(sum((x) => x.gcCount))} (${ms(sum((x) => x.gcSum))}), ${String(sum((x) => x.gcLoading))} while loading`;
  const times = `${ms(m((x) => x.median))} | ${ms(m((x) => x.worst))} | ${ms(m((x) => x.worstStart))} | ${ms(m((x) => x.p999))}`;
  const misses = `${String(sum((x) => x.late))} | ${String(sum((x) => x.underruns))}`;
  const kib = (m(memory) / 1024).toFixed(0);
  const size = `${String(code[base] ?? "")} | ${String(bytes[base]?.gzip ?? "")}`;
  md.push(`| ${v.id} | ${String(median(p1))} | ${times} | ${misses} | ${gc} | ${kib} | ${size} |`);
}
md.push(
  "",
  `P2 at ${done.map((r) => String(r.spheres)).join(", ")} spheres (half of A's median voices held, run by run); deadlines missed, dropouts and the collector's events are summed over every round.`,
  "",
  "## The noise",
  "",
  "| Figure | Smallest detectable effect |",
  "| --- | ---: |",
);
for (const [k, v] of Object.entries(sde)) md.push(`| ${k} | ${f3(v)} |`);
md.push("", "## The hypotheses", "");
md.push("| | Claim | Per run: median [95 % interval] | Verdict |", "| --- | --- | --- | --- |");
for (const [k, v] of Object.entries(verdicts))
  md.push(`| ${k} | ${v.claim} | ${ivText(v.runs ?? [])} | ${v.verdict} |`);
md.push(
  "",
  `Reported, not judged: C/B median quantum ${ivText(reported.medianCB)}; C/F worst quantum ${ivText(reported.worstCF)}; B/A voices held ${ivText(reported.heldBA)}; C/F voices held ${ivText(reported.heldCF)}.`,
  "",
);
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "results.json"), `${JSON.stringify(summary, null, 2)}\n`);
writeFileSync(join(out, "RESULTS.md"), `${md.join("\n")}\n`);
console.log(`written: ${join(out, "RESULTS.md")} and results.json`);
for (const [k, v] of Object.entries(verdicts)) console.log(`${k}: ${v.verdict}`);

// The scene's page, drawn from the results just written: it must show them
// (finding M051).
sceneResults(join(out, "results.json"));
{
  const b = await chromium.launch({ executablePath });
  const page = await b.newPage();
  /** @type {string[]} */
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${origin}/scene/`);
  const rowsOf = 'document.querySelectorAll("#figures tr").length';
  await page.waitForFunction(`${rowsOf} > 0`, null, { timeout: 10000 });
  const rows = /** @type {number} */ (await page.evaluate(rowsOf));
  await b.close();
  if (errors.length > 0 || rows !== 5)
    throw new Error(`the scene's page: ${String(rows)} rows, ${errors.join("; ")}`);
  console.log(`the scene's page draws its ${String(rows - 1)} versions from the results`);
}
server.close();
if (check) rmSync(out, { recursive: true, force: true });
process.exit(0);
