// Decision 0062, distributing `perasc` through npm: its registered measure.
// Every package is installed from this script's own registry on 127.0.0.1;
// nothing is published (B-3).
//   A   `perasc` and `perasc-linux-x64`, the native binary in a package of its
//       system (bench/npm/a); called through its command (a) or its binary's
//       path (a-direct), as a plugin that resolves it would;
//   B   `perasc-wasm`, perasc for wasm32-wasip1 run by Node's WASI
//       (bench/npm/b): B1 compiles the module once and calls it in one
//       process, B2 is its command, started at each call;
//   C   `perasc`, A's binary, or B where it is missing (bench/npm/c): c with
//       the binary, cw installed without optional dependencies;
//   D   `perasc`, whose install script downloads the binary (bench/npm/d);
//   E   no npm: a signed index and signed archives, read by bench/npm/e's
//       installer against a pinned Ed25519 key.
// 1. The builds of perasc, native and wasm32-wasip1, both --release.
// 2. The bounds: B-1, every .peras and .apeiron of bench/ and examples/
//    built by each option into the bytes native perasc writes (or refused by
//    both); B-4, no install script for A, B and C, the faults refused
//    (an archive changed under its integrity, a signature that does not hold).
// 3. Each option installed from an empty folder: time, bytes downloaded,
//    bytes on disk, commands, what was printed.
// 4. The time of a build of every file, a series per option in a child
//    process of its own cgroup (CPU, peak of memory), the order turning,
//    one series of warm-up each, the ratio to native round by round, its
//    median and 95 % interval; native twice (the A/A).
// 5. With --vite, in place of 2 and 4: the project of create-peras's
//    template, built through Vite with vite-plugin-peras packed as it would
//    be published (finding F337), each option as the plugin's `perasc`
//    (B1 a function that runs the module in Vite's process): its first
//    build, one `vite build` in a process of its own; then Vite's watch,
//    one change of its `.peras` after another, each rebuild timed; every
//    option's dist the bytes of native's.
// Usage: node scripts/bench-npm.mjs [--check] [--vite] [--rounds N] [--out DIR]
//        --check: the bounds and one round, nothing written in the repository.
// Writes bench/npm/results.json and RESULTS.md, or into --out.
import { Buffer } from "node:buffer";
import { spawn, spawnSync } from "node:child_process";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { cpus } from "node:os";
import { join, relative } from "node:path";
import { performance } from "node:perf_hooks";
import { setTimeout, clearTimeout } from "node:timers";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const root = join(import.meta.dirname, "..");
const sources = join(root, "bench", "npm");
const args = process.argv.slice(2);

/** JSON's value, as unknown until it is checked. @param {string} text @returns {unknown} */
function parse(text) {
  return JSON.parse(text);
}
/** A module's exports, as unknown. @param {string} file @returns {Promise<unknown>} */
function load(file) {
  return import(pathToFileURL(file).href);
}

// A series, run by the parent in a child of its own cgroup: the builds of
// every file by one option, the time of the loop printed.
if (args[0] === "--series") {
  const [, variant, entry, list, out] = args;
  if (variant === undefined || entry === undefined || list === undefined || out === undefined) {
    throw new Error("usage: --series VARIANT ENTRY LIST OUT");
  }
  const files = /** @type {string[]} */ (parse(readFileSync(list, "utf8")));
  /** @param {string} f */
  const argv = (f) => ["build", f, "--out", out, "--allocator", "tlsf", "--color", "never"];
  /** @type {((f: string) => Promise<number>) | undefined} */
  let call;
  if (variant === "b1") {
    const warn = process.emitWarning.bind(process);
    process.emitWarning = (/** @type {string | Error} */ w) => {
      if (!String(w).startsWith("WASI is an experimental")) warn(w);
    };
    /** @type {{ run: (a: string[], o: { cwd: string }) => Promise<{ status: number }>, module: () => Promise<unknown> }} */
    const b = /** @type {typeof b} */ (await load(entry));
    await b.module();
    call = async (f) => (await b.run(argv(f), { cwd: root })).status;
  } else {
    call = (f) => {
      const r = spawnSync(entry, argv(f), { cwd: root, encoding: "utf8" });
      if (r.error) throw r.error;
      return Promise.resolve(r.status ?? 1);
    };
  }
  const t0 = performance.now();
  for (const f of files) {
    const status = await call(f);
    if (status !== 0) throw new Error(`${variant}: ${f} did not build`);
  }
  console.log(JSON.stringify({ ms: performance.now() - t0 }));
  process.exit(0);
}

