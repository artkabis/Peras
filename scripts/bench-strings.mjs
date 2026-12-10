// Decision 0065's measure, the glue s3b since it landed, and the reference
// of decision 0066: strings across the wall between JavaScript and
// WebAssembly. Step 1, before any time is taken: the edges of a string given
// to a module and given back (bench/strings/edges.peras), each giving the
// results of the glue before 0065 (bench/strings/edges-s0.json), with no
// block left but those of the calls that stop (finding F319), and a slot
// lent twice giving a block of its own. Step 2: the workloads X1 to X5
// (bench/strings/workloads.peras and workloads.ts, scripts/strings-runner.mjs),
// in ASCII and in accented text, each version checked to give the
// reference's result twice, then timed in one process, the order alternating
// round by round, two calls of warm-up a version each round; the ratio to
// the reference and to TypeScript taken round by round, its median and 95 %
// interval by scripts/stats.mjs.
//
// Usage: node scripts/bench-strings.mjs [--check] [--aa] [--rounds N] [--blocks B] [--mirror] [--only x1-ascii,…] [--out DIR] [--decision 0066]
//        --check: every step at small sizes, one round, nothing written;
//        --aa: the reference against itself, three runs, the noise first
//        (aa.json, AA.md); otherwise the reference, s4's floor and the
//        TypeScript (results.json, RESULTS.md), in bench/strings/crossing;
//        --blocks B times N × B rounds of a B-th of each workload, written
//        beside as aa-bB.json, results-bB.json; --mirror loads each version
//        twice, in order and in reverse, and times either in turn (-m in the
//        names written); --browser chromium times the workloads in Chromium
//        instead of Node, the same code in a page, -chromium in the names
//        written; --versions "s3b again,typescript" times those alone;
//        --out DIR writes under bench/strings/DIR (crossing by default),
//        --decision the decision its pages link to (0065 by default).
//        Decision 0066's X6 (x6-shout-<bytes>-<text>, x6-joined-…) is among
//        the workloads; --only x6 takes every one of them, and any name the
//        programs whose name it begins (x5-joined). Under --decision 0068,
//        the floors d1 and d2 (scripts/decode-floors.mjs): s3b's glue, a
//        short ASCII string given back made without TextDecoder; their
//        edges, and strings of 63 to 65 bytes, give s3b's results.
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { extname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { TextEncoder } from "node:util";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";
import ts from "typescript";
import { decodeFloor } from "./decode-floors.mjs";
import { bootstrapMedian, median, ratios } from "./stats.mjs";
import { needs, runProgram, shortest, workloads as makeWorkloads } from "./strings-runner.mjs";

/** @typedef {import("./strings-runner.mjs").Workloads} Workloads */

const root = join(import.meta.dirname, "..");
const perasc = join(root, "target", "release", "perasc");
const work = join(root, "target", "bench-strings");
const args = process.argv.slice(2);
const check = args.includes("--check");
const aa = args.includes("--aa");
/** @param {string} name @param {string} fallback */
const arg = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? (args[i + 1] ?? fallback) : fallback;
};
const rounds = check ? 1 : Number(arg("--rounds", "21"));
// Each workload cut into this many parts, a round timing one part, so that
// the two calls of a pair are close in time and the rounds many (decision
// 0065's departure of 2026-12-07); under --check, two, to reach the path.
const blocks = check ? 2 : Number(arg("--blocks", "1"));
// Each version loaded twice, in the order of the versions and then in the
// reverse, the rounds timing either instance in turn, so that every version
// has the same place on average (finding M061); under --check, too.
const mirror = check || args.includes("--mirror");
const only = arg("--only", "").split(",").filter(Boolean);
const browser = arg("--browser", "") || null;
if (browser !== null && browser !== "chromium") throw new Error("--browser: chromium only");
const kept = arg("--versions", "").split(",").filter(Boolean);
// Where the results go, under bench/strings, and the decision they serve.
const out = join(root, "bench", "strings", arg("--out", "crossing"));
const decision = arg("--decision", "0065");
const decisionDoc = {
  "0065": "0065-strings-across-the-wall.md",
  "0066": "0066-strings-read-in-place.md",
  "0068": "0068-short-strings-given-back.md",
}[decision];
if (decisionDoc === undefined) throw new Error(`--decision: 0065, 0066 or 0068`);
// The glue the compiler writes, s3b since decision 0065 landed; its
// options measured and not chosen left the compiler, their figures kept in
// the decision and in bench/strings/crossing.
const REF = "s3b";
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

