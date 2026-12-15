// Decision 0074, `padStart` on strings: its registered measure. Each program
// of bench/pad built for production (`--allocator tlsf`) by today's compiler,
// as "p0" (what a user writes without `padStart`), the same again (the A/A
// control), its version with `padStart` built as the compiler builds it since
// the decision landed (p3; the other options are removed, their figures kept
// in the decision and their code in git), and its floor written by hand with the
// layout an option would produce (p3i's for W1, p3s's for W2; W3 has none);
// with --floors, p0, p0 again and the floors alone, as they were measured
// first. Before any time, the prototype's fixture
// (crates/perasc-driver/tests/fixtures/pad.peras) is built under each option:
// its cases and 100,000 random cases of ASCII give their text on the debug
// allocator with no block left alive, and its ASCII cases in a managed
// module. Then, in Node, in one process:
//   1. The same result: every version gives p0's twice on one instance, at
//      two sizes, and its `text` p0's; W1's text is also the TypeScript's
//      (w1.ts). W2's is not: its "·" column is padded by bytes in an owned
//      module and by UTF-16 units in TypeScript, so only its ASCII is
//      compared there, the decision's reference cases saying how they differ.
//   2. The time: the versions alternating their order round by round, two
//      calls of warm-up a version each round, the ratio to p0 taken round by
//      round, its median and 95 % interval by scripts/stats.mjs (decision
//      0054, C2); CPU over wall time by process.cpuUsage; memory at the end.
// With --aa, only p0 and p0 again, three runs, each A/A's interval and the
// largest half-width: the smallest detectable effect the protocol asks first.
//
// Usage: node scripts/bench-pad.mjs [--check] [--aa] [--floors] [--rounds N]
//        [--only w1,w2,w3] [--browser chromium] [--tag name]
//        --check: small sizes, the same results checked, one round, nothing
//        written. --browser chromium: timed in Chromium (PERAS_CHROMIUM), a
//        second engine; CPU is not read there. --tag: the files written are
//        RESULTS-<tag>.md and the rest.
// Writes bench/pad/results.json (every round's raw time) and RESULTS.md, or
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
import * as prettier from "prettier";
import ts from "typescript";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const root = join(import.meta.dirname, "..");
const bench = join(root, "bench", "pad");
const work = join(root, "target", "bench-pad");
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
const runs = aa && !check ? 3 : 1;
rmSync(work, { recursive: true, force: true });

/** Each program: its name, what it is, its source, its floor, its size and whether its text is the TypeScript's. @type {[string, string, string, string, number, boolean][]} */
const programs = [
  ["w1", "W1, dates, 1,000,000 lines padded twice", "w1", "w1-floor", 1_000_000, true],
  ["w2", "W2, a table, 100,000 rows of three padded cells", "w2", "w2-floor", 100_000, false],
  ["w3", "W3, the ledger, 20,000 lines", "w3", "", 20_000, true],
];
const floorsOnly = args.includes("--floors");
// The option the compiler builds since decision 0074 landed.
const options = ["p3"];
const decision = { id: "0074", file: "0074-padstart.md", title: "`padStart` on strings" };

/** @typedef {{ file: string, w: (n: number) => number, text: (n: number) => string, memory: () => number, bytes: { raw: number, gzip: number } }} Built */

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
async function build(file, tag, from = bench, allocator = "tlsf") {
  const name = file.replace(/\.(peras|apeiron)$/, "");
  const dir = join(work, `${name}-${tag}`);
  mkdirSync(dir, { recursive: true });
  /** @type {NodeJS.ProcessEnv} */
  const env = { ...process.env };
  const r = spawnSync(
    perasc,
    ["build", join(from, file), "--allocator", allocator, "--out", dir, "--color", "never"],
    { encoding: "utf8", env },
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
  const m =
    /** @type {{ w: (n: number) => number, text: (n: number) => string, __perasHeap?: { memory: () => number } }} */ (
      loaded
    );
  // A managed module is JavaScript alone: no WebAssembly to count.
  const wasm = file.endsWith(".apeiron")
    ? new Uint8Array(0)
    : readFileSync(join(dir, `${name}.wasm`));
  return {
    file: measured,
    w: m.w,
    text: m.text,
    memory: () => m.__perasHeap?.memory() ?? 0,
    bytes: { raw: wasm.length, gzip: gzipSync(wasm).length },
  };
}

/**
 * The TypeScript as JavaScript, as scripts/bench-next.mjs builds it.
 * @param {string} name
 * @returns {Promise<{ w: (n: number) => number, text: (n: number) => string }>}
 */
async function transpiled(name) {
  const source = readFileSync(join(bench, `${name}.ts`), "utf8");
  const out = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  });
  mkdirSync(work, { recursive: true });
  const file = join(work, `${name}-ts.mjs`);
  writeFileSync(file, out.outputText);
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(file).href);
  return /** @type {{ w: (n: number) => number, text: (n: number) => string }} */ (loaded);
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
  `Generated by \`${["node scripts/bench-pad.mjs", ...args].join(" ")}\`, for [decision ${decision.id}](../../docs/en/decisions/${decision.file}); every round's raw time is in [${aa ? "aa" : "results"}${suffix}.json](${aa ? "aa" : "results"}${suffix}.json).`,
  "",
  `Machine: ${String(results.machine)}; Node ${process.version}; ${rustc}; commit \`${commit}\`; ${String(rounds)} rounds, the order alternating, two calls of warm-up a version each round.`,
];

