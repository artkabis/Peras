// Finding F323: a script whose program is missing said only `undefined`,
// for `spawnSync` gives no status and no stderr then, only `r.error`. Every
// script that tests a status first throws `r.error`, which names the path.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const scripts = join(import.meta.dirname, "..");

describe("a program that does not start", () => {
  it("is named by r.error, not by its status or stderr", () => {
    const missing = join(scripts, "no-such-program");
    const r = spawnSync(missing, [], { encoding: "utf8" });
    expect(r.status).toBeNull();
    expect(r.error?.message).toContain(missing);
  });

  it("is thrown by every script before it reads a status", () => {
    const unchecked: string[] = [];
    for (const name of readdirSync(scripts).filter((f) => f.endsWith(".mjs"))) {
      const lines = readFileSync(join(scripts, name), "utf8").split("\n");
      lines.forEach((line, i) => {
        if (/^\s*if \(r\.status !== 0\) throw/.test(line) && !lines[i - 1]?.includes("r.error"))
          unchecked.push(`${name}:${String(i + 1)}`);
      });
    }
    expect(unchecked).toEqual([]);
  });
});
