// What npm would publish, staged as the release stages it (decision 0062,
// scripts/npm-stage.mjs), packed by npm, unpacked into a project's
// `node_modules` and imported by Node. Finding F337: the plugins exported
// `./src/index.ts`, which Node refuses under `node_modules`, and packed their
// tests. scripts/npm-trial.mjs goes further, with the compiler and the network.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { folders, pack, readmeForNpm, stagePackage } from "../npm-stage.mjs";

const work = mkdtempSync(join(tmpdir(), "peras-publish-"));
const app = join(work, "app");
const archives: Record<string, string> = {};
beforeAll(() => {
  mkdirSync(app);
  writeFileSync(join(app, "package.json"), '{ "type": "module" }\n');
  for (const folder of folders) {
    const name = basename(folder);
    stagePackage(folder, join(work, name));
    archives[name] = pack(join(work, name), join(work, "archives"));
    const into = join(app, "node_modules", name);
    mkdirSync(into, { recursive: true });
    run(into, "tar", ["xzf", archives[name], "--strip-components=1"]);
  }
}, 60_000);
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

/** The files of an archive, the four every package has left out. */
function files(name: string): string[] {
  const all = ["LICENSE-APACHE", "LICENSE-MIT", "README.md", "package.json"];
  const listed = run(work, "tar", ["tzf", archives[name] ?? ""])
    .trim()
    .split("\n")
    .map((file) => file.replace("package/", ""))
    .sort();
  expect(listed).toEqual(expect.arrayContaining(all));
  return listed.filter((file) => !all.includes(file));
}

/** Runs code in the project, as `perasc`'s own `binary()` would be called on `system`. */
function onSystem(system: string, setup = ""): { status: number | null; stderr: string } {
  const [platform, arch] = system.split("-");
  const code = `
    Object.defineProperty(process, "platform", { value: ${JSON.stringify(platform)} });
    Object.defineProperty(process, "arch", { value: ${JSON.stringify(arch)} });
    ${setup}
    await import("./node_modules/perasc/bin/perasc.mjs");`;
  return spawnSync(process.execPath, ["--input-type=module", "-e", code], {
    cwd: app,
    encoding: "utf8",
  });
}

describe("a package as npm would publish it", () => {
  it.each(["vite-plugin-peras", "vitest-peras"])("%s is imported by Node", (name) => {
    expect(files(name)).toEqual(["dist/index.d.ts", "dist/index.js"]);
    const said = run(app, process.execPath, [
      "--input-type=module",
      "-e",
      `const m = await import(${JSON.stringify(name)}); console.log(typeof m.default);`,
    ]);
    expect(said.trim()).toBe("function");
  });

  it("holds what it needs and nothing else", () => {
    expect(files("perasc")).toEqual(["bin/perasc.mjs", "index.mjs"]);
    expect(files("peras")).toEqual(["perasc.mjs"]);
    expect(files("random-peras")).toEqual(["src/index.peras"]);
    expect(files("framebuffer-peras")).toEqual(["src/index.peras"]);
    expect(files("dates-peras")).toEqual(["src/index.apeiron", "src/index.peras", "src/zone.js"]);
    // npm leaves a file named .gitignore out: it travels without its dot.
    expect(files("create-peras")).toContain("template/gitignore");
  });

  it("has a README without a relative link, nor the lines of a package not published", () => {
    const text = `a\n\n<!-- not published -->\n\n_Not published._\n\n<!-- /not published -->\n\n[b](../../docs/en/guide/basics.md#x)\n`;
    expect(readmeForNpm(text, "packages/random-peras")).toBe(
      "a\n\n[b](https://github.com/artkabis/Peras/blob/main/docs/en/guide/basics.md#x)\n",
    );
    expect(() => readmeForNpm("[b](nowhere.md)", "packages/random-peras")).toThrow("nowhere.md");
  });
});

describe("the command perasc, its binary not there", () => {
  it("says the systems that have one", () => {
    const r = onSystem("freebsd-x64");
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(
      /^perasc: no binary is published for freebsd-x64 \(linux-x64, .*\.\n$/,
    );
  });

  it("names musl on Alpine", () => {
    const r = onSystem("linux-x64", "process.report.getReport = () => ({ header: {} });");
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/^perasc: its binary for Linux needs glibc, .* Alpine .*\.\n$/);
  });

  it("says what an install left out", () => {
    const r = onSystem(
      "linux-arm64",
      "process.report.getReport = () => ({ header: { glibcVersionRuntime: '2.39' } });",
    );
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(
      /^perasc: the package @peras-lang\/perasc-linux-arm64 is not installed\. .* install again here\.\n$/,
    );
  });

  it("says, on a Mac, that Node and the package manager may not be of one processor", () => {
    const r = onSystem("darwin-x64");
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(
      /perasc-darwin-x64 is not installed\..* This Node is for x64: the package manager must be too\.\n$/,
    );
  });
});
