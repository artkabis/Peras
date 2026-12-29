#!/usr/bin/env node
// create-peras, option c1 of decision 0071: a new project copied from the
// template folder beside this file, with Node's own modules alone.
//
// Usage: npm create peras <folder> [--from <the Peras repository>]
//   --from: the packages linked from that repository (`link:`) and its
//   `target/release/perasc`, to work on Peras itself.
import {
  cpSync,
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { basename, join, relative, resolve } from "node:path";

/**
 * Writes a new project into `folder`.
 * @param {string} folder where the project goes; it must not exist, or be empty
 * @param {{ from?: string }} options
 * @returns {string[]} the files written, relative to `folder`
 */
export function create(folder, options = {}) {
  const target = resolve(folder);
  if (existsSync(target) && readdirSync(target).length > 0) {
    throw new Error(`${folder} exists and is not empty`);
  }
  cpSync(join(import.meta.dirname, "template"), target, { recursive: true });
  // npm leaves out a file named .gitignore when it packs: it travels without its dot.
  renameSync(join(target, "gitignore"), join(target, ".gitignore"));

  const manifest = join(target, "package.json");
  const parsed = /** @type {unknown} */ (JSON.parse(readFileSync(manifest, "utf8")));
  const pkg = /** @type {{ name: string, devDependencies: Record<string, string> }} */ (parsed);
  pkg.name = basename(target)
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "-");
  if (options.from !== undefined) {
    const repo = resolve(options.from);
    for (const name of ["vite-plugin-peras", "vitest-peras"]) {
      pkg.devDependencies[name] = `link:${relative(target, join(repo, "packages", name))}`;
    }
    // The compiler of the checkout, not the package `perasc` of npm.
    delete pkg.devDependencies.perasc;
    const perasc = `{ perasc: process.env.PERASC ?? ${JSON.stringify(join(repo, "target", "release", "perasc"))} }`;
    for (const [config, call] of /** @type {[string, string][]} */ ([
      ["vite.config.ts", "peras("],
      ["vitest.config.ts", "perasTests("],
    ])) {
      const file = join(target, config);
      writeFileSync(file, readFileSync(file, "utf8").replace(`${call})`, `${call}${perasc})`));
    }
  }
  writeFileSync(manifest, `${JSON.stringify(pkg, null, 2)}\n`);
  return listed(target, target);
}

/** @param {string} root @param {string} dir @returns {string[]} */
function listed(root, dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? listed(root, join(dir, entry.name))
      : [relative(root, join(dir, entry.name))],
  );
}

/**
 * Whether this file is the command started. npm starts it by a link to it in
 * `node_modules/.bin`, which Node gives here as typed (finding F437).
 */
function started() {
  const [, typed] = process.argv;
  return typed !== undefined && existsSync(typed) && realpathSync(typed) === import.meta.filename;
}

if (started()) {
  // npm, pnpm, yarn and bun each say who they are; by hand, npm comes with Node.
  const manager = /^(?:npm|pnpm|yarn|bun)(?=\/)/.exec(process.env.npm_config_user_agent ?? "npm/");
  const run = String(manager ?? "npm");
  const args = process.argv.slice(2);
  const at = args.indexOf("--from");
  const from = at >= 0 ? args[at + 1] : undefined;
  const folder = args.find((arg, i) => !arg.startsWith("--") && (at < 0 || i !== at + 1));
  if (folder === undefined) {
    console.error(`Usage: ${run} create peras <folder>`);
    process.exit(2);
  }
  try {
    const files = create(folder, from === undefined ? {} : { from });
    console.log(`${String(files.length)} files written in ${folder}. Next:

  cd ${folder}
  ${run} install
  ${run} run dev     the page, built again when you save
  ${run} run test    the tests written in src/hello.peras`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
