import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Plugin } from "vite";

/** Extension of owned modules, compiled to WebAssembly. */
export const OWNED_EXTENSION = ".peras";
/** Extension of managed modules, compiled to JavaScript. */
export const MANAGED_EXTENSION = ".apeiron";
/**
 * Lines of the loader written by `perasc build`, pinned by the tests of
 * `perasc-codegen-wasm`. The plugin keeps the imports (the debug allocator, for
 * a module that uses the heap) and the exports, and loads the module its own way
 * in between.
 */
export const IMPORTS_MARKER = "// perasc:imports";
export const LOAD_MARKER = "// perasc:load (needs `$imports`)";
export const EXPORTS_MARKER = "// perasc:exports (needs `$instance`)";

/** The mode of a Peras source module, set by its file extension. */
export type Mode = "owned" | "managed";

/** Returns the mode of a module id, or `null` if it is not a Peras source file. */
export function modeOf(id: string): Mode | null {
  const path = pathOf(id);
  if (path.endsWith(OWNED_EXTENSION)) return "owned";
  if (path.endsWith(MANAGED_EXTENSION)) return "managed";
  return null;
}

/**
 * What Vite 7 builds for by default. A Peras module is awaited by those that
 * import it, and Vite 6 builds by default for browsers that cannot wait at the
 * top of a module: `vite build` stopped there (finding F439).
 */
const TARGET = ["chrome107", "edge107", "firefox104", "safari16"];

/** A module id without Vite's query string. */
function pathOf(id: string): string {
  return id.split("?", 1)[0] ?? id;
}

/** Options of the plugin. */
export interface PerasOptions {
  /**
   * The `perasc` executable. Default: the `PERASC` environment variable, then
   * the native binary of the package `perasc` installed in the project
   * (decision 0062), then `perasc` on the `PATH`.
   */
  perasc?: string;
  /** Language of the diagnostics. Default: chosen by `perasc` from the environment. */
  lang?: "en" | "fr";
  /**
   * Write `name.d.peras.ts` next to each `name.peras`, so that TypeScript knows its
   * exports (with `allowArbitraryExtensions`). Default: `true`.
   */
  dts?: boolean;
  /**
   * The allocator of modules that use the heap: `debug` catches every memory
   * bug, `tlsf` allocates in bounded time. Default: `debug` for the dev server,
   * `tlsf` for `vite build`.
   */
  allocator?: "debug" | "tlsf";
  /**
   * WebAssembly SIMD, in loops whose turns are independent and in the runtime:
   * faster, but the module does not load in engines without it (Safari before
   * 16.4), where its loader says so. `false` builds without it. Default: `true`.
   */
  simd?: boolean;
  /**
   * Runs `parallel for` loops on several threads where the page is
   * cross-origin isolated, and on one thread elsewhere, with the same
   * results (decision 0007). The dev server then sends the two headers that
   * isolate a page; in production, the server must send them. `true` builds
   * every module so; a function chooses by the file's path, so that a page
   * keeps its other modules as they are. Default: `false`.
   */
  threads?: boolean | ((file: string) => boolean);
}

/**
 * The `perasc` a project builds with, when no option names one: the
 * `PERASC` environment variable, then the native binary of the package
 * `perasc` installed in the project, called by its path rather than through
 * its command, which would start Node at each file (decision 0062), then
 * `perasc` on the `PATH`. A package `perasc` with no binary for this system
 * says so.
 */
export async function findPerasc(root: string): Promise<string> {
  const fromEnv = process.env.PERASC;
  if (fromEnv !== undefined && fromEnv !== "") return fromEnv;
  let entry: string;
  try {
    entry = createRequire(join(root, "package.json")).resolve("perasc");
  } catch {
    return "perasc";
  }
  const found = (await import(pathToFileURL(entry).href)) as { binary?: () => string };
  if (typeof found.binary !== "function") return "perasc";
  return found.binary();
}

/** Whether `file` is built with threads under `options`. */
export function threadsFor(file: string, options: PerasOptions): boolean {
  return typeof options.threads === "function" ? options.threads(file) : options.threads === true;
}

