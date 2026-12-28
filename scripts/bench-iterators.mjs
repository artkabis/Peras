// Decision 0094, chains, walks and pairs: its registered measure.
// bench/iterators/programs.ts is the TypeScript; today.peras its port by c0,
// k0, p0 and e0; new.peras by what the decision brings; loops.peras the loops
// written by hand; frame.peras the chains that must make no block. In one
// process:
//   1. Right: each program equal to TypeScript's, owned on both allocators, no
//      block left, and managed, in debug and for production; then --seeds
//      chains drawn (2,000), their steps quiet or not, against the same chain
//      in JavaScript: what each gives, the order of its effects, where it
//      stops. The ceiling c3, one loop whatever the steps do, must differ.
//   2. Ease: the tokens changed from the TypeScript (an edit distance), and
//      the tokens written, program by program.
//   3. Memory and bytes: frame.peras builds; the owned module of each program
//      alone, and what running it makes its memory grow by; its managed module
//      minified and compressed.
//   4. Speed, production builds: TypeScript, today's, each option and the
//      loops, TypeScript, today's and the loops twice (the A/A), in an order
//      drawn at each round, so that no version always follows the same one and
//      collects its garbage; --rounds rounds (21) in --runs runs (3), every
//      version loaded again at each, in a drawn order too (M061); a sample as
//      many calls as make three milliseconds, each call's result checked; a
//      bootstrap's 95 % interval (scripts/stats.mjs).
//   5. The instructions V8 writes for each owned program, beside those of the
//      loop by hand: where they are the same, one is the other's time, which
//      no clock can say to 5 %, a loop of 1 ms taking 0.9 to 1.6 from one
//      instance to the next (M108).
//   6. The bounds registered, K3 and K4, and the choice, judged here; a
//      program one of whose references spreads wider than a bound's margin is
//      timed again in more runs, up to twice as many.
// c2, counted in a managed module, is perasc's own; the options measured and
// not chosen left it when the decision landed, and are built with perasc at
// PROTO, the last commit that held them.
//
// Usage: node scripts/bench-iterators.mjs [--check] [--rounds N] [--runs N]
//          [--seeds N] [--perasc path] [--report]
//        --check: 10^4 elements, 200 seeds, one round, today's compiler alone
//        under every name, nothing written. --report: the report written again
//        from the rounds of results.json, nothing timed.
// Writes bench/iterators/results.json (every round's time) and RESULTS.md,
// unless --check.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import ts from "typescript";
import { minify } from "vite";
import { protoCompiler } from "./proto-compiler.mjs";
import { bootstrapMedian, draws, median, ratios } from "./stats.mjs";

const PROTO = "f89d26aca79750d72bb968060e97e6611999f1f5";

const argv = process.argv.slice(2);
const valued = ["--rounds", "--runs", "--seeds", "--perasc"];
for (const [i, a] of argv.entries())
  if (
    a !== "--check" &&
    a !== "--report" &&
    !valued.includes(a) &&
    !valued.includes(argv[i - 1] ?? "")
  )
    throw new Error(`bench-iterators: unknown argument ${a}`);
const arg = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? (argv[i + 1] ?? fallback) : fallback;
};
const check = argv.includes("--check");
const ROUNDS = check ? 1 : Number(arg("--rounds", "21"));
const RUNS = check ? 1 : Number(arg("--runs", "3"));
const SEEDS = Number(arg("--seeds", check ? "200" : "2000"));
const SIZE = check ? 10000 : 1000000;
const root = join(import.meta.dirname, "..");
const perasc = arg("--perasc", join(root, "target", "release", "perasc"));
const proto = check ? perasc : protoCompiler(PROTO);
const dir = join(root, "bench", "iterators");
const work = join(root, "target", "bench-iterators");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
const read = (/** @type {string} */ name) => readFileSync(join(dir, name), "utf8");
/** A run already made. @typedef {{ commit: string, machine: string, node: string, runs: number, rounds: number, right: Record<string, string>, frame: Record<"c0" | "c1" | "c2", string>, ease: Record<string, Record<string, { changed: number, written: number }>>, bytes: Record<string, Record<string, number>>, grown: Record<string, Record<string, number>>, times: Record<string, Record<string, number[][]>> }} Saved */
const saved = argv.includes("--report")
  ? /** @type {Saved} */ (JSON.parse(read("results.json")))
  : undefined;

/** @param {string} cmd @param {string[]} args @param {Record<string, string>} [env] */
function sh(cmd, args, env = {}) {
  const r = spawnSync(cmd, args, {
    encoding: "utf8",
    cwd: root,
    env: { ...process.env, ...env },
    maxBuffer: 1 << 26,
  });
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
}

