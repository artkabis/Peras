// The guarded programs of a decision that changes the glue, timed under two
// compilers in one process (findings M017, M038): the garden, the pond, the
// stream and Mnemosyne, which decision 0065 names, built for production
// (`--allocator tlsf`) by the compiler of a commit before and by today's;
// then, in Node:
//   1. The same result: every version gives the first's twice (the garden's
//      and the pond's pixels by SHA-256, the stream's digests, Mnemosyne's
//      HTML), before any time is taken.
//   2. The time: "before", "before again" (the A/A control) and "now", the
//      order alternating round by round, two calls of warm-up a version
//      each round, the ratio to "before" taken round by round, its median
//      and 95 % interval by scripts/stats.mjs (decision 0054, C2); CPU over
//      wall time by process.cpuUsage.
//   --blocks N cuts the stream's eight batches into N parts, each timed on
//      its own, the ratios taken part by part (as bench-strings.mjs does);
//      the other programs stay one part. --mirror loads each version twice,
//      the second import a module of its own with its own memory, and
//      times each part four rounds in a row, both orders of the versions
//      and both instances (finding M061); the rounds are then a multiple
//      of 4.
//
// Usage: node scripts/bench-guarded.mjs <ref before> [--check] [--rounds N] [--blocks N] [--mirror] [--only garden,…] [--out DIR]
//        --check: small sizes, one round (four with --mirror), nothing
//        written. --out: the directory, under bench, the results go to
//        (bench/guarded by default): results.json, every round's raw time,
//        and RESULTS.md.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const root = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
const ref = args[0];
if (ref === undefined || ref.startsWith("--")) {
  console.error("usage: node scripts/bench-guarded.mjs <ref before> [--check] [--rounds N]");
  process.exit(2);
}
const check = args.includes("--check");
/** @param {string} name @param {string} fallback */
const arg = (name, fallback) => {
  const at = args.indexOf(name);
  return at >= 0 ? (args[at + 1] ?? fallback) : fallback;
};
const mirror = args.includes("--mirror");
const blocks = Number(arg("--blocks", "1"));
if (![1, 2, 4, 8].includes(blocks)) throw new Error("--blocks divides the stream's 8 batches");
const rounds = check ? (mirror ? 4 : 1) : Number(arg("--rounds", "21"));
if (mirror && rounds % 4 !== 0) throw new Error("--mirror takes a multiple of 4 rounds");
const only = arg("--only", "").split(",").filter(Boolean);
const out = join(root, "bench", arg("--out", "guarded"));
const work = join(root, "target", "bench-guarded");

/** @param {string} cmd @param {string[]} a @param {string} [cwd] */
const run = (cmd, a, cwd = root) => spawnSync(cmd, a, { cwd, encoding: "utf8" });

// The two compilers: the commit before, built once in a folder of its own as
// check-regression.mjs builds it, and today's.
const sha = run("git", ["rev-parse", ref]).stdout.trim();
if (sha === "") throw new Error(`unknown ref ${ref}`);
const target = join(root, "target", "regression", sha.slice(0, 12));
const before = join(target, "release", "perasc");
if (!existsSync(before)) {
  const src = join(root, "target", "regression", "src");
  rmSync(src, { recursive: true, force: true });
  run("git", ["worktree", "prune"]);
  if (run("git", ["worktree", "add", "-f", src, sha]).status !== 0) throw new Error("worktree");
  const built = run(
    "cargo",
    ["build", "-q", "--release", "-p", "perasc", "--target-dir", target],
    src,
  );
  run("git", ["worktree", "remove", "--force", src]);
  if (built.status !== 0) throw new Error(`the compiler of ${ref} does not build`);
}
if (run("cargo", ["build", "-q", "--release", "-p", "perasc"]).status !== 0) {
  throw new Error("the compiler does not build");
}
const now = join(root, "target", "release", "perasc");
const compilers = { before, "before again": before, now };

rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

/**
 * A program built by a version's compiler, in a folder of its own.
 * @param {string} source @param {string} version
 */
