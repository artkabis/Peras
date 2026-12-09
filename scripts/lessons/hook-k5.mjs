// Decision 0068, option k5: after a shell command, an output over the budget
// is kept whole in a file and Claude is given its first and last bytes and
// the file's path. The checks are never cut: their last lines decide a
// commit. Reads Claude Code's PostToolUse input on stdin.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseJson } from "./hook-k3.mjs";

export const BUDGET = 2000;

/**
 * The output as Claude will see it, or null when it stays whole.
 * @param {string} command
 * @param {{ stdout?: unknown, stderr?: unknown }} response
 * @param {string} dir where the whole output is kept
 * @param {string} name the file's name
 */
export function cut(command, response, dir, name) {
  const stdout = typeof response.stdout === "string" ? response.stdout : "";
  const stderr = typeof response.stderr === "string" ? response.stderr : "";
  if (command.includes("scripts/checks") || stdout.length + stderr.length <= BUDGET) return null;
  mkdirSync(dir, { recursive: true });
  const file = join(dir, name);
  writeFileSync(file, stderr === "" ? stdout : `${stdout}\n--- stderr ---\n${stderr}`);
  /** @param {string} text @param {number} room */
  const shorten = (text, room) =>
    text.length <= room
      ? text
      : `${text.slice(0, room / 2)}\n[… ${String(text.length - room)} characters cut; the whole output is in ${file} …]\n${text.slice(-room / 2)}`;
  const errRoom = Math.min(stderr.length, BUDGET / 4);
  return {
    ...response,
    stdout: shorten(stdout, BUDGET - errRoom),
    stderr: shorten(stderr, errRoom),
  };
}

if (import.meta.url === `file://${process.argv[1] ?? ""}`) {
  const input =
    /** @type {{ session_id?: string, tool_use_id?: string, scratchpad_dir?: string,
     *   tool_input?: { command?: string }, tool_response?: unknown }} */ (
      parseJson(readFileSync(0, "utf8"))
    );
  const response = input.tool_response;
  if (typeof response === "object" && response !== null) {
    const dir = join(input.scratchpad_dir ?? tmpdir(), "peras-outputs");
    const name = `${input.tool_use_id ?? String(Date.now())}.txt`;
    const shown = cut(input.tool_input?.command ?? "", response, dir, name);
    if (shown) {
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: { hookEventName: "PostToolUse", updatedToolOutput: shown },
        }),
      );
    }
  }
}