/** A compiled `.peras` module. */
export interface Compiled {
  /** The WebAssembly module. */
  wasm: Uint8Array;
  /** The JavaScript that defines `$imports`, the module's imports. */
  imports: string;
  /** The JavaScript that turns `$instance` into the module's exports. */
  exports: string;
  /** TypeScript declarations of the exports. */
  dts: string;
  /**
   * The `.peras` files the module was compiled from: the file itself and those
   * it imports, through the files they import (decision 0022).
   */
  inputs: string[];
}

/**
 * Where a diagnostic points, line and column from 1. Vite shows the column as
 * given and passes it to the editor, which counts from 1, so it matches the
 * `file:line:column` of the excerpt below it.
 */
export interface Location {
  file: string;
  line: number;
  column: number;
}

/** A compilation that failed: the source has errors, or `perasc` could not run. */
export class PerasError extends Error {
  /** The first error of the source, when there is one. */
  readonly loc: Location | undefined;
  /** Every diagnostic, rendered by `perasc` with excerpt, cause and fix. */
  readonly frame: string | undefined;

  constructor(message: string, loc?: Location, frame?: string) {
    super(message);
    this.name = "PerasError";
    this.loc = loc;
    this.frame = frame;
  }
}

/** The part of `perasc --json` output the plugin reads. */
interface Report {
  errorCount: number;
  /** For `perasc build`, the files the module was compiled from (decision 0022). */
  inputs?: string[];
  files: {
    path: string;
    diagnostics: {
      code: string;
      message: { text: string };
      labels: { primary: boolean; range: { start: { line: number; column: number } } }[];
    }[];
  }[];
}

interface Run {
  code: number;
  stdout: string;
  stderr: string;
}

/** Runs a program without a shell: a file name can never become a command. */
function run(program: string, args: string[]): Promise<Run> {
  return new Promise((resolve, reject) => {
    execFile(program, args, { maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error === null) {
        resolve({ code: 0, stdout, stderr });
      } else if (typeof error.code === "number") {
        resolve({ code: error.code, stdout, stderr });
      } else if (error.code === "ENOENT") {
        reject(
          new PerasError(
            `vite-plugin-peras: \`${program}\` was not found. Install the package \`perasc\` ` +
              "(npm install --save-dev perasc), or set the `perasc` option or the PERASC " +
              "environment variable to the path of the compiler.",
          ),
        );
      } else {
        reject(new PerasError(`vite-plugin-peras: could not run \`${program}\`: ${error.message}`));
      }
    });
  });
}

/** The first error of a `--json` report, located for Vite. */
export function firstError(report: Report): { summary: string; loc: Location | undefined } {
  for (const file of report.files) {
    const diagnostic = file.diagnostics[0];
    if (diagnostic === undefined) continue;
    const label = diagnostic.labels.find((l) => l.primary) ?? diagnostic.labels[0];
    const start = label?.range.start;
    return {
      summary: `${diagnostic.code}: ${diagnostic.message.text}`,
      loc: start && { file: file.path, line: start.line, column: start.column },
    };
  }
  return { summary: `${String(report.errorCount)} error(s)`, loc: undefined };
}

/**
 * Runs `perasc build` on `file` into `out`, with `extra` arguments; throws a
 * `PerasError` when the source has errors or `perasc` fails. Gives the files
 * the module was compiled from.
 */
async function perascBuild(
  file: string,
  out: string,
  extra: string[],
  options: PerasOptions,
): Promise<string[]> {
  const perasc = options.perasc ?? process.env.PERASC ?? "perasc";
  const lang = options.lang === undefined ? [] : ["--lang", options.lang];
  const built = await run(perasc, ["build", file, "--out", out, "--json", ...lang, ...extra]);
  if (built.code === 1) {
    const { summary, loc } = firstError(JSON.parse(built.stdout) as Report);
    // The same errors, rendered as in a terminal, for the overlay.
    const rendered = await run(perasc, [
      "build",
      file,
      "--out",
      out,
      "--color",
      "never",
      ...lang,
      ...extra,
    ]);
    throw new PerasError(summary, loc, rendered.stderr.trimEnd());
  }
  if (built.code !== 0) {
    const kind = built.code === 3 ? "a compiler bug" : "a failure";
    throw new PerasError(
      `vite-plugin-peras: \`perasc build\` stopped on ${kind}:\n${built.stderr}`,
    );
  }
  const report = JSON.parse(built.stdout) as Report;
  return (report.inputs ?? [file]).map((input) => resolve(input));
}

