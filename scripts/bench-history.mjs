// The history of the compiler (idea I123): the same programs, as written
// today, compiled by versions of perasc from the first that emitted
// WebAssembly to today's, and timed in the same rounds of one page against
// TypeScript. What a version gained is then the compiler's alone: the
// browser, the machine and the program are the same for all (finding M110).
//   1. Each version is taken from git and built (kept in target/history),
//      then asked to compile each program for production; a refusal is kept
//      with its first line, the reason.
//   2. What compiles is loaded in Chromium with the TypeScript, a new page for
//      each program and each run: the results equal TypeScript's, then 21
//      rounds after 2, the versions in an order drawn at each round; 3 runs.
//      Today's module is loaded twice, the A/A. The kernels alternate as
//      bench/browser/runner.js does, a call of each version after another.
//   3. The ratio of a version to TypeScript, and of today's to the version of
//      12 November, whose figures the README gave until 29 December: medians
//      of the rounds, with 95 % intervals by bootstrap (scripts/stats.mjs).
//   4. Bytes of each module, gzip, and of each compiler.
// The animation computes in f32 where TypeScript's rounds at each store: under
// one pixel in a thousand may differ (18 of 172,800), the same for every version.
// Usage: node scripts/bench-history.mjs [--check | --smoke | --against <ref>]
//        --check: today's compiler alone, one run of one small round: every
//        program's result checked, nothing written.
//        --smoke: every version and every size, one run of two rounds, its
//        page written to target/history/smoke: the script tried, no measure.
//        --against: before a decision lands, <ref>'s compiler and today's
//        alone, the whole measure, written to target/history/against; fails
//        when a program is slower by over 5 %, its interval leaving 1 out.
//        check-regression.mjs compares the modules' bytes, never their time.
// Writes bench/history/RESULTS.md and results.json, unless one of these is given.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";
import ts from "typescript";
import { circumstances, record } from "./run-record.mjs";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const check = process.argv.includes("--check");
const smoke = process.argv.includes("--smoke");
const refAt = process.argv.indexOf("--against");
const before = refAt > 0 ? process.argv[refAt + 1] : undefined;
if (refAt > 0 && before === undefined) throw new Error("--against takes a commit");
const RUNS = check || smoke ? 1 : 3;
const ROUNDS = check ? 1 : smoke ? 2 : 21;
const WARM = check || smoke ? 0 : 2;
const root = join(import.meta.dirname, "..");
const work = join(root, "target", "history");
const dir =
  before !== undefined
    ? join(work, "against")
    : smoke
      ? join(work, "smoke")
      : join(root, "bench", "history");

/**
 * The versions: the first compiler that emitted WebAssembly, then merges into
 * main, about one a week, and the one of the README's figures of November.
 * @type {[string, string][]}
 */
const MILESTONES = check
  ? [["HEAD", "today"]]
  : before !== undefined
    ? [
        [before, "before"],
        ["HEAD", "today"],
      ]
    : [
        ["484c80c", "first WebAssembly"],
        ["e2e0465", "PR #10"],
        ["7bfd693", "PR #27, the README's figures"],
        ["7a2ab5e", "PR #33"],
        ["4654f79", "PR #39"],
        ["61ede79", "PR #45"],
        ["334f148", "PR #53"],
        ["60564be", "PR #63"],
        ["9bb5040", "PR #68"],
        ["b52b99e", "PR #72"],
        ["73f0f01", "PR #84, 0.7.0"],
        ["HEAD", "today"],
      ];

/** The programs, as written today. @type {Record<string, string>} */
const SOURCES = {
  kernels: "bench/browser/kernels.peras",
  garden: "bench/garden/garden.peras",
  dashboard: "bench/data/dashboard.peras",
  stream: "examples/stream/src/telemetry.peras",
  animation: "bench/demo/particles.peras",
  plasma: "bench/frame/plasma-f3.peras",
  notes: "bench/next/notes.apeiron",
  ledger: "bench/next/ledger.peras",
  scene: "bench/next/particles.peras",
  routes: "bench/next/routes.peras",
};

