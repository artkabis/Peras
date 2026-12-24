// Decision 0091, packages in managed modules: K1's page in Chromium and K3.
// The page bench/managed-packages/page.apeiron is built twice, with the
// package `dates-peras` installed in `node_modules` and imported by its name
// (a1), and with its folder copied beside the page (c0, as before).
//   1. Right: both pages, served by Vite's dev server, open in Chromium and
//      give the same dates.
//   2. Bytes: Vite's bundle of each, minified, compressed.
//   3. Time: `vite build` of each, a1 and c0 alternated, each twice (the A/A),
//      --rounds rounds (21), a bootstrap's 95 % interval.
//
// Usage: node scripts/bench-managed-packages.mjs [--check]
//        --check: one round, nothing written.
// Writes bench/managed-packages/RESULTS.md, unless --check.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";
import { build, createServer } from "vite";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const argv = process.argv.slice(2);
for (const a of argv)
  if (a !== "--check") throw new Error(`bench-managed-packages: unknown argument ${a}`);
const check = argv.length > 0;
const ROUNDS = check ? 1 : 21;
const root = join(import.meta.dirname, "..");
const perasc = join(root, "target", "release", "perasc");
const work = join(root, "target", "bench-managed-packages");
rmSync(work, { recursive: true, force: true });
/** @type {unknown} */
const loaded = await import("../packages/vite-plugin-peras/src/index.ts");
const { default: peras } =
  /** @type {typeof import("../packages/vite-plugin-peras/src/index.ts")} */ (loaded);

const source = readFileSync(join(root, "bench", "managed-packages", "page.apeiron"), "utf8");
const pack = join(root, "packages", "dates-peras");
/** Each version's folder. @type {Record<string, string>} */
const folders = {};
for (const name of ["c0", "a1"]) {
  const dir = join(work, name);
  mkdirSync(join(dir, "src"), { recursive: true });
  folders[name] = dir;
  if (name === "a1") cpSync(pack, join(dir, "node_modules", "dates-peras"), { recursive: true });
  else cpSync(join(pack, "src"), join(dir, "src", "dates"), { recursive: true });
  writeFileSync(
    join(dir, "src", "page.apeiron"),
    name === "a1" ? source : source.replace('from "dates-peras"', 'from "./dates/index.apeiron"'),
  );
  writeFileSync(
    join(dir, "index.html"),
    '<!doctype html><title>dates</title><output></output><script type="module">import { due, paris } from "/src/page.apeiron"; document.querySelector("output").textContent = [due("2026-12-24"), due("2026-02-30"), paris(1784023200000)].join(" ");</script>',
  );
}
const plugins = () => [peras({ perasc, dts: false })];

// 1. Right, in Chromium.
const WANTED = "2027-01-23 none 2026-07-14T12:00:00.000";
const executablePath = process.env.PERAS_CHROMIUM;
const browser = await chromium.launch(executablePath === undefined ? {} : { executablePath });
for (const [name, dir] of Object.entries(folders)) {
  const server = await createServer({
    root: dir,
    configFile: false,
    logLevel: "silent",
    server: { port: 0, host: "127.0.0.1" },
    plugins: plugins(),
  });
  await server.listen();
  const page = await browser.newPage();
  await page.goto(server.resolvedUrls?.local[0] ?? "");
  const output = page.locator("output:not(:empty)");
  const text = await output.textContent({ timeout: 20000 });
  if (text !== WANTED) throw new Error(`${name}: ${String(text)}, not ${WANTED}`);
  await page.close();
  await server.close();
}
await browser.close();

/** `vite build` of a version: its bundle's bytes, compressed. @param {string} name */
async function built(name) {
  const dir = folders[name] ?? "";
  const outDir = join(dir, "dist");
  await build({
    root: dir,
    configFile: false,
    logLevel: "silent",
    build: { outDir, emptyOutDir: true },
    plugins: plugins(),
  });
  const files = readdirSync(join(outDir, "assets")).filter((f) => f.endsWith(".js"));
  return files.reduce((n, f) => n + gzipSync(readFileSync(join(outDir, "assets", f))).length, 0);
}

// 2. Bytes, 3. Time.
const bytes = { c0: await built("c0"), a1: await built("a1") };
/** @type {Record<string, number[]>} */
const times = { c0: [], "c0′": [], a1: [], "a1′": [] };
const names = Object.keys(times);
for (let round = -2; round < ROUNDS; round++) {
  const order = names.map((_, i) => names[(i + round + 2) % names.length] ?? "");
  if (round % 2 === 1) order.reverse();
  for (const n of order) {
    const from = performance.now();
    await built(n.slice(0, 2));
    if (round >= 0) times[n]?.push(performance.now() - from);
  }
}
const ratio = (/** @type {string} */ a, /** @type {string} */ b) => {
  const r = bootstrapMedian(ratios(times[a] ?? [], times[b] ?? []));
  return `${r.median.toFixed(3)} (${r.low.toFixed(3)} to ${r.high.toFixed(3)})`;
};
const report = `# Decision 0091: packages in managed modules

Generated by \`node scripts/bench-managed-packages.mjs\`${check ? " --check" : ""}; ${cpus()[0]?.model ?? "?"}, ${String(cpus().length)} cores, Node ${process.versions.node}; ${String(ROUNDS)} rounds. c0 is the package's folder copied beside the page, a1 the package imported by its name.

- Right: both pages give \`${WANTED}\` in Chromium, served by Vite.
- Bundle, compressed: c0 ${String(bytes.c0)} bytes, a1 ${String(bytes.a1)}.

| \`vite build\`, ratio of times | median, 95 % interval |
| --- | --: |
| c0′ / c0 | ${ratio("c0′", "c0")} |
| a1′ / a1 | ${ratio("a1′", "a1")} |
| a1 / c0 | ${ratio("a1", "c0")} |

Median times: c0 ${median(times.c0 ?? []).toFixed(1)} ms, a1 ${median(times.a1 ?? []).toFixed(1)} ms.
`;
console.log(report);
if (!check) writeFileSync(join(root, "bench", "managed-packages", "RESULTS.md"), report);
