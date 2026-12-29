// Decision 0095, shared values seen as what they hold: its registered measure.
// In a managed module, the value itself (v), the value copied at each holder
// (c), and the box the compiler wrote before, beside TypeScript, each option
// not chosen built with perasc at the last commit that held it (COPIED, BOX),
// on the five workloads of
// bench/shared/workloads: W1, the pond with its mesh shared (its TypeScript is
// bench/lanterns/pond.ts), W2, a tree, W3, writes through one of two holders,
// W4, a fleet that shares one mesh, W5, versions of a tree (their TypeScript
// is bench/shared/seen.ts). In one process:
//   1. Right (K1): the programs of the end-to-end fixtures and the workloads,
//      managed, for debug and for production, against the owned module on both
//      allocators, which leaves no block; then --seeds programs drawn
//      (scripts/drawn-holders.mjs), owned against managed, in one file and cut
//      in two. How a page, `extern` and JSON see a shared value is
//      packages/vite-plugin-peras/e2e/shared.test.ts.
//   2. Bytes (K4): each workload's module, minified and compressed.
//   3. Memory (K3): the heap W2's tree and W4's fleet keep after a collection,
//      each version in a process of its own, three times.
//   4. Speed (K2): --rounds rounds (21) in --runs runs (3), every version
//      loaded again at each and the order drawn at each round (M061, M106),
//      TypeScript and the box timed twice, the A/A; a sample as many calls as
//      make three milliseconds, each call's result checked; four rounds of
//      warm-up left out; a bootstrap's 95 % interval (scripts/stats.mjs). A
//      workload whose box timed twice spreads wider than its bound's margin
//      is timed again in more runs, up to twice as many (decision 0094).
//   5. The bounds registered, judged here, and the choice.
//
// Usage: node scripts/bench-shared-seen.mjs [--check] [--rounds N] [--runs N]
//          [--seeds N]
//        --check: smaller workloads, 100 programs drawn, one round, today's
//        compiler alone under every name, nothing written.
// Writes bench/shared/results.json (every round's time) and SEEN.md, unless
// --check.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import ts from "typescript";
import { minify } from "vite";
import { HEAD, OWN, drawn } from "./drawn-holders.mjs";
import { protoCompiler } from "./proto-compiler.mjs";
import { bootstrapMedian, draws, median, ratios } from "./stats.mjs";

const BOX = "9cfcb1f22a1fc5fdfce0c69c64a1f32c3f1d3b06";
const COPIED = "7a441864227ba398eafa01e6484a1d6c676a19d6";

const argv = process.argv.slice(2);
const valued = ["--rounds", "--runs", "--seeds"];
for (const [i, a] of argv.entries())
  if (a !== "--check" && !valued.includes(a) && !valued.includes(argv[i - 1] ?? ""))
    throw new Error(`bench-shared-seen: unknown argument ${a}`);
const arg = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? (argv[i + 1] ?? fallback) : fallback;
};
const check = argv.includes("--check");
const ROUNDS = check ? 1 : Number(arg("--rounds", "21"));
const RUNS = check ? 1 : Number(arg("--runs", "3"));
const SEEDS = Number(arg("--seeds", check ? "100" : "2000"));
const root = join(import.meta.dirname, "..");
const perasc = join(root, "target", "release", "perasc");
/** The compiler of each option; --check has today's alone. */
const compilers = check
  ? { v: perasc, c: perasc, box: perasc }
  : { v: perasc, c: protoCompiler(COPIED), box: protoCompiler(BOX) };
const bench = join(root, "bench", "shared");
const fixtures = join(root, "packages", "vite-plugin-peras", "e2e", "fixtures", "shared");
const work = join(root, "target", "bench-shared-seen");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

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

/** @typedef {"v" | "c" | "box"} Option */
/** Builds a program: its JavaScript's path. A managed module moves nothing, so
 * it takes no `sink` (E0243).
 * @param {string} tag @param {string} text @param {".peras" | ".apeiron"} ext
 * @param {"debug" | "tlsf"} allocator @param {Option} [option] */
