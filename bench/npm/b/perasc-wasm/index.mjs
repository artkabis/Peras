// Option B of decision 0062: `perasc` built for wasm32-wasip1, run by Node's
// own WASI. The module is compiled once per process (B1 calls `run` at each
// build); WASI sees the folder it is given and nothing more.
import { closeSync, openSync, readFileSync, rmSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { WASI } from "node:wasi";

/** @type {Promise<WebAssembly.Module> | undefined} */
let compiled;

/** The compiled module, once per process. */
export function module() {
  compiled ??= WebAssembly.compile(readFileSync(new URL("./perasc.wasm", import.meta.url)));
  return compiled;
}

/**
/** Options of perasc that take a value; the one that names a folder. */
const valued = new Set([
  "--lang",
  "--backend",
  "--out",
  "--allocator",
  "--simd",
  "--threads",
  "--link",
  "--imports",
  "--color",
]);

/**
 * The arguments with every path made absolute from `cwd`: WASI resolves an
 * absolute path against the folders it was given, and a relative one does
 * not reach the host's current folder (finding F340).
 * @param {string[]} args @param {string} cwd
 */
export function absolute(args, cwd) {
  const [command, ...rest] = args;
  if (!["build", "check", "fmt"].includes(command ?? "")) return args;
  /** @type {string[]} */
  const out = [command ?? ""];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i] ?? "";
    if (valued.has(a)) {
      const v = rest[i + 1] ?? "";
      out.push(a, a === "--out" ? resolve(cwd, v) : v);
      i++;
    } else out.push(a.startsWith("-") ? a : resolve(cwd, a));
  }
  return out;
}

/**
 * Runs `perasc` with `args` as if in `cwd`. WASI is given the root, each
 * path absolute, as the native binary reads and writes where it is told.
 * With `inherit`, its output goes to this process's; otherwise it is returned.
 * @param {string[]} args
 * @param {{ cwd?: string, inherit?: boolean }} [o]
 * @returns {Promise<{ status: number, stdout: string, stderr: string }>}
 */
export async function run(args, o = {}) {
  const cwd = resolve(o.cwd ?? process.cwd());
  const temp = o.inherit ? undefined : mkdtempSync(join(tmpdir(), "perasc-"));
  const fds = temp
    ? [openSync(join(temp, "out"), "w+"), openSync(join(temp, "err"), "w+")]
    : [1, 2];
  try {
    const wasi = new WASI({
      version: "preview1",
      args: ["perasc", ...absolute(args, cwd)],
      env: { PERAS_LANG: process.env.PERAS_LANG ?? "en", NO_COLOR: process.env.NO_COLOR ?? "" },
      preopens: { "/": "/" },
      stdout: fds[0],
      stderr: fds[1],
      returnOnExit: true,
    });
    const instance = await WebAssembly.instantiate(
      await module(),
      /** @type {WebAssembly.Imports} */ (wasi.getImportObject()),
    );
    const status = wasi.start(instance);
    if (!temp) return { status, stdout: "", stderr: "" };
    return {
      status,
      stdout: readFileSync(join(temp, "out"), "utf8"),
      stderr: readFileSync(join(temp, "err"), "utf8"),
    };
  } finally {
    if (temp) {
      for (const fd of fds) closeSync(fd);
      rmSync(temp, { recursive: true, force: true });
    }
  }
}