function build(source, version) {
  const name = (source.split("/").pop() ?? "").replace(/\.peras$/, "");
  const dir = join(work, version.replace(" ", "-"), name);
  const r = spawnSync(
    compilers[/** @type {keyof typeof compilers} */ (version)],
    ["build", join(root, source), "--allocator", "tlsf", "--out", dir, "--color", "never"],
    { encoding: "utf8" },
  );
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${version}, ${source}: ${r.stdout}${r.stderr}`);
  return join(dir, `${name}.js`);
}

/** A TypeScript module of the repository, as JavaScript. @param {string} source */
function transpile(source) {
  const js = ts.transpileModule(readFileSync(join(root, source), "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  const file = join(work, `${(source.split("/").pop() ?? "").replace(/\.ts$/, "")}.mjs`);
  writeFileSync(file, js);
  return file;
}

/**
 * A module, imported; `instance` 1 imports it again as a module of its own,
 * with its own memory.
 * @param {string} file @param {number} [instance] @returns {Promise<unknown>}
 */
async function load(file, instance = 0) {
  const url = pathToFileURL(file).href + (instance === 0 ? "" : `?instance=${String(instance)}`);
  /** @type {unknown} */
  const loaded = await import(url);
  return loaded;
}

/** @param {ArrayBufferView | string} data */
const digest = (data) =>
  createHash("sha256")
    .update(
      typeof data === "string"
        ? data
        : new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
    )
    .digest("hex");

/** @typedef {{ release(): void, view(): ArrayBufferView, length: number }} Buffer */
/**
 * @typedef {{
 *   __perasHeap: { array(kind: string, n: number): Buffer },
 *   render(...a: unknown[]): unknown,
 *   digest(text: string): unknown,
 * }} PerasModule
 */

const generate = /** @type {{ batch(first: number, rows: number): string }} */ (
  await load(transpile("examples/stream/src/generate.ts"))
);
const talk = /** @type {{ conversation(seed: number, n: number): { text: string }[] }} */ (
  await load(transpile("examples/mnemosyne/src/conversation.ts"))
);

/**
 * How each program is called: parts, each a call that does its share of the
 * work once and gives a digest of what it computed.
 * @type {Record<string, { source: string, call(m: PerasModule): (() => string)[] }>}
 */
const programs = {
  garden: {
    source: "bench/garden/garden.peras",
    call: (m) => {
      const side = check ? 128 : 1024;
      return [
        () => {
          const a = m.__perasHeap.array("i32", side * side);
          m.render(a, side, side, 1, 0.37, 0.83);
          const h = digest(a.view());
          a.release();
          return h;
        },
      ];
    },
  },
  pond: {
    source: "bench/lanterns/pond.peras",
    call: (m) => {
      const [w, h, n] = check ? [256, 192, 120] : [1024, 768, 1000];
      return [
        () => {
          const px = m.__perasHeap.array("i32", w * h);
          const depth = m.__perasHeap.array("f64", w * h);
          const light = m.__perasHeap.array("f64", 3 * w * h);
          m.render(px, depth, light, w, h, n, 600);
          const r = digest(px.view());
          for (const b of [px, depth, light]) b.release();
          return r;
        },
      ];
    },
  },
  // The pond's three arrays alone, made, zeroed and released, with no
  // render: the only code of the pond the glue of decision 0065 changes;
  // four times a part, so that a part lasts over 2 ms.
  "pond-arrays": {
    source: "bench/lanterns/pond.peras",
    call: (m) => {
      const [w, h] = check ? [256, 192] : [1024, 768];
      return [
        () => {
          let r = "";
          for (let i = 0; i < 4; i++) {
            const px = m.__perasHeap.array("i32", w * h);
            const depth = m.__perasHeap.array("f64", w * h);
            const light = m.__perasHeap.array("f64", 3 * w * h);
            r += `${String(px.length)},${String(depth.length)},${String(light.length)};`;
            for (const b of [px, depth, light]) b.release();
          }
          return r;
        },
      ];
    },
  },
  // The stream: batches of CSV text given to `digest`, as the app gives them.
  stream: {
    source: "examples/stream/src/telemetry.peras",
    call: (m) => {
      const rows = check ? 500 : 10_000;
      const batches = Array.from({ length: 8 }, (_, i) => generate.batch(i * rows, rows));
      const size = 8 / blocks;
      return Array.from({ length: blocks }, (_, k) => {
        const mine = batches.slice(k * size, (k + 1) * size);
        return () => digest(JSON.stringify(mine.map((b) => m.digest(b))));
      });
    },
  },
  // Mnemosyne: every message of a conversation given to `render`.
  mnemosyne: {
    source: "examples/mnemosyne/src/markdown.peras",
    call: (m) => {
      const texts = talk.conversation(7, check ? 20 : 400).map((x) => x.text);
      return [() => digest(texts.map((t) => String(m.render(t))).join("\n"))];
    },
  },
};

const versions = Object.keys(compilers);
const chosen = Object.keys(programs).filter((p) => only.length === 0 || only.includes(p));
/** @type {Record<string, unknown>} */
const results = {
  before: `${ref} (${sha.slice(0, 7)})`,
  now: run("git", ["rev-parse", "--short", "HEAD"]).stdout.trim(),
  machine: `${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores`,
  node: process.version,
  build: "perasc build --allocator tlsf (release compilers)",
  rounds,
  blocks,
  mirror,
  warmup: "two calls a version each round",
  versions,
  programs: {},
};
const md = [
  `Before: \`${String(results.before)}\`; now: the working tree at \`${String(results.now)}\`. Machine: ${String(results.machine)}; Node ${process.version}; ${String(rounds)} rounds, the order alternating, two calls of warm-up a version each round; the stream in ${String(blocks)} part(s)${mirror ? ", each version loaded twice, both instances and both orders in every four rounds" : ""}.`,
  "",
  "| Program | Version | ms, median | / before, median (95 % interval) | CPU / wall |",
  "| --- | --- | --: | --- | --: |",
];
let mismatch = false;
for (const name of chosen) {
  const p = /** @type {(typeof programs)[string]} */ (programs[name]);
  const instances = mirror ? [0, 1] : [0];
  /** @type {Record<string, (() => string)[][]>} */
  const calls = {};
  for (const v of versions) {
    const file = build(p.source, v);
    calls[v] = [];
    for (const i of instances) {
      calls[v].push(p.call(/** @type {PerasModule} */ (await load(file, i))));
    }
  }
  /** @param {(() => string)[]} parts */
  const whole = (parts) => parts.map((f) => f()).join(",");
  const want = whole(calls.before?.[0] ?? []);
  for (const v of versions) {
    for (const i of instances) {
      const a = whole(calls[v]?.[i] ?? []);
      const b = whole(calls[v]?.[i] ?? []);
      if (a !== want || b !== want) {
        console.error(`${name}, ${v}, instance ${String(i)}: ${a}, then ${b}; before ${want}`);
        mismatch = true;
      }
    }
  }
  if (mismatch) continue;
  console.log(`${name}: every version gives the same result twice.`);
  /** @type {Record<string, number[]>} */
  const times = Object.fromEntries(versions.map((v) => [v, []]));
  /** @type {Record<string, number>} */
  const busy = Object.fromEntries(versions.map((v) => [v, 0]));
  const parts = calls.before?.[0]?.length ?? 1;
  for (let round = 0; round < rounds; round++) {
    const turn = round % 2 === 0 ? versions : [...versions].reverse();
    const instance = mirror ? Math.floor(round / 2) % 2 : 0;
    for (let k = 0; k < parts; k++) {
      for (const v of turn) {
        const call = /** @type {() => string} */ (calls[v]?.[instance]?.[k]);
        call();
        call();
        const c0 = process.cpuUsage();
        const t0 = performance.now();
        call();
        times[v]?.push(performance.now() - t0);
        const c = process.cpuUsage(c0);
        busy[v] = (busy[v] ?? 0) + (c.user + c.system) / 1000;
      }
    }
    process.stdout.write(`\r${name}: round ${String(round + 1)} of ${String(rounds)}`);
  }
  process.stdout.write("\n");
  /** @type {Record<string, unknown>} */
  const row = {};
  for (const v of versions) {
    const r = bootstrapMedian(ratios(times[v] ?? [], times.before ?? []));
    const wall = (times[v] ?? []).reduce((s, t) => s + t, 0);
    row[v] = {
      times: times[v],
      median: median(times[v] ?? []),
      toBefore: r,
      cpuOverWall: (busy[v] ?? 0) / wall,
    };
    md.push(
      `| ${name} | ${v} | ${median(times[v] ?? []).toFixed(2)} | ${r.median.toFixed(3)} (${r.low.toFixed(3)} to ${r.high.toFixed(3)}) | ${((busy[v] ?? 0) / wall).toFixed(2)} |`,
    );
  }
  /** @type {Record<string, unknown>} */ (results.programs)[name] = row;
}
if (mismatch) {
  console.error("bench-guarded: a version does not give the same result");
  process.exit(1);
}
if (!check) {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "results.json"), `${JSON.stringify(results)}\n`);
  writeFileSync(
    join(out, "RESULTS.md"),
    `# The guarded programs, under two compilers\n\nGenerated by \`node scripts/bench-guarded.mjs ${args.join(" ")}\`; every round's raw time is in [results.json](results.json).\n\n${md.join("\n")}\n`,
  );
}
console.log(md.join("\n"));