// A project's build through Vite, run by the parent in a child of its own
// cgroup: `first`, one `vite build` as `pnpm build` runs it, timed by the
// parent from the child's start; `rebuild`, Vite's watch, one build, then
// REBUILDS changes of the project's `.peras`, each timed from the change to
// the end of its build, with the cgroup's CPU over it.
if (args[0] === "--vite-series") {
  const [, phase, variant, entry, app, count, cgCpuFile] = args;
  if (
    phase === undefined ||
    variant === undefined ||
    entry === undefined ||
    app === undefined ||
    count === undefined
  ) {
    throw new Error("usage: --vite-series PHASE VARIANT ENTRY APP REBUILDS [CPU]");
  }
  /** @type {string | ((a: string[]) => Promise<{ code: number, stdout: string, stderr: string }>)} */
  let perasc = entry;
  if (variant === "b1") {
    const warn = process.emitWarning.bind(process);
    process.emitWarning = (/** @type {string | Error} */ w) => {
      if (!String(w).startsWith("WASI is an experimental")) warn(w);
    };
    /** @type {{ run: (a: string[], o: { cwd: string }) => Promise<{ status: number, stdout: string, stderr: string }> }} */
    const b = /** @type {typeof b} */ (await load(entry));
    perasc = async (a) => {
      const r = await b.run(a, { cwd: app });
      return { code: r.status, stdout: r.stdout, stderr: r.stderr };
    };
  }
  /** @type {{ default: (o: { perasc: typeof perasc }) => unknown }} */
  const plugin = /** @type {typeof plugin} */ (
    await load(join(app, "node_modules", "vite-plugin-peras", "dist", "index.js"))
  );
  /** @type {{ build: (c: Record<string, unknown>) => Promise<unknown> }} */
  const vite = /** @type {typeof vite} */ (await import("vite"));
  const config = (/** @type {Record<string, unknown>} */ build) => ({
    root: app,
    configFile: false,
    logLevel: "silent",
    plugins: [plugin.default({ perasc })],
    build: { outDir: join(app, "dist"), emptyOutDir: true, ...build },
  });
  if (phase === "first") {
    await vite.build(config({}));
    process.exit(0);
  }
  const source = join(app, "src", "hello.peras");
  const original = readFileSync(source, "utf8");
  const cpuNow = () => (cgCpuFile ? Number(readFileSync(cgCpuFile, "utf8")) / 1e6 : Number.NaN);
  /** @type {{ on: (e: string, f: (ev: { code: string, error?: unknown, result?: { close?: () => void } }) => void) => void, close: () => Promise<void> }} */
  const watcher = /** @type {typeof watcher} */ (await vite.build(config({ watch: {} })));
  /** @type {(() => void) | undefined} */
  let ended;
  /** @type {((e: unknown) => void) | undefined} */
  let failed;
  watcher.on("event", (ev) => {
    if (ev.code === "BUNDLE_END") ev.result?.close?.();
    if (ev.code === "END") ended?.();
    if (ev.code === "ERROR") failed?.(ev.error);
  });
  const next = () =>
    new Promise((done, fail) => {
      const timer = setTimeout(() => {
        fail(new Error(`${variant}: no build within 60 s`));
      }, 60_000);
      ended = () => {
        clearTimeout(timer);
        done(undefined);
      };
      failed = (e) => {
        clearTimeout(timer);
        fail(e instanceof Error ? e : new Error(String(e)));
      };
    });
  await next();
  /** @type {number[]} */
  const ms = [];
  /** @type {number[]} */
  const cpu = [];
  try {
    for (let k = 1; k <= Number(count); k++) {
      const done = next();
      const c0 = cpuNow();
      const t0 = performance.now();
      writeFileSync(source, `${original}\n// change ${String(k)}\n`);
      await done;
      ms.push(performance.now() - t0);
      cpu.push(cpuNow() - c0);
    }
  } finally {
    writeFileSync(source, original);
    await watcher.close();
  }
  console.log(JSON.stringify({ ms, cpu }));
  process.exit(0);
}

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--check" || args[i] === "--vite") continue;
  if ((args[i] === "--rounds" || args[i] === "--out") && i + 1 < args.length) {
    i++;
    continue;
  }
  throw new Error(
    `unknown argument ${String(args[i])}; usage: [--check] [--vite] [--rounds N] [--out DIR]`,
  );
}
const check = args.includes("--check");
const viteMode = args.includes("--vite");
const flag = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const at = args.indexOf(name);
  return at >= 0 ? (args[at + 1] ?? fallback) : fallback;
};
const rounds = check ? 1 : Number(flag("--rounds", "21"));
const outDir = flag("--out", sources);
const work = join(root, "target", "bench-npm");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

/**
 * Runs a command, failing on any error unless `fail` is allowed.
 * @param {string} cwd @param {string[]} command
 * @param {{ env?: Record<string, string>, fail?: boolean }} [o]
 */
function run(cwd, command, o = {}) {
  const [program, ...rest] = command;
  if (program === undefined) throw new Error("no command");
  const r = spawnSync(program, rest, {
    cwd,
    encoding: "utf8",
    timeout: 1_200_000,
    env: { ...process.env, ...o.env },
  });
  if (r.error) throw r.error;
  if (r.status !== 0 && !o.fail) {
    throw new Error(`${command.join(" ")} failed in ${cwd}:\n${r.stdout}\n${r.stderr}`);
  }
  return { status: r.status ?? 1, out: r.stdout, err: r.stderr };
}

/**
 * The same, without blocking this process, which serves the registry.
 * @param {string} cwd @param {string[]} command
 * @param {{ env?: Record<string, string>, fail?: boolean }} [o]
 * @returns {Promise<{ status: number, out: string, err: string }>}
 */
function runAsync(cwd, command, o = {}) {
  const [program, ...rest] = command;
  if (program === undefined) throw new Error("no command");
  return new Promise((done, fail) => {
    const c = spawn(program, rest, { cwd, env: { ...process.env, ...o.env } });
    let out = "";
    let err = "";
    c.stdout.on("data", (d) => {
      out += String(d);
    });
    c.stderr.on("data", (d) => {
      err += String(d);
    });
    c.on("error", fail);
    c.on("close", (status) => {
      if (status !== 0 && !o.fail) {
        fail(new Error(`${command.join(" ")} failed in ${cwd}:\n${out}\n${err}`));
      }
      done({ status: status ?? 1, out, err });
    });
  });
}

