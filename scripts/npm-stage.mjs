// Decision 0062: stages the packages Peras puts on npm, each in a folder of
// its own, complete, as `npm pack` takes it. The manifests of the repository
// stay `private`, so that nothing is published from them by mistake; what is
// published is written here from them, and checked: its own fields, those npm
// and provenance ask (the repository, a licence, a README), the licences'
// texts, and nothing else.
//
// Usage: node scripts/npm-stage.mjs --system linux-x64 --binary PATH --out DIR
//          DIR: the package of one system's native perasc, @peras-lang/perasc-<system>
//        node scripts/npm-stage.mjs --packages --out DIR
//          DIR/<name>: perasc, its plugins, create-peras and the libraries
//          with --pack TARBALLS, either also packs what it stages there
//        node scripts/npm-stage.mjs --check
//          stages everything in a temporary folder, a stand-in for each
//          binary, packs it with npm and checks what the archives hold
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, posix, relative, resolve, sep } from "node:path";
import { thirdParty } from "./third-party.mjs";

const root = join(import.meta.dirname, "..");
const github = "https://github.com/artkabis/Peras";

/**
 * @typedef {{ name: string, version: string, description: string, license: string,
 *   keywords?: string[], bin?: Record<string, string>, exports?: Record<string, unknown>,
 *   peras?: string, apeiron?: string, files?: string[],
 *   dependencies?: Record<string, string>,
 *   peerDependencies?: Record<string, string>, optionalDependencies?: Record<string, string>,
 *   publishConfig?: { exports?: Record<string, unknown> } } & Record<string, unknown>} Manifest
 */

/** The systems a native perasc is built for, and the Rust target of each. */
export const systems = {
  "linux-x64": "x86_64-unknown-linux-gnu",
  "linux-arm64": "aarch64-unknown-linux-gnu",
  "darwin-x64": "x86_64-apple-darwin",
  "darwin-arm64": "aarch64-apple-darwin",
  "win32-x64": "x86_64-pc-windows-msvc",
};
/** @typedef {keyof typeof systems} System */
/** @param {string} name @returns {name is System} */
const isSystem = (name) => name in systems;

/**
 * The other packages, in the order they are published: each after those it
 * names, so that none is online before what it installs.
 */
export const folders = [
  "npm/perasc",
  "packages/vite-plugin-peras",
  "packages/vitest-peras",
  "packages/dates-peras",
  "packages/framebuffer-peras",
  "packages/random-peras",
  "packages/create-peras",
  // Last, for no other needs it: npm may find its name too close to another's.
  "npm/peras",
];

/** What a published manifest keeps of the repository's. */
const kept = [
  ...["name", "version", "description", "keywords", "license", "type", "bin", "exports"],
  ...["peras", "apeiron", "files"],
  ...["dependencies", "peerDependencies", "optionalDependencies"],
];
/** What stays in the repository, or is written again below. */
const dropped = [
  ...["private", "scripts", "devDependencies", "publishConfig", "homepage", "repository"],
];

/** @param {string} path @returns {Manifest} */
function manifestAt(path) {
  const parsed = /** @type {unknown} */ (JSON.parse(readFileSync(path, "utf8")));
  return /** @type {Manifest} */ (parsed);
}

const compiler = manifestAt(join(root, "npm", "perasc", "package.json"));
/** The version every package carries: the compiler's (`scripts/check-version.mjs`). */
export const { version } = compiler;

/** The package of a system's binary, as `perasc` asks for it. @param {string} system */
export function binaryPackage(system) {
  const name = Object.keys(compiler.optionalDependencies ?? {}).find((n) =>
    n.endsWith(`/perasc-${system}`),
  );
  if (name === undefined) throw new Error(`npm/perasc asks for no binary of ${system}`);
  return name;
}

/** The fields every package shares. @param {string} folder */
const shared = (folder) => ({
  homepage: "https://artkabis.github.io/Peras/",
  bugs: { url: `${github}/issues` },
  // The form npm itself writes; provenance compares it with the repository.
  repository: { type: "git", url: `git+${github}.git`, directory: folder },
  publishConfig: { access: "public" },
});

/** What Vite 8 and Vitest ask, and what `scripts/npm-trial.mjs` runs on. */
const engines = { node: ">=22.12.0" };

/**
 * A README as npm shows it: without the lines that say the package is not
 * published yet, its links to the repository made whole.
 * @param {string} text @param {string} folder
 */
export function readmeForNpm(text, folder) {
  return text
    .replace(/<!-- not published -->[\s\S]*?<!-- \/not published -->\n*/g, "")
    .replace(/\]\((?!https?:|#|mailto:)([^)\s]+)\)/g, (_, link) => {
      const path = posix.normalize(posix.join(folder, String(link)));
      const [file = path] = path.split("#");
      if (path.startsWith("..") || !existsSync(join(root, file))) {
        throw new Error(
          `${folder}/README.md links ${String(link)}, which is not in the repository`,
        );
      }
      return `](${github}/blob/main/${path})`;
    });
}

