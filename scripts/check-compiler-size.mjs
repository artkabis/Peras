// The size of the compiler, checked at every commit (the owner, 2026-12-16,
// "On ne peut plus laisser ce genre d'oubli"; finding M078): decision
// 0078's vectors grew the compiler by about 135,000 bytes over four commits,
// and nothing said so before the decision's own check-regression.
//
// Compares target/release/perasc, built by scripts/checks.sh, with the size
// recorded in scripts/compiler-size.json. A growth over 4 KiB fails until it
// is recorded against an open finding that holds its cost (F231's rule):
//
//   node scripts/check-compiler-size.mjs              check
//   node scripts/check-compiler-size.mjs --record F362  record the size now,
//                                                      against that finding
//
// A size smaller by more than 4 KiB passes, and says to record it, so that a
// later growth is measured from it. The size depends on the toolchain and the
// platform: on another than the one recorded, the check says so and passes.
import { spawnSync } from "node:child_process";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SLACK = 4096;
const root = join(import.meta.dirname, "..");
const recordFile = join(import.meta.dirname, "compiler-size.json");
const binary = join(root, "target", "release", "perasc");
const argv = process.argv.slice(2);
for (const [i, a] of argv.entries())
  if (a !== "--record" && argv[i - 1] !== "--record")
    throw new Error(`check-compiler-size: unknown argument ${a}`);

/** @typedef {{ bytes: number, commit: string, finding: string, platform: string, rustc: string }} Recorded */
/** @type {unknown} */
const parsed = JSON.parse(readFileSync(recordFile, "utf8"));
const recorded = /** @type {Recorded} */ (parsed);
const bytes = statSync(binary).size;
const platform = `${process.platform}-${process.arch}`;
const rustc = spawnSync("rustc", ["--version"], { encoding: "utf8" }).stdout.trim();
const commit = spawnSync("git", ["rev-parse", "--short", "HEAD"], {
  encoding: "utf8",
  cwd: root,
}).stdout.trim();

const at = argv.indexOf("--record");
if (at >= 0) {
  const finding = argv[at + 1] ?? "";
  const findings = readFileSync(join(root, "docs", "en", "findings.md"), "utf8");
  const row = findings.split("\n").find((l) => l.startsWith(`| ${finding} `));
  if (!/^[FM][0-9]{3}$/.test(finding) || row === undefined)
    throw new Error(`check-compiler-size: ${finding} is no finding of docs/en/findings.md`);
  /** @type {Recorded} */
  const now = { bytes, commit, finding, platform, rustc };
  writeFileSync(recordFile, `${JSON.stringify(now, null, 2)}\n`);
  console.log(`compiler size recorded: ${String(bytes)} bytes at ${commit}, against ${finding}`);
  process.exit(0);
}

if (recorded.platform !== platform || recorded.rustc !== rustc) {
  console.log(
    `compiler size: ${String(bytes)} bytes, not compared (recorded on ${recorded.platform}, ${recorded.rustc})`,
  );
  process.exit(0);
}
const growth = bytes - recorded.bytes;
if (growth > SLACK) {
  console.error(
    [
      `compiler size: ${String(bytes)} bytes, ${String(growth)} more than at ${recorded.commit} (${recorded.finding}).`,
      "See where it goes by node scripts/compiler-symbols.mjs <a build before> target/release/perasc (F363),",
      "confirm by removing one thing at a time (finding M013), and reduce it;",
      "a growth kept is entered as an open finding with what to measure to come back to it (F231's rule),",
      "then recorded: node scripts/check-compiler-size.mjs --record <that finding>.",
    ].join("\n"),
  );
  process.exit(1);
}
if (growth < -SLACK)
  console.log(
    `compiler size: ${String(bytes)} bytes, ${String(-growth)} fewer than recorded; record it: node scripts/check-compiler-size.mjs --record <finding>`,
  );
else
  console.log(
    `compiler size: ${String(bytes)} bytes, ${String(growth)} from ${recorded.commit} (within ${String(SLACK)})`,
  );
