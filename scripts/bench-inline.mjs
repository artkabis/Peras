// Decision 0064, small functions inlined within bounds: its registered
// measure. Each program built for production (`--allocator tlsf`) under n0,
// n0 again (the A/A control), n1, n2 and n3 (`PERAS_PROTO_INLINE`), and, for
// the two programs judged, its floor (the leaves written by hand, built under
// n0) and its TypeScript; then, in Node, in one process:
//   1. The same result: every version gives n0's twice on one instance (the
//      garden's and the pond's pixels by SHA-256, P2's, A3's and the ledger's
//      text), before any time is taken.
//   2. The time: the versions alternating their order round by round, two
//      calls of warm-up a version each round, the ratio to n0 taken round by
//      round, its median and 95 % interval by scripts/stats.mjs (decision
//      0054, C2); CPU over wall time by process.cpuUsage; memory at the end.
// With --aa, only n0 and n0 again, three runs, each A/A's interval and the
// largest half-width: the smallest detectable effect the protocol asks first.
//
// Usage: node scripts/bench-inline.mjs [--check] [--aa] [--rounds N] [--only a,b]
//        --check: small sizes, the same results checked, one round, nothing
//        written. --only: the programs named (garden, pond, p2, a3, ledger).
// Writes bench/inline/bounded/results.json (every round's raw time) and
// RESULTS.md, or aa.json and AA.md with --aa, unless --check.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import ts from "typescript";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const root = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
const check = args.includes("--check");
const aa = args.includes("--aa");
/** @param {string} name @param {string} fallback */
const arg = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? (args[i + 1] ?? fallback) : fallback;
};
const rounds = check ? 1 : Number(arg("--rounds", "21"));
const only = arg("--only", "").split(",").filter(Boolean);
const perasc = join(root, "target", "release", "perasc");
const work = join(root, "target", "bench-inline");
const out = join(root, "bench", "inline", "bounded");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

