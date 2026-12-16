// Decision 0076, Plato's cave: image filters pixel by pixel, in Chromium, and
// again in WebKit for G10 of decision 0054 (`--browser webkit`).
// Versions: A, TypeScript as usually written (bench/cave/cave-written.ts, the
// specification); B, TypeScript written for speed (cave-fast.ts); C, Peras
// (cave.peras, --allocator tlsf, SIMD on by default); F, the floor written by
// hand (cave-floor.wat); A2 and C2, A transpiled again and C built again,
// each a module of its own, the controls (findings M042, M061).
//
// One page, isolated from other origins (COOP and COEP), so that
// performance.now() counts microseconds; a frame is the call that draws it
// and the putImageData that shows it in the version's own canvas, timed
// together, back to back, no requestAnimationFrame. Every version's canvas
// is checked against A's by SHA-256 at four frames before any time is
// taken, and each timed series ends on a frame whose digest is compared
// with A's at the same t and r (findings M051, G8).
//
// Measures, as the protocol registers them:
//   1. R60, the largest radius whose 99th percentile of 100 frames is at
//      most 16.667 ms, found by doubling then bisection; a probe stops as
//      soon as two frames are over the budget, which fails it as its 99th
//      percentile would; 15 rounds, the order alternating.
//   2. Frames at r = 0, 8 and 32: 21 rounds of 60 frames after 20, the
//      order alternating; the slope of the median on r; the main thread's
//      busy time from Performance.getMetrics around each series.
//   3. The worst frames at r = 8, from measure 2.
//   4. Memory over time: A, B, C and F each alone in a fresh page, 18,000
//      frames at r = 8 in chunks of 1,000, the heap (Runtime.getHeapUsage)
//      and the bytes outside it.
//   6. Bytes shipped; 7. lines.
//
// Usage: node scripts/bench-cave.mjs [--check | --aa | --scene] [--browser webkit]
//   --check: every line once at a small size, nothing written.
//   --aa:    three runs of measure 2 with A, A2, C and C2 only, 21 rounds,
//            written to bench/cave/aa.json and AA.md.
//   --floors: decision 0078's floor of W1, measure 1 alone with C, C2 and F
//            (A loaded to check the pixels, not timed), 15 rounds, written to
//            bench/vectors/cave-floors.json and CAVE-FLOORS.md.
//   --vectors: decision 0078's options on W1, measure 1 alone with C, C2, F
//            and V1 (bench/vectors/cave-v1.peras, the blur in vectors
//            written by hand), written to bench/vectors/cave.json and
//            CAVE.md.
//   --scene: serves bench/cave/scene.html and prints its address; Ctrl-C ends.
//   --browser webkit: the same in WebKit (scripts/install-browser.mjs webkit),
//            written to results-webkit.json, RESULTS-webkit.md, aa-webkit.json
//            and AA-webkit.md; WebKit has no CDP, so the busy time and the
//            heap are not read there, and the tables say so.
// Writes bench/cave/results.json (every round's raw times, the commit, the
// machine, the engines) and bench/cave/RESULTS.md.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { cpus } from "node:os";
import { extname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { Buffer } from "node:buffer";
import { chromium, webkit } from "playwright";
import ts from "typescript";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const known = ["--check", "--aa", "--floors", "--vectors", "--scene", "--browser"];
const args = process.argv.slice(2);
for (const [i, a] of args.entries())
  if (!known.includes(a) && args[i - 1] !== "--browser")
    throw new Error(`bench-cave: unknown argument ${a}`);
const engine = args.includes("--browser")
  ? (args[args.indexOf("--browser") + 1] ?? "")
  : "chromium";
if (engine !== "chromium" && engine !== "webkit")
  throw new Error("bench-cave: --browser chromium or webkit");
// The files a run in WebKit writes, beside Chromium's.
const suffix = engine === "webkit" ? "-webkit" : "";
const check = process.argv.includes("--check");
const aa = process.argv.includes("--aa");
const scene = process.argv.includes("--scene");
const vectors = process.argv.includes("--vectors");
const floors = vectors || process.argv.includes("--floors");

const root = join(import.meta.dirname, "..");
const dir = join(root, "bench", "cave");
const work = join(root, "target", "bench-cave");
const W = 480;
const H = 270;
const BUDGET = 1000 / 60;

/** @param {string} cmd @param {string[]} args */
function sh(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: "utf8", cwd: root });
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
}