/** @param {string} command @param {string[]} args @param {object} [options] */
function sh(command, args, options = {}) {
  return spawnSync(command, args, { encoding: "utf8", maxBuffer: 1 << 28, ...options });
}
/** @param {string[]} args */
const git = (...args) => sh("git", args, { cwd: root }).stdout.trim();
/** The version every gain is counted from. */
const FROM = before === undefined ? "7bfd693" : git("rev-parse", "--short=7", before);

// 1. The compilers.
mkdirSync(join(work, "bin"), { recursive: true });
/** @typedef {{ commit: string, label: string, date: string, perasc: string, bytes: number }} Version */
/** @type {Version[]} */
const versions = MILESTONES.map(([ref, label]) => {
  const commit = git("rev-parse", "--short=7", ref);
  const date = git("log", "-1", "--format=%cs", ref);
  const perasc = join(work, "bin", ref === "HEAD" ? "perasc-today" : `perasc-${commit}`);
  if (ref === "HEAD") {
    copyFileSync(join(root, "target", "release", "perasc"), perasc);
  } else if (!existsSync(perasc)) {
    console.log(`building perasc at ${commit}…`);
    const src = join(work, "src", commit);
    rmSync(src, { recursive: true, force: true });
    mkdirSync(src, { recursive: true });
    // `-m` dates the files now: with the commit's dates, older than what the
    // shared target holds, cargo would link the crates built for another
    // version (finding M009).
    const archive = sh("sh", ["-c", `git -C "${root}" archive ${commit} | tar -x -m -C "${src}"`]);
    if (archive.status !== 0) throw new Error(archive.stderr);
    const built = sh("cargo", ["build", "--release", "--locked", "-q", "-p", "perasc"], {
      cwd: src,
      env: { ...process.env, CARGO_TARGET_DIR: join(work, "build"), CARGO_INCREMENTAL: "0" },
    });
    if (built.status !== 0) throw new Error(`cargo build at ${commit}\n${built.stderr}`);
    copyFileSync(join(work, "build", "release", "perasc"), perasc);
    rmSync(src, { recursive: true, force: true });
  }
  return { commit, label, date, perasc, bytes: readFileSync(perasc).length };
});
const today = versions.at(-1);
if (today === undefined) throw new Error("no version");

// 2. The programs, compiled by each.
const out = join(work, "out");
rmSync(out, { recursive: true, force: true });
// The escape sequences of coloured diagnostics, removed from a reason.
const colours = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");
/** @typedef {{ ok: boolean, why?: string, bytes?: number }} Built */
/** @type {Record<string, Record<string, Built>>} */
const builds = {};
for (const v of versions) {
  /** @type {Record<string, Built>} */
  const of = {};
  builds[v.commit] = of;
  for (const [name, source] of Object.entries(SOURCES)) {
    const to = join(out, v.commit, name);
    const build = (/** @type {string[]} */ flags) =>
      sh(v.perasc, ["build", join(root, source), ...flags, "--out", to, "--lang", "en"]);
    // A production build where the compiler has one; the oldest has no option.
    let made = build(["--allocator", "tlsf"]);
    if (made.status !== 0 && !made.stderr.includes("error[E")) made = build([]);
    if (made.status !== 0) {
      const lines = `${made.stderr}${made.stdout}`.split("\n").map((l) => l.trim());
      const first = lines.find((l) => l.startsWith("error")) ?? lines.find((l) => l !== "");
      of[name] = { ok: false, why: (first ?? "refused").replace(colours, "").slice(0, 160) };
      continue;
    }
    const bytes = readdirSync(to)
      .filter((f) => f.endsWith(".js") || f.endsWith(".wasm"))
      .reduce((n, f) => n + gzipSync(readFileSync(join(to, f)), { level: 9 }).length, 0);
    of[name] = { ok: true, bytes };
  }
}
for (const [name, b] of Object.entries(builds[today.commit] ?? {}))
  if (!b.ok) throw new Error(`${name}: refused by today's compiler: ${b.why ?? ""}`);

// Today's modules a second time, under another address: the A/A.
cpSync(join(out, today.commit), join(out, "again", today.commit), { recursive: true });

