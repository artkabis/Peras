// Decision 0056, the characters of a string: the options' series. W1 to W3
// for each option, owned and managed, in Node, in one process (finding
// M017), against TypeScript written for speed and as usually written, and
// against the two floors (bench/chars/floor.peras, floor-s3-fused.peras):
//   s0   bench/chars/s0.peras, today's Peras, split("") and a table;
//   s1   bench/chars/s1.peras, byteAt bounded by length, and codePoints();
//   s1b  bench/chars/s1b.peras, byteAt bounded by byteLength;
//   s2w  bench/chars/s2.peras, charCodeAt walked to from the start;
//   s2c  bench/chars/s2.peras, charCodeAt from the runtime's cursor;
//   s3   bench/chars/s3.peras, opaque places;
//   s3i  the same source, its code points decoded in the loop;
//   s3r2 s3i, a place checked and its lead byte read once per step.
// Each option's modules are built with PERAS_PROTO_CHARS naming it, owned
// with TLSF (production, finding M029) and managed from the same source.
// 1. The same result: every version on the bench's texts against the
//    TypeScript; then, criterion 1, each option's two modes against each
//    other on texts drawn from a seed over every plane of Unicode (G8).
// 2. The time, at each size: rounds alternating their order, ts and the
//    byte floor each timed against itself (A/A), three runs; each version
//    over ts and over s0 owned, round by round, the median and its 95 %
//    interval. A version is not run at the next size, ten times larger,
//    when one call at this size times 100, its time if it grows as n², would
//    pass 10 s (registered on 2026-12-02, after a first run stopped: one
//    past 2 s alone left a quadratic version under it at 10⁵ to run at 10⁶,
//    a hundred times longer a call). Each version and program is said on
//    standard error as it runs.
// 3. How time grows: the exponent k of t ≈ c · n^k over the sizes run.
// 4. Bytes and memory: each module's files, and how much a first call at
//    the largest size made an owned module's memory grow.
// W3's text is the Peras source of the repository at commit CORPUS, read
// from git, so that it does not change as files are added.
//
// Usage: node scripts/bench-chars-options.mjs [--check] [--rounds N] [--runs N]
//        --check: small texts, the results checked, 300 drawn texts, one
//        round, nothing written.
// Writes bench/chars/options/results.json and RESULTS.md, unless --check.

import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { TextEncoder } from "node:util";
import { texts } from "./chars-texts.mjs";
import { bootstrapMedian, draws, exponent, median, ratios } from "./stats.mjs";

const check = process.argv.includes("--check");
/** @param {string} flag @param {number} fallback */
const number = (flag, fallback) => {
  const at = process.argv.indexOf(flag);
  return at < 0 ? fallback : Number(process.argv[at + 1]);
};
const SIZES = check ? [2000] : [10_000, 100_000, 1_000_000];
const ROUNDS = check ? 1 : number("--rounds", 21);
const RUNS = check ? 1 : number("--runs", 3);
const DRAWN = check ? 300 : 10_000;
/** A call's time at the next size, if it grows as n², at most this. */
const NEXT_MS = 10_000;
const CORPUS = "47581f1";

const root = join(import.meta.dirname, "..");
const bench = join(root, "bench", "chars");
const out = join(root, "target", "bench-chars-options");
const perasc = join(root, "target", "release", "perasc");

/** @typedef {(...args: unknown[]) => unknown} Fn */
/** @param {string} file @returns {Promise<Record<string, unknown>>} */
const load = async (file) => {
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(file).href);
  return /** @type {Record<string, unknown>} */ (loaded);
};
/** @param {Record<string, unknown>} m @param {string} k @returns {Fn} */
const fn = (m, k) => /** @type {Fn} */ (m[k]);

/**
 * Builds `source` into `dir`, the option named in PERAS_PROTO_CHARS.
 * @param {string} source @param {string} dir @param {string} proto
 */
const build = (source, dir, proto) => {
  const made = spawnSync(
    perasc,
    ["build", source, "--out", dir, "--allocator", "tlsf", "--color", "never"],
    { encoding: "utf8", env: { ...process.env, PERAS_PROTO_CHARS: proto } },
  );
  if (made.status !== 0) throw new Error(`perasc ${source} (${proto}): ${made.stderr}`);
};

