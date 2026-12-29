import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import peras, { findPerasc } from "../src/index.ts";

// Decision 0062, A: a project that installs the package `perasc` builds
// with its native binary, found by its path, without PERASC nor `perasc`
// on the PATH. The package of the binary is staged as the release stages
// it (scripts/npm-stage.mjs), from the release perasc of this checkout.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const native = join(root, "target", "release", "perasc");
const system = `${process.platform}-${process.arch}`;
const work = mkdtempSync(join(tmpdir(), "peras-package-"));
const saved = process.env.PERASC;

/** A project with the package `perasc`, and its binary's package or not. */
function project(name: string, withBinary: boolean): string {
  const app = join(work, name);
  const modules = join(app, "node_modules");
  mkdirSync(join(app, "src"), { recursive: true });
  cpSync(join(root, "npm", "perasc"), join(modules, "perasc"), {
    recursive: true,
    filter: (f) => !f.endsWith("tsconfig.json"),
  });
  if (withBinary) {
    const r = spawnSync(
      process.execPath,
      [
        join(root, "scripts", "npm-stage.mjs"),
        "--system",
        system,
        "--binary",
        native,
        "--out",
        join(modules, "@peras-lang", `perasc-${system}`),
      ],
      { encoding: "utf8" },
    );
    if (r.error) throw r.error;
    if (r.status !== 0) throw new Error(r.stderr);
  }
  writeFileSync(join(app, "package.json"), '{ "name": "app", "type": "module" }\n');
  writeFileSync(
    join(app, "src", "square.peras"),
    "export fn square(n: i32): i32 {\n  return n * n;\n}\n",
  );
  writeFileSync(
    join(app, "src", "main.ts"),
    'import { square } from "./square.peras";\nconsole.log(square(12));\n',
  );
  writeFileSync(join(app, "index.html"), '<script type="module" src="/src/main.ts"></script>\n');
  return app;
}

beforeAll(() => {
  delete process.env.PERASC;
});
afterAll(() => {
  if (saved === undefined) delete process.env.PERASC;
  else process.env.PERASC = saved;
  rmSync(work, { recursive: true, force: true });
});

describe.runIf(system === "linux-x64")("the package perasc", () => {
  it("gives the path of its system's binary", async () => {
    const app = project("found", true);
    await expect(findPerasc(app)).resolves.toBe(
      join(app, "node_modules", "@peras-lang", `perasc-${system}`, "perasc"),
    );
  });

  it("builds a project through Vite with no PERASC", async () => {
    const app = project("built", true);
    await build({
      root: app,
      configFile: false,
      logLevel: "silent",
      plugins: [peras()],
      build: { outDir: join(app, "dist") },
    });
    const assets = readdirSync(join(app, "dist", "assets"));
    expect(assets.some((f) => f.endsWith(".wasm"))).toBe(true);
  });

  it("says which package is missing when its binary is not installed", async () => {
    const app = project("missing", false);
    await expect(findPerasc(app)).rejects.toThrow(`@peras-lang/perasc-${system} is not installed`);
  });

  it("falls back to the PATH in a project without it", async () => {
    const app = join(work, "none");
    mkdirSync(app, { recursive: true });
    await expect(findPerasc(app)).resolves.toBe("perasc");
  });
});
