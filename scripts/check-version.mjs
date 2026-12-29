// Checks that the version of Peras says where the language is (decision 0063):
// its middle number is the count of the roadmap's phases that are done, in
// English and in French alike, and every package of the language carries the
// same version as the compiler. A phase is done when it has items and each is
// done: a list item struck through (~~…~~) or saying "done" ("fait" in
// French); a table row whose cells, once struck parts and parentheses are taken
// out, leave nothing to do. The owner, 2026-12-02: the version had stayed at
// 0.0.1 while the language advanced; it must not fall behind again.
// No dependencies: runs on a bare Node install.
//
// Usage: node scripts/check-version.mjs

import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
/** @param {string} path */
const read = (path) => readFileSync(join(root, path), "utf8");

/**
 * The phases of a roadmap page and whether each is done.
 * @param {string} page
 * @param {RegExp} done what a list item says when it is done
 * @returns {{ name: string, done: boolean, open: string[] }[]}
 */
export function phases(page, done) {
  /** @type {{ name: string, items: string[], rows: string[] }[]} */
  const found = [];
  for (const line of page.split("\n")) {
    if (line.startsWith("## ")) {
      found.push({ name: line.slice(3).trim(), items: [], rows: [] });
      continue;
    }
    const phase = found.at(-1);
    if (phase === undefined) continue;
    if (line.startsWith("- ")) phase.items.push(line);
    // A table row, not its header's separator; the header is skipped below.
    else if (line.startsWith("| ") && !/^\|\s*-/.test(line)) phase.rows.push(line);
  }
  return found
    .filter((p) => /^Phase \d+/.test(p.name))
    .map((p) => {
      const open = [
        ...p.items.filter((i) => !i.includes("~~") && !done.test(i)),
        // The first row is the table's header.
        ...p.rows.slice(1).filter((r) => {
          const cells = r.split("|").slice(2, -1).join(" ");
          const left = cells
            .replace(/~~.*?~~/g, "")
            // a link inside a parenthesis would close it too early (F377)
            .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
            .replace(/\([^)]*\)/g, "")
            .replace(/[\s,;.:]/g, "");
          return left.length > 0;
        }),
      ];
      return { name: p.name, done: p.items.length + p.rows.length > 0 && open.length === 0, open };
    });
}

/** @param {string} toml */
function cargoVersion(toml) {
  const m = /\[workspace\.package\][^[]*?\nversion = "([^"]+)"/.exec(toml);
  if (m?.[1] === undefined) throw new Error("no version in Cargo.toml's [workspace.package]");
  return m[1];
}

const en = phases(read("docs/en/reference/roadmap.md"), /\bdone\b/i);
const fr = phases(read("docs/fr/reference/roadmap.md"), /\bfaite?s?\b/i);
const problems = [];
if (en.length === 0)
  problems.push("no phase read in docs/en/reference/roadmap.md: has its layout changed?");
if (en.length !== fr.length)
  problems.push(`${String(en.length)} phases in English, ${String(fr.length)} in French`);
en.forEach((p, i) => {
  if (fr[i] !== undefined && fr[i].done !== p.done) {
    problems.push(`${p.name}: ${p.done ? "done" : "open"} in English, not in French`);
  }
});
const doneCount = en.filter((p) => p.done).length;
const version = cargoVersion(read("Cargo.toml"));
const [major, minor] = version.split(".").map(Number);
if (major !== 0 || minor !== doneCount) {
  problems.push(
    `Cargo.toml says ${version}; ${String(doneCount)} phases of the roadmap are done, so 0.${String(doneCount)}.x (decision 0063)`,
  );
}
for (const pkg of [
  ...["create-peras", "vite-plugin-peras", "vitest-peras", "vscode-peras"],
  ...["dates-peras", "framebuffer-peras", "random-peras"],
]) {
  /** @type {unknown} */
  const manifest = JSON.parse(read(`packages/${pkg}/package.json`));
  const v =
    typeof manifest === "object" && manifest !== null && "version" in manifest
      ? String(manifest.version)
      : "none";
  if (v !== version) problems.push(`packages/${pkg} is ${v}, the compiler ${version}`);
}
// The package perasc of decision 0062 and the binaries it depends on.
{
  /** @type {unknown} */
  const manifest = JSON.parse(read("npm/perasc/package.json"));
  const m = /** @type {{ version?: string, optionalDependencies?: Record<string, string> }} */ (
    manifest
  );
  /** @type {unknown} */
  const named = JSON.parse(read("npm/peras/package.json"));
  const { version: v, dependencies } =
    /** @type {{ version: string, dependencies: Record<string, string> }} */ (named);
  if (v !== version || dependencies.perasc !== version) {
    problems.push(`npm/peras is ${v} with perasc ${String(dependencies.perasc)}, not ${version}`);
  }
  if (m.version !== version)
    problems.push(`npm/perasc is ${String(m.version)}, the compiler ${version}`);
  for (const [name, v] of Object.entries(m.optionalDependencies ?? {})) {
    if (v !== version) problems.push(`npm/perasc depends on ${name} ${v}, the compiler ${version}`);
  }
}
// The packages of Peras a new project asks for.
{
  /** @type {unknown} */
  const manifest = JSON.parse(read("packages/create-peras/template/package.json"));
  const m = /** @type {{ devDependencies: Record<string, string> }} */ (manifest);
  for (const name of ["perasc", "vite-plugin-peras", "vitest-peras"]) {
    const v = m.devDependencies[name];
    if (v !== version) {
      problems.push(`create-peras's template asks for ${name} ${String(v)}, not ${version}`);
    }
  }
}
for (const p of en) {
  console.log(
    `${p.done ? "done" : "open"}  ${p.name}${p.done ? "" : ` (${String(p.open.length)} left)`}`,
  );
}
if (problems.length > 0) {
  for (const p of problems) console.error(`version: ${p}`);
  process.exit(1);
}
console.log(`Version ${version}: ${String(doneCount)} phases done, every package alike.`);