const OPTIONS = [
  { name: "s0", file: "s0", proto: "" },
  { name: "s1", file: "s1", proto: "s1" },
  { name: "s1b", file: "s1b", proto: "s1b" },
  { name: "s2w", file: "s2", proto: "s2w" },
  { name: "s2c", file: "s2", proto: "s2c" },
  { name: "s3", file: "s3", proto: "s3" },
  { name: "s3i", file: "s3", proto: "s3i" },
  { name: "s3r2", file: "s3", proto: "s3r2" },
];
/** @type {Record<string, { mod: Record<string, unknown>, wasm: number, js: number }>} */
const modules = {};
for (const o of OPTIONS) {
  for (const mode of ["owned", "managed"]) {
    const dir = join(out, `${o.name}-${mode}`);
    mkdirSync(dir, { recursive: true });
    let source = join(bench, `${o.file}.peras`);
    if (mode === "managed") {
      const copy = join(dir, `${o.file}.apeiron`);
      copyFileSync(source, copy);
      source = copy;
    }
    build(source, dir, o.proto);
    const js = join(dir, `${o.file}.js`);
    const wasm = join(dir, `${o.file}.wasm`);
    modules[`${o.name} ${mode}`] = {
      mod: await load(js),
      wasm: mode === "owned" ? statSync(wasm).size : 0,
      js: statSync(js).size,
    };
  }
}
for (const name of ["floor", "floor-s3-fused"])
  build(join(bench, `${name}.peras`), join(out, name), "");
const floor = await load(join(out, "floor", "floor.js"));
const floorS3 = await load(join(out, "floor-s3-fused", "floor-s3-fused.js"));
const ts = await load(join(bench, "chars.ts"));
/** @typedef {{ array: (kind: string, n: number) => { view: () => Uint8Array } }} Heap */
const floorHeap = /** @type {Heap} */ (floor.__perasHeap);
const floorS3Heap = /** @type {Heap} */ (floorS3.__perasHeap);

const PROGRAMS = [
  { name: "W1, rows", fn: "rows", ts: "rowsFast", usual: "rowsUsual", text: "csv" },
  { name: "W2, classes", fn: "classes", ts: "classesFast", usual: "classesUsual", text: "text" },
  { name: "W3, tokens", fn: "tokens", ts: "tokensFast", usual: "tokensUsual", text: "source" },
  { name: "W4, inline", fn: "inline", ts: "inlineFast", usual: "inlineUsual", text: "markdown" },
];
const VERSIONS = [
  "ts",
  "ts again",
  "usual",
  "floor",
  "floor again",
  "floor s3",
  ...OPTIONS.flatMap((o) => [`${o.name} owned`, `${o.name} managed`]),
];

// W3's text: the Peras source at CORPUS for a measure; with --check, which
// only checks results, the files checked out, the CI's clone holding no
// history (its run of 2026-12-02 failed on `Not a valid object name`).
const tree = check ? "HEAD" : CORPUS;
const listed = spawnSync("git", ["ls-tree", "-r", "--name-only", tree], {
  cwd: root,
  encoding: "utf8",
});
if (listed.status !== 0) throw new Error(`git ls-tree ${tree}: ${listed.stderr}`);
const sources = listed.stdout
  .split("\n")
  .filter((f) => f.endsWith(".peras"))
  .map((f) => spawnSync("git", ["show", `${tree}:${f}`], { cwd: root, encoding: "utf8" }).stdout)
  .join("\n");

const encoder = new TextEncoder();
/** @param {unknown} v */
const show = (v) => JSON.stringify(v);
/** A call's value, or its error. @param {() => unknown} f */
const value = (f) => {
  try {
    return show(f());
  } catch (e) {
    return `error: ${String(e).replace(/^\w+: /, "")}`;
  }
};

/**
 * The calls of every version on one program's text.
 * @param {(typeof PROGRAMS)[number]} p @param {string} text
 * @returns {Record<string, () => unknown>}
 */
const calls = (p, text) => {
  const utf8 = encoder.encode(text);
  const lent = floorHeap.array("u8", utf8.length);
  lent.view().set(utf8);
  const lentS3 = floorS3Heap.array("u8", utf8.length);
  lentS3.view().set(utf8);
  /** @type {Record<string, () => unknown>} */
  const run = {
    ts: () => fn(ts, p.ts)(text),
    "ts again": () => fn(ts, p.ts)(text),
    usual: () => fn(ts, p.usual)(text),
  };
  // The floors are over an Array<u8> and make no string: W1 to W3 only.
  if (p.fn !== "inline") {
    run.floor = () => fn(floor, p.fn)(lent, utf8.length);
    run["floor again"] = () => fn(floor, p.fn)(lent, utf8.length);
    run["floor s3"] = () => fn(floorS3, p.fn)(lentS3, utf8.length);
  }
  for (const o of OPTIONS) {
    const owned = modules[`${o.name} owned`]?.mod ?? {};
    const managed = modules[`${o.name} managed`]?.mod ?? {};
    run[`${o.name} owned`] = () => fn(owned, p.fn)(utf8);
    run[`${o.name} managed`] = () => fn(managed, p.fn)(text);
  }
  return run;
};