/** Bytes of the files under `path`, links not followed. @param {string} path @returns {number} */
function bytes(path) {
  if (!existsSync(path)) return 0;
  const s = lstatSync(path);
  if (s.isSymbolicLink()) return 0;
  if (!s.isDirectory()) return s.size;
  return readdirSync(path).reduce((n, f) => n + bytes(join(path, f)), 0);
}
const sha256 = (/** @type {Buffer} */ b) => createHash("sha256").update(b).digest("hex");

// 1. The builds.
console.log("building perasc, native and wasm32-wasip1");
run(root, ["cargo", "build", "--release", "--locked", "-p", "perasc"]);
run(root, ["cargo", "build", "--release", "--locked", "--target", "wasm32-wasip1", "-p", "perasc"]);
const native = join(root, "target", "release", "perasc");
const wasm = join(root, "target", "wasm32-wasip1", "release", "perasc.wasm");
const commit = run(root, ["git", "rev-parse", "--short", "HEAD"]).out.trim();

// The registry, the release's files for D and E, and what each served.
/** @type {Record<string, Record<string, unknown>>} */
const packuments = {};
/** @type {Record<string, Buffer>} */
const files = {};
/** @type {Record<string, number>} */
const served = {};
const server = createServer((req, res) => {
  const url = decodeURIComponent(req.url ?? "/").slice(1);
  const [prefix = ""] = url.split("/");
  const body =
    files[url] ?? (packuments[url] ? Buffer.from(JSON.stringify(packuments[url])) : undefined);
  if (body === undefined) {
    res.writeHead(404, { "content-type": "application/json" });
    res.end('{"error":"not found"}');
    return;
  }
  served[prefix] = (served[prefix] ?? 0) + body.length;
  res.writeHead(200, {
    "content-type":
      url.endsWith(".json") || packuments[url] ? "application/json" : "application/octet-stream",
  });
  res.end(body);
});
await new Promise((done) => {
  server.listen(0, "127.0.0.1", () => {
    done(undefined);
  });
});
const address = server.address();
if (address === null || typeof address === "string") throw new Error("no port");
const base = `http://127.0.0.1:${String(address.port)}/`;

// 2. The packages, staged with their binaries and packed by pnpm.
const stage = join(work, "stage");
cpSync(sources, stage, {
  recursive: true,
  filter: (f) => !/RESULTS\.md$|results\.json$|run-\d/.test(f),
});
cpSync(native, join(stage, "a", "perasc-linux-x64", "perasc"));
cpSync(wasm, join(stage, "b", "perasc-wasm", "perasc.wasm"));
const binary = readFileSync(native);
files["release/perasc-linux-x64"] = binary;
writeFileSync(
  join(stage, "d", "perasc", "release.json"),
  `${JSON.stringify({ binaries: { "linux-x64": { url: `${base}release/perasc-linux-x64`, sha256: sha256(binary) } } }, null, 2)}\n`,
);
// E: a key pair made for this run; its public half pinned in the installer.
const keys = generateKeyPairSync("ed25519");
const archive = gzipSync(binary, { level: 9 });
const index = Buffer.from(
  `${JSON.stringify({ version: "0.5.0", archives: { "linux-x64": { url: `${base}release/perasc-0.5.0-linux-x64.gz`, sha256: sha256(archive) } } }, null, 2)}\n`,
);
files["release/perasc-0.5.0-linux-x64.gz"] = archive;
files["release/perasc-0.5.0-linux-x64.gz.sig"] = sign(null, archive, keys.privateKey);
files["release/index.json"] = index;
files["release/index.json.sig"] = sign(null, index, keys.privateKey);
const publicKey = keys.publicKey.export({ format: "der", type: "spki" }).toString("base64");
const installer = join(stage, "e", "install.mjs");
writeFileSync(
  installer,
  readFileSync(installer, "utf8")
    .replace("@INDEX_URL@", `${base}release/index.json`)
    .replace("@PUBLIC_KEY@", publicKey),
);

