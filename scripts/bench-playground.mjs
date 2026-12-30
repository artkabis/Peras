// Decision 0072, the playground: its registered measure. w2, chosen by the
// owner on 2026-12-11, runs in the page the site ships, docs/*/try.md:
// `perasc` for wasm32-wasip1 under the WASI layer of website/src/try/wasi.ts,
// in a worker (website/src/try/). w1, `crates/perasc-web` for
// wasm32-unknown-unknown, was measured beside it and removed (in git at
// `34296ed`, its figures in the decision). In Chromium:
//   1. Correctness, before any time: for every `peras build` and `peras error`
//      block of the guide, the reference and the first page, in both languages,
//      and every `.peras` of examples/*/src and of the page's own examples,
//      each but those that import, the page's module equals `perasc build`'s
//      bytes, its loader the same text, its report `perasc build --json`'s, its
//      diagnostics `perasc check --json`'s, an error block refused with its
//      code; every exported
//      function without parameters returns in the page what the native module
//      returns in Node.
//   2. The bound tried twice (finding M054): two series of the guide's first
//      example, 21 each.
//   3. Speed: w2 and w2 again (the A/A) in one page, the order alternating
//      round by round, two compiles of warm-up before each timed one, on the
//      guide's first example, fib and the largest example; the time from the
//      source posted to the result back. Then the first result of a page
//      opened cold (a new context, no cache), twice a round.
//   4. CPU: the worker's time on the compile, which runs on its one thread.
//   5. Memory and bytes: the compiler's module raw and gzipped; its memory
//      after 1 and after 100 compiles of the largest example. B3: no page but
//      try.html holds the playground, and the first page, opened, fetches
//      nothing of it.
//   6. Ease: the lines of the page's code.
// Usage: node scripts/bench-playground.mjs [--check] [--rounds N]
//        --check: the correctness and one round, nothing written.
// Writes bench/playground/results.json (every round's raw times) and
// RESULTS.md, unless --check.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { cpus } from "node:os";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const root = join(import.meta.dirname, "..");
const out = join(root, "bench", "playground");
const work = join(root, "target", "bench-playground");
const dist = join(root, "website", "dist");
const args = process.argv.slice(2);
const check = args.includes("--check");
const at = args.indexOf("--rounds");
const rounds = check ? 1 : Number(at >= 0 ? (args[at + 1] ?? "21") : "21");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

