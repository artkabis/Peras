#!/usr/bin/env node
// The command `perasc`, for a terminal or a script: it runs the native
// binary with the same arguments and gives back its exit code.
import { spawnSync } from "node:child_process";
import process from "node:process";
import { binary } from "../index.mjs";

const r = spawnSync(binary(), process.argv.slice(2), { stdio: "inherit" });
if (r.error) throw r.error;
process.exitCode = r.status ?? 1;
