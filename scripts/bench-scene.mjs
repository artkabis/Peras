// Decision 0092: what three works of the two infinities cost in memory, in
// collections and in processor's time, in Peras and in JavaScript. Every
// round is a process of its own (scripts/scene-runner.mjs).
//
// Usage: node scripts/bench-scene.mjs [--rounds N] [--series N] [--out folder] [--check]
//        --check: every version builds and gives the same result, one round of
//        each, the table written to the screen, nothing kept.
// Every round's raw figures are written to bench/scene/results.json, with the
// commit, the machine and the versions of the engine (decision 0054, C1), and
// the table to bench/scene/RESULTS.md.
import { Buffer } from "node:buffer";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { availableParallelism, cpus, totalmem } from "node:os";
import { basename, join } from "node:path";
import { gunzipSync } from "node:zlib";
import { chromium } from "playwright";
import { createServer } from "vite";

const root = join(import.meta.dirname, "..");
const app = join(root, "examples", "infinities");
const work = join(root, "target", "bench-scene");
const perasc = join(root, "target", "release", "perasc");
const given = process.argv.slice(2);
const check = given.includes("--check");
/** @type {Record<string, string>} */
const asked = { "--rounds": "21", "--series": "3", "--out": join(root, "bench", "scene") };
for (let i = 0; i < given.length; i++) {
  const name = given[i] ?? "";
  if (name === "--check") continue;
  if (!(name in asked)) throw new Error(`what is ${name}?`);
  asked[name] = given[++i] ?? "";
}
const [ROUNDS, SERIES] = check ? [1, 1] : [Number(asked["--rounds"]), Number(asked["--series"])];
const TIMES = check ? 2 : 10;
const out = asked["--out"] ?? "";
/** `owned` runs under two names: the second against the first is the control. */
const WORKS = {
  land: ["owned", "owned again", "managed", "speed", "usual"],
  gravity: ["owned", "owned again", "speed"],
  tunnel: ["owned", "owned again", "managed"],
};
/** @typedef {{ ms: number[], cpu: number[], most: number, collections: number, longest: number }} Round */
/** @returns {string} */
const run = (/** @type {string} */ command, /** @type {string[]} */ ...rest) =>
  execFileSync(command, rest, { cwd: root, encoding: "utf8" }).trim();

// --- What is measured is built, and its inputs written once -----------------

run("cargo", "build", "--release", "-q", "-p", "perasc");
rmSync(work, { recursive: true, force: true });
for (const folder of ["owned", "managed", "source", "js"])
  mkdirSync(join(work, folder), { recursive: true });
writeFileSync(join(work, "package.json"), '{ "type": "module" }\n');
const SOURCES = ["collider", "tunnel", "hall", "mesh", "visitor", "ground"];
for (const name of SOURCES) {
  // The same source, the extension of what it imports alone changed.
  const text = readFileSync(join(app, "src", `${name}.peras`), "utf8");
  writeFileSync(join(work, "source", `${name}.apeiron`), text.replaceAll('.peras"', '.apeiron"'));
}
for (const name of ["ground", "universe", "collider"]) {
  const source = join(app, "src", `${name}.peras`);
  run(perasc, "build", source, "--allocator", "tlsf", "--out", join(work, "owned"));
}
for (const name of SOURCES)
  run(perasc, "build", join(work, "source", `${name}.apeiron`), "--out", join(work, "managed"));
