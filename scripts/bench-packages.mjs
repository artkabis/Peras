// Decision 0073, packages: its registered measure. The baseline p0 copies the
// packages' files into the project by hand; p1 takes them from npm
// (node_modules, a "peras" field in package.json), p2 from an index and
// archives of Peras's own (peras.toml, peras.lock, `perasc add`), p3 from a
// repository and a tag (the same files, git underneath). Every registry is
// local (bound B-3): a server of this script for p1, a folder for p2, bare
// repositories for p3. Run from the repository, perasc built for release:
//   1. The bounds, before any time: each option builds the project of
//      bench/packages/app into the bytes p0 gives (B-1), and its variant
//      with two versions of `geometry` into the bytes p0 gives for it; the
//      five faults each give their error (a package not installed, a name
//      not exported, a file not exposed, files whose hash differs, two
//      versions); `build --json` lists the packages' files and `perasc serve`
//      finds a name's declaration in its package.
//   2. The time of `perasc build`, each option against p0 and p0 against a
//      copy of itself (the A/A), the order turning round by round, one call
//      of warm-up each round; the ratio to p0 round by round, its median and
//      95 % interval by scripts/stats.mjs. As root on Linux, the time a core
//      is kept busy and the peak of memory of each build, from a cgroup
//      (v1, cpuacct.usage and memory.max_usage_in_bytes) each build runs in.
//   3. The time to be ready from an empty folder (install or resolve, then
//      build) and after a package's version changes, fewer rounds.
//   4. The bytes on disk of what each option installs, and the user's side:
//      commands typed, files written, the errors' messages.
// Usage: node scripts/bench-packages.mjs [--check] [--rounds N] [--out DIR]
//        --check: the bounds and one round, nothing written in the repository.
// Writes bench/packages/results.json and RESULTS.md, or into --out.
import { spawn, spawnSync } from "node:child_process";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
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
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

const root = join(import.meta.dirname, "..");
const bench = join(root, "bench", "packages");
const registry = join(bench, "registry");
const perasc = join(root, "target", "release", "perasc");
const args = process.argv.slice(2);
const check = args.includes("--check");
const flag = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const at = args.indexOf(name);
  return at >= 0 ? (args[at + 1] ?? fallback) : fallback;
};
const rounds = check ? 1 : Number(flag("--rounds", "21"));
const readyRounds = check ? 1 : Math.max(1, Math.round(rounds / 3));
const outDir = flag("--out", bench);
const work = join(root, "target", "bench-packages");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
if (!existsSync(perasc)) throw new Error("build perasc first: cargo build --release -p perasc");

/** The packages of the registry, by folder: name, version, its dependencies. */
const packages = readdirSync(registry).map((dir) => {
  /** @type {unknown} */
  const parsed = JSON.parse(readFileSync(join(registry, dir, "package.json"), "utf8"));
  const json =
    /** @type {{ name: string, version: string, dependencies?: Record<string, string> }} */ (
      parsed
    );
  return { dir, name: json.name, version: json.version, deps: json.dependencies ?? {} };
});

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
    timeout: 600_000,
    env: { ...process.env, ...o.env },
  });
  if (r.error) throw r.error;
  if (r.status !== 0 && !o.fail) {
    throw new Error(`${command.join(" ")} failed in ${cwd}:\n${r.stdout}\n${r.stderr}`);
  }
  return { status: r.status ?? 1, out: r.stdout, err: r.stderr };
}

/**
 * The same, without blocking this process, which serves p1's registry: a
 * program that does not start rejects with its error, one that fails with
 * its output unless `fail` is allowed.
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

/** The app's three files, copied into `dir`, their imports rewritten by `map`. */
function copyApp(/** @type {string} */ dir, /** @type {(t: string) => string} */ map = (t) => t) {
  mkdirSync(dir, { recursive: true });
  for (const f of ["main.peras", "layout.peras", "paint.peras"]) {
    writeFileSync(join(dir, f), map(readFileSync(join(bench, "app", f), "utf8")));
  }
}