/** @param {string} command @param {string[]} a @param {NodeJS.ProcessEnv} [env] */
function sh(command, a, env = {}) {
  const r = spawnSync(command, a, {
    encoding: "utf8",
    maxBuffer: 1 << 28,
    env: { ...process.env, ...env },
  });
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${command} ${a.join(" ")}\n${r.stdout}${r.stderr}`);
  return r.stdout.trim();
}

/** @typedef {{ view(): Int32Array, release(): void }} Lent */
/** @typedef {{ array(kind: string, n: number): Lent, memory(): number }} Heap */
/** @typedef {{ __perasHeap: Heap, render(...a: unknown[]): number, run(n: number): string }} PerasModule */
/** @typedef {{ render(...a: unknown[]): number }} TsModule */
/** @typedef {{ heap?: Heap, call(): string, size: { raw: number, gzip: number } | null }} Version */
/** @typedef {{ median: number, low: number, high: number, halfWidth: number }} Interval */
/** @typedef {{ times: number[], median: number, toN0: Interval, cpuOverWall: number, memory: number | null, size: { raw: number, gzip: number } | null }} Row */

/**
 * A Peras module built under an option, in a folder of its own.
 * @param {string} source @param {string} as @param {string} option
 */
function build(source, as, option) {
  const dir = join(work, as);
  sh(
    perasc,
    ["build", join(root, source), "--allocator", "tlsf", "--out", dir, "--color", "never"],
    {
      PERAS_PROTO_INLINE: option,
    },
  );
  const name = (source.split("/").pop() ?? "").replace(/\.peras$/, "");
  const wasm = readFileSync(join(dir, `${name}.wasm`));
  // The module's memory, read by the measure only, as bench-closures.mjs
  // reads it: the glue gives no size of its own.
  const glue = readFileSync(join(dir, `${name}.js`), "utf8");
  const opened = glue.replace(
    "export const __perasHeap = {",
    "export const __perasHeap = {\n  memory: () => $runtime.memory.buffer.byteLength,",
  );
  if (opened === glue) throw new Error(`${as}: no __perasHeap in the glue`);
  const js = join(dir, `${name}.measure.mjs`);
  writeFileSync(js, opened);
  return { js, size: { raw: wasm.length, gzip: gzipSync(wasm).length } };
}

/** The TypeScript as JavaScript. @param {string} source @param {string} as */
function transpile(source, as) {
  const js = ts.transpileModule(readFileSync(join(root, source), "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  const file = join(work, `${as}.js`);
  writeFileSync(file, js);
  return file;
}

/** @param {string} file @returns {Promise<unknown>} */
async function load(file) {
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(file).href);
  return loaded;
}

/** @param {ArrayBufferView} view */
const sha = (view) =>
  createHash("sha256")
    .update(new Uint8Array(view.buffer, view.byteOffset, view.byteLength))
    .digest("hex");

/**
 * How each program is called: a Peras module and a TypeScript one.
 * @type {Record<string, { source: string, floor?: string, ts?: string, peras(m: PerasModule): () => string, typescript?(m: TsModule): () => string }>}
 */
const programs = {
  garden: {
    source: "bench/garden/garden.peras",
    floor: "bench/inline/garden-floor.peras",
    ts: "bench/garden/garden.ts",
    peras: (m) => {
      const side = check ? 128 : 1024;
      return () => {
        const a = m.__perasHeap.array("i32", side * side);
        m.render(a, side, side, 1, 0.37, 0.83);
        const h = sha(a.view());
        a.release();
        return h;
      };
    },
    typescript: (m) => {
      const side = check ? 128 : 1024;
      return () => {
        const pixels = new Int32Array(side * side);
        m.render(pixels, side, side, 1, 0.37, 0.83);
        return sha(pixels);
      };
    },
  },
  pond: {
    source: "bench/lanterns/pond.peras",
    floor: "bench/inline/pond-floor.peras",
    ts: "bench/lanterns/pond.ts",
    peras: (m) => {
      const [w, h, n] = check ? [256, 192, 120] : [1024, 768, 1000];
      return () => {
        const px = m.__perasHeap.array("i32", w * h);
        const depth = m.__perasHeap.array("f64", w * h);
        const light = m.__perasHeap.array("f64", 3 * w * h);
        m.render(px, depth, light, w, h, n, 600);
        const r = sha(px.view());
        for (const b of [px, depth, light]) b.release();
        return r;
      };
    },
    typescript: (m) => {
      const [w, h, n] = check ? [256, 192, 120] : [1024, 768, 1000];
      return () => {
        const pixels = new Int32Array(w * h);
        m.render(pixels, new Float64Array(w * h), new Float64Array(3 * w * h), w, h, n, 600);
        return sha(pixels);
      };
    },
  },
  p2: {
    source: "bench/frame/plasma-f3.peras",
    peras: (m) => () => m.run(check ? 4 : 120),
  },
  a3: {
    source: "bench/frame/particles-f3.peras",
    peras: (m) => () => m.run(check ? 20 : 300),
  },
  ledger: {
    source: "bench/next/ledger.peras",
    peras: (m) => () => m.run(check ? 500 : 20000),
  },
};

const options = aa ? ["n0", "n0 again"] : ["n0", "n0 again", "n1", "n2", "n3"];
const chosen = Object.keys(programs).filter((p) => only.length === 0 || only.includes(p));
const commit = sh("git", ["-C", root, "rev-parse", "--short", "HEAD"]);
const rustc = sh("rustc", ["--version"]);
/** @type {Record<string, unknown>} */
const results = {
  decision: "0064",
  commit,
  machine: `${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores`,
  node: process.version,
  rust: rustc,
  chromium: null,
  rounds,
  warmup: "two calls a version each round",
  options,
  programs: {},
};
const md = [
  `Machine: ${String(results.machine)}; Node ${process.version}; ${rustc}; commit \`${commit}\`; ${String(rounds)} rounds, the order alternating, two calls of warm-up a version each round.`,
  "",
];

for (const name of chosen) {
  const p = programs[name];
  if (p === undefined) continue;
  /** @type {Record<string, Version>} */
  const versions = {};
  for (const option of options) {
    const b = build(p.source, `${name}-${option.replace(" ", "-")}`, option.split(" ")[0] ?? "n0");
    const m = /** @type {PerasModule} */ (await load(b.js));
    versions[option] = { heap: m.__perasHeap, call: p.peras(m), size: b.size };
  }
  if (!aa && p.floor !== undefined) {
    const b = build(p.floor, `${name}-floor`, "n0");
    const m = /** @type {PerasModule} */ (await load(b.js));
    versions.floor = { heap: m.__perasHeap, call: p.peras(m), size: b.size };
  }
  if (!aa && p.ts !== undefined && p.typescript !== undefined) {
    const m = /** @type {TsModule} */ (await load(transpile(p.ts, `${name}-ts`)));
    versions.typescript = { call: p.typescript(m), size: null };
  }
  const names = Object.keys(versions);
  // 1. The same result, twice, before any time is taken.
  const want = versions.n0?.call();
  for (const k of names) {
    const a = versions[k]?.call();
    const b = versions[k]?.call();
    if (a !== want || b !== want)
      throw new Error(`${name}, ${k}: ${String(a)}, then ${String(b)}; n0 ${String(want)}`);
  }
  console.log(`${name}: every version gives n0's result twice.`);
  // 2. The time; under --check, one round at the small sizes, through every
  // line that makes the tables, so that a fault after the rounds is met here
  // and not after an hour on another machine.
  const runs = aa ? 3 : 1;
  /** @type {Record<string, Row>[]} */
  const series = [];
  for (let run = 0; run < runs; run++) {
    /** @type {Record<string, number[]>} */
    const times = Object.fromEntries(names.map((k) => [k, []]));
    /** @type {Record<string, number>} */
    const cpu = Object.fromEntries(names.map((k) => [k, 0]));
    /** @type {Record<string, number>} */
    const wall = Object.fromEntries(names.map((k) => [k, 0]));
    for (let round = 0; round < rounds; round++) {
      const turn = round % 2 === 0 ? names : [...names].reverse();
      for (const k of turn) {
        const v = versions[k];
        if (v === undefined) continue;
        v.call();
        v.call();
        const c0 = process.cpuUsage();
        const t0 = performance.now();
        v.call();
        const t = performance.now() - t0;
        const c = process.cpuUsage(c0);
        times[k]?.push(t);
        cpu[k] = (cpu[k] ?? 0) + (c.user + c.system) / 1000;
        wall[k] = (wall[k] ?? 0) + t;
      }
      process.stdout.write(
        `\r${name}, run ${String(run + 1)} of ${String(runs)}: round ${String(round + 1)} of ${String(rounds)}`,
      );
    }
    process.stdout.write("\n");
    /** @type {Record<string, Row>} */
    const row = {};
    for (const k of names) {
      const r = bootstrapMedian(ratios(times[k] ?? [], times.n0 ?? []));
      row[k] = {
        times: times[k],
        median: median(times[k] ?? []),
        toN0: r,
        cpuOverWall: (cpu[k] ?? 0) / (wall[k] ?? 1),
        memory: versions[k]?.heap?.memory() ?? null,
        size: versions[k]?.size ?? null,
      };
    }
    series.push(row);
    md.push(`### ${name}${runs > 1 ? `, A/A run ${String(run + 1)}` : ""}`, "");
    md.push(
      "| Version | ms, median | / n0, median (95 % interval) | / TypeScript | CPU / wall | Memory at the end | Bytes raw (gzip) |",
      "| --- | --: | --- | --: | --: | --: | --: |",
    );
    for (const k of names) {
      const r = row[k]?.toN0 ?? { median: Number.NaN, low: Number.NaN, high: Number.NaN };
      const ts = times.typescript
        ? median(ratios(times[k] ?? [], times.typescript)).toFixed(3)
        : "–";
      const v = versions[k];
      md.push(
        `| ${k} | ${median(times[k] ?? []).toFixed(2)} | ${r.median.toFixed(3)} (${r.low.toFixed(3)} to ${r.high.toFixed(3)}) | ${ts} | ${((cpu[k] ?? 0) / (wall[k] ?? 1)).toFixed(2)} | ${v?.heap ? `${String(v.heap.memory() / 1024)} KiB` : "–"} | ${v?.size ? `${String(v.size.raw)} (${String(v.size.gzip)})` : "–"} |`,
      );
    }
    md.push("");
  }
  if (aa) {
    const halves = series.map((s) => s["n0 again"]?.toN0.halfWidth ?? Number.NaN);
    const largest = Math.max(...halves);
    md.push(
      `Smallest detectable effect for ${name} at ${String(rounds)} rounds: ${largest.toFixed(4)}, the largest half-width of three A/A runs; the protocol asks at most 0.025.`,
      "",
    );
    console.log(`${name}: A/A half-widths ${halves.map((h) => h.toFixed(4)).join(", ")}`);
  }
  /** @type {Record<string, unknown>} */ (results.programs)[name] = series;
}

if (!check) {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, aa ? "aa.json" : "results.json"), `${JSON.stringify(results)}\n`);
  writeFileSync(
    join(out, aa ? "AA.md" : "RESULTS.md"),
    `# Small functions inlined, within bounds${aa ? ": the noise first" : ""}\n\nGenerated by \`node scripts/bench-inline.mjs${aa ? " --aa" : ""}\`, for [decision 0064](../../../docs/en/decisions/0064-bounded-inlining.md); every round's raw time is in [${aa ? "aa.json" : "results.json"}](${aa ? "aa.json" : "results.json"}).\n\n${md.join("\n")}`,
  );
}
console.log(md.join("\n"));
