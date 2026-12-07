// Decision 0065's measure: strings across the wall between JavaScript and
// WebAssembly. Step 1 of its protocol, before any time is taken: the edges of
// a string given to a module and given back (bench/strings/edges.peras),
// under every option, each giving s0's results, with no block left but those
// of the calls that stop (finding F319), and a slot lent twice giving a block
// of its own. The workloads, X1 to X5, and the timing come next.
//
// Usage: node scripts/bench-strings.mjs [--check]
//        --check: the same checks; nothing is written yet in either case.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { TextEncoder } from "node:util";

const root = join(import.meta.dirname, "..");
const perasc = join(root, "target", "release", "perasc");
const work = join(root, "target", "bench-strings");
const options = ["s0", "a1", "a2", "a3", "s1", "s2", "s3"];
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

/**
 * A Peras module built under an option, its glue opened so that the edges
 * can lend a slot twice: the lending functions exported, when it has them.
 * @param {string} source @param {string} option
 */
function build(source, option) {
  const dir = join(work, option);
  const r = spawnSync(
    perasc,
    ["build", join(root, source), "--allocator", "tlsf", "--out", dir, "--color", "never"],
    { encoding: "utf8", env: { ...process.env, PERAS_PROTO_STRINGS: option } },
  );
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${option}: ${r.stdout}${r.stderr}`);
  const name = (source.split("/").pop() ?? "").replace(/\.peras$/, "");
  const opened = join(dir, `${name}.open.mjs`);
  writeFileSync(
    opened,
    `${readFileSync(join(dir, `${name}.js`), "utf8")}\nexport const $open = typeof $lendStr === "function" ? { lend: $lendStr, end: $endStr } : null;\n`,
  );
  return opened;
}

/** @param {string} file @returns {Promise<unknown>} */
async function load(file) {
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(file).href);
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

const reference = edges(
  /** @type {Edges} */ (await load(build("bench/strings/edges.peras", "s0"))),
);
let failed = false;
for (const option of options) {
  const m = /** @type {Edges} */ (await load(build("bench/strings/edges.peras", option)));
  const r = edges(m);
  const same = JSON.stringify(r.results) === JSON.stringify(reference.results);
  const area = m.$open !== null;
  const ok = same && r.left === 0 && (!area || r.lent === "a block of its own");
  if (!ok) failed = true;
  console.log(
    `${option}: ${same ? "s0's results" : "results NOT s0's"} (${String(r.results.length)}), ${String(r.left)} block(s) left beyond the calls that stop, ${r.lent}`,
  );
}
if (failed) {
  console.error("decision 0065: an option does not keep every edge");
  process.exit(1);
}
console.log("decision 0065, step 1: every option keeps every edge.");
