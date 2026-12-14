#!/usr/bin/env node
// The command `perasc` (B2): starts the module at each call. Node marks its
// WASI experimental; that one warning is not shown at each call.
const warn = process.emitWarning.bind(process);
process.emitWarning = (/** @type {string | Error} */ w, /** @type {any[]} */ ...rest) => {
  if (!String(w).startsWith("WASI is an experimental")) warn(w, ...rest);
};
const { run } = await import("../index.mjs");
process.exitCode = (await run(process.argv.slice(2), { inherit: true })).status;
