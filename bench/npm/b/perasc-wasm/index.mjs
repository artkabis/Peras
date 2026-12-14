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
 * Runs `perasc` with `args` in `cwd`, the only folder it can read or write.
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
      args: ["perasc", ...args],
      env: { PERAS_LANG: process.env.PERAS_LANG ?? "en", NO_COLOR: process.env.NO_COLOR ?? "" },
      preopens: { [cwd]: cwd, ".": cwd },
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