/** Compiles one `.peras` file with `perasc build`, the direct backend. */
export async function compile(file: string, options: PerasOptions = {}): Promise<Compiled> {
  const allocator = options.allocator === undefined ? [] : ["--allocator", options.allocator];
  const simd = options.simd === false ? ["--simd", "off"] : [];
  const threads = threadsFor(file, options) ? ["--threads", "on"] : [];
  const out = await mkdtemp(join(tmpdir(), "peras-"));
  try {
    const inputs = await perascBuild(file, out, [...allocator, ...simd, ...threads], options);
    const stem = basename(file, OWNED_EXTENSION);
    const [wasm, loader, dts] = await Promise.all([
      readFile(join(out, `${stem}.wasm`)),
      readFile(join(out, `${stem}.js`), "utf8"),
      readFile(join(out, `${stem}.d.ts`), "utf8"),
    ]);
    return { wasm, ...splitLoader(loader), dts, inputs };
  } finally {
    await rm(out, { recursive: true, force: true });
  }
}

/** A compiled `.apeiron` module. */
export interface CompiledManaged {
  /** The ES module; its imports of `.peras` files are kept, for Vite to load. */
  js: string;
  /** TypeScript declarations of its exports. */
  dts: string;
  /** The `.peras` and `.apeiron` files it imports, as written:
   * `./stats.peras`, `./store.apeiron` (decision 0080). */
  imports: string[];
}

/** Compiles one `.apeiron` file to JavaScript with `perasc build`. */
export async function compileManaged(
  file: string,
  options: PerasOptions = {},
): Promise<CompiledManaged> {
  const out = await mkdtemp(join(tmpdir(), "peras-"));
  try {
    // The debug allocator's build also detects leaked resources.
    const allocator = options.allocator === undefined ? [] : ["--allocator", options.allocator];
    await perascBuild(file, out, ["--imports", "source", ...allocator], options);
    const stem = basename(file, MANAGED_EXTENSION);
    const [js, dts] = await Promise.all([
      readFile(join(out, `${stem}.js`), "utf8"),
      readFile(join(out, `${stem}.d.ts`), "utf8"),
    ]);
    const imports = [...js.matchAll(/^import \{[^}]*\} from "([^"]+\.(?:peras|apeiron))";$/gm)].map(
      (m) => m[1] ?? "",
    );
    return { js, dts, imports };
  } finally {
    await rm(out, { recursive: true, force: true });
  }
}

/** The imports and the exports of a loader written by `perasc build`. */
export function splitLoader(loader: string): { imports: string; exports: string } {
  const imports = loader.indexOf(IMPORTS_MARKER);
  const load = loader.indexOf(LOAD_MARKER);
  const exports = loader.indexOf(EXPORTS_MARKER);
  if (imports < 0 || load < imports || exports < load) {
    throw new PerasError("vite-plugin-peras: this perasc writes loaders it does not understand.");
  }
  return { imports: loader.slice(imports, load), exports: loader.slice(exports) };
}

/**
 * The JavaScript module Vite serves for a `.peras` file. `wasmUrl` is an
 * expression giving the URL of the `.wasm` file; without it, the module is
 * inlined, which the dev server uses.
 */
export function moduleCode(compiled: Compiled, wasmUrl?: string): string {
  // A module built with threads is patched before it is compiled, to share
  // its memory where the page can: it is not compiled while it downloads.
  const threads = compiled.imports.includes("const $patch =");
  const patched = (bytes: string): string => (threads ? `$patch(${bytes})` : bytes);
  const load =
    wasmUrl === undefined
      ? `const $bytes = Uint8Array.from(atob(${JSON.stringify(Buffer.from(compiled.wasm).toString("base64"))}), (c) => c.charCodeAt(0));
const { instance: $instance } = await WebAssembly.instantiate(${patched("$bytes")}, $imports);`
      : `const $response = await fetch(${wasmUrl});
if (!$response.ok) throw new Error(\`Peras: cannot load \${$response.url} (\${$response.status})\`);
// Compiled while it downloads, when the server labels it as WebAssembly.
const { instance: $instance } = ${threads ? "false" : '$response.headers.get("content-type")?.startsWith("application/wasm")'}
  ? await WebAssembly.instantiateStreaming($response, $imports)
  : await WebAssembly.instantiate(${patched("await $response.arrayBuffer()")}, $imports);`;
  return `${compiled.imports}${load}\n${compiled.exports}`;
}