/**
 * A Peras module built under an option, its glue opened so that the edges
 * can lend a slot twice: the lending functions exported, when it has them.
 * @param {string} source @param {string} as its folder
 */
function build(source, as) {
  const name = (source.split("/").pop() ?? "").replace(/\.peras$/, "");
  const dir = join(work, `${name}-${as}`);
  const r = spawnSync(
    perasc,
    ["build", join(root, source), "--allocator", "tlsf", "--out", dir, "--color", "never"],
    { encoding: "utf8" },
  );
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${as}: ${r.stdout}${r.stderr}`);
  const glue = readFileSync(join(dir, `${name}.js`), "utf8");
  const wasm = readFileSync(join(dir, `${name}.wasm`));
  // The module's memory, read by the measure only, as decision 0064's bench-inline.mjs read it.
  const measured = glue.replace(
    "export const __perasHeap = {",
    "export const __perasHeap = {\n  memory: () => $runtime.memory.buffer.byteLength,",
  );
  if (measured === glue) throw new Error(`${as}: no __perasHeap in the glue`);
  const opened = join(dir, `${name}.open.mjs`);
  writeFileSync(
    opened,
    `${measured}\nexport const $open = typeof $lendStr === "function" ? { lend: $lendStr, end: $endStr } : null;\nexport const $inner = typeof $takeStr === "function" ? { wasm: $wasm, runtime: $runtime, take: $takeStr } : null;\n`,
  );
  return {
    js: opened,
    size: {
      wasm: wasm.length,
      wasmGzip: gzipSync(wasm).length,
      glue: glue.length,
      glueGzip: gzipSync(glue).length,
    },
  };
}

/** @param {string} file @param {string} [query] @returns {Promise<unknown>} */
async function load(file, query = "") {
  /** @type {unknown} */
  const loaded = await import(`${pathToFileURL(file).href}${query}`);
  return loaded;
}

/**
 * @typedef {{
 *   len(s: string | Uint8Array): number,
 *   two(a: string, b: string): number,
 *   same(s: string): string,
 *   echo(s: string): string,
 *   grow(s: string, n: number): number,
 *   fail(s: string): number,
 *   __perasHeap: { live(): number },
 *   $open: { lend(text: string, slot: number): number, end(slot: number, h: number): void } | null,
 * }} Edges
 */

// Every text an edge needs: empty, one character of two and of four bytes,
// lone surrogates, a byte order mark at the start, ASCII, accented, long.
const texts = [
  "",
  "a",
  "é",
  "😀",
  "\uD800",
  "abc\uD83Dx",
  "﻿abc",
  "x".repeat(100),
  "àéèùç ".repeat(20),
  `ligne é😀 ${"a".repeat(40)}`.repeat(100),
];

/** @param {() => unknown} f */
const outcome = (f) => {
  try {
    return f();
  } catch (e) {
    return `throws ${e instanceof Error ? e.constructor.name : typeof e}`;
  }
};

/**
 * The edges' results on one module, and what is left alive.
 * @param {Edges} m
 */
function edges(m) {
  const live = m.__perasHeap.live();
  /** @type {unknown[]} */
  const results = [];
  let stops = 0;
  for (const t of texts) {
    results.push(m.len(t), m.two(t, `${t}z`), m.same(t), m.echo(t));
    results.push(m.grow(t, 1 + (t.length % 7) * 40000));
    const stopped = outcome(() => m.fail(t));
    if (typeof stopped === "string") stops += 1;
    results.push(stopped, m.len(t));
  }
  results.push(m.len(new TextEncoder().encode("bytes é")));
  results.push(
    outcome(() => m.len(new Uint8Array([0xff, 0x41]))),
    m.len("after"),
  );
  // An area grown, given one byte, then grown again with accented text.
  results.push(m.len("y".repeat(10000)), m.len("q"), m.len("é".repeat(5000)));
  let lent = "no area";
  if (m.$open !== null) {
    const first = m.$open.lend("first", 0);
    const second = m.$open.lend("second, while the first is lent", 0);
    lent = first === second ? "the same block lent twice" : "a block of its own";
    m.$open.end(0, second);
    m.$open.end(0, first);
    if (m.len("after the nesting") !== 17) lent += ", then wrong";
  }
  return { results, left: m.__perasHeap.live() - live - stops, lent };
}

// The edges' results under the glue before decision 0065 (s0), written once
// by its prototype compiler: the glue keeps every one of them.
const referenceJson = /** @type {unknown} */ (
  JSON.parse(readFileSync(join(root, "bench/strings/edges-s0.json"), "utf8"))
);
const reference = /** @type {unknown[]} */ (referenceJson);
{
  const m = /** @type {Edges} */ (await load(build("bench/strings/edges.peras", REF).js));
  const r = edges(m);
  const same = JSON.stringify(r.results) === JSON.stringify(reference);
  const ok = same && r.left === 0 && r.lent === "a block of its own";
  console.log(
    `${REF}: ${same ? "s0's results" : "results NOT s0's"} (${String(r.results.length)}), ${String(r.left)} block(s) left beyond the calls that stop, ${r.lent}`,
  );
  if (!ok) {
    console.error("decision 0065: the glue does not keep every edge");
    process.exit(1);
  }
}
console.log("decision 0065, step 1: the glue keeps every edge.");
// Decision 0068: d1 and d2 keep every edge, and give s3b's strings of 63, 64
// and 65 bytes, ASCII and accented, on both sides of their bound.
if (decision === "0068") {
  const ref = /** @type {Edges} */ (await load(build("bench/strings/edges.peras", "d0-edges").js));
  const around = [63, 64, 65].flatMap((n) => ["x".repeat(n), `${"x".repeat(n - 2)}é`]);
  const of = (/** @type {Edges} */ m) => around.map((t) => [m.same(t), m.echo(t)]);
  const want = JSON.stringify(of(ref));
  for (const way of /** @type {const} */ (["d1", "d2"])) {
    const b = build("bench/strings/edges.peras", `${way}-edges`);
    writeFileSync(b.js, decodeFloor(readFileSync(b.js, "utf8"), way));
    const m = /** @type {Edges} */ (await load(b.js));
    const r = edges(m);
    const same = JSON.stringify(r.results) === JSON.stringify(reference);
    const bound = JSON.stringify(of(m)) === want;
    console.log(
      `${way}: ${same ? "s0's results" : "results NOT s0's"}, ${bound ? "s3b's strings around the bound" : "strings around the bound NOT s3b's"}, ${String(r.left)} block(s) left`,
    );
    if (!same || !bound || r.left !== 0) {
      console.error(`decision 0068: ${way} does not keep every edge`);
      process.exit(1);
    }
  }
}

// Step 2: the workloads (scripts/strings-runner.mjs, the same in Node and in
// Chromium).
/** @param {string} text */
const sha = (text) => createHash("sha256").update(text).digest("hex").slice(0, 16);
const scale = check ? 100 : 1;
const workloads = makeWorkloads({ scale, blocks, digest: sha });

/** The TypeScript as JavaScript. */
function transpile() {
  const js = ts.transpileModule(readFileSync(join(root, "bench/strings/workloads.ts"), "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  const file = join(work, "workloads-ts.mjs");
  writeFileSync(file, js);
  return file;
}

/** @typedef {{ memory(): number }} Heap */
/** @typedef {{ modules: Workloads[], heap: Heap | null, size: Record<string, number> | null }} Version */

const everyVersion = (
  aa
    ? [REF, `${REF} again`]
    : [
        REF,
        `${REF} again`,
        "s4 floor",
        "h2 floor",
        "h3 floor",
        "h2c floor",
        ...(decision === "0068" ? ["d1 floor", "d2 floor"] : []),
        "typescript",
      ]
).filter((k) => kept.length === 0 || k === REF || kept.includes(k));

// Decision 0066's bound B, in UTF-16 units, read on the profile of X6.
const B = 64;

/**
 * A floor written in WebAssembly text (bench/strings/<name>.wat), assembled
 * by the workspace's own WebAssembly text parser and instantiated with the
 * `wasm:js-string` builtins, behind a module of its own so that it can be
 * loaded twice, and the same in a page, its bytes fetched. s4's floor
 * imports nothing else; h2's, the glue's copy of a long string, s3b's way.
 * @param {string} name
 */
function floor(name) {
  const dir = join(work, name);
  mkdirSync(dir, { recursive: true });
  const wasm = join(dir, `${name}.wasm`);
  const r = spawnSync(
    "cargo",
    [
      "run",
      "-q",
      "--release",
      "-p",
      "perasc-runtime",
      "--example",
      "wat2wasm",
      "--",
      join(root, `bench/strings/${name}.wat`),
      wasm,
    ],
    { encoding: "utf8", cwd: root },
  );
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${name}: ${r.stdout}${r.stderr}`);
  const exported =
    "export const { route, parse, label, labelFr, shout, one, joined } = instance.exports;";
  // h2's glue: encodeInto and TextDecoder over a view kept while the memory
  // does not grow, as s3b keeps its own.
  const glue =
    name === "h2-floor"
      ? `const enc = new TextEncoder();
const dec = new TextDecoder();
let buf = null;
let u8 = null;
const bytesOf = () => { const b = instance.exports.memory.buffer; if (b !== buf) { buf = b; u8 = new Uint8Array(b); } return u8; };
const glue = {
  encode: (s, at, cap) => enc.encodeInto(s, bytesOf().subarray(at, at + cap)).written,
  decode: (at, n) => dec.decode(bytesOf().subarray(at, at + n)),
};
let instance;
`
      : "let instance;\nconst glue = {};\n";
  const heap =
    name === "h2-floor"
      ? "export const __perasHeap = { memory: () => instance.exports.memory.buffer.byteLength };\n"
      : "";
  const instantiate = `({ instance } = await WebAssembly.instantiate(bytes, { glue }, { builtins: ["js-string"], importedStringConstants: "'" }));
${exported}
${heap}`;
  const js = join(dir, `${name}.mjs`);
  writeFileSync(
    js,
    `import { readFileSync } from "node:fs";
${glue}const bytes = readFileSync(new URL("./${name}.wasm", import.meta.url));
${instantiate}`,
  );
  writeFileSync(
    join(dir, `${name}.web.mjs`),
    `${glue}const bytes = await (await fetch(new URL("./${name}.wasm", import.meta.url))).arrayBuffer();
${instantiate}`,
  );
  const bytes = readFileSync(wasm);
  const glueText = name === "h2-floor" ? glue : "";
  return {
    js,
    size: {
      wasm: bytes.length,
      wasmGzip: gzipSync(bytes).length,
      glue: glueText.length,
      glueGzip: glueText === "" ? 0 : gzipSync(glueText).length,
    },
  };
}

