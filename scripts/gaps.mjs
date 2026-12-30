// What a developer coming from TypeScript still misses in Peras, asked of the
// compiler itself rather than kept as a list that ages: each probe below is a
// few lines a TypeScript developer writes, run through `perasc check`, and
// printed with the error it gets today, the ranking of decision 0046 that
// named it and the decision or idea that holds it. The owner, 2026-12-15: this
// is to be reached by every session from an index (CLAUDE.md, agents/today.md,
// the skills), never found again by hand. Idea I038 holds the list's history.
//
// With --check it fails when a probe's answer differs from the one written
// here: a gap closed (the probe builds) or a new error (another code). The day
// a gap closes, its probe is moved to `closed` and agents/today.md is updated;
// scripts/checks.sh runs it after building perasc for release. Words narrow to
// the probes whose text holds each of them, letter case aside.
//
// Usage: node scripts/gaps.mjs [--check] [word ...]
//        PERASC: the compiler to ask (default target/release/perasc).

import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");
const args = process.argv.slice(2);
const check = args.includes("--check");
for (const a of args) {
  if (a.startsWith("--") && a !== "--check") throw new Error(`gaps.mjs: unknown option ${a}`);
}
const words = args.filter((a) => !a.startsWith("--")).map((w) => w.toLowerCase());

/**
 * Each probe: what is missing, where it was ranked or recorded, the answer the
 * compiler gives today (an error code, or `builds` once closed), and the
 * program, written as TypeScript would write it.
 * @typedef {{ what: string, source: string, today: string, program: string }} Probe
 * @type {Probe[]}
 */
const probes = [
  {
    what: "the conditional expression `a ? b : c`",
    source: "decision 0046, rank 6 (syntax); idea I128",
    today: "E0106",
    program: "export fn f(a: i32): i32 {\n  return a > 0 ? 1 : 2;\n}\n",
  },
  {
    what: "optional chaining `p?.x`",
    source: "decision 0046, rank 6 (syntax); idea I129",
    today: "E0106",
    program:
      "struct P {\n  x: i32;\n}\n\nexport fn f(p: Option<P>): i32 {\n  return p?.x ?? 0;\n}\n",
  },
  {
    what: "destructuring `const [a, b] = …`",
    source: "decision 0046, rank 6 (syntax)",
    today: "E0106",
    program:
      'export fn f(s: String): i32 {\n  const [a, b] = s.split(",");\n  return a.length;\n}\n',
  },
  {
    what: "spread `[...xs, 1]`",
    source: "decision 0046, rank 6 (syntax)",
    today: "E0106",
    program:
      "export fn f(xs: Array<i32>): i32 {\n  const ys = [...xs, 1];\n  return ys.length;\n}\n",
  },
  {
    what: "`Number(x)`",
    source: "decision 0046, rank 9 (globals and methods); `parseF64()` today",
    today: "E0200",
    program: "export fn f(s: String): f64 {\n  return Number(s);\n}\n",
  },
  {
    what: "`String(x)`",
    source: "decision 0046, rank 9; `x.toString()` today",
    today: "E0200",
    program: "export fn f(n: i32): String {\n  return String(n);\n}\n",
  },
  {
    what: "`Infinity`",
    source: "decision 0046, rank 9; decision 0085, landed (n1)",
    today: "builds",
    program: "export fn f(): f64 {\n  return Infinity;\n}\n",
  },
  {
    what: "`Math.random()`",
    source: "decision 0085: `random-peras` takes a seed; no draw without one",
    today: "E0200",
    program: "export fn f(): f64 {\n  return Math.random();\n}\n",
  },
  {
    what: "`Date.now()`",
    source:
      "decision 0090: `now()` of `dates-peras` in a managed module; an owned one is given the instant",
    today: "E0200",
    program: "export fn f(): f64 {\n  return Date.now();\n}\n",
  },
  {
    what: "`padStart` on a string",
    source: "decision 0046, rank 9; decision 0074, landed (p3), closed",
    today: "builds",
    program: 'export fn f(s: String): String {\n  return s.padStart(4, "0");\n}\n',
  },
  {
    what: "`padStart` without its fill",
    source: 'decision 0074: the fill is written, E0214 inserts `, " "`',
    today: "E0214",
    program: "export fn f(s: String): String {\n  return s.padStart(4);\n}\n",
  },
  {
    what: "`padEnd` on a string",
    source: "decision 0074, left out of it",
    today: "E0215",
    program: 'export fn f(s: String): String {\n  return s.padEnd(4, " ");\n}\n',
  },
  {
    what: "`charCodeAt` on a string",
    source: "finding F309; decision 0056, nothing kept",
    today: "E0215",
    program: "export fn f(s: String): i32 {\n  return s.charCodeAt(0);\n}\n",
  },
  {
    what: "`Map.values()`",
    source: "decision 0046, rank 9; decision 0094 (k1)",
    today: "builds",
    program:
      "export fn f(m: Map<String, i32>): i32 {\n  let t = 0;\n  for (const v of m.values()) {\n    t += v;\n  }\n  return t;\n}\n",
  },
  {
    what: "`xs.forEach((x, i) => { … });`",
    source: "decision 0094 (e1)",
    today: "builds",
    program:
      "export fn f(xs: Array<i32>): i32 {\n  let t = 0;\n  xs.forEach((x, i) => {\n    if (x < 0) {\n      return;\n    }\n    t += x * i;\n  });\n  return t;\n}\n",
  },
  {
    what: "a pair taken apart in a loop, `for (const [k, v] of m)`",
    source: "decision 0094 (p1)",
    today: "builds",
    program:
      "export fn f(m: Map<String, i32>): i32 {\n  let t = 0;\n  for (const [k, v] of m) {\n    t += k.length * v;\n  }\n  return t;\n}\n",
  },
  {
    what: "`new Array(n).fill(v)` and `Array.from({ length: n }, f)`",
    source: "decision 0088, landed (f2)",
    today: "builds",
    program:
      "export fn f(n: i32): i32 {\n  const a = new Array(n).fill(0);\n  return a.length + Array.from({ length: n }, (_, i) => i).length;\n}\n",
  },
  {
    what: "the index given to an arrow, `xs.map((x, i) => …)`",
    source: "decision 0088, landed (i1)",
    today: "builds",
    program: "export fn f(xs: Array<i32>): Array<i32> {\n  return xs.map((x, i) => x * i);\n}\n",
  },
  {
    what: "`shift` and `unshift` on an array",
    source: "decision 0089, landed (d2)",
    today: "builds",
    program:
      "export fn f(): i32 {\n  let a = [1, 2];\n  a.unshift(3);\n  return a.shift().unwrapOr(0) + a.length;\n}\n",
  },
  {
    what: "`fill` on an array already made",
    source: "decision 0046, rank 9",
    today: "E0215",
    program:
      "export fn f(): i32 {\n  let a: Array<i32> = [];\n  a.fill(0);\n  return a.length;\n}\n",
  },
  {
    what: "`sort` by a comparator",
    source: "decision 0046, rank 12; `sortBy` by design, decision 0011",
    today: "E0205",
    program:
      "export fn f(xs: Array<i32>): i32 {\n  xs.sort((a, b) => a - b);\n  return xs[0];\n}\n",
  },
  {
    what: "another value for an absent one, `a ?? b`",
    source: "idea I128; `unwrapOr(b)` today",
    today: "E0106",
    program: "export fn f(x: Option<i32>): i32 {\n  return x ?? 0;\n}\n",
  },
  {
    what: "an object literal, `{ x: 1.0 }`",
    source: "idea I129; `P(1.0)` today",
    today: "E0106",
    program:
      "struct P {\n  x: f64;\n}\n\nexport fn f(): f64 {\n  const p: P = { x: 1.0 };\n  return p.x;\n}\n",
  },
  {
    what: "an array's type written `T[]`",
    source: "idea I129; `Array<T>` today",
    today: "E0106",
    program: "export fn f(xs: i32[]): i32 {\n  return xs.length;\n}\n",
  },
  {
    what: "statements in an arrow function kept as a value or given to `map`, in `.peras`",
    source: "idea I129; an expression, or a function of the module, today",
    today: "E0242",
    program:
      "export fn f(xs: Array<i32>): i32 {\n  const ys = xs.map((x) => {\n    const y = x * 2;\n    return y + 1;\n  });\n  return ys.length;\n}\n",
  },
  {
    what: "`Math.trunc`, `sign`, `log2`, `log10`, `cbrt` and the inverse functions",
    source: "idea I129; phase 8, landed, closed",
    today: "builds",
    program: "export fn f(x: f64): f64 {\n  return Math.trunc(x);\n}\n",
  },
  {
    what: "`Math.max` of three values",
    source: "idea I129",
    today: "E0214",
    program: "export fn f(x: f64): f64 {\n  return Math.max(x, 1.0, 2.0);\n}\n",
  },
  {
    what: "`slice` of an array or a text to its end, `xs.slice(1)`",
    source: "idea I129; `xs.slice(1, xs.length)` today",
    today: "E0214",
    program: "export fn f(xs: Array<i32>): i32 {\n  return xs.slice(1).length;\n}\n",
  },
  {
    what: "the order of two texts, `s < t`",
    source: "idea I129; `sortBy((x) => x)` sorts them today",
    today: "E0221",
    program: "export fn f(s: String, t: String): bool {\n  return s < t;\n}\n",
  },
];

