// Decision 0071, `create-peras`: its registered measure. c1, the template
// folder copied (packages/create-peras/index.mjs), chosen and landed; c2, the
// files written from the script's texts, measured and removed (in git at
// `90629fa`, its figures in the decision). It writes a project into target/:
//   1. The spec's criterion, before any time: `pnpm install --prefer-offline`,
//      `pnpm test` (the `test` block of src/hello.peras), `pnpm build`,
//      `tsc --noEmit` and `pnpm audit`, then the page built opened in Chromium,
//      which must show `square(12) = 144`.
//   2. The time of the command, from the call to the files written: c1, c2
//      and c1 again (the A/A), the order alternating round by round, one call
//      of warm-up each, the ratio to c1 round by round, its median and 95 %
//      interval by scripts/stats.mjs; CPU over wall time by process.cpuUsage.
//   3. The bytes of each option's package and of the project it writes; the
//      lines of each option.
// Usage: node scripts/bench-create.mjs [--check] [--rounds N]
//        --check: the criterion and one round, nothing written.
// Writes packages/create-peras/results.json (every round's raw time) and
// RESULTS.md, unless --check.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { cpus } from "node:os";
import { extname, join, relative } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const root = join(import.meta.dirname, "..");
const pkg = join(root, "packages", "create-peras");
const work = join(root, "target", "bench-create");
const args = process.argv.slice(2);
const check = args.includes("--check");
const at = args.indexOf("--rounds");
const rounds = check ? 1 : Number(at >= 0 ? (args[at + 1] ?? "21") : "21");
rmSync(work, { recursive: true, force: true });

/** @typedef {(folder: string, options?: { from?: string }) => string[]} Create */
/** Each option: its name, its script, the files of its package. @type {[string, string, string[]][]} */
const options = [["c1", "index.mjs", ["index.mjs", "template"]]];
/** @type {Record<string, Create>} */
const creates = {};
for (const [name, script] of options) {
  const imported = /** @type {unknown} */ (await import(pathToFileURL(join(pkg, script)).href));
  const loaded = /** @type {{ create: Create }} */ (imported);
  creates[name] = loaded.create;
}

/** Runs a command in `cwd`, failing on any error. @param {string} cwd @param {string[]} command */
function run(cwd, command) {
  const [program, ...rest] = command;
  if (program === undefined) throw new Error("no command");
  const r = spawnSync(program, rest, { cwd, encoding: "utf8", timeout: 600_000 });
  if (r.error) throw r.error;
  if (r.status !== 0) {
    throw new Error(`${command.join(" ")} failed in ${cwd}:\n${r.stdout}\n${r.stderr}`);
  }
  return r.stdout;
}

/** Every file under `path`, relative to `base`. @param {string} base @param {string} path @returns {string[]} */
function files(base, path) {
  if (!statSync(path).isDirectory()) return [relative(base, path)];
  return readdirSync(path).flatMap((name) => files(base, join(path, name)));
}

/** Raw and gzipped bytes of the files under `paths`. @param {string} base @param {string[]} paths */
function bytes(base, paths) {
  let raw = 0;
  let gzip = 0;
  for (const file of paths.flatMap((p) => files(base, join(base, p)))) {
    const data = readFileSync(join(base, file));
    raw += data.length;
    gzip += gzipSync(data).length;
  }
  return { raw, gzip };
}