/**
 * h3's floor: a glue written by hand that gives a string of at most B units
 * to s4's floor and a longer one to s3b's module, at each call; a function
 * that takes no string (X3) runs s4's floor, whose strings it makes, and one
 * that takes an array (X5 as an array) s3b's. Its own instances of both, by
 * a query of their own; its bytes are the sum of both and its own.
 * @param {string} h0 the reference's module, built
 * @param {Record<string, number>} h0Size
 * @param {Record<string, number>} h1Size
 */
function hybrid(h0, h0Size, h1Size) {
  const dir = join(work, "h3-floor");
  mkdirSync(dir, { recursive: true });
  const toH0 = relative(dir, h0).split("\\").join("/");
  const text = `const q = new URL(import.meta.url).search.replace("?", "&");
const web = typeof process === "undefined";
const h0 = await import(new URL(\`${toH0}?h3\${q}\`, import.meta.url).href);
const h1 = await import(new URL(\`../s4-floor/s4-floor\${web ? ".web" : ""}.mjs?h3\${q}\`, import.meta.url).href);
const B = ${String(B)};
export const route = (k) => (k.length <= B ? h1.route(k) : h0.route(k));
export const parse = (l) => (l.length <= B ? h1.parse(l) : h0.parse(l));
export const label = (i) => h1.label(i);
export const labelFr = (i) => h1.labelFr(i);
export const shout = (t) => (t.length <= B ? h1.shout(t) : h0.shout(t));
export const one = (k) => (k.length <= B ? h1.one(k) : h0.one(k));
export const many = (ks) => h0.many(ks);
export const joined = (t) => (t.length <= B ? h1.joined(t) : h0.joined(t));
export const __perasHeap = h0.__perasHeap;
`;
  const js = join(dir, "h3-floor.mjs");
  writeFileSync(js, text);
  const own = new TextEncoder().encode(text);
  return {
    js,
    size: {
      wasm: (h0Size.wasm ?? 0) + (h1Size.wasm ?? 0),
      wasmGzip: (h0Size.wasmGzip ?? 0) + (h1Size.wasmGzip ?? 0),
      glue: (h0Size.glue ?? 0) + own.length,
      glueGzip: (h0Size.glueGzip ?? 0) + gzipSync(own).length,
    },
  };
}

