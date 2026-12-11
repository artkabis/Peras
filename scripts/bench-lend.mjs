// Decision 0069, a value read from a map lent rather than copied: its
// registered measure. Each program of bench/lend built for production
// (`--allocator tlsf`) by today's compiler, which lends since l2a landed, as
// "l0", the same again (the A/A control) and its floor written by hand (the
// index and the array); then, in Node, in one process. The options l1a and
// l2a were built by `--options` and `PERAS_PROTO_LEND`, removed when l2a
// landed (in git at `abe0722`, their figures in RESULTS-options.md):
//   1. The same result: every version gives l0's twice on one instance, at
//      two sizes, before any time is taken.
//   2. The time: the versions alternating their order round by round, two
//      calls of warm-up a version each round, the ratio to l0 taken round by
//      round, its median and 95 % interval by scripts/stats.mjs (decision
//      0054, C2); CPU over wall time by process.cpuUsage; memory at the end.
// With --aa, only l0 and l0 again, three runs, each A/A's interval and the
// largest half-width: the smallest detectable effect the protocol asks first.
//
// With --set short, the same measure for decision 0070, short strings held
// without a block of the heap: the programs and floors of bench/short, its
// files written there.
//
// Usage: node scripts/bench-lend.mjs [--check] [--aa] [--rounds N] [--only a,b]
//        [--browser chromium] [--tag name] [--set lend|short]
//        --check: small sizes, the same results checked, one round, nothing
//        written. --only: the programs named (w3, w3e,
//        w3l, w3le, w4, w5).
//        --browser chromium: timed in Chromium (PERAS_CHROMIUM), a second
//        engine; CPU is not read there. --tag: the files written are
//        RESULTS-<tag>.md and the rest, beside the floors'.
// Writes bench/lend/results.json (every round's raw time) and RESULTS.md, or
// aa.json and AA.md with --aa, unless --check.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { createServer } from "node:http";
import { extname, join, relative } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const root = join(import.meta.dirname, "..");
const argv = process.argv.slice(2);
const at = argv.indexOf("--set");
const set = at >= 0 ? (argv[at + 1] ?? "lend") : "lend";
if (set !== "lend" && set !== "short") throw new Error("--set: lend or short");
const bench = join(root, "bench", set);
const work = join(root, "target", `bench-${set}`);
const perasc = join(root, "target", "release", "perasc");
const args = process.argv.slice(2);
const check = args.includes("--check");
const aa = args.includes("--aa");
/** @param {string} name @param {string} fallback */
const arg = (name, fallback) => {
  const at = args.indexOf(name);
  return at >= 0 ? (args[at + 1] ?? fallback) : fallback;
};
const rounds = check ? 1 : Number(arg("--rounds", "21"));
const only = arg("--only", "").split(",").filter(Boolean);
const browser = arg("--browser", "");
if (browser !== "" && browser !== "chromium") throw new Error("--browser: chromium only");
// A measure's own files beside the floors': RESULTS-<tag>.md and the rest.
const tag = arg("--tag", "");
const suffix = tag === "" ? "" : `-${tag}`;
const n = check ? 10_000 : 1_000_000;
const runs = aa && !check ? 3 : 1;
rmSync(work, { recursive: true, force: true });

/** Each program: its name, what it is, its source and its floor. @type {[string, string, string, string][]} */
const lend = [
  ["w3", "W3, 1,000,000 lookups, the value bound to a const", "w3.peras", "w3-floor.peras"],
  ["w3e", "W3e, the value read inside one expression", "w3e.peras", "w3-floor.peras"],
  ["w3l", "W3l, W3 with a literal fallback, bound to a const", "w3l.peras", "w3l-floor.peras"],
  ["w3le", "W3le, W3l read inside one expression", "w3le.peras", "w3l-floor.peras"],
  ["w4", "W4, labels appended, 1,000,000 lines", "w4.peras", "w4-floor.peras"],
  ["w5", "W5, records read, 1,000,000 lookups", "w5.peras", "w5-floor.peras"],
];
/** Decision 0070's: the floors hold short strings in a word. @type {[string, string, string, string][]} */
const short = [
  ["w2", "W2, 1,000,000 rows, each a short string made", "w2.peras", "w2-floor.peras"],
  ["w3", "W3, 1,000,000 short names read from a map", "w3.peras", "w3-floor.peras"],
];
const programs = set === "lend" ? lend : short;
const decision =
  set === "lend"
    ? { id: "0069", file: "0069-values-lent-from-a-map.md", title: "A value read from a map, lent" }
    : {
        id: "0070",
        file: "0070-short-strings-without-a-block.md",
        title: "Short strings without a block",
      };

/** @typedef {{ file: string, w: (n: number) => number, memory: () => number, bytes: { raw: number, gzip: number } }} Built */

