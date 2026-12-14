// The package `perasc` (decision 0062, option A): the path of the native
// compiler of this system, from the package of its system and processor
// that the package manager installed beside this one. Nothing runs at
// install; a tool calls the binary by its path, never through the command
// `perasc` of `node_modules/.bin`, which starts Node in front of it.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

/** The systems a binary is published for, as `process.platform-process.arch`. */
export const systems = ["linux-x64", "linux-arm64", "darwin-x64", "darwin-arm64", "win32-x64"];

/**
 * The path of the native `perasc`.
 * @returns {string}
 */
export function binary() {
  const system = `${process.platform}-${process.arch}`;
  const file = process.platform === "win32" ? "perasc.exe" : "perasc";
  try {
    return require.resolve(`@peras/perasc-${system}/${file}`);
  } catch {
    throw new Error(
      systems.includes(system)
        ? `perasc: the package @peras/perasc-${system} is not installed; ` +
            "were optional dependencies left out (--no-optional, optional=false)?"
        : `perasc: no binary is published for ${system} yet ` +
            `(${systems.join(", ")}); build it with \`cargo build --release -p perasc\` ` +
            "and set PERASC to its path",
    );
  }
}