const tarballs = join(work, "tarballs");
mkdirSync(tarballs, { recursive: true });
/** Each registry: the folders of its packages. @type {Record<string, string[]>} */
const registries = {
  a: ["a/perasc", "a/perasc-linux-x64"],
  b: ["b/perasc-wasm"],
  c: ["c/perasc", "a/perasc-linux-x64", "b/perasc-wasm"],
  d: ["d/perasc"],
};
/** @type {Record<string, { tgz: string, manifest: Record<string, unknown> }>} */
const packed = {};
for (const dir of new Set(Object.values(registries).flat())) {
  const into = join(tarballs, dir.replace("/", "-"));
  mkdirSync(into, { recursive: true });
  run(join(stage, dir), ["pnpm", "pack", "--pack-destination", into]);
  const [tgz] = readdirSync(into);
  if (tgz === undefined) throw new Error(`${dir}: nothing packed`);
  packed[dir] = {
    tgz: join(into, tgz),
    manifest: /** @type {Record<string, unknown>} */ (
      parse(readFileSync(join(stage, dir, "package.json"), "utf8"))
    ),
  };
}
const installHooks = ["preinstall", "install", "postinstall"];
/** The packuments of each registry, from the archives as they are now. */
function publish() {
  for (const [reg, dirs] of Object.entries(registries)) {
    for (const dir of dirs) {
      const p = packed[dir];
      if (p === undefined) throw new Error(dir);
      const { name, version } = /** @type {{ name: string, version: string }} */ (p.manifest);
      const tgz = readFileSync(p.tgz);
      const file = `${reg}/${name}/-/${name}-${version}.tgz`;
      files[file] = tgz;
      const scripts = /** @type {Record<string, string>} */ (p.manifest.scripts ?? {});
      packuments[`${reg}/${name}`] = {
        name,
        "dist-tags": { latest: version },
        versions: {
          [version]: {
            ...p.manifest,
            hasInstallScript: installHooks.some((h) => h in scripts),
            dist: {
              tarball: `${base}${file}`,
              integrity: `sha512-${createHash("sha512").update(tgz).digest("base64")}`,
              shasum: createHash("sha1").update(tgz).digest("hex"),
            },
          },
        },
        time: {
          [version]: "2026-12-01T00:00:00.000Z",
          created: "2026-12-01T00:00:00.000Z",
          modified: "2026-12-01T00:00:00.000Z",
        },
      };
    }
  }
}
publish();

// 3. Each option installed from an empty folder.
/**
 * A project of its own: its workspace, this registry, its own store.
 * @param {string} dir @param {string} reg @param {string[]} [extra]
 */
function project(dir, reg, extra = []) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "package.json"), '{ "name": "app", "private": true }\n');
  writeFileSync(
    join(dir, "pnpm-workspace.yaml"),
    ["minimumReleaseAge: 1440", ...extra, ""].join("\n"),
  );
  writeFileSync(
    join(dir, ".npmrc"),
    `registry=${base}${reg}/\nstore-dir=${join(dir, ".store")}\ncache-dir=${join(dir, ".cache")}\n`,
  );
}
/** @type {Record<string, { ms: number, downloaded: number, disk: number, commands: string[], printed: string }>} */
const installs = {};
/**
 * @param {string} name @param {string} reg @param {string} pkg
 * @param {{ extra?: string[], npmrc?: string }} [o]
 */
async function install(name, reg, pkg, o = {}) {
  const dir = join(work, `proj-${name}`);
  project(dir, reg, o.extra);
  if (o.npmrc)
    writeFileSync(join(dir, ".npmrc"), readFileSync(join(dir, ".npmrc"), "utf8") + o.npmrc);
  const before = served[reg] ?? 0;
  const releaseBefore = served.release ?? 0;
  const t0 = performance.now();
  const r = await runAsync(dir, ["pnpm", "add", "-D", pkg]);
  const ms = performance.now() - t0;
  installs[name] = {
    ms,
    downloaded: (served[reg] ?? 0) - before + (served.release ?? 0) - releaseBefore,
    disk: bytes(join(dir, "node_modules")),
    commands: [`pnpm add -D ${pkg}`],
    printed: `${r.out}\n${r.err}`
      .split("\n")
      .filter((l) => /warn|ignored|approve|error|build/i.test(l))
      .join("\n")
      .trim(),
  };
  return dir;
}
const projA = await install("a", "a", "perasc");
const projB = await install("b", "b", "perasc-wasm");
const projC = await install("c", "c", "perasc");
const projCw = await install("cw", "c", "perasc", { npmrc: "optional=false\n" });
// D as a user meets it: pnpm runs no install script it was not allowed to.
const projD0 = await install("d-refused", "d", "perasc");
const d0 = run(projD0, ["node_modules/.bin/perasc", "--version"], { fail: true });
const projD = await install("d", "d", "perasc", {
  extra: ["onlyBuiltDependencies:", "  - perasc"],
});
if (installs.d) installs.d.commands.unshift("allow perasc's build in pnpm-workspace.yaml");
// E: the installer, then the binary it wrote.
const projE = join(work, "proj-e");
mkdirSync(projE, { recursive: true });
{
  const before = served.release ?? 0;
  const t0 = performance.now();
  await runAsync(projE, ["node", installer, "--dir", join(projE, "bin")]);
  installs.e = {
    ms: performance.now() - t0,
    downloaded: (served.release ?? 0) - before,
    disk: bytes(join(projE, "bin")),
    commands: ["download install.mjs", "node install.mjs", "put ~/.peras/bin on the PATH"],
    printed: "",
  };
}

/** How a tool calls each option. @type {Record<string, string>} */
const entries = {
  native,
  aa: native,
  a: join(projA, "node_modules", ".bin", "perasc"),
  "a-direct": /** @type {{ binary: () => string }} */ (
    await load(join(projA, "node_modules", "perasc", "index.mjs"))
  ).binary(),
  b1: join(projB, "node_modules", "perasc-wasm", "index.mjs"),
  b2: join(projB, "node_modules", ".bin", "perasc"),
  c: join(projC, "node_modules", ".bin", "perasc"),
  cw: join(projCw, "node_modules", ".bin", "perasc"),
  d: join(projD, "node_modules", ".bin", "perasc"),
  e: join(projE, "bin", "perasc"),
};
const sameBinary = Object.fromEntries(
  ["a-direct", "e"].map((v) => [v, sha256(readFileSync(entries[v] ?? "")) === sha256(binary)]),
);
sameBinary.d =
  sha256(readFileSync(join(projD, "node_modules", "perasc", "bin", "perasc"))) === sha256(binary);