// p0: the packages' files copied by hand, every bare import rewritten to a
// path below the importing file, as Peras asks today; `scene` moves to
// vendor/ itself, since a file cannot import `../`.
/** @param {string} dir @param {boolean} two */
function p0(dir, two) {
  copyApp(dir, (t) =>
    t
      .replace('from "geometry/shapes.peras"', 'from "./vendor/geometry/shapes.peras"')
      .replace(/from "geometry"/g, 'from "./vendor/geometry/index.peras"')
      .replace('from "palette"', 'from "./vendor/palette/index.peras"')
      .replace('from "scene"', 'from "./vendor/scene.peras"'),
  );
  const v = join(dir, "vendor");
  mkdirSync(join(v, "geometry"), { recursive: true });
  mkdirSync(join(v, "palette"), { recursive: true });
  for (const f of ["index.peras", "shapes.peras"]) {
    cpSync(join(registry, "geometry-2.0.0", "src", f), join(v, "geometry", f));
  }
  cpSync(join(registry, "palette-1.0.0", "src", "index.peras"), join(v, "palette", "index.peras"));
  const scene = readFileSync(
    join(registry, two ? "scene-1.0.0" : "scene-2.0.0", "src", "index.peras"),
    "utf8",
  );
  if (two) {
    mkdirSync(join(v, "geometry1"), { recursive: true });
    cpSync(
      join(registry, "geometry-1.0.0", "src", "index.peras"),
      join(v, "geometry1", "index.peras"),
    );
  }
  writeFileSync(
    join(v, "scene.peras"),
    scene.replace(
      'from "geometry"',
      two ? 'from "./geometry1/index.peras"' : 'from "./geometry/index.peras"',
    ),
  );
}

// p1's registry: each package packed by pnpm, served with its metadata
// dated 2026-12-01 so that minimumReleaseAge lets it in; nothing leaves
// this machine.
const p1reg = join(work, "p1-registry");
mkdirSync(p1reg, { recursive: true });
/** @type {Record<string, { versions: Record<string, unknown>, time: Record<string, string> }>} */
const packuments = {};
for (const p of packages) {
  const src = join(work, "p1-src", p.dir);
  mkdirSync(src, { recursive: true });
  cpSync(join(registry, p.dir, "src"), join(src, "src"), { recursive: true });
  cpSync(join(registry, p.dir, "package.json"), join(src, "package.json"));
  run(src, ["pnpm", "pack", "--pack-destination", p1reg]);
}
/** @type {import("node:http").Server} */
const server = createServer((req, res) => {
  const url = decodeURIComponent(req.url ?? "/").slice(1);
  const tarball = /\/-\/(.+\.tgz)$/.exec(url);
  if (tarball?.[1] !== undefined && existsSync(join(p1reg, tarball[1]))) {
    res.writeHead(200, { "content-type": "application/octet-stream" });
    res.end(readFileSync(join(p1reg, tarball[1])));
    return;
  }
  const doc = packuments[url];
  if (doc === undefined) {
    res.writeHead(404, { "content-type": "application/json" });
    res.end('{"error":"not found"}');
    return;
  }
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(doc));
});
await new Promise((done) => {
  server.listen(0, "127.0.0.1", () => {
    done(undefined);
  });
});
const address = server.address();
if (address === null || typeof address === "string") throw new Error("no port");
const npmUrl = `http://127.0.0.1:${String(address.port)}/`;
/** The packuments, from the archives as they are now (a fault rewrites one). */
function packument() {
  for (const p of packages) {
    const file = `${p.name}-${p.version}.tgz`;
    const bytes = readFileSync(join(p1reg, file));
    const doc = (packuments[p.name] ??= { versions: {}, time: {} });
    doc.versions[p.version] = {
      name: p.name,
      version: p.version,
      dependencies: p.deps,
      dist: {
        tarball: `${npmUrl}${p.name}/-/${file}`,
        integrity: `sha512-${createHash("sha512").update(bytes).digest("base64")}`,
        shasum: createHash("sha1").update(bytes).digest("hex"),
      },
    };
    doc.time[p.version] = "2026-12-01T00:00:00.000Z";
    doc.time.created = "2026-12-01T00:00:00.000Z";
    doc.time.modified = "2026-12-01T00:00:00.000Z";
  }
  for (const [name, doc] of Object.entries(packuments)) {
    const latest = Object.keys(doc.versions).sort(semver).at(-1) ?? "";
    Object.assign(doc, { name, "dist-tags": { latest } });
  }
}
/** @param {string} a @param {string} b */
function semver(a, b) {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  return (x[0] ?? 0) - (y[0] ?? 0) || (x[1] ?? 0) - (y[1] ?? 0) || (x[2] ?? 0) - (y[2] ?? 0);
}
packument();

