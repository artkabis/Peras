// Where a growth of the compiler goes, in a minute (finding F363): the
// symbols of two builds of perasc compared by `nm -S -C`, the difference summed
// by crate and module, `Debug` implementations apart, and the symbols that
// grew most. A removal of one thing at a time (M013) then confirms a cause;
// this says where to look first.
//
//   node scripts/compiler-symbols.mjs <old perasc> <new perasc> [count]
//
// The old build is made in a worktree of the commit before, with its own
// target folder (M009): git worktree add target/wt-old <ref>, then
// CARGO_TARGET_DIR=target/size-old cargo build --release -p perasc there.
// A release build keeps no symbols (finding F404): both builds are made with
// CARGO_PROFILE_RELEASE_STRIP=none, and weigh more than what ships.
import { execFileSync } from "node:child_process";

const [oldPath, newPath, countArg] = process.argv.slice(2);
if (!oldPath || !newPath) {
  console.error("usage: node scripts/compiler-symbols.mjs <old perasc> <new perasc> [count]");
  process.exit(2);
}
const count = Number(countArg ?? 25);

/** @param {string} path */
function symbols(path) {
  const out = execFileSync("nm", ["-S", "-C", "--size-sort", path], {
    encoding: "utf8",
    maxBuffer: 1 << 28,
  });
  /** @type {Map<string, number>} */
  const sizes = new Map();
  for (const line of out.split("\n")) {
    const m = /^\S+ (\S+) \S (.+)$/.exec(line);
    if (m?.[1] && m[2]) sizes.set(m[2], (sizes.get(m[2]) ?? 0) + Number.parseInt(m[1], 16));
  }
  return sizes;
}

/** @param {string} name */
function place(name) {
  if (name.includes("fmt::Debug")) return "Debug implementations";
  const m = /(perasc_[a-z_]+)::(?:<)?([A-Za-z_0-9]+)/.exec(name);
  return m?.[1] && m[2] ? `${m[1]}::${m[2]}` : "std and dependencies";
}

const before = symbols(oldPath);
const after = symbols(newPath);
/** @type {Map<string, number>} */
const byPlace = new Map();
/** @type {[string, number][]} */
const grown = [];
for (const name of new Set([...before.keys(), ...after.keys()])) {
  const delta = (after.get(name) ?? 0) - (before.get(name) ?? 0);
  if (delta === 0) continue;
  byPlace.set(place(name), (byPlace.get(place(name)) ?? 0) + delta);
  grown.push([name, delta]);
}
const total = [...byPlace.values()].reduce((a, b) => a + b, 0);
console.log(`symbols: ${total >= 0 ? "+" : ""}${String(total)} bytes`);
for (const [where, delta] of [...byPlace]
  .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
  .slice(0, count))
  console.log(`${String(delta).padStart(9)}  ${where}`);
console.log("largest changes:");
for (const [name, delta] of grown.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, count))
  console.log(`${String(delta).padStart(9)}  ${name.slice(0, 120)}`);
