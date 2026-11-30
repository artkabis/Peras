// Decision 0050: a value taken from a map and put back. t0 is the build
// today; t1, the compiler taking the value and putting it back, is built with
// PERAS_PROTO_PUTBACK=t1; t2, a method `m.take(k)`, with PERAS_PROTO_PUTBACK=t2
// and the programs written with it (particles-take.peras, dashboard-take.peras).
// Every module is a production build (`--allocator tlsf`, finding M029).
//
// 1. Results: every version of A3 gives TypeScript's frame, every version of
//    the dashboard t0's summary; under t2, bench/putback/take.peras gives
//    take.ts's text, a loop's order included, as an owned module and as a
//    managed one.
// 2. Speed: A3 at 300 frames (bench/frame/particles-f3.peras, against
//    bench/next/particles.ts) and the dashboard at 1,000,000 rows
//    (bench/data/dashboard.peras), every version in one process, the order
//    alternating round by round; each version's time over t0's in the same
//    round, its median and range; t0 built twice, the A/A control (M042).
// 3. CPU load: the processor time over the wall time of each version's runs.
// 4. Memory and bytes: each module's memory after its runs, its WebAssembly,
//    raw and gzipped; every module of the repository is compared by
//    scripts/check-regression.mjs.
//
// Usage: node scripts/bench-putback.mjs [--check] [--rounds N]
//        --check: one round, 30 frames and 20,000 rows, results checked,
//        nothing written. Writes bench/putback/RESULTS.md otherwise.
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
  if (r.status !== 0) throw new Error("perasc does not build");
}
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

/** @typedef {{ __perasHeap: { memory(): number } } & Record<string, (x: unknown) => unknown>} Loaded */

/**
 * Builds a source under an option and loads it, the module's memory exposed.
 * @param {string} source @param {string} option @param {string} as
 * @returns {Promise<{ module: Loaded, raw: number, gzip: number }>}
 */
async function build(source, option, as) {
  const out = join(work, as);
  const r = spawnSync(
    perasc,
    ["build", source, "--allocator", "tlsf", "--out", out, "--color", "never"],
    { encoding: "utf8", env: { ...process.env, PERAS_PROTO_PUTBACK: option } },
  );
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
/** @type {[string, string, string][]} */
const versions = [
  ["t0", "t0", "f3"],
  ["t0 again", "t0", "f3"],
  ["t1", "t1", "f3"],
  ["t2", "t2", "take"],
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
    const ratios = own.map((x, i) => x / (wall.t0?.[i] ?? Number.NaN));
    const b = built[name];
    const total = own.reduce((a, x) => a + x, 0);
    return `| ${name} | ${median(own).toFixed(1)} ms | ${median(ratios).toFixed(3)} (${Math.min(...ratios).toFixed(3)} to ${Math.max(...ratios).toFixed(3)}) | ${((cpu[name] ?? 0) / total).toFixed(2)} | ${String((b?.module.__perasHeap.memory() ?? 0) / 1024)} KiB | ${String(b?.raw)} (${String(b?.gzip)}) |`;
  });
}

const header = [
  "| Version | Median | / t0, median (range) | CPU / wall | Memory | Bytes (gzip) |",
  "| --- | --- | --- | --- | --- | --- |",
];

/** A TypeScript file as a module. @param {string} file @param {string} as */
async function transpiled(file, as) {
  const out = join(work, as);
  writeFileSync(
    out,
    ts.transpileModule(readFileSync(file, "utf8"), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText,
  );
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(out).href);
  return /** @type {{ run(n: number): string }} */ (loaded);
}

// `take`, in both modes, against TypeScript.
{
  const dir = join(root, "bench", "putback");
  const expected = (await transpiled(join(dir, "take.ts"), "take-ts.mjs")).run(23);
  const managed = join(work, "take.apeiron");
  writeFileSync(managed, readFileSync(join(dir, "take.peras")));
  /** @type {[string, string][]} */
  const builds = [
    [join(dir, "take.peras"), "take-owned"],
    [managed, "take-managed"],
  ];
  for (const [source, as] of builds) {
    const out = join(work, as);
    const r = spawnSync(perasc, ["build", source, "--out", out, "--color", "never"], {
      encoding: "utf8",
      env: { ...process.env, PERAS_PROTO_PUTBACK: "t2" },
    });
    if (r.status !== 0) throw new Error(`${as}: ${r.stderr}`);
    /** @type {unknown} */
    const loaded = await import(pathToFileURL(join(out, "take.js")).href);
    if (/** @type {{ run(n: number): string }} */ (loaded).run(23) !== expected) {
      console.error(`take, ${as}: not TypeScript's text`);
      failed = true;
    }
  }
}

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
for (const [name, option, source] of versions) {
  const file = source === "f3" ? "particles-f3.peras" : "particles-take.peras";
  a3[name] = await build(join(frame, file), option, `a3-${name.replace(" ", "-")}`);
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
for (const [name, option, source] of versions) {
  const file = source === "f3" ? "dashboard.peras" : "dashboard-take.peras";
  dash[name] = await build(join(data, file), option, `dash-${name.replace(" ", "-")}`);
  const got = canonical(dash[name].module.summarize?.(text));
  if (name === "t0") summary = got;
  if (got !== summary) {
    console.error(`dashboard, ${name}: not t0's summary`);
    failed = true;
  }
}
const dashRows = measure(dash, (m) => m.summarize?.(text));

const lines = [
  "# 0050: measured",
  "",
  `Generated by \`node scripts/bench-putback.mjs\`. ${cpus()[0]?.model ?? ""}, ${String(cpus().length)} cores; Node ${process.version}; ${String(ROUNDS)} rounds in one process, the order alternating; production builds.`,
  "",
  `## A3, ${String(FRAMES)} frames, every version TypeScript's frame`,
  "",
  ...header,
  ...a3Rows,
  "",
  `## The dashboard, ${ROWS.toLocaleString("en-US")} rows, every version t0's summary`,
  "",
  ...header,
  ...dashRows,
];
console.log(lines.join("\n"));
if (failed) process.exit(1);
if (!check) {
  mkdirSync(join(root, "bench", "putback"), { recursive: true });
  writeFileSync(join(root, "bench", "putback", "RESULTS.md"), `${lines.join("\n")}\n`);
}
