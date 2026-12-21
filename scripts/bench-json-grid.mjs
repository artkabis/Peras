// Decision 0067: the prototype of j1w measured on the protocol's grid. Every
// owned module is built for production (`--allocator tlsf`, finding M029),
// j1w's by the compiler as it is, j1w having landed; managed j1 is the same programs
// built as `.apeiron` (`sink`, which a managed module refuses, taken out of
// A4); TypeScript is scripts/json-runner.mjs's, `JSON.parse` and each field
// checked by hand, as decision 0038 wrote it.
//
// Versions: TypeScript, j0 (the text parsed by `JSON.parse` and the object
// passed to the owned module, or given back and written by
// `JSON.stringify`), j0 again (the same programs built a second time, the
// A/A of finding M042, timed in the same rounds), j1w, managed j1.
//
// First, in Node, what is not timed: P3 written by each version, P4's five
// invalid texts and what each version tells the program, `toJson` then
// `fromJson` giving the records back. Then W1 to W4 (scripts/json-runner.mjs)
// timed by decision 0065's runProgram: 24 rounds in mirror, two instances a
// version, both orders, two calls of warm-up a version each round; W3 in 10
// blocks, W1, W2 and W4 whole at each round (one text each). Each version's
// ratio to j0 round by round, its median and 95 % interval; the A/A's margin,
// the largest distance of its interval from 1 over the runs; j1w passes a
// workload at most 1.02 of j0's time widened by that margin.
//
// Usage: node scripts/bench-json-grid.mjs [--check | --preview] [--rounds N]
//        [--runs N] [--browser chromium] [--before <perasc>] [--floor]
//        [--only W1|W2|W3|W4]
//        --check: one round, one run, workloads a hundredth, results
//        checked, nothing written. --preview: the whole workloads, the
//        rounds and runs given, nothing written: a look, told with its A/A's
//        margin (finding M066). --browser chromium: timed in Chromium.
//        --before: j1w built by another compiler too, `j1w before`, written
//        apart in RESULTS-before[-chromium].md. --only: one workload.
//        --floor: I024's floor on W3 (decision 0067), h2c-floor.wat over
//        j1w's P1, and its half, written apart in RESULTS-floor[-…].md; it
//        needs the `wasm:js-string` builtins (Chromium, Node 24).
//        --decode: decision 0068's floors on W3 (j1w d1, j1w d2, h2c-floor
//        out), written apart in RESULTS-decode[-…].md.
// Writes bench/json/grid/RESULTS[-chromium].md and results[-chromium].json.
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { cpus } from "node:os";
import { extname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";
import { decodeFloor } from "./decode-floors.mjs";
import { adapt, describeRef, workloads } from "./json-runner.mjs";
import { bootstrapMedian, median, ratios } from "./stats.mjs";
import { runProgram } from "./strings-runner.mjs";

const args = process.argv.slice(2);
const check = args.includes("--check");
const preview = args.includes("--preview");
/** @param {string} flag @param {number} fallback */
const arg = (flag, fallback) => {
  const at = args.indexOf(flag);
  return at >= 0 ? Number(args[at + 1]) : fallback;
};
/** @param {string} flag */
const option = (flag) => {
  const at = args.indexOf(flag);
  return at >= 0 ? (args[at + 1] ?? "") : null;
};
// `--before`, another compiler, builds `j1w before`, the reference a change
// of j1w is told against (decision 0067's second round: the runtime before L2).
const before = option("--before");
const only = option("--only");
const floor = args.includes("--floor");
const decode = args.includes("--decode");
const browserAt = args.indexOf("--browser");
const browser = browserAt >= 0 ? (args[browserAt + 1] ?? "") : null;
if (browser !== null && browser !== "chromium") throw new Error("--browser: chromium only");
const ROUNDS = check ? 1 : arg("--rounds", 24);
const RUNS = check ? 1 : arg("--runs", 3);
const BOUND = 1.02;
const scale = check ? 0.01 : 1;
const root = join(import.meta.dirname, "..");
const work = join(root, "target", "bench-json-grid");
const perasc = join(root, "target", "release", "perasc");
const owned = join(root, "bench", "json", "owned");
const out = join(root, "bench", "json", "grid");

rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

/**
 * Runs a program, its failure named with its path and its output.
 * @param {string} program @param {string[]} argv @param {Record<string, string>} [env]
 */
function run(program, argv, env) {
  const r = spawnSync(program, argv, {
    encoding: "utf8",
    env: { ...process.env, ...env },
    cwd: root,
  });
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${program} ${argv.join(" ")}\n${r.stdout}${r.stderr}`);
  return r.stdout;
}

const programs = ["p1", "p2", "p3", "w2", "a4"];
/** @typedef {{ file: string, raw: number, gzip: number }} Built */
/**
 * A program built into `dir`: an owned one, its glue opened to read its
 * memory as bench-strings.mjs does; a managed one, its JavaScript.
 * @param {string} source @param {string} dir @param {Record<string, string>} [env]
 * @param {string} [compiler] another perasc, `--before`'s
 * @returns {Built}
 */
function build(source, dir, env, compiler = perasc) {
  mkdirSync(dir, { recursive: true });
  const managed = source.endsWith(".apeiron");
  run(
    compiler,
    [
      "build",
      source,
      ...(managed ? [] : ["--allocator", "tlsf"]),
      "--out",
      dir,
      "--color",
      "never",
    ],
    env,
  );
  const name = source.slice(source.lastIndexOf("/") + 1).replace(/\.(peras|apeiron)$/, "");
  const glue = readFileSync(join(dir, `${name}.js`), "utf8");
  if (managed) {
    return { file: join(dir, `${name}.js`), raw: glue.length, gzip: gzipSync(glue).length };
  }
  const wasm = readFileSync(join(dir, `${name}.wasm`));
  const opened = glue.replace(
    "export const __perasHeap = {",
    "export const __perasHeap = {\n  memory: () => $runtime.memory.buffer.byteLength,",
  );
  if (opened === glue) throw new Error(`${name}: no __perasHeap in the glue`);
  const file = join(dir, `${name}.open.mjs`);
  writeFileSync(file, opened);
  return {
    file,
    raw: Buffer.byteLength(glue) + wasm.length,
    gzip: gzipSync(glue).length + gzipSync(wasm).length,
  };
}

// j1w is the compiler's own since decision 0067 landed (2026-12-21).
const j1w = {};
/** @type {Record<string, Record<string, Built>>} */
const built = { j0: {}, "j0 again": {}, j1w: {}, "managed j1": {} };
if (before !== null) built["j1w before"] = {};
for (const p of programs) {
  /** @type {Record<string, Built>} */ (built.j0)[p] = build(
    join(owned, `${p}.peras`),
    join(work, "j0"),
  );
  /** @type {Record<string, Built>} */ (built["j0 again"])[p] = build(
    join(owned, `${p}.peras`),
    join(work, "j0-again"),
  );
  /** @type {Record<string, Built>} */ (built.j1w)[p] = build(
    join(owned, `${p}-j1w.peras`),
    join(work, "j1w"),
    j1w,
  );
  if (before !== null)
    /** @type {Record<string, Built>} */ (built["j1w before"])[p] = build(
      join(owned, `${p}-j1w.peras`),
      join(work, "j1w-before"),
      j1w,
      before,
    );
  const managedSource = join(work, "managed-src", `${p}.apeiron`);
  mkdirSync(join(work, "managed-src"), { recursive: true });
  copyFileSync(join(owned, `${p}-j1w.peras`), managedSource);
  writeFileSync(
    managedSource,
    readFileSync(managedSource, "utf8").replaceAll(": sink String", ": String"),
  );
  /** @type {Record<string, Built>} */ (built["managed j1"])[p] = build(
    managedSource,
    join(work, "managed"),
  );
}
// --floor: I024's floor on W3 (decision 0067), the copy made by the module
// over j1w's own P1, whose compiled `describe` it calls; `h2c-floor in`
// leaves the result to j1w's glue. Each other program is j1w's.
// --decode: decision 0068's floors on W3, j1w's P1 with its way back
// rewritten (d1, d2, scripts/decode-floors.mjs), and d3, the result made by
// the module (`h2c-floor out`), the text copied by j1w's glue as today.
const floors = [
  ...(floor ? ["h2c-floor", "h2c-floor in"] : []),
  ...(decode ? ["j1w d1", "j1w d2", "h2c-floor out"] : []),
];
if (decode)
  for (const way of /** @type {const} */ (["d1", "d2"])) {
    const j1wP1 = /** @type {Built} */ (/** @type {Record<string, Built>} */ (built.j1w).p1);
    const dir = join(work, `j1w-${way}`);
    mkdirSync(dir, { recursive: true });
    copyFileSync(join(work, "j1w", "p1-j1w.wasm"), join(dir, "p1-j1w.wasm"));
    const source = readFileSync(j1wP1.file, "utf8");
    const glue = decodeFloor(source, way);
    const file = join(dir, "p1-j1w.open.mjs");
    writeFileSync(file, glue);
    built[`j1w ${way}`] = {
      .../** @type {Record<string, Built>} */ (built.j1w),
      p1: {
        file,
        raw: j1wP1.raw + Buffer.byteLength(glue) - Buffer.byteLength(source),
        gzip: j1wP1.gzip + gzipSync(glue).length - gzipSync(source).length,
      },
    };
  }
if (floor || decode) {
  const wasmFloor = join(work, "h2c-floor.wasm");
  run("cargo", [
    "run",
    "-q",
    "--release",
    "-p",
    "perasc-runtime",
    "--example",
    "wat2wasm",
    "--",
    join(owned, "h2c-floor.wat"),
    wasmFloor,
  ]);
  const floorBytes = readFileSync(wasmFloor);
  const j1wP1 = /** @type {Built} */ (/** @type {Record<string, Built>} */ (built.j1w).p1);
  const source = readFileSync(j1wP1.file, "utf8");
  const head = "export const describe = (text) => {";
  if (!source.includes(head)) throw new Error("--floor: no describe in j1w's glue");
  const calls = {
    ...(floor
      ? {
          "h2c-floor": "$floor.exports.describe",
          "h2c-floor in": "(text) => $takeStr($floor.exports.describeIn(text))",
        }
      : {}),
    ...(decode
      ? {
          "h2c-floor out":
            "(text) => { const $a0 = $lendStr(text, 0); try { return $floor.exports.describeOut($a0, text); } finally { $endStr(0, $a0); } }",
        }
      : {}),
  };
  for (const [v, call] of Object.entries(calls)) {
    const dir = join(work, v.replace(" ", "-"));
    mkdirSync(dir, { recursive: true });
    copyFileSync(join(work, "j1w", "p1-j1w.wasm"), join(dir, "p1-j1w.wasm"));
    copyFileSync(wasmFloor, join(dir, "h2c-floor.wasm"));
    const added = `
const $floorUrl = new URL("./h2c-floor.wasm", import.meta.url);
const $floorBytes = $floorUrl.protocol === "file:"
  ? await (await import("node:fs/promises")).readFile($floorUrl)
  : await (await fetch($floorUrl)).arrayBuffer();
const { instance: $floor } = await WebAssembly.instantiate($floorBytes, {
  j1w: { memory: $runtime.memory, describe: $wasm.describe, buf_new: $runtime.buf_new, buf_reserve: $runtime.buf_reserve, buf_release: $runtime.buf_release },
  glue: {
    slow: $describe0,
    slowIn: (text) => { const $a0 = $lendStr(text, 0); try { return $wasm.describe($a0); } finally { $endStr(0, $a0); } },
  },
}, { builtins: ["js-string"] });
export const describe = ${call};
`;
    const glue = source.replace(head, "const $describe0 = (text) => {") + added;
    const file = join(dir, "p1-j1w.open.mjs");
    writeFileSync(file, glue);
    built[v] = {
      .../** @type {Record<string, Built>} */ (built.j1w),
      p1: {
        file,
        raw: j1wP1.raw + floorBytes.length + Buffer.byteLength(added),
        gzip: j1wP1.gzip + gzipSync(floorBytes).length + gzipSync(added).length,
      },
    };
  }
}
const versions = [
  "TypeScript",
  "j0",
  "j0 again",
  ...(before === null ? [] : ["j1w before"]),
  "j1w",
  ...floors,
  "managed j1",
];
/** @param {string} v @returns {"TypeScript" | "j0" | "j1"} */
const kindOf = (v) => (v === "TypeScript" ? "TypeScript" : v.startsWith("j0") ? "j0" : "j1");

/** @typedef {Record<string, ((...a: unknown[]) => unknown) | undefined>} Loaded */
/** @param {string} file @param {string} query @returns {Promise<Loaded>} */
async function load(file, query) {
  /** @type {unknown} */
  const m = await import(`${pathToFileURL(file).href}${query}`);
  return /** @type {Loaded} */ (m);
}
/** A version's four modules, or none for TypeScript. @param {string} v @param {string} query */
async function modulesOf(v, query) {
  const b = built[v];
  if (b === undefined) return null;
  /** @param {string} p */
  const one = (p) => load(/** @type {Built} */ (b[p]).file, query);
  const [p1, p2, w2, a4] = await Promise.all(["p1", "p2", "w2", "a4"].map(one));
  return {
    p1: /** @type {Loaded} */ (p1),
    p2: /** @type {Loaded} */ (p2),
    w2: /** @type {Loaded} */ (w2),
    a4: /** @type {Loaded} */ (a4),
  };
}

// What is not timed, in Node: P3, P4, the round trip.
/** @type {Record<string, unknown>} */
const correctness = {};
{
  /** @type {Record<string, string>} */
  const p3 = {};
  /** @type {Record<string, Record<string, string>>} */
  const p4 = {};
  const settings = {
    title: "Pond",
    retries: 3,
    theme: "Dark",
    servers: [{ host: "a.example", port: 80 }],
    proxy: null,
  };
  const without = Object.fromEntries(Object.entries(settings).filter(([k]) => k !== "retries"));
  const invalid = {
    malformed: '{"title": "Pond", "retries": 3,',
    "a missing field": JSON.stringify(without),
    "a wrong type": JSON.stringify({ ...settings, retries: "three" }),
    "out of range": JSON.stringify({ ...settings, retries: 3000000000 }),
    "an unknown variant": JSON.stringify({ ...settings, theme: "Blue" }),
  };
  for (const v of versions) {
    const m = await modulesOf(v, "?correctness");
    const kind = kindOf(v);
    const summary =
      v === "TypeScript"
        ? null
        : await load(/** @type {Record<string, Built>} */ (built[v]).p3.file, "?correctness");
    const pairs = [
      { country: "FR", category: "books", count: 3 },
      { country: "JP", category: "games", count: 4 },
    ];
    p3[v] =
      summary === null
        ? JSON.stringify({ rows: 7, total: 10.5, pairs, countries: ["FR", "JP"] })
        : kind === "j0"
          ? JSON.stringify(summary.summary?.(7))
          : String(summary.summary?.(7));
    /** @type {Record<string, string>} */
    const told = {};
    for (const [what, text] of Object.entries(invalid)) {
      if (m === null) {
        told[what] = describeRef(text);
        continue;
      }
      try {
        told[what] =
          kind === "j0" ? String(m.p1.describe?.(JSON.parse(text))) : String(m.p1.describe?.(text));
      } catch (e) {
        told[what] = `throws ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`;
      }
    }
    p4[v] = told;
  }
  const want = p3.TypeScript;
  for (const [v, text] of Object.entries(p3))
    if (text !== want) throw new Error(`P3, ${v}: ${text}, not ${String(want)}`);
  // `toJson` then `fromJson`: W2's records, written by j1w, read back by
  // P2's j1w, whose `Record` is W2's, the array put under `items`; the prices summed.
  const w = await modulesOf("j1w", "?trip");
  const n = Math.round(1000 * scale) + 10;
  if (w === null) throw new Error("j1w: no modules for the round trip");
  const sum = Number(w.p2.total?.(`{"items":${String(w.w2.write?.(n))}}`));
  const expected = (n * (n - 1) * 0.25) / 2;
  if (sum !== expected) throw new Error(`the round trip: ${String(sum)}, not ${String(expected)}`);
  correctness.p3 = want;
  correctness.p4 = p4;
  correctness.roundTrip = `${String(n)} records written by toJson, read back by fromJson: the prices sum to ${String(sum)}`;
  console.log(`P3: every version writes ${String(want)}`);
  console.log(`The round trip: ${String(correctness.roundTrip)}`);
  for (const [what] of Object.entries(invalid)) {
    console.log(`P4, ${what}:`);
    for (const v of versions) console.log(`  ${v}: ${String(p4[v]?.[what])}`);
  }
}

const loads = Object.fromEntries(
  Object.entries(workloads({ scale })).filter(([k]) => only === null || k === only),
);
const mirror = true;
const copies = [versions, [...versions].reverse()];

/**
 * Chromium, a page served from the work folder and the scripts, which
 * imports the runner and every version's modules in the order Node loads
 * them, then times the workloads there.
 */
async function openPage() {
  const types = {
    ".html": "text/html",
    ".mjs": "text/javascript",
    ".js": "text/javascript",
    ".wasm": "application/wasm",
  };
  const server = createServer((request, response) => {
    const path = join(root, new URL(request.url ?? "/", "http://x").pathname);
    const allowed = [work, join(root, "scripts")].some((d) => !relative(d, path).startsWith(".."));
    try {
      if (!allowed) throw new Error("outside");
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
  /** @param {string} file */
  const url = (file) => `/${relative(root, file).split("\\").join("/")}`;
  const urls = Object.fromEntries(
    Object.entries(built).map(([v, b]) => [
      v,
      Object.fromEntries(Object.entries(b).map(([p, x]) => [p, url(x.file)])),
    ]),
  );
  writeFileSync(
    join(work, "page.html"),
    `<!doctype html><meta charset="utf-8"><script type="module">
import { adapt, workloads } from "/scripts/json-runner.mjs";
import { runProgram } from "/scripts/strings-runner.mjs";
const copies = ${JSON.stringify(copies)};
const urls = ${JSON.stringify(urls)};
const modules = {}, heaps = {};
for (const [copy, order] of copies.entries())
  for (const v of order) {
    const u = urls[v];
    let m = null;
    if (u !== undefined) {
      m = {};
      for (const p of ["p1", "p2", "w2", "a4"]) m[p] = await import(u[p] + (copy === 0 ? "" : "?copy=1"));
      if (copy === 0) heaps[v] = m;
    }
    (modules[v] ??= []).push(adapt(v === "TypeScript" ? "TypeScript" : v.startsWith("j0") ? "j0" : "j1", m));
  }
const all = workloads({ scale: ${String(scale)} });
globalThis.bench = () => ({
  run: (o) => runProgram({ ...o, make: all[o.name].make, blocks: all[o.name].blocks, modules, mirror: true, cpu: null, progress: () => {} }),
  memory: (v, p) => heaps[v]?.[p]?.__perasHeap?.memory?.() ?? null,
});
</script>`,
  );
  const executablePath = process.env.PERAS_CHROMIUM;
  const handle = await chromium.launch(executablePath === undefined ? {} : { executablePath });
  const page = await (await handle.newContext()).newPage();
  /** @type {string[]} */
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${String(port)}${url(join(work, "page.html"))}`);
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

/** @typedef {ReturnType<typeof runProgram>} Ran */
/**
 * The page's bench, a type alone: a function given to `evaluate` runs in the
 * page and reaches the page's `bench` by itself.
 * @typedef {{ run(o: { name: string, names: string[], rounds: number, runs: number }): Ran, memory(v: string, p: string): number | null }} PageBench
 */

const inPage = browser === null ? null : await openPage();
const engine = inPage === null ? `Node ${process.version}` : `Chromium ${inPage.version}`;
/** @type {Record<string, import("./json-runner.mjs").Version[]>} */
const adapters = {};
/** @type {Record<string, Record<string, Loaded> | null>} */
const firsts = {};
if (inPage === null) {
  for (const [copy, order] of copies.entries()) {
    for (const v of order) {
      const m = await modulesOf(v, copy === 0 ? "" : "?copy=1");
      (adapters[v] ??= []).push(adapt(kindOf(v), m));
      if (copy === 0) firsts[v] = m;
    }
  }
}
/** The module's memory, in bytes, or null. @param {string} v @param {string} p */
async function memoryOf(v, p) {
  if (inPage !== null)
    return inPage.page.evaluate(
      ([a, b]) =>
        /** @type {{ bench: () => PageBench }} */ (/** @type {unknown} */ (globalThis))
          .bench()
          .memory(String(a), String(b)),
      [v, p],
    );
  const heap = /** @type {{ memory?: () => number } | undefined} */ (
    /** @type {unknown} */ (firsts[v]?.[p]?.__perasHeap)
  );
  return heap?.memory?.() ?? null;
}

const moduleOf = { W1: "p2", W2: "w2", W3: "p1", W4: "a4" };
/** @type {Record<string, { label: string, series: Ran["series"], memory: Record<string, number | null> }>} */
const timed = {};
for (const [name, w] of Object.entries(loads)) {
  const t0 = performance.now();
  /** @type {Ran} */
  const ran =
    inPage === null
      ? runProgram({
          name,
          make: w.make,
          modules: adapters,
          names: versions,
          rounds: ROUNDS,
          blocks: w.blocks,
          mirror,
          runs: RUNS,
          cpu: () => {
            const c = process.cpuUsage();
            return (c.user + c.system) / 1000;
          },
          progress: () => undefined,
        })
      : await inPage.page.evaluate(
          (o) =>
            /** @type {{ bench: () => PageBench }} */ (/** @type {unknown} */ (globalThis))
              .bench()
              .run(o),
          {
            name,
            names: versions,
            rounds: ROUNDS,
            runs: RUNS,
          },
        );
  if (ran.mismatch.length > 0) throw new Error(ran.mismatch.join("\n"));
  /** @type {Record<string, number | null>} */
  const memory = {};
  for (const v of versions)
    memory[v] =
      v === "TypeScript"
        ? null
        : await memoryOf(v, /** @type {Record<string, string>} */ (moduleOf)[name] ?? "");
  timed[name] = { label: w.label, series: ran.series, memory };
  console.log(
    `${w.label}: every version gives TypeScript's result; ${((performance.now() - t0) / 1000).toFixed(0)} s`,
  );
}
await inPage?.close();

const commit = spawnSync("git", ["-C", root, "rev-parse", "--short", "HEAD"], {
  encoding: "utf8",
}).stdout.trim();
const lines = [
  `Machine: ${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores; timed in ${engine}; commit \`${commit}\`; ${String(RUNS)} runs of ${String(ROUNDS)} rounds in mirror (two instances a version, both orders), two calls of warm-up a version each round; owned modules built with \`--allocator tlsf\`, j1w the compiler's own.`,
  "",
];
/** @type {Record<string, string>} */
const verdicts = {};
for (const [name, { label, series, memory }] of Object.entries(timed)) {
  /** @param {string} v @param {number} r */
  const interval = (v, r) =>
    bootstrapMedian(ratios(series[r]?.times[v] ?? [], series[r]?.times.j0 ?? []));
  let margin = 0;
  for (let r = 0; r < series.length; r++) {
    const aa = interval("j0 again", r);
    margin = Math.max(margin, Math.abs(aa.high - 1), Math.abs(aa.low - 1));
  }
  const bound = BOUND + margin;
  lines.push(
    `### ${label}`,
    "",
    `The A/A's margin (j0 again): ${margin.toFixed(3)}; j1w passes at most ${bound.toFixed(3)} of j0.`,
    "",
    "| Version | Median, run 1 | / j0, median [95 %], each run | CPU / wall | Bytes (gzip) | Memory at the end |",
    "| --- | ---: | --- | ---: | ---: | ---: |",
  );
  for (const v of versions) {
    const each = series
      .map((_, r) => {
        const b = interval(v, r);
        return `${b.median.toFixed(3)} [${b.low.toFixed(3)}, ${b.high.toFixed(3)}]`;
      })
      .join("; ");
    const cpu = series.reduce((s, x) => s + (x.cpu?.[v] ?? Number.NaN), 0);
    const wall = series.reduce((s, x) => s + (x.wall[v] ?? 0), 0);
    const b = built[v]?.[/** @type {Record<string, string>} */ (moduleOf)[name] ?? ""];
    const size = b === undefined ? "" : `${String(b.raw)} (${String(b.gzip)})`;
    const mem = memory[v];
    const memoryText = mem === null || mem === undefined ? "" : `${String(mem / 1024)} KiB`;
    lines.push(
      `| ${v} | ${median(series[0]?.times[v] ?? []).toFixed(2)} ms | ${each} | ${Number.isNaN(cpu) ? "" : (cpu / wall).toFixed(2)} | ${size} | ${memoryText} |`,
    );
  }
  if (before !== null) {
    lines.push(
      "",
      "Against j1w before, median [95 %] of each run's rounds:",
      "",
      "| Version | / j1w before |",
      "| --- | --- |",
    );
    for (const v of versions.filter((x) => x.startsWith("j1w") && x !== "j1w before")) {
      const each = series
        .map((x) => {
          const b = bootstrapMedian(ratios(x.times[v] ?? [], x.times["j1w before"] ?? []));
          return `${b.median.toFixed(3)} [${b.low.toFixed(3)}, ${b.high.toFixed(3)}]`;
        })
        .join("; ");
      lines.push(`| ${v} | ${each} |`);
    }
  }
  const meds = series.map((_, r) => interval("j1w", r).median);
  verdicts[name] = meds.every((m) => m <= bound)
    ? "passes"
    : meds.every((m) => m > bound)
      ? "fails"
      : "not shown";
  lines.push("");
}
lines.push("### Verdicts, j1w against j0", "", "| Workload | Verdict |", "| --- | --- |");
for (const [k, v] of Object.entries(verdicts)) lines.push(`| ${k} | ${v} |`);
lines.push("");
console.log(lines.join("\n"));

if (!check && !preview) {
  mkdirSync(out, { recursive: true });
  const node = browser === null ? `-node${process.versions.node.split(".")[0] ?? ""}` : "";
  const tag = `${before === null ? "" : "-before"}${floor ? `-floor${node}` : ""}${decode ? `-decode${node}` : ""}${browser === null ? "" : `-${browser}`}`;
  const p4 = /** @type {Record<string, Record<string, string>>} */ (correctness.p4);
  const p4Lines = [
    "### P4, what each version tells the program",
    "",
    `| Text | ${versions.join(" | ")} |`,
    `| --- |${versions.map(() => " --- |").join("")}`,
  ];
  for (const what of Object.keys(p4.TypeScript ?? {}))
    p4Lines.push(
      `| ${what} | ${versions.map((v) => `\`${String(p4[v]?.[what]).replaceAll("|", "\\|")}\``).join(" | ")} |`,
    );
  writeFileSync(
    join(out, `RESULTS${tag}.md`),
    `# JSON in owned modules: j1w's prototype on the grid\n\nGenerated by \`node scripts/bench-json-grid.mjs${browser === null ? "" : ` --browser ${browser}`}\`, for [decision 0067](../../../docs/en/decisions/0067-json-in-owned-modules.md); the raw rounds are in [results${tag}.json](results${tag}.json).\n\nP3: every version writes \`${String(correctness.p3)}\`. ${String(correctness.roundTrip)}.\n\n${p4Lines.join("\n")}\n\n${lines.join("\n")}`,
  );
  writeFileSync(
    join(out, `results${tag}.json`),
    `${JSON.stringify({ commit, machine: cpus()[0]?.model, engine, rounds: ROUNDS, runs: RUNS, correctness, timed }, null, 1)}\n`,
  );
}