// The TypeScript each is measured against, as it is written.
mkdirSync(join(out, "ts"), { recursive: true });
for (const [from, to] of /** @type {[string, string][]} */ ([
  ["bench/garden/garden.ts", "garden"],
  ["bench/data/summary.ts", "summary"],
  ["bench/data/dashboard-idiomatic.ts", "dashboard-idiomatic"],
  ["bench/data/generate.ts", "generate"],
  ["examples/stream/src/generate.ts", "stream/generate"],
  ["examples/stream/src/digest.ts", "stream/digest"],
  ["bench/demo/particles-typed.ts", "particles-typed"],
  ["bench/frame/plasma.ts", "plasma"],
  ["bench/next/notes.ts", "notes"],
  ["bench/next/ledger.ts", "ledger"],
  ["bench/next/particles.ts", "scene"],
  ["bench/next/routes.ts", "routes"],
])) {
  const js = ts.transpileModule(readFileSync(join(root, from), "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  mkdirSync(join(out, "ts", "stream"), { recursive: true });
  writeFileSync(join(out, "ts", `${to}.js`), js.replaceAll(/\.ts(["'])/g, ".js$1"));
}
for (const file of ["reference.js", "runner.js"])
  copyFileSync(join(root, "bench", "browser", file), join(out, "ts", file));

// 3. The page: each program prepared for each module, one call of it timed.
const PAGE = `
import { draws } from "/ts/stats.js";
const file = { kernels: "kernels", garden: "garden", dashboard: "dashboard", stream: "telemetry", animation: "particles", plasma: "plasma-f3", notes: "notes", ledger: "ledger", scene: "particles", routes: "routes" };
export async function load(where, name) {
  const m = await import("/" + where + "/" + name + "/" + file[name] + ".js");
  if (typeof m.default === "function") await m.default();
  return m;
}
const mix = (view) => { let h = 2166136261; const words = new Uint32Array(view.buffer, view.byteOffset, view.byteLength >> 2); for (const w of words) h = Math.imul(h ^ w, 16777619); return String(h >>> 0); };
const small = ${String(check)};
/** What one version of a program does: \`run\`, one call timed, and \`result\`, what it gave. */
const prepare = {
  garden(m) {
    const side = small ? 64 : 256, px = m.__perasHeap ? m.__perasHeap.array("i32", side * side) : new Uint32Array(side * side);
    return { run: () => { m.render(px, side, side, 8, 0.37, 0.83); }, result: () => mix(px.view ? px.view() : px) };
  },
  async dashboard(m, ts) {
    const { generate } = await import("/ts/generate.js"), { canonical } = await import("/ts/summary.js");
    const bytes = generate(small ? 1000 : 100000);
    let last;
    return { run: () => { last = m.summarize(ts ? bytes : new TextDecoder().decode(bytes)); }, result: () => canonical(last) };
  },
  async stream(m) {
    const { batch } = await import("/ts/stream/generate.js"), { canonical } = await import("/ts/stream/digest.js");
    const text = batch(0, small ? 500 : 10000);
    let last;
    return { run: () => { last = m.digest(text); }, result: () => canonical(last) };
  },
  animation(m) {
    const n = small ? 1000 : 300000, width = 480, height = 360, next = draws(11);
    const start = [[], [], [], []];
    for (let i = 0; i < n; i++) {
      const a = next() * Math.PI * 2, r = 20 + next() * 150, v = 0.4 + next();
      start[0].push(width / 2 + r * Math.cos(a)); start[1].push(height / 2 + r * Math.sin(a));
      start[2].push(-Math.sin(a) * v); start[3].push(Math.cos(a) * v);
    }
    const heap = m.__perasHeap;
    const floats = (xs) => { if (!heap) return Float32Array.from(xs); const a = heap.array("f32", n); a.view().set(xs); return a; };
    const whole = () => heap ? heap.array("i32", width * height) : new Uint32Array(width * height);
    const [xs, ys, vxs, vys] = start.map(floats), counts = heap ? whole() : new Int32Array(width * height), pixels = whole();
    return { run: () => { m.frame(xs, ys, vxs, vys, counts, pixels, width, height); }, result: () => { const v = pixels.view ? pixels.view() : pixels; return new Uint32Array(v.buffer, v.byteOffset, width * height).slice(); } };
  },
};
const alike = { animation: (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n * 1000 <= a.length; } };
const sized = { plasma: small ? 1 : 6, notes: small ? 100 : 2000, ledger: small ? 200 : 20000, scene: small ? 5 : 300, routes: small ? 5 : 60 };
for (const [name, n] of Object.entries(sized)) prepare[name] = (m) => { let last; return { run: () => { last = m.run(n); }, result: () => String(last) }; };
const reference = { garden: "garden", dashboard: "dashboard-idiomatic", stream: "stream/digest", animation: "particles-typed", plasma: "plasma", notes: "notes", ledger: "ledger", scene: "scene", routes: "routes" };

/** One run of one program: each version's times, after its result is TypeScript's; and why a version cannot run. */
export async function measure(name, versions, { rounds, warm, seed }) {
  const broken = {};
  if (name === "kernels") {
    const { several } = await import("/ts/runner.js");
    const builds = [];
    for (const v of versions) {
      try {
        const build = { name: v.name, peras: await load(v.where, name) };
        several([build], { scale: 0.01, runs: 1, warm: 0 });
        builds.push(build);
      } catch (e) { broken[v.name] = String(e).slice(0, 160); }
    }
    const cases = several(builds, { scale: small ? 0.01 : 1, runs: rounds, warm });
    return { broken, cases: cases.map((c) => ({ name: c.name, times: Object.fromEntries(c.result.map((r, i) => [i === 0 ? "TypeScript" : r.label, r.times])) })) };
  }
  const all = { TypeScript: await prepare[name](await import("/ts/" + reference[name] + ".js"), true) };
  all.TypeScript.run();
  const first = all.TypeScript.result(), equal = alike[name] ?? Object.is;
  for (const v of versions) {
    try {
      const one = await prepare[name](await load(v.where, name), false);
      one.run();
      if (!equal(one.result(), first)) throw new Error("not TypeScript's result");
      all[v.name] = one;
    } catch (e) { broken[v.name] = String(e).slice(0, 160); }
  }
  const names = Object.keys(all), times = Object.fromEntries(names.map((n) => [n, []])), draw = draws(seed);
  for (let r = -1 - warm; r < rounds; r++) {
    const order = names.map((n) => [draw(), n]).sort((a, b) => a[0] - b[0]);
    for (const [, n] of order) { const t0 = performance.now(); all[n].run(); const t = performance.now() - t0; if (r >= 0) times[n].push(t); }
    if (r === rounds - 1) {
      const want = all.TypeScript.result();
      for (const n of names) if (!equal(all[n].result(), want)) throw new Error(name + ", " + n + ": not TypeScript's result");
    }
  }
  return { broken, cases: [{ name, times }] };
}
`;
writeFileSync(join(out, "ts", "history.js"), PAGE);
copyFileSync(join(root, "scripts", "stats.mjs"), join(out, "ts", "stats.js"));
/** @type {Record<string, string>} */
const types = { ".js": "text/javascript", ".wasm": "application/wasm" };
const server = createServer((request, response) => {
  const path = new URL(request.url ?? "/", "http://x").pathname;
  /** @type {string | Uint8Array} */
  let body =
    '<!doctype html><meta charset="utf-8"><title>history</title><link rel="icon" href="data:,">';
  try {
    if (path !== "/") body = readFileSync(join(out, path));
  } catch {
    response.writeHead(404).end();
    return;
  }
  // Isolated, the page reads a clock of 5 µs in place of 100.
  const headers = {
    "content-type": path === "/" ? "text/html" : (types[extname(path)] ?? "text/plain"),
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-embedder-policy": "require-corp",
  };
  response.writeHead(200, headers).end(body);
});
await new Promise((resolve) => {
  server.listen(0, "127.0.0.1", () => {
    resolve(undefined);
  });
});
const address = server.address();
const port = typeof address === "object" && address !== null ? address.port : 0;
const executablePath = process.env.PERAS_CHROMIUM;
const browser = await chromium.launch(executablePath === undefined ? {} : { executablePath });
const made = circumstances("bench-history.mjs", {
  rounds: ROUNDS,
  browser: `Chromium ${browser.version()}`,
  options: { runs: RUNS, warm: WARM },
});

/**
 * The version a time belongs to. The runner of the kernels names JavaScript's
 * variants, the first as usually written, and each build's, whose arrays stay
 * in its memory where it has both.
 * @param {string} label
 */
function versionOf(label) {
  if (label.startsWith("JavaScript") || label.includes(", copied")) return undefined;
  return label.split(": ")[0];
}

/** Every run's times, by program, by version. @type {Record<string, Record<string, number[][]>>} */
const times = {};
const AGAIN = "today again";
for (const name of Object.keys(SOURCES)) {
  const able = versions
    .filter((v) => builds[v.commit]?.[name]?.ok === true)
    .map((v) => ({ name: v === today ? "today" : v.commit, where: v.commit }));
  able.push({ name: AGAIN, where: `again/${today.commit}` });
  for (let run = 0; run < RUNS; run++) {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${String(port)}/`);
    const got =
      /** @type {{ broken: Record<string, string>, cases: { name: string, times: Record<string, number[]> }[] }} */ (
        await page.evaluate(
          `import("/ts/history.js").then((m) => m.measure(${JSON.stringify(name)}, ${JSON.stringify(able)}, ${JSON.stringify({ rounds: ROUNDS, warm: WARM, seed: 1000 * run + 7 })}))`,
        )
      );
    await page.close();
    for (const [version, why] of Object.entries(got.broken)) {
      const v = version === "today" || version === AGAIN ? today.commit : version;
      if (v === today.commit) throw new Error(`${name}, today: ${why}`);
      (builds[v] ??= {})[name] = { ok: false, why };
    }
    for (const { name: program, times: of } of got.cases) {
      const all = (times[program] ??= {});
      for (const [label, xs] of Object.entries(of)) {
        const version = versionOf(label);
        if (version !== undefined) (all[version] ??= []).push(xs);
      }
    }
  }
  console.log(`${name}: ${String(able.length - 1)} of ${String(versions.length)} versions`);
}
await browser.close();
server.close();
if (check) {
  console.log(
    `Today's compiler gives TypeScript's results on ${String(Object.keys(times).length)} programs.`,
  );
  process.exit(0);
}

// 4. The page of results.
/** @param {string} program @param {string} version */
const roundsOf = (program, version) => (times[program]?.[version] ?? []).flat();
/** @param {string} program @param {string} a @param {string} b */
function against(program, a, b) {
  const [x, y] = [roundsOf(program, a), roundsOf(program, b)];
  return x.length === 0 || y.length === 0 ? undefined : bootstrapMedian(ratios(x, y));
}
/** @param {number} x */
const number = (x) => (x < 0.095 ? x.toFixed(3) : x < 9.95 ? x.toFixed(2) : x.toFixed(1));
/** @param {{ median: number, low: number, high: number } | undefined} r */
const interval = (r) =>
  r === undefined ? "–" : `${number(r.median)} (${number(r.low)} to ${number(r.high)})`;
/** @param {Version} v */
const key = (v) => (v === today ? "today" : v.commit);
/** @param {Version} v */
const head = (v) =>
  v === today ? `today, \`${v.commit}\`` : `${v.date.slice(5)}, \`${v.commit}\``;
/** @param {string[]} cells */
const line = (cells) => `| ${cells.join(" | ")} |`;
/** @param {number} n */
const rule = (n) => `| --- | ${Array(n).fill("--:").join(" | ")} |`;
/** The program a row of times comes from: the kernels are one module. @param {string} program */
const moduleOf = (program) => (program in SOURCES ? program : "kernels");

/** @type {Record<string, { from: string, gain: ReturnType<typeof against>, again: ReturnType<typeof against>, ratios: Record<string, ReturnType<typeof against>> }>} */
const measured = {};
for (const program of Object.keys(times)) {
  const able = versions.filter((v) => builds[v.commit]?.[moduleOf(program)]?.ok === true);
  const from = able.find((v) => v.commit === FROM) ?? able[0] ?? today;
  measured[program] = {
    from: from.commit,
    gain: from === today ? undefined : against(program, "today", key(from)),
    again: against(program, AGAIN, "today"),
    ratios: Object.fromEntries(able.map((v) => [v.commit, against(program, key(v), "TypeScript")])),
  };
}
const programs = Object.keys(measured);
const report = [
  "# The history of the compiler",
  "",
  `Generated by \`node scripts/bench-history.mjs\` at \`${made.commit.slice(0, 7)}\`: the same programs, as written today, compiled by ${String(versions.length)} versions of perasc and timed in the same rounds of one page, so that what changes is the compiler alone. ${made.machine}; ${made.browser ?? ""}; ${String(RUNS)} runs of ${String(ROUNDS)} rounds; production builds; each result checked against TypeScript's. Every round is in [results.json](results.json).`,
  "",
  "## What the compiler gained",
  "",
  "Today's time over the version of 12 November's, whose figures the README gave until 29 December, or over the first version that compiles the program; median of the rounds, 95 % interval. Under 1, faster. The A/A is today's module against itself. Where it leaves 1, the program runs at more than one speed, and its ratio says nothing under that gap (finding M123).",
  "",
  line(["Program", "Since", "Today / then", "A/A"]),
  "| --- | --- | --: | --: |",
  ...programs.map((p) => {
    const m = measured[p];
    const v = versions.find((x) => x.commit === m?.from);
    return line([p, v?.date ?? "", interval(m?.gain), interval(m?.again)]);
  }),
  "",
  "## Against TypeScript, version by version",
  "",
  "The version's time over TypeScript's, as it is usually written; for the kernels, the first JavaScript variant of [reference.js](../browser/reference.js), for `animation` the typed arrays. Under 1, Peras is faster; a dash, a program the version refuses.",
  "",
  line(["Program", ...versions.map(head)]),
  rule(versions.length),
  ...programs.map((p) =>
    line([
      p,
      ...versions.map((v) => {
        const r = measured[p]?.ratios[v.commit];
        return r === undefined ? "–" : number(r.median);
      }),
    ]),
  ),
  "",
  "## Bytes, minified by nothing, gzip",
  "",
  line(["Module", ...versions.map(head)]),
  rule(versions.length),
  ...Object.keys(SOURCES).map((p) =>
    line([
      p,
      ...versions.map((v) => {
        const b = builds[v.commit]?.[p]?.bytes;
        return b === undefined ? "–" : b.toLocaleString("en");
      }),
    ]),
  ),
  line(["_the compiler itself_", ...versions.map((v) => v.bytes.toLocaleString("en"))]),
  "",
  "## What a version refused",
  "",
  ...versions.flatMap((v) =>
    Object.entries(builds[v.commit] ?? {})
      .filter(([, b]) => !b.ok)
      .map(([p, b]) => `- \`${v.commit}\`, ${p}: ${b.why ?? ""}`),
  ),
  "",
].join("\n");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "RESULTS.md"), report);
record(join(dir, "results.json"), made, {
  versions: versions.map(({ commit, label, date, bytes }) => ({ commit, label, date, bytes })),
  from: FROM,
  builds,
  measured,
  medianMs: Object.fromEntries(
    programs.map((p) => [
      p,
      Object.fromEntries(Object.entries(times[p] ?? {}).map(([v, xs]) => [v, median(xs.flat())])),
    ]),
  ),
  times,
});
console.log(report);
if (before !== undefined) {
  const slower = programs.filter((p) => {
    const gain = measured[p]?.gain;
    return gain !== undefined && gain.median > 1.05 && gain.low > 1;
  });
  // A module that is not at its own speed when it is timed twice runs at more
  // than one: what it says of the compiler is not shown, either way.
  const unsettled = programs.filter((p) => {
    const again = measured[p]?.again;
    return again !== undefined && Math.max(again.median, 1 / again.median) > 1.05;
  });
  if (slower.length > 0) {
    console.error(`slower than ${FROM} by over 5 %: ${slower.join(", ")}`);
    process.exit(1);
  }
  console.log(`no program is slower than ${FROM} by over 5 %`);
  if (unsettled.length > 0) {
    console.log(`not shown, their own control leaving 1: ${unsettled.join(", ")}`);
  }
}