// Builds, named and passed explicitly (finding M029).
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
const perasc = join(root, "target", "release", "perasc");
/** @param {string} file @param {string} out */
function transpile(file, out) {
  writeFileSync(
    join(work, out),
    ts.transpileModule(readFileSync(join(dir, file), "utf8"), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText,
  );
}
transpile("cave-written.ts", "a.js");
transpile("cave-written.ts", "a2.js");
transpile("cave-fast.ts", "b.js");
if (vectors)
  sh(perasc, [
    "build",
    join(root, "bench", "vectors", "cave-v1.peras"),
    "--out",
    join(work, "v1"),
    "--allocator",
    "tlsf",
    "--color",
    "never",
  ]);
for (const out of ["c", "c2"])
  sh(perasc, [
    "build",
    join(dir, "cave.peras"),
    "--out",
    join(work, out),
    "--allocator",
    "tlsf",
    "--color",
    "never",
  ]);
sh("cargo", [
  "run",
  "--release",
  "-q",
  "-p",
  "perasc-runtime",
  "--example",
  "wat2wasm",
  "--",
  join(dir, "cave-floor.wat"),
  join(work, "f.wasm"),
]);

// The page's side: each version made the same way, a draw and a show.
writeFileSync(
  join(work, "harness.js"),
  `const W = ${String(W)}, H = ${String(H)};
function canvas() {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  document.body.append(c);
  return c.getContext("2d");
}
async function typescript(url) {
  const m = await import(url);
  const cave = new m.Cave();
  const ctx = canvas();
  const held = Object.values(cave).filter((v) => ArrayBuffer.isView(v) && !(v instanceof Int32Array && v.buffer === cave.image.data.buffer));
  return {
    ctx,
    draw: (t, r) => cave.draw(t, r),
    show: () => ctx.putImageData(cave.image, 0, 0),
    outside: () => held.reduce((s, v) => s + v.byteLength, 0) + cave.image.data.byteLength,
  };
}
async function peras(url) {
  const m = await import(url);
  const px = m.__perasHeap.array("i32", W * H);
  const ctx = canvas();
  let buffer = null, image = null;
  return {
    ctx,
    draw: (t, r) => m.draw(px, t, r),
    show: () => {
      const v = px.view();
      if (v.buffer !== buffer || image === null) {
        buffer = v.buffer;
        image = new ImageData(new Uint8ClampedArray(v.buffer, v.byteOffset, v.byteLength), W, H);
      }
      ctx.putImageData(image, 0, 0);
    },
    outside: () => px.view().buffer.byteLength,
    live: () => m.__perasHeap.live(),
  };
}
async function floor(url) {
  const { instance } = await WebAssembly.instantiateStreaming(fetch(url));
  const memory = instance.exports.memory;
  const image = new ImageData(new Uint8ClampedArray(memory.buffer, 0, W * H * 4), W, H);
  const ctx = canvas();
  return {
    ctx,
    draw: (t, r) => instance.exports.draw(t, r),
    show: () => ctx.putImageData(image, 0, 0),
    outside: () => memory.buffer.byteLength,
  };
}
const makers = {
  A: () => typescript("/a.js"), A2: () => typescript("/a2.js"), B: () => typescript("/b.js"),
  C: () => peras("/c/cave.js"), C2: () => peras("/c2/cave.js"), F: () => floor("/f.wasm"),
  V1: () => peras("/v1/cave-v1.js"),
};
export const v = {};
export async function load(names) {
  if (!crossOriginIsolated) throw new Error("the page is not isolated: timers are coarse");
  for (const n of names) v[n] = await makers[n]();
}
export async function sha(n) {
  const d = v[n].ctx.getImageData(0, 0, W, H).data;
  const h = await crypto.subtle.digest("SHA-256", d);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function fnv(n) {
  const d = v[n].ctx.getImageData(0, 0, W, H).data;
  let h = 2166136261;
  for (let i = 0; i < d.length; i++) h = Math.imul(h ^ d[i], 16777619);
  return h >>> 0;
}
export function frame(n, t, r) { v[n].draw(t, r); v[n].show(); }
// A series: warm frames, then timed frames; stops after "over" frames over
// the budget when given. Gives the times and the digest of its last frame.
export function series(n, r, warm, frames, over) {
  const x = v[n];
  for (let t = 0; t < warm; t++) { x.draw(t, r); x.show(); }
  const times = [];
  let late = 0;
  for (let t = 0; t < frames; t++) {
    const t0 = performance.now();
    x.draw(t, r);
    x.show();
    const dt = performance.now() - t0;
    times.push(Math.round(dt * 1000) / 1000);
    if (over > 0 && dt > ${String(BUDGET)} && ++late >= over) return { times, stopped: t, digest: null };
  }
  return { times, stopped: -1, digest: fnv(n) };
}
export function digestAt(n, t, r) { frame(n, t, r); return fnv(n); }
export function memory(n) { return { outside: v[n].outside(), live: v[n].live ? v[n].live() : 0 }; }
`,
);

const page = `<!doctype html><meta charset="utf-8"><title>cave</title><link rel="icon" href="data:,"><body style="margin:0;background:#000"></body>`;
const types = /** @type {Record<string, string>} */ ({
  ".js": "text/javascript",
  ".wasm": "application/wasm",
  ".html": "text/html",
  ".json": "application/json",
  ".md": "text/markdown",
});
const server = createServer((request, response) => {
  const path = (request.url ?? "/").split("?")[0] ?? "/";
  const head = {
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-embedder-policy": "require-corp",
  };
  if (path === "/") {
    response.writeHead(200, { ...head, "content-type": "text/html" });
    response.end(page);
    return;
  }
  const file =
    path === "/scene"
      ? join(dir, "scene.html")
      : path === "/results.json"
        ? join(dir, "results.json")
        : join(work, path);
  try {
    const body = readFileSync(file);
    response.writeHead(200, { ...head, "content-type": types[extname(file)] ?? "text/plain" });
    response.end(body);
  } catch {
    response.writeHead(404, head);
    response.end();
  }
});
await new Promise((resolve) => {
  server.listen(0, () => {
    resolve(undefined);
  });
});
const address = server.address();
const port = typeof address === "object" && address !== null ? address.port : 0;
const origin = `http://localhost:${String(port)}`;

if (scene) {
  console.log(`The cave: ${origin}/scene (Ctrl-C to end)`);
  await new Promise((resolve) => {
    process.on("SIGINT", resolve);
  });
  server.close();
  process.exit(0);
}

const executablePath = process.env.PERAS_CHROMIUM ?? "/opt/pw-browsers/chromium";
const browser =
  engine === "webkit" ? await webkit.launch() : await chromium.launch({ executablePath });
/** @param {string[]} names */
async function open(names) {
  const tab = await browser.newPage({ viewport: { width: 1000, height: 1700 } });
  await tab.goto(`${origin}/`);
  await tab.evaluate(
    `import("/harness.js").then((h) => { globalThis.h = h; return h.load(${JSON.stringify(names)}); })`,
  );
  if (engine === "webkit") return { tab, cdp: null };
  const cdp = await tab.context().newCDPSession(tab);
  await cdp.send("Performance.enable");
  return { tab, cdp };
}
/** @template T @param {import("playwright").Page} tab @param {string} code @returns {Promise<T>} */
const run = (tab, code) => /** @type {Promise<T>} */ (tab.evaluate(code));
/** @param {import("playwright").CDPSession | null} cdp */
async function busy(cdp) {
  // WebKit has no CDP: the busy time is not read there.
  if (cdp === null) return { task: Number.NaN, script: Number.NaN };
  const { metrics } = /** @type {{ metrics: { name: string, value: number }[] }} */ (
    await cdp.send("Performance.getMetrics")
  );
  /** @param {string} k */
  const get = (k) => metrics.find((m) => m.name === k)?.value ?? Number.NaN;
  return { task: get("TaskDuration") * 1000, script: get("ScriptDuration") * 1000 };
}

const names = aa
  ? ["A", "A2", "C", "C2"]
  : floors
    ? vectors
      ? ["A", "C", "C2", "F", "V1"]
      : ["A", "C", "C2", "F"]
    : ["A", "A2", "B", "C", "C2", "F"];
const { tab, cdp } = await open(names);

// G8: the same pixels before any time is taken.
const pairs = [
  [0, 0],
  [37, 3],
  [120, 16],
  [301, 48],
];
/** @type {Record<string, string[]>} */
const shas = {};
for (const n of names) {
  shas[n] = [];
  for (const [t, r] of pairs) {
    await run(tab, `h.frame(${JSON.stringify(n)}, ${String(t)}, ${String(r)})`);
    shas[n].push(await run(tab, `h.sha(${JSON.stringify(n)})`));
  }
  if (shas[n].join() !== shas.A?.join())
    throw new Error(`${n}: its canvas differs from A's at ${JSON.stringify(pairs)}`);
}
console.log(`Same pixels: ${names.join(", ")}, at ${JSON.stringify(pairs)}.`);

/** The digest of A's frame (t, r), computed once. @type {Map<string, number>} */
const want = new Map();
/** @param {number} t @param {number} r */
async function wanted(t, r) {
  const key = `${String(t)},${String(r)}`;
  let d = want.get(key);
  if (d === undefined) {
    d = /** @type {number} */ (await run(tab, `h.digestAt("A", ${String(t)}, ${String(r)})`));
    want.set(key, d);
  }
  return d;
}
/** @typedef {{ times: number[], stopped: number, digest: number | null }} Series */
/** @param {string} n @param {number} r @param {number} warm @param {number} frames @param {number} over */
async function timed(n, r, warm, frames, over) {
  const s = /** @type {Series} */ (
    await run(
      tab,
      `h.series(${JSON.stringify(n)}, ${String(r)}, ${String(warm)}, ${String(frames)}, ${String(over)})`,
    )
  );
  if (s.stopped < 0 && s.digest !== (await wanted(frames - 1, r)))
    throw new Error(`${n} at r = ${String(r)}: its last frame is not A's`);
  return s;
}

const size = check
  ? {
      rounds1: 1,
      rounds2: 1,
      warm: 2,
      frames1: 10,
      frames2: 5,
      top: 7,
      memFrames: 2000,
      chunk: 500,
    }
  : {
      rounds1: 15,
      rounds2: 21,
      warm: 20,
      frames1: 100,
      frames2: 60,
      top: 239,
      memFrames: 18000,
      chunk: 1000,
    };
const radii = [0, 8, 32];
/** @param {number} round */
const order = (round) => (round % 2 === 0 ? names : [...names].reverse());
const p99 = (/** @type {number[]} */ xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.ceil(0.99 * s.length) - 1] ?? Number.NaN;
};

