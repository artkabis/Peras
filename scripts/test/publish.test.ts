// Finding F337: the plugins exported `./src/index.ts`, which Node refuses
// under `node_modules`, and packed their tests. Each is packed as npm would
// publish it, unpacked into a project's `node_modules`, and imported by Node.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..", "..");
const work = mkdtempSync(join(tmpdir(), "peras-publish-"));
afterAll(() => {
  rmSync(work, { recursive: true, force: true });
});

/** Runs a program, throwing when it does not start or fails. */
function run(cwd: string, program: string, args: string[]): string {
  const r = spawnSync(program, args, { cwd, encoding: "utf8" });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${program} ${args.join(" ")}: ${r.stdout}${r.stderr}`);
  return r.stdout;
}

describe.each(["vite-plugin-peras", "vitest-peras"])("%s, packed", (name) => {
  it("holds its JavaScript and declarations alone, and Node imports it", () => {
    const packs = join(work, `${name}-pack`);
    mkdirSync(packs);
    run(join(root, "packages", name), "pnpm", ["pack", "--pack-destination", packs]);
    const [tgz] = readdirSync(packs);
    if (tgz === undefined) throw new Error("nothing packed");
    const listed = run(packs, "tar", ["tzf", tgz]).trim().split("\n").sort();
    expect(listed).toEqual([
      "package/dist/index.d.ts",
      "package/dist/index.js",
      "package/package.json",
    ]);
    const app = join(work, `${name}-app`);
    const into = join(app, "node_modules", name);
    mkdirSync(into, { recursive: true });
    writeFileSync(join(app, "package.json"), '{ "type": "module" }\n');
    run(into, "tar", ["xzf", join(packs, tgz), "--strip-components=1"]);
    const said = run(app, process.execPath, [
      "--input-type=module",
      "-e",
      `const m = await import(${JSON.stringify(name)}); console.log(typeof m.default);`,
    ]);
    expect(said.trim()).toBe("function");
  }, 60_000);
});