/**
 * Writes `name.d.peras.ts` next to `name.peras`, or `name.d.apeiron.ts` next
 * to `name.apeiron`, only when it changes.
 */
async function writeDeclarations(file: string, dts: string): Promise<void> {
  const extension = file.endsWith(MANAGED_EXTENSION) ? MANAGED_EXTENSION : OWNED_EXTENSION;
  const target = join(dirname(file), `${basename(file, extension)}.d${extension}.ts`);
  const header = `// Generated by vite-plugin-peras from the ${extension} file. Do not edit.`;
  const text = dts.startsWith("// Generated by perasc.")
    ? dts.replace("// Generated by perasc.", header)
    : `${header}\n${dts}`;
  const current = await readFile(target, "utf8").catch(() => null);
  if (current !== text) await writeFile(target, text);
}

/**
 * Compiles imported `.peras` modules to WebAssembly with the direct backend of
 * `perasc`, and `.apeiron` modules to JavaScript; no Rust toolchain is needed. An error in the source is shown in the
 * overlay of the dev server and fails `vite build`. The dev server links the
 * debug allocator, `vite build` the TLSF one.
 */
export default function peras(options: PerasOptions = {}): Plugin {
  let building = false;
  let perasc = options.perasc;
  // Nothing is written in an installed package (decision 0091).
  const declared = (file: string): boolean =>
    (options.dts ?? true) && !/[\\/]node_modules[\\/]/.test(file);
  return {
    name: "vite-plugin-peras",
    enforce: "pre",
    config(config) {
      // Vite says its version to its plugins from 7 on.
      const { meta } = (this as { meta?: { viteVersion?: string } } | undefined) ?? {};
      if (meta?.viteVersion !== undefined || config.build?.target !== undefined) return null;
      return { build: { target: TARGET } };
    },
    async configResolved(config) {
      building = config.command === "build";
      perasc ??= await findPerasc(config.root);
    },
    // Threads need a cross-origin isolated page: the dev server isolates it.
    configureServer(server) {
      if (options.threads === undefined || options.threads === false) return;
      server.middlewares.use((_request, response, next) => {
        response.setHeader("Cross-Origin-Opener-Policy", "same-origin");
        response.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
        next();
      });
    },
    async load(id) {
      const mode = modeOf(id);
      if (mode === null) return null;
      const file = pathOf(id);
      // Vite's bundler watches the files it reads, not those a plugin loads:
      // without this, a change of the file itself rebuilds nothing in watch.
      this.addWatchFile(file);
      let compiled: Compiled;
      try {
        if (mode === "managed") {
          const managed = await compileManaged(file, {
            ...options,
            ...(perasc !== undefined && { perasc }),
            allocator: options.allocator ?? (building ? "tlsf" : "debug"),
          });
          // Its checks read the signatures of the modules it imports.
          for (const from of managed.imports) this.addWatchFile(join(dirname(file), from));
          if (declared(file)) await writeDeclarations(file, managed.dts);
          return managed.js;
        }
        compiled = await compile(file, {
          ...options,
          ...(perasc !== undefined && { perasc }),
          allocator: options.allocator ?? (building ? "tlsf" : "debug"),
        });
        // The files it imports are compiled into it: a change rebuilds it.
        for (const input of compiled.inputs) if (input !== file) this.addWatchFile(input);
      } catch (error) {
        if (!(error instanceof PerasError)) throw error;
        // Vite shows `frame` under the message in its overlay.
        return this.error({
          message: error.message,
          id: file,
          ...(error.loc && { loc: error.loc }),
          ...(error.frame !== undefined && { frame: error.frame }),
        });
      }
      if (declared(file)) await writeDeclarations(file, compiled.dts);
      if (!building) return moduleCode(compiled);
      const reference = this.emitFile({
        type: "asset",
        name: `${basename(file, OWNED_EXTENSION)}.wasm`,
        source: compiled.wasm,
      });
      return moduleCode(compiled, `import.meta.ROLLUP_FILE_URL_${reference}`);
    },
  };
}
