// A map of the code, written from the code itself so that it cannot fall
// behind: each crate with the description its Cargo.toml gives and its largest
// source files, each package with its description, and the scripts by kind.
// It spares a session exploring the tree to find where a thing is (the owner,
// 2026-12-07). No dependencies: runs on a bare Node install.
//
// Usage: node scripts/map.mjs [--files N]

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = join(import.meta.dirname, "..");
const at = process.argv.indexOf("--files");
const most = at > 0 ? Number(process.argv[at + 1]) : 6;

/** @param {string} dir @returns {string[]} */
function sources(dir) {
  /** @type {string[]} */
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...sources(path));
    else if (/\.(rs|ts|mjs|wat)$/.test(name)) out.push(path);
  }
  return out;
}
/** @param {string} path */
const lineCount = (path) => readFileSync(path, "utf8").split("\n").length;

console.log("Crates (crates/):");
for (const crate of readdirSync(join(root, "crates")).sort()) {
  const toml = readFileSync(join(root, "crates", crate, "Cargo.toml"), "utf8");
  const description = /^description = "(.*)"$/m.exec(toml)?.[1] ?? "";
  const files = sources(join(root, "crates", crate, "src"))
    .map((p) => ({ p, n: lineCount(p) }))
    .sort((a, b) => b.n - a.n);
  const total = files.reduce((s, f) => s + f.n, 0);
  console.log(`- ${crate} (${String(total)} lines): ${description}`);
  console.log(
    `    ${files
      .slice(0, most)
      .map((f) => `${relative(join(root, "crates", crate), f.p)} ${String(f.n)}`)
      .join(", ")}`,
  );
}
console.log("Packages (packages/):");
for (const pkg of readdirSync(join(root, "packages")).sort()) {
  /** @type {unknown} */
  const manifest = JSON.parse(readFileSync(join(root, "packages", pkg, "package.json"), "utf8"));
  const description =
    typeof manifest === "object" && manifest !== null && "description" in manifest
      ? String(manifest.description)
      : "";
  console.log(`- ${pkg}: ${description}`);
}
/** @type {Map<string, string[]>} */
const kinds = new Map();
for (const s of readdirSync(join(root, "scripts")).sort()) {
  const kind = /^(bench|check|ab)-/.exec(s)?.[1] ?? "other";
  kinds.set(kind, [...(kinds.get(kind) ?? []), s]);
}
console.log("Scripts (scripts/):");
for (const [kind, list] of kinds) console.log(`- ${kind}: ${list.join(", ")}`);
console.log(
  "Elsewhere: docs/{en,fr} (guide, reference, decisions, findings), bench/ (programs and results), examples/, website/, fuzz/ (own workspace), agents/today.md.",
);
