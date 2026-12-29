// P2's frame on several cores (finding F228, the observatory's second scene,
// docs/en/observatory.md): decision 0047's plasma, 640 by 400, in Chromium,
// the page cross-origin isolated.
//   - TypeScript on one thread (bench/frame/plasma.ts), and again, a second
//     instance, the A/A control (finding M042);
//   - TypeScript split between Web Workers by hand (bench/frame/plasma-rows.ts,
//     a band of rows a worker, bench/parallel/worker.js);
//   - Peras on one thread and with `parallel for`: bench/frame/plasma-rows.peras
//     built without threads and with `--threads on`, for production.
// 1. Bytes: every version's frame the same as the TypeScript's.
// 2. Time: 21 rounds of 120 frames after 2, the versions alternating; the
//    ratio round by round to TypeScript on one thread, and to its workers.
// 3. CPU of every process of the browser over wall time, each version alone
//    in a fresh page.
// Usage: node scripts/bench-frame-par.mjs [--check]
//        --check: one round of 4 frames, the bytes checked, nothing written.
// Writes bench/frame/PARALLEL.md and parallel.json, unless --check.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { cpus } from "node:os";
import { extname, join } from "node:path";
import { chromium } from "playwright";
import ts from "typescript";
import { circumstances, record } from "./run-record.mjs";

const check = process.argv.includes("--check");
const ROUNDS = check ? 1 : 21;
const FRAMES = check ? 4 : 120;
const root = join(import.meta.dirname, "..");
const work = join(root, "target", "bench-frame-par");
const perasc = join(root, "target", "release", "perasc");
rmSync(work, { recursive: true, force: true });
mkdirSync(join(work, "ts"), { recursive: true });

for (const name of ["plasma", "plasma-rows"]) {
  writeFileSync(
    join(work, "ts", `${name}.js`),
    ts.transpileModule(readFileSync(join(root, "bench", "frame", `${name}.ts`), "utf8"), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText,
  );
}
copyFileSync(join(root, "bench", "parallel", "worker.js"), join(work, "ts", "worker.js"));
for (const [out, threads] of /** @type {[string, boolean][]} */ ([
  ["one", false],
  ["par", true],
])) {
  const args = ["build", join(root, "bench", "frame", "plasma-rows.peras"), "--allocator", "tlsf"];
  if (threads) args.push("--threads", "on");
  const r = spawnSync(perasc, [...args, "--out", join(work, out), "--color", "never"], {
    encoding: "utf8",
  });
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`plasma-rows, ${out}: ${r.stderr}`);
}

const headers = {
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-embedder-policy": "require-corp",
};
/** @type {Record<string, string>} */
const types = { ".js": "text/javascript", ".wasm": "application/wasm" };
const server = createServer((request, response) => {
  const path = new URL(request.url ?? "/", "http://localhost").pathname;
  if (path === "/") {
    response.writeHead(200, { ...headers, "content-type": "text/html" });
    response.end(
      '<!doctype html><meta charset="utf-8"><title>cores</title><link rel="icon" href="data:,">',
    );
    return;
  }
  let body;
  try {
    body = readFileSync(join(work, path));
  } catch {
    response.writeHead(404);
    response.end();
    return;
  }
  response.writeHead(200, { ...headers, "content-type": types[extname(path)] ?? "text/plain" });
  response.end(body);
});
await new Promise((resolve) => {
  server.listen(0, "127.0.0.1", () => {
    resolve(undefined);
  });
});
const address = server.address();
const base = `http://127.0.0.1:${String(typeof address === "object" && address !== null ? address.port : 0)}/`;
const executablePath = process.env.PERAS_CHROMIUM;
const browser = await chromium.launch(executablePath === undefined ? {} : { executablePath });
const made = circumstances("bench-frame-par.mjs", {
  rounds: ROUNDS,
  browser: `Chromium ${browser.version()}`,
  options: { frames: FRAMES },
});
const cdp = await browser.newBrowserCDPSession();
/** The CPU time of every process of the browser, in seconds. */
const cpuTime = async () =>
  /** @type {{ processInfo: { cpuTime: number }[] }} */ (
    await cdp.send("SystemInfo.getProcessInfo")
  ).processInfo.reduce((s, p) => s + p.cpuTime, 0);

const NAMES = [
  "TypeScript",
  "TypeScript again",
  "TypeScript, workers",
  "Peras",
  "Peras, parallel for",
];
/** How each version is made in the page. @param {string[]} names */
const setup = (names) => `
  const w = 640, h = 400, W = navigator.hardwareConcurrency;
  const shared = (kind, n) => new globalThis[kind](new SharedArrayBuffer(n * globalThis[kind].BYTES_PER_ELEMENT));
  const band = (k) => { const r = Math.ceil(h / W); return [k * r, Math.min(h, (k + 1) * r) - 1]; };
  const made = {};
  for (const name of ${JSON.stringify(names)}) {
    if (name === "TypeScript" || name === "TypeScript again") {
      const m = await import(name === "TypeScript" ? "/ts/plasma.js" : "/ts/plasma.js?again");
      const p = new m.Plasma(w, h);
      made[name] = { draw: async (t) => p.draw(t), out: () => p.pixels, threads: 1 };
    } else if (name === "TypeScript, workers") {
      const m = await import("/ts/plasma-rows.js");
      const px = shared("Uint8ClampedArray", w * h * 4), pal = shared("Uint8ClampedArray", 768);
      const cols = shared("Float64Array", w), rows = shared("Float64Array", h);
      m.palette(pal);
      const ws = Array.from({ length: W }, () => new Worker("/ts/worker.js", { type: "module" }));
      const buffers = [px, pal, cols, rows].map((b) => [b.constructor.name, b.buffer]);
      made[name] = { out: () => px, threads: W, draw: async (t) => {
        m.lines(cols, rows, w, h, t);
        await Promise.all(ws.map((wk, k) => new Promise((ok) => {
          wk.onmessage = () => ok();
          const [top, bottom] = band(k);
          wk.postMessage({ url: "/ts/plasma-rows.js", name: "render", buffers, args: [w, t], top, bottom });
        })));
      } };
    } else {
      const m = await import(name === "Peras" ? "/one/plasma-rows.js" : "/par/plasma-rows.js");
      const px = m.__perasHeap.array("u32", w * h), pal = m.__perasHeap.array("f64", 768);
      const cols = m.__perasHeap.array("f64", w), rows = m.__perasHeap.array("f64", h);
      m.prepare(pal);
      made[name] = { draw: async (t) => m.draw(px, pal, cols, rows, w, h, t), out: () => px.view(), threads: m.__perasHeap.threads?.() ?? 1 };
    }
  }
  const run = async (v) => { for (let f = 0; f < ${String(FRAMES)}; f++) await v.draw(f * 0.05); };
  const hash = async (a) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(a.buffer, a.byteOffset, a.byteLength).slice()))).map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 16);
`;