function build(tag, text, ext, allocator, option = "v") {
  const out = join(work, tag);
  mkdirSync(out, { recursive: true });
  const file = join(out, `m${ext}`);
  writeFileSync(file, ext === ".peras" ? text : text.replaceAll(": sink ", ": "));
  sh(
    compilers[option],
    ["build", file, "--out", out, "--color", "never", "--allocator", allocator],
    {
      PERAS_PROTO_RC: option === "c" ? "c" : "",
    },
  );
  return join(out, "m.js");
}
/** @typedef {Record<string, (...given: unknown[]) => unknown> & { __perasHeap?: { live(): number, array(kind: string, length: number): { view(): Int32Array } } }} Module */
/** @param {string} file @param {string} [query] @returns {Promise<Module>} */
const load = async (file, query = "") => {
  /** @type {unknown} */
  const loaded = await import(pathToFileURL(file).href + query);
  return /** @type {Module} */ (loaded);
};

// The workloads: what each version of a program is asked, and gives.
const WIDTH = check ? 128 : 1024;
const HEIGHT = check ? 96 : 768;
const LANTERNS = check ? 50 : 1000;
/** @typedef {{ name: string, file: string, call: (m: Module) => () => unknown }} Workload */
/** W1's frame, and a sum of its pixels, which is not timed. @param {Module} m */
function pond(m) {
  const heap = m.__perasHeap;
  /** @param {"i32" | "f64"} kind @param {number} n */
  const made = (kind, n) =>
    heap !== undefined
      ? heap.array(kind, n)
      : kind === "i32"
        ? new Int32Array(n)
        : new Float64Array(n);
  const pixels = made("i32", WIDTH * HEIGHT);
  const [depth, light] = [made("f64", WIDTH * HEIGHT), made("f64", 3 * WIDTH * HEIGHT)];
  const draw = () => m.render?.(pixels, depth, light, WIDTH, HEIGHT, LANTERNS, 600);
  const seen = () => {
    const view = pixels instanceof Int32Array ? pixels : "view" in pixels ? pixels.view() : [];
    let sum = 0;
    for (const p of view) sum = (Math.imul(sum, 31) + p) | 0;
    return sum;
  };
  return Object.assign(draw, { seen });
}
/** @param {string} name @param {number} n @returns {(m: Module) => () => unknown} */
const asked = (name, n) => (m) => () => Number(m[name]?.(n));
/** @type {Workload[]} */
const WORKLOADS = [
  { name: "W1, the pond", file: "w1-rc.peras", call: pond },
  { name: "W2, a tree", file: "w2-rc.peras", call: asked("tree", check ? 1000 : 1000000) },
  { name: "W3, writes", file: "w3-writes.peras", call: asked("writes", check ? 1000 : 1000000) },
  { name: "W4, a fleet", file: "w4-fleet.peras", call: asked("fleet", 1) },
  { name: "W5, versions", file: "w5-versions.peras", call: asked("versions", check ? 20 : 200) },
];
/** @param {Workload} w */
const source = (w) => readFileSync(join(bench, "workloads", w.file), "utf8");
/** What a call gives, W1's picture with it. @param {(() => unknown) & { seen?: () => number }} f */
const told = (f) => `${String(f())} ${String(f.seen?.() ?? "")}`;

// 1. Right.
/** @type {Record<string, string>} */
const right = {};
/** Every function a fixture exports that takes nothing, and what it gives or
 * throws. @param {Module} m */
const results = (m) =>
  Object.fromEntries(
    Object.keys(m)
      .filter((f) => !f.startsWith("$") && !f.startsWith("__") && m[f]?.length === 0)
      .map((f) => {
        try {
          return [f, String(m[f]?.())];
        } catch (error) {
          return [f, String(error)];
        }
      }),
  );