/** The text the built page shows, served from `dist`. @param {string} dist */
async function pageText(dist) {
  /** @type {Record<string, string>} */
  const types = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm" };
  const server = createServer((request, response) => {
    const path = join(dist, request.url === "/" ? "index.html" : (request.url ?? ""));
    try {
      const data = readFileSync(path);
      response.writeHead(200, {
        "content-type": types[extname(path)] ?? "application/octet-stream",
      });
      response.end(data);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((done) =>
    server.listen(0, "127.0.0.1", () => {
      done(null);
    }),
  );
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("no port");
  const browser = await chromium.launch(
    process.env.PERAS_CHROMIUM === undefined ? {} : { executablePath: process.env.PERAS_CHROMIUM },
  );
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${String(address.port)}/`);
    // A string, run in the page: the script itself has no DOM.
    await page.waitForFunction('document.getElementById("result")?.textContent !== "…"', null, {
      timeout: 30_000,
    });
    return (await page.textContent("#result")) ?? "";
  } finally {
    await browser.close();
    server.close();
  }
}

console.log(
  `Machine: ${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores; Node ${process.version}; ${String(rounds)} rounds.`,
);

// 1. The spec's criterion, before any time.
/** @type {Record<string, { files: number, bytes: { raw: number, gzip: number }, install: number, build: number, page: string }>} */
const projects = {};
for (const [name] of options) {
  const folder = join(work, `${name}-project`);
  const create = creates[name];
  if (create === undefined) throw new Error(name);
  const start = performance.now();
  const written = create(folder, { from: root });
  const t0 = performance.now();
  try {
    run(folder, ["pnpm", "install", "--prefer-offline"]);
  } catch (error) {
    // This machine's cache may be older than the versions the project asks for.
    if (!String(error).includes("ERR_PNPM_NO_MATCHING_VERSION")) throw error;
    run(folder, ["pnpm", "install"]);
  }
  const install = performance.now() - t0;
  run(folder, ["pnpm", "test"]);
  run(folder, ["pnpm", "build"]);
  const build = performance.now() - start;
  run(folder, ["pnpm", "exec", "tsc", "--noEmit"]);
  run(folder, ["pnpm", "audit"]);
  const page = await pageText(join(folder, "dist"));
  if (page !== "square(12) = 144")
    throw new Error(`${name}: the page shows ${JSON.stringify(page)}`);
  projects[name] = {
    files: written.length,
    bytes: bytes(folder, written),
    install,
    build,
    page,
  };
  console.log(
    `${name}: ${String(written.length)} files; install, test, build, tsc and audit pass; the page shows "${page}".`,
  );
}

// 2. The time of the command.
const versions = [...options.map(([name]) => name), "c1 again"];
/** @type {Record<string, number[]>} */
const times = Object.fromEntries(versions.map((v) => [v, []]));
/** @type {Record<string, number[]>} */
const cpu = Object.fromEntries(versions.map((v) => [v, []]));
let made = 0;
for (let r = 0; r < rounds; r++) {
  const order = r % 2 === 0 ? versions : [...versions].reverse();
  for (const version of order) {
    const create = creates[version === "c1 again" ? "c1" : version];
    if (create === undefined) throw new Error(version);
    create(join(work, `warm-${String(made++)}`), { from: root });
    const folder = join(work, `round-${String(made++)}`);
    const c0 = process.cpuUsage();
    const t0 = performance.now();
    create(folder, { from: root });
    const wall = performance.now() - t0;
    const used = process.cpuUsage(c0);
    times[version]?.push(wall);
    cpu[version]?.push((used.user + used.system) / 1000 / wall);
  }
}

// 3. Bytes and lines of each option.
/** @param {string} file */
const lines = (file) => readFileSync(join(pkg, file), "utf8").split("\n").length;
const sizes = Object.fromEntries(
  options.map(([name, script, paths]) => [
    name,
    {
      package: bytes(pkg, [...paths, "package.json"]),
      lines: lines(script),
      files: paths.flatMap((p) => files(pkg, join(pkg, p))).length,
    },
  ]),
);

const reference = times.c1 ?? [];
const table = versions.map((version) => {
  const own = times[version] ?? [];
  const ratio = bootstrapMedian(ratios(own, reference));
  return {
    version,
    ms: median(own),
    ratio,
    cpu: median(cpu[version] ?? []),
  };
});
const lines2 = [
  "# `create-peras`, the measure",
  "",
  `Generated by \`${["node scripts/bench-create.mjs", ...args].join(" ")}\`, for [decision 0071](../../docs/en/decisions/0071-create-peras.md); every round's raw time is in [results.json](results.json).`,
  "",
  `Machine: ${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores; Node ${process.version}; commit \`${run(root, ["git", "rev-parse", "--short", "HEAD"]).trim()}\`; ${String(rounds)} rounds, the order alternating, one call of warm-up each.`,
  "",
  "## The spec's criterion",
  "",
  "| Option | Files written | Bytes (gzip) | Install, ms | Command to build done, ms | The page shows |",
  "| --- | --: | --: | --: | --: | --- |",
  ...options.map(([name]) => {
    const p = projects[name];
    if (p === undefined) return "";
    return `| ${name} | ${String(p.files)} | ${String(p.bytes.raw)} (${String(p.bytes.gzip)}) | ${p.install.toFixed(0)} | ${p.build.toFixed(0)} | ${p.page} |`;
  }),
  "",
  "Each project: `pnpm install --prefer-offline`, `pnpm test`, `pnpm build`, `tsc --noEmit` and `pnpm audit` passed.",
  "",
  "## The command",
  "",
  "| Version | ms, median | / c1, median (95 % interval) | CPU / wall |",
  "| --- | --: | --- | --: |",
  ...table.map(
    (t) =>
      `| ${t.version} | ${t.ms.toFixed(2)} | ${t.ratio.median.toFixed(3)} (${t.ratio.low.toFixed(3)} to ${t.ratio.high.toFixed(3)}) | ${t.cpu.toFixed(2)} |`,
  ),
  "",
  "## The package",
  "",
  "| Option | Files | Bytes raw (gzip), package.json included | Lines of its script |",
  "| --- | --: | --: | --: |",
  ...options.map(([name]) => {
    const s = sizes[name];
    return `| ${name} | ${String(s.files)} | ${String(s.package.raw)} (${String(s.package.gzip)}) | ${String(s.lines)} |`;
  }),
];
console.log(lines2.slice(6).join("\n"));
if (!check) {
  writeFileSync(
    join(pkg, "results.json"),
    `${JSON.stringify({ machine: cpus()[0]?.model, node: process.version, rounds, projects, times, cpu, sizes }, null, 2)}\n`,
  );
  writeFileSync(join(pkg, "RESULTS.md"), `${lines2.join("\n")}\n`);
}
rmSync(work, { recursive: true, force: true });