const largest = SIZES[SIZES.length - 1] ?? 0;
const lines = [
  "# The characters of a string: the options",
  "",
  `Generated by \`node scripts/bench-chars-options.mjs\`, for [decision 0056](../../../docs/en/decisions/0056-characters-of-a-string.md). ${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores; Node ${process.version}; the owned modules built for production (TLSF); W3's text the Peras source at \`${CORPUS}\`; ${String(ROUNDS)} rounds, ${String(RUNS)} runs; sizes ${SIZES.join(", ")} UTF-16 units.`,
  "",
  "## 1. The same result",
  "",
  "At each size, each version's value on its first call against the TypeScript written for speed's; a version not run at a size is not checked there.",
  "",
];

// 1. The same result on the bench's texts: checked in the timing below, at
// each size, on each version's first call, so that a version the rule stops
// is not called where it would take hours (the second run of 2026-12-02
// spent 20 minutes in one such call, made here before any timing).
/** @type {Record<string, Record<string, Record<string, boolean>>>} size → program → version → agrees */
const agrees = {};
const sameAt = lines.length;

// 1b. Criterion 1: each option's two modes on drawn texts (G8).
/** One code point from every plane, ASCII more often, W4's markers among it. @param {() => number} draw */
const point = (draw) => {
  const r = draw();
  if (r < 0.05) return 10;
  // W4's markers, a backtick and a star, often enough to pair.
  if (r < 0.15) return draw() < 0.5 ? 96 : 42;
  if (r < 0.4) return 32 + Math.floor(draw() * 95);
  if (r < 0.6) return 0xa0 + Math.floor(draw() * (0x250 - 0xa0));
  if (r < 0.8) {
    const p = 0x370 + Math.floor(draw() * (0xfffe - 0x370));
    return p >= 0xd800 && p < 0xe000 ? p - 0x800 : p;
  }
  return 0x10000 + Math.floor(draw() * (0x110000 - 0x10000));
};
const draw = draws(5600);
/** @type {string[]} */
const drawn = [];
for (let i = 0; i < DRAWN; i++) {
  const n = Math.floor(draw() * 41);
  let s = "";
  for (let k = 0; k < n; k++) s += String.fromCodePoint(point(draw));
  drawn.push(s);
}
/** @type {Record<string, Record<string, { differ: number, first: string }>>} option → program */
const modes = {};
lines.push(
  `Criterion 1: each option's owned and managed modules on ${String(DRAWN)} texts of 0 to 40 code points drawn from a seed, ASCII, Latin, the rest of the BMP and the supplementary planes; the texts on which the two modes differ.`,
  "",
  `| Option | ${PROGRAMS.map((p) => p.name).join(" | ")} |`,
  `| --- | ${PROGRAMS.map(() => "---").join(" | ")} |`,
);
for (const o of OPTIONS) {
  const owned = modules[`${o.name} owned`]?.mod ?? {};
  const managed = modules[`${o.name} managed`]?.mod ?? {};
  /** @type {Record<string, { differ: number, first: string }>} */
  const row = {};
  for (const p of PROGRAMS) {
    let differ = 0;
    let first = "";
    for (const s of drawn) {
      const a = value(() => fn(owned, p.fn)(encoder.encode(s)));
      const b = value(() => fn(managed, p.fn)(s));
      if (a !== b) {
        differ += 1;
        if (first === "") first = `${show(s)}: owned ${a}, managed ${b}`;
      }
    }
    row[p.name] = { differ, first };
  }
  modes[o.name] = row;
  console.error(`criterion 1, ${o.name}: ${String(DRAWN)} texts compared in both modes`);
  lines.push(
    `| ${o.name} | ${PROGRAMS.map((p) => String(row[p.name]?.differ ?? 0)).join(" | ")} |`,
  );
}
lines.push("");
for (const o of OPTIONS)
  for (const p of PROGRAMS) {
    const r = modes[o.name]?.[p.name];
    if (r && r.differ > 0) lines.push(`- ${o.name}, ${p.name}, first: ${r.first.slice(0, 240)}`);
  }
lines.push("");