/** @type {Record<string, { v: string[], c: string[], box: string[] }>} */
const differs = {};
// The box's compiler wrote a shared tuple as `a.v.0`, a file no engine reads:
// that program is counted against it, and the others are read without it.
const TUPLE = /\nexport fn tuple\(\)[^]*?\n\}\n/;
for (const fixture of ["shared.peras", "holders.peras"]) {
  const text = readFileSync(join(fixtures, fixture), "utf8");
  const [on, off] = await Promise.all(
    /** @type {const} */ (["debug", "tlsf"]).map(async (allocator) => {
      const m = await load(build(`right-${fixture}-owned-${allocator}`, text, ".peras", allocator));
      const before = m.__perasHeap?.live();
      const gave = results(m);
      if (m.__perasHeap?.live() !== before) throw new Error(`${fixture}: a block is left`);
      return gave;
    }),
  );
  if (JSON.stringify(on) !== JSON.stringify(off)) throw new Error(`${fixture}: owned differs`);
  /** @type {{ v: string[], c: string[], box: string[] }} */
  const found = { v: [], c: [], box: TUPLE.test(text) ? ["tuple"] : [] };
  for (const option of /** @type {const} */ (["v", "c", "box"]))
    for (const allocator of /** @type {const} */ (["debug", "tlsf"])) {
      const file = build(
        `right-${fixture}-${option}-${allocator}`,
        option === "box" ? text.replace(TUPLE, "\n") : text,
        ".apeiron",
        allocator,
        option,
      );
      const gave = results(await load(file));
      for (const [f, want] of Object.entries(on ?? {}))
        if (gave[f] !== want && !found[option].includes(f)) found[option].push(f);
    }
  if (found.v.length + found.c.length > 0)
    throw new Error(`${fixture}: ${JSON.stringify(found)} differ from the owned module`);
  differs[fixture] = found;
  const count = String(Object.keys(on ?? {}).length);
  right[fixture] =
    `${count} programs, v and c equal to the owned module, for debug and for production; the box differs on ${String(found.box.length)}${found.box.length > 0 ? ` (${found.box.join(", ")})` : ""}`;
}
for (const w of WORKLOADS) {
  const text = source(w);
  const wanted = told(w.call(await load(build(`right-${w.file}-owned`, text, ".peras", "tlsf"))));
  for (const option of /** @type {const} */ (["v", "c", "box"]))
    for (const allocator of /** @type {const} */ (["debug", "tlsf"])) {
      const tag = `right-${w.file}-${option}-${allocator}`;
      const gave = told(w.call(await load(build(tag, text, ".apeiron", allocator, option))));
      if (gave !== wanted) throw new Error(`${tag}: ${gave}, owned ${wanted}`);
    }
}
right["the workloads"] = "v, c and the box equal to the owned module";
const PER_MODULE = 50;
const shared = HEAD.replace(/^(struct|enum|fn) /gm, "export $1 ");
const crossing = [...HEAD.matchAll(/^(?:struct|enum|fn) (\w+)/gm)].map(([, n]) => n ?? "");
for (let from = 0; from < SEEDS; from += PER_MODULE) {
  const seeds = Array.from({ length: Math.min(PER_MODULE, SEEDS - from) }, (_, i) => from + i);
  const bodies = seeds.map((s) => `\nexport fn run${String(s)}(): String {\n${drawn(s)}\n}\n`);
  const programs = OWN + bodies.join("");
  const used = crossing.filter((n) => new RegExp(`\\b${n}\\b`).test(programs));
  const text = `${HEAD}\n${programs}`;
  const tag = `drawn-${String(from)}`;
  const cut = join(work, `${tag}-cut`);
  mkdirSync(cut, { recursive: true });
  writeFileSync(join(cut, "kit.apeiron"), shared);
  sh(perasc, ["build", join(cut, "kit.apeiron"), "--out", cut, "--allocator", "tlsf"]);
  const imported = `import { ${used.join(", ")} } from "./kit.apeiron";\n${programs}`;
  const owned = await load(build(`${tag}-owned`, text, ".peras", "tlsf"));
  const managed = Object.entries({
    v: build(`${tag}-v`, text, ".apeiron", "tlsf"),
    "v, debug": build(`${tag}-debug`, text, ".apeiron", "debug"),
    "v, two files": build(`${tag}-cut`, imported, ".apeiron", "tlsf"),
    c: build(`${tag}-c`, text, ".apeiron", "tlsf", "c"),
  });
  const before = owned.__perasHeap?.live();
  for (const [name, file] of managed) {
    const m = await load(file);
    for (const seed of seeds) {
      const f = `run${String(seed)}`;
      const [gave, want] = [m[f]?.(), owned[f]?.()];
      if (typeof want !== "string" || gave !== want)
        throw new Error(
          `seed ${String(seed)}, ${name}:\n${drawn(seed)}\n${String(gave)}\nfor the owned module's\n${String(want)}`,
        );
    }
  }
  if (owned.__perasHeap?.live() !== before) throw new Error(`${tag}: a block is left`);
}
right["programs drawn"] =
  `${String(SEEDS)}, each equal in the owned module, under v for debug and for production, under v cut in two files, and under c`;