// The cgroup each series runs in, for its CPU and its peak of memory.
const cgCpu = "/sys/fs/cgroup/cpuacct/bench-npm";
const cgMem = "/sys/fs/cgroup/memory/bench-npm";
let cg = false;
try {
  mkdirSync(cgCpu, { recursive: true });
  mkdirSync(cgMem, { recursive: true });
  cg =
    existsSync(join(cgCpu, "cpuacct.usage")) &&
    existsSync(join(cgMem, "memory.max_usage_in_bytes"));
} catch {
  cg = false;
}
/**
 * Runs `node` with `call` in a child of the cgroup; gives what it printed,
 * its time from start to exit, its CPU and its peak of memory.
 * @param {string[]} call
 */
function inCgroup(call) {
  if (cg) {
    writeFileSync(join(cgCpu, "cpuacct.usage"), "0");
    writeFileSync(join(cgMem, "memory.max_usage_in_bytes"), "0");
  }
  const node = process.execPath;
  const command = cg
    ? [
        "sh",
        "-c",
        `echo $$ > ${cgCpu}/cgroup.procs; echo $$ > ${cgMem}/cgroup.procs; exec "$@"`,
        "sh",
        node,
        ...call,
      ]
    : [node, ...call];
  const t0 = performance.now();
  const r = run(root, command);
  const wall = performance.now() - t0;
  return {
    out: r.out,
    wall,
    cpu: cg ? Number(readFileSync(join(cgCpu, "cpuacct.usage"), "utf8")) / 1e6 : Number.NaN,
    peak: cg ? Number(readFileSync(join(cgMem, "memory.max_usage_in_bytes"), "utf8")) : Number.NaN,
  };
}
const machine = `${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores; Node ${process.version}; pnpm ${run(root, ["pnpm", "--version"]).out.trim()}`;
const fmt = (/** @type {number} */ x, d = 3) => (Number.isNaN(x) ? "–" : x.toFixed(d));
const kib = (/** @type {number} */ b) => `${(b / 1024).toFixed(0)} KiB`;
/** @param {number[]} xs */
const interval = (xs) => {
  if (rounds < 3) return { median: median(xs), lo: Number.NaN, hi: Number.NaN };
  const b = bootstrapMedian(xs);
  return { median: b.median, lo: b.low, hi: b.high };
};

