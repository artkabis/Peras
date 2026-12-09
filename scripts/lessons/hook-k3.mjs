// Decision 0068, option k3: before a tool, the lessons tagged for the moment
// the call stands for, a line each, at most CAP. Reads Claude Code's
// PreToolUse input on stdin; prints its JSON answer, or nothing.
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** @typedef {{ id: string, moment: string, prompt: string, action: { tool: string, text: string } }} Moment */
/** @typedef {{ tool_name: string, session_id?: string, prompt?: string, tool_input: { command?: string, file_path?: string } }} HookInput */

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const CAP = Number(process.env.PERAS_LESSONS_CAP ?? 3);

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

/** What a detected moment shows: the labels of the moments it covers. @type {Record<string, string[]>} */
export const covers = {
  decision: ["protocol", "verdict", "estimate"],
  measure: ["measure", "profile"],
  code: ["floor"],
  commit: ["commit"],
  push: ["push"],
  checks: ["checks"],
  script: ["script"],
  test: ["test"],
  claim: ["claim"],
  finding: ["finding"],
};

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

/** @returns {Moment[]} */
export function readMoments() {
  const parsed = /** @type {{ moments: Moment[] }} */ (
    parseJson(readFileSync(join(root, "bench/lessons/moments.json"), "utf8"))
  );
  return parsed.moments;
}

/** @type {{ id: string, moment: string, line: string }[] | undefined} */
let tagged;
function lessons() {
  if (tagged) return tagged;
  const page = readFileSync(join(root, "docs/en/findings.md"), "utf8");
  /** @type {Map<string, string>} */
  const first = new Map();
  for (const line of page.split("\n")) {
    const m = /^\| (M\d{3}) \| [^|]*\| (.*?)(?<=[.:;])\s/.exec(line);
    if (m) first.set(m[1] ?? "", m[2] ?? "");
  }
  tagged = readMoments().map((x) => ({
    id: x.id,
    moment: x.moment,
    line: `${x.id}: ${first.get(x.id) ?? ""}`,
  }));
  return tagged;
}

/**
 * The lines shown for a call: the most recent lessons first, at most `cap`
 * (0 for all).
 * @param {string} tool
 * @param {string} text
 * @param {number} [cap]
 */
export function show(tool, text, cap = CAP) {
  const at = momentOf(tool, text);
  if (!at) return { at, lines: [] };
  const want = covers[at] ?? [];
  const lines = lessons()
    .filter((l) => want.includes(l.moment))
    .reverse()
    .slice(0, cap === 0 ? undefined : cap);
  return { at, lines };
}

/** The tool and text of a hook's input. @param {HookInput} input */
export function callOf(input) {
  const text = input.tool_name === "Bash" ? input.tool_input.command : input.tool_input.file_path;
  return { tool: input.tool_name, text: (text ?? "").replace(`${root}/`, "") };
}

if (import.meta.url === `file://${process.argv[1] ?? ""}`) {
  const { tool, text } = callOf(/** @type {HookInput} */ (parseJson(readFileSync(0, "utf8"))));
  const { at, lines } = show(tool, text);
  if (lines.length > 0) {
    const ctx = `Lessons before ${at ?? ""}: ${lines.map((l) => l.line).join(" | ")}`;
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: ctx },
      }),
    );
  }
}