/** Measure 2: frames at fixed radii. @param {number} rounds */
async function fixed(rounds) {
  /** @type {Record<string, Record<number, { median: number[], times: number[][], task: number[], script: number[] }>>} */
  const out = {};
  for (const n of names) {
    out[n] = {};
    for (const r of radii) out[n][r] = { median: [], times: [], task: [], script: [] };
  }
  for (let round = 0; round <= rounds; round++) {
    for (const n of order(round))
      for (const r of radii) {
        const b0 = await busy(cdp);
        const s = await timed(n, r, size.warm, size.frames2, 0);
        const b1 = await busy(cdp);
        // Round 0 warms every version up and is not kept.
        if (round === 0) continue;
        const o = out[n]?.[r];
        if (o === undefined) continue;
        o.median.push(median(s.times));
        o.times.push(s.times);
        o.task.push((b1.task - b0.task) / (size.warm + size.frames2));
        o.script.push((b1.script - b0.script) / (size.warm + size.frames2));
      }
    console.log(`measure 2, round ${String(round)} of ${String(rounds)}`);
  }
  return out;
}

/** The least-squares slope of y on x. @param {number[]} x @param {number[]} y */
function slope(x, y) {
  const mx = x.reduce((a, b) => a + b, 0) / x.length;
  const my = y.reduce((a, b) => a + b, 0) / y.length;
  let num = 0;
  let den = 0;
  for (let i = 0; i < x.length; i++) {
    num += ((x[i] ?? 0) - mx) * ((y[i] ?? 0) - my);
    den += ((x[i] ?? 0) - mx) ** 2;
  }
  return num / den;
}
/** @typedef {{ median: number, low: number, high: number }} Interval */
const none = { median: Number.NaN, low: Number.NaN, high: Number.NaN };
/** @param {number[]} xs @returns {Interval} */
const interval = (xs) => {
  const b = bootstrapMedian(xs);
  return { median: b.median, low: b.low, high: b.high };
};
/** @param {{ median: number, low: number, high: number }} i */
const show = (i) => `${i.median.toFixed(3)} (${i.low.toFixed(3)} to ${i.high.toFixed(3)})`;

