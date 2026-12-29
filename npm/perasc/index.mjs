// The package `perasc` (decision 0062, option A): the path of the native
// compiler of this system, from the package of its system and processor
// that the package manager installed beside this one. Nothing runs at
// install; a tool calls the binary by its path, never through the command
// `perasc` of `node_modules/.bin`, which starts Node in front of it.
import { createRequire } from "node:module";
import process from "node:process";

const require = createRequire(import.meta.url);
const manifest = /** @type {unknown} */ (require("./package.json"));
const { optionalDependencies } = /** @type {{ optionalDependencies: Record<string, string> }} */ (
  manifest
);

/** The package of each system's binary, by `process.platform-process.arch`. */
const packages = new Map(
  Object.keys(optionalDependencies).map((name) => [name.replace(/^.*\/perasc-/, ""), name]),
);

/** The systems a binary is published for, as `process.platform-process.arch`. */
export const systems = [...packages.keys()];

/** Whether this Linux runs musl, as Alpine does, rather than glibc. */
function musl() {
  if (process.platform !== "linux") return false;
  const report = /** @type {{ header?: { glibcVersionRuntime?: string } }} */ (
    process.report.getReport()
  );
  return report.header?.glibcVersionRuntime === undefined;
}

/** Why no binary is here, and what to do. @param {string} system */
function missing(system) {
  const name = packages.get(system);
  const build =
    "build it from https://github.com/artkabis/Peras with `cargo build --release -p perasc`, " +
    "and set the environment variable PERASC to its path";
  if (name === undefined) {
    return `perasc: no binary is published for ${system} (${systems.join(", ")}): ${build}.`;
  }
  if (musl()) {
    return (
      "perasc: its binary for Linux needs glibc, and this system runs musl, as Alpine does: " +
      `take an image with glibc, such as node:24-slim, or ${build}.`
    );
  }
  return (
    `perasc: the package ${name} is not installed. Either optional dependencies ` +
    "were left out (--omit=optional, --no-optional), or node_modules or the lockfile comes from " +
    "another system: remove node_modules and install again here." +
    // An Intel Node runs on Apple silicon, beside a pnpm that installs for it.
    (process.platform === "darwin"
      ? ` This Node is for ${process.arch}: the package manager must be too.`
      : "")
  );
}

/**
 * The path of the native `perasc`.
 * @returns {string}
 */
export function binary() {
  const system = `${process.platform}-${process.arch}`;
  const file = process.platform === "win32" ? "perasc.exe" : "perasc";
  try {
    return require.resolve(`${packages.get(system) ?? system}/${file}`);
  } catch {
    throw new Error(missing(system));
  }
}
