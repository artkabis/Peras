// Decision 0068, option k3d: k3's detection, one line a moment citing every
// lesson tagged for it, shown once a moment until the next summary. The
// moments already shown are kept in a file of the session.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { callOf, momentOf, parseJson } from "./hook-k3.mjs";

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
/** @type {Record<string, string> | undefined} */
let digests;
/** The line of a moment. @param {string} moment */
export function digest(moment) {
  digests ??= /** @type {{ digests: Record<string, string> }} */ (
    parseJson(readFileSync(join(root, "bench/lessons/digests.json"), "utf8"))
  ).digests;
  return digests[moment];
}

/**
 * The line for a call, or null; `seen` holds the moments already shown.
 * @param {string} tool
 * @param {string} text
 * @param {Set<string>} seen
 */
export function show(tool, text, seen) {
  const at = momentOf(tool, text);
  if (!at || seen.has(at)) return { at, line: null };
  seen.add(at);
  return { at, line: digest(at) ?? null };
}

if (import.meta.url === `file://${process.argv[1] ?? ""}`) {
  const input = /** @type {import("./hook-k3.mjs").HookInput} */ (
    parseJson(readFileSync(0, "utf8"))
  );
  const { tool, text } = callOf(input);
  const file = join(tmpdir(), `peras-lessons-${input.session_id ?? "x"}.json`);
  const seen = new Set(
    existsSync(file) ? /** @type {string[]} */ (parseJson(readFileSync(file, "utf8"))) : [],
  );
  const { line } = show(tool, text, seen);
  if (line) {
    writeFileSync(file, JSON.stringify([...seen]));
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: line },
      }),
    );
  }
}