/** The parts of the decision, and the programs of each. */
const PARTS = /** @type {const} */ ({
  "P1, the papers' own": ["squares", "evens", "maps", "filters"],
  "P2, what programs write": ["tags", "named", "kept", "lines", "first", "twice"],
  "P3, small arrays": ["small"],
  "P4, functions called": ["called"],
  "P5, walks and pairs": ["values", "keys", "pairs", "places"],
  "P6, forEach": ["each"],
});
const PROGRAMS = Object.values(PARTS).flat();
/** @typedef {typeof PROGRAMS[number]} Program */
/** @typedef {Record<Program, (text: string) => number> & { setup(n: number): number, __perasHeap?: { live(): number } }} Module */
const TEXT = Array.from({ length: SIZE / 10 }, (_, i) =>
  i % 5 === 0 ? "   " : `  line ${String(i % 1000)} `,
).join("\n");
/** @param {Module} m @param {Program} p */
const call = (m, p) => (p === "lines" ? m[p](TEXT) : /** @type {() => number} */ (m[p])());
/** @param {string} file @param {string} [query] @returns {Promise<unknown>} */
const load = async (file, query = "") => {
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(file).href + query);
  return loaded;
};
/** @param {string} file @param {string} [query] @returns {Promise<Module>} */
const loadPrograms = async (file, query = "") => {
  const m = /** @type {Module} */ (await load(file, query));
  m.setup(SIZE);
  return m;
};