const page = await browser.newPage();
await page.goto(base);
const out =
  /** @type {{ times: Record<string, number[]>, hashes: Record<string, string>, threads: Record<string, number>, isolated: boolean, cores: number }} */ (
    await page.evaluate(`(async () => {${setup(NAMES)}
  const all = ${JSON.stringify(NAMES)};
  const times = Object.fromEntries(all.map((k) => [k, []]));
  for (let r = 0; r < ${String(ROUNDS + 2)}; r++) {
    for (const k of r % 2 === 0 ? all : [...all].reverse()) {
      const t0 = performance.now();
      await run(made[k]);
      if (r >= 2) times[k].push(performance.now() - t0);
    }
  }
  const hashes = {}, threads = {};
  for (const k of all) { hashes[k] = await hash(made[k].out()); threads[k] = made[k].threads; }
  return { times, hashes, threads, isolated: crossOriginIsolated, cores: navigator.hardwareConcurrency };
})()`)
  );
await page.close();
if (!out.isolated) throw new Error("the page is not cross-origin isolated");
if (new Set(Object.values(out.hashes)).size !== 1)
  throw new Error(`the versions give different bytes: ${JSON.stringify(out.hashes)}`);
if ((out.threads["Peras, parallel for"] ?? 1) < 2)
  throw new Error("Peras's parallel for ran on one thread");

/** @type {Record<string, number>} */
const load = {};
if (!check) {
  for (const name of NAMES.filter((n) => n !== "TypeScript again")) {
    const fresh = await browser.newPage();
    await fresh.goto(base);
    await fresh.evaluate(`(async () => {${setup([name])}
      globalThis.version = made[${JSON.stringify(name)}]; globalThis.run = run;
      await run(version);
    })()`);
    const c0 = await cpuTime();
    const wall = /** @type {number} */ (
      await fresh.evaluate(`(async () => {
        const t0 = performance.now();
        for (let i = 0; i < 3; i++) await run(version);
        return performance.now() - t0;
      })()`)
    );
    load[name] = (((await cpuTime()) - c0) * 1000) / wall;
    await fresh.close();
  }
}
await browser.close();
server.close();
console.log(`same bytes in every version: ${Object.values(out.hashes)[0] ?? ""}`);
if (check) process.exit(0);

/** @param {number[]} xs */
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? Number.NaN;
/** @param {string} k @param {string} by */
const ratios = (k, by) =>
  (out.times[k] ?? []).map((t, i) => t / (out.times[by]?.[i] ?? Number.NaN));
/** @param {number[]} rs */
const spread = (rs) =>
  `${median(rs).toFixed(3)} (${Math.min(...rs).toFixed(3)} to ${Math.max(...rs).toFixed(3)})`;
const lines = [
  "# P2 on several cores",
  "",
  "Generated by `node scripts/bench-frame-par.mjs`, for the observatory's second scene ([protocol](../../docs/en/observatory.md)) and finding F228. Decision 0047's full frame, 640 by 400, in Chromium, the page cross-origin isolated; Peras built for production.",
  "",
  `Machine: ${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores, ${String(out.cores)} in the page; Node ${process.version}; ${String(ROUNDS)} rounds of ${String(FRAMES)} frames after 2, the versions alternating.`,
  "",
  `SHA-256 of every version's frame: \`${Object.values(out.hashes)[0] ?? ""}\`.`,
  "",
  "| Version | Threads | ms a frame, median | / TypeScript, median (range) | / TypeScript, workers | CPU / wall, alone |",
  "| --- | ---: | ---: | --- | ---: | ---: |",
];
for (const k of NAMES) {
  const cpu = load[k === "TypeScript again" ? "TypeScript" : k] ?? Number.NaN;
  lines.push(
    `| ${k} | ${String(out.threads[k] ?? 1)} | ${(median(out.times[k] ?? []) / FRAMES).toFixed(2)} | ${spread(ratios(k, "TypeScript"))} | ${median(ratios(k, "TypeScript, workers")).toFixed(3)} | ${cpu.toFixed(2)} |`,
  );
}
lines.push("");
writeFileSync(join(root, "bench", "frame", "PARALLEL.md"), lines.join("\n"));
record(join(root, "bench", "frame", "parallel.json"), made, {
  times: out.times,
  threads: out.threads,
  cpuOverWall: load,
});
console.log(lines.join("\n"));
