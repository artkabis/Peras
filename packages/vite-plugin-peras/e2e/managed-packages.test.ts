import { execFile, spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { build, createServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import peras from "../src/index.ts";

// Decision 0091, a1: a managed module imports an installed package by its
// name, the half written for it, through `perasc build`, Vite's two ways and
// Vitest; the package copied, or a link as pnpm makes it.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");
const run = promisify(execFile);

const page = (from: string): string => `import { PlainDate, inZone } from "${from}";

export fn due(text: String): String {
  const date = PlainDate.parse(text);
  if (date.isNone()) return "none";
  return date.addDays(30).toIso();
}

export fn paris(ms: f64): String {
  const at = inZone(ms, "Europe/Paris");
  if (at.isNone()) return "none";
  return at.toIso();
}
`;
/** A second package, which imports the dates and gives one back. */
const agenda = `import { PlainDate } from "dates-peras";

export fn meeting(week: i32): Option<PlainDate> {
  return Some(PlainDate.fromEpochDays(20000 + week * 7));
}
`;
const through = `import { meeting } from "agenda";

export fn weekday(week: i32): i32 {
  const date = meeting(week);
  if (date.isNone()) return 0;
  return date.weekday();
}
`;
const draws = `import { roll } from "dice";

export fn dice(seed: i32): Array<i32> {
  return roll(seed);
}
`;
const dice = `import { Random } from "random-peras";

export fn roll(seed: i32): Array<i32> {
  let r = Random.new(seed);
  return Array.from({ length: 5 }, (_, i) => r.below(6) + 1);
}
`;

interface Page {
  due(text: string): string;
  paris(ms: number): string;
}
interface Through {
  weekday(week: number): number;
}
interface Dice {
  dice(seed: number): number[];
}
function right(m: Page): void {
  expect(m.due("2026-12-24")).toBe("2027-01-23");
  expect(m.due("2026-02-30")).toBe("none");
  expect(m.paris(Date.UTC(2026, 6, 14, 10))).toBe("2026-07-14T12:00:00.000");
}
const load = async <T>(file: string): Promise<T> => (await import(pathToFileURL(file).href)) as T;

let dir: string;
const at = (...names: string[]): string => join(dir, ...names);
async function put(name: string, text: string): Promise<string> {
  await mkdir(dirname(at(name)), { recursive: true });
  await writeFile(at(name), text);
  return at(name);
}

describe("packages in managed modules", () => {
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "peras-managed-packages-"));
    await put("package.json", '{ "type": "module" }');
    await cp(join(root, "packages", "dates-peras"), at("node_modules", "dates-peras"), {
      recursive: true,
    });
    await put("node_modules/agenda/package.json", '{ "apeiron": "./index.apeiron" }');
    await put("node_modules/agenda/index.apeiron", agenda);
    // As pnpm: the package is a link to a store, its own packages beside it.
    const store = "node_modules/.pnpm/dice@1.0.0/node_modules";
    await put(`${store}/dice/package.json`, '{ "peras": "./src/index.peras" }');
    await put(`${store}/dice/src/index.peras`, dice);
    await cp(join(root, "packages", "random-peras"), at(store, "random-peras"), {
      recursive: true,
    });
    await symlink(at(store, "dice"), at("node_modules", "dice"), "dir");
    await put("src/page.apeiron", page("dates-peras"));
    await put("src/through.apeiron", through);
    await put("src/draws.apeiron", draws);
  });
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  for (const allocator of ["debug", "tlsf"]) {
    it(`builds with perasc alone, on ${allocator}`, async () => {
      const out = at(`out-${allocator}`);
      for (const name of ["page", "through", "draws"])
        await run(perasc, [
          "build",
          at("src", `${name}.apeiron`),
          "--out",
          out,
          "--allocator",
          allocator,
        ]);
      right(await load<Page>(join(out, "page.js")));
      expect((await load<Through>(join(out, "through.js"))).weekday(3)).toBe(
        new Date(20021 * 86400000).getUTCDay(),
      );
      const rolled = (await load<Dice>(join(out, "draws.js"))).dice(7);
      expect(rolled).toHaveLength(5);
      expect(rolled.every((n) => n >= 1 && n <= 6)).toBe(true);
      // Nothing out of the output folder.
      expect((await readdir(dir)).sort()).not.toContain("peras_modules");
      expect(await readdir(join(out, "peras_modules"))).toContain("dates-peras");
    });
  }

  it("is served by Vite, and leaves nothing in the package", async () => {
    const server = await createServer({
      root: dir,
      configFile: false,
      logLevel: "silent",
      server: { middlewareMode: true, ws: false },
      plugins: [peras({ perasc })],
    });
    try {
      right((await server.ssrLoadModule("/src/page.apeiron")) as Page);
      const m = (await server.ssrLoadModule("/src/through.apeiron")) as Through;
      expect(m.weekday(3)).toBe(new Date(20021 * 86400000).getUTCDay());
    } finally {
      await server.close();
    }
    const files = await readdir(at("node_modules", "dates-peras", "src"));
    expect(files.filter((f) => f.endsWith(".ts"))).toEqual([]);
  });

  it("is bundled by Vite", async () => {
    await build({
      root: dir,
      configFile: false,
      logLevel: "silent",
      build: {
        outDir: at("dist"),
        lib: { entry: at("src", "page.apeiron"), formats: ["es"], fileName: "page" },
      },
      plugins: [peras({ perasc })],
    });
    right(await load<Page>(at("dist", "page.js")));
  });

  it("runs under Vitest", async () => {
    const plugin = join(root, "packages", "vite-plugin-peras", "src", "index.ts");
    await put(
      "vitest.config.mts",
      `import peras from ${JSON.stringify(plugin)};\nexport default { plugins: [peras({ perasc: ${JSON.stringify(perasc)} })] };\n`,
    );
    await symlink(join(root, "node_modules", "vitest"), at("node_modules", "vitest"), "dir");
    await put(
      "src/page.test.ts",
      'import { expect, it } from "vitest";\nimport { due } from "./page.apeiron";\nit("adds", () => { expect(due("2026-12-24")).toBe("2027-01-23"); });\n',
    );
    const vitest = join(root, "node_modules", "vitest", "vitest.mjs");
    const ran = spawnSync(process.execPath, [vitest, "run", "--root", dir], { encoding: "utf8" });
    expect(ran.stdout + ran.stderr).toContain("1 passed");
  });

  it("takes another file of the package by its name, and refuses the rest", async () => {
    const manifest = JSON.stringify({
      peras: "./src/index.peras",
      apeiron: { ".": "./src/index.apeiron", "./zones.apeiron": "./src/index.apeiron" },
    });
    await put("node_modules/zoned/package.json", manifest);
    await cp(at("node_modules", "dates-peras", "src"), at("node_modules", "zoned", "src"), {
      recursive: true,
    });
    const file = await put("src/zoned.apeiron", page("zoned/zones.apeiron"));
    await run(perasc, ["build", file, "--out", at("out-zoned")]);
    right(await load<Page>(at("out-zoned", "zoned.js")));

    await put("outside.apeiron", page("dates-peras"));
    const refused = async (from: string): Promise<string> => {
      const bad = await put("src/bad.apeiron", page(from));
      const got = spawnSync(perasc, ["check", bad, "--color", "never"], { encoding: "utf8" });
      return got.stdout + got.stderr;
    };
    expect(await refused("nowhere")).toContain("pnpm add nowhere");
    expect(await refused("dates-peras/secret.apeiron")).toContain("E0244");
    expect(await refused("./../outside.apeiron")).toContain("E0244");
    expect(await refused("../outside.apeiron")).toContain("E0244");
    expect(await readFile(at("outside.apeiron"), "utf8")).toContain("dates-peras");
  });
});