/**
 * h2c's floor: s3b's build with the copy of a short string made by the
 * module (bench/strings/h2c-floor.wat), over its own instance of s3b's
 * module, whose compiled functions and memory it imports; a long string
 * goes to s3b's wrapper, a string given back to s3b's \`$takeStr\`. X3 and
 * X5 as an array run s3b's module as it is. Its bytes are s3b's and its own.
 * @param {string} h0 the reference's module, built
 * @param {Record<string, number>} h0Size
 */
function copyInModule(h0, h0Size) {
  const own = floor("h2c-floor");
  const dir = join(work, "h2c-floor");
  const toH0 = relative(dir, h0).split("\\").join("/");
  const text = `const q = new URL(import.meta.url).search.replace("?", "&");
const web = typeof process === "undefined";
const h0 = await import(new URL(\`${toH0}?h2c\${q}\`, import.meta.url).href);
const url = new URL("./h2c-floor.wasm", import.meta.url);
const bytes = web
  ? await (await fetch(url)).arrayBuffer()
  : (await import("node:fs")).readFileSync(url);
const { wasm, runtime, take } = h0.$inner;
const { instance } = await WebAssembly.instantiate(
  bytes,
  {
    h0: { memory: runtime.memory, route: wasm.route, parse: wasm.parse, shout: wasm.shout, one: wasm.one, joined: wasm.joined },
    long: { route: h0.route, parse: h0.parse, shout: h0.shout, one: h0.one, joined: h0.joined },
    glue: { take },
  },
  { builtins: ["js-string"] },
);
instance.exports.init(runtime.buf_new(${String(3 * B)}, 1, 0));
export const { route, parse, shout, one, joined } = instance.exports;
export const { label, labelFr, many } = h0;
export const __perasHeap = h0.__perasHeap;
`;
  const js = join(dir, "h2c-floor.mjs");
  writeFileSync(js, text);
  const glue = new TextEncoder().encode(text);
  return {
    js,
    size: {
      wasm: (h0Size.wasm ?? 0) + own.size.wasm,
      wasmGzip: (h0Size.wasmGzip ?? 0) + own.size.wasmGzip,
      glue: (h0Size.glue ?? 0) + glue.length,
      glueGzip: (h0Size.glueGzip ?? 0) + gzipSync(glue).length,
    },
  };
}

