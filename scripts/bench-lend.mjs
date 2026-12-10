// Decision 0069, a value read from a map lent rather than copied: its
// registered measure. Each program of bench/lend built for production
// (`--allocator tlsf`) under l0, l0 again (the A/A control) and, with
// --options, l1a and l2a (`PERAS_PROTO_LEND`, the departure the decision
// records: a lend only when the fallback is itself lent), and its floor
// written by hand (the index and the array, built under l0); then, in Node,
// in one process:
//   1. The same result: every version gives l0's twice on one instance, at
//      two sizes, before any time is taken.
//   2. The time: the versions alternating their order round by round, two
//      calls of warm-up a version each round, the ratio to l0 taken round by
//      round, its median and 95 % interval by scripts/stats.mjs (decision
//      0054, C2); CPU over wall time by process.cpuUsage; memory at the end.
// With --aa, only l0 and l0 again, three runs, each A/A's interval and the
// largest half-width: the smallest detectable effect the protocol asks first.
//
// Usage: node scripts/bench-lend.mjs [--check] [--aa] [--options] [--rounds N] [--only a,b]
//        --check: small sizes, the same results checked under every option,
//        one round, nothing written. --only: the programs named (w3, w3e,
//        w3l, w3le, w4, w5).
// Writes bench/lend/results.json (every round's raw time) and RESULTS.md, or
// aa.json and AA.md with --aa, unless --check.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const root = join(import.meta.dirname, "..");
const bench = join(root, "bench", "lend");
const work = join(root, "target", "bench-lend");
const perasc = join(root, "target", "release", "perasc");
const args = process.argv.slice(2);
const check = args.includes("--check");
const aa = args.includes("--aa");
const options = args.includes("--options") || check;
/** @param {string} name @param {string} fallback */
const arg = (name, fallback) => {
  const at = args.indexOf(name);
  return at >= 0 ? (args[at + 1] ?? fallback) : fallback;
};
const rounds = check ? 1 : Number(arg("--rounds", "21"));
const only = arg("--only", "").split(",").filter(Boolean);
const n = check ? 10_000 : 1_000_000;
const runs = aa && !check ? 3 : 1;
rmSync(work, { recursive: true, force: true });

/** Each program: its name, what it is, its source and its floor. @type {[string, string, string, string][]} */
const programs = [
  ["w3", "W3, 1,000,000 lookups, the value bound to a const", "w3.peras", "w3-floor.peras"],
  ["w3e", "W3e, the value read inside one expression", "w3e.peras", "w3-floor.peras"],
  ["w3l", "W3l, W3 with a literal fallback, bound to a const", "w3l.peras", "w3l-floor.peras"],
  ["w3le", "W3le, W3l read inside one expression", "w3le.peras", "w3l-floor.peras"],
  ["w4", "W4, labels appended, 1,000,000 lines", "w4.peras", "w4-floor.peras"],
  ["w5", "W5, records read, 1,000,000 lookups", "w5.peras", "w5-floor.peras"],
];

/**
 * Builds a program under an option and loads it.
 * @param {string} file
 * @param {string} tag
 * @param {string} option
 * @returns {Promise<{ w: (n: number) => number, memory: () => number, bytes: { raw: number, gzip: number } }>}
 */
