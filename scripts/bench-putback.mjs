// Decision 0050: a value taken from a map and put back. t1, chosen, is the
// build's: where a value is read from a map and set again at the same key,
// the compiler takes it rather than copy it. t0 (the copy) and t2 (a method
// `m.take(k)`) were measured at commit 557fe57 and removed once not chosen:
// their figures are in the decision. Production builds (`--allocator tlsf`,
// finding M029).
//
// 1. Results: A3 gives TypeScript's frame; the dashboard, as before.
// 2. Speed: A3 at 300 frames (bench/frame/particles-f3.peras, against
//    bench/next/particles.ts) and the dashboard at 1,000,000 rows
//    (bench/data/dashboard.peras), each built twice, the A/A control
//    (M042), in one process, the order alternating round by round.
// 3. CPU load, memory and bytes, as the decision measured them.
//
// Usage: node scripts/bench-putback.mjs [--check] [--rounds N]
//        --check: one round, 30 frames and 20,000 rows, results checked,
//        nothing written. Writes bench/putback/CURRENT.md otherwise:
//        RESULTS.md keeps the three options as the decision measured them.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { TextDecoder } from "node:util";
import { gzipSync } from "node:zlib";
import ts from "typescript";

const check = process.argv.includes("--check");
const at = process.argv.indexOf("--rounds");
const ROUNDS = check ? 1 : Number(at > 0 ? process.argv[at + 1] : 21);
const FRAMES = check ? 30 : 300;
const ROWS = check ? 20_000 : 1_000_000;
const root = join(import.meta.dirname, "..");
const work = join(root, "target", "bench-putback");
const perasc = join(root, "target", "release", "perasc");

{
  const r = spawnSync("cargo", ["build", "--release", "-q", "-p", "perasc"], {
    cwd: root,
    stdio: "inherit",
  });
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error("perasc does not build");
}
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

/** @typedef {{ __perasHeap: { memory(): number } } & Record<string, (x: unknown) => unknown>} Loaded */

/**
 * Builds a source and loads it, the module's memory exposed.
 * @param {string} source @param {string} as
 * @returns {Promise<{ module: Loaded, raw: number, gzip: number }>}
 */