/**
 * The rounds of one run, in Node or, as its source, in the page: the
 * versions alternating their order round by round, two calls of warm-up a
 * version each round, the wall time of the third and, when `cpu` reads it,
 * the CPU used over it.
 * @param {((n: number) => number)[]} ws
 * @param {number} rounds
 * @param {number} size
 * @param {(() => number) | null} cpu
 * @returns {{ times: number[][], loads: (number | null)[][] }}
 */
function timeVersions(ws, rounds, size, cpu) {
  /** @type {number[][]} */
  const times = ws.map(() => []);
  /** @type {(number | null)[][]} */
  const loads = ws.map(() => []);
  for (let round = 0; round < rounds; round++) {
    const order = ws.map((_, i) => i);
    if (round % 2 === 1) order.reverse();
    for (const i of order) {
      const w = ws[i];
      if (w === undefined) continue;
      w(size);
      w(size);
      const used = cpu === null ? 0 : cpu();
      const start = performance.now();
      w(size);
      const wall = performance.now() - start;
      times[i]?.push(wall);
      loads[i]?.push(cpu === null ? null : (cpu() - used) / wall);
    }
  }
  return { times, loads };
}

/**
 * The page's bench, reached by name inside a function given to `evaluate`,
 * which runs in the page; here for its type alone.
 * @returns {{ check(k: string, names: string[], size: number): number[][], time(k: string, names: string[], rounds: number, size: number): { times: number[][], loads: (number | null)[][] }, memory(k: string, name: string): number }}
 */
function pageBench() {
  /** @type {unknown} */
  const bench = Reflect.get(globalThis, "bench");
  return /** @type {never} */ (bench);
}

/**
 * Chromium, a page served from the work folder, which imports every
 * version of every program and times them there with `timeVersions`.
 * @param {[string, string, [string, Built][]][]} plan
 */