/** @type {Record<string, Version>} */
const versions = {};
/** @type {Record<string, string>} */
const files = {};
for (const k of everyVersion) {
  if (k === "typescript") {
    files[k] = transpile();
    versions[k] = { modules: [], heap: null, size: null };
    continue;
  }
  if (k === "s4 floor" || k === "h2 floor") {
    const f = floor(k === "s4 floor" ? "s4-floor" : "h2-floor");
    files[k] = f.js;
    versions[k] = { modules: [], heap: null, size: f.size };
    continue;
  }
  if (k === "h2c floor") {
    const ref = versions[REF];
    const f = copyInModule(files[REF] ?? "", ref?.size ?? {});
    files[k] = f.js;
    versions[k] = { modules: [], heap: null, size: f.size };
    continue;
  }
  if (k === "h3 floor") {
    // Over the reference's build and s4's floor, built once more if s4's is
    // not among the versions timed.
    const h1 = floor("s4-floor");
    const ref = versions[REF];
    const f = hybrid(files[REF] ?? "", ref?.size ?? {}, h1.size);
    files[k] = f.js;
    versions[k] = { modules: [], heap: null, size: f.size };
    continue;
  }
  if (k === "d1 floor" || k === "d2 floor") {
    const b = build("bench/strings/workloads.peras", k.replace(" ", "-"));
    const glue = readFileSync(b.js, "utf8");
    const rewritten = decodeFloor(glue, k === "d1 floor" ? "d1" : "d2");
    writeFileSync(b.js, rewritten);
    files[k] = b.js;
    versions[k] = {
      modules: [],
      heap: null,
      size: {
        ...b.size,
        glue: b.size.glue + rewritten.length - glue.length,
        glueGzip: b.size.glueGzip + gzipSync(rewritten).length - gzipSync(glue).length,
      },
    };
    continue;
  }
  // The reference "again" is it built a second time, in a folder of its own.
  const b = build("bench/strings/workloads.peras", k.replace(" ", "-"));
  files[k] = b.js;
  versions[k] = { modules: [], heap: null, size: b.size };
}
/**
 * What the page of openPage gives the script.
 * @typedef {{
 *   has(k: string, fn: string): boolean,
 *   run(o: { name: string, names: string[], rounds: number, blocks: number, mirror: boolean, runs: number }): ReturnType<typeof runProgram>,
 *   memory(k: string): number | null,
 * }} Bench
 */