/** Runs a command in the repository, failing on any error. @param {string[]} command */
function run(command, cwd = root) {
  const [program, ...rest] = command;
  if (program === undefined) throw new Error("no command");
  const r = spawnSync(program, rest, { cwd, encoding: "utf8", timeout: 1_200_000 });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${command.join(" ")} failed:\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

// The compilers, native and for the page, built for release, and the site,
// the page's compiler where the site's deployment puts it (docs.yml).
run(["cargo", "build", "--release", "--locked", "-p", "perasc"]);
run(["cargo", "build", "--release", "--locked", "--target", "wasm32-wasip1", "-p", "perasc"]);
const perasc = join(root, "target", "release", "perasc");
const module = join(root, "target/wasm32-wasip1/release/perasc.wasm");
run(["pnpm", "run", "docs"]);
mkdirSync(join(dist, "try"), { recursive: true });
copyFileSync(module, join(dist, "try", "perasc.wasm"));

/** @type {Record<string, string>} */
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".json": "application/json",
};
const server = createServer((request, response) => {
  const path = join(dist, decodeURIComponent(new URL(request.url ?? "/", "http://x").pathname));
  try {
    const data = readFileSync(path);
    response.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream" });
    response.end(data);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((done) =>
  server.listen(0, "127.0.0.1", () => {
    done(null);
  }),
);
const address = server.address();
if (address === null || typeof address === "string") throw new Error("no port");
const site = `http://127.0.0.1:${String(address.port)}`;

// The sources: the documentation's blocks, then the examples.
/** @typedef {{ name: string, text: string, error?: string }} Source */
/** @type {Source[]} */
const sources = [];
const seen = new Set();
/** @param {string} lang */
function pages(lang) {
  const list = [join(root, "docs", lang, "index.md")];
  for (const dir of ["guide", "reference"]) {
    const base = join(root, "docs", lang, dir);
    for (const file of readdirSync(base).sort())
      if (file.endsWith(".md")) list.push(join(base, file));
  }
  return list;
}
let skipped = 0;
for (const lang of ["en", "fr"]) {
  for (const page of pages(lang)) {
    const text = readFileSync(page, "utf8");
    let n = 0;
    for (const m of text.matchAll(/^```peras (build|error (E\d+))\n([\s\S]*?)^```$/gm)) {
      n++;
      const body = m[3] ?? "";
      if (/\bimport\b/.test(body)) {
        skipped++;
        continue;
      }
      if (seen.has(body)) continue;
      seen.add(body);
      const name = `${page.slice(root.length + 1)} #${String(n)}`;
      sources.push(m[2] === undefined ? { name, text: body } : { name, text: body, error: m[2] });
    }
  }
}
const exampleFiles = [
  ...readdirSync(join(root, "examples")).map((dir) => join("examples", dir, "src")),
  join("website", "src", "try", "examples"),
]
  .filter((dir) => existsSync(join(root, dir)))
  .flatMap((dir) => readdirSync(join(root, dir)).map((f) => join(dir, f)))
  .filter((f) => f.endsWith(".peras"))
  .sort();
for (const file of exampleFiles) {
  const text = readFileSync(join(root, file), "utf8");
  // The page compiles one file: a source that imports another has no place there.
  if (/^import\b/m.test(text)) skipped++;
  else sources.push({ name: file, text });
}

/** @param {Uint8Array} data */
const sha = (data) => createHash("sha256").update(data).digest("hex");
/** The diagnostics of a report, without the path. @param {string} report */
function diagnostics(report) {
  const json = /** @type {unknown} */ (JSON.parse(report));
  const parsed = /** @type {{ files: { diagnostics: unknown[] }[] }} */ (json);
  return JSON.stringify(parsed.files.flatMap((f) => f.diagnostics));
}
/** What the page's runner shows of a value, the same here. @param {unknown} v @returns {string} */
function show(v) {
  if (typeof v === "string") return JSON.stringify(v);
  if (v !== null && typeof v === "object" && Symbol.iterator in v) {
    return `[${[.../** @type {Iterable<unknown>} */ (v)].map(show).join(", ")}]`;
  }
  return String(v);
}

/** Builds `text` natively, as `/src/main.peras` would be. @param {Source} source @param {number} i */
async function native(source, i) {
  const dir = join(work, `native-${String(i)}`);
  mkdirSync(join(dir, "src"), { recursive: true });
  const file = join(dir, "src", "main.peras");
  writeFileSync(file, source.text);
  const flags = ["--json", "--color", "never"];
  const build = spawnSync(perasc, ["build", file, "--out", join(dir, "out"), ...flags], {
    encoding: "utf8",
    timeout: 60_000,
  });
  if (build.error) throw build.error;
  const checked = spawnSync(perasc, ["check", file, ...flags], {
    encoding: "utf8",
    timeout: 60_000,
  });
  if (checked.error) throw checked.error;
  const report = build.stdout.split(file).join("/src/main.peras");
  const wasm = join(dir, "out", "main.wasm");
  const built = existsSync(wasm);
  /** @type {[string, string][]} */
  const results = [];
  if (built) {
    const loaded = /** @type {unknown} */ (
      await import(pathToFileURL(join(dir, "out", "main.js")).href)
    );
    const imported = /** @type {Record<string, unknown>} */ (loaded);
    for (const [name, f] of Object.entries(imported)) {
      if (typeof f !== "function" || f.length !== 0 || name.startsWith("__")) continue;
      if (/^class[\s{]/.test(Function.prototype.toString.call(f))) continue;
      try {
        const call = /** @type {() => unknown} */ (f);
        results.push([name, show(call())]);
      } catch (error) {
        results.push([name, String(error)]);
      }
    }
  }
  return {
    status: build.status,
    report,
    check: diagnostics(checked.stdout),
    sha: built ? sha(readFileSync(wasm)) : "",
    js: built ? readFileSync(join(dir, "out", "main.js"), "utf8") : "",
    results,
  };
}

const browser = await chromium.launch(
  process.env.PERAS_CHROMIUM === undefined ? {} : { executablePath: process.env.PERAS_CHROMIUM },
);
const page = await browser.newPage();
await page.goto(`${site}/en/try.html`);
await page.waitForFunction("globalThis.perasTry !== undefined", null, { timeout: 30_000 });
/**
 * Calls a function of the page's `perasTry` (website/src/try/playground.ts).
 * @param {string} method @param {string[]} params @returns {Promise<unknown>}
 */
const call = (method, params) =>
  page.evaluate(([m, p]) => {
    const api = /** @type {{ perasTry: Record<string, (...a: string[]) => unknown> }} */ (
      /** @type {unknown} */ (globalThis)
    ).perasTry;
    const f = api[/** @type {string} */ (m)];
    if (f === undefined) throw new Error(`no ${m}`);
    return f(.../** @type {string[]} */ (p));
  }, /** @type {[string, string[]]} */ ([method, params]));
const versions = ["w2", "w2 again"];
for (const key of versions) await call("load", [key]);

console.log(
  `Machine: ${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores; Node ${process.version}; Chromium ${browser.version()}; ${String(rounds)} rounds.`,
);

// 1. Correctness.
let compiled = 0;
let refused = 0;
let functions = 0;
for (const [i, source] of sources.entries()) {
  const expected = await native(source, i);
  if (source.error !== undefined) {
    if (!expected.check.includes(`"code":"${source.error}"`)) {
      throw new Error(`${source.name}: perasc check does not refuse it with ${source.error}`);
    }
  } else if (expected.sha === "") {
    throw new Error(`${source.name}: perasc build does not compile it:\n${expected.report}`);
  }
  for (const option of ["w2"]) {
    const got = /** @type {{ report: string, js: string, sha: string }} */ (
      await call("compile", [option, source.text])
    );
    const wrong = [];
    if (got.sha !== (expected.sha === "" ? sha(new Uint8Array()) : expected.sha))
      wrong.push("module");
    if (got.js !== expected.js) wrong.push("loader");
    if (got.report.trim() !== expected.report.trim()) wrong.push("report");
    if (diagnostics(got.report) !== expected.check) wrong.push("diagnostics of check");
    if (expected.results.length > 0) {
      const ran = /** @type {[string, string][]} */ (await call("run", [option]));
      if (JSON.stringify(ran) !== JSON.stringify(expected.results)) {
        wrong.push(`results ${JSON.stringify(ran)} for ${JSON.stringify(expected.results)}`);
      }
    }
    if (wrong.length > 0) throw new Error(`${option}, ${source.name}: ${wrong.join(", ")} differ`);
  }
  if (expected.sha === "") refused++;
  else compiled++;
  functions += expected.results.length;
}
console.log(
  `Correctness: ${String(sources.length)} sources (${String(compiled)} compiled, ${String(refused)} refused, ${String(skipped)} that import left out), ${String(functions)} functions run; the page gives the native module, loader, report and results for each.`,
);

// The sources timed.
const nav = /** @type {unknown} */ (
  await import(pathToFileURL(join(root, "website", "nav.ts")).href)
);
const { sections } = /** @type {{ sections: { pages: string[] }[] }} */ (nav);
const guide = sections[0]?.pages ?? [];
let first = "";
for (const path of guide) {
  const file = join(root, "docs", "en", `${path}.md`);
  const m = existsSync(file)
    ? /^```peras build\n([\s\S]*?)^```$/m.exec(readFileSync(file, "utf8"))
    : null;
  if (m?.[1] !== undefined && !/\bimport\b/.test(m[1])) {
    first = m[1];
    break;
  }
}
const largest = exampleFiles
  .map((f) => readFileSync(join(root, f), "utf8"))
  .reduce((a, b) => (b.length > a.length ? b : a), "");
/** @type {Record<string, string>} */
const timed = {
  "first example": first,
  fib: readFileSync(join(root, "examples/fib/src/fib.peras"), "utf8"),
  largest,
};

/** One compile timed in the page. @param {string} key @param {string} text */
const time = async (key, text) =>
  /** @type {{ trip: number, worker: number, memory: number }} */ (await call("time", [key, text]));

// 2. The bound tried twice.
/** @type {number[][]} */
const trial = [];
for (let series = 0; series < 2; series++) {
  /** @type {number[]} */
  const trips = [];
  for (let r = 0; r < rounds; r++) {
    await time("w2", first);
    await time("w2", first);
    trips.push((await time("w2", first)).trip);
  }
  trial.push(trips);
}

// 3 and 4. Speed and CPU.
/** @type {Record<string, Record<string, { trip: number[], worker: number[] }>>} */
const speed = Object.fromEntries(
  Object.keys(timed).map((s) => [
    s,
    Object.fromEntries(versions.map((v) => [v, { trip: [], worker: [] }])),
  ]),
);
for (let r = 0; r < rounds; r++) {
  const order = r % 2 === 0 ? versions : [...versions].reverse();
  for (const [name, text] of Object.entries(timed)) {
    for (const version of order) {
      await time(version, text);
      await time(version, text);
      const t = await time(version, text);
      speed[name]?.[version]?.trip.push(t.trip);
      speed[name]?.[version]?.worker.push(t.worker);
    }
  }
}
/** @type {Record<string, number[]>} */
const cold = Object.fromEntries(versions.map((v) => [v, []]));
for (let r = 0; r < rounds; r++) {
  const order = r % 2 === 0 ? versions : [...versions].reverse();
  for (const version of order) {
    const context = await browser.newContext();
    const fresh = await context.newPage();
    await fresh.goto(`${site}/en/try.html`);
    await fresh.waitForFunction(
      'performance.getEntriesByName("peras-try-first").length > 0',
      null,
      { timeout: 60_000 },
    );
    const ms = await fresh.evaluate(
      () => performance.getEntriesByName("peras-try-first")[0]?.startTime ?? Number.NaN,
    );
    cold[version]?.push(ms);
    await context.close();
  }
}

// 5. Memory and bytes, and B3.
await call("load", ["memory"]);
const after1 = (await time("memory", largest)).memory;
let after100 = after1;
for (let i = 1; i < 100; i++) after100 = (await time("memory", largest)).memory;
const memory = { after1, after100 };
const data = readFileSync(module);
const bytes = { raw: data.length, gzip: gzipSync(data, { level: 9 }).length };
/** Every HTML page of the site. @param {string} dir @returns {string[]} */
const htmlPages = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? htmlPages(join(dir, e.name))
      : e.name.endsWith(".html")
        ? [join(dir, e.name)]
        : [],
  );
const holders = htmlPages(dist)
  .filter((p) => readFileSync(p, "utf8").includes('id="peras-try"'))
  .map((p) => p.slice(dist.length + 1))
  .sort();
if (JSON.stringify(holders) !== JSON.stringify(["en/try.html", "fr/try.html"])) {
  throw new Error(`B3: the playground is in ${holders.join(", ")}`);
}
const firstPage = await browser.newPage();
/** @type {string[]} */
const fetched = [];
firstPage.on("request", (request) => fetched.push(request.url()));
await firstPage.goto(`${site}/en/docs.html`, { waitUntil: "networkidle" });
const leaked = fetched.filter((url) => /\/try\/|playground|worker/.test(url));
if (leaked.length > 0)
  throw new Error(`B3: the documentation's first page fetches ${leaked.join(", ")}`);
await browser.close();
server.close();

// 6. Ease: the page's code.
/** @param {string} file */
const lines = (file) => readFileSync(join(root, file), "utf8").trimEnd().split("\n").length;
const ease = {
  page: [
    "website/src/try/wasi.ts",
    "website/src/try/compilers.ts",
    "website/src/try/worker.ts",
    "website/src/try/playground.ts",
  ],
};
const easeLines = Object.fromEntries(
  Object.entries(ease).map(([k, files]) => [k, files.map((f) => [f, lines(f)])]),
);

// The verdicts.
/** @param {number[]} xs */
const interval = (xs) => bootstrapMedian(xs);
const rows = Object.entries(speed).flatMap(([name, byVersion]) =>
  versions.map((version) => {
    const own = byVersion[version] ?? { trip: [], worker: [] };
    const reference = byVersion.w2?.trip ?? [];
    return {
      name,
      version,
      trip: interval(own.trip),
      worker: median(own.worker),
      cpu: median(own.worker) / median(own.trip),
      ratio: bootstrapMedian(ratios(own.trip, reference)),
    };
  }),
);
const coldRows = versions.map((version) => ({
  version,
  ms: interval(cold[version] ?? []),
  ratio: bootstrapMedian(ratios(cold[version] ?? [], cold.w2 ?? [])),
}));
const firstHigh = rows.find((r) => r.name === "first example" && r.version === "w2")?.trip.high;
const holds = {
  first: (firstHigh ?? Infinity) <= 100,
  bytes: bytes.gzip <= 2 * 1024 * 1024,
  memory: memory.after100 <= memory.after1 + 65536,
};
// A check fails on a criterion; a measure keeps its record and says it.
if (!(holds.first && holds.bytes && holds.memory)) {
  if (check) throw new Error(`a criterion fails: ${JSON.stringify(holds)}`);
  console.log(`A criterion fails: ${JSON.stringify(holds)}`);
}

const commit = run(["git", "rev-parse", "--short", "HEAD"]).trim();
/** @param {{ median: number, low: number, high: number }} i */
const fmt = (i, digits = 1) =>
  `${i.median.toFixed(digits)} (${i.low.toFixed(digits)} to ${i.high.toFixed(digits)})`;
const report = [
  "# The playground, the measure",
  "",
  `Generated by \`${["node scripts/bench-playground.mjs", ...args].join(" ")}\`, for [decision 0072](../../docs/en/decisions/0072-playground.md); every round's raw time is in [results.json](results.json).`,
  "",
  `Machine: ${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores; Node ${process.version}; Chromium ${browser.version()}; commit \`${commit}\`; ${String(rounds)} rounds, the order alternating, two compiles of warm-up before each timed one. Builds: \`perasc\` native and for wasm32-wasip1, both \`--release\`; the site by \`pnpm run docs\`, served locally.`,
  "",
  "## Correctness",
  "",
  `${String(sources.length)} sources: every \`peras build\` and \`peras error\` block of the guide, the reference and the first page, in both languages, identical blocks counted once, and every \`.peras\` of \`examples/*/src\` and of the page's own examples (${String(skipped)} that import are left out); ${String(compiled)} compiled, ${String(refused)} refused with their code. For each, the page gave the module of \`perasc build\` byte for byte, its loader, its report and \`perasc check --json\`'s diagnostics; the ${String(functions)} exported functions without parameters returned in the page what the native module returns in Node.`,
  "",
  "## The bound tried twice",
  "",
  "The guide's first example, two series, ms from the source posted to the result back, median (95 % interval):",
  "",
  ...trial.map((t, i) => `- series ${String(i + 1)}: ${fmt(interval(t))}`),
  "",
  "## Speed",
  "",
  "| Source | Version | ms, median (95 % interval) | / w2, median (95 % interval) | Worker ms | Worker / trip |",
  "| --- | --- | --- | --- | --: | --: |",
  ...rows.map(
    (r) =>
      `| ${r.name} | ${r.version} | ${fmt(r.trip)} | ${fmt(r.ratio, 3)} | ${r.worker.toFixed(1)} | ${r.cpu.toFixed(2)} |`,
  ),
  "",
  "The page opened cold (a new context, nothing cached), to the first result shown:",
  "",
  "| Version | ms, median (95 % interval) | / w2, median (95 % interval) |",
  "| --- | --- | --- |",
  ...coldRows.map((r) => `| ${r.version} | ${fmt(r.ms, 0)} | ${fmt(r.ratio, 3)} |`),
  "",
  "## Memory and bytes",
  "",
  "| Module raw | Module gzip -9 | Compiler memory after 1 compile | After 100 |",
  "| --: | --: | --: | --: |",
  `| ${String(bytes.raw)} | ${String(bytes.gzip)} | ${String(memory.after1)} | ${String(memory.after100)} |`,
  "",
  "An instance a compile, nothing kept between compiles; the memory shown is the last instance's.",
  "",
  `B3: only \`en/try.html\` and \`fr/try.html\` hold the playground; the first page, opened, fetched nothing of it (${String(fetched.length)} requests).`,
  "",
  "## Ease, the lines of the page's code",
  "",
  ...Object.entries(easeLines).map(
    ([k, files]) => `- ${k}: ${files.map(([f, n]) => `\`${String(f)}\` ${String(n)}`).join(", ")}`,
  ),
  "",
  "## The registered criteria",
  "",
  `- First example at most 100 ms, the interval's upper end included: ${holds.first ? "holds" : "fails"}; the compiler at most 2 MiB gzipped: ${holds.bytes ? "holds" : "fails"}; memory after 100 compiles at most one page of 64 KiB above after 1: ${holds.memory ? "holds" : "fails"}.`,
];
console.log(report.slice(6).join("\n"));
if (!check) {
  mkdirSync(out, { recursive: true });
  writeFileSync(
    join(out, "results.json"),
    `${JSON.stringify({ machine: cpus()[0]?.model, node: process.version, chromium: browser.version(), commit, rounds, trial, speed, cold, memory, bytes, ease: easeLines, holds }, null, 2)}\n`,
  );
  writeFileSync(join(out, "RESULTS.md"), `${report.join("\n")}\n`);
}
rmSync(work, { recursive: true, force: true });