/** The pnpm settings of a p1 project: its own workspace, this registry, its own store. */
function p1settings(/** @type {string} */ dir) {
  writeFileSync(join(dir, ".npmrc"), `registry=${npmUrl}\nstore-dir=${join(dir, ".store")}\n`);
  writeFileSync(join(dir, "pnpm-workspace.yaml"), "minimumReleaseAge: 1440\n");
  writeFileSync(join(dir, "package.json"), '{\n  "name": "app",\n  "private": true\n}\n');
}

// p2's registry: each package published by `perasc publish`.
const p2reg = join(work, "p2-registry");
const env2 = { PERAS_PROTO_PACKAGES: "p2", PERAS_REGISTRY: p2reg };
for (const p of packages.toSorted((a, b) => semver(a.version, b.version))) {
  const src = join(work, "p2-src", p.dir);
  mkdirSync(src, { recursive: true });
  cpSync(join(registry, p.dir, "src"), join(src, "src"), { recursive: true });
  cpSync(join(registry, p.dir, "peras.toml"), join(src, "peras.toml"));
  run(src, [perasc, "publish"], { env: env2 });
}

// p3's repositories: one a package, a commit and a tag a version.
const p3repos = join(work, "p3-repos");
const env3 = { PERAS_PROTO_PACKAGES: "p3" };
const git = [
  "git",
  "-c",
  "user.name=bench",
  "-c",
  "user.email=bench@localhost",
  "-c",
  "init.defaultBranch=main",
];
/** A p3 manifest: each range `^x.y.z` becomes the repository's tag `vx.y.z`. */
const toGit = (/** @type {string} */ toml) =>
  toml.replace(
    /^(\w+) = "\^([\d.]+)"$/gm,
    (_, n, v) => `${String(n)} = "git+file://${join(p3repos, String(n))}.git#v${String(v)}"`,
  );
for (const name of new Set(packages.map((p) => p.name))) {
  const src = join(work, "p3-src", name);
  mkdirSync(src, { recursive: true });
  run(src, [...git, "init", "-q"]);
  for (const p of packages
    .filter((q) => q.name === name)
    .toSorted((a, b) => semver(a.version, b.version))) {
    rmSync(join(src, "src"), { recursive: true, force: true });
    cpSync(join(registry, p.dir, "src"), join(src, "src"), { recursive: true });
    writeFileSync(
      join(src, "peras.toml"),
      toGit(readFileSync(join(registry, p.dir, "peras.toml"), "utf8")),
    );
    run(src, [...git, "add", "-A"]);
    run(src, [...git, "commit", "-q", "-m", `${name} ${p.version}`]);
    run(src, [...git, "tag", `v${p.version}`]);
  }
  run(work, [...git, "clone", "-q", "--bare", src, join(p3repos, `${name}.git`)]);
}
const repo = (/** @type {string} */ n, /** @type {string} */ v) =>
  `file://${join(p3repos, n)}.git#v${v}`;