// 2. Bytes.
const compiled = (/** @type {string} */ text) =>
  ts.transpileModule(text, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
const TS = { pond: join(work, "pond.mjs"), seen: join(work, "seen.mjs") };
writeFileSync(TS.pond, compiled(readFileSync(join(root, "bench", "lanterns", "pond.ts"), "utf8")));
writeFileSync(TS.seen, compiled(readFileSync(join(bench, "seen.ts"), "utf8")));
/** @type {Record<string, Record<Option, number>>} */
const bytes = {};
/** The modules timed, built for production. @type {Record<string, Record<string, string>>} */
const files = {};
for (const w of WORKLOADS) {
  const of = /** @type {Record<Option, number>} */ ({});
  files[w.name] = { TypeScript: w.call === pond ? TS.pond : TS.seen };
  for (const option of /** @type {const} */ (["box", "v", "c"])) {
    const file = build(`timed-${w.file}-${option}`, source(w), ".apeiron", "tlsf", option);
    const text = readFileSync(file, "utf8");
    if (text.includes("$ov(")) throw new Error("a debug build is timed (M084)");
    const { code } = await minify("m.js", text);
    of[option] = gzipSync(code, { level: 9 }).length;
    files[w.name] = { ...files[w.name], [option]: file };
  }
  bytes[w.name] = of;
}

// 3. Memory: what `kept` gives, held after a collection.
const KEPT = {
  "W2, a tree": {
    more: "\nexport fn kept(n: i32): Option<Rc<Node>> {\n  return build(1, n);\n}\n",
    n: check ? 1000 : 1000000,
  },
  "W4, a fleet": {
    more: "\nexport fn kept(turn: i32): Array<Lantern> {\n  return made(turn);\n}\n",
    n: 0,
  },
};
/** KiB, each the median of three processes. @type {Record<string, Record<string, number>>} */
const heap = {};
for (const [name, { more, n }] of Object.entries(KEPT)) {
  const w = WORKLOADS.find((x) => x.name === name);
  if (w === undefined) throw new Error(`${name}: no such workload`);
  /** @type {Record<string, number>} */
  const of = {};
  for (const option of /** @type {const} */ (["TypeScript", "box", "v", "c"])) {
    const typed = option === "TypeScript";
    const file = typed
      ? TS.seen
      : build(`kept-${w.file}-${option}`, source(w) + more, ".apeiron", "tlsf", option);
    const kept = typed ? (w.file.startsWith("w2") ? "keptTree" : "keptFleet") : "kept";
    const run = `const m = await import(${JSON.stringify(pathToFileURL(file).href)}); m.${kept}(${String(n)}); gc(); gc(); const before = process.memoryUsage().heapUsed; const held = m.${kept}(${String(n)}); gc(); gc(); console.log(process.memoryUsage().heapUsed - before, held === undefined);`;
    const flags = ["--expose-gc", "--input-type=module", "-e", run];
    const sizes = [1, 2, 3].map(() => Number.parseInt(sh(process.execPath, flags), 10) / 1024);
    of[option] = Math.round(median(sizes));
  }
  heap[name] = of;
}

// 4. Speed.
const NAMES = ["TypeScript", "TypeScript′", "box", "box′", "v", "c"];
/** @type {Record<string, Record<string, number[][]>>} */
const times = Object.fromEntries(
  WORKLOADS.map((w) => [w.name, Object.fromEntries(NAMES.map((n) => [n, []]))]),
);
const order = draws(95);
/** @template T @param {readonly T[]} xs @returns {T[]} */
const shuffled = (xs) =>
  xs
    .map((x) => ({ x, at: order() }))
    .sort((a, b) => a.at - b.at)
    .map(({ x }) => x);
/** One run of a workload, every version loaded again.
 * @param {number} run @param {Workload} w */
async function timedRun(run, w) {
  /** @type {Record<string, (() => unknown) & { seen?: () => number }>} */
  const timed = {};
  // Two instances of one module do not time alike, by their place in the
  // loading (M061): in a drawn order, each a file of its own.
  for (const n of shuffled(NAMES)) {
    const from = files[w.name]?.[n.replace("′", "")] ?? "";
    const own = join(work, `run-${String(run)}-${w.file}-${n.replace("′", "-again")}.mjs`);
    writeFileSync(own, readFileSync(from, "utf8"));
    timed[n] = w.call(await load(own));
  }
  const wanted = told(timed.v ?? (() => undefined));
  const t = times[w.name] ?? {};
  for (const n of NAMES) t[n]?.push([]);
  /** Calls that make three milliseconds, the same for a version and its twin. @type {Record<string, number>} */
  const calls = {};
  for (let round = -4; round < ROUNDS; round++)
    for (const n of shuffled(NAMES)) {
      const f = timed[n];
      if (f === undefined) continue;
      const k = calls[n.replace("′", "")] ?? 1;
      /** @type {unknown[]} */
      const gave = [];
      const from = performance.now();
      for (let i = 0; i < k; i++) gave.push(f());
      const ms = (performance.now() - from) / k;
      for (const g of gave)
        if (`${String(g)} ${String(f.seen?.() ?? "")}` !== wanted)
          throw new Error(`${w.name}, ${n}: ${String(g)}, not ${wanted}, round ${String(round)}`);
      if (round >= 0) t[n]?.at(-1)?.push(ms);
      else if (round === -3 && !n.endsWith("′"))
        calls[n] = Math.min(64, Math.max(1, Math.ceil(3 / ms)));
    }
}
/** @param {string} w @param {string} a @param {string} b */
const ratio = (w, a, b) => {
  const [x, y] = [times[w]?.[a] ?? [], times[w]?.[b] ?? []];
  return {
    ...bootstrapMedian(ratios(x.flat(), y.flat())),
    runs: x.map((r, i) => median(ratios(r, y[i] ?? []))),
  };
};
/** The bound of each workload against the box (K2). @type {Record<string, number>} */
const MOST = {
  "W1, the pond": 1.05,
  "W2, a tree": 0.9,
  "W3, writes": 1.05,
  "W4, a fleet": 1.05,
  "W5, versions": 0.5,
};
/** How far the box timed twice is from itself. @param {string} w */
const spread = (w) => {
  const twin = ratio(w, "box′", "box");
  return Math.max(twin.high - 1, 1 - twin.low);
};
for (let run = 0; run < (check ? RUNS : 2 * RUNS); run++)
  for (const w of WORKLOADS)
    if (run < RUNS || spread(w.name) > Math.abs(1 - (MOST[w.name] ?? 1))) await timedRun(run, w);
const PAIRS = /** @type {[string, string][]} */ ([
  ["box′", "box"],
  ["v", "box"],
  ["c", "box"],
  ["v", "c"],
  ["TypeScript′", "TypeScript"],
  ["v", "TypeScript"],
]);
const speed = Object.fromEntries(
  WORKLOADS.map(({ name }) => [
    name,
    Object.fromEntries(PAIRS.map(([a, b]) => [`${a} / ${b}`, ratio(name, a, b)])),
  ]),
);

// 5. The bounds registered: "at most" is of the interval's upper end;
// undetermined where the box timed twice spreads wider than the margin.
const f3 = (/** @type {number} */ v) => v.toFixed(3);
/** @typedef {{ option: Option, criterion: string, verdict: "held" | "failed" | "undetermined", said: string }} Bound */
/** @type {Bound[]} */
const bounds = [];
for (const option of /** @type {const} */ (["v", "c"])) {
  bounds.push({ option, criterion: "K1, right", verdict: "held", said: "every program" });
  for (const [w, most] of Object.entries(MOST)) {
    const { low, high } = ratio(w, option, "box");
    const noise = spread(w);
    const margin = most > 1 ? most - 1 : most - high;
    const verdict =
      noise > margin
        ? low > most + noise
          ? "failed"
          : "undetermined"
        : high <= most
          ? "held"
          : "failed";
    const said = `${f3(high)}, A/A ${f3(noise)}`;
    bounds.push({ option, criterion: `K2, ${w}, at most ${most.toFixed(2)}`, verdict, said });
  }
  for (const [w, of] of Object.entries(heap)) {
    const [mine, box] = [of[option] ?? 0, of.box ?? 0];
    const verdict = mine <= Math.max(1.1 * box, box + 64) ? "held" : "failed";
    const said = `${String(mine)} KiB for ${String(box)}`;
    bounds.push({ option, criterion: `K3, ${w}, at most 1.10 or 64 KiB more`, verdict, said });
  }
  for (const [w, of] of Object.entries(bytes)) {
    const verdict = of[option] <= of.box + 64 ? "held" : "failed";
    const said = `${String(of[option])} for ${String(of.box)}`;
    bounds.push({ option, criterion: `K4, ${w}, at most 64 bytes more`, verdict, said });
  }
}
/** @param {string[]} cells */
const line = (cells) => `| ${cells.join(" | ")} |`;
const across = (/** @type {number} */ n) => `| --- | ${Array(n).fill("--:").join(" | ")} |`;
const made = {
  commit: sh("git", ["rev-parse", "--short", "HEAD"]).trim(),
  machine: `${cpus()[0]?.model ?? "?"}, ${String(cpus().length)} cores`,
  node: process.versions.node,
  runs: RUNS,
  rounds: ROUNDS,
};
const report = [
  "# Decision 0095: shared values, seen as what they hold",
  "",
  `Generated by \`node scripts/bench-shared-seen.mjs\`${check ? " --check" : ""}; ${made.machine}, Node ${made.node}; commit \`${made.commit}\`, the box built with perasc at \`${BOX.slice(0, 7)}\`; ${String(RUNS)} runs of ${String(ROUNDS)} rounds${WORKLOADS.map(
    (w) => [w.name, times[w.name]?.box?.length ?? 0],
  )
    .filter(([, n]) => Number(n) > RUNS)
    .map(([w, n]) => `, ${String(n)} for ${String(w)}`)
    .join("")}; production builds.`,
  "",
  "v is the value itself, counted where the module writes through one; c the value, copied at each holder; box what the compiler wrote before.",
  "",
  "## Right",
  "",
  ...Object.entries(right).map(([k, v]) => `- ${k}: ${v}`),
  "",
  "## Speed in a managed module: ratios of times, 95 % intervals",
  "",
  line(["", ...PAIRS.map(([a, b]) => `${a} / ${b}`)]),
  across(PAIRS.length),
  ...WORKLOADS.map(({ name }) =>
    line([
      name,
      ...PAIRS.map(([a, b]) => {
        const r = speed[name]?.[`${a} / ${b}`];
        return r === undefined ? "" : `${f3(r.median)} (${f3(r.low)} to ${f3(r.high)})`;
      }),
    ]),
  ),
  "",
  "## Median times, ms",
  "",
  line(["", ...NAMES]),
  across(NAMES.length),
  ...WORKLOADS.map(({ name }) =>
    line([name, ...NAMES.map((n) => median((times[name]?.[n] ?? []).flat()).toFixed(3))]),
  ),
  "",
  "## Memory: the JavaScript heap kept after a collection, KiB",
  "",
  line(["", "TypeScript", "box", "v", "c"]),
  across(4),
  ...Object.entries(heap).map(([w, of]) =>
    line([w, ...["TypeScript", "box", "v", "c"].map((o) => String(of[o]))]),
  ),
  "",
  "## Bytes of each module, minified and compressed",
  "",
  line(["", "box", "v", "c"]),
  across(3),
  ...Object.entries(bytes).map(([w, of]) => line([w, String(of.box), String(of.v), String(of.c)])),
  "",
  "## The bounds registered (the interval's upper end, and the box's A/A)",
  "",
  line(["option", "bound", "verdict", "measured"]),
  "| --- | --- | --- | --- |",
  ...bounds.map((b) => line([b.option, b.criterion, b.verdict, b.said])),
  "",
];
console.log(report.join("\n"));
if (!check) {
  writeFileSync(join(bench, "SEEN.md"), report.join("\n"));
  writeFileSync(
    join(bench, "results.json"),
    // Six digits: every round is kept, in a file a repository can hold.
    `${JSON.stringify({ ...made, right, differs, speed, heap, bytes, bounds, times }, (_, v) =>
      typeof v === "number" ? Number(v.toPrecision(6)) : /** @type {unknown} */ (v),
    )}\n`,
  );
  sh("pnpm", ["exec", "prettier", "--write", join(bench, "SEEN.md"), join(bench, "results.json")]);
}