// 2. The time, size by size.
/** @type {Record<number, Record<string, Record<string, number[]>>>} size → program → version → ms */
const times = {};
/** @type {Record<string, Set<string>>} program → versions too slow for the next size */
const tooSlow = Object.fromEntries(PROGRAMS.map((p) => [p.name, new Set()]));
/** @type {Record<string, number>} owned version → bytes its memory grew */
const grew = {};
/** @type {number[]} */
const noiseTs = [];
/** @type {number[]} */
const noiseFloor = [];
/** @type {Record<string, number>} program → units of its text at each size */
const units = {};
for (const size of SIZES) {
  const t = texts(size, sources);
  /** @type {Record<string, Record<string, number[]>>} */
  const local = {};
  for (const p of PROGRAMS) {
    const text = t[/** @type {"csv" | "text" | "source" | "markdown"} */ (p.text)];
    units[`${p.name} ${String(size)}`] = text.length;
    const run = calls(p, text);
    const skipped = new Set(tooSlow[p.name]);
    const versions = VERSIONS.filter((v) => !skipped.has(v) && v in run);
    /** @type {Record<string, number[]>} */
    const ms = Object.fromEntries(versions.map((v) => [v, /** @type {number[]} */ ([])]));
    let want = "";
    for (let r = 0; r < RUNS; r++) {
      // A warm-up of each version, discarded; one that would take more than
      // NEXT_MS a call at the next size, growing as n², is timed at this
      // size and not run at the next.
      for (const v of versions) {
        const before = process.memoryUsage().arrayBuffers;
        /** @type {unknown} */
        let result = null;
        let failed = "";
        const t0 = performance.now();
        try {
          result = run[v]?.();
        } catch (e) {
          failed = `error: ${String(e)}`;
        }
        const took = performance.now() - t0;
        if (r === 0) {
          const bySize = (agrees[String(size)] ??= {});
          const row = (bySize[p.name] ??= {});
          const got = failed === "" ? show(result) : failed;
          if (v === "ts") want = got;
          row[v] = got === want;
          // s1's managed modules are registered as failing outside ASCII;
          // any other version that differs is a bug of the bench or option.
          if (!row[v] && v !== "s1 managed")
            throw new Error(`${String(size)} ${p.name}: ${v} differs from the TypeScript`);
        }
        if (took * 100 > NEXT_MS) tooSlow[p.name]?.add(v);
        if (r === 0)
          console.error(`${String(size)} ${p.name}, ${v}: a call takes ${took.toFixed(1)} ms`);
        if (r === 0 && size === largest && v.endsWith(" owned"))
          grew[`${p.name}: ${v}`] = process.memoryUsage().arrayBuffers - before;
      }
      /** @type {Record<string, number[]>} */
      const runMs = Object.fromEntries(versions.map((v) => [v, /** @type {number[]} */ ([])]));
      for (let round = 0; round < ROUNDS; round++) {
        const order = round % 2 === 0 ? versions : [...versions].reverse();
        for (const v of order) {
          const t0 = performance.now();
          run[v]?.();
          runMs[v]?.push(performance.now() - t0);
        }
      }
      for (const v of versions) ms[v]?.push(...(runMs[v] ?? []));
      if (size === largest && p.name === "W3, tokens") {
        noiseTs.push(bootstrapMedian(ratios(runMs["ts again"] ?? [], runMs.ts ?? [])).halfWidth);
        noiseFloor.push(
          bootstrapMedian(ratios(runMs["floor again"] ?? [], runMs.floor ?? [])).halfWidth,
        );
      }
    }
    local[p.name] = ms;
  }
  times[size] = local;
}

/** @type {string[]} */
const same = [];
for (const size of SIZES)
  for (const p of PROGRAMS) {
    const row = agrees[String(size)]?.[p.name] ?? {};
    const differ = Object.keys(row).filter((v) => !row[v]);
    same.push(
      `- ${String(size)} units, ${p.name}: ${differ.length === 0 ? "every version run gives the TypeScript's value" : `every version run but ${differ.join(", ")} gives the TypeScript's value`}.`,
    );
  }
lines.splice(sameAt, 0, ...same, "");

/** @param {{ median: number, low: number, high: number }} c */
const ci = (c) =>
  Number.isNaN(c.median)
    ? "not run"
    : `${c.median.toFixed(3)} (${c.low.toFixed(3)} to ${c.high.toFixed(3)})`;