async function build(source, as) {
  const out = join(work, as);
  const r = spawnSync(
    perasc,
    ["build", source, "--allocator", "tlsf", "--out", out, "--color", "never"],
    { encoding: "utf8" },
  );
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${as}: ${r.stderr}`);
  const name =
    source
      .split("/")
      .pop()
      ?.replace(/\.peras$/, "") ?? "";
  const js = join(out, `${name}.js`);
  const text = readFileSync(js, "utf8").replace(
    "export const __perasHeap = {",
    "export const __perasHeap = {\n  memory: () => $runtime.memory.buffer.byteLength,",
  );
  const measured = join(out, `${name}.measure.mjs`);
  writeFileSync(measured, text);
  const wasm = readFileSync(join(out, `${name}.wasm`));
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(measured).href);
  return { module: /** @type {Loaded} */ (loaded), raw: wasm.length, gzip: gzipSync(wasm).length };
}

let failed = false;
const frame = join(root, "bench", "frame");
const data = join(root, "bench", "data");
/** @type {[string, string][]} */
const versions = [
  ["t1", "a"],
  ["t1 again", "b"],
];

/** @param {number[]} xs */
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? Number.NaN;

/**
 * Times every version in one process, the order alternating.
 * @param {Record<string, { module: Loaded, raw: number, gzip: number }>} built
 * @param {(m: Loaded) => unknown} work1
 */
function measure(built, work1) {
  const names = Object.keys(built);
  /** @type {Record<string, number[]>} */
  const wall = Object.fromEntries(names.map((n) => [n, []]));
  /** @type {Record<string, number>} */
  const cpu = Object.fromEntries(names.map((n) => [n, 0]));
  for (let round = 0; round < ROUNDS; round++) {
    for (const name of round % 2 === 0 ? names : [...names].reverse()) {
      const b = built[name];
      if (b === undefined) continue;
      const c0 = process.cpuUsage();
      const t0 = performance.now();
      work1(b.module);
      wall[name]?.push(performance.now() - t0);
      const c = process.cpuUsage(c0);
      cpu[name] = (cpu[name] ?? 0) + (c.user + c.system) / 1000;
    }
  }
  return names.map((name) => {
    const own = wall[name] ?? [];
    const ratios = own.map((x, i) => x / (wall.t1?.[i] ?? Number.NaN));
    const b = built[name];
    const total = own.reduce((a, x) => a + x, 0);
    return `| ${name} | ${median(own).toFixed(1)} ms | ${median(ratios).toFixed(3)} (${Math.min(...ratios).toFixed(3)} to ${Math.max(...ratios).toFixed(3)}) | ${((cpu[name] ?? 0) / total).toFixed(2)} | ${String((b?.module.__perasHeap.memory() ?? 0) / 1024)} KiB | ${String(b?.raw)} (${String(b?.gzip)}) |`;
  });
}

const header = [
  "| Version | Median | / t1, median (range) | CPU / wall | Memory | Bytes (gzip) |",
  "| --- | --- | --- | --- | --- | --- |",
];

// A3.
const tsOut = join(work, "particles.mjs");
writeFileSync(
  tsOut,
  ts.transpileModule(readFileSync(join(root, "bench", "next", "particles.ts"), "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText,
);
/** @type {unknown} */
const referenceModule = await import(pathToFileURL(tsOut).href);
const reference = /** @type {{ run(n: number): string }} */ (referenceModule);
const want = reference.run(FRAMES);
/** @type {Record<string, { module: Loaded, raw: number, gzip: number }>} */
const a3 = {};
for (const [name, as] of versions) {
  a3[name] = await build(join(frame, "particles-f3.peras"), `a3-${as}`);
  const run = a3[name].module.run;
  if (run === undefined || run(FRAMES) !== want || run(FRAMES) !== want) {
    console.error(`A3, ${name}: not TypeScript's frame`);
    failed = true;
  }
}
const a3Rows = measure(a3, (m) => m.run?.(FRAMES));

// The dashboard.
/** @type {unknown} */
const generatorModule = await import(pathToFileURL(join(data, "generate.ts")).href);
const generator = /** @type {{ generate: (rows: number) => Uint8Array }} */ (generatorModule);
const text = new TextDecoder().decode(generator.generate(ROWS));
/** @param {unknown} summary */
const canonical = (summary) =>
  JSON.stringify(summary, (_, v) =>
    typeof v === "bigint" ? String(v) : /** @type {unknown} */ (v),
  );
/** @type {Record<string, { module: Loaded, raw: number, gzip: number }>} */
const dash = {};
let summary = "";
for (const [name, as] of versions) {
  dash[name] = await build(join(data, "dashboard.peras"), `dash-${as}`);
  const got = canonical(dash[name].module.summarize?.(text));
  if (name === "t1") summary = got;
  if (got !== summary) {
    console.error(`dashboard, ${name}: not the first build's summary`);
    failed = true;
  }
}
const dashRows = measure(dash, (m) => m.summarize?.(text));

const lines = [
  "# 0050: measured today",
  "",
  `Generated by \`node scripts/bench-putback.mjs\`. ${cpus()[0]?.model ?? ""}, ${String(cpus().length)} cores; Node ${process.version}; ${String(ROUNDS)} rounds in one process, the order alternating; production builds.`,
  "",
  `## A3, ${String(FRAMES)} frames, every version TypeScript's frame`,
  "",
  ...header,
  ...a3Rows,
  "",
  `## The dashboard, ${ROWS.toLocaleString("en-US")} rows, both builds the same summary`,
  "",
  ...header,
  ...dashRows,
];
console.log(lines.join("\n"));
if (failed) process.exit(1);
if (!check) {
  mkdirSync(join(root, "bench", "putback"), { recursive: true });
  writeFileSync(join(root, "bench", "putback", "CURRENT.md"), `${lines.join("\n")}\n`);
}