/** What a user types in an empty folder for each option, then the build. */
const setups = {
  /** @param {string} dir @param {boolean} two */
  p1: async (dir, two) => {
    copyApp(dir);
    p1settings(dir);
    await runAsync(dir, [
      "pnpm",
      "add",
      "geometry",
      "palette@1.0.0",
      two ? "scene@^1.0.0" : "scene",
    ]);
  },
  /** @param {string} dir @param {boolean} two */
  p2: (dir, two) => {
    copyApp(dir);
    run(dir, [perasc, "add", "geometry", "palette@1.0.0", two ? "scene@^1.0.0" : "scene"], {
      env: env2,
    });
    return Promise.resolve();
  },
  /** @param {string} dir @param {boolean} two */
  p3: (dir, two) => {
    copyApp(dir);
    run(
      dir,
      [
        perasc,
        "add",
        repo("geometry", "2.0.0"),
        repo("palette", "1.0.0"),
        repo("scene", two ? "1.0.0" : "2.0.0"),
      ],
      {
        env: env3,
      },
    );
    return Promise.resolve();
  },
};
/** @type {Record<string, Record<string, string>>} */
const envs = { p0: {}, p1: { PERAS_PROTO_PACKAGES: "p1" }, p2: env2, p3: env3 };
/** What the user types, as written for each option's measure (criterion 4). */
const typed = {
  p0: ["copy 5 files of 3 packages into vendor/", "edit the 5 imports that name them"],
  p1: ["pnpm add geometry palette@1.0.0 scene"],
  p2: ["perasc add geometry palette@1.0.0 scene"],
  p3: [`perasc add <geometry's repository>#v2.0.0 <palette's>#v1.0.0 <scene's>#v2.0.0`],
};

/** Builds `main.peras` in `dir` under the option, its module's bytes. */
function build(/** @type {string} */ dir, /** @type {string} */ option) {
  run(dir, [perasc, "build", "main.peras"], { env: envs[option] });
  return readFileSync(join(dir, "dist", "main.wasm"));
}

// 1. The bounds.
const dirs = /** @type {Record<string, string>} */ ({});
const report = /** @type {Record<string, unknown>} */ ({});
p0((dirs.p0 = join(work, "p0")), false);
p0((dirs.aa = join(work, "p0-aa")), false);
p0((dirs.p0two = join(work, "p0-two")), true);
const reference = build(dirs.p0, "p0");
const referenceTwo = build(dirs.p0two, "p0");
for (const option of ["p1", "p2", "p3"]) {
  const setup = setups[/** @type {"p1" | "p2" | "p3"} */ (option)];
  await setup((dirs[option] = join(work, option)), false);
  await setup((dirs[`${option}two`] = join(work, `${option}-two`)), true);
  const same = Buffer.compare(build(dirs[option], option), reference) === 0;
  const sameTwo = Buffer.compare(build(dirs[`${option}two`], option), referenceTwo) === 0;
  if (!same || !sameTwo)
    throw new Error(
      `${option}: the module differs from p0's (B-1), one version ${String(same)}, two ${String(sameTwo)}`,
    );
  report[option] = {
    b1: true,
    faults: faults(option, dirs[option]),
    tools: tools(option, dirs[option]),
  };
  /** @type {{ faults: Record<string, string> }} */ (report[option]).faults.two =
    "builds: geometry 1.0.0 for scene and 2.0.0 for the project, compiled side by side as two types, the module p0 gives with both copied";
}
report.p0 = { faults: faults("p0", dirs.p0) };
/** @type {{ faults: Record<string, string> }} */ (report.p0).faults.two =
  "builds once scene's copy imports geometry 1.0.0 from its own folder, by hand";
for (const option of ["p1", "p2", "p3"]) {
  const r = /** @type {{ faults: Record<string, string> }} */ (report[option]);
  r.faults.hash = await hashFault(option);
}

/**
 * The faults a build meets, each one's first lines: a package not installed,
 * a name not exported, a file not exposed.
 * @param {string} option @param {string} dir
 */