// 5. With --vite: the project of create-peras's template, through Vite.
if (viteMode) {
  const rebuilds = 5;
  const template = join(root, "packages", "create-peras", "template");
  const packs = join(work, "plugin");
  mkdirSync(packs, { recursive: true });
  run(join(root, "packages", "vite-plugin-peras"), ["pnpm", "pack", "--pack-destination", packs]);
  const [pluginTgz] = readdirSync(packs);
  if (pluginTgz === undefined) throw new Error("vite-plugin-peras: nothing packed");
  const variants = Object.keys(entries);
  /** @type {Record<string, string>} */
  const apps = {};
  for (const v of variants) {
    const app = join(work, "vite", v);
    mkdirSync(join(app, "node_modules", "vite-plugin-peras"), { recursive: true });
    cpSync(join(template, "index.html"), join(app, "index.html"));
    cpSync(join(template, "src"), join(app, "src"), { recursive: true });
    writeFileSync(join(app, "package.json"), '{ "name": "peras-app", "type": "module" }\n');
    run(join(app, "node_modules", "vite-plugin-peras"), [
      "tar",
      "xzf",
      join(packs, pluginTgz),
      "--strip-components=1",
    ]);
    apps[v] = app;
  }
  /** The files of a dist, by path. @param {string} dir @returns {Record<string, Buffer>} */
  const dist = (dir) => {
    /** @type {Record<string, Buffer>} */
    const found = {};
    for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) {
      if (!f.isFile()) continue;
      const path = join(f.parentPath, f.name);
      found[relative(dir, path)] = readFileSync(path);
    }
    return found;
  };
  const self = join(root, "scripts", "bench-npm.mjs");
  /** @param {string} phase @param {string} v */
  const call = (phase, v) => [
    self,
    "--vite-series",
    phase,
    v,
    entries[v] ?? "",
    apps[v] ?? "",
    String(rebuilds),
    ...(cg ? [join(cgCpu, "cpuacct.usage")] : []),
  ];
  /** @type {Record<string, { first: number[], firstCpu: number[], firstPeak: number[], rebuild: number[], rebuildCpu: number[], rebuildPeak: number[], rebuilds: number[][] }>} */
  const vraw = Object.fromEntries(
    variants.map((v) => [
      v,
      {
        first: [],
        firstCpu: [],
        firstPeak: [],
        rebuild: [],
        rebuildCpu: [],
        rebuildPeak: [],
        rebuilds: [],
      },
    ]),
  );
  /** @type {Record<string, Record<string, Buffer>>} */
  const dists = {};
  for (let round = 0; round < rounds; round++) {
    const order = variants.map((_, i) => variants[(i + round) % variants.length] ?? "native");
    console.log(`vite round ${String(round + 1)} of ${String(rounds)}: ${order.join(" ")}`);
    for (const v of order) {
      const r = vraw[v];
      if (r === undefined) continue;
      inCgroup(call("first", v));
      const f = inCgroup(call("first", v));
      if (round === 0) dists[v] = dist(join(apps[v] ?? "", "dist"));
      r.first.push(f.wall);
      r.firstCpu.push(f.cpu);
      r.firstPeak.push(f.peak);
      const w = inCgroup(call("rebuild", v));
      const got = /** @type {{ ms: number[], cpu: number[] }} */ (
        parse(w.out.trim().split("\n").at(-1) ?? "{}")
      );
      r.rebuilds.push(got.ms);
      r.rebuild.push(median(got.ms));
      r.rebuildCpu.push(median(got.cpu));
      r.rebuildPeak.push(w.peak);
    }
  }
  if (cg) {
    for (const g of [cgCpu, cgMem]) rmdirSync(g);
  }
  server.close();
  const ref = dists.native ?? {};
  /** Each option's dist against native's: the files that differ. */
  const sameDist = Object.fromEntries(
    variants.map((v) => {
      const d = dists[v] ?? {};
      const names = [...new Set([...Object.keys(ref), ...Object.keys(d)])];
      return [v, names.filter((n) => !(ref[n] && d[n]?.equals(ref[n])))];
    }),
  );
  const wasmFiles = Object.keys(ref).filter((n) => n.endsWith(".wasm"));
  const vfig = Object.fromEntries(
    variants.map((v) => {
      const r = vraw[v];
      if (r === undefined) throw new Error(v);
      return [
        v,
        {
          first: median(r.first),
          firstRatio: interval(ratios(r.first, vraw.native?.first ?? [])),
          firstCpu: median(r.firstCpu),
          firstPeak: Math.max(...r.firstPeak),
          rebuild: median(r.rebuild),
          rebuildRatio: interval(ratios(r.rebuild, vraw.native?.rebuild ?? [])),
          rebuildCpu: median(r.rebuildCpu),
          rebuildPeak: Math.max(...r.rebuildPeak),
        },
      ];
    }),
  );
  const vreport = {
    machine,
    commit,
    rounds,
    rebuilds,
    plugin: pluginTgz,
    dist: { files: Object.keys(ref), wasm: wasmFiles, differ: sameDist },
    figures: vfig,
    raw: vraw,
  };
  const vmd = [
    "# Decision 0062, perasc through npm: a project through Vite",
    "",
    `Machine: ${machine}; commit \`${commit}\`; ${String(rounds)} rounds, the order turning. The project of create-peras's template (one \`.peras\`), \`vite-plugin-peras\` packed as it would be published and unpacked into its \`node_modules\`, Vite ${/** @type {{ version: string }} */ (parse(readFileSync(join(root, "node_modules", "vite", "package.json"), "utf8"))).version}. First build: one \`vite build\` in a process of its own, timed from its start to its exit, after one of warm-up. Rebuild: Vite's watch, then ${String(rebuilds)} changes of \`src/hello.peras\`, each timed from the write to the end of its build, their median. CPU and peak of memory from a cgroup v1 each process runs in; a rebuild's CPU is the cgroup's over it. Written by \`scripts/bench-npm.mjs --vite\`.`,
    "",
    `Every option's dist: ${variants.every((v) => (sameDist[v]?.length ?? 1) === 0) ? "the bytes of native's" : "DIFFERS"} (${String(Object.keys(ref).length)} files, ${wasmFiles.join(", ")}).`,
    "",
    "| Option | First build (ms) | Ratio | 95 % | CPU (ms) | Peak | Rebuild (ms) | Ratio | 95 % | CPU (ms) | Peak |",
    "| ------ | ---------------: | ----: | ---- | -------: | ---: | -----------: | ----: | ---- | -------: | ---: |",
    ...variants.map((v) => {
      const f = vfig[v];
      if (f === undefined) return "";
      return `| ${v} | ${fmt(f.first, 0)} | ${fmt(f.firstRatio.median)} | ${fmt(f.firstRatio.lo)} to ${fmt(f.firstRatio.hi)} | ${fmt(f.firstCpu, 0)} | ${kib(f.firstPeak)} | ${fmt(f.rebuild, 1)} | ${fmt(f.rebuildRatio.median)} | ${fmt(f.rebuildRatio.lo)} to ${fmt(f.rebuildRatio.hi)} | ${fmt(f.rebuildCpu, 1)} | ${kib(f.rebuildPeak)} |`;
    }),
    "",
  ];
  if (!variants.every((v) => (sameDist[v]?.length ?? 1) === 0)) {
    console.log(JSON.stringify(sameDist, null, 1));
    throw new Error("a dist differs from native's");
  }
  if (check) {
    console.log(vmd.join("\n"));
    console.log("every dist is native's");
  } else {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, "results.json"), `${JSON.stringify(vreport, null, 2)}\n`);
    writeFileSync(join(outDir, "RESULTS.md"), vmd.join("\n"));
    console.log(`written to ${relative(root, outDir)}`);
  }
  process.exit(0);
}

// 2. B-1: every file built by each option into native's bytes.
const corpus = run(root, [
  "git",
  "ls-files",
  "bench/**/*.peras",
  "examples/**/*.peras",
  "bench/**/*.apeiron",
  "examples/**/*.apeiron",
])
  .out.trim()
  .split("\n");