// The types are taken out here: a round would hold the memory that takes.
const BY_HAND = ["bench/scene/land-speed.ts", "bench/scene/land-usual.ts"];
for (const file of [...BY_HAND, "examples/infinities/src/plain.ts"]) {
  const plain = stripTypeScriptTypes(readFileSync(join(root, file), "utf8"));
  writeFileSync(join(work, "js", basename(file).replace(".ts", ".js")), plain);
}
/** @param {string} name @param {ArrayBufferView[]} lists */
const written = (name, ...lists) => {
  const parts = lists.map((l) => Buffer.from(l.buffer, l.byteOffset, l.byteLength));
  writeFileSync(join(work, name), Buffer.concat(parts));
};
{
  const vite = await createServer({
    ...{ root: app, logLevel: "error", appType: "custom" },
    server: { middlewareMode: true, hmr: false },
  });
  // The people of the tunnel, as the page unpacks them.
  const people = /** @type {typeof import("../examples/infinities/src/people.ts")} */ (
    await vite.ssrLoadModule("/src/people.ts")
  );
  const packed = String(JSON.parse(readFileSync(join(app, "public", "people.json"), "utf8")));
  const crowd = people.bodies(new Uint8Array(gunzipSync(Buffer.from(packed, "base64"))));
  written("people-corners.raw", crowd.corners);
  written("people-faces.raw", crowd.faces);
  written("people-starts.raw", crowd.starts);
  // The universe of today, gravity followed to its end.
  /** @typedef {{ view(): Float32Array }} Floats */
  /** @typedef {{ universe(seed: number): Iterator<unknown, { fields: Record<string, Floats> }, undefined> }} Cosmos */
  const cosmos = /** @type {Cosmos} */ (await vite.ssrLoadModule("/src/cosmos.ts"));
  const growing = cosmos.universe(1);
  let state = growing.next();
  while (state.done !== true) state = growing.next();
  const { fields } = state.value;
  const moved = ["x", "y", "z", "px", "py", "pz"];
  written("state.raw", ...moved.map((name) => fields[name]?.view() ?? new Float32Array()));
  await vite.close();
}
{
  // The heights of the land, as the page reads them in their picture.
  const executablePath = process.env.PERAS_CHROMIUM;
  const browser = await chromium.launch(executablePath === undefined ? {} : { executablePath });
  const page = await browser.newPage();
  const picture = readFileSync(join(app, "public", "cern-shape.webp")).toString("base64");
  /** @type {unknown} */
  const heights = await page.evaluate(`(async () => {
    const picture = await fetch("data:image/webp;base64,${picture}");
    const image = await createImageBitmap(await picture.blob());
    const pen = new OffscreenCanvas(image.width, image.height).getContext("2d");
    pen.drawImage(image, 0, 0);
    const { data } = pen.getImageData(0, 0, image.width, image.height);
    let text = "";
    for (let i = 0; i < data.length; i += 4) text += String.fromCharCode(data[i]);
    return btoa(text);
  })()`);
  await browser.close();
  writeFileSync(join(work, "shape.raw"), Buffer.from(String(heights), "base64"));
}

/** One round of a work, by a version, so many times.
 * @param {string} what @param {string} version @returns {Round} */
function round(what, version, times = TIMES, kept = "") {
  const runner = join(root, "scripts", "scene-runner.mjs");
  const own = version.split(" ")[0] ?? "";
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    ["--expose-gc", runner, what, own, work, String(times), kept],
    { encoding: "utf8", timeout: 120_000 },
  );
  if (status !== 0) throw new Error(`${what}, ${version}: ${stderr}`);
  /** @type {unknown} */
  const told = JSON.parse(stdout);
  return /** @type {Round} */ (told);
}

// --- The same result, before any time is taken ------------------------------

for (const [what, versions] of Object.entries(WORKS)) {
  /** @type {Buffer | null} */
  let first = null;
  for (const version of versions) {
    const file = join(work, `made-${what}-${version}.raw`);
    round(what, version, 1, file);
    const made = readFileSync(file);
    first ??= made;
    if (what !== "gravity") {
      if (!made.equals(first)) throw new Error(`${what}, ${version}: not the same result`);
      continue;
    }
    // The two add in another order: alike to a thousandth, as the page asks.
    const [a, b] = [first, made].map((r) => new Float32Array(new Uint8Array(r).buffer));
    let [apart, size] = [0, 0];
    for (const [i, v] of a?.entries() ?? []) {
      apart += Math.abs(v - (b?.[i] ?? NaN));
      size += Math.abs(v);
    }
    if (!(size > 0 && apart <= size * 1e-3)) throw new Error(`${version}: not the same result`);
  }
  const size = first?.length.toLocaleString("en") ?? "";
  console.log(`${what}: ${String(versions.length)} versions, the same result, ${size} bytes`);
}

// --- The rounds -------------------------------------------------------------

const all = Object.entries(WORKS).flatMap(([what, versions]) =>
  versions.map((version) => /** @type {const} */ ([what, version])),
);
/** @type {Record<string, Round[]>[]} */
const series = [];
for (let s = 0; s < SERIES; s++) {
  /** @type {Record<string, Round[]>} */
  const mine = Object.fromEntries(all.map(([what, version]) => [`${what} ${version}`, []]));
  for (let r = 0; r < ROUNDS; r++) {
    // Each round begins one further: none is always after the same.
    for (let i = 0; i < all.length; i++) {
      const [what, version] = all[(i + r) % all.length] ?? ["", ""];
      mine[`${what} ${version}`]?.push(round(what, version));
    }
    console.log(
      `series ${String(s + 1)} of ${String(SERIES)}, round ${String(r + 1)} of ${String(ROUNDS)}`,
    );
  }
  series.push(mine);
}

// --- What they say ----------------------------------------------------------