function faults(option, dir) {
  const cases =
    option === "p0"
      ? {
          missing: 'import { hush } from "./vendor/noise/index.peras";',
          name: 'import { Vec3 } from "./vendor/geometry/index.peras";',
        }
      : {
          missing: 'import { hush } from "noise";',
          name: 'import { Vec3 } from "geometry";',
          exposed: 'import { Vec2 } from "geometry/index.peras";',
        };
  /** @type {Record<string, string>} */
  const out = {};
  for (const [kind, line] of Object.entries(cases)) {
    writeFileSync(join(dir, "fault.peras"), `${line}\n\nexport fn f(): i32 {\n  return 1;\n}\n`);
    const r = run(dir, [perasc, "build", "fault.peras", "--color", "never"], {
      env: envs[option],
      fail: true,
    });
    if (r.status === 0) throw new Error(`${option}: the fault ${kind} builds`);
    if (!r.err.includes("E0244") && !r.err.includes("error"))
      throw new Error(`${option}: ${kind} gives ${r.err}`);
    out[kind] = r.err
      .split("\n")
      .filter((l) => l.startsWith("error") || l.includes("= fix"))
      .join("\n");
  }
  if (option === "p0") out.exposed = "no such fault: every file copied can be imported";
  rmSync(join(dir, "fault.peras"));
  rmSync(join(dir, "dist", "fault.wasm"), { force: true });
  return out;
}

/** Files of a package whose hash differs from the lock's: each option must refuse them. */
async function hashFault(/** @type {string} */ option) {
  const dir = join(work, `${option}-hash`);
  if (option === "p1") {
    await setups.p1(dir, false);
    // The archive of palette changes in the registry, its metadata with it,
    // as a registry that serves other files would: the lock still holds the
    // first archive's integrity.
    const tgz = join(p1reg, "palette-1.0.0.tgz");
    const kept = readFileSync(tgz);
    const src = join(work, "p1-src", "palette-1.0.0");
    writeFileSync(
      join(src, "src", "index.peras"),
      `${readFileSync(join(src, "src", "index.peras"), "utf8")}\n// changed\n`,
    );
    run(src, ["pnpm", "pack", "--pack-destination", p1reg]);
    packument();
    rmSync(join(dir, "node_modules"), { recursive: true, force: true });
    rmSync(join(dir, ".store"), { recursive: true, force: true });
    const r = await runAsync(
      dir,
      ["pnpm", "install", "--frozen-lockfile", "--fetch-retries", "0"],
      {
        fail: true,
      },
    );
    writeFileSync(tgz, kept);
    cpSync(join(registry, "palette-1.0.0", "src", "index.peras"), join(src, "src", "index.peras"));
    packument();
    if (r.status === 0) throw new Error("p1: a changed archive installs");
    return `${r.out}\n${r.err}`
      .split("\n")
      .filter((l) => /ERR|integrity|checksum/i.test(l))
      .slice(0, 3)
      .join("\n");
  }
  const env = option === "p2" ? env2 : env3;
  await setups[/** @type {"p2" | "p3"} */ (option)](dir, false);
  let restore = () => undefined;
  if (option === "p2") {
    // The registry serves other files under the same version, its index
    // agreeing: only the lock can tell.
    const index = join(p2reg, "index", "palette");
    const archive = join(p2reg, "archives", "palette-1.0.0.tar");
    const [keptIndex, keptArchive] = [readFileSync(index), readFileSync(archive)];
    const src = join(work, "p2-src", "palette-1.0.0");
    const tmp = join(work, "p2-fault");
    mkdirSync(join(tmp, "index"), { recursive: true });
    cpSync(join(src), join(tmp, "src-palette"), { recursive: true });
    const file = join(tmp, "src-palette", "src", "index.peras");
    writeFileSync(file, `${readFileSync(file, "utf8")}\n// changed\n`);
    run(join(tmp, "src-palette"), [perasc, "publish"], { env: { ...env2, PERAS_REGISTRY: tmp } });
    const line = readFileSync(join(tmp, "index", "palette"), "utf8");
    writeFileSync(index, keptIndex.toString().replace(/\{[^\n]*"vers":"1\.0\.0"[^\n]*\}\n/, line));
    cpSync(join(tmp, "archives", "palette-1.0.0.tar"), archive);
    restore = () => {
      writeFileSync(index, keptIndex);
      writeFileSync(archive, keptArchive);
    };
  } else {
    // The tag moves to other files, as a force push would move it.
    const src = join(work, "p3-src", "palette");
    run(src, [...git, "checkout", "-q", "v1.0.0"]);
    writeFileSync(
      join(src, "src", "index.peras"),
      `${readFileSync(join(src, "src", "index.peras"), "utf8")}\n// changed\n`,
    );
    run(src, [...git, "commit", "-q", "-am", "changed"]);
    run(src, [...git, "tag", "-f", "v1.0.0"]);
    run(src, [...git, "push", "-q", "-f", join(p3repos, "palette.git"), "v1.0.0"]);
  }
  rmSync(join(dir, ".peras"), { recursive: true, force: true });
  const r = run(dir, [perasc, "resolve"], { env, fail: true });
  restore();
  if (r.status === 0) throw new Error(`${option}: changed files resolve`);
  return r.err.trim();
}

