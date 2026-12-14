#!/usr/bin/env node
// The command `perasc`: runs the native binary with the same arguments.
import { spawnSync } from "node:child_process";
import { binary } from "../index.mjs";

const r = spawnSync(binary(), process.argv.slice(2), { stdio: "inherit" });
if (r.error) throw r.error;
process.exitCode = r.status ?? 1;
