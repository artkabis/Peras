// Fails when a file the repository tracks, or one about to be added, is
// larger than 1 MiB (finding M052): 12 MB of raw rounds were committed and
// pushed on 2026-12-01 with nothing to stop them, and a push cannot be taken
// back without rewriting history. A larger file is refused, unless it is
// listed below, at the size it has, with why it is there.
// No dependencies: runs on a bare Node install.
import { spawnSync } from "node:child_process";
import { statSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const LIMIT = 1024 * 1024;

/**
 * The files over the limit that were in the repository before this check, on
 * 2026-12-01, at their size then. They are not decided by this check: the
 * owner keeps or reduces each. A file that grows past its size here fails.
 * @type {Record<string, number>}
 */
const before = {
  "bench/stream/results.json": 1123384,
  "bench/stream/run-1/results.json": 1118822,
  "bench/stream/run-2/results.json": 1116939,
  "bench/stream/run-3/results.json": 1123262,
  "bench/stream/run-4/results.json": 1116771,
  "bench/stream/run-5/results.json": 1119785,
  "docs/assets/demo.gif": 1126775,
  "docs/assets/candle.gif": 2438640,
  "docs/assets/candle.fr.gif": 2444882,
  "docs/assets/fireflies.webp": 2683116,
  "docs/assets/fireflies.fr.webp": 2682596,
};

// Tracked files, and the untracked ones git would add (not ignored).
const listed = spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
  cwd: root,
  encoding: "utf8",
});
if (listed.status !== 0) throw new Error(`git ls-files: ${listed.stderr}`);
/** @type {string[]} */
const problems = [];
for (const file of listed.stdout.split("\0").filter((f) => f !== "")) {
  /** @type {number} */
  let size;
  try {
    size = statSync(join(root, file)).size;
  } catch {
    continue; // deleted in the working tree
  }
  const allowed = before[file] ?? LIMIT;
  if (size > allowed)
    problems.push(
      `${file}: ${size.toLocaleString("en")} bytes, more than ${allowed.toLocaleString("en")}`,
    );
}
if (problems.length > 0) {
  console.error(`size: ${String(problems.length)} file(s) too large (finding M052):`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`size: every file is at most 1 MiB, or no larger than it was on 2026-12-01`);
