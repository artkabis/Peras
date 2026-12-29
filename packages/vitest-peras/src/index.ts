import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Plugin } from "vite";

/**
 * Decision 0040: runs the `test "name" { … }` blocks of `.peras` and
 * `.apeiron` files with Vitest. A test file is built by `perasc build
 * --tests`, each block an exported function giving `""` or the message of
 * its first failure; this plugin turns the file into a module of Vitest's
 * tests, one a block, each failing with that message.
 */
export interface PerasTestOptions {
  /**
   * The `perasc` executable. Default: the `PERASC` environment variable,
   * then the native binary of the package `perasc` installed in the
   * project (decision 0062), then `perasc` on the `PATH`.
   */
  perasc?: string;
  /** Which files are test files. Default: every `.peras` and `.apeiron` file. */
  include?: RegExp;
}

let builds: string | undefined;
/**
 * The folder of this process's builds. A worker of Vitest reads a build after
 * it is made, and again in watch mode: they go together, when the process ends
 * (finding F438: each run of the tests left a folder a file).
 */
function buildsFolder(): string {
  if (builds === undefined) {
    const folder = mkdtempSync(join(tmpdir(), "peras-tests-"));
    process.once("exit", () => {
      rmSync(folder, { recursive: true, force: true });
    });
    builds = folder;
  }
  return builds;
}

/** Builds `path` for tests into a new folder; gives the folder. */
function build(perasc: string, path: string): Promise<string> {
  return mkdtemp(join(buildsFolder(), "build-")).then(
    (out) =>
      new Promise((done, fail) => {
        execFile(
          perasc,
          ["build", path, "--tests", "--out", out, "--color", "never"],
          (error, _stdout, stderr) => {
            if (error?.code === "ENOENT") {
              const install = "Install the package `perasc` (npm install --save-dev perasc)";
              const set = "or set the `perasc` option or the PERASC environment variable";
              fail(new Error(`vitest-peras: \`${perasc}\` was not found. ${install}, ${set}.`));
            } else if (error) {
              fail(new Error(`perasc could not build ${path} for tests:\n${stderr}`));
            } else done(out);
          },
        );
      }),
  );
}

/**
 * The `perasc` of a project when no option names one: `PERASC`, then the
 * binary of the package `perasc` by its path (decision 0062), then the `PATH`.
 */
async function findPerasc(root: string): Promise<string> {
  const fromEnv = process.env.PERASC;
  if (fromEnv !== undefined && fromEnv !== "") return fromEnv;
  let entry: string;
  try {
    entry = createRequire(join(root, "package.json")).resolve("perasc");
  } catch {
    return "perasc";
  }
  const found = (await import(pathToFileURL(entry).href)) as { binary?: () => string };
  return typeof found.binary === "function" ? found.binary() : "perasc";
}

/** The plugin: a Peras test file becomes a module of Vitest's tests. */
export default function perasTests(options: PerasTestOptions = {}): Plugin {
  let perasc = options.perasc ?? "perasc";
  const include = options.include ?? /\.(peras|apeiron)$/;
  return {
    name: "vitest-peras",
    enforce: "pre",
    async configResolved(config) {
      if (options.perasc === undefined) perasc = await findPerasc(config.root);
    },
    async transform(_code, id) {
      const path = id.split("?", 1)[0] ?? id;
      if (!include.test(path)) return null;
      const out = await build(perasc, path);
      const stem = basename(path).replace(/\.(peras|apeiron)$/, "");
      const listed: unknown = JSON.parse(await readFile(join(out, `${stem}.tests.json`), "utf8"));
      const names = Array.isArray(listed) ? listed.map(String) : [];
      const module = pathToFileURL(join(out, `${stem}.js`)).href;
      return {
        code: [
          `import { test } from "vitest";`,
          `const m = await import(${JSON.stringify(module)});`,
          `const names = ${JSON.stringify(names)};`,
          `names.forEach((name, i) => test(name, () => {`,
          `  const failure = m["__peras_test_" + String(i)]();`,
          `  if (failure !== "") throw new Error(failure);`,
          `}));`,
        ].join("\n"),
        map: null,
      };
    },
  };
}