/** `build --json` lists the packages' files; `serve` finds `Vec2` in its package. */
function tools(/** @type {string} */ option, /** @type {string} */ dir) {
  const json = run(dir, [perasc, "build", "main.peras", "--json"], { env: envs[option] }).out;
  /** @type {unknown} */
  const parsed = JSON.parse(json);
  const files = /** @type {{ inputs: string[] }} */ (parsed).inputs;
  const listed = files.some((f) => f.includes("geometry") && f.endsWith("index.peras"));
  const request = `${JSON.stringify({ id: 1, method: "query", file: join(dir, "main.peras"), kind: "definition", at: "3:10" })}\n{"id":2,"method":"exit"}\n`;
  const r = spawnSync(perasc, ["serve"], {
    input: request,
    encoding: "utf8",
    env: { ...process.env, ...envs[option] },
  });
  if (r.error) throw r.error;
  /** @type {unknown} */
  const reply = JSON.parse(r.stdout.split("\n")[0] ?? "{}");
  const answer = /** @type {{ result?: { file?: string } }} */ (reply);
  const found = answer.result?.file ?? "";
  if (!listed || !found.includes("geometry")) {
    throw new Error(`${option}: build --json lists ${files.join(", ")}; serve answers ${r.stdout}`);
  }
  return { buildJson: files.length, definition: found.slice(dir.length + 1) };
}

// 2. The time of a build, its CPU and its peak of memory.
const cg =
  process.getuid?.() === 0 &&
  existsSync("/sys/fs/cgroup/cpuacct") &&
  existsSync("/sys/fs/cgroup/memory");
