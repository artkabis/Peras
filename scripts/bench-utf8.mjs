// Decision 0086, text and its bytes: its registered measure.
// bench/utf8/programs.ts is the TypeScript the ports are written from, T1 to
// T5, for speed; b1.peras its port by `toUtf8` and `toText`, b0.peras the
// three that can be written today; round.peras the two conversions alone. In
// one process:
//   1. Right: each program equal to TypeScript's; 10^5 byte strings from a
//      seed, valid UTF-8 or broken, against TextEncoder and a fatal
//      TextDecoder; owned with the debug and the TLSF allocators, and
//      managed (the same text as a .apeiron).
//   2. Ease: the tokens changed from the TypeScript (an edit distance), the
//      lines.
//   3. Speed: TypeScript, b1 and b0, owned for production and managed, the
//      TypeScript and b1 each twice (the A/A); the order alternated, --rounds
//      rounds (21) in --runs runs (3); ratios by the median of the rounds and
//      a bootstrap's 95 % interval (scripts/stats.mjs).
//   4. Memory: the pages of a new module after one call of each program.
//   5. Bytes: each owned module's .wasm.
//
// Usage: node scripts/bench-utf8.mjs [--check] [--rounds N] [--runs N]
//        --check: texts of 10 KB, 10^3 byte strings, one round, nothing written.
// Writes bench/utf8/results.json (every round's time) and RESULTS.md, unless
// --check.
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { TextDecoder, TextEncoder } from "node:util";
import ts from "typescript";
import { bootstrapMedian, draws, median, ratios } from "./stats.mjs";

const argv = process.argv.slice(2);
const known = ["--check", "--rounds", "--runs"];
for (const [i, a] of argv.entries())
  if (!known.includes(a) && !["--rounds", "--runs"].includes(argv[i - 1] ?? ""))
    throw new Error(`bench-utf8: unknown argument ${a}`);
const arg = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? (argv[i + 1] ?? fallback) : fallback;
};
const check = argv.includes("--check");
const ROUNDS = check ? 1 : Number(arg("--rounds", "21"));
const RUNS = check ? 1 : Number(arg("--runs", "3"));
const SIZE = check ? 10000 : 1000000;
const STRINGS = check ? 1000 : 100000;
const root = join(import.meta.dirname, "..");
const dir = join(root, "bench", "utf8");
const work = join(root, "target", "bench-utf8");
const perasc = join(root, "target", "release", "perasc");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
const read = (/** @type {string} */ name) => readFileSync(join(dir, name), "utf8");

/** @param {string} cmd @param {string[]} args */
function sh(cmd, args) {
  /** @type {Record<string, string | undefined>} */
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!k.startsWith("PERAS_PROTO_")) env[k] = v;
  const r = spawnSync(cmd, args, { encoding: "utf8", cwd: root, env });
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
}

const PROGRAMS = /** @type {const} */ (["rows", "tokens", "base64", "percent", "keys"]);
/** @typedef {typeof PROGRAMS[number]} Program */
/** @typedef {Partial<Record<Program, (text: string) => number | string>>} Module */
/** @typedef {{ bytes(text: string): number[], back(xs: number[]): string | undefined }} Round */
/** @param {string} file @returns {Promise<unknown>} */
const load = (file) => import(pathToFileURL(file).href);

