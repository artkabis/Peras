#!/usr/bin/env node
// The command `perasc`: the native binary of this system when its package is
// installed, the WebAssembly module of perasc-wasm otherwise.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const file = process.platform === "win32" ? "perasc.exe" : "perasc";
/** @type {string | undefined} */
let native;
try {
  native = require.resolve(`perasc-${process.platform}-${process.arch}/${file}`);
} catch {
  native = undefined;
}
if (native === undefined) {
  const warn = process.emitWarning.bind(process);
  process.emitWarning = (/** @type {string | Error} */ w, /** @type {any[]} */ ...rest) => {
    if (!String(w).startsWith("WASI is an experimental")) warn(w, ...rest);
  };
  const { run } = await import("perasc-wasm");
  process.exitCode = (await run(process.argv.slice(2), { inherit: true })).status;
} else {
  const r = spawnSync(native, process.argv.slice(2), { stdio: "inherit" });
  if (r.error) throw r.error;
  process.exitCode = r.status ?? 1;
}
