// Decision 0056, the characters of a string: the floor of the options that
// read bytes (finding M041), before any option is built. W1 to W3 in four
// versions, in Node, in one process (finding M017):
//   floor   bench/chars/floor.peras, over an Array<u8> of the text's UTF-8
//           bytes, built for production: what s.byteAt(i) would compile to;
//   s0      bench/chars/s0.peras, today's Peras, split("") and a table;
//   ts      bench/chars/chars.ts, TypeScript written for speed (charCodeAt);
//   usual   the same TypeScript as usually written (for…of, a regex).
// 1. The same result: every version gives the same value on every text.
// 2. The time: rounds alternating their order, floor and ts each timed
//    against itself in the same rounds (A/A), three runs; each version over
//    ts and over s0, round by round, the median and its 95 % interval.
// The texts are drawn from a seed: W1 a CSV of printable ASCII, W2 French
// and code mixed with letters outside ASCII and emoji, W3 the repository's
// Peras source repeated. The floor's bytes are in the module's memory before
// any time is taken; s0 is given a Uint8Array of UTF-8, copied into the
// module at each call, as a String parameter takes it (decision 0020).
//
// Usage: node scripts/bench-chars.mjs [--check] [--s3] [--bytes N] [--rounds N] [--runs N]
//        --check: small texts, the same results checked, one round, nothing written.
//        --s3: the floor of s3 (opaque indices) timed beside the others,
//        written to bench/chars/floor-s3/; --check always checks its result.
// Writes bench/chars/floor/results.json and RESULTS.md, unless --check.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { TextDecoder, TextEncoder } from "node:util";
import { texts } from "./chars-texts.mjs";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const check = process.argv.includes("--check");
const s3 = process.argv.includes("--s3");
/** @param {string} flag @param {number} fallback */
const number = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  return i > 0 ? Number(process.argv[i + 1]) : fallback;
};
const BYTES = check ? 20_000 : number("--bytes", 1_000_000);
const ROUNDS = check ? 1 : number("--rounds", 21);
const RUNS = check ? 1 : number("--runs", 3);
const root = join(import.meta.dirname, "..");
const bench = join(root, "bench", "chars");
const out = join(root, "target", "bench-chars");
const perasc = join(root, "target", "release", "perasc");

// The modules, built for production (finding M029).
for (const name of ["floor", "floor-s3", "floor-s3-fused", "s0"]) {
  const built = spawnSync(
    perasc,
    [
      "build",
      join(bench, `${name}.peras`),
      "--out",
      join(out, name),
      "--allocator",
      "tlsf",
      "--color",
      "never",
    ],
    { encoding: "utf8" },
  );
  if (built.status !== 0) throw new Error(`perasc ${name}: ${built.stderr}`);
}
/** @param {string} file @returns {Promise<Record<string, unknown>>} */
const load = async (file) => {
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(file).href);
  return /** @type {Record<string, unknown>} */ (loaded);
};
/** @typedef {(...args: unknown[]) => unknown} Fn */
const floor = await load(join(out, "floor", "floor.js"));
// s3, built with its places (decision 0056).
{
  const made = spawnSync(
    perasc,
    [
      "build",
      join(bench, "s3.peras"),
      "--out",
      join(out, "s3"),
      "--allocator",
      "tlsf",
      "--color",
      "never",
    ],
    { encoding: "utf8", env: { ...process.env, PERAS_PROTO_CHARS: "s3" } },
  );
  if (made.status !== 0) throw new Error(`perasc s3: ${made.stderr}`);
}
const s3Module = await load(join(out, "s3", "s3.js"));
const floorS3 = await load(join(out, "floor-s3", "floor-s3.js"));
const floorS3Fused = await load(join(out, "floor-s3-fused", "floor-s3-fused.js"));
const s0 = await load(join(out, "s0", "s0.js"));
const ts = await load(join(bench, "chars.ts"));
/** @param {Record<string, unknown>} m @param {string} k @returns {Fn} */
const fn = (m, k) => /** @type {Fn} */ (m[k]);
const heap = /** @type {{ array: (kind: string, n: number) => { view: () => Uint8Array } }} */ (
  floor.__perasHeap
);
const floorS3Heap = /** @type {typeof heap} */ (floorS3.__perasHeap);
const fusedHeap = /** @type {typeof heap} */ (floorS3Fused.__perasHeap);

