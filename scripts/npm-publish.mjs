// Decision 0062: puts the archives of a release aside on npm, in the order
// they are to be approved: the binaries, `perasc` which installs them, the
// plugins, the libraries, `create-peras`, which asks for the others, then
// `peras`, the language's name, which no other needs. None is public until the owner approves it on npm with a second factor
// (docs/en/publishing.md). Nothing is built here: these are the archives
// `scripts/npm-trial.mjs` tried. A version npm already has is left alone, so
// that a release stopped half way is started again as it is.
//
// Usage: node scripts/npm-publish.mjs --tarballs DIR [--dry-run]
//          --dry-run: says what npm would take; signs in nowhere
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import process from "node:process";
import { binaryPackage, folders, systems, version } from "./npm-stage.mjs";

const args = process.argv.slice(2);
const dry = args.includes("--dry-run");
const rest = args.filter((arg) => arg !== "--dry-run");
const [flag, dir] = rest;
if (flag !== "--tarballs" || dir === undefined || rest.length > 2) {
  throw new Error("usage: --tarballs DIR [--dry-run]");
}

/** The names, in order. */
const names = [
  ...Object.keys(systems).map(binaryPackage),
  ...folders.map((folder) => basename(folder)),
];
const there = readdirSync(resolve(dir), { recursive: true, encoding: "utf8" });
const archives = names.map((name) => {
  const file = `${name.replace("@", "").replace("/", "-")}-${version}.tgz`;
  const found = there.find((path) => basename(path) === file);
  if (found === undefined) throw new Error(`${file} is not in ${dir}`);
  return { name, path: join(resolve(dir), found) };
});
const others = there.filter((f) => f.endsWith(".tgz")).length - archives.length;
if (others !== 0) throw new Error(`${dir} holds ${String(others)} archives of something else`);

/** Whether npm already gives this version to anyone. @param {string} name */
async function published(name) {
  const response = await globalThis.fetch(
    `https://registry.npmjs.org/${name.replace("/", "%2f")}/${version}`,
  );
  if (response.status === 404) return false;
  if (!response.ok) throw new Error(`the registry answered ${String(response.status)} on ${name}`);
  return true;
}

// npm answers here for an account or an organization, even one with no package.
const scope = /^@([^/]+)/.exec(names[0] ?? "")?.[1] ?? "";
const held = await globalThis.fetch(`https://registry.npmjs.org/-/org/${scope}/package`);
if (held.status === 404) {
  const create = `the organization ${scope} is not on npm yet: create it (docs/en/publishing.md)`;
  if (!dry) throw new Error(create);
  console.log(create);
}

for (const { name, path } of archives) {
  if (await published(name)) {
    console.log(`${name}@${version} is on npm already`);
    continue;
  }
  const command = [
    ...["stage", "publish", path, "--access", "public"],
    // Where it was built, and from which commit: only a CI can sign it.
    ...(process.env.GITHUB_ACTIONS === "true" && !dry ? ["--provenance"] : []),
    ...(dry ? ["--dry-run"] : []),
  ];
  const r = spawnSync("npm", command, { stdio: "inherit", shell: process.platform === "win32" });
  if (r.error) throw r.error;
  if (r.status !== 0) {
    console.error(`npm refused ${name}@${version}; those before it are put aside`);
    process.exit(1);
  }
}
console.log(
  dry
    ? `${String(names.length)} packages ready, nothing sent`
    : `put aside; to approve on npmjs.com, "Staged Packages", in this order: ${names.join(", ")}`,
);
