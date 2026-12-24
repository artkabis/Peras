// Decision 0067: JSON in owned modules, the floors of j1h and j1w on W1 and
// W3 (the departure of 2026-12-09). Every owned module is built for
// production (`--allocator tlsf`, finding M029); the floor of j1w is Rust's
// serde_json built for wasm32 with `--release` (bench/json/floor-j1w).
//
// Versions, each called with the text as the page receives it:
// - reference: `JSON.parse`, then each field checked by hand (decision
//   0038's reference);
// - j0: `JSON.parse`, then the object passed to the owned module's exported
//   fn, which copies it in by shape, as a user reads JSON today;
// - j0 A/A: j0 again, a second instance of the same module, timed in the
//   same rounds (finding M042);
// - j1h floor: the text crosses into its own instance of the module
//   (`take`), the same UTF-8 bytes are decoded back with `TextDecoder`, then
//   `JSON.parse`, the fields checked by hand as the reference does, and j0's
//   fn: the least a derived `T.fromJson` on the host's parser costs;
// - j1w floor: the text's UTF-8 bytes written into the module's memory, read
//   there by serde_json into T's layout, the answer read back: the least a
//   reader in WebAssembly costs (its layout is Rust's, finding M046).
//
// W1: P2's 100,000 records read, one field summed. W3: P1's settings read
// 100,000 times. Rounds alternate the order; each version's ratio to j0
// round by round, its median and 95 % interval (bootstrap, scripts/stats.mjs).
// The run is made `--runs` times (three by default): the A/A's margin is
// the largest distance of its interval from 1 over the runs, and a floor
// passes at most 1.02 of j0, widened by that margin.
//
// Usage: node scripts/bench-json-owned.mjs [--check | --preview] [--rounds N] [--runs N]
//        --check: one round, one run, workloads a hundredth, results
//        checked, nothing written. --preview: the whole workloads, the
//        rounds and runs given, nothing written: a look before a long run.
// Writes bench/json/OWNED.md and bench/json/owned-rounds.json, unless --check.
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { TextDecoder, TextEncoder } from "node:util";
import { gzipSync } from "node:zlib";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const check = process.argv.includes("--check");
/** @param {string} flag @param {number} fallback */
const arg = (flag, fallback) => {
  const at = process.argv.indexOf(flag);
  return at > 0 ? Number(process.argv[at + 1]) : fallback;
};
const ROUNDS = check ? 1 : arg("--rounds", 21);
const RUNS = check ? 1 : arg("--runs", 3);
const BOUND = 1.02;
const root = join(import.meta.dirname, "..");
const work = join(root, "target", "bench-json-owned");
const perasc = join(root, "target", "release", "perasc");
const floorDir = join(root, "bench", "json", "floor-j1w");
const floorTarget = join(root, "target", "floor-j1w");
const scale = check ? 0.01 : 1;

rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

/**
 * Runs a program, its failure named with its path and its output.
 * @param {string} program @param {string[]} args @param {Record<string, string>} [env]
 */