const outs = join(work, "out");
/** @type {{ run: (a: string[], o: { cwd: string }) => Promise<{ status: number }> }} */
const b1 = /** @type {typeof b1} */ (await load(entries.b1 ?? ""));
/**
 * The bytes each file of a build writes, or undefined when it is refused.
 * @param {string} variant @param {string[]} argv @param {string} out
 */
async function built(variant, argv, out) {
  rmSync(out, { recursive: true, force: true });
  const status =
    variant === "b1"
      ? (await b1.run(argv, { cwd: root })).status
      : run(root, [entries[variant] ?? "", ...argv], { fail: true }).status;
  if (status !== 0) return undefined;
  return Object.fromEntries(readdirSync(out).map((f) => [f, readFileSync(join(out, f))]));
}
const checked = ["a", "b1", "b2", "c", "cw", "d"];
/** @type {Record<string, { same: number, refused: number, differ: string[] }>} */
const bound1 = Object.fromEntries(checked.map((v) => [v, { same: 0, refused: 0, differ: [] }]));
/** The files native builds, timed below. @type {string[]} */
const timedFiles = [];
console.log(`B-1: ${String(corpus.length)} files, by ${checked.join(", ")}`);
for (const source of corpus) {
  const kinds = source.endsWith(".apeiron")
    ? [[]]
    : [
        ["--allocator", "tlsf"],
        ["--allocator", "debug"],
      ];
  for (const extra of kinds) {
    const argv = (/** @type {string} */ out) => [
      "build",
      source,
      "--out",
      out,
      "--color",
      "never",
      ...extra,
    ];
    const ref = await built("native", argv(join(outs, "native")), join(outs, "native"));
    if (ref !== undefined && extra[1] !== "debug") timedFiles.push(source);
    for (const v of checked) {
      const got = await built(v, argv(join(outs, v)), join(outs, v));
      const r = bound1[v];
      if (r === undefined) continue;
      if (ref === undefined && got === undefined) r.refused += 1;
      else if (
        ref !== undefined &&
        got !== undefined &&
        Object.keys(ref).length === Object.keys(got).length &&
        Object.entries(ref).every(([f, b]) => got[f]?.equals(b))
      ) {
        r.same += 1;
      } else r.differ.push(`${source} ${extra.join(" ")}`.trim());
    }
  }
}

// B-4: install scripts, and the faults.
const scriptsOf = Object.fromEntries(
  Object.entries(packed).map(([dir, p]) => [
    dir,
    installHooks.filter(
      (h) => h in /** @type {Record<string, string>} */ (p.manifest.scripts ?? {}),
    ),
  ]),
);
/** @type {Record<string, string>} */
const faults = {};
{
  // An archive changed under the integrity the registry gave: pnpm refuses it.
  const p = packed["a/perasc-linux-x64"];
  if (p === undefined) throw new Error("a/perasc-linux-x64");
  const file = `a/perasc-linux-x64/-/perasc-linux-x64-0.5.0.tgz`;
  const good = files[file];
  if (good === undefined) throw new Error(file);
  const bad = Buffer.from(good);
  bad[bad.length - 9] = (bad[bad.length - 9] ?? 0) ^ 1;
  files[file] = bad;
  const dir = join(work, "fault-a");
  project(dir, "a");
  const r = await runAsync(dir, ["pnpm", "add", "-D", "perasc"], { fail: true });
  files[file] = good;
  faults.integrity =
    r.status !== 0 ? (/ERR_PNPM_\w+/.exec(r.out + r.err)?.[0] ?? "refused") : "accepted";
  // E: a byte of the archive, then of the index, changed; each refused.
  for (const [what, name] of /** @type {[string, string][]} */ ([
    ["archive", "release/perasc-0.5.0-linux-x64.gz"],
    ["index", "release/index.json"],
  ])) {
    const g = files[name];
    if (g === undefined) throw new Error(name);
    const changed = Buffer.from(g);
    changed[20] = (changed[20] ?? 0) ^ 1;
    files[name] = changed;
    const x = await runAsync(work, ["node", installer, "--dir", join(work, `fault-e-${what}`)], {
      fail: true,
    });
    files[name] = g;
    faults[`e-${what}`] =
      x.status !== 0 ? (/Error: (.+)/.exec(x.err)?.[1] ?? "refused") : "accepted";
  }
}

const bounds = {
  b1: bound1,
  sameBinary,
  installScripts: scriptsOf,
  dRefused: { status: d0.status, said: (d0.err || d0.out).trim().slice(0, 300) },
  faults,
};
const bound1Holds = checked.every((v) => (bound1[v]?.differ.length ?? 1) === 0);
const bound4Holds =
  ["a/perasc", "a/perasc-linux-x64", "b/perasc-wasm", "c/perasc"].every(
    (d) => (scriptsOf[d]?.length ?? 1) === 0,
  ) && Object.values(faults).every((f) => f !== "accepted");
console.log(JSON.stringify(bounds, null, 1));
if (!bound1Holds || !bound4Holds || !Object.values(sameBinary).every(Boolean)) {
  throw new Error("a bound fails, see above");
}