/** @type {Record<string, unknown>} */
const figures = {};
for (const size of SIZES) {
  lines.push(
    `## 2. The time, ${String(size)} units`,
    "",
    "Each version over the TypeScript written for speed (`ts`) and over s0's owned module, round by round, the median of the ratios (95 % interval), the runs pooled; its median time in ms.",
    "",
    `| Version | ${PROGRAMS.map((p) => `${p.name} / ts | / s0 | ms`).join(" | ")} |`,
    `| --- | ${PROGRAMS.map(() => "--- | --- | ---").join(" | ")} |`,
  );
  /** @type {Record<string, unknown>} */
  const bySize = {};
  for (const v of VERSIONS) {
    const cells = [];
    /** @type {Record<string, unknown>} */
    const byProgram = {};
    for (const p of PROGRAMS) {
      const t = times[size]?.[p.name] ?? {};
      const mine = t[v];
      if (!mine || mine.length === 0) {
        cells.push("not run", "", "");
        byProgram[p.name] = null;
        continue;
      }
      const overTs = bootstrapMedian(ratios(mine, t.ts ?? []));
      const overS0 = bootstrapMedian(ratios(mine, t["s0 owned"] ?? []));
      const ms = median(mine);
      cells.push(ci(overTs), ci(overS0), ms.toFixed(3));
      byProgram[p.name] = { overTs, overS0, ms };
    }
    bySize[v] = byProgram;
    lines.push(`| ${v} | ${cells.join(" | ")} |`);
  }
  figures[String(size)] = bySize;
  lines.push("");
}

// 3. How time grows.
/** @type {Record<string, unknown>} */
const growth = {};
lines.push(
  "## 3. How time grows",
  "",
  `The exponent k of t ≈ c · n^k over the sizes each version ran at, with its 95 % interval; a version is not run at the next size when a call times 100 would pass ${String(NEXT_MS)} ms.`,
  "",
  `| Version | ${PROGRAMS.map((p) => p.name).join(" | ")} |`,
  `| --- | ${PROGRAMS.map(() => "---").join(" | ")} |`,
);
for (const v of VERSIONS) {
  const cells = [];
  /** @type {Record<string, unknown>} */
  const row = {};
  for (const p of PROGRAMS) {
    const ran = SIZES.filter((s) => (times[s]?.[p.name]?.[v]?.length ?? 0) > 0);
    if (ran.length < 2) {
      cells.push(ran.length === 0 ? "not run" : "one size");
      row[p.name] = null;
      continue;
    }
    const k = exponent(
      ran.map((s) => units[`${p.name} ${String(s)}`] ?? s),
      ran.map((s) => times[s]?.[p.name]?.[v] ?? []),
    );
    const sizes = ran.length < SIZES.length ? `, ${String(ran.length)} sizes` : "";
    cells.push(`${k.k.toFixed(2)} (${k.low.toFixed(2)} to ${k.high.toFixed(2)})${sizes}`);
    row[p.name] = { ...k, sizes: ran };
  }
  growth[v] = row;
  lines.push(`| ${v} | ${cells.join(" | ")} |`);
}
lines.push("");

// 4. Bytes and memory.
lines.push(
  "## 4. Bytes and memory",
  "",
  "Each option's files, and how much a first call at the largest size made the process's array buffers grow (an owned module's memory only grows).",
  "",
  `| Option | owned .wasm | owned .js | managed .js | ${PROGRAMS.map((p) => `${p.name} memory grew`).join(" | ")} |`,
  `| --- | --- | --- | --- | ${PROGRAMS.map(() => "---").join(" | ")} |`,
);
for (const o of OPTIONS) {
  const owned = modules[`${o.name} owned`];
  const managed = modules[`${o.name} managed`];
  lines.push(
    `| ${o.name} | ${String(owned?.wasm ?? 0)} | ${String(owned?.js ?? 0)} | ${String(managed?.js ?? 0)} | ${PROGRAMS.map((p) => String(grew[`${p.name}: ${o.name} owned`] ?? "")).join(" | ")} |`,
  );
}
lines.push(
  "",
  `The noise on W3 at the largest size, each run's half-width: ts against itself ${noiseTs.map((x) => x.toFixed(3)).join(", ")}; the byte floor against itself ${noiseFloor.map((x) => x.toFixed(3)).join(", ")}.`,
  "",
);

console.log(lines.join("\n"));
if (!check) {
  const dir = join(bench, "options");
  mkdirSync(dir, { recursive: true });
  const sizes = Object.fromEntries(
    Object.entries(modules).map(([k, m]) => [k, { wasm: m.wasm, js: m.js }]),
  );
  writeFileSync(
    join(dir, "results.json"),
    `${JSON.stringify({ corpus: CORPUS, sizes: SIZES, rounds: ROUNDS, runs: RUNS, agrees, modes, figures, growth, grew, noise: { ts: noiseTs, floor: noiseFloor }, files: sizes })}\n`,
  );
  writeFileSync(join(dir, "RESULTS.md"), `${lines.join("\n")}\n`);
}