const tsPath = join(work, "programs-ts.mjs");
const compiled = ts.transpileModule(read("programs.ts"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
writeFileSync(tsPath, compiled);
writeFileSync(tsPath.replace("-ts", "-ts-again"), compiled);
const reference = /** @type {Required<Module>} */ (await load(tsPath));

// The texts, drawn from a seed; T2's from three files of the repository.
const next = draws(86);
const pick = (/** @type {string[]} */ xs) => xs[Math.floor(next() * xs.length)] ?? "";
const words = "le quartier Éloïse façade naïve œuvre 42 const fn return ✨ 🌊 🦉 été à Noël".split(
  " ",
);
/** @param {(i: number) => string} line @param {number} size */
const lines = (line, size) => {
  /** @type {string[]} */
  const out = [];
  for (let n = 0, i = 0; n < size; i++) {
    const l = line(i);
    out.push(l);
    n += l.length + 1;
  }
  return `${out.join("\n")}\n`;
};
const source = ["bench/chars/s0.peras", "bench/chars/floor.peras", "bench/seeded/programs.peras"]
  .map((f) => readFileSync(join(root, f), "utf8"))
  .join("\n");
const address = () =>
  Array.from({ length: 2 + Math.floor(next() * 4) }, () => pick(words)).join(
    pick([" ", "/", "&", "="]),
  );
/** @type {Record<Program, string>} */
const texts = {
  rows: lines(
    (i) => `${String(i)},${pick(["Lyon", "Paris", "Brest"])},${(next() * 1000).toFixed(2)}`,
    SIZE,
  ),
  tokens: source.repeat(Math.ceil(SIZE / source.length)).slice(0, SIZE),
  base64: lines(() => Array.from({ length: 12 }, () => pick(words)).join(" "), SIZE),
  percent: Array.from({ length: SIZE / 100 }, address).join("\n"),
  keys: `${Array.from({ length: SIZE / 10 }, (_, i) => `k${String(i)}:${pick(["x", "yy", "zzz"])}`).join("\n")}\n`,
};

/** @param {string} tag @param {string} port @param {string[]} flags @param {string} ext */
function build(tag, port, flags, ext) {
  const out = join(work, tag);
  mkdirSync(out, { recursive: true });
  const file = join(out, `${port}${ext}`);
  writeFileSync(file, read(`${port}.peras`));
  sh(perasc, ["build", file, "--out", out, "--color", "never", ...flags]);
  return join(out, `${port}.js`);
}
const MODES = /** @type {[string, string[], string][]} */ ([
  ["debug", [], ".peras"],
  ["tlsf", ["--allocator", "tlsf"], ".peras"],
  ["managed, debug", [], ".apeiron"],
  ["managed", ["--allocator", "tlsf"], ".apeiron"],
]);

// 1. Right.
/** One byte string: words, then, half the time, broken in one of six ways. */
function bytesOf() {
  const text = Array.from({ length: Math.floor(next() * 5) }, () => pick(words)).join(" ");
  const xs = [...new TextEncoder().encode(text)];
  if (next() < 0.5) return xs;
  const at = Math.floor(next() * (xs.length + 1));
  const kinds = [
    [0xc0, 0x80],
    [0xed, 0xa0 + Math.floor(next() * 32), 0x80],
    [0xf4, 0x90, 0x80, 0x80],
    [0xe2, 0x82],
    [0x80 + Math.floor(next() * 64)],
    [Math.floor(next() * 256), Math.floor(next() * 256)],
  ];
  xs.splice(at, Math.floor(next() * 2), ...(kinds[Math.floor(next() * kinds.length)] ?? []));
  return xs;
}
const strings = Array.from({ length: STRINGS }, bytesOf);
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const decoded = strings.map((xs) => {
  try {
    return decoder.decode(Uint8Array.from(xs));
  } catch {
    return undefined;
  }
});
/** @type {Record<string, string>} */
const right = {};
for (const [mode, flags, ext] of MODES) {
  const r = /** @type {Round} */ (await load(build(`round-${mode}`, "round", flags, ext)));
  let refused = 0;
  for (const [i, xs] of strings.entries()) {
    const want = decoded[i];
    const got = r.back(xs) ?? undefined;
    if (got !== want) throw new Error(`${mode}: ${JSON.stringify(xs)} gives ${String(got)}`);
    if (want === undefined) refused++;
    else if ([...r.bytes(want)].join() !== xs.join())
      throw new Error(`${mode}: the bytes of ${JSON.stringify(want)} differ`);
  }
  right[`round trip, ${mode}`] =
    `${String(STRINGS)} equal, ${String(refused)} of them refused by both`;
  for (const port of ["b0", "b1"]) {
    const m = /** @type {Module} */ (await load(build(`${port}-${mode}`, port, flags, ext)));
    const small = check || mode === "tlsf";
    let n = 0;
    for (const p of PROGRAMS) {
      const run = m[p];
      if (run === undefined) continue;
      const text = small ? texts[p] : texts[p].slice(0, texts[p].lastIndexOf("\n", SIZE / 10) + 1);
      if (run(text) !== reference[p](text)) throw new Error(`${port}, ${mode}: ${p} differs`);
      n++;
    }
    right[`${port}, ${mode}`] = `${String(n)} programs equal`;
  }
}

// 2. Ease.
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
/** The text of each program, by its number. @param {string} text */
const parts = (text) =>
  Object.fromEntries(
    [...text.matchAll(/\/\/ T(\d):([^]*?)(?=\n\/\/ T\d:|$)/g)].map((m) => [
      PROGRAMS[Number(m[1]) - 1] ?? "",
      `//${m[2] ?? ""}`,
    ]),
  );
const written = parts(read("programs.ts"));
/** @type {Record<string, Record<string, { changed: number, lines: number }>>} */
const ease = {};
for (const port of ["b0", "b1"])
  ease[port] = Object.fromEntries(
    Object.entries(parts(read(`${port}.peras`))).map(([p, text]) => [
      p,
      {
        changed: distance(tokensOf(written[p] ?? ""), tokensOf(text)),
        lines: text.split("\n").filter((l) => l.trim() !== "").length - 1,
      },
    ]),
  );

// 3. Speed, 4. memory and 5. bytes.
/** @type {Record<string, Module>} */
const timed = { TypeScript: reference };
timed["TypeScript′"] = /** @type {Module} */ (await load(tsPath.replace("-ts", "-ts-again")));
/** @type {Record<string, number>} */
const bytes = {};
/** @type {Record<string, Record<string, number>>} */
const pages = {};
for (const [name, port, managed] of /** @type {[string, string, boolean][]} */ ([
  ["b1", "b1", false],
  ["b1′", "b1", false],
  ["b0", "b0", false],
  ["b1 managed", "b1", true],
  ["b0 managed", "b0", true],
])) {
  const tag = `time-${name.replace("′", "b").replace(" ", "-")}`;
  const file = build(tag, port, ["--allocator", "tlsf"], managed ? ".apeiron" : ".peras");
  if (managed && readFileSync(file, "utf8").includes("$ov("))
    throw new Error(`${name}: a debug build is timed (M084)`);
  timed[name] = /** @type {Module} */ (await load(file));
  if (!managed) bytes[name] = statSync(file.replace(".js", ".wasm")).size;
}
for (const port of ["b0", "b1"]) {
  /** @type {Record<string, number>} */
  const of = {};
  for (const p of PROGRAMS) {
    if (timed[port]?.[p] === undefined) continue;
    const file = build(`pages-${port}-${p}`, port, ["--allocator", "tlsf"], ".peras");
    const m =
      /** @type {Module & { __perasHeap: { array(kind: string, n: number): { view(): Uint8Array } } }} */ (
        await load(file)
      );
    m[p]?.(texts[p]);
    of[p] = m.__perasHeap.array("u8", 1).view().buffer.byteLength / 65536;
  }
  pages[port] = of;
}
const names = Object.keys(timed);
/** @type {Record<string, Record<string, number[][]>>} */
const times = {};
for (const p of PROGRAMS) {
  const present = names.filter((n) => timed[n]?.[p] !== undefined);
  /** @type {Record<string, number[][]>} */
  const t = Object.fromEntries(present.map((n) => [n, []]));
  for (let run = 0; run < RUNS; run++) {
    for (const n of present) t[n]?.push([]);
    for (let round = -2; round < ROUNDS; round++) {
      const turn = ((round + 2 + run * 5) * 3) % present.length;
      const order = present.map((_, i) => present[(i + turn) % present.length] ?? "");
      if (round % 2 === 1) order.reverse();
      for (const n of order) {
        const start = performance.now();
        timed[n]?.[p]?.(texts[p]);
        const ms = performance.now() - start;
        if (round >= 0) t[n]?.[run]?.push(ms);
      }
    }
  }
  times[p] = t;
}
/** @param {Program} p @param {string} a @param {string} b */
const ratio = (p, a, b) => {
  const x = times[p]?.[a];
  const y = times[p]?.[b];
  if (x === undefined || y === undefined) return undefined;
  return {
    ...bootstrapMedian(ratios(x.flat(), y.flat())),
    runs: x.map((r, i) => median(ratios(r, y[i] ?? []))),
  };
};
const PAIRS = /** @type {[string, string][]} */ ([
  ["TypeScript′", "TypeScript"],
  ["b1′", "b1"],
  ["b1", "TypeScript"],
  ["b1", "b0"],
  ["b1 managed", "TypeScript"],
  ["b1 managed", "b0 managed"],
]);
const speed = Object.fromEntries(
  PAIRS.map(([a, b]) => [
    `${a} / ${b}`,
    Object.fromEntries(PROGRAMS.map((p) => [p, ratio(p, a, b)])),
  ]),
);

const f3 = (/** @type {number} */ v) => v.toFixed(3);
const head = `| | ${PROGRAMS.map((p, i) => `T${String(i + 1)}, ${p}`).join(" | ")} |`;
const rule = `| --- | ${PROGRAMS.map(() => "--:").join(" | ")} |`;
/** @param {(p: Program) => string | undefined} cell */
const row = (cell) => PROGRAMS.map((p) => cell(p) ?? "–").join(" | ");
const report = [
  "# Decision 0086: text and its bytes",
  "",
  `Generated by \`node scripts/bench-utf8.mjs\`${check ? " --check" : ""}; ${cpus()[0]?.model ?? "?"}, ${String(cpus().length)} cores, Node ${process.versions.node}; commit \`${sh("git", ["rev-parse", "--short", "HEAD"]).trim()}\`; ${String(RUNS)} runs of ${String(ROUNDS)} rounds; texts of ${PROGRAMS.map((p) => String(Buffer.byteLength(texts[p]))).join(", ")} bytes.`,
  "",
  "## Right",
  "",
  "| Version | Against TypeScript |",
  "| --- | --- |",
  ...Object.entries(right).map(([k, v]) => `| ${k} | ${v} |`),
  "",
  "## Ease: tokens changed from the TypeScript (lines)",
  "",
  head,
  rule,
  ...Object.entries(ease).map(
    ([k, v]) =>
      `| ${k} | ${row((p) => (v[p] === undefined ? undefined : `${String(v[p].changed)} (${String(v[p].lines)})`))} |`,
  ),
  "",
  "## Speed: ratios of times, 95 % intervals",
  "",
  head,
  rule,
  ...Object.entries(speed).map(
    ([k, v]) =>
      `| ${k} | ${row((p) => {
        const r = v[p];
        return r === undefined ? undefined : `${f3(r.median)} (${f3(r.low)} to ${f3(r.high)})`;
      })} |`,
  ),
  "",
  "## Median times, ms",
  "",
  head,
  rule,
  ...names.map(
    (n) =>
      `| ${n} | ${row((p) => {
        const t = times[p]?.[n];
        return t === undefined ? undefined : median(t.flat()).toFixed(2);
      })} |`,
  ),
  "",
  "## Memory: pages of 64 KiB after one call",
  "",
  head,
  rule,
  `| the text | ${row((p) => (Buffer.byteLength(texts[p]) / 65536).toFixed(1))} |`,
  ...Object.entries(pages).map(([k, v]) => `| ${k} | ${row((p) => v[p]?.toFixed(0))} |`),
  "",
  `## Bytes of the module`,
  "",
  ...Object.entries(bytes).map(([k, v]) => `- ${k}: ${String(v)}`),
  "",
];
console.log(report.join("\n"));
if (!check) {
  writeFileSync(join(dir, "RESULTS.md"), report.join("\n"));
  writeFileSync(
    join(dir, "results.json"),
    `${JSON.stringify({ machine: cpus()[0]?.model, node: process.versions.node, right, ease, speed, pages, bytes, times })}\n`,
  );
  sh("pnpm", ["exec", "prettier", "--write", join(dir, "RESULTS.md"), join(dir, "results.json")]);
}