/** Each program's versions, built before any time is taken. */
/** @type {[string, string, [string, Built][]][]} */
const plan = [];
/** Each program's size, timed, by its name. @type {Record<string, number>} */
const sizes = {};
for (const [key, label, source, floor, size, same] of programs) {
  if (only.length > 0 && !only.includes(key)) continue;
  sizes[key] = check ? 2_000 : size;
  /** @type {[string, Built][]} */
  const versions = [
    ["p0", await build(`${source}.peras`, "p0")],
    ["p0 again", await build(`${source}.peras`, "again")],
  ];
  if (!aa && !floorsOnly) {
    for (const option of options) {
      versions.push([option, await build(`${source}-pad.peras`, option)]);
    }
  }
  if (!aa && floor !== "") versions.push(["floor", await build(`${floor}.peras`, `floor-${key}`)]);
  // The text: every version gives p0's, and p0 the TypeScript's where the
  // width counts alike (ASCII); W2's "·" column is padded by bytes here.
  const script = await transpiled(source);
  const want = versions[0]?.[1].text(2_000) ?? "";
  for (const [name, v] of versions) {
    if (v.text(2_000) !== want) throw new Error(`${key}, ${name}: its text is not p0's`);
  }
  const fromTs = script.text(2_000);
  // W2: its ASCII columns, the first and the third, line by line.
  const ascii = (/** @type {string} */ t) =>
    t.split("\n").map((line) => {
      const cells = line.split("|");
      return `${cells[0] ?? ""}|${cells[2] ?? ""}`;
    });
  const agree = same ? fromTs === want : ascii(fromTs).join("\n") === ascii(want).join("\n");
  if (!agree) throw new Error(`${key}: p0's text is not the TypeScript's`);
  if (versions[0]?.[1].w(2_000) !== script.w(2_000) && same) {
    throw new Error(`${key}: p0's checksum is not the TypeScript's`);
  }
  plan.push([key, label, versions]);
}

// The prototype's fixture under each option, before any time: its cases
// and 100,000 random cases of ASCII, on the debug allocator, nothing left
// alive; then its ASCII cases in a managed module, JavaScript's own
// `padStart`, whose width counts UTF-16 units (the reference cases differ
// there by design).
if (!aa && !floorsOnly) {
  const fixtures = join(root, "crates", "perasc-driver", "tests", "fixtures");
  const random = check ? 2_000 : 100_000;
  for (const option of options) {
    const built = await build("pad.peras", `fixture-${option}`, fixtures, "debug");
    /** @type {unknown} */
    const loaded = await import(pathToFileURL(built.file).href);
    const m =
      /** @type {{ check(n: number): number, count(n: number): number, random(n: number): number, __perasHeap: { checkLeaks(): void } }} */ (
        loaded
      );
    for (let n = 0; n < m.count(0); n++) {
      if (m.check(n) !== 1) throw new Error(`the fixture under ${option}: case ${String(n)}`);
    }
    const wrong = m.random(random);
    if (wrong !== 0) throw new Error(`the fixture under ${option}: ${String(wrong)} random cases`);
    m.__perasHeap.checkLeaks();
    // Managed: the same fixture as a managed module, its ASCII cases.
    mkdirSync(join(work, "managed"), { recursive: true });
    const source = readFileSync(join(fixtures, "pad.peras"), "utf8");
    writeFileSync(join(work, "managed", "pad.apeiron"), source);
    const managed = await build("pad.apeiron", `managed-${option}`, join(work, "managed"));
    /** @type {unknown} */
    const loadedManaged = await import(pathToFileURL(managed.file).href);
    const js = /** @type {{ check(n: number): number, random(n: number): number }} */ (
      loadedManaged
    );
    // Cases 0 to 4 go beyond ASCII, where the width's unit differs.
    for (let n = 5; n < m.count(0); n++) {
      if (js.check(n) !== 1)
        throw new Error(`the managed fixture under ${option}: case ${String(n)}`);
    }
    if (js.random(random) !== 0)
      throw new Error(`the managed fixture under ${option}: random cases`);
  }
  lines.push(
    "",
    `Before any time: the fixture's cases and ${String(random)} random cases of ASCII give their text under ${options.join(", ")}, on the debug allocator with no block left alive, and its ASCII cases in a managed module.`,
  );
}

const inPage = browser === "" ? null : await openPage(plan);
results.engine = inPage === null ? `Node ${process.version}` : `Chromium ${inPage.version}`;
lines.push(`Timed in ${String(results.engine)}.`);

for (const [key, label, versions] of plan) {
  const names = versions.map(([name]) => name);
  const n = sizes[key] ?? 0;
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
      "| Version | ms, median | / p0, median (95 % interval) | CPU / wall | Memory at the end | Bytes raw (gzip) |",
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
      return bootstrapMedian(ratios(t["p0 again"] ?? [], t.p0 ?? [])).halfWidth;
    });
    lines.push(
      "",
      `Smallest detectable effect for ${key} at ${String(rounds)} rounds: ${Math.max(...widths).toFixed(4)}, the largest half-width of three A/A runs; the protocol asks at most 0.05 for the floors' bound of 0.90, and at most 0.01 for K3's bound of 1.02.`,
    );
  }
  /** @type {Record<string, unknown>} */ (results.programs)[key] = { label, series };
}
await inPage?.close();

console.log(lines.join("\n"));
if (!check) {
  // Written as Prettier writes it, so that the checks of the repository pass.
  const json = join(bench, `${aa ? "aa" : "results"}${suffix}.json`);
  const config = (await prettier.resolveConfig(json)) ?? {};
  writeFileSync(
    json,
    await prettier.format(JSON.stringify(results), { ...config, filepath: json }),
  );
  writeFileSync(join(bench, `${aa ? "AA" : "RESULTS"}${suffix}.md`), `${lines.join("\n")}\n`);
}