function run(program, args, env) {
  const r = spawnSync(program, args, {
    encoding: "utf8",
    env: { ...process.env, ...env },
    cwd: root,
  });
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${program} ${args.join(" ")}\n${r.stdout}${r.stderr}`);
  return r.stdout;
}

/** @typedef {Record<string, ((...args: unknown[]) => unknown) | undefined>} Loaded */
/**
 * The floor's exports.
 * @typedef {{ alloc: (room: number) => number,
 *   total: (at: number, len: number, room: number) => number,
 *   describe: (at: number, len: number, room: number) => number,
 *   out_ptr: () => number, memory: { buffer: ArrayBuffer } }} Floor
 */
// WebAssembly is Node's global; the scripts' types do not declare it.
/** @type {unknown} */
const wasmGlobal = Reflect.get(globalThis, "WebAssembly");
const wasmApi =
  /** @type {{ Module: new (bytes: Uint8Array) => object, Instance: new (m: object) => { exports: object } }} */ (
    wasmGlobal
  );

/**
 * Builds an owned program for production, its glue opened to read the
 * module's memory as bench-strings.mjs does; `env` names a prototype.
 * @param {string} program @param {Record<string, string>} [env]
 */
function builtOwned(program, env) {
  const dir = join(work, program);
  mkdirSync(dir, { recursive: true });
  run(
    perasc,
    [
      "build",
      join(root, "bench", "json", "owned", `${program}.peras`),
      "--allocator",
      "tlsf",
      "--out",
      dir,
      "--color",
      "never",
    ],
    env,
  );
  const glue = readFileSync(join(dir, `${program}.js`), "utf8");
  const wasm = readFileSync(join(dir, `${program}.wasm`));
  const measured = glue.replace(
    "export const __perasHeap = {",
    "export const __perasHeap = {\n  memory: () => $runtime.memory.buffer.byteLength,",
  );
  if (measured === glue) throw new Error(`${program}: no __perasHeap in the glue`);
  const opened = join(dir, `${program}.open.mjs`);
  writeFileSync(opened, measured);
  const shipped = Buffer.concat([Buffer.from(glue), wasm]);
  return {
    url: pathToFileURL(opened).href,
    bytes: { raw: shipped.length, gzip: gzipSync(glue).length + gzipSync(wasm).length },
  };
}

/** An instance of its own of an owned module. @param {string} url @param {string} as */
async function instance(url, as) {
  /** @type {unknown} */
  const m = await import(`${url}?${as}`);
  return /** @type {Loaded} */ (m);
}

/** The floor of j1w, built and instantiated. */
function builtFloor() {
  run(
    "cargo",
    [
      "build",
      "--release",
      "--offline",
      "--target",
      "wasm32-unknown-unknown",
      "--manifest-path",
      join(floorDir, "Cargo.toml"),
    ],
    { CARGO_TARGET_DIR: floorTarget },
  );
  const wasm = readFileSync(
    join(floorTarget, "wasm32-unknown-unknown", "release", "floor_j1w.wasm"),
  );
  const exports = /** @type {Floor} */ (new wasmApi.Instance(new wasmApi.Module(wasm)).exports);
  return { exports, bytes: { raw: wasm.length, gzip: gzipSync(wasm).length } };
}

// The references of decision 0038, written by hand: JSON.parse, then each
// field checked. `checked*` give the object j1h's floor passes on.
/** @param {unknown} v */
const int = (v) =>
  typeof v === "number" && Number.isInteger(v) && v >= -2147483648 && v <= 2147483647;
/** @param {unknown} parsed @returns {{ items: { price: number }[] } | null} */
function checkedRecords(parsed) {
  const doc = /** @type {{ items?: { price?: unknown }[] }} */ (parsed);
  if (!Array.isArray(doc.items)) return null;
  for (const item of doc.items) if (typeof item.price !== "number") return null;
  return /** @type {{ items: { price: number }[] }} */ (doc);
}
/** @param {unknown} parsed @returns {string | Record<string, unknown>} */
function checkedSettings(parsed) {
  const s = /** @type {Record<string, unknown>} */ (parsed);
  if (typeof s.title !== "string") return "invalid: title";
  if (!int(s.retries)) return "invalid: retries";
  if (s.theme !== "Light" && s.theme !== "Dark") return "invalid: theme";
  if (!Array.isArray(s.servers)) return "invalid: servers";
  for (const sv of /** @type {Record<string, unknown>[]} */ (s.servers))
    if (typeof sv.host !== "string" || !int(sv.port)) return "invalid: servers";
  if (s.proxy !== null && s.proxy !== undefined && typeof s.proxy !== "string")
    return "invalid: proxy";
  return s;
}

const n = Math.round(100_000 * scale);
const recordsText = JSON.stringify({
  items: Array.from({ length: n }, (_, i) => ({
    id: i,
    name: `item ${String(i)}`,
    price: (i % 1000) * 0.5,
    tags: ["a", "b", "c"].slice(0, (i % 3) + 1),
  })),
});
const settingsText = JSON.stringify({
  title: "Pond",
  retries: 3,
  theme: "Dark",
  servers: [
    { host: "a.example", port: 80 },
    { host: "b.example", port: 81 },
  ],
  proxy: null,
});
const reads = Math.round(100_000 * scale);
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const recordsBytes = encoder.encode(recordsText);
const settingsBytes = encoder.encode(settingsText);

const p2 = builtOwned("p2");
const p1 = builtOwned("p1");
// Decision 0067's prototype: the module reads the text itself.
// j1w is the compiler's own since decision 0067 landed (2026-12-21).
const j1w = {};
const p2w = builtOwned("p2-j1w", j1w);
const p1w = builtOwned("p1-j1w", j1w);
const floor = builtFloor();
const fx = floor.exports;
/** The text written into the floor's memory, as the glue writes a string. @param {string} text */
function into(text) {
  const room = text.length * 3;
  const at = fx.alloc(room);
  const { written } = encoder.encodeInto(text, new Uint8Array(fx.memory.buffer, at, room));
  return [at, written, room];
}

/**
 * @typedef {{ name: string, call: () => unknown, bytes?: { raw: number, gzip: number },
 *   memory?: () => number }} Version
 * @typedef {{ key: string, label: string, versions: Version[] }} Workload
 */

/** @returns {Promise<Workload[]>} */
async function workloads() {
  const [w1j0, w1aa, w1h] = await Promise.all(
    ["j0", "aa", "j1h"].map((as) => instance(p2.url, `w1-${as}`)),
  );
  const [w3j0, w3aa, w3h] = await Promise.all(
    ["j0", "aa", "j1h"].map((as) => instance(p1.url, `w3-${as}`)),
  );
  const [w1w, w3w] = await Promise.all([instance(p2w.url, "w1-j1w"), instance(p1w.url, "w3-j1w")]);
  if ([w1j0, w1aa, w1h, w3j0, w3aa, w3h, w1w, w3w].some((m) => m === undefined))
    throw new Error("an instance is missing");
  const m1 = /** @type {Loaded[]} */ ([w1j0, w1aa, w1h]);
  const m3 = /** @type {Loaded[]} */ ([w3j0, w3aa, w3h]);
  /** @param {Loaded} m */
  const mem = (m) => () => {
    const heap = /** @type {{ memory?: () => number } | undefined} */ (
      /** @type {unknown} */ (m.__perasHeap)
    );
    return heap?.memory?.() ?? Number.NaN;
  };
  const j1wMemory = () => fx.memory.buffer.byteLength;
  return [
    {
      key: "W1",
      label: `W1, ${String(n)} records read, one field summed`,
      versions: [
        {
          name: "reference",
          call: () => {
            const doc = checkedRecords(JSON.parse(recordsText));
            if (doc === null) return -1;
            let sum = 0;
            for (const item of doc.items) sum += item.price;
            return sum;
          },
        },
        {
          name: "j0",
          call: () => m1[0]?.total?.(JSON.parse(recordsText)),
          bytes: p2.bytes,
          memory: mem(/** @type {Loaded} */ (m1[0])),
        },
        {
          name: "j0 A/A",
          call: () => m1[1]?.total?.(JSON.parse(recordsText)),
          bytes: p2.bytes,
          memory: mem(/** @type {Loaded} */ (m1[1])),
        },
        {
          name: "j1h floor",
          call: () => {
            m1[2]?.take?.(recordsText);
            const doc = checkedRecords(JSON.parse(decoder.decode(recordsBytes)));
            return doc === null ? -1 : m1[2]?.total?.(doc);
          },
          bytes: p2.bytes,
          memory: mem(/** @type {Loaded} */ (m1[2])),
        },
        {
          name: "j1w floor",
          call: () => {
            const [at, len, room] = into(recordsText);
            return fx.total(at, len, room);
          },
          bytes: floor.bytes,
          memory: j1wMemory,
        },
        {
          name: "j1w",
          call: () => w1w.total?.(recordsText),
          bytes: p2w.bytes,
          memory: mem(/** @type {Loaded} */ (w1w)),
        },
      ],
    },
    {
      key: "W3",
      label: `W3, the settings of P1 read ${String(reads)} times`,
      versions: [
        {
          name: "reference",
          call: () => {
            let last = "";
            for (let i = 0; i < reads; i++) last = describeRef(settingsText);
            return last;
          },
        },
        ...[0, 1].map((k) => ({
          name: k === 0 ? "j0" : "j0 A/A",
          call: () => {
            let last = "";
            for (let i = 0; i < reads; i++)
              last = String(m3[k]?.describe?.(JSON.parse(settingsText)));
            return last;
          },
          bytes: p1.bytes,
          memory: mem(/** @type {Loaded} */ (m3[k])),
        })),
        {
          name: "j1h floor",
          call: () => {
            let last = "";
            for (let i = 0; i < reads; i++) {
              m3[2]?.take?.(settingsText);
              const s = checkedSettings(JSON.parse(decoder.decode(settingsBytes)));
              last = typeof s === "string" ? s : String(m3[2]?.describe?.(s));
            }
            return last;
          },
          bytes: p1.bytes,
          memory: mem(/** @type {Loaded} */ (m3[2])),
        },
        {
          name: "j1w floor",
          call: () => {
            let last = "";
            for (let i = 0; i < reads; i++) {
              const [at, len, room] = into(settingsText);
              const got = fx.describe(at, len, room);
              last = decoder.decode(new Uint8Array(fx.memory.buffer, fx.out_ptr(), got));
            }
            return last;
          },
          bytes: floor.bytes,
          memory: j1wMemory,
        },
        {
          name: "j1w",
          call: () => {
            let last = "";
            for (let i = 0; i < reads; i++) last = String(w3w.describe?.(settingsText));
            return last;
          },
          bytes: p1w.bytes,
          memory: mem(/** @type {Loaded} */ (w3w)),
        },
      ],
    },
  ];
}

/** P1 by the reference. @param {string} text */
function describeRef(text) {
  try {
    const s = checkedSettings(JSON.parse(text));
    if (typeof s === "string") return s;
    const servers = /** @type {unknown[]} */ (s.servers);
    return `${String(s.title)}: ${String(servers.length)} servers, ${String(s.retries)} retries`;
  } catch (e) {
    return `invalid: ${String(e)}`;
  }
}

const loads = await workloads();
// Correctness: every version gives the reference's answer.
for (const { label, versions } of loads) {
  const want = String(versions[0]?.call());
  for (const v of versions) {
    const got = String(v.call());
    if (got !== want) throw new Error(`${label}, ${v.name}: ${got}, not ${want}`);
  }
  console.log(`${label}: every version gives ${want}`);
}

/** @type {Record<string, Record<string, { times: number[], cpu: number, wall: number }[]>>} */
const raw = {};
for (let runIndex = 0; runIndex < RUNS; runIndex++) {
  for (const { key, versions } of loads) {
    const times = versions.map(() => /** @type {number[]} */ ([]));
    const cpu = versions.map(() => 0);
    const wall = versions.map(() => 0);
    // Warm-up: one call of each, untimed.
    for (const v of versions) v.call();
    for (let round = 0; round < ROUNDS; round++) {
      const order = versions.map((_, i) => i);
      if ((round + runIndex) % 2 === 1) order.reverse();
      for (const i of order) {
        const c0 = process.cpuUsage();
        const t0 = performance.now();
        versions[i]?.call();
        const t = performance.now() - t0;
        const c = process.cpuUsage(c0);
        times[i]?.push(t);
        wall[i] = (wall[i] ?? 0) + t;
        cpu[i] = (cpu[i] ?? 0) + (c.user + c.system) / 1000;
      }
    }
    const byVersion = (raw[key] ??= {});
    versions.forEach((v, i) => {
      (byVersion[v.name] ??= []).push({
        times: times[i] ?? [],
        cpu: cpu[i] ?? 0,
        wall: wall[i] ?? 0,
      });
    });
  }
}

const out = [
  `Machine: ${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores; Node ${process.version}; ${String(RUNS)} runs of ${String(ROUNDS)} rounds, the order alternating, one call of each version untimed before each run; owned modules built for production, the floor of j1w built with \`--release\`.`,
  "",
];
/** @type {Record<string, string>} */
const verdicts = {};
for (const { key, label, versions } of loads) {
  const byVersion = raw[key] ?? {};
  const j0 = byVersion.j0 ?? [];
  /** @param {string} name @param {number} r */
  const interval = (name, r) =>
    bootstrapMedian(ratios(byVersion[name]?.[r]?.times ?? [], j0[r]?.times ?? []));
  let margin = 0;
  for (let r = 0; r < RUNS; r++) {
    const aa = interval("j0 A/A", r);
    margin = Math.max(margin, Math.abs(aa.high - 1), Math.abs(aa.low - 1));
  }
  const bound = BOUND + margin;
  out.push(
    `### ${label}`,
    "",
    `The A/A's margin: ${margin.toFixed(3)}; a floor passes at most ${bound.toFixed(3)} of j0.`,
    "",
    "| Version | Median, run 1 | / j0, median [95 %], each run | CPU / wall | Bytes (gzip) | Memory at the end |",
    "| --- | ---: | --- | ---: | ---: | ---: |",
  );
  for (const v of versions) {
    const runs = byVersion[v.name] ?? [];
    const each = runs
      .map((_, r) => {
        const b = interval(v.name, r);
        return `${b.median.toFixed(3)} [${b.low.toFixed(3)}, ${b.high.toFixed(3)}]`;
      })
      .join("; ");
    const cpu = runs.reduce((s, x) => s + x.cpu, 0);
    const wall = runs.reduce((s, x) => s + x.wall, 0);
    const size = v.bytes === undefined ? "" : `${String(v.bytes.raw)} (${String(v.bytes.gzip)})`;
    const memory = v.memory === undefined ? "" : `${String(v.memory() / 1024)} KiB`;
    out.push(
      `| ${v.name} | ${median(runs[0]?.times ?? []).toFixed(2)} ms | ${each} | ${(cpu / wall).toFixed(2)} | ${size} | ${memory} |`,
    );
    if (v.name.endsWith("floor")) {
      const meds = runs.map((_, r) => interval(v.name, r).median);
      const pass = meds.every((m) => m <= bound);
      const fail = meds.every((m) => m > bound);
      verdicts[`${key} ${v.name}`] = pass ? "passes" : fail ? "fails" : "not shown";
    }
  }
  out.push("");
}
out.push("### Verdicts", "", "| Floor | Verdict |", "| --- | --- |");
for (const [k, v] of Object.entries(verdicts)) out.push(`| ${k} | ${v} |`);
out.push("");

console.log(out.join("\n"));
if (!check && !process.argv.includes("--preview")) {
  writeFileSync(
    join(root, "bench", "json", "OWNED.md"),
    `# JSON in owned modules: the floors of j1h and j1w\n\nGenerated by \`node scripts/bench-json-owned.mjs\`, for [decision 0067](../../docs/en/decisions/0067-json-in-owned-modules.md); the raw rounds are in [owned-rounds.json](owned-rounds.json).\n\n${out.join("\n")}`,
  );
  writeFileSync(
    join(root, "bench", "json", "owned-rounds.json"),
    `${JSON.stringify({ machine: cpus()[0]?.model, node: process.version, rounds: ROUNDS, runs: RUNS, raw }, null, 1)}\n`,
  );
}
