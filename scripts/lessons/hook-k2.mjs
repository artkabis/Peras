// Decision 0068, option k2: on each prompt, the errors of method whose text
// holds the prompt's words, a line each, at most three, nothing when none
// holds two of them. Reads Claude Code's UserPromptSubmit input on stdin.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseJson } from "./hook-k3.mjs";

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const stop = new Set(
  "alors aussi avant avec cette comme dans donc elle elles encore entre être faire faut leur leurs mais même moins notre nous peut plus pour quand quel quelle sans ceci cela celui sera sont tout toute tous très vous votre montre moi c'est fini ok oui".split(
    " ",
  ),
);

/** @type {{ id: string, text: string, line: string }[] | undefined} */
let rows;
function findings() {
  if (rows) return rows;
  const page = readFileSync(join(root, "docs/fr/findings.md"), "utf8");
  rows = [];
  for (const line of page.split("\n")) {
    const m = /^\| (M\d{3}) \| [^|]*\| (.*)$/.exec(line);
    if (m) {
      const id = m[1] ?? "";
      const body = m[2] ?? "";
      const first = /^(.*?[.:;])\s/.exec(body)?.[1] ?? body.slice(0, 160);
      rows.push({ id, text: body.toLowerCase(), line: `${id}: ${first}` });
    }
  }
  return rows;
}

/** @param {string} prompt */
export function wordsOf(prompt) {
  return [...new Set(prompt.toLowerCase().match(/[\p{L}]{5,}/gu) ?? [])].filter(
    (w) => !stop.has(w),
  );
}

/**
 * The lines shown for a prompt, best first.
 * @param {string} prompt
 * @param {number} [cap]
 * @param {number} [least]
 */
export function show(prompt, cap = 3, least = 2) {
  const words = wordsOf(prompt);
  if (words.length === 0) return [];
  return findings()
    .map((r) => ({ r, score: words.filter((w) => r.text.includes(w)).length }))
    .filter((x) => x.score >= least)
    .sort((a, b) => b.score - a.score || (a.r.id < b.r.id ? 1 : -1))
    .slice(0, cap)
    .map((x) => x.r);
}

if (import.meta.url === `file://${process.argv[1] ?? ""}`) {
  const input = /** @type {{ prompt?: string }} */ (parseJson(readFileSync(0, "utf8")));
  const lines = show(input.prompt ?? "");
  if (lines.length > 0) {
    const ctx = `Findings near this request: ${lines.map((l) => l.line).join(" | ")}`;
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: ctx },
      }),
    );
  }
}