const cgCpu = "/sys/fs/cgroup/cpuacct/peras-bench-packages";
const cgMem = "/sys/fs/cgroup/memory/peras-bench-packages";
if (cg) {
  mkdirSync(cgCpu, { recursive: true });
  mkdirSync(cgMem, { recursive: true });
}
/** One build, timed; in a cgroup when it can. @param {string} option @param {string} dir */
function timed(option, dir) {
  if (cg) {
    writeFileSync(join(cgCpu, "cpuacct.usage"), "0");
    writeFileSync(join(cgMem, "memory.max_usage_in_bytes"), "0");
  }
  const t0 = performance.now();
  const command = cg
    ? [
        "sh",
        "-c",
        `echo $$ > ${cgCpu}/cgroup.procs; echo $$ > ${cgMem}/cgroup.procs; exec "${perasc}" build main.peras`,
      ]
    : [perasc, "build", "main.peras"];
  run(dir, command, { env: envs[option] });
  const ms = performance.now() - t0;
  return cg
    ? {
        ms,
        cpu: Number(readFileSync(join(cgCpu, "cpuacct.usage"), "utf8")) / 1e6,
        peak: Number(readFileSync(join(cgMem, "memory.max_usage_in_bytes"), "utf8")),
      }
    : { ms, cpu: Number.NaN, peak: Number.NaN };
}
const versions = ["p0", "aa", "p1", "p2", "p3"];
const optionOf = (/** @type {string} */ v) => (v === "aa" ? "p0" : v);
/** @type {Record<string, { ms: number[], cpu: number[], peak: number[] }>} */
const raw = Object.fromEntries(versions.map((v) => [v, { ms: [], cpu: [], peak: [] }]));
for (let round = 0; round < rounds; round++) {
  const order = versions.map((_, i) => versions[(i + round) % versions.length] ?? "p0");
  for (const v of order) {
    timed(optionOf(v), dirs[v] ?? "");
    const t = timed(optionOf(v), dirs[v] ?? "");
    raw[v]?.ms.push(t.ms);
    raw[v]?.cpu.push(t.cpu);
    raw[v]?.peak.push(t.peak);
  }
}
if (cg) {
  for (const g of [cgCpu, cgMem]) rmdirSync(g);
}

// 3. Ready from an empty folder, and after a version changes (palette
// 1.0.0 to 1.1.0).
/** @type {Record<string, { ready: number[], bump: number[] }>} */
const ready = {
  p1: { ready: [], bump: [] },
  p2: { ready: [], bump: [] },
  p3: { ready: [], bump: [] },
};
for (let round = 0; round < readyRounds; round++) {
  for (const option of ["p1", "p2", "p3"]) {
    const dir = join(work, `${option}-ready`);
    rmSync(dir, { recursive: true, force: true });
    const t0 = performance.now();
    await setups[/** @type {"p1" | "p2" | "p3"} */ (option)](dir, false);
    build(dir, option);
    ready[option]?.ready.push(performance.now() - t0);
    const t1 = performance.now();
    if (option === "p1") {
      await runAsync(dir, ["pnpm", "add", "palette@1.1.0"]);
    } else if (option === "p2") {
      run(dir, [perasc, "add", "palette@1.1.0"], { env: env2 });
    } else {
      run(dir, [perasc, "add", repo("palette", "1.1.0")], { env: env3 });
    }
    build(dir, option);
    ready[option]?.bump.push(performance.now() - t1);
  }
}
server.close();

// 4. Bytes on disk, and what was written.
/** @param {string} path @returns {number} */
function bytes(path) {
  if (!existsSync(path)) return 0;
  const s = statSync(path);
  if (!s.isDirectory()) return s.size;
  return readdirSync(path).reduce((sum, f) => sum + bytes(join(path, f)), 0);
}
const disk = {
  p0: bytes(join(dirs.p0, "vendor")),
  p1: bytes(join(dirs.p1 ?? "", "node_modules")) + bytes(join(dirs.p1 ?? "", ".store")),
  p2: bytes(join(dirs.p2 ?? "", ".peras")),
  p3: bytes(join(dirs.p3 ?? "", ".peras")),
};
const written = {
  p0: ["the 5 files copied", "5 imports edited"],
  p1: [
    "package.json, written by pnpm",
    "pnpm-lock.yaml, written by pnpm",
    'a package\'s package.json: "peras"',
  ],
  p2: [
    "peras.toml, written by perasc add",
    "peras.lock, written by perasc",
    "a package's peras.toml: [exports]",
  ],
  p3: [
    "peras.toml, written by perasc add",
    "peras.lock, written by perasc",
    "a package's peras.toml: [exports], a tag a version",
  ],
};

