// The rules GitHub holds `main` to, kept as files the owner imports in the
// repository's settings (.github/rulesets/, CONTRIBUTING.md). A check asked
// for by a name that no job gives would block every pull request for good,
// with nothing said but "Expected": the names asked for are here those of the
// jobs that run on every pull request, no more and no less.
//   node scripts/check-rulesets.mjs            the files against the workflows
//   node scripts/check-rulesets.mjs --online   then GitHub against the files,
//                                              read with `gh`
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** @typedef {Record<string, unknown> & { required_status_checks?: { context: string }[] }} Parameters */
/** @typedef {{ type: string, parameters?: Parameters }} Rule */
/** @typedef {{ name: string, rules: Rule[] }} Ruleset */

/** @param {string} text @returns {unknown} */
const parse = (text) => JSON.parse(text);

const root = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
if (args.some((a) => a !== "--online")) {
  console.error("usage: node scripts/check-rulesets.mjs [--online]");
  process.exit(2);
}

/** The names of the jobs a workflow runs on every pull request. @param {string} text */
function jobsOfEveryPullRequest(text) {
  const [head = "", body = ""] = text.split(/^jobs:\n/m);
  const trigger = /^ {2}pull_request:.*\n((?: {4,}.*\n)*)/m.exec(head);
  if (!trigger || /^ +(paths|branches)(-ignore)?:/m.test(trigger[1] ?? "")) return [];
  return [...body.matchAll(/^ {2}([\w-]+):\n((?:(?: {4}.*)?\n)*)/gm)].map(
    ([, id = "", job = ""]) => /^ {4}name: (.+)$/m.exec(job)?.[1] ?? id,
  );
}

const workflows = join(root, ".github", "workflows");
const given = readdirSync(workflows)
  .filter((f) => f.endsWith(".yml"))
  .flatMap((f) => jobsOfEveryPullRequest(readFileSync(join(workflows, f), "utf8")));

const files = join(root, ".github", "rulesets");
const rulesets = readdirSync(files).map(
  (f) => /** @type {Ruleset} */ (parse(readFileSync(join(files, f), "utf8"))),
);
const asked = rulesets
  .flatMap((r) => r.rules)
  .flatMap((r) => r.parameters?.required_status_checks ?? [])
  .map((c) => c.context);

const problems = [
  ...asked
    .filter((name) => !given.includes(name))
    .map((name) => `asked for on \`main\`, and no job of every pull request is named: ${name}`),
  ...given
    .filter((name) => !asked.includes(name))
    .map((name) => `runs on every pull request, and \`main\` does not ask for it: ${name}`),
];

if (args.includes("--online")) {
  const url = "repos/artkabis/Peras/rulesets";
  const applied = /** @type {{ id: number, name: string }[]} */ (ask(url));
  for (const ruleset of rulesets) {
    const id = applied.find((r) => r.name === ruleset.name)?.id;
    if (id === undefined) {
      problems.push(`GitHub has no rule named "${ruleset.name}"`);
      continue;
    }
    const there = /** @type {Record<string, unknown>} */ (ask(`${url}/${String(id)}`));
    for (const [key, value] of Object.entries(ruleset))
      if (!holds(there[key], value))
        problems.push(`"${ruleset.name}": GitHub's \`${key}\` is not the file's`);
  }
}

/** What GitHub answers to a path of its API. @param {string} path */
function ask(path) {
  const answer = spawnSync("gh", ["api", path], { encoding: "utf8" });
  if (answer.status !== 0) throw new Error(`GitHub did not answer: ${answer.stderr}`);
  return parse(answer.stdout);
}

/**
 * Whether `there` says all that `here` says: a list has the same members in
 * any order, so that no one is exempt but whom the file names; an object may
 * hold more, the fields GitHub adds.
 * @param {unknown} there
 * @param {unknown} here
 * @returns {boolean}
 */
function holds(there, here) {
  if (Array.isArray(here))
    return (
      Array.isArray(there) &&
      there.length === here.length &&
      here.every((h) => there.some((t) => holds(t, h)))
    );
  if (typeof here !== "object" || here === null) return there === here;
  if (typeof there !== "object" || there === null) return false;
  const fields = /** @type {Record<string, unknown>} */ (there);
  return Object.entries(here).every(([key, value]) => holds(fields[key], value));
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error(
    "The owner imports .github/rulesets/ in the repository's settings (Rules, Rulesets), and again when a file changes.",
  );
  process.exit(1);
}
console.log(
  `rulesets: ${String(asked.length)} checks asked for on \`main\`, each a job of every pull request${args.includes("--online") ? ", and GitHub applies every rule" : ""}`,
);
