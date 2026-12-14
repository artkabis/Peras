// Option A of decision 0062: the path of the native `perasc` of this system,
// from the package of its system and processor that the package manager
// installed beside this one. Nothing runs at install.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

/** The path of the native `perasc`. @returns {string} */
export function binary() {
  const name = `perasc-${process.platform}-${process.arch}`;
  const file = process.platform === "win32" ? "perasc.exe" : "perasc";
  try {
    return require.resolve(`${name}/${file}`);
  } catch {
    throw new Error(
      `no package ${name}: perasc has no binary for ${process.platform} on ${process.arch} yet, ` +
        "or optional dependencies were not installed",
    );
  }
}
