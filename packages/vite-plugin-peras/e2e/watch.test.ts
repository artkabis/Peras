import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { build } from "vite";
import { afterAll, describe, expect, it } from "vitest";
import peras from "../src/index.ts";

// Finding F339: `vite build --watch` rebuilt nothing when a `.peras` or
// `.apeiron` file changed, for Vite's bundler watches the files it reads
// itself and the plugin loads these; a change of the TypeScript beside them
// rebuilt.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");
const work = await mkdtemp(join(tmpdir(), "peras-watch-"));
afterAll(async () => {
  await rm(work, { recursive: true, force: true });
});

interface Watcher {
  on(event: "event", listener: (e: { code: string; result?: { close(): void } }) => void): void;
  close(): Promise<void>;
}

describe.each([
  ["square.peras", "export fn square(n: i32): i32 {\n  return n * N;\n}\n"],
  ["square.apeiron", "export fn square(n: i32): i32 {\n  return n * N;\n}\n"],
])("vite build --watch, %s", (name, source) => {
  it("rebuilds when the file changes", async () => {
    const app = join(work, name.replace(".", "-"));
    await mkdir(join(app, "src"), { recursive: true });
    const file = join(app, "src", name);
    await writeFile(file, source.replace("N", "n"));
    await writeFile(
      join(app, "src", "main.ts"),
      `import { square } from "./${name}";\nconsole.log(square(12));\n`,
    );
    await writeFile(
      join(app, "index.html"),
      '<script type="module" src="/src/main.ts"></script>\n',
    );
    const watcher = (await build({
      root: app,
      configFile: false,
      logLevel: "silent",
      plugins: [peras({ perasc })],
      build: { outDir: join(app, "dist"), watch: {}, minify: false },
    })) as unknown as Watcher;
    let ends = 0;
    watcher.on("event", (e) => {
      if (e.code === "BUNDLE_END") e.result?.close();
      if (e.code === "END") ends += 1;
    });
    const until = async (n: number): Promise<void> => {
      for (let t = 0; t < 200 && ends < n; t++) await sleep(50);
    };
    /** What is built, whatever the names; nothing while it is written again. */
    const built = async (): Promise<string> => {
      const assets = join(app, "dist", "assets");
      const files = await readdir(assets).catch(() => []);
      const texts = files.map((one) => readFile(join(assets, one), "base64").catch(() => ""));
      return (await Promise.all(texts)).sort().join("\n");
    };
    try {
      await until(1);
      expect(ends).toBe(1);
      const before = await built();
      expect(before).not.toBe("");
      // `n * 2` in place of `n * n`. The file is emptied, then written: a
      // machine at work sees both, and builds twice; the last one counts.
      await writeFile(file, source.replace("N", "2"));
      await until(2);
      expect(ends).toBeGreaterThanOrEqual(2);
      await expect.poll(built, { timeout: 10_000 }).not.toBe(before);
    } finally {
      await watcher.close();
    }
    const html = await readFile(join(app, "dist", "index.html"), "utf8");
    expect(html).toContain("<script");
  });
});
