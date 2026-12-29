#!/usr/bin/env node
// The command `perasc`, for a terminal or a script: it runs the native
// binary with the same arguments and gives back its exit code.
import { spawnSync } from "node:child_process";
import process from "node:process";
import { binary } from "../index.mjs";

try {
  const r = spawnSync(binary(), process.argv.slice(2), { stdio: "inherit" });
  if (r.error) throw r.error;
  process.exitCode = r.status ?? 1;
} catch (error) {
  // What to do about it, without the lines of Node's own files.
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