// s2c's cursor, on the cases it could get wrong, with both allocators: the
// same units as JavaScript, the module called twice (finding M035).
for (const allocator of ["tlsf", "debug"]) {
  const dir = join(out, `cursor-${allocator}`);
  const made = spawnSync(
    perasc,
    [
      "build",
      join(bench, "cursor.peras"),
      "--out",
      dir,
      "--allocator",
      allocator,
      "--color",
      "never",
    ],
    { encoding: "utf8", env: { ...process.env, PERAS_PROTO_CHARS: "s2c" } },
  );
  if (made.status !== 0) throw new Error(`perasc cursor: ${made.stderr}`);
  const c = await load(join(dir, "cursor.js"));
  /** @param {string} s */
  const units = (s) => [...Array(s.length).keys()].map((i) => s.charCodeAt(i));
  /** @type {[string, unknown[], unknown[]][]} */
  const cases = [];
  for (let pass = 0; pass < 2; pass++) {
    for (const s of ["", "a", "Éloïse 🌊 ✨", "🦉🦉x🦉", "aé€🌊"])
      cases.push([
        `forward ${s}`,
        [.../** @type {Iterable<unknown>} */ (fn(c, "forward")(s))],
        [...units(s), ...units(s).reverse()],
      ]);
    let k = "aé";
    const grown = [k.charCodeAt(1)];
    k += "🦉z";
    grown.push(k.charCodeAt(1), k.charCodeAt(2), k.charCodeAt(3), k.charCodeAt(4));
    cases.push(["grown", [.../** @type {Iterable<unknown>} */ (fn(c, "grown")())], grown]);
    cases.push([
      "swapped",
      [.../** @type {Iterable<unknown>} */ (fn(c, "swapped")(30))],
      [...Array(30).keys()].map((i) => ((i % 2 === 0 ? "é" : "ab") + "xyz").charCodeAt(2)),
    ]);
  }
  for (const [what, got, want] of cases)
    if (JSON.stringify(got) !== JSON.stringify(want))
      throw new Error(
        `s2c ${allocator}, ${what}: ${JSON.stringify(got)} where JavaScript gives ${JSON.stringify(want)}`,
      );
}

// s3's places, on the cases they could get wrong: owned with both
// allocators and managed, the same code points as JavaScript, the same error
// past the end, the module called twice (finding M035).
mkdirSync(join(out, "places"), { recursive: true });
copyFileSync(join(bench, "places.peras"), join(out, "places", "places.apeiron"));
/** @type {[string, string, string][]} mode, source, allocator */
const placeBuilds = [
  ["tlsf", join(bench, "places.peras"), "tlsf"],
  ["debug", join(bench, "places.peras"), "debug"],
  ["managed", join(out, "places", "places.apeiron"), "debug"],
];
// s3i, its code points decoded in the loop, on the same cases.
for (const [proto, [mode, source, allocator]] of ["s3", "s3i", "s3r2"].flatMap((p) =>
  placeBuilds.map((b) => /** @type {[string, [string, string, string]]} */ ([p, b])),
)) {
  const dir = join(out, `places-${proto}-${mode}`);
  const made = spawnSync(
    perasc,
    ["build", source, "--out", dir, "--allocator", allocator, "--color", "never"],
    { encoding: "utf8", env: { ...process.env, PERAS_PROTO_CHARS: proto } },
  );
  if (made.status !== 0) throw new Error(`perasc places: ${made.stderr}`);
  const m = await load(join(dir, "places.js"));
  /** @param {string} s */
  const points = (s) => {
    /** @type {number[]} */
    const out = [];
    for (const c of s) out.push(c.codePointAt(0) ?? -1);
    return out;
  };
  /** @type {[string, unknown, unknown][]} */
  const cases = [];
  for (let pass = 0; pass < 2; pass++) {
    for (const s of ["", "a", "Éloïse 🌊 ✨", "🦉🦉x🦉", "aé€🌊", "\u{10FFFF}日本\u0000"]) {
      cases.push([
        `points ${s}`,
        [.../** @type {Iterable<unknown>} */ (fn(m, "points")(s))],
        points(s),
      ]);
      cases.push([`count ${s}`, fn(m, "count")(s), points(s).length]);
    }
    cases.push(["kept", [.../** @type {Iterable<unknown>} */ (fn(m, "kept")())], [0xe9, 0x1f989]]);
    cases.push(["swapped", fn(m, "swapped")(), 97 * 1000000 + 122]);
    cases.push(["stepped", fn(m, "stepped")("a🦉"), 97 * 1000000 + 0x1f989]);
    {
      let error = "none";
      try {
        fn(m, "stepped")("a");
      } catch (e) {
        error = String(e).replace(/^\w+: /, "");
      }
      cases.push(["stepped past", error, "index 1 is out of bounds: the length is 1"]);
    }
    for (const s of ["a", "é🦉x", "🦉🦉", "ab€"]) {
      /** @type {string[]} */
      const cps = [];
      for (const c of s) cps.push(c);
      cases.push([
        `between ${s}`,
        fn(m, "between")(s),
        `${cps.slice(1).join("")}|${cps.slice(0, -1).join("")}`,
      ]);
    }
    for (const name of ["past", "stepPast"]) {
      let error = "none";
      try {
        fn(m, name)("é🦉");
      } catch (e) {
        error = String(e).replace(/^\w+: /, "");
      }
      // A place is a count of bytes in an owned module, of UTF-16 units in a
      // managed one: the error names it as each counts.
      const end = mode === "managed" ? "é🦉".length : new TextEncoder().encode("é🦉").length;
      cases.push([
        name,
        error,
        `index ${String(end)} is out of bounds: the length is ${String(end)}`,
      ]);
    }
  }
  for (const [what, got, want] of cases)
    if (JSON.stringify(got) !== JSON.stringify(want))
      throw new Error(
        `${proto} ${mode}, ${what}: ${JSON.stringify(got)} where JavaScript gives ${JSON.stringify(want)}`,
      );
}

