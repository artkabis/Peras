#!/usr/bin/env node
// create-peras, option c2 of decision 0071: a new project written from the
// texts held in this file, with Node's own modules alone; nothing to copy.
//
// Usage: pnpm create peras <folder> [--from <the Peras repository>]
//   --from: the packages linked from that repository (`link:`) and its
//   `target/release/perasc`, until they are published on npm.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";

/** Each file of the project: its path and its text. @type {[string, string][]} */
const files = [
  [".gitignore", "node_modules/\ndist/\n*.d.peras.ts\n"],
  [
    "README.md",
    "# Peras app\n\nMade by `create-peras`: a function written in Peras, compiled to WebAssembly by\n`vite-plugin-peras`, its tests run by Vitest through `vitest-peras`.\n\n```sh\npnpm install\npnpm dev      # the page, rebuilt when you save\npnpm test     # the test blocks of src/*.peras\npnpm build    # dist/, failing on any error\n```\n\n`perasc` is read from the `PERASC` environment variable, else from `vite.config.ts` and\n`vitest.config.ts`. Write your Peras in `src/`; the guide is at\nhttps://github.com/artkabis/Peras/blob/main/docs/en/guide/getting-started.md.\n",
  ],
  [
    "index.html",
    '<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1" />\n    <title>Peras app</title>\n    <link rel="icon" href="data:," />\n    <style>\n      :root {\n        color-scheme: light dark;\n        font-family: system-ui, sans-serif;\n      }\n      main {\n        max-width: 40rem;\n        margin: 0 auto;\n        padding: 3rem 1rem;\n      }\n    </style>\n  </head>\n  <body>\n    <main>\n      <h1>Peras app</h1>\n      <p id="result">\u2026</p>\n    </main>\n    <script type="module" src="/src/main.ts"></script>\n  </body>\n</html>\n',
  ],
  [
    "package.json",
    '{\n  "name": "peras-app",\n  "version": "0.0.0",\n  "private": true,\n  "type": "module",\n  "scripts": {\n    "dev": "vite",\n    "build": "vite build",\n    "preview": "vite preview",\n    "test": "vitest run",\n    "check": "tsc --noEmit && vitest run"\n  },\n  "devDependencies": {\n    "@types/node": "26.6.6",\n    "typescript": "6.0.3",\n    "vite": "8.3.5",\n    "vite-plugin-peras": "0.3.0",\n    "vitest": "5.1.0",\n    "vitest-peras": "0.3.0"\n  }\n}\n',
  ],
  [
    "pnpm-workspace.yaml",
    "# Never install a version published less than 24 hours ago: most compromised\n# releases are caught and unpublished within that window.\nminimumReleaseAge: 1440\n",
  ],
  [
    "src/hello.peras",
    '// A function compiled to WebAssembly, imported by src/main.ts. Its `test`\n// blocks run with `pnpm test` and are left out of the module that ships.\nexport fn square(n: i32): i32 {\n  return n * n;\n}\n\ntest "a square" {\n  expect(square(12)).toBe(144);\n}\n',
  ],
  [
    "src/main.ts",
    'import { square } from "./hello.peras";\n\nconst result = document.getElementById("result");\nif (result !== null) result.textContent = `square(12) = ${String(square(12))}`;\n',
  ],
  [
    "tsconfig.json",
    '{\n  "compilerOptions": {\n    "target": "ES2024",\n    "module": "ESNext",\n    "moduleResolution": "Bundler",\n    "lib": ["ES2024", "DOM", "DOM.Iterable"],\n    "types": ["node", "vite/client"],\n    "strict": true,\n    "noUncheckedIndexedAccess": true,\n    "exactOptionalPropertyTypes": true,\n    "verbatimModuleSyntax": true,\n    "isolatedModules": true,\n    "allowArbitraryExtensions": true,\n    "skipLibCheck": true,\n    "noEmit": true\n  },\n  "include": ["src", "vite.config.ts", "vitest.config.ts"]\n}\n',
  ],
  [
    "vite.config.ts",
    'import { defineConfig } from "vite";\nimport peras from "vite-plugin-peras";\n\n// `perasc` from the PERASC environment variable, else the one named here.\nconst perasc = process.env.PERASC ?? "perasc";\n\nexport default defineConfig({\n  plugins: [peras({ perasc })],\n});\n',
  ],
  [
    "vitest.config.ts",
    'import { defineConfig } from "vitest/config";\nimport perasTests from "vitest-peras";\n\n// `perasc` from the PERASC environment variable, else the one named here.\nconst perasc = process.env.PERASC ?? "perasc";\n\n// The `test` blocks of every .peras file run as Vitest\'s tests.\nexport default defineConfig({\n  plugins: [perasTests({ perasc })],\n  test: { include: ["src/**/*.peras", "src/**/*.apeiron"] },\n});\n',
  ],
];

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
  const repo = options.from === undefined ? undefined : resolve(options.from);
  for (const [path, text] of files) {
    let written = text;
    if (path === "package.json") {
      const parsed = /** @type {unknown} */ (JSON.parse(text));
      const pkg = /** @type {{ name: string, devDependencies: Record<string, string> }} */ (parsed);
      pkg.name = basename(target)
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, "-");
      if (repo !== undefined) {
        for (const name of ["vite-plugin-peras", "vitest-peras"]) {
          pkg.devDependencies[name] = `link:${relative(target, join(repo, "packages", name))}`;
        }
      }
      written = `${JSON.stringify(pkg, null, 2)}\n`;
    } else if (repo !== undefined && path.endsWith(".config.ts")) {
      const perasc = JSON.stringify(join(repo, "target", "release", "perasc"));
      written = text.replace('process.env.PERASC ?? "perasc"', `process.env.PERASC ?? ${perasc}`);
    }
    mkdirSync(dirname(join(target, path)), { recursive: true });
    writeFileSync(join(target, path), written);
  }
  return files.map(([path]) => path);
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === import.meta.filename) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--from");
  const from = at >= 0 ? args[at + 1] : undefined;
  const folder = args.find((arg, i) => !arg.startsWith("--") && (at < 0 || i !== at + 1));
  if (folder === undefined) {
    console.error("Usage: pnpm create peras <folder> [--from <the Peras repository>]");
    process.exit(2);
  }
  const written = create(folder, from === undefined ? {} : { from });
  console.log(`${String(written.length)} files written in ${folder}. Next:`);
  console.log(`  cd ${folder}\n  pnpm install\n  pnpm test && pnpm dev`);
}
