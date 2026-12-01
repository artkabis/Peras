// Decision 0055: what each step of the checks a commit runs costs. The
// steps of CLAUDE.md's rule, and those of `pnpm run check` one by one, run
// in order as a contributor runs them, the build cache warm; each one's wall
// time and status. Stops at the first step that fails, as the checks do.
//
// Usage: node scripts/time-checks.mjs [--out file.json]
// Writes the commit, the machine and every step's time to the JSON.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";

const root = join(import.meta.dirname, "..");
const at = process.argv.indexOf("--out");
const out = at > 0 ? process.argv[at + 1] : undefined;

/** @type {[string, string, string[]][]} */
const steps = [
  ["cargo fmt", "cargo", ["fmt", "--check"]],
  [
    "cargo clippy",
    "cargo",
    ["clippy", "-q", "--workspace", "--all-targets", "--", "-D", "warnings"],
  ],
  ["fuzz fmt", "cargo", ["fmt", "--manifest-path", "fuzz/Cargo.toml", "--check"]],
  [
    "fuzz clippy",
    "cargo",
    ["clippy", "-q", "--manifest-path", "fuzz/Cargo.toml", "--all-targets", "--", "-D", "warnings"],
  ],
  ["cargo test", "cargo", ["test", "-q", "--workspace"]],
  ["release build", "cargo", ["build", "-q", "--release", "-p", "perasc"]],
  ["pnpm run docs", "pnpm", ["run", "docs"]],
  ["format:check", "pnpm", ["run", "format:check"]],
  ["lint", "pnpm", ["run", "lint"]],
  ["typecheck", "pnpm", ["run", "typecheck"]],
  ["test (vitest)", "pnpm", ["run", "test"]],
  ["check:i18n", "pnpm", ["run", "check:i18n"]],
  ["check:links", "pnpm", ["run", "check:links"]],
  ["check:readme", "pnpm", ["run", "check:readme"]],
  ["audit", "pnpm", ["run", "audit"]],
];

const commit = spawnSync("git", ["rev-parse", "--short", "HEAD"], {
  cwd: root,
  encoding: "utf8",
}).stdout.trim();
/** @type {{ step: string, seconds: number, status: number | null }[]} */
const times = [];
for (const [step, command, args] of steps) {
  const t0 = performance.now();
  const r = spawnSync(command, args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
  const seconds = (performance.now() - t0) / 1000;
  times.push({ step, seconds, status: r.status });
  console.log(`${step}: ${seconds.toFixed(1)} s, exit ${String(r.status)}`);
  if (r.status !== 0) break;
}
const total = times.reduce((s, t) => s + t.seconds, 0);
const machine = `${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores`;
console.log(`total ${total.toFixed(1)} s; ${machine}; Node ${process.version}; at ${commit}`);
if (out !== undefined) {
  writeFileSync(
    out,
    `${JSON.stringify({ commit, machine, node: process.version, total, steps: times }, null, 1)}\n`,
  );
}