// s1b's and s2's slices, against their rules: owned with both allocators
// and managed, every bound of a grid on strings from every plane, the
// module called twice (finding M035).
/** The rule of a bound, in a count of `n`, moved back while `inside`. @param {number} i @param {number} n @param {(i: number) => boolean} inside */
const bound = (i, n, inside) => {
  let at = i < 0 ? Math.max(i + n, 0) : Math.min(i, n);
  while (at > 0 && at < n && inside(at)) at -= 1;
  return at;
};
/** @param {string} s @param {number} a @param {number} b */
const byteRule = (s, a, b) => {
  const d = new TextEncoder().encode(s);
  /** @param {number} i */
  const inside = (i) => ((d[i] ?? 0) & 0xc0) === 0x80;
  const x = bound(a, d.length, inside);
  return new TextDecoder().decode(d.subarray(x, Math.max(bound(b, d.length, inside), x)));
};
/** @param {string} s @param {number} a @param {number} b */
const unitRule = (s, a, b) => {
  /** @param {number} i */
  const inside = (i) => {
    const u = s.charCodeAt(i);
    const v = s.charCodeAt(i - 1);
    return u >= 0xdc00 && u < 0xe000 && v >= 0xd800 && v < 0xdc00;
  };
  const x = bound(a, s.length, inside);
  return s.slice(x, Math.max(bound(b, s.length, inside), x));
};
for (const [
  file,
  proto,
  rule,
] of /** @type {[string, string, (s: string, a: number, b: number) => string][]} */ ([
  ["slice-bytes", "s1b", byteRule],
  ["slice-units", "s2w", unitRule],
  ["slice-units", "s2c", unitRule],
])) {
  mkdirSync(join(out, file), { recursive: true });
  copyFileSync(join(bench, `${file}.peras`), join(out, file, `${file}.apeiron`));
  /** @type {[string, string, string][]} mode, source, allocator */
  const builds = [
    ["tlsf", join(bench, `${file}.peras`), "tlsf"],
    ["debug", join(bench, `${file}.peras`), "debug"],
    ["managed", join(out, file, `${file}.apeiron`), "debug"],
  ];
  for (const [mode, source, allocator] of builds) {
    const dir = join(out, `${file}-${proto}-${mode}`);
    const made = spawnSync(
      perasc,
      ["build", source, "--out", dir, "--allocator", allocator, "--color", "never"],
      { encoding: "utf8", env: { ...process.env, PERAS_PROTO_CHARS: proto } },
    );
    if (made.status !== 0) throw new Error(`perasc ${file}: ${made.stderr}`);
    const cut = fn(await load(join(dir, `${file}.js`)), "cut");
    for (let pass = 0; pass < 2; pass++)
      for (const s of ["", "abc", "é€🦉x", "🦉🦉", "a\u{10FFFF}b日"])
        for (const a of [-40, -5, -2, -1, 0, 1, 2, 3, 5, 40])
          for (const b of [-40, -5, -2, -1, 0, 1, 2, 3, 5, 40]) {
            const got = cut(s, a, b);
            const want = rule(s, a, b);
            if (got !== want)
              throw new Error(
                `${proto} ${file} ${mode}: ${JSON.stringify(s)}.(${String(a)}, ${String(b)}) gives ${JSON.stringify(got)} where its rule gives ${JSON.stringify(want)}`,
              );
          }
  }
}