/**
 * The page's bench: a function of the page itself, which page.evaluate
 * calls there, its source sent as text; declared here for the types alone.
 * @returns {Bench}
 */
const bench = () =>
  /** @type {{ bench: () => Bench }} */ (/** @type {unknown} */ (globalThis)).bench();

/**
 * Chromium, a page served from this folder and the scripts, which imports
 * scripts/strings-runner.mjs and every version's instances in the order the
 * Node run loads them; its texts are drawn by the same seeded stream, and a
 * part's digest of X4 is FNV-1a instead of SHA-256, which a page computes
 * only asynchronously.
 */
async function openPage() {
  const types = { ".html": "text/html", ".mjs": "text/javascript", ".wasm": "application/wasm" };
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
  /** @type {Record<string, string>} */
  const urls = Object.fromEntries(
    everyVersion.map((k) => [
      k,
      url(
        k === "s4 floor"
          ? join(work, "s4-floor", "s4-floor.web.mjs")
          : k === "h2 floor"
            ? join(work, "h2-floor", "h2-floor.web.mjs")
            : (files[k] ?? ""),
      ),
    ]),
  );
  writeFileSync(
    join(work, "page.html"),
    `<!doctype html><meta charset="utf-8"><script type="module">
import { workloads, runProgram } from "/scripts/strings-runner.mjs";
const fnv = (t) => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16); };
const copies = ${JSON.stringify(copies)};
const urls = ${JSON.stringify(urls)};
const modules = {}, heaps = {};
for (const [copy, order] of copies.entries())
  for (const k of order) {
    const m = await import(urls[k] + (copy === 0 ? "" : "?copy=1"));
    (modules[k] ??= []).push(m);
    if (copy === 0) heaps[k] = m.__perasHeap ?? null;
  }
const all = workloads({ scale: ${String(scale)}, blocks: ${String(blocks)}, digest: fnv });
const api = {
  has: (k, fn) => typeof modules[k]?.[0]?.[fn] === "function",
  run: (o) => runProgram({ ...o, make: all[o.name](), modules, cpu: null, progress: () => {} }),
  memory: (k) => heaps[k]?.memory?.() ?? null,
};
globalThis.bench = () => api;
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

// The instances, loaded in the versions' order, then, under --mirror, again
// in the reverse; a query makes the second import a module of its own. In
// Chromium, the page loads them the same way (openPage).
const copies = mirror ? [everyVersion, [...everyVersion].reverse()] : [everyVersion];
/** @type {Awaited<ReturnType<typeof openPage>> | null} */
const inPage = browser === null ? null : await openPage();
const engineVersion = inPage === null ? null : `Chromium ${inPage.version}`;
if (inPage === null) {
  for (const [copy, order] of copies.entries()) {
    for (const k of order) {
      const v = /** @type {Version} */ (versions[k]);
      const m = /** @type {Workloads & { __perasHeap?: Heap }} */ (
        await load(files[k] ?? "", copy === 0 ? "" : "?copy=1")
      );
      v.modules.push(m);
      if (copy === 0) v.heap = m.__perasHeap ?? null;
    }
  }
}

const commit = spawnSync("git", ["-C", root, "rev-parse", "--short", "HEAD"], {
  encoding: "utf8",
}).stdout.trim();
const rustc = spawnSync("rustc", ["--version"], { encoding: "utf8" }).stdout.trim();
/** @type {Record<string, unknown>} */
const results = {
  decision,
  commit,
  machine: `${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores`,
  node: process.version,
  engine: engineVersion,
  rust: rustc,
  build: "perasc build --allocator tlsf (release compiler)",
  rounds,
  blocks,
  mirror,
  warmup: "two calls a version each round",
  versions: everyVersion,
  programs: {},
};
const md = [
  `Machine: ${String(results.machine)}; Node ${process.version}${engineVersion === null ? "" : `; timed in ${engineVersion}`}; ${rustc}; commit \`${commit}\`; ${String(rounds * blocks)} rounds${blocks > 1 ? `, each 1/${String(blocks)} of the workload (${String(rounds)} × ${String(blocks)} blocks)` : ""}, the order alternating, two calls of warm-up a version each round.`,
  "",
];
const chosen = Object.keys(workloads).filter(
  (p) => only.length === 0 || only.some((o) => p === o || p.startsWith(`${o}-`)),
);
let mismatch = false;
for (const name of chosen) {
  // A floor takes part only in the workloads it holds (s4: not X5 as an array).
  const fn = needs(name);
  /** @type {string[]} */
  const names = [];
  for (const k of everyVersion) {
    const has =
      inPage === null
        ? typeof (
            /** @type {Record<string, unknown> | undefined} */ (versions[k]?.modules[0])?.[fn]
          ) === "function"
        : await inPage.page.evaluate(([k, fn]) => bench().has(k, fn), [k, fn]);
    if (has) names.push(k);
  }
  // 1. The same result, twice, as the reference's, before any time is taken, by every
  // instance; 2. the time. Under --check, one round at a hundredth of the
  // sizes, through every line that makes the tables (finding M060).
  const runs = aa ? 3 : 1;
  const o = { name, names, rounds, blocks, mirror, runs };
  /** @type {ReturnType<typeof runProgram>} */
  let got;
  if (inPage === null) {
    const make = workloads[name]?.();
    if (make === undefined) continue;
    got = runProgram({
      ...o,
      make,
      modules: Object.fromEntries(names.map((k) => [k, versions[k]?.modules ?? []])),
      cpu: () => {
        const c = process.cpuUsage();
        return (c.user + c.system) / 1000;
      },
      progress: (line) => {
        process.stdout.write(`\r${line}`);
      },
    });
    process.stdout.write("\n");
  } else {
    console.log(`${name}: timed in ${String(engineVersion)}…`);
    got = await inPage.page.evaluate((o) => bench().run(o), o);
  }
  if (got.mismatch.length > 0) {
    for (const line of got.mismatch) console.error(line);
    mismatch = true;
    continue;
  }
  console.log(`${name}: every version gives ${REF}'s result twice.`);
  /** @type {Record<string, unknown>[]} */
  const series = [];
  for (const [run, { times, cpu, wall }] of got.series.entries()) {
    const short = shortest(times);
    if (!check && short < 2)
      console.warn(`${name}: a block of ${short.toFixed(2)} ms, under the floor of 2 ms`);
    /** @type {Record<string, unknown>} */
    const row = {};
    md.push(`### ${name}${runs > 1 ? `, A/A run ${String(run + 1)}` : ""}`, "");
    md.push(
      `| Version | ms, median | / ${REF}, median (95 % interval) | / TypeScript, median (95 % interval) | CPU / wall | Memory at the end | .wasm (gzip) | Glue (gzip) |`,
      "| --- | --: | --- | --- | --: | --: | --: | --: |",
    );
    for (const k of names) {
      const r = bootstrapMedian(ratios(times[k] ?? [], times[REF] ?? []));
      const t = times.typescript ? bootstrapMedian(ratios(times[k] ?? [], times.typescript)) : null;
      const v = versions[k];
      const memory =
        inPage === null
          ? (v?.heap?.memory() ?? null)
          : await inPage.page.evaluate((k) => bench().memory(k), k);
      const load = cpu === null ? null : (cpu[k] ?? 0) / (wall[k] ?? 1);
      row[k] = {
        times: times[k],
        median: median(times[k] ?? []),
        toReference: r,
        toTypeScript: t,
        cpuOverWall: load,
        memory,
        size: v?.size ?? null,
      };
      const iv = (/** @type {{ median: number, low: number, high: number }} */ x) =>
        `${x.median.toFixed(3)} (${x.low.toFixed(3)} to ${x.high.toFixed(3)})`;
      md.push(
        `| ${k} | ${median(times[k] ?? []).toFixed(2)} | ${iv(r)} | ${t ? iv(t) : "–"} | ${load === null ? "–" : load.toFixed(2)} | ${memory === null ? "–" : `${String(memory / 1024)} KiB`} | ${v?.size ? `${String(v.size.wasm)} (${String(v.size.wasmGzip)})` : "–"} | ${v?.size ? `${String(v.size.glue)} (${String(v.size.glueGzip)})` : "–"} |`,
      );
    }
    md.push("");
    series.push(row);
  }
  if (aa) {
    const controls = series.map(
      (s) =>
        /** @type {{ toReference: { median: number, low: number, high: number, halfWidth: number } } | undefined} */ (
          s[`${REF} again`]
        )?.toReference ?? {
          median: Number.NaN,
          low: Number.NaN,
          high: Number.NaN,
          halfWidth: Number.NaN,
        },
    );
    const halves = controls.map((c) => c.halfWidth);
    // A bias (finding M061): when every run's control leaves out 1, the
    // distance of the median of their medians to 1; it widens every
    // interval of the program, both ways, before a threshold is read.
    const biased = controls.every((c) => c.low > 1 || c.high < 1);
    const bias = biased ? Math.abs(median(controls.map((c) => c.median)) - 1) : 0;
    const largest = Math.max(...halves);
    /** @type {Record<string, unknown>} */ (results.noise ??= {})[name] = {
      halfWidth: largest,
      bias,
      margin: largest + bias,
    };
    md.push(
      `Smallest detectable effect for ${name} at ${String(rounds * blocks)} rounds: ${largest.toFixed(4)}, the largest half-width of three A/A runs; bias ${bias.toFixed(4)}${biased ? ", every run's control leaving out 1" : ""}; margin ${(largest + bias).toFixed(4)}.`,
      "",
    );
    console.log(
      `${name}: A/A half-widths ${halves.map((h) => h.toFixed(4)).join(", ")}; bias ${bias.toFixed(4)}; margin ${(largest + bias).toFixed(4)}`,
    );
  }
  /** @type {Record<string, unknown>} */ (results.programs)[name] = series;
}
await inPage?.close();
if (mismatch) {
  console.error(`decision ${decision}: a version does not give ${REF}'s result`);
  process.exit(1);
}
if (!check) {
  mkdirSync(out, { recursive: true });
  const tag = `${blocks > 1 ? `-b${String(blocks)}` : ""}${mirror ? "-m" : ""}${browser === null ? "" : `-${browser}`}`;
  const json = `${aa ? "aa" : "results"}${tag}.json`;
  const flags = `${aa ? " --aa" : ""}${blocks > 1 ? ` --blocks ${String(blocks)}` : ""}${mirror ? " --mirror" : ""}${browser === null ? "" : ` --browser ${browser}`}${kept.length > 0 ? ` --versions "${kept.join(",")}"` : ""}${only.length > 0 ? ` --only ${only.join(",")}` : ""}${decision === "0065" ? "" : ` --decision ${decision}`}${arg("--out", "crossing") === "crossing" ? "" : ` --out ${arg("--out", "crossing")}`}`;
  // Every raw time to the nanosecond, past the clock's resolution, so that a
  // file stays under check-size's limit (finding M052).
  /** @param {string} _ @param {unknown} v @returns {unknown} */
  const toTheNanosecond = (_, v) =>
    typeof v === "number" && !Number.isInteger(v) ? Math.round(v * 1e6) / 1e6 : v;
  writeFileSync(join(out, json), `${JSON.stringify(results, toTheNanosecond)}\n`);
  writeFileSync(
    join(out, `${aa ? "AA" : "RESULTS"}${tag}.md`),
    `# Strings across the wall${aa ? ": the noise first" : ""}\n\nGenerated by \`node scripts/bench-strings.mjs${flags}\`, for [decision ${decision}](../../../docs/en/decisions/${decisionDoc}); every round's raw time is in [${json}](${json}).\n\n${md.join("\n")}`,
  );
}
console.log(md.join("\n"));
