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
// Usage: node scripts/bench-npm.mjs [--check] [--rounds N] [--out DIR]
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

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--check") continue;
  if ((args[i] === "--rounds" || args[i] === "--out") && i + 1 < args.length) {
    i++;
    continue;
  }
  throw new Error(`unknown argument ${String(args[i])}; usage: [--check] [--rounds N] [--out DIR]`);
}
const check = args.includes("--check");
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
/** @param {number[]} xs */
const interval = (xs) => {
  if (rounds < 3) return { median: median(xs), lo: Number.NaN, hi: Number.NaN };
  const b = bootstrapMedian(xs);
  return { median: b.median, lo: b.low, hi: b.high };
};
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
const machine = `${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores; Node ${process.version}; pnpm ${run(root, ["pnpm", "--version"]).out.trim()}`;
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

const fmt = (/** @type {number} */ x, d = 3) => (Number.isNaN(x) ? "–" : x.toFixed(d));
const kib = (/** @type {number} */ b) => `${(b / 1024).toFixed(0)} KiB`;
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
