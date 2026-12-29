// What a run was made with, for the JSON beside each page of results
// (decision 0054, C1): its commit, its machine, its tools and its date, so
// that a figure can be made again and its age read (finding M110).
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
/** @param {string[]} args */
const git = (...args) => spawnSync("git", args, { cwd: root, encoding: "utf8" }).stdout.trim();

/**
 * The circumstances of the run that calls it, read when the run begins.
 * @param {string} script its name in `scripts/`
 * @param {{ rounds: number, browser?: string, options?: Record<string, unknown> }} of
 */
export function circumstances(script, { rounds, browser, options = {} }) {
  return {
    script: `scripts/${script}`,
    date: new Date().toISOString(),
    commit: git("rev-parse", "HEAD"),
    clean: git("status", "--porcelain") === "",
    machine: `${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores`,
    node: process.versions.node,
    ...(browser === undefined ? {} : { browser }),
    rounds,
    options,
  };
}

/** A number to six figures, enough for a time in milliseconds. @param {unknown} x */
const short = (x) => (typeof x === "number" ? Number(x.toPrecision(6)) : x);

/**
 * Writes the circumstances of a run and all it measured, every round.
 * @param {string} file
 * @param {ReturnType<typeof circumstances>} made
 * @param {Record<string, unknown>} measured
 */
export function record(file, made, measured) {
  writeFileSync(file, `${JSON.stringify({ ...made, ...measured }, (_, x) => short(x), 1)}\n`);
}