async function openPage(plan) {
  const urls = Object.fromEntries(
    plan.map(([key, , versions]) => [
      key,
      Object.fromEntries(versions.map(([name, v]) => [name, `/${relative(work, v.file)}`])),
    ]),
  );
  writeFileSync(
    join(work, "page.html"),
    `<!doctype html><meta charset="utf-8"><script type="module">
const urls = ${JSON.stringify(urls)};
const mods = {};
for (const [key, versions] of Object.entries(urls)) {
  mods[key] = {};
  for (const [name, url] of Object.entries(versions)) mods[key][name] = await import(url);
}
${timeVersions.toString()}
globalThis.bench = {
  check: (k, names, size) => names.map((n) => [mods[k][n].w(size), mods[k][n].w(size)]),
  time: (k, names, rounds, size) => timeVersions(names.map((n) => mods[k][n].w), rounds, size, null),
  memory: (k, n) => mods[k][n].__perasHeap?.memory() ?? 0,
};
globalThis.pageBench = () => globalThis.bench;
</script>`,
  );
  const types = {
    ".html": "text/html",
    ".mjs": "text/javascript",
    ".js": "text/javascript",
    ".wasm": "application/wasm",
  };
  const server = createServer((request, response) => {
    const path = join(work, decodeURIComponent(new URL(request.url ?? "/", "http://x").pathname));
    try {
      if (relative(work, path).startsWith("..")) throw new Error("outside");
      const body = readFileSync(path);
      // Isolated, so that performance.now() is not coarsened to 0.1 ms.
      response.writeHead(200, {
        "cross-origin-opener-policy": "same-origin",
        "cross-origin-embedder-policy": "require-corp",
        "content-type": /** @type {Record<string, string>} */ (types)[extname(path)] ?? "",
      });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((done) => {
    server.listen(0, "127.0.0.1", () => {
      done(null);
    });
  });
  const address = server.address();
  const port = typeof address === "object" && address !== null ? address.port : 0;
  const executablePath = process.env.PERAS_CHROMIUM;
  const handle = await chromium.launch(executablePath === undefined ? {} : { executablePath });
  const page = await (await handle.newContext()).newPage();
  /** @type {string[]} */
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${String(port)}/page.html`);
  await page.waitForFunction(() => "bench" in globalThis || null, null, { timeout: 120_000 });
  if (errors.length > 0) throw new Error(`the page: ${errors.join("; ")}`);
  if (!(await page.evaluate(() => Boolean(Reflect.get(globalThis, "crossOriginIsolated")))))
    throw new Error("the page is not isolated: its clock is coarsened");
  return {
    page,
    version: handle.version(),
    close: async () => {
      await handle.close();
      server.close();
    },
  };
}

/**
 * Builds a program and loads it.
 * @param {string} file
 * @param {string} tag
 * @returns {Promise<Built>}
 */
async function build(file, tag) {
  const name = file.replace(/\.peras$/, "");
  const dir = join(work, `${name}-${tag}`);
  mkdirSync(dir, { recursive: true });
  const r = spawnSync(
    perasc,
    ["build", join(bench, file), "--allocator", "tlsf", "--out", dir, "--color", "never"],
    { encoding: "utf8" },
  );
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${file} does not build:\n${r.stderr}`);
  const js = join(dir, `${name}.js`);
  const text = readFileSync(js, "utf8").replace(
    "export const __perasHeap = {",
    "export const __perasHeap = {\n  memory: () => $runtime.memory.buffer.byteLength,",
  );
  const measured = join(dir, `${name}.measure.mjs`);
  writeFileSync(measured, text);
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(measured).href);
  // A module with no heap, a floor that allocates nothing, has no memory to read: 0.
  const m = /** @type {{ w: (n: number) => number, __perasHeap?: { memory: () => number } }} */ (
    loaded
  );
  const wasm = readFileSync(join(dir, `${name}.wasm`));
  return {
    file: measured,
    w: m.w,
    memory: () => m.__perasHeap?.memory() ?? 0,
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
  `# ${decision.title}${aa ? ": the A/A first" : ", the measure"}`,
  "",
  `Generated by \`${["node scripts/bench-lend.mjs", ...args].join(" ")}\`, for [decision ${decision.id}](../../docs/en/decisions/${decision.file}); every round's raw time is in [${aa ? "aa" : "results"}${suffix}.json](${aa ? "aa" : "results"}${suffix}.json).`,
  "",
  `Machine: ${String(results.machine)}; Node ${process.version}; ${rustc}; commit \`${commit}\`; ${String(rounds)} rounds, the order alternating, two calls of warm-up a version each round.`,
];

/** Each program's versions, built before any time is taken. */
/** @type {[string, string, [string, Built][]][]} */
const plan = [];
for (const [key, label, source, floor] of programs) {
  if (only.length > 0 && !only.includes(key)) continue;
  /** @type {[string, Built][]} */
  const versions = [
    ["l0", await build(source, "l0")],
    ["l0 again", await build(source, "again")],
  ];
  if (!aa) versions.push(["floor", await build(floor, `floor-${key}`)]);
  plan.push([key, label, versions]);
}

const inPage = browser === "" ? null : await openPage(plan);
results.engine = inPage === null ? `Node ${process.version}` : `Chromium ${inPage.version}`;
lines.push(`Timed in ${String(results.engine)}.`);

for (const [key, label, versions] of plan) {
  const names = versions.map(([name]) => name);
  for (const size of [1000, n]) {
    const got =
      inPage === null
        ? versions.map(([, v]) => [v.w(size), v.w(size)])
        : await inPage.page.evaluate(
            ([k, ns, z]) => pageBench().check(k, ns, z),
            [key, names, size],
          );
    const want = got[0]?.[0];
    got.forEach((pair, i) => {
      if (pair[0] !== want || pair[1] !== want) {
        throw new Error(
          `${key}, ${String(names[i])} gives ${pair.join(" then ")} at ${String(size)}, not ${String(want)}`,
        );
      }
    });
  }
  /** @type {Record<string, unknown>[]} */
  const series = [];
  for (let run = 0; run < runs; run++) {
    const { times, loads } =
      inPage === null
        ? timeVersions(
            versions.map(([, v]) => v.w),
            rounds,
            n,
            () => {
              const c = process.cpuUsage();
              return (c.user + c.system) / 1000;
            },
          )
        : await inPage.page.evaluate(
            ([k, ns, r, z]) => pageBench().time(k, ns, r, z),
            [key, names, rounds, n],
          );
    series.push({ times: Object.fromEntries(names.map((name, i) => [name, times[i]])) });
    const base = times[0] ?? [];
    lines.push(
      "",
      `### ${label}${runs > 1 ? `, A/A run ${String(run + 1)}` : ""}`,
      "",
      "| Version | ms, median | / l0, median (95 % interval) | CPU / wall | Memory at the end | Bytes raw (gzip) |",
      "| --- | --: | --- | --: | --: | --: |",
    );
    for (const [i, [name, v]] of versions.entries()) {
      const t = times[i] ?? [];
      const b = bootstrapMedian(ratios(t, base));
      const load = (loads[i] ?? []).filter((x) => x !== null);
      const memory =
        inPage === null
          ? v.memory()
          : await inPage.page.evaluate(([k, nm]) => pageBench().memory(k, nm), [key, name]);
      lines.push(
        `| ${name} | ${median(t).toFixed(2)} | ${b.median.toFixed(3)} (${b.low.toFixed(3)} to ${b.high.toFixed(3)}) | ${load.length > 0 ? median(load).toFixed(2) : "not read"} | ${String(memory / 1024)} KiB | ${String(v.bytes.raw)} (${String(v.bytes.gzip)}) |`,
      );
    }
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
await inPage?.close();

console.log(lines.join("\n"));
if (!check) {
  writeFileSync(
    join(bench, `${aa ? "aa" : "results"}${suffix}.json`),
    `${JSON.stringify(results, null, 2)}\n`,
  );
  writeFileSync(join(bench, `${aa ? "AA" : "RESULTS"}${suffix}.md`), `${lines.join("\n")}\n`);
}