const commit = sh("git", ["rev-parse", "--short", "HEAD"]).trim();
const machine = {
  cpu: cpus()[0]?.model ?? "unknown",
  cores: cpus().length,
  node: process.version,
  engine,
  chromium: browser.version(),
  commit,
};

if (aa) {
  /** @type {object[]} */
  const runs = [];
  const lines = [];
  for (let k = 0; k < 3; k++) {
    const f = await fixed(size.rounds2);
    /** @type {Record<string, Record<string, object>>} */
    const res = {};
    /** @type {[string, string][]} */
    const controls = [
      ["A2", "A"],
      ["C2", "C"],
    ];
    for (const [x, y] of controls)
      for (const r of radii) {
        const i = interval(ratios(f[x]?.[r]?.median ?? [], f[y]?.[r]?.median ?? []));
        (res[`${x}/${y}`] ??= {})[r] = i;
        lines.push(
          `| ${String(k + 1)} | ${x}/${y} | ${String(r)} | ${show(i)} | ${((i.high - i.low) / 2).toFixed(3)} |`,
        );
      }
    runs.push({ fixed: f, ratios: res });
  }
  const text = `# Plato's cave: the noise${engine === "webkit" ? " in WebKit" : ""}\n\nGenerated by \`node scripts/bench-cave.mjs --aa${engine === "webkit" ? " --browser webkit" : ""}\`, for [decision 0076](../../docs/en/decisions/0076-platos-cave.md): three runs of measure 2, each version against itself, ${String(size.rounds2)} rounds; the smallest detectable effect is the largest half-width.\n\nMachine: ${machine.cpu}, ${String(machine.cores)} cores; Node ${machine.node}; ${engine === "webkit" ? "WebKit" : "Chromium"} ${machine.chromium}; commit \`${commit}\`.\n\n| Run | Ratio | r | Median (95 % interval) | Half-width |\n| --- | --- | ---: | --- | ---: |\n${lines.join("\n")}\n`;
  console.log(text);
  if (!check) {
    writeFileSync(join(dir, `aa${suffix}.json`), `${JSON.stringify({ machine, runs })}\n`);
    writeFileSync(join(dir, `AA${suffix}.md`), text);
  }
  await browser.close();
  server.close();
  process.exit(0);
}

