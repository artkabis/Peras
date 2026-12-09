// Before a tool, one line citing the lessons of the findings for the moment
// the call stands for (a commit, a push, a measure, the checks, a script, a
// test, a decision, a claim, a finding, code), shown once a moment until the
// next summary of the context. The moments already shown are kept in a file of
// the session. Reads Claude Code's PreToolUse input on stdin; prints its JSON
// answer, or nothing. Measured in README.md beside it.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** @typedef {{ tool_name: string, session_id?: string, prompt?: string, tool_input: { command?: string, file_path?: string } }} HookInput */

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const here = dirname(fileURLToPath(import.meta.url));

/**
 * The moment a call stands for, from its tool and its text.
 * @param {string} tool
 * @param {string} text
 * @returns {string | null}
 */
export function momentOf(tool, text) {
  if (tool === "Bash") {
    if (/\bgit\s+commit\b/.test(text)) return "commit";
    if (/\bgit\s+push\b/.test(text)) return "push";
    if (/scripts\/checks(-docs|-ci|-attrs)?\.sh/.test(text)) return "checks";
    if (/<<\s*[A-Za-z_]+\s*$/m.test(text)) return "script";
    if (/bench-[\w-]+\.mjs|check-regression|ab-data|profile-/.test(text)) return "measure";
    if (/\bcargo\s+test\b|pnpm run e2e/.test(text)) return "test";
    if (/gh api .*(runs|check-runs|pages)/.test(text)) return "claim";
    return null;
  }
  if (tool === "Write" || tool === "Edit") {
    if (/docs\/(en|fr)\/decisions\//.test(text)) return "decision";
    if (text.endsWith("findings.md")) return "finding";
    if (/README(\.fr)?\.md$|docs\/(en|fr)\/reference\//.test(text)) return "claim";
    if (/^(crates|bench)\/|\/(crates|bench)\//.test(text)) return "code";
    return null;
  }
  return null;
}

/**
 * JSON parsed as unknown, so that each reader names its type.
 * @param {string} text
 * @returns {unknown}
 */
export function parseJson(text) {
  /** @type {unknown} */
  const value = JSON.parse(text);
  return value;
}

/** The tool and text of a hook's input. @param {HookInput} input */
export function callOf(input) {
  const text = input.tool_name === "Bash" ? input.tool_input.command : input.tool_input.file_path;
  return { tool: input.tool_name, text: (text ?? "").replace(`${root}/`, "") };
}

/** @type {Record<string, string> | undefined} */
let digests;
/** The line of a moment. @param {string} moment */
export function digest(moment) {
  digests ??= /** @type {{ digests: Record<string, string> }} */ (
    parseJson(readFileSync(join(here, "lessons.json"), "utf8"))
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
  const input = /** @type {HookInput} */ (parseJson(readFileSync(0, "utf8")));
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
