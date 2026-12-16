// After a shell command that builds the compiler for release, the size of
// target/release/perasc against the one recorded in
// scripts/compiler-size.json, told at once: a growth is seen while the code
// that makes it is being written, not when the checks run (the owner,
// 2026-12-16, "je souhaite gérer ceci en amont"; finding M078). Reads Claude
// Code's PostToolUse input on stdin.
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseJson } from "./lessons.mjs";

export const SLACK = 4096;

/**
 * The line to tell, or null when the command built no compiler for release.
 * @param {string} command
 * @param {string} root the repository
 */
export function told(command, root) {
  // a build for another target or into another folder leaves target/release/perasc as it was
  if (
    !/cargo (build|run)[^|;&]*--release/.test(command) ||
    /--target|CARGO_TARGET_DIR/.test(command)
  )
    return null;
  const binary = join(root, "target", "release", "perasc");
  const recordFile = join(root, "scripts", "compiler-size.json");
  if (!existsSync(binary) || !existsSync(recordFile)) return null;
  const bytes = statSync(binary).size;
  const recorded = /** @type {{ bytes?: unknown, commit?: unknown, finding?: unknown }} */ (
    parseJson(readFileSync(recordFile, "utf8"))
  );
  if (typeof recorded.bytes !== "number") return null;
  const growth = bytes - recorded.bytes;
  const since = `${String(recorded.commit)} (${String(recorded.finding)})`;
  if (growth > SLACK)
    return `perasc: ${String(bytes)} bytes, ${String(growth)} more than at ${since}, over the 4 KiB the checks allow (M078): find where it comes from now, by removing one thing at a time (M013), and reduce it before going on.`;
  return `perasc: ${String(bytes)} bytes, ${growth >= 0 ? "+" : ""}${String(growth)} from ${since}.`;
}

if (import.meta.url === `file://${process.argv[1] ?? ""}`) {
  const input = /** @type {{ cwd?: string, tool_input?: { command?: string } }} */ (
    parseJson(readFileSync(0, "utf8"))
  );
  const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd();
  const line = told(input.tool_input?.command ?? "", root);
  if (line) {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: line },
      }),
    );
  }
}