// Measure 1: R60.
/** @param {string} n @param {number} r */
async function holds(n, r) {
  const s = await timed(n, r, size.warm, size.frames1, 2);
  return s.stopped < 0 && p99(s.times) <= BUDGET;
}
/** @param {string} n */
async function r60(n) {
  if (!(await holds(n, 0))) return -1;
  let lo = 0;
  let hi = 1;
  while (hi <= size.top && (await holds(n, hi))) {
    lo = hi;
    hi = hi * 2;
  }
  hi = Math.min(hi, size.top + 1);
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (await holds(n, mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}
/** @type {Record<string, number[]>} */
const held = Object.fromEntries(names.map((n) => [n, []]));
for (let round = 0; round <= size.rounds1; round++) {
  for (const n of order(round)) {
    if (floors && n === "A") continue;
    const r = await r60(n);
    if (round > 0) held[n]?.push(r);
  }
  console.log(
    `measure 1, round ${String(round)} of ${String(size.rounds1)}: ${names.map((n) => `${n} ${String(held[n]?.at(-1))}`).join(", ")}`,
  );
}

// Decision 0078's floor of W1: F's R60 and C2's against C's, round by round.
if (floors) {
  /** @param {string} n */
  const ratio = (n) =>
    (held[n] ?? []).map((r, i) => r / Math.max(1, held.C?.[i] ?? 1)).filter(Number.isFinite);
  const rows = (vectors ? ["C2", "F", "V1"] : ["C2", "F"]).map(
    (n) => `| ${n} / C | ${show(interval(ratio(n)))} | ${(held[n] ?? []).join(" ")} |`,
  );
  const title = vectors ? "W1, the cave's blur, the options" : "W1's floor, the cave's blur";
  const flag = vectors ? "--vectors" : "--floors";
  const text = `# Decision 0078: ${title}\n\nGenerated by \`node scripts/bench-cave.mjs ${flag}${engine === "webkit" ? " --browser webkit" : ""}\`, for [decision 0078](../../docs/en/decisions/0078-vectors-written-by-hand.md): measure 1 of [decision 0076](../../docs/en/decisions/0076-platos-cave.md), the radius held at sixty frames a second (R60), ${String(size.rounds1)} rounds, C (Peras today), C2 (C built again, the A/A) and F (\`bench/cave/cave-floor.wat\`, the floor written by hand)${vectors ? ", V1 (`bench/vectors/cave-v1.peras`, the blur in vectors written by hand)" : ""}, the order alternated.\n\nMachine: ${machine.cpu}, ${String(machine.cores)} cores; Node ${machine.node}; ${engine === "webkit" ? "WebKit" : "Chromium"} ${machine.chromium}; commit \`${commit}\`.\n\n| Ratio of R60, round by round | Median (95 % interval) | R60 of each round |\n| --- | --- | --- |\n| C | | ${(held.C ?? []).join(" ")} |\n${rows.join("\n")}\n`;
  console.log(text);
  if (!check) {
    const out = join(root, "bench", "vectors");
    mkdirSync(out, { recursive: true });
    const stem = vectors ? "cave" : "cave-floors";
    writeFileSync(join(out, `${stem}${suffix}.json`), `${JSON.stringify({ machine, held })}\n`);
    writeFileSync(join(out, `${stem.toUpperCase()}${suffix}.md`), text);
  }
  await browser.close();
  server.close();
  process.exit(0);
}

// Measures 2, 3 and 5.
const f = await fixed(size.rounds2);
await tab.close();

// Measure 4: memory over time, each version alone in a fresh page.
/** @type {Record<string, { time: number, heap: number, outside: number, live: number }[]>} */
const mem = {};
for (const n of ["A", "B", "C", "F"]) {
  const p = await open([n]);
  /** @type {{ time: number, heap: number, outside: number, live: number }[]} */
  const chunks = [];
  for (let c = 0; c < size.memFrames / size.chunk; c++) {
    const time = /** @type {number} */ (
      await run(
        p.tab,
        `(() => { const t0 = performance.now(); for (let t = 0; t < ${String(size.chunk)}; t++) h.frame(${JSON.stringify(n)}, ${String(c * size.chunk)} + t, 8); return performance.now() - t0; })()`,
      )
    );
    // WebKit has no CDP: the heap is not read there, the bytes outside it are.
    const heap =
      p.cdp === null
        ? 0
        : /** @type {{ usedSize: number }} */ (await p.cdp.send("Runtime.getHeapUsage")).usedSize;
    const m = /** @type {{ outside: number, live: number }} */ (
      await run(p.tab, `h.memory(${JSON.stringify(n)})`)
    );
    chunks.push({ time, heap, outside: m.outside, live: m.live });
  }
  mem[n] = chunks;
  await p.tab.close();
  console.log(`measure 4: ${n} done`);
}
await browser.close();
server.close();

// Measure 6: bytes shipped; 7: lines.
/** @param {string[]} files */
const bytes = (files) => {
  const all = Buffer.concat(files.map((p) => readFileSync(join(work, p))));
  return { raw: all.length, gzip: gzipSync(all, { level: 9 }).length };
};
const shipped = {
  A: bytes(["a.js"]),
  B: bytes(["b.js"]),
  C: bytes(["c/cave.js", "c/cave.wasm"]),
  F: bytes(["f.wasm"]),
};
/** Lines without blank lines or comments. @param {string} file */
const lines = (file) =>
  readFileSync(join(dir, file), "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter(
      (l) =>
        l !== "" &&
        !l.startsWith("//") &&
        !l.startsWith(";;") &&
        !l.startsWith("*") &&
        !l.startsWith("/*"),
    ).length;
const written = {
  A: lines("cave-written.ts"),
  B: lines("cave-fast.ts"),
  C: lines("cave.peras"),
  F: lines("cave-floor.wat"),
};

// The tables.
/** @param {string} n @param {number} r */
const med = (n, r) => f[n]?.[r]?.median ?? [];
/** @param {string} n */
const slopes = (n) => {
  const per = [];
  for (let i = 0; i < med(n, 0).length; i++)
    per.push(
      slope(
        radii,
        radii.map((r) => med(n, r)[i] ?? Number.NaN),
      ),
    );
  return per;
};
/** @param {string} n */
const pooled = (n) => (f[n]?.[8]?.times ?? []).flat();
/** @param {string} n */
const p99s = (n) => (f[n]?.[8]?.times ?? []).map((t) => p99(t));
/** @param {string} n */
const total = (n) => (mem[n] ?? []).map((c) => c.heap + c.outside);
const verdicts = {
  R60: {
    "C/A": interval(ratios(held.C ?? [], held.A ?? [])),
    "C/B": interval(ratios(held.C ?? [], held.B ?? [])),
    "F/C": interval(ratios(held.F ?? [], held.C ?? [])),
    "A2/A": interval(ratios(held.A2 ?? [], held.A ?? [])),
    "C2/C": interval(ratios(held.C2 ?? [], held.C ?? [])),
  },
  /** @type {Record<string, Interval>} */
  slope: {
    "C/A": interval(ratios(slopes("C"), slopes("A"))),
    "C/B": interval(ratios(slopes("C"), slopes("B"))),
    "F/C": interval(ratios(slopes("F"), slopes("C"))),
    "A2/A": interval(ratios(slopes("A2"), slopes("A"))),
    "C2/C": interval(ratios(slopes("C2"), slopes("C"))),
  },
  /** @type {Record<number, Record<string, Interval>>} */
  frames: {},
  p99: {
    "C/B": interval(ratios(p99s("C"), p99s("B"))),
    "C/A": interval(ratios(p99s("C"), p99s("A"))),
    "C2/C": interval(ratios(p99s("C2"), p99s("C"))),
  },
};
for (const r of radii)
  verdicts.frames[r] = {
    "C/A": interval(ratios(med("C", r), med("A", r))),
    "C/B": interval(ratios(med("C", r), med("B", r))),
    "F/C": interval(ratios(med("F", r), med("C", r))),
    "A2/A": interval(ratios(med("A2", r), med("A", r))),
    "C2/C": interval(ratios(med("C2", r), med("C", r))),
  };

const out = [
  `Machine: ${machine.cpu}, ${String(machine.cores)} cores; Node ${machine.node}; ${engine === "webkit" ? "WebKit" : "Chromium"} ${machine.chromium}; commit \`${commit}\`; A and B transpiled to ES2022 by TypeScript, C built by perasc for production (\`--allocator tlsf\`, SIMD on), F assembled by hand.`,
  "",
  `## 1. The radius held at sixty frames a second`,
  "",
  `${String(size.rounds1)} rounds; per round, the largest r whose 99th percentile of ${String(size.frames1)} frames is at most 16.667 ms.`,
  "",
  "| Version | R60, median | Rounds |",
  "| --- | ---: | --- |",
  ...names.map((n) => `| ${n} | ${String(median(held[n] ?? []))} | ${(held[n] ?? []).join(" ")} |`),
  "",
  "| Ratio | Median (95 % interval) |",
  "| --- | --- |",
  ...Object.entries(verdicts.R60).map(([k, v]) => `| ${k} | ${show(v)} |`),
  "",
  `## 2. A frame at fixed radii, and the cost of a radius`,
  "",
  `${String(size.rounds2)} rounds of ${String(size.frames2)} frames after ${String(size.warm)}; ms a frame, the median of the rounds' medians.`,
  "",
  `| Version | ${radii.map((r) => `r = ${String(r)}`).join(" | ")} | Slope, ms a unit of r | Busy main thread at r = 8, ms a frame |`,
  `| --- | ${radii.map(() => "---:").join(" | ")} | ---: | ---: |`,
  ...names.map(
    (n) =>
      `| ${n} | ${radii.map((r) => median(med(n, r)).toFixed(3)).join(" | ")} | ${median(slopes(n)).toFixed(4)} | ${engine === "webkit" ? "not read" : median(f[n]?.[8]?.task ?? []).toFixed(3)} |`,
  ),
  "",
  `| Ratio | ${radii.map((r) => `r = ${String(r)}`).join(" | ")} | Slope |`,
  `| --- | ${radii.map(() => "---").join(" | ")} | --- |`,
  ...["C/A", "C/B", "F/C", "A2/A", "C2/C"].map(
    (k) =>
      `| ${k} | ${radii.map((r) => show(verdicts.frames[r]?.[k] ?? none)).join(" | ")} | ${show(verdicts.slope[k] ?? none)} |`,
  ),
  "",
  `## 3. The worst frames at r = 8`,
  "",
  "| Version | Median, ms | 99th percentile, ms | Maximum, ms | 99th over median |",
  "| --- | ---: | ---: | ---: | ---: |",
  ...names.map((n) => {
    const all = pooled(n);
    const m = median(all);
    return `| ${n} | ${m.toFixed(3)} | ${p99(all).toFixed(3)} | ${Math.max(...all).toFixed(3)} | ${(p99(all) / m).toFixed(3)} |`;
  }),
  "",
  "| Ratio of the rounds' 99th percentiles | Median (95 % interval) |",
  "| --- | --- |",
  ...Object.entries(verdicts.p99).map(([k, v]) => `| ${k} | ${show(v)} |`),
  "",
  `## 4. Memory over time`,
  "",
  `${String(size.memFrames)} frames at r = 8, each version alone in a fresh page; ${engine === "webkit" ? "the bytes outside the heap only: WebKit has no CDP, and its heap is not read" : "the heap and the bytes outside it, summed"}.`,
  "",
  "| Version | After chunk 2, KiB | At the end, KiB | Peak, KiB | Drift | Blocks alive at the end | Time of the last chunk over the third |",
  "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
  ...["A", "B", "C", "F"].map((n) => {
    const s = total(n);
    const c = mem[n] ?? [];
    return `| ${n} | ${((s[1] ?? 0) / 1024).toFixed(0)} | ${((s.at(-1) ?? 0) / 1024).toFixed(0)} | ${(Math.max(...s) / 1024).toFixed(0)} | ${((s.at(-1) ?? 0) / (s[1] ?? 1)).toFixed(4)} | ${String(c.at(-1)?.live ?? 0)} | ${((c.at(-1)?.time ?? 0) / (c[2]?.time ?? 1)).toFixed(3)} |`;
  }),
  "",
  `## 6 and 7. Bytes shipped and lines`,
  "",
  "| Version | Raw bytes | Gzip bytes | Lines, blank and comments aside |",
  "| --- | ---: | ---: | ---: |",
  ...["A", "B", "C", "F"].map(
    (n) =>
      `| ${n} | ${String(shipped[/** @type {"A"} */ (n)].raw)} | ${String(shipped[/** @type {"A"} */ (n)].gzip)} | ${String(written[/** @type {"A"} */ (n)])} |`,
  ),
  "",
];
console.log(out.join("\n"));
if (!check) {
  writeFileSync(
    join(dir, `results${suffix}.json`),
    `${JSON.stringify({ machine, shas, held, fixed: f, memory: mem, shipped, written, verdicts })}\n`,
  );
  writeFileSync(
    join(dir, `RESULTS${suffix}.md`),
    `# Plato's cave: results${engine === "webkit" ? " in WebKit" : ""}\n\nGenerated by \`node scripts/bench-cave.mjs${engine === "webkit" ? " --browser webkit" : ""}\`, for [decision 0076](../../docs/en/decisions/0076-platos-cave.md); every round's raw times are in \`results${suffix}.json\`.\n\n${out.join("\n")}`,
  );
}