const median = (/** @type {number[]} */ xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return ((s[(s.length - 1) >> 1] ?? NaN) + (s[s.length >> 1] ?? NaN)) / 2;
};
let seed = 92;
const random = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
/** @typedef {{ middle: number, low: number, high: number }} Ratio the median of ratios and its interval at 95 % */
/** @param {number[]} ratios @returns {Ratio} */
function interval(ratios) {
  const some = () => ratios[Math.floor(random() * ratios.length)] ?? NaN;
  const drawn = Array.from({ length: 10_000 }, () => median(ratios.map(some)));
  drawn.sort((a, b) => a - b);
  return { middle: median(ratios), low: drawn[250] ?? NaN, high: drawn[9749] ?? NaN };
}
/** The quantities a ratio is taken of. */
const QUANTITIES = {
  memory: (/** @type {Round} */ r) => r.most / 1e6,
  cpuFirst: (/** @type {Round} */ r) => r.cpu[0] ?? NaN,
  cpuWarm: (/** @type {Round} */ r) => median(r.cpu.slice(-5)),
  msFirst: (/** @type {Round} */ r) => r.ms[0] ?? NaN,
  msWarm: (/** @type {Round} */ r) => median(r.ms.slice(-5)),
};
/** @typedef {{ median: number, series: Ratio[], all: Ratio }} Told */
/** @typedef {{ collections: number, mostCollections: number, longest: number, told: Record<string, Told> }} Verdict */
/** @type {Record<string, Verdict>} */
const verdicts = {};
for (const [what, version] of all) {
  const name = `${what} ${version}`;
  const own = series.map((s) => s[name] ?? []);
  const base = series.map((s) => s[`${what} owned`] ?? []);
  /** @type {Record<string, Told>} */
  const told = {};
  for (const [quantity, of] of Object.entries(QUANTITIES)) {
    const ratios = own.map((rounds, s) =>
      rounds.map((r, i) => {
        const other = base[s]?.[i];
        return other === undefined ? NaN : of(r) / of(other);
      }),
    );
    const every = own.flat().map(of);
    told[quantity] = {
      median: median(every),
      series: ratios.map(interval),
      all: interval(ratios.flat()),
    };
  }
  const collections = own.flat().map((r) => r.collections);
  verdicts[name] = {
    collections: median(collections),
    mostCollections: Math.max(...collections),
    longest: Math.max(...own.flat().map((r) => r.longest)),
    told,
  };
}
const HEAD = "| Work, version | Memory, MB | × `owned` | Collections | Longest pause, ms |";
const REST = " Processor, first, ms | × `owned` | Processor, warm, ms | × `owned` |";
const table = [HEAD + REST, `|${" --- |".repeat(9)}`];
for (const [name, { told, collections, longest }] of Object.entries(verdicts)) {
  const cells = [name];
  for (const quantity of ["memory", "cpuFirst", "cpuWarm"]) {
    const { median: middle = NaN, all: a } = told[quantity] ?? {};
    const [m, low, high] = [a?.middle, a?.low, a?.high].map((v) => (v ?? NaN).toFixed(2));
    cells.push(middle.toFixed(1), `${m ?? ""} (${low ?? ""} to ${high ?? ""})`);
    if (quantity === "memory") cells.push(String(collections), longest.toFixed(1));
  }
  table.push(`| ${cells.join(" | ")} |`);
}
console.log(`\n${table.join("\n")}`);
if (!check) {
  mkdirSync(out, { recursive: true });
  const machine = {
    ...{ cpu: cpus()[0]?.model ?? "", cores: availableParallelism(), memory: totalmem() },
    ...{ node: process.version, v8: process.versions.v8, perasc: run(perasc, "--version") },
    ...{ commit: run("git", "rev-parse", "HEAD"), date: new Date().toISOString() },
    clean: run("git", "status", "--porcelain", "--untracked-files=no") === "",
  };
  const told = { machine, rounds: ROUNDS, series: SERIES, times: TIMES, verdicts, raw: series };
  writeFileSync(join(out, "results.json"), `${JSON.stringify(told)}\n`);
  const where = `${machine.cpu}, ${String(machine.cores)} cores; Node ${machine.node}; ${machine.perasc}; commit \`${machine.commit.slice(0, 7)}\`; ${machine.date.slice(0, 10)}`;
  const text = [
    "# What a scene costs, measured",
    "",
    `Decision 0092, by \`node scripts/bench-scene.mjs\`: ${String(SERIES)} series of ${String(ROUNDS)} rounds, a process each, the work done ${String(TIMES)} times in each. ${where}.`,
    "",
    ...table,
    "",
  ];
  writeFileSync(join(out, "RESULTS.md"), text.join("\n"));
  console.log(out);
}