const work = join(root, "target", "gaps");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

/** The answer of `perasc check` to a program: its first error's code, or `builds`. @param {string} program @param {number} i */
function answer(program, i) {
  const file = join(work, `probe${String(i)}.peras`);
  writeFileSync(file, program);
  // The compiler as it ships: no prototype answers for it.
  /** @type {NodeJS.ProcessEnv} */
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !k.startsWith("PERAS_PROTO_")),
  );
  const r = spawnSync(perasc, ["check", file, "--color", "never"], { encoding: "utf8", env });
  if (r.error !== undefined) {
    throw new Error(`gaps.mjs: ${perasc} does not run (build it: cargo build --release -p perasc)`);
  }
  if (r.status === 0) return "builds";
  return /error\[(E\d{4})\]/.exec(r.stdout + r.stderr)?.[1] ?? "unknown";
}

let wrong = 0;
let shown = 0;
for (const [i, p] of probes.entries()) {
  const text = `${p.what} ${p.source}`.toLowerCase();
  if (!words.every((w) => text.includes(w))) continue;
  const got = answer(p.program, i);
  shown += 1;
  if (got !== p.today) {
    wrong += 1;
    console.log(`CHANGED  ${p.what}: written ${p.today}, now ${got} (${p.source})`);
  } else if (!check) {
    console.log(`${got.padEnd(7)}  ${p.what} (${p.source})`);
  }
}
console.log(
  `${String(shown)} of ${String(probes.length)} probes, ${String(wrong)} changed; the ranking is decision 0046's, the list's history idea I038.`,
);
if (check && wrong > 0) {
  console.error(
    "gaps.mjs: a gap closed or its error changed: update its probe here and agents/today.md.",
  );
  process.exit(1);
}
