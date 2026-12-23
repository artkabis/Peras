// The compiler of the options measured and not chosen. Decisions 0027,
// 0028, 0030 to 0032, 0034, 0035 and 0045 built their other options behind
// `PERAS_PROTO_*`; they left the compiler on 2026-12-16 (finding F328, the
// project's rule: an option not chosen goes once its decision lands, its code
// kept in git). Their measure scripts run them again with perasc as it was at
// PROTO_REF, the last commit that held them all, built once in a worktree
// of its own under target/proto, with its own target folder (M009). Every
// option of these scripts, chosen or not, is measured by that one compiler,
// as their decisions measured them.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export const PROTO_REF = "b78b73fb28fdf5d57e98eff47d4e7abf6f9e9bac";

const root = join(import.meta.dirname, "..");

/** @param {string} command @param {string[]} args @param {string} [cwd] */
function run(command, args, cwd = root) {
  const done = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (done.status !== 0) throw new Error(`${command} ${args.join(" ")}: ${done.stderr}`);
  return done.stdout;
}

/** perasc at PROTO_REF, built once; its path. */
export function protoCompiler() {
  const work = join(root, "target", "proto");
  const tree = join(work, "src");
  const target = join(work, "cargo");
  const perasc = join(target, "release", "perasc");
  if (existsSync(perasc)) return perasc;
  mkdirSync(work, { recursive: true });
  if (!existsSync(tree)) {
    // A shallow clone (the CI's) holds no history: fetch the one commit.
    const has = spawnSync("git", ["cat-file", "-e", `${PROTO_REF}^{commit}`], { cwd: root });
    if (has.status !== 0) run("git", ["fetch", "--depth=1", "origin", PROTO_REF]);
    run("git", ["worktree", "add", "--detach", tree, PROTO_REF]);
  }
  console.log(`building perasc at ${PROTO_REF.slice(0, 7)}, the options not chosen (F328)…`);
  const built = spawnSync("cargo", ["build", "--release", "-q", "-p", "perasc"], {
    cwd: tree,
    env: { ...process.env, CARGO_TARGET_DIR: target },
    encoding: "utf8",
    stdio: ["ignore", "inherit", "inherit"],
  });
  if (built.status !== 0) throw new Error(`perasc at ${PROTO_REF}: build failed`);
  return perasc;
}
