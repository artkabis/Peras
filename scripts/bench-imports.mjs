// Decision 0080: managed modules that import each other, measured under its
// registered protocol. Each program is built twice from the same code: a0,
// one file, and m1, split into files that import each other (bench/imports).
//   0. The floor of m3 and m2: the runtime helpers written in more than one
//      file of m1's `perasc build`, the bytes writing them once could save.
//   1. Correctness: m1 gives a0's result, built by `perasc build` and run in
//      Node, and bundled by `vite build` and run in Chromium.
//   2. Speed: m1 against a0, and a0 against a second copy of itself (the
//      A/A, finding M042), in one process, the order alternated round by
//      round, two calls of warm-up a version; Node runs `perasc build`'s
//      ES modules as they are, Chromium `vite build`'s bundles. The median of
//      the ratios round by round, its 95 % interval by bootstrap
//      (scripts/stats.mjs), each run; the bound 1.02 widened by the A/A's
//      margin.
//   3. CPU load: the time the process's cores were busy over the wall time,
//      in Node. Memory: V8's heap retained by a workload's result, after a
//      collection, in Node. Bytes: each version's `vite build` bundle, raw
//      and gzipped.
//
// Usage: node scripts/bench-imports.mjs [--check] [--rounds N] [--runs N]
//        --check: small sizes, one round, one run, nothing written.
// Writes bench/imports/results.json (every round's raw time) and RESULTS.md.
import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { cpus } from "node:os";
import { basename, dirname, extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";
import { build } from "vite";
import peras from "../packages/vite-plugin-peras/src/index.ts";
import { bootstrapMedian, ratios } from "./stats.mjs";

setFlagsFromString("--expose-gc");
/** @type {unknown} */
const gcAny = runInNewContext("gc");
const gc = /** @type {() => void} */ (gcAny);

const root = join(import.meta.dirname, "..");
const argv = process.argv.slice(2);
const known = ["--check", "--rounds", "--runs"];
for (const [i, a] of argv.entries())
  if (a.startsWith("--") ? !known.includes(a) : !["--rounds", "--runs"].includes(argv[i - 1] ?? ""))
    throw new Error(`unknown argument ${a}; usage in the header`);
const check = argv.includes("--check");
const number = (/** @type {string} */ flag, /** @type {number} */ fallback) => {
  const at = argv.indexOf(flag);
  return at === -1 ? fallback : Number(argv[at + 1]);
};
const ROUNDS = check ? 1 : number("--rounds", 21);
const RUNS = check ? 1 : number("--runs", 3);
const WARM = 2;
const BOUND = 1.02;
const perasc = join(root, "target", "release", "perasc");
const work = join(root, "target", "bench-imports");

/** The orders of decision 0011's case study, made alike in Node and the page. */
const ORDERS = `(count) => {
  const names = ["Ada", "Brian", "Chloé", "Dmitri", "Emma", "Farid", "Grace", "Hugo"];
  let seed = 7;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    customer: names[Math.floor(random() * names.length)] + " " + String(Math.floor(random() * 50)),
    amount: Math.round(random() * 100000) / 100,
    paid: random() > 0.2,
  }));
}`;
/** P2's workload, one call: what summarize and visible give, as text. */
const ORDERS_CALL = `(m, orders) => {
  let out = "";
  for (let k = 0; k < 20; k++) {
    const s = m.summarize(orders);
    const v = m.visible(orders, "a", k % 2 === 0);
    out = s.count + " " + s.total.toFixed(2) + " " + s.unpaid + " " + s.top + " " + v.length + " " + (v[0]?.id ?? "-");
  }
  return out;
}`;

const programs = [
  {
    key: "p1",
    label: "W1, P1, the notes",
    a0: "bench/imports/p1/a0.apeiron",
    m1: "bench/imports/p1/app.apeiron",
    size: 2000,
    small: 200,
    // The input made in the page or in Node, then the call.
    input: "(n) => n",
    call: "(m, n) => m.run(n)",
  },
  {
    key: "p2",
    label: "W2, P2, the orders",
    a0: "bench/imports/p2/a0.apeiron",
    // The functions W2 calls are in this file of m1; `view.apeiron`, which
    // imports them, mounts the table.
    m1: "bench/imports/p2/orders.apeiron",
    entry: "bench/imports/p2/view.apeiron",
    size: 20000,
    small: 2000,
    input: ORDERS,
    call: ORDERS_CALL,
  },
];

/** @param {string} command @param {string[]} args */
function run(command, args) {
  const r = spawnSync(command, args, { cwd: root, encoding: "utf8" });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${command} ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
}

/** `perasc build` of a file, for production; the folder written. */
function perascBuild(/** @type {string} */ file, /** @type {string} */ out) {
  rmSync(out, { recursive: true, force: true });
  run(perasc, ["build", file, "--allocator", "tlsf", "--out", out]);
  return out;
}

/** `vite build` of a file as a library: the bundle written, its path. */
async function viteBuild(/** @type {string} */ file, /** @type {string} */ out) {
  rmSync(out, { recursive: true, force: true });
  await build({
    root,
    configFile: false,
    logLevel: "silent",
    build: {
      outDir: out,
      emptyOutDir: true,
      lib: { entry: join(root, file), formats: ["es"], fileName: "bundle" },
    },
    plugins: [peras({ perasc, dts: false })],
  });
  const name = readdirSync(out).find((f) => f.endsWith(".js"));
  if (name === undefined) throw new Error(`vite build ${file}: no bundle`);
  return join(out, name);
}

/** The runtime helpers each `.js` of a folder defines: `$name` → files. */
function helpers(/** @type {string} */ dir) {
  /** @type {Map<string, { files: string[], bytes: number }>} */
  const found = new Map();
  for (const f of readdirSync(dir).filter((f) => extname(f) === ".js")) {
    for (const m of readFileSync(join(dir, f), "utf8").matchAll(/^const (\$\w+) = .*$/gm)) {
      const name = m[1] ?? "";
      const entry = found.get(name) ?? { files: [], bytes: m[0].length };
      entry.files.push(f);
      found.set(name, entry);
    }
  }
  return found;
}

/** Times of one version's call, each round, its CPU load and the result. */
function timed(/** @type {() => unknown} */ f) {
  const cpu = process.cpuUsage();
  const t0 = performance.now();
  const result = f();
  const wall = performance.now() - t0;
  const used = process.cpuUsage(cpu);
  return { ms: wall, load: (used.user + used.system) / 1000 / wall, result };
}

/** @param {number[][]} perRun */
function summary(/** @type {number[][]} */ perRun) {
  return perRun.map((xs) => bootstrapMedian(xs));
}

/** @typedef {{ median: number, low: number, high: number, halfWidth: number }} Interval */
/**
 * @typedef {{ m1: Interval[], aa: Interval[], margin: number, bound: number, verdict: string,
 *   raw: Record<string, number[][]> }} Engine
 */
/**
 * @typedef {{ label: string, n: number, want: string, floorBytes: number, twice: string[],
 *   retained: Record<string, number>, engines: Record<string, Engine>,
 *   bytes: Record<string, { raw: number, gzip: number }>, load: Record<string, number> }} Result
 */
/** @typedef {{ input: (n: number) => unknown, call: (m: unknown, i: unknown) => unknown }} Workload */
/** @type {Result[]} */
const report = [];
/** @type {Record<string, unknown>} */
const raw = {
  machine: `${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores`,
  node: process.version,
  commit: run("git", ["rev-parse", "--short", "HEAD"]).trim(),
  rounds: ROUNDS,
  runs: RUNS,
};
/** @type {[string, string][]} */
const verdicts = [];

// A static server for the page: the bundles, by their path under `work`.
const server = createServer((req, res) => {
  const path = join(work, decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/"));
  if (!path.startsWith(work)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const body = readFileSync(path);
    const type = path.endsWith(".js") ? "text/javascript" : "text/html";
    res.writeHead(200, { "content-type": type }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((done) => {
  server.listen(0, "127.0.0.1", () => {
    done(undefined);
  });
});
const address = server.address();
const base = `http://127.0.0.1:${String(typeof address === "object" && address ? address.port : 0)}`;
writeFileSync(
  join((mkdirSync(work, { recursive: true }), work), "index.html"),
  "<!doctype html><title>imports</title>",
);
const executablePath = process.env.PERAS_CHROMIUM;
const browser = await chromium.launch(executablePath === undefined ? {} : { executablePath });

try {
  for (const p of programs) {
    const n = check ? p.small : p.size;
    const dir = join(work, p.key);
    // 0. The floor of m3 and m2, from m1's files.
    const m1Dir = perascBuild(p.entry ?? p.m1, join(dir, "m1"));
    const a0Dir = perascBuild(p.a0, join(dir, "a0"));
    const again = join(dir, "a0-again");
    rmSync(again, { recursive: true, force: true });
    cpSync(a0Dir, again, { recursive: true });
    const twice = [...helpers(m1Dir)].filter(([, h]) => h.files.length > 1);
    const floorBytes = twice.reduce((s, [, h]) => s + h.bytes * (h.files.length - 1), 0);
    // The workload, one module both Node and the page import.
    const workload = join(dir, "workload.js");
    writeFileSync(workload, `export const input = ${p.input};\nexport const call = ${p.call};\n`);
    /** @type {unknown} */
    const loaded = await import(pathToFileURL(workload).href);
    const load = /** @type {Workload} */ (loaded);
    // 1. Node, perasc build's ES modules as they are.
    const fileOf = (/** @type {string} */ d, /** @type {string} */ src) =>
      pathToFileURL(join(d, `${basename(src, ".apeiron")}.js`)).href;
    /** @type {Record<string, unknown>} */
    const mods = {
      a0: /** @type {unknown} */ (await import(fileOf(a0Dir, p.a0))),
      m1: /** @type {unknown} */ (await import(fileOf(m1Dir, p.m1))),
      "a0 again": /** @type {unknown} */ (await import(fileOf(again, p.a0))),
    };
    const input = load.input(n);
    const call = load.call;
    const want = String(call(mods.a0, input));
    for (const name of ["m1", "a0 again"]) {
      const got = String(call(mods[name], input));
      if (got !== want) throw new Error(`${p.label}: ${name} gives ${got}, a0 ${want}`);
    }
    const names = ["a0", "m1", "a0 again"];
    /** @type {Record<string, number[][]>} */
    const times = Object.fromEntries(names.map((k) => [k, []]));
    /** @type {Record<string, number[]>} */
    const loads = Object.fromEntries(names.map((k) => [k, []]));
    for (let r = 0; r < RUNS; r++) {
      /** @type {Record<string, number[]>} */
      const t = Object.fromEntries(names.map((k) => [k, []]));
      for (let round = 0; round < ROUNDS + WARM; round++) {
        const order = round % 2 === 0 ? names : [...names].reverse();
        for (const name of order) {
          const one = timed(() => call(mods[name], input));
          if (round >= WARM) {
            t[name]?.push(one.ms);
            loads[name]?.push(one.load);
          }
        }
      }
      for (const name of names) times[name]?.push(t[name] ?? []);
    }
    /** @type {Record<string, number>} */
    const retained = {};
    for (const name of names) {
      gc();
      const before = process.memoryUsage().heapUsed;
      const keep = call(mods[name], input);
      gc();
      retained[name] = process.memoryUsage().heapUsed - before;
      if (keep === undefined) throw new Error("no result");
    }
    // 2. Chromium, vite build's bundles.
    const bundles = {
      a0: await viteBuild(p.a0, join(dir, "vite-a0")),
      m1: await viteBuild(p.m1, join(dir, "vite-m1")),
    };
    // The bytes of the whole application: m1 from its entry, which imports
    // the rest.
    const shipped = {
      a0: bundles.a0,
      m1: p.entry === undefined ? bundles.m1 : await viteBuild(p.entry, join(dir, "vite-m1-app")),
    };
    const againBundle = join(dir, "vite-a0-again", "bundle.js");
    mkdirSync(dirname(againBundle), { recursive: true });
    cpSync(bundles.a0, againBundle);
    const urls = {
      a0: `${base}/${p.key}/vite-a0/${basename(bundles.a0)}`,
      m1: `${base}/${p.key}/vite-m1/${basename(bundles.m1)}`,
      "a0 again": `${base}/${p.key}/vite-a0-again/bundle.js`,
    };
    const page = await browser.newPage();
    await page.goto(`${base}/index.html`);
    const browserTimes =
      /** @type {{ want: string, got: Record<string, string>, times: Record<string, number[][]> }} */ (
        await page.evaluate(
          async ({ urls, n, workloadUrl, rounds, runs, warm }) => {
            /** @type {unknown} */
            const loaded = await import(workloadUrl);
            const workload =
              /** @type {{ input: (n: number) => unknown, call: (m: unknown, i: unknown) => unknown }} */ (
                loaded
              );
            const input = workload.input(n);
            const call = workload.call;
            /** @type {Record<string, unknown>} */
            const mods = {};
            for (const [k, u] of Object.entries(urls)) mods[k] = await import(u);
            const names = Object.keys(urls);
            /** @type {Record<string, string>} */
            const got = {};
            for (const k of names) got[k] = String(call(mods[k], input));
            /** @type {Record<string, number[][]>} */
            const times = Object.fromEntries(names.map((k) => [k, []]));
            for (let r = 0; r < runs; r++) {
              /** @type {Record<string, number[]>} */
              const t = Object.fromEntries(names.map((k) => [k, []]));
              for (let round = 0; round < rounds + warm; round++) {
                const order = round % 2 === 0 ? names : [...names].reverse();
                for (const k of order) {
                  const t0 = performance.now();
                  call(mods[k], input);
                  const ms = performance.now() - t0;
                  if (round >= warm) t[k]?.push(ms);
                }
              }
              for (const k of names) times[k]?.push(t[k] ?? []);
            }
            return { want: got.a0 ?? "", got, times };
          },
          {
            urls,
            n,
            workloadUrl: `${base}/${p.key}/workload.js`,
            rounds: ROUNDS,
            runs: RUNS,
            warm: WARM,
          },
        )
      );
    await page.close();
    for (const [name, got] of Object.entries(browserTimes.got))
      if (got !== want)
        throw new Error(`${p.label}, Chromium: ${name} gives ${got}, Node's a0 ${want}`);
    // 3. Ratios, bounds, verdicts.
    const engines = { Node: times, Chromium: browserTimes.times };
    /** @type {Record<string, Engine>} */
    const measured = {};
    for (const [engine, ts] of Object.entries(engines)) {
      const m1 = summary((ts.m1 ?? []).map((xs, r) => ratios(xs, ts.a0?.[r] ?? [])));
      const aa = summary((ts["a0 again"] ?? []).map((xs, r) => ratios(xs, ts.a0?.[r] ?? [])));
      const margin = Math.max(
        0,
        ...aa.map((a) => Math.max(Math.abs(a.high - 1), Math.abs(a.low - 1))),
      );
      const bound = BOUND + margin;
      const verdict = m1.every((s) => s.median <= bound)
        ? "passes"
        : m1.every((s) => s.median > bound)
          ? "fails"
          : "undetermined";
      measured[engine] = { m1, aa, margin, bound, verdict, raw: ts };
      verdicts.push([`${p.label}, ${engine}`, verdict]);
    }
    const sizes = Object.fromEntries(
      Object.entries(shipped).map(([k, f]) => {
        const text = readFileSync(f);
        return [k, { raw: statSync(f).size, gzip: gzipSync(text).length }];
      }),
    );
    /** @type {Result} */
    const result = {
      label: p.label,
      n,
      want,
      floorBytes,
      twice: twice.map(([k]) => k),
      retained,
      engines: measured,
      bytes: sizes,
      load: Object.fromEntries(names.map((k) => [k, bootstrapMedian(loads[k] ?? []).median])),
    };
    raw[p.key] = result;
    report.push(result);
  }
} finally {
  await browser.close();
  server.close();
}

const f3 = (/** @type {number} */ x) => x.toFixed(3);
const lines = [
  "# Decision 0080: managed modules that import each other",
  "",
  `Machine: ${String(raw.machine)}; Node ${process.version} and Chromium; commit \`${String(raw.commit)}\`; ${String(RUNS)} runs of ${String(ROUNDS)} rounds, the order alternated, ${String(WARM)} rounds of warm-up; built by \`perasc build --allocator tlsf\` (Node) and \`vite build\` (Chromium). Written by \`node scripts/bench-imports.mjs\`, the raw rounds in \`results.json\`.`,
  "",
];
for (const r of report) {
  lines.push(`## ${r.label}, n = ${String(r.n)}`, "");
  const twice =
    r.twice.length === 0
      ? "no runtime helper is written in more than one file"
      : `${String(r.twice.length)} helpers written more than once (${r.twice.join(", ")})`;
  lines.push(
    `The floor of m3 and m2: ${twice}, ${String(r.floorBytes)} bytes to save at best.`,
    "",
  );
  lines.push("| Engine | m1 / a0, median [95 %] of each run | A/A margin | bound | Verdict |");
  lines.push("| ------ | ---------------------------------- | ---------: | ----: | ------- |");
  for (const [engine, e] of Object.entries(r.engines)) {
    const runs = e.m1.map((s) => `${f3(s.median)} [${f3(s.low)}, ${f3(s.high)}]`).join("; ");
    lines.push(`| ${engine} | ${runs} | ${f3(e.margin)} | ${f3(e.bound)} | ${e.verdict} |`);
  }
  const b = (/** @type {string} */ k) => r.bytes[k] ?? { raw: 0, gzip: 0 };
  const heap = (/** @type {string} */ k) => String(r.retained[k] ?? 0);
  const load = (/** @type {string} */ k) => f3(r.load[k] ?? Number.NaN);
  lines.push(
    "",
    `Bytes, \`vite build\`: a0 ${String(b("a0").raw)} (${String(b("a0").gzip)} gzipped), m1 ${String(b("m1").raw)} (${String(b("m1").gzip)} gzipped). Heap retained by a result (Node): a0 ${heap("a0")}, m1 ${heap("m1")}, a0 again ${heap("a0 again")} bytes. CPU load, median: a0 ${load("a0")}, m1 ${load("m1")}.`,
    "",
  );
}
lines.push("## Verdicts", "", "| Workload | Verdict |", "| -------- | ------- |");
for (const [w, v] of verdicts) lines.push(`| ${w} | ${v} |`);
const text = `${lines.join("\n")}\n`;
if (check) {
  console.log(text);
} else {
  writeFileSync(join(root, "bench", "imports", "results.json"), `${JSON.stringify(raw)}\n`);
  writeFileSync(join(root, "bench", "imports", "RESULTS.md"), text);
  console.log(text);
}