// The texts, drawn from a seed; W3's from the repository's Peras source.
const sources = spawnSync("git", ["ls-files", "*.peras"], { cwd: root, encoding: "utf8" })
  .stdout.split("\n")
  .filter((f) => f !== "")
  .map((f) => readFileSync(join(root, f), "utf8"))
  .join("\n");
const { csv, text, source } = texts(BYTES, sources);

/** @type {{ name: string, text: string, floor: string, s0: string, ts: string, usual: string }[]} */
const programs = [
  { name: "W1, rows", text: csv, floor: "rows", s0: "rows", ts: "rowsFast", usual: "rowsUsual" },
  {
    name: "W2, classes",
    text,
    floor: "classes",
    s0: "classes",
    ts: "classesFast",
    usual: "classesUsual",
  },
  {
    name: "W3, tokens",
    text: source,
    floor: "tokens",
    s0: "tokens",
    ts: "tokensFast",
    usual: "tokensUsual",
  },
];
const encoder = new TextEncoder();
/** @type {{ name: string, bytes: number, run: Record<string, () => unknown> }[]} */
const cases = programs.map((p) => {
  const utf8 = encoder.encode(p.text);
  const lent = heap.array("u8", utf8.length);
  lent.view().set(utf8);
  const floorS3Lent = floorS3Heap.array("u8", utf8.length);
  floorS3Lent.view().set(utf8);
  const fusedLent = fusedHeap.array("u8", utf8.length);
  fusedLent.view().set(utf8);
  return {
    name: p.name,
    bytes: utf8.length,
    run: {
      floor: () => fn(floor, p.floor)(lent, utf8.length),
      "floor again": () => fn(floor, p.floor)(lent, utf8.length),
      "floor s3": () => fn(floorS3, p.floor)(floorS3Lent, utf8.length),
      "floor s3 fused": () => fn(floorS3Fused, p.floor)(fusedLent, utf8.length),
      s0: () => fn(s0, p.s0)(utf8),
      s3: () => fn(s3Module, p.s0)(utf8),
      ts: () => fn(ts, p.ts)(p.text),
      "ts again": () => fn(ts, p.ts)(p.text),
      usual: () => fn(ts, p.usual)(p.text),
    },
  };
});

// 1. The same result.
const lines = [
  "# The characters of a string: the floor",
  "",
  `Generated by \`node scripts/bench-chars.mjs\`, for [decision 0056](../../../docs/en/decisions/0056-characters-of-a-string.md). ${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores; Node ${process.version}; the Peras modules built for production; ${String(ROUNDS)} rounds, ${String(RUNS)} runs.`,
  "",
  "## 1. The same result",
  "",
];
for (const c of cases) {
  const values = Object.fromEntries(
    Object.entries(c.run).map(([k, f]) => [k, JSON.stringify(f())]),
  );
  const distinct = new Set(Object.values(values));
  if (distinct.size !== 1)
    throw new Error(`${c.name}: the versions differ: ${JSON.stringify(values)}`);
  lines.push(`- ${c.name}, ${String(c.bytes)} bytes: every version gives ${values.floor ?? ""}.`);
}
lines.push("");