const js = ts.transpileModule(read("programs.ts"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
for (const name of ["ts", "ts-again"]) writeFileSync(join(work, `${name}.mjs`), js);

/** What PROTO is told to build; nothing for today's compiler. @typedef {{ chain?: string, loop?: string }} Option */
/** The module's JavaScript. @param {string} tag @param {string} text @param {string} ext @param {string} allocator @param {Option} [option] */
function build(tag, text, ext, allocator, option = {}) {
  const out = join(work, tag);
  mkdirSync(out, { recursive: true });
  const file = join(out, `m${ext}`);
  writeFileSync(file, text);
  const by = option.chain === undefined ? perasc : proto;
  sh(by, ["build", file, "--out", out, "--color", "never", "--allocator", allocator], {
    PERAS_PROTO_CHAIN: option.chain ?? "",
    PERAS_PROTO_LOOP: option.loop ?? "w1",
  });
  return join(out, "m.js");
}
const today = read("today.peras");
const brought = read("new.peras");
const byHand = read("loops.peras");
const BUILDS = /** @type {[string, string, string][]} */ ([
  ["debug", "debug", ".peras"],
  ["production", "tlsf", ".peras"],
  ["managed, debug", "debug", ".apeiron"],
  ["managed", "tlsf", ".apeiron"],
]);
/** What is built of each: the port, its option. @type {[string, string, Option][]} */
const FORMS = [
  ["today", today, { chain: "c0" }],
  ["c1", brought, { chain: "c1" }],
  ["c2", brought, {}],
  ["loops", byHand, {}],
];

// 1. Right.
const reference = await loadPrograms(join(work, "ts.mjs"));
/** @type {Record<string, string>} */
const right = {};
for (const [mode, allocator, ext] of saved === undefined ? BUILDS : [])
  for (const [name, text, option] of FORMS) {
    const tag = `right-${name}-${mode.replace(", ", "-")}`;
    const m = await loadPrograms(build(tag, text, ext, allocator, option));
    const before = m.__perasHeap?.live();
    for (const p of PROGRAMS)
      if (call(m, p) !== call(reference, p)) throw new Error(`${name}, ${mode}: ${p} differs`);
    if (m.__perasHeap?.live() !== before) throw new Error(`${name}, ${mode}: a block is left`);
    right[`${name}, ${mode}`] = `${String(PROGRAMS.length)} programs equal`;
  }

/** Chains drawn: the same text in both languages, but for a few words. */
const HEAD = {
  js: `const trace = [];
let scale = 2;
const table = [5, 0, 7, 1, 3, 9, 2, 4];
const at = (x) => { if (x < 0 || x >= table.length) throw new RangeError("out"); return table[x]; };
const twice = (x) => x + x;
const odd = (x) => { if (x < 0) return false; return x % 2 == 1; };
const noted = (x) => { trace.push(x); return x; };
const bump = (x) => { scale = scale + 1; return x + scale; };
const said = (t) => { trace.push(t.length); return t; };
export const start = () => { trace.length = 0; scale = 2; return 0; };
export const traced = () => trace.join(",") + "|" + scale;
`,
  peras: `let trace: Array<i32> = [];
let scale = 2;
let table: Array<i32> = [5, 0, 7, 1, 3, 9, 2, 4];
fn at(x: i32): i32 {
  return table[x];
}
fn twice(x: i32): i32 {
  return x + x;
}
fn odd(x: i32): bool {
  if (x < 0) {
    return false;
  }
  return x % 2 == 1;
}
export fn noted(x: i32): i32 {
  trace.push(x);
  return x;
}
fn bump(x: i32): i32 {
  scale = scale + 1;
  return x + scale;
}
fn said(t: String): String {
  trace.push(t.length);
  return t.copy();
}
export fn start(): i32 {
  while (trace.length > 0) {
    trace.pop();
  }
  scale = 2;
  return 0;
}
export fn traced(): String {
  return trace.map((x) => x.toString()).join(",") + "|" + scale.toString();
}
`,
};
/** @param {number} seed */
function drawn(seed) {
  const next = draws(seed);
  const pick = (/** @type {readonly string[]} */ xs) => xs[Math.floor(next() * xs.length)] ?? "";
  const small = () => String(Math.floor(next() * 6));
  /** A number made of `x`, quiet two times in three. */
  const value = () =>
    pick([
      `x + ${small()}`,
      `x * ${small()}`,
      `x - k`,
      `x * scale`,
      "twice(x)",
      "x",
      "noted(x)",
      `noted(x + ${small()})`,
      "at(x)",
      "bump(x)",
    ]);
  const test = () =>
    pick([
      `x > ${small()}`,
      "x % 2 == 0",
      `x != ${small()}`,
      "odd(x)",
      "x < k",
      `noted(x) > ${small()}`,
      "at(x) > 2",
      `bump(x) > ${small()}`,
    ]);
  const step = () =>
    pick([
      `.map((x) => ${value()})`,
      `.map((x, i) => x + i)`,
      `.filter((x) => ${test()})`,
      `.filter((x, i) => i % 2 == 0 || ${test()})`,
    ]);
  const steps = Array.from({ length: Math.floor(next() * 4) + 1 }, step).join("");
  const chain = `${pick(["xs", "xs", "xs", "ys"])}${steps}`;
  const text = (/** @type {string} */ e) => `return ${e}.toString();`;
  // Texts, made, read and kept: what each step holds is given back once.
  const word = () => pick(["t + p", 't + "b"', "t", '"<" + t', "said(t)", "t.toUpperCase()"]);
  const long = () =>
    pick(["t.length > 1", 't != "1p"', "t.length % 2 == 0", 'said(t) != "2"', "t != p"]);
  const wordStep = () =>
    pick([
      `.map((t) => ${word()}.trim())`,
      `.map((t, i) => t + i.toString())`,
      `.filter((t) => ${long()})`,
    ]);
  const words = `ts${Array.from({ length: Math.floor(next() * 3) + 1 }, wordStep).join("")}`;
  const end = pick([
    `return ${words}.join(p);`,
    `return ${words}.map((t) => ${word()}.trim()).join(", ");`,
    `return ${words}.reduce((a, t) => a + ${word()}, p.copy());`,
    `return ${words}.reduce((a, t) => a + t, p);`,
    `return ${words}.find((t) => ${long()}).unwrapOr("none");`,
    `const us = ${words}.filter((t) => ${long()}); return us.join("|") + us.length.toString();`,
    `let s = ""; for (const t of ${words}) { if (${long()}) { continue; } s = s + ${word()}; } return s;`,
    `let s = "s" + p; ${words}.forEach((t, i) => { if (${long()}) { return; } s = s + t + i.toString(); }); return s;`,
    `let us = ts; for (const [i, t] of us.entries()) { us[i] = t + "!"; if (${long()}) { us[0] = "z" + p; } trace.push(t.length); } return us.join(" ");`,
    text(`${chain}.length`),
    text(`${chain}.reduce((a, x) => a + ${value()}, 0)`),
    text(`${chain}.findIndex((x) => ${test()})`),
    `if (${chain}.some((x) => ${test()})) { return "yes"; } return "no";`,
    `if (${chain}.every((x) => ${test()})) { return "yes"; } return "no";`,
    `return ${chain}.map((x) => x.toString()).join("-");`,
    `if (k > 2 && ${chain}.some((x) => ${test()})) { return "yes"; } return "no";`,
    `if (k > 2 || ${chain}.every((x) => ${test()})) { return "yes"; } return "no";`,
    `let n = 0; while (n < 3 && ${chain}.map((x) => x + n).filter((x) => x > 4).length < 2) { n = n + 1; } return n.toString();`,
    `const zs = ${chain}.map((x) => ${value()}); return zs.map((x) => x.toString()).join(";");`,
    `const zs = ${chain}.filter((x) => ${test()}); return zs.map((x) => x.toString()).join(";");`,
    `let s = 0; for (const x of ${chain}) { if (${test()}) { break; } s = s + ${value()}; } return s.toString();`,
    `let s = 0; ${chain}.forEach((x, i) => { if (${test()}) { return; } s = s + ${value()} * i; }); return s.toString();`,
    `let s = 0; for (const x of ${chain}) { scale = scale + 1; s = s + x; } return s.toString();`,
    `let s = 0; for (const [i, x] of ${chain}.entries()) { s = s + ${value()} * i; } return s.toString();`,
  ]);
  const own = `let ys = xs.map((x) => x + 1); const k = ${small()}; ys.push(k);`;
  return `${own} const p = k.toString() + "p"; const ts = xs.map((x) => x.toString()); if (p == "" && ts.length > 9) { return p; } ${end}`;
}
const PER_MODULE = 100;
/** @typedef {Record<string, (xs: Int32Array | number[]) => string> & { start(): number, noted(x: number): number, traced(): string, __perasHeap?: { live(): number } }} Drawn */
const DATA = [[], [3], [0, 1, 2, 3, 4, 5, 6, 7], [7, 9, 2, 2, 5, 1], [-1, 4, 8, 0]];
/** What a chain gives on each array, its effects and where it stops. @param {Drawn} m @param {string} name @param {boolean} owned */
const told = (m, name, owned) =>
  DATA.map((xs) => {
    m.start();
    /** @type {string} */
    let gave;
    try {
      gave = m[name]?.(owned ? Int32Array.from(xs) : [...xs]) ?? "";
    } catch {
      gave = "stopped";
    }
    return `${gave}|${m.traced()}`;
  }).join("\n");
/** @type {Record<string, number>} */
const differ = {};
for (let from = 0; saved === undefined && from < SEEDS; from += PER_MODULE) {
  const seeds = Array.from({ length: Math.min(PER_MODULE, SEEDS - from) }, (_, i) => from + i + 1);
  const bodies = seeds.map(drawn);
  const file = join(work, `drawn-${String(from)}.mjs`);
  const inJs = bodies.map(
    (b, i) =>
      `export const f${String(i)} = (xs) => { ${b.replace(/\.unwrapOr\(/, " ?? (").replace(".copy()", "")} };`,
  );
  writeFileSync(file, HEAD.js + inJs.join("\n"));
  const wanted = /** @type {Drawn} */ (await load(file));
  const text =
    HEAD.peras +
    bodies.map((b, i) => `export fn f${String(i)}(xs: Array<i32>): String {\n  ${b}\n}\n`).join("");
  for (const [mode, allocator, ext] of BUILDS)
    for (const chain of ["c0", "c1", "c2", "c3"]) {
      const tag = `drawn-${String(from)}-${chain}-${mode.replace(", ", "-")}`;
      /** @type {string} */
      let out;
      try {
        out = build(tag, text, ext, allocator, chain === "c2" ? {} : { chain, loop: "w2" });
      } catch (error) {
        // One loop that gives a text away before its steps read it: refused
        // whole by the verifier, one more way the ceiling is wrong.
        if (chain !== "c3" || !String(error).includes("the IR verifier rejected")) throw error;
        const key = `${chain}, ${mode}`;
        differ[key] = (differ[key] ?? 0) + String(error).split("fn f").length - 1;
        continue;
      }
      const m = /** @type {Drawn} */ (await load(out));
      // The trace's own block first: it stays.
      m.noted(1);
      m.start();
      const before = m.__perasHeap?.live();
      for (const [i, seed] of seeds.entries()) {
        const name = `f${String(i)}`;
        const [got, want] = [told(m, name, ext === ".peras"), told(wanted, name, false)];
        if (got === want) continue;
        const key = `${chain}, ${mode}`;
        differ[key] = (differ[key] ?? 0) + 1;
        if (chain !== "c3")
          throw new Error(
            `seed ${String(seed)}, ${key}: ${bodies[i] ?? ""}\n${got}\nfor JavaScript's\n${want}`,
          );
      }
      m.start();
      if (m.__perasHeap?.live() !== before) throw new Error(`${tag}: a block is left`);
    }
}
for (const [mode] of check || saved !== undefined ? [] : BUILDS)
  if (differ[`c3, ${mode}`] === undefined)
    throw new Error(
      `the ceiling, ${mode}: no drawn chain differs, the draw does not reach the rule`,
    );
right["chains drawn"] = check
  ? `${String(SEEDS)} equal to JavaScript's in the four builds`
  : `${String(SEEDS)} equal to JavaScript's under c0, c1 and c2, in the four builds; under c3, ${BUILDS.map(([m]) => `${String(differ[`c3, ${m}`])} differ or are refused (${m})`).join(", ")}`;
Object.assign(right, saved?.right);

// 2. Ease, and 3. memory and bytes.
/** @param {string} text */
const tokensOf = (text) =>
  text
    .replace(/\/\/[^\n]*/g, "")
    .match(/"(\\.|[^"])*"|0x[0-9a-fA-F]+|[0-9]+(\.[0-9]+)?|[A-Za-z_$][A-Za-z0-9_$]*|[^\s\w]/g) ??
  [];
/** @param {string[]} a @param {string[]} b */
function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row.push(
        Math.min(
          (prev[j] ?? 0) + 1,
          (row[j - 1] ?? 0) + 1,
          (prev[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
        ),
      );
    prev = row;
  }
  return prev[b.length] ?? 0;
}
/** The text of a program. @param {string} text @param {string} name */
const program = (text, name) =>
  new RegExp(`export (?:fn|function) ${name}\\([^]*?\\n\\}\\n`).exec(text)?.[0] ?? "";
const typescript = read("programs.ts");
/** What a program needs around it: the data, and what it calls. @param {string} text @param {string} p */
const alone = (text, p) => {
  const own = program(text, p);
  const start = text.slice(0, text.indexOf("\nexport fn squares"));
  const helpers = ["even", "taxed", "stock"]
    .filter((h) => own.includes(`${h}(`))
    .map((h) => new RegExp(`\\nfn ${h}\\([^]*?\\n\\}\\n`).exec(text)?.[0] ?? "");
  return `${start}\n${helpers.join("")}\n${own}`;
};
/** @type {Record<string, Record<string, { changed: number, written: number }>>} */
const ease = {};
/** @type {Record<string, Record<string, number>>} */
const bytes = {};
/** What running a program makes its module's memory grow by, beyond its data,
 * in KiB. @type {Record<string, Record<string, number>>} */
const grown = {};
/** @typedef {{ instance: { exports: Record<string, { buffer: ArrayBuffer }> } }} Made */
/** The WebAssembly global, typed for what this script uses. */
const wasmGlobal = /** @type {unknown} */ (Reflect.get(globalThis, "WebAssembly"));
const wasm = /** @type {{ instantiate: (...given: unknown[]) => Promise<Made> }} */ (wasmGlobal);
/** @param {string} file @param {Program} p */
async function growth(file, p) {
  const { instantiate } = wasm;
  /** @type {Made | undefined} */
  let made;
  wasm.instantiate = async (...given) => (made = await instantiate.apply(wasm, given));
  const m = await loadPrograms(file);
  wasm.instantiate = instantiate;
  if (made === undefined) throw new Error(`${file}: no instance seen`);
  const memory = made.instance.exports["peras_rt.memory"];
  if (memory === undefined) throw new Error(`${file}: no memory seen`);
  // The text `lines` is given, copied in by the loader, is its data too.
  const before = memory.buffer.byteLength + (p === "lines" ? TEXT.length : 0);
  if (call(m, p) !== call(reference, p)) throw new Error(`${file}: ${p} differs`);
  return Math.max(0, Math.round((memory.buffer.byteLength - before) / 1024));
}
for (const p of saved === undefined ? PROGRAMS : []) {
  const wanted = tokensOf(program(typescript, p));
  ease[p] = Object.fromEntries(
    Object.entries({ today, new: brought, loops: byHand }).map(([name, text]) => {
      const tokens = tokensOf(program(text, p));
      return [name, { changed: distance(wanted, tokens), written: tokens.length }];
    }),
  );
  /** @type {Record<string, number>} */
  const sizes = {};
  /** @type {Record<string, number>} */
  const grows = {};
  for (const [name, text, option] of /** @type {[string, string, Option][]} */ ([
    ["today", today, { chain: "c0" }],
    ["c2", brought, {}],
    ["loops", byHand, {}],
  ])) {
    const file = build(`size-${name}-${p}`, alone(text, p), ".peras", "tlsf", option);
    sizes[name] = readFileSync(file.replace(/js$/, "wasm")).length;
    grows[name] = await growth(file, p);
  }
  grown[p] = grows;
  for (const [name, text, option] of /** @type {[string, string, Option][]} */ ([
    ["managed today", today, { chain: "c0" }],
    ["managed w1", brought, { chain: "c2", loop: "w1" }],
    ["managed w2", brought, {}],
  ])) {
    const tag = `size-${name.replace(" ", "-")}-${p}`;
    const file = build(tag, alone(text, p), ".apeiron", "tlsf", option);
    const { code } = await minify("m.js", readFileSync(file, "utf8"));
    sizes[name] = gzipSync(code, { level: 9 }).length;
  }
  bytes[p] = sizes;
}
/** Whether the frame rule takes the chains, under an option. @param {string} chain */
const framed = (chain) => {
  try {
    const option = chain === "c2" ? {} : { chain };
    build(`frame-${chain}`, read("frame.peras"), ".peras", "tlsf", option);
    return "builds";
  } catch (error) {
    return String(error).includes("E0252") ? "refused, E0252" : `fails: ${String(error)}`;
  }
};
Object.assign(ease, saved?.ease);
Object.assign(bytes, saved?.bytes);
Object.assign(grown, saved?.grown);
const frame = saved?.frame ?? { c0: framed("c0"), c1: framed("c1"), c2: framed("c2") };
if (frame.c2 !== "builds") throw new Error(`frame.peras under c2: ${frame.c2}`);

// 4. Speed.
/** The file of each version timed. @type {[string, string][]} */
const versions = [
  ["TypeScript", join(work, "ts.mjs")],
  ["TypeScript′", join(work, "ts-again.mjs")],
];
for (const [name, text, ext, option] of /** @type {[string, string, string, Option][]} */ ([
  ["c0", today, ".peras", { chain: "c0" }],
  ["c0′", today, ".peras", { chain: "c0" }],
  ["c1", brought, ".peras", { chain: "c1" }],
  ["c2", brought, ".peras", {}],
  ["loop", byHand, ".peras", {}],
  ["loop′", byHand, ".peras", {}],
  ["managed c0", today, ".apeiron", { chain: "c0" }],
  ["managed c0′", today, ".apeiron", { chain: "c0" }],
  ["managed c2, w1", brought, ".apeiron", { chain: "c2", loop: "w1" }],
  ["managed c2, w2", brought, ".apeiron", {}],
  ["managed loop", byHand, ".apeiron", {}],
  ["managed loop′", byHand, ".apeiron", {}],
])) {
  const file = build(
    `time-${name.replace("′", "-b").replace(/[ ,]+/g, "-")}`,
    text,
    ext,
    "tlsf",
    option,
  );
  if (ext === ".apeiron" && readFileSync(file, "utf8").includes("$ov("))
    throw new Error("a debug build is timed (M084)");
  versions.push([name, file]);
}
const names = versions.map(([n]) => n);
/** @type {Record<string, Record<string, number[][]>>} */
const times =
  saved?.times ??
  Object.fromEntries(PROGRAMS.map((p) => [p, Object.fromEntries(names.map((n) => [n, []]))]));
const wanted = Object.fromEntries(PROGRAMS.map((p) => [p, call(reference, p)]));
const order = draws(94);
/** @template T @param {readonly T[]} xs @returns {T[]} */
const shuffled = (xs) =>
  xs
    .map((x) => ({ x, at: order() }))
    .sort((a, b) => a.at - b.at)
    .map(({ x }) => x);
let runs = 0;
/** One run of `programs`, every version loaded again: two instances of one
 * module do not time alike, by their place in the loading (M061).
 * @param {readonly Program[]} programs */
async function timedRun(programs) {
  runs += 1;
  /** @type {Record<string, Module>} */
  const timed = {};
  for (const [name, file] of shuffled(versions))
    timed[name] = await loadPrograms(file, `?run=${String(runs)}`);
  for (const p of programs) {
    const t = times[p] ?? {};
    for (const n of names) t[n]?.push([]);
    // The calls of a sample, as many as make three milliseconds, the same for
    // a version and its twin: found in the second round, none kept before the
    // fifth.
    /** @type {Record<string, number>} */
    const calls = {};
    for (let round = -4; round < ROUNDS; round++) {
      for (const n of shuffled(names)) {
        const m = timed[n];
        if (m === undefined) continue;
        const k = calls[n.replace("′", "")] ?? 1;
        let equal = true;
        const from = performance.now();
        for (let i = 0; i < k; i++) equal = call(m, p) === wanted[p] && equal;
        const ms = (performance.now() - from) / k;
        if (!equal) throw new Error(`${n}: ${p} differs, round ${String(round)}`);
        if (round >= 0) t[n]?.at(-1)?.push(ms);
        else if (round === -3 && !n.endsWith("′"))
          calls[n] = Math.min(64, Math.max(1, Math.ceil(3 / ms)));
      }
    }
  }
}
/** Each ratio once for the rounds it has.
 * @type {Map<string, ReturnType<typeof bootstrapMedian> & { runs: number[] }>} */
const known = new Map();
/** @param {string} p @param {string} a @param {string} b */
const ratio = (p, a, b) => {
  const x = times[p]?.[a] ?? [];
  const y = times[p]?.[b] ?? [];
  const key = [p, a, b, x.length].join("|");
  const found = known.get(key) ?? {
    ...bootstrapMedian(ratios(x.flat(), y.flat())),
    runs: x.map((r, i) => median(ratios(r, y[i] ?? []))),
  };
  known.set(key, found);
  return found;
};
/** How far a reference timed twice is from itself, its A/A. @param {string} p @param {string} of */
const spread = (p, of) => {
  const twin = ratio(p, `${of}′`, of);
  return Math.max(twin.high - 1, 1 - twin.low);
};
for (let run = 0; saved === undefined && run < RUNS; run++) await timedRun(PROGRAMS);
// "Undetermined there and measured again with more rounds": while a reference
// spreads wider than the bounds' margin, and at most twice as many runs.
const wide = (/** @type {readonly Program[]} */ ps) =>
  ps.filter((p) =>
    ["TypeScript", "c0", "loop", "managed c0", "managed loop"].some((of) => spread(p, of) > 0.05),
  );
for (
  let again = check || saved !== undefined ? [] : wide(PROGRAMS);
  again.length > 0 && runs < 2 * RUNS;
) {
  await timedRun(again);
  again = wide(again);
}
const OWNED = /** @type {[string, string][]} */ ([
  ["c0′", "c0"],
  ["c1", "c0"],
  ["c2", "c0"],
  ["c2", "c1"],
  ["c2", "loop"],
  ["c2", "TypeScript"],
]);
const MANAGED = /** @type {[string, string][]} */ ([
  ["managed c0′", "managed c0"],
  ["managed c2, w1", "managed c0"],
  ["managed c2, w2", "managed c0"],
  ["managed c2, w2", "managed c2, w1"],
  ["managed c2, w2", "managed loop"],
  ["managed c2, w2", "TypeScript"],
  ["TypeScript′", "TypeScript"],
]);
const speed = Object.fromEntries(
  PROGRAMS.map((p) => [
    p,
    Object.fromEntries([...OWNED, ...MANAGED].map(([a, b]) => [`${a} / ${b}`, ratio(p, a, b)])),
  ]),
);

const f3 = (/** @type {number} */ v) => v.toFixed(3);

// 5. The instructions.
/** The index of a function a module exports. @param {Buffer} wasm @param {string} name */
function exported(wasm, name) {
  let at = 8;
  const number = () => {
    let value = 0;
    for (let shift = 0; ; shift += 7) {
      const byte = wasm[at++] ?? 0;
      value |= (byte & 127) << shift;
      if (byte < 128) return value >>> 0;
    }
  };
  while (at < wasm.length) {
    const section = wasm[at++];
    const end = number() + at;
    if (section === 7)
      for (let left = number(); left > 0; left--) {
        const length = number();
        const called = wasm.toString("utf8", at, at + length);
        at += length + 1;
        const index = number();
        if (called === name) return index;
      }
    at = end;
  }
  throw new Error(`${name}: not exported`);
}
/** What V8's optimizing compiler writes for a program, its addresses left out.
 * @param {string} file @param {Program} p */
function instructions(file, p) {
  const index = String(exported(readFileSync(file.replace(/js$/, "wasm")), p));
  const run = `const m = await import(${JSON.stringify(pathToFileURL(file).href)}); m.setup(1000); m.${p}("a\\nb");`;
  const flags = ["--no-wasm-tier-up", "--no-liftoff", "--print-wasm-code"];
  const all = sh(process.execPath, [...flags, "--input-type=module", "-e", run]);
  const code = all.split("--- WebAssembly code ---").find((c) => c.includes(`\nindex: ${index}\n`));
  return (code ?? "")
    .split("\n")
    .filter((l) => /^0x[0-9a-f]+ /.test(l))
    .map((l) =>
      l
        .replace(/^0x\S+\s+\S+\s+\S+\s+/, "")
        .replace(/0x[0-9a-f]{6,}/g, "")
        .replace(/<\+0x[0-9a-f]+>/g, "")
        .trim(),
    );
}
const code = Object.fromEntries(
  PROGRAMS.map((p) => {
    const [chain, loop] = ["c2", "loop"].map((n) =>
      instructions(versions.find(([name]) => name === n)?.[1] ?? "", p),
    );
    const same = chain !== undefined && chain.length > 0 && chain.join("\n") === loop?.join("\n");
    return [p, { chain: chain?.length ?? 0, loop: loop?.length ?? 0, same }];
  }),
);

// 6. The bounds registered, K3 and K4: "at most" is of the interval's upper
// end; undetermined where the reference's A/A spreads wider than the bound's
// margin, unless the whole interval is beyond both.
const NUMBER = /** @type {const} */ ([
  ...PARTS["P1, the papers' own"],
  "first",
  ...PARTS["P3, small arrays"],
  ...PARTS["P4, functions called"],
]);
const MADE = /** @type {const} */ (["tags", "named", "kept", "lines", "twice"]);
const WALKED = [...PARTS["P5, walks and pairs"], ...PARTS["P6, forEach"]];
/** @param {Program} p @param {string} a @param {string} b @param {number} most */
function judged(p, a, b, most) {
  if (a === "c2" && b === "loop" && code[p]?.same === true)
    return /** @type {const} */ (["holds", `${p}, the same instructions`]);
  const { low, high } = ratio(p, a, b);
  const noise = spread(p, b);
  const said = `${p} ${f3(high)}, A/A ${f3(noise)}`;
  if (noise > (most > 1 ? most - 1 : most - high))
    return /** @type {const} */ ([low > most + noise ? "fails" : "undetermined", said]);
  return /** @type {const} */ ([high <= most ? "holds" : "fails", said]);
}
/** @typedef {{ option: string, against: string, most: number, holds: string[], fails: string[], undetermined: string[] }} Bound */
/** @type {Bound[]} */
const bounds = [];
/** @param {readonly Program[]} ps @param {string} option @param {string} against @param {number} most */
function held(ps, option, against, most) {
  /** @type {Bound} */
  const bound = { option, against, most, holds: [], fails: [], undetermined: [] };
  for (const p of ps) {
    const [verdict, said] = judged(p, option, against, most);
    bound[verdict].push(said);
  }
  bounds.push(bound);
}
for (const [options, prefix] of /** @type {[string[], string][]} */ ([
  [["c1", "c2"], ""],
  [["managed c2, w1", "managed c2, w2"], "managed "],
]))
  for (const option of options) {
    held(NUMBER, option, `${prefix}c0`, 1);
    held(NUMBER, option, `${prefix}loop`, 1.05);
    held(MADE, option, `${prefix}c0`, 1.05);
    held(WALKED, option, `${prefix}c0`, 1.05);
    if (prefix !== "") held(PROGRAMS, option, "TypeScript", 1.05);
  }
/** The choice: c2 over c1 on P4, w2 over w1 on P1 and P3, at most 0.90. */
const choice = {
  "c2 / c1": Object.fromEntries(
    PARTS["P4, functions called"].map((p) => [p, ratio(p, "c2", "c1").high]),
  ),
  "w2 / w1": Object.fromEntries(
    [...PARTS["P1, the papers' own"], ...PARTS["P3, small arrays"]].map((p) => [
      p,
      ratio(p, "managed c2, w2", "managed c2, w1").high,
    ]),
  ),
};
/** @param {string[]} cells */
const line = (cells) => `| ${cells.join(" | ")} |`;
/** @param {[string, string][]} pairs */
const table = (pairs) => [
  line(["", ...pairs.map(([a, b]) => `${a} / ${b}`)]),
  `| --- | ${pairs.map(() => "--:").join(" | ")} |`,
  ...PROGRAMS.map((p) =>
    line([
      p,
      ...pairs.map(([a, b]) => {
        const r = speed[p]?.[`${a} / ${b}`];
        return r === undefined ? "" : `${f3(r.median)} (${f3(r.low)} to ${f3(r.high)})`;
      }),
    ]),
  ),
];
const sum = (
  /** @type {readonly string[]} */ ps,
  /** @type {string} */ v,
  /** @type {"changed" | "written"} */ k,
) => String(ps.reduce((s, p) => s + (ease[p]?.[v]?.[k] ?? 0), 0));
const SIZES = ["today", "c2", "loops", "managed today", "managed w1", "managed w2"];
/** Where and how the rounds were timed. */
const made = saved ?? {
  commit: sh("git", ["rev-parse", "--short", "HEAD"]).trim(),
  machine: `${cpus()[0]?.model ?? "?"}, ${String(cpus().length)} cores`,
  node: process.versions.node,
  runs: RUNS,
  rounds: ROUNDS,
};
/** @param {Pick<Saved, "commit" | "machine" | "node" | "runs" | "rounds">} of */
const pick = ({ commit, machine, node, runs, rounds }) => ({
  commit,
  machine,
  node,
  runs,
  rounds,
});
const report = [
  "# Decision 0094: chains, walks and pairs",
  "",
  `Generated by \`node scripts/bench-iterators.mjs\`${check ? " --check" : ""}; ${made.machine}, Node ${made.node}; commit \`${made.commit}\`; ${String(made.runs)} runs of ${String(made.rounds)} rounds; ${String(SIZE)} elements, a tenth of them for texts and structures; production builds.`,
  "",
  "c0 is the writing before the decision; c1 and c2 the new one; loop, the same work written by hand in Peras.",
  "",
  `Timed in more runs, while a reference timed twice spread wider than 0.05 from itself: ${
    PROGRAMS.filter((p) => (times[p]?.c2?.length ?? 0) > made.runs)
      .map((p) => `${p} (${String(times[p]?.c2?.length)} runs)`)
      .join(", ") || "none"
  }.`,
  "",
  "## Right",
  "",
  ...Object.entries(right).map(([k, v]) => `- ${k}: ${v}`),
  `- chains that end in a number in \`@frame\` functions, which make no block: c0 ${frame.c0}; c1 ${frame.c1}; c2 ${frame.c2}`,
  "",
  "## Ease: tokens changed from the TypeScript (tokens written)",
  "",
  line(["", "today", "new", "loops by hand"]),
  "| --- | --: | --: | --: |",
  ...PROGRAMS.map((p) =>
    line([
      p,
      ...["today", "new", "loops"].map(
        (v) => `${String(ease[p]?.[v]?.changed)} (${String(ease[p]?.[v]?.written)})`,
      ),
    ]),
  ),
  ...Object.entries(PARTS).map(([part, ps]) =>
    line([
      `**${part}**`,
      ...["today", "new", "loops"].map(
        (v) => `${sum(ps, v, "changed")} (${sum(ps, v, "written")})`,
      ),
    ]),
  ),
  "",
  "## Speed in an owned module: ratios of times, 95 % intervals",
  "",
  ...table(OWNED),
  "",
  "## The instructions V8 writes for each owned program: the chain's, the loop's by hand",
  "",
  line(["", "c2", "loop", ""]),
  "| --- | --: | --: | --- |",
  ...PROGRAMS.map((p) => {
    const c = code[p];
    return line([p, String(c?.chain), String(c?.loop), c?.same === true ? "the same" : ""]);
  }),
  "",
  "## Speed in a managed module: ratios of times, 95 % intervals",
  "",
  ...table(MANAGED),
  "",
  "## The bounds registered (K3, K4): the interval's upper end, and the reference's A/A",
  "",
  line(["option", "against", "at most", "holds", "undetermined", "fails"]),
  "| --- | --- | --: | --- | --- | --- |",
  ...bounds.map((b) =>
    line([
      b.option,
      b.against,
      b.most.toFixed(2),
      b.holds.join("; "),
      b.undetermined.join("; "),
      b.fails.join("; "),
    ]),
  ),
  "",
  "The choice, at most 0.90 (upper ends):",
  "",
  ...Object.entries(choice).map(
    ([pair, of]) =>
      `- ${pair}: ${Object.entries(of)
        .map(([p, high]) => `${p} ${f3(high)}`)
        .join(", ")}`,
  ),
  "",
  "## Median times, ms",
  "",
  line(["", ...names]),
  `| --- | ${names.map(() => "--:").join(" | ")} |`,
  ...PROGRAMS.map((p) =>
    line([p, ...names.map((n) => median((times[p]?.[n] ?? []).flat()).toFixed(2))]),
  ),
  "",
  "## Bytes of the module of each program alone; managed ones minified and compressed",
  "",
  line(["", ...SIZES]),
  `| --- | ${SIZES.map(() => "--:").join(" | ")} |`,
  ...PROGRAMS.map((p) => line([p, ...SIZES.map((s) => String(bytes[p]?.[s]))])),
  "",
  "## Memory: what running each program makes its owned module's grow by, KiB",
  "",
  line(["", "today", "c2", "loops"]),
  "| --- | --: | --: | --: |",
  ...PROGRAMS.map((p) => line([p, ...["today", "c2", "loops"].map((s) => String(grown[p]?.[s]))])),
  "",
];
console.log(report.join("\n"));
if (!check) {
  writeFileSync(join(dir, "RESULTS.md"), report.join("\n"));
  writeFileSync(
    join(dir, "results.json"),
    // Six digits: every round is kept, in a file a repository can hold.
    `${JSON.stringify(
      { ...pick(made), right, frame, ease, bytes, grown, code, speed, bounds, choice, times },
      (_, v) => (typeof v === "number" ? Number(v.toPrecision(6)) : /** @type {unknown} */ (v)),
    )}\n`,
  );
  sh("pnpm", ["exec", "prettier", "--write", join(dir, "RESULTS.md"), join(dir, "results.json")]);
}