/** The files under a folder, relative to it, with `/`. @param {string} dir @returns {string[]} */
function filesUnder(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort();
}

/** Named in `files`: npm takes a `LICENSE` by itself, not these. */
const licences = ["LICENSE-MIT", "LICENSE-APACHE"];
/** @param {string} out */
function copyLicences(out) {
  for (const file of licences) copyFileSync(join(root, file), join(out, file));
}

/** @param {string} out @param {Record<string, unknown>} manifest */
function writeManifest(out, manifest) {
  writeFileSync(join(out, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
}

/**
 * Stages the native perasc of one system in `out`.
 * @param {System} system @param {string} binary @param {string} out
 */
export function stageBinary(system, binary, out) {
  const [os, cpu] = system.split("-");
  const file = os === "win32" ? "perasc.exe" : "perasc";
  const name = binaryPackage(system);
  mkdirSync(out, { recursive: true });
  copyFileSync(binary, join(out, file));
  chmodSync(join(out, file), 0o755);
  copyLicences(out);
  writeFileSync(join(out, "THIRD-PARTY-LICENSES.txt"), thirdParty(systems[system]));
  writeFileSync(
    join(out, "README.md"),
    [
      `# ${name}`,
      "",
      `The native binary of [\`perasc\`](https://www.npmjs.com/package/perasc), the compiler of [Peras](${github}), for ${system}. Install \`perasc\`, not this package: npm then takes the binary of your system.`,
      "",
      "```sh",
      "npm install --save-dev perasc",
      "```",
      "",
      "The licences of the code it holds are in `THIRD-PARTY-LICENSES.txt`.",
      "",
    ].join("\n"),
  );
  writeManifest(out, {
    name,
    version,
    description: `The native Peras compiler for ${system}, installed by the package perasc.`,
    keywords: compiler.keywords,
    license: compiler.license,
    os: [os],
    cpu: [cpu],
    // The binaries of Linux are linked to glibc: an install on musl skips them.
    ...(os === "linux" && { libc: ["glibc"] }),
    files: [file, "THIRD-PARTY-LICENSES.txt", ...licences],
    ...shared("npm/perasc"),
  });
  checkStaged(out);
}

/** Stages the package of one folder of the repository. @param {string} folder @param {string} out */
export function stagePackage(folder, out) {
  const from = join(root, folder);
  const source = manifestAt(join(from, "package.json"));
  const unknown = Object.keys(source).filter((k) => !kept.includes(k) && !dropped.includes(k));
  if (unknown.length > 0) {
    throw new Error(`${folder}/package.json: publish ${unknown.join(", ")} or not? Say it here`);
  }
  if (source.private !== true) {
    throw new Error(`${folder}/package.json is not private: only what is staged is published`);
  }
  if (source.scripts !== undefined) {
    // Its `build` writes what it publishes, dist/.
    const built = spawnSync("pnpm", ["--dir", from, "run", "build"], {
      encoding: "utf8",
      shell: process.platform === "win32",
    });
    if (built.error) throw built.error;
    if (built.status !== 0) throw new Error(`${folder} did not build:\n${built.stdout}`);
  }
  mkdirSync(out, { recursive: true });
  for (const file of source.files ?? []) {
    // The declarations written beside a source belong to a checkout.
    cpSync(join(from, file), join(out, file), {
      recursive: true,
      filter: (path) => !/\.d\.(peras|apeiron)\.ts$/.test(path),
    });
  }
  copyLicences(out);
  writeFileSync(
    join(out, "README.md"),
    readmeForNpm(readFileSync(join(from, "README.md"), "utf8"), folder),
  );
  writeManifest(out, {
    ...Object.fromEntries(kept.flatMap((k) => (k in source ? [[k, source[k]]] : []))),
    ...(source.publishConfig?.exports && { exports: source.publishConfig.exports }),
    files: [...(source.files ?? []), ...licences],
    engines,
    ...shared(folder),
  });
  checkStaged(out);
}

/** The files a manifest names. @param {unknown} value @returns {string[]} */
function named(value) {
  if (typeof value === "string") return [value];
  if (typeof value !== "object" || value === null) return [];
  return Object.values(value).flatMap(named);
}

/** Fails on a staged package that is not ready to be public. @param {string} out */
export function checkStaged(out) {
  const manifest = manifestAt(join(out, "package.json"));
  /** @type {string[]} */
  const problems = [];
  if (manifest.version !== version) problems.push(`version ${manifest.version}, not ${version}`);
  for (const key of ["description", "license", "homepage", "bugs", "repository"]) {
    if (!(key in manifest)) problems.push(`no ${key}`);
  }
  if (!Array.isArray(manifest.keywords) || manifest.keywords.length === 0) {
    problems.push("no keywords");
  }
  for (const key of ["private", "scripts", "devDependencies"]) {
    if (key in manifest) problems.push(`has ${key}`);
  }
  // Nothing of anyone else is installed with a package of Peras.
  for (const [name, spec] of Object.entries(manifest.dependencies ?? {})) {
    if (!folders.some((f) => posix.basename(f) === name) || spec !== version) {
      problems.push(`depends on ${name} ${spec}`);
    }
  }
  for (const spec of named([manifest.peerDependencies, manifest.optionalDependencies])) {
    if (/^(workspace|link|file|git|https?):/.test(spec)) problems.push(`depends on ${spec}`);
  }
  for (const [key, value] of Object.entries({
    bin: manifest.bin,
    exports: manifest.exports,
    peras: manifest.peras,
    apeiron: manifest.apeiron,
    files: manifest.files,
  })) {
    for (const file of named(value)) {
      if (!existsSync(join(out, file))) problems.push(`${key} names ${file}, which is not there`);
    }
  }
  for (const file of ["README.md", ...licences]) {
    if (!existsSync(join(out, file))) problems.push(`no ${file}`);
  }
  const readme = readFileSync(join(out, "README.md"), "utf8");
  if (/not published/i.test(readme)) problems.push("its README says it is not published");
  if (/\]\((?!https?:|#|mailto:)/.test(readme)) problems.push("its README has a relative link");
  if (problems.length > 0) throw new Error(`${manifest.name}: ${problems.join("; ")}`);
}

/**
 * Packs a staged package with npm and checks that the archive holds the files
 * staged, no fewer: npm leaves some names out by itself, `.gitignore` among
 * them. Gives the archive's path.
 * @param {string} from @param {string} into
 */
export function pack(from, into) {
  mkdirSync(into, { recursive: true });
  const r = spawnSync("npm", ["pack", "--json", "--pack-destination", resolve(into)], {
    cwd: from,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`npm pack failed in ${from}:\n${r.stderr}`);
  const parsed = /** @type {unknown} */ (JSON.parse(r.stdout));
  // npm 11 gives a list, npm 12 an object by name.
  const listed = /** @type {Record<string, { filename: string, files: { path: string }[] }>} */ (
    parsed
  );
  const [packed] = Object.values(listed);
  if (packed === undefined) throw new Error(`npm pack gave nothing for ${from}`);
  const there = filesUnder(from);
  const inside = new Set(packed.files.map((f) => f.path));
  const lost = there.filter((f) => !inside.has(f));
  if (lost.length > 0) throw new Error(`npm left ${lost.join(", ")} out of ${packed.filename}`);
  return join(into, packed.filename);
}

/**
 * Stages every package under `out` and gives their folders in the order they
 * are published. A system with no binary in `binaries` gets a stand-in.
 * @param {string} out @param {Partial<Record<System, string>>} binaries
 */
export function stageAll(out, binaries) {
  const standIn = join(out, "stand-in");
  mkdirSync(out, { recursive: true });
  writeFileSync(standIn, "This is not perasc: a stand-in for the trial of the packages.\n");
  const staged = Object.keys(systems)
    .filter(isSystem)
    .map((system) => {
      const folder = join(out, `perasc-${system}`);
      stageBinary(system, binaries[system] ?? standIn, folder);
      return folder;
    });
  for (const from of folders) {
    const folder = join(out, posix.basename(from));
    stagePackage(from, folder);
    staged.push(folder);
  }
  rmSync(standIn);
  return staged;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === import.meta.filename) {
  const usage =
    "usage: --system SYSTEM --binary PATH --out DIR [--pack DIR], " +
    "or --packages --out DIR [--pack DIR], or --check";
  /** @type {Record<string, string>} */
  const given = {};
  const args = process.argv.slice(2);
  while (args.length > 0) {
    const name = args.shift() ?? "";
    const alone = name === "--packages" || name === "--check";
    const value = alone ? "yes" : args.shift();
    if (!/^--(system|binary|out|pack|packages|check)$/.test(name) || !value) {
      throw new Error(`${name}? ${usage}`);
    }
    given[name.slice(2)] = value;
  }
  const { system, binary, out } = given;
  /** Says what is staged, and packs it when asked. @param {string} folder @param {string} name */
  const done = (folder, name) => {
    const archive = given.pack === undefined ? "" : `, packed as ${pack(folder, given.pack)}`;
    console.log(`staged ${name}@${version} in ${folder}${archive}`);
  };
  if (given.check !== undefined) {
    const work = mkdtempSync(join(tmpdir(), "peras-stage-"));
    try {
      for (const folder of stageAll(join(work, "staged"), {})) {
        const archive = pack(folder, join(work, "tarballs"));
        console.log(`ok  ${relative(join(work, "tarballs"), archive)}`);
      }
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  } else if (out !== undefined && given.packages !== undefined) {
    for (const from of folders) {
      const name = posix.basename(from);
      stagePackage(from, join(out, name));
      done(join(out, name), name);
    }
  } else if (out !== undefined && system !== undefined && binary !== undefined) {
    if (!isSystem(system)) {
      throw new Error(
        `no package for ${system}; the systems are ${Object.keys(systems).join(", ")}`,
      );
    }
    stageBinary(system, binary, out);
    done(out, binaryPackage(system));
  } else {
    throw new Error(usage);
  }
}