// 2. The time.
const VERSIONS = [
  "floor",
  "floor again",
  ...(s3 ? ["floor s3", "floor s3 fused"] : []),
  "s0",
  "ts",
  "ts again",
  "usual",
];
/** @type {Record<string, Record<string, number[]>>} program → version → ms */
const times = Object.fromEntries(
  cases.map((c) => [
    c.name,
    Object.fromEntries(VERSIONS.map((v) => [v, /** @type {number[]} */ ([])])),
  ]),
);
/** @type {Record<string, number[]>} */
const noise = { floor: [], ts: [] };
for (let run = 0; run < RUNS; run++) {
  /** @type {Record<string, Record<string, number[]>>} */
  const local = Object.fromEntries(
    cases.map((c) => [
      c.name,
      Object.fromEntries(VERSIONS.map((v) => [v, /** @type {number[]} */ ([])])),
    ]),
  );
  // A warm-up of each version, discarded.
  for (const c of cases) for (const v of VERSIONS) c.run[v]?.();
  for (let round = 0; round < ROUNDS; round++) {
    const order = round % 2 === 0 ? VERSIONS : [...VERSIONS].reverse();
    for (const c of cases)
      for (const v of order) {
        const t0 = performance.now();
        c.run[v]?.();
        local[c.name]?.[v]?.push(performance.now() - t0);
      }
  }
  for (const c of cases)
    for (const v of VERSIONS) times[c.name]?.[v]?.push(...(local[c.name]?.[v] ?? []));
  const w3 = local["W3, tokens"] ?? {};
  noise.floor?.push(bootstrapMedian(ratios(w3["floor again"] ?? [], w3.floor ?? [])).halfWidth);
  noise.ts?.push(bootstrapMedian(ratios(w3["ts again"] ?? [], w3.ts ?? [])).halfWidth);
}
/** @param {{ median: number, low: number, high: number }} c */
const ci = (c) => `${c.median.toFixed(3)} (${c.low.toFixed(3)} to ${c.high.toFixed(3)})`;
lines.push(
  "## 2. The time",
  "",
  "Each version over TypeScript written for speed (`ts`) and over today's Peras (`s0`), round by round, the median of the ratios (95 % interval), the runs pooled; beneath, its median time.",
  "",
  "| Program | floor / ts | floor / s0 | s0 / ts | usual / ts | floor again / floor | ts again / ts |",
  "| --- | --- | --- | --- | --- | --- | --- |",
);
/** @type {Record<string, unknown>} */
const figures = {};
for (const c of cases) {
  const t = times[c.name] ?? {};
  /** @param {string} a @param {string} b */
  const r = (a, b) => bootstrapMedian(ratios(t[a] ?? [], t[b] ?? []));
  const row = {
    floorTs: r("floor", "ts"),
    floorS0: r("floor", "s0"),
    ...(s3
      ? {
          s3Ts: r("floor s3", "ts"),
          s3S0: r("floor s3", "s0"),
          fusedTs: r("floor s3 fused", "ts"),
          fusedS0: r("floor s3 fused", "s0"),
          fusedFloor: r("floor s3 fused", "floor"),
        }
      : {}),
    s0Ts: r("s0", "ts"),
    usualTs: r("usual", "ts"),
    aaFloor: r("floor again", "floor"),
    aaTs: r("ts again", "ts"),
    ms: Object.fromEntries(VERSIONS.map((v) => [v, median(t[v] ?? [])])),
  };
  figures[c.name] = row;
  lines.push(
    `| ${c.name} | ${ci(row.floorTs)} | ${ci(row.floorS0)} | ${ci(row.s0Ts)} | ${ci(row.usualTs)} | ${ci(row.aaFloor)} | ${ci(row.aaTs)} |`,
    `| ms | ${(row.ms.floor ?? 0).toFixed(2)} | | ${(row.ms.s0 ?? 0).toFixed(2)} | ${(row.ms.usual ?? 0).toFixed(2)} | | ${(row.ms.ts ?? 0).toFixed(2)} |`,
  );
}
if (s3) {
  lines.push(
    "",
    "### The floor of s3",
    "",
    "s3's two forms, with calls (`floor-s3.peras`) and fused (`floor-s3-fused.peras`), over the same references; the better is s3's floor. Beneath, the median times.",
    "",
    "| Program | calls / ts | calls / s0 | fused / ts | fused / s0 | fused / byte floor |",
    "| --- | --- | --- | --- | --- | --- |",
  );
  for (const c of cases) {
    const row =
      /** @type {Record<string, { median: number, low: number, high: number }> & { ms: Record<string, number> }} */ (
        figures[c.name]
      );
    const cell = (/** @type {string} */ k) => {
      const v = row[k];
      return v ? ci(v) : "";
    };
    lines.push(
      `| ${c.name} | ${cell("s3Ts")} | ${cell("s3S0")} | ${cell("fusedTs")} | ${cell("fusedS0")} | ${cell("fusedFloor")} |`,
      `| ms | ${(row.ms["floor s3"] ?? 0).toFixed(2)} | | ${(row.ms["floor s3 fused"] ?? 0).toFixed(2)} | | |`,
    );
  }
}
lines.push(
  "",
  `The noise on W3, each run's half-width: floor against itself ${(noise.floor ?? []).map((x) => x.toFixed(3)).join(", ")}; ts against itself ${(noise.ts ?? []).map((x) => x.toFixed(3)).join(", ")}.`,
  "",
);
console.log(lines.join("\n"));
if (!check) {
  const dir = join(bench, s3 ? "floor-s3" : "floor");
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "results.json"),
    `${JSON.stringify({ figures, noise, bytes: BYTES, rounds: ROUNDS, runs: RUNS }, null, 2)}\n`,
  );
  writeFileSync(join(dir, "RESULTS.md"), `${lines.join("\n")}\n`);
}