// 4. The series, each in a child of its own cgroup.
const list = join(work, "files.json");
writeFileSync(list, JSON.stringify(timedFiles));
/** @param {string} variant */
function series(variant) {
  const out = join(work, "series", variant);
  const node = process.execPath;
  const self = join(root, "scripts", "bench-npm.mjs");
  const call = [self, "--series", variant, entries[variant] ?? "", list, out];
  if (cg) {
    writeFileSync(join(cgCpu, "cpuacct.usage"), "0");
    writeFileSync(join(cgMem, "memory.max_usage_in_bytes"), "0");
  }
  const command = cg
    ? [
        "sh",
        "-c",
        `echo $$ > ${cgCpu}/cgroup.procs; echo $$ > ${cgMem}/cgroup.procs; exec "$@"`,
        "sh",
        node,
        ...call,
      ]
    : [node, ...call];
  const r = run(root, command);
  const { ms } = /** @type {{ ms: number }} */ (parse(r.out.trim().split("\n").at(-1) ?? "{}"));
  return cg
    ? {
        ms,
        cpu: Number(readFileSync(join(cgCpu, "cpuacct.usage"), "utf8")) / 1e6,
        peak: Number(readFileSync(join(cgMem, "memory.max_usage_in_bytes"), "utf8")),
      }
    : { ms, cpu: Number.NaN, peak: Number.NaN };
}
const versions = Object.keys(entries);
/** @type {Record<string, { ms: number[], cpu: number[], peak: number[] }>} */
const raw = Object.fromEntries(versions.map((v) => [v, { ms: [], cpu: [], peak: [] }]));
for (let round = 0; round < rounds; round++) {
  const order = versions.map((_, i) => versions[(i + round) % versions.length] ?? "native");
  console.log(`round ${String(round + 1)} of ${String(rounds)}: ${order.join(" ")}`);
  for (const v of order) {
    series(v);
    const t = series(v);
    raw[v]?.ms.push(t.ms);
    raw[v]?.cpu.push(t.cpu);
    raw[v]?.peak.push(t.peak);
  }
}
if (cg) {
  for (const g of [cgCpu, cgMem]) rmdirSync(g);
}
server.close();

// The figures.
const nativeMs = raw.native?.ms ?? [];
const figures = Object.fromEntries(
  versions.map((v) => {
    const r = raw[v] ?? { ms: [], cpu: [], peak: [] };
    return [
      v,
      {
        ms: median(r.ms),
        perFile: median(r.ms) / timedFiles.length,
        ratio: interval(ratios(r.ms, nativeMs)),
        cpu: median(r.cpu),
        peak: Math.max(...r.peak),
      },
    ];
  }),
);
const sizes = {
  binary: binary.length,
  wasm: statSync(wasm).size,
  archiveGz: archive.length,
  tarballs: Object.fromEntries(Object.entries(packed).map(([d, p]) => [d, statSync(p.tgz).size])),
};
const report = {
  machine,
  commit,
  rounds,
  files: timedFiles.length,
  bounds,
  installs,
  sizes,
  figures,
  raw,
};

const md = [
  "# Decision 0062, perasc through npm: results",
  "",
  `Machine: ${machine}; commit \`${commit}\`; ${String(rounds)} rounds of a series of ${String(timedFiles.length)} builds (every .peras with --allocator tlsf and every .apeiron that native perasc builds), the order turning, one series of warm-up each; CPU and peak of memory from a cgroup v1 each series runs in. Written by \`scripts/bench-npm.mjs\`.`,
  "",
  "## The bounds",
  "",
  `- B-1: ${checked.map((v) => `${v} ${String(bound1[v]?.same)} identical, ${String(bound1[v]?.refused)} refused by both`).join("; ")}; ${Object.entries(
    sameBinary,
  )
    .map(([v, s]) => `${v}'s binary ${s ? "is" : "is not"} native's`)
    .join(", ")}.`,
  `- B-4: install scripts ${Object.entries(scriptsOf)
    .map(([d, s]) => `${d}: ${s.length ? s.join(", ") : "none"}`)
    .join("; ")}. Faults: ${Object.entries(faults)
    .map(([f, s]) => `${f}: ${s}`)
    .join("; ")}. D without its build allowed: \`perasc --version\` exits ${String(d0.status)}.`,
  "",
  "## Installed from an empty folder",
  "",
  "| Option | Time (ms) | Downloaded | On disk | Commands |",
  "| ------ | --------: | ---------: | ------: | -------- |",
  ...Object.entries(installs).map(
    ([n, i]) =>
      `| ${n} | ${fmt(i.ms, 0)} | ${kib(i.downloaded)} | ${kib(i.disk)} | ${i.commands.map((c) => `\`${c}\``).join(", ")} |`,
  ),
  "",
  "## A build of every file",
  "",
  "| Option | Series (ms) | Per file (ms) | Ratio to native | 95 % | CPU (ms) | Peak memory |",
  "| ------ | ----------: | ------------: | --------------: | ---- | -------: | ----------: |",
  ...versions.map((v) => {
    const f = figures[v];
    if (f === undefined) return "";
    return `| ${v} | ${fmt(f.ms, 0)} | ${fmt(f.perFile, 2)} | ${fmt(f.ratio.median)} | ${fmt(f.ratio.lo)} to ${fmt(f.ratio.hi)} | ${fmt(f.cpu, 0)} | ${kib(f.peak)} |`;
  }),
  "",
];
if (check) {
  console.log(md.join("\n"));
  console.log("every bound holds");
} else {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "results.json"), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(join(outDir, "RESULTS.md"), md.join("\n"));
  console.log(`written to ${relative(root, outDir)}`);
}
