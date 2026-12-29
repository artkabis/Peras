import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";

const command = join(import.meta.dirname, "..", "index.mjs");
let here = "";
beforeEach(() => {
  here = mkdtempSync(join(tmpdir(), "create-peras-"));
});
afterEach(() => {
  rmSync(here, { recursive: true, force: true });
});

/** Starts the command as a package manager does, saying which one it is. */
function start(file: string, args: string[], agent: string) {
  return spawnSync(process.execPath, [file, ...args], {
    cwd: here,
    encoding: "utf8",
    env: { ...process.env, npm_config_user_agent: agent },
  });
}

// npm starts a command by a link to it in node_modules/.bin (finding F437:
// the project was not written, and nothing was said).
test("started by npm's link, it writes the project", () => {
  const link = join(here, "create-peras");
  symlinkSync(command, link);
  const r = start(link, ["my-app"], "npm/11.19.1 node/v24.22.3 linux x64 workspaces/false");
  expect(r.stderr).toBe("");
  expect(r.status).toBe(0);
  expect(existsSync(join(here, "my-app", "src", "hello.peras"))).toBe(true);
  expect(existsSync(join(here, "my-app", ".gitignore"))).toBe(true);
  expect(JSON.parse(readFileSync(join(here, "my-app", "package.json"), "utf8"))).toMatchObject({
    name: "my-app",
  });
  expect(r.stdout).toContain("npm install");
  expect(r.stdout).toContain("npm run dev");
});

test("it names the package manager that started it", () => {
  const r = start(command, ["my-app"], "pnpm/12.16.1 npm/? node/v24.22.3 linux x64");
  expect(r.stdout).toContain("pnpm install");
  expect(r.stdout).toContain("pnpm run dev");
});

test("a folder with something in it is left as it is, and said so", () => {
  writeFileSync(join(here, "mine.txt"), "mine");
  const r = start(command, ["."], "npm/11.19.1");
  expect(r.status).toBe(1);
  expect(r.stderr).toBe(". exists and is not empty\n");
  expect(existsSync(join(here, "package.json"))).toBe(false);
});

test("without a folder, it says how it is used", () => {
  const r = start(command, [], "npm/11.19.1");
  expect(r.status).toBe(2);
  expect(r.stderr).toContain("npm create peras <folder>");
});