async function build(file, tag, option) {
  const name = file.replace(/\.peras$/, "");
  const dir = join(work, `${name}-${tag}`);
  mkdirSync(dir, { recursive: true });
  const r = spawnSync(
    perasc,
    ["build", join(bench, file), "--allocator", "tlsf", "--out", dir, "--color", "never"],
    { encoding: "utf8", env: { ...process.env, PERAS_PROTO_LEND: option } },
  );
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${file} under ${option} does not build:\n${r.stderr}`);
  const js = join(dir, `${name}.js`);
  const text = readFileSync(js, "utf8").replace(
    "export const __perasHeap = {",
    "export const __perasHeap = {\n  memory: () => $runtime.memory.buffer.byteLength,",
  );
  const measured = join(dir, `${name}.measure.mjs`);
  writeFileSync(measured, text);
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(measured).href);
  const m = /** @type {{ w: (n: number) => number, __perasHeap: { memory: () => number } }} */ (
    loaded
  );
  const wasm = readFileSync(join(dir, `${name}.wasm`));
  return {
    w: m.w,
    memory: () => m.__perasHeap.memory(),
    bytes: { raw: wasm.length, gzip: gzipSync(wasm).length },
  };
}

const rustc = spawnSync("rustc", ["--version"], { encoding: "utf8" }).stdout.trim();
const commit = spawnSync("git", ["rev-parse", "--short", "HEAD"], {
  cwd: root,
  encoding: "utf8",
}).stdout.trim();
/** @type {Record<string, unknown>} */
const results = {
  commit,
  machine: `${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores`,
  node: process.version,
  rustc,
  rounds,
  warmup: "two calls a version each round",
  programs: {},
};
const lines = [
  `# ${aa ? "A value read from a map, lent: the A/A first" : "A value read from a map, lent rather than copied"}`,
  "",
  `Generated by \`node scripts/bench-lend.mjs${aa ? " --aa" : ""}\`, for [decision 0069](../../docs/en/decisions/0069-values-lent-from-a-map.md); every round's raw time is in [${aa ? "aa.json" : "results.json"}](${aa ? "aa.json" : "results.json"}).`,
  "",
  `Machine: ${String(results.machine)}; Node ${process.version}; ${rustc}; commit \`${commit}\`; ${String(rounds)} rounds, the order alternating, two calls of warm-up a version each round.`,
];

for (const [key, label, source, floor] of programs) {
  if (only.length > 0 && !only.includes(key)) continue;
  /** @type {[string, Awaited<ReturnType<typeof build>>][]} */
  const versions = [
    ["l0", await build(source, "l0", "l0")],
    ["l0 again", await build(source, "again", "l0")],
  ];
  if (!aa) {
    if (options) {
      versions.push(["l1a", await build(source, "l1a", "l1a")]);
      versions.push(["l2a", await build(source, "l2a", "l2a")]);
    }
    versions.push(["floor", await build(floor, `floor-${key}`, "l0")]);
  }
  const reference = versions[0]?.[1];
  if (reference === undefined) continue;
  for (const size of [1000, n]) {
    const want = reference.w(size);
    for (const [name, v] of versions) {
      const got = [v.w(size), v.w(size)];
      if (got[0] !== want || got[1] !== want) {
        throw new Error(
          `${key}, ${name} gives ${got.join(" then ")} at ${String(size)}, not ${String(want)}`,
        );
      }
    }
  }
  /** @type {Record<string, unknown>[]} */
  const series = [];
  for (let run = 0; run < runs; run++) {
    /** @type {number[][]} */
    const times = versions.map(() => []);
    /** @type {number[][]} */
    const loads = versions.map(() => []);
    for (let round = 0; round < rounds; round++) {
      const order = versions.map((_, i) => i);
      if (round % 2 === 1) order.reverse();
      for (const i of order) {
        const v = versions[i]?.[1];
        if (v === undefined) continue;
        v.w(n);
        v.w(n);
        const cpu = process.cpuUsage();
        const start = performance.now();
        v.w(n);
        const wall = performance.now() - start;
        const used = process.cpuUsage(cpu);
        times[i]?.push(wall);
        loads[i]?.push((used.user + used.system) / 1000 / wall);
      }
    }
    series.push({ times: Object.fromEntries(versions.map(([name], i) => [name, times[i]])) });
    const base = times[0] ?? [];
    lines.push(
      "",
      `### ${label}${runs > 1 ? `, A/A run ${String(run + 1)}` : ""}`,
      "",
      "| Version | ms, median | / l0, median (95 % interval) | CPU / wall | Memory at the end | Bytes raw (gzip) |",
      "| --- | --: | --- | --: | --: | --: |",
    );
    versions.forEach(([name, v], i) => {
      const t = times[i] ?? [];
      const b = bootstrapMedian(ratios(t, base));
      lines.push(
        `| ${name} | ${median(t).toFixed(2)} | ${b.median.toFixed(3)} (${b.low.toFixed(3)} to ${b.high.toFixed(3)}) | ${median(loads[i] ?? []).toFixed(2)} | ${String(v.memory() / 1024)} KiB | ${String(v.bytes.raw)} (${String(v.bytes.gzip)}) |`,
      );
    });
  }
  if (aa) {
    const widths = series.map((s) => {
      const t = /** @type {Record<string, number[]>} */ (s.times);
      return bootstrapMedian(ratios(t["l0 again"] ?? [], t.l0 ?? [])).halfWidth;
    });
    lines.push(
      "",
      `Smallest detectable effect for ${key} at ${String(rounds)} rounds: ${Math.max(...widths).toFixed(4)}, the largest half-width of three A/A runs; the protocol asks at most 0.10.`,
    );
  }
  /** @type {Record<string, unknown>} */ (results.programs)[key] = { label, series };
}

console.log(lines.join("\n"));
if (!check) {
  writeFileSync(
    join(bench, aa ? "aa.json" : "results.json"),
    `${JSON.stringify(results, null, 2)}\n`,
  );
  writeFileSync(join(bench, aa ? "AA.md" : "RESULTS.md"), `${lines.join("\n")}\n`);
}