const reference0 = raw.p0?.ms ?? [];
const times = versions.map((v) => ({
  version: v,
  ms: median(raw[v]?.ms ?? []),
  ratio: bootstrapMedian(ratios(raw[v]?.ms ?? [], reference0)),
  cpu: median(raw[v]?.cpu ?? []),
  cpuRatio: cg ? bootstrapMedian(ratios(raw[v]?.cpu ?? [], raw.p0?.cpu ?? [])) : null,
  peak: median(raw[v]?.peak ?? []),
}));
const machine = `${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores; Node ${process.version}; pnpm ${run(root, ["pnpm", "--version"]).out.trim()}; ${run(root, ["git", "--version"]).out.trim()}`;
const commit = run(root, ["git", "rev-parse", "--short", "HEAD"]).out.trim();

const lines = [
  "# Decision 0073, packages: results",
  "",
  `Machine: ${machine}; commit \`${commit}\`; ${String(rounds)} rounds of builds, the order turning, one call of warm-up each; ${String(readyRounds)} rounds of readiness. CPU and memory from a cgroup v1 each build runs in${cg ? "" : " (not available: not measured)"}. Written by \`scripts/bench-packages.mjs\`.`,
  "",
  "## The bounds",
  "",
  "Each option builds the project, and its variant with two versions of `geometry`, into the bytes p0 gives (B-1); the faults below were each refused.",
  "",
  "## A build",
  "",
  "| Version | ms | Ratio to p0 (95 %) | CPU ms | CPU ratio to p0 (95 %) | Peak of memory |",
  "| ------- | -: | ------------------ | -----: | ---------------------- | -------------: |",
  ...times.map(
    (t) =>
      `| ${t.version === "aa" ? "p0 again (A/A)" : t.version} | ${t.ms.toFixed(2)} | ${t.ratio.median.toFixed(3)} (${t.ratio.low.toFixed(3)} to ${t.ratio.high.toFixed(3)}) | ${t.cpu.toFixed(2)} | ${t.cpuRatio ? `${t.cpuRatio.median.toFixed(3)} (${t.cpuRatio.low.toFixed(3)} to ${t.cpuRatio.high.toFixed(3)})` : "not measured"} | ${Number.isNaN(t.peak) ? "not measured" : `${(t.peak / 1024).toFixed(0)} KiB`} |`,
  ),
  "",
  "## Ready",
  "",
  "| Option | From an empty folder, ms | After palette 1.0.0 → 1.1.0, ms | On disk, bytes |",
  "| ------ | -----------------------: | ------------------------------: | -------------: |",
  `| p0 | by hand: ${typed.p0.join(", ")} | by hand | ${String(disk.p0)} |`,
  ...["p1", "p2", "p3"].map(
    (o) =>
      `| ${o} | ${median(ready[o]?.ready ?? []).toFixed(0)} | ${median(ready[o]?.bump ?? []).toFixed(0)} | ${String(disk[/** @type {"p1"} */ (o)])} |`,
  ),
  "",
  "## What the user writes and reads",
  "",
  ...["p0", "p1", "p2", "p3"].flatMap((o) => {
    const r = /** @type {{ faults: Record<string, string>, tools?: unknown }} */ (report[o]);
    return [
      `### ${o}`,
      "",
      `Typed: ${typed[/** @type {"p0"} */ (o)].map((t) => `\`${t}\``).join(", ")}. Written: ${written[/** @type {"p0"} */ (o)].join("; ")}.`,
      "",
      ...Object.entries(r.faults).flatMap(([k, v]) => [
        `- ${k}:`,
        "",
        "  ```text",
        ...v.split("\n").map((l) => `  ${l}`),
        "  ```",
        "",
      ]),
      ...(r.tools ? [`Tools: ${JSON.stringify(r.tools)}.`, ""] : []),
    ];
  }),
];
if (check) {
  console.log(lines.join("\n"));
  console.log("bench-packages: every bound holds");
} else {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "RESULTS.md"), `${lines.join("\n")}\n`);
  writeFileSync(
    join(outDir, "results.json"),
    `${JSON.stringify({ machine, commit, rounds, readyRounds, cgroup: cg, raw, ready, disk, report }, null, 2)}\n`,
  );
  console.log(lines.join("\n"));
}
