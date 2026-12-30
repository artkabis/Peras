import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Picture, Told } from "../picture.ts";
import { pictures } from "../examples.ts";

// The programs of the page Try Peras that draw (idea I137), each built by the
// compiler and drawn in Chromium by what draws them in the page.
const root = fileURLToPath(new URL("../../../..", import.meta.url));

/** What the tests keep in the page. */
interface Held {
  picture: Picture;
  told: Told[];
}

describe("the pictures drawn by Peras", () => {
  let server: ViteDevServer;
  let browser: Browser;
  let page: Page;
  let folder: string;
  const errors: string[] = [];

  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "peras-try-"));
    server = await createServer({
      root: fileURLToPath(new URL("..", import.meta.url)),
      configFile: false,
      logLevel: "silent",
      server: { port: 0 },
      plugins: [
        {
          name: "a-page",
          configureServer: ({ middlewares }) => {
            middlewares.use((request, response, next) => {
              if (request.url !== "/") {
                next();
                return;
              }
              response.setHeader("content-type", "text/html");
              response.end("<!doctype html><title>Pictures</title><body style='margin:0'>");
            });
          },
        },
      ],
    });
    await server.listen();
    const executablePath = process.env.PERAS_CHROMIUM;
    browser = await chromium.launch(executablePath === undefined ? {} : { executablePath });
    page = await browser.newPage({ viewport: { width: 640, height: 400 } });
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(server.resolvedUrls?.local[0] ?? "");
    // A script of the page: here, `import()` would be the tests' own.
    await page.addScriptTag({
      type: "module",
      content: `import { Picture } from "/picture.ts";
        const told = [];
        const picture = new Picture((one) => told.push(one));
        document.body.append(picture.canvas);
        window.held = { picture, told };`,
    });
    await page.waitForFunction(() => "held" in window);
  });
  afterAll(async () => {
    await browser.close();
    await server.close();
    rmSync(folder, { recursive: true, force: true });
  });

  /** Builds a source as the page does, and has the page draw with it. */
  const play = async (source: string, still = false): Promise<void> => {
    const file = join(folder, "main.peras");
    writeFileSync(file, source);
    execFileSync(join(root, "target/release/perasc"), ["build", file, "--out", folder], {
      stdio: "pipe",
    });
    const built = {
      wasm: [...readFileSync(join(folder, "main.wasm"))],
      js: readFileSync(join(folder, "main.js"), "utf8"),
    };
    await page.evaluate(
      ([{ wasm, js }, only]) => {
        const { picture, told } = (window as unknown as { held: Held }).held;
        told.length = 0;
        picture.play({ report: "", wasm: new Uint8Array(wasm), js, memory: 0 }, only);
      },
      [built, still] as const,
    );
  };
  const told = (): Promise<Held["told"]> =>
    page.evaluate(() => (window as unknown as { held: Held }).held.told);
  /** The light of the picture around a place, and a sum that tells it from another. */
  const seen = (x = 320, y = 200, half = 400): Promise<{ light: number; sum: number }> =>
    page.evaluate(
      ([cx, cy, r]) => {
        const canvas = document.querySelector("canvas");
        const pen = canvas?.getContext("2d");
        if (canvas === null || pen == null) throw new Error("no canvas");
        const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
        let [light, sum] = [0, 0];
        for (let i = 0; i < data.length; i += 4) {
          const [px, py] = [(i / 4) % canvas.width, Math.floor(i / 4 / canvas.width)];
          if (Math.abs(px - cx) > r || Math.abs(py - cy) > r) continue;
          const here = (data[i] ?? 0) + (data[i + 1] ?? 0) + (data[i + 2] ?? 0);
          light += here;
          sum = (sum * 31 + here) % 1_000_003;
        }
        return { light, sum };
      },
      [x, y, half] as const,
    );

  it("draws each one offered, again and again, and none is stopped", async () => {
    for (const { id, source } of pictures) {
      await play(source);
      await expect.poll(async () => (await told()).length, { timeout: 20_000 }).toBeGreaterThan(1);
      const first = await seen();
      expect(first.light, id).toBeGreaterThan(20_000);
      await expect.poll(async () => (await seen()).sum, { timeout: 10_000 }).not.toBe(first.sum);
      for (const one of await told())
        expect("stopped" in one, `${id}: ${JSON.stringify(one)}`).toBe(false);
    }
    expect(errors).toEqual([]);
  });

  it("follows the finger: the next sparks burst there", async () => {
    const fireworks = pictures.find(({ id }) => id === "fireworks");
    await play(fireworks?.source ?? "");
    await expect.poll(async () => (await told()).length, { timeout: 20_000 }).toBeGreaterThan(0);
    // The lowest corner, where none bursts by itself.
    await page.mouse.move(40, 380);
    await expect
      .poll(async () => (await seen(40, 380, 12)).light, { timeout: 10_000 })
      .toBeGreaterThan(60_000);
    await page.mouse.move(320, 700);
  });

  it("shows one image, and no more, to one who wants less movement", async () => {
    await play(pictures.find(({ id }) => id === "grains")?.source ?? "", true);
    await expect.poll(async () => (await told()).length, { timeout: 20_000 }).toBe(1);
    const only = await seen();
    expect(only.light).toBeGreaterThan(1_000_000);
    await page.waitForTimeout(300);
    expect(await seen()).toEqual(only);
    expect((await told()).length).toBe(1);
  });

  it("tells how many images a second twice a second, and none for one image", async () => {
    await play(pictures[0]?.source ?? "");
    const from = Date.now();
    await expect.poll(async () => (await told()).length, { timeout: 20_000 }).toBeGreaterThan(3);
    // The first image, then three times half a second.
    expect(Date.now() - from).toBeGreaterThan(1400);
    const [first, ...others] = await told();
    expect(first).toMatchObject({ rate: null });
    for (const one of others) expect("rate" in one && one.rate).toBeGreaterThan(0);
  });

  it("stops a program that reads too far, and one that never ends", async () => {
    const frame = (body: string): string =>
      `export fn frame(pixels: inout Array<i32>, width: i32, height: i32): void {\n  ${body}\n}\n`;
    await play(frame("pixels[width * height] = 1;"));
    await expect
      .poll(async () => JSON.stringify(await told()), { timeout: 20_000 })
      .toContain("index 256000 is out of bounds: the length is 256000");
    await play(frame("while (width > 0) {\n    pixels[0] = height;\n  }"));
    await expect
      .poll(async () => JSON.stringify(await told()), { timeout: 20_000 })
      .toBe('[{"stopped":null}]');
    // And the next one draws.
    await play(pictures[0]?.source ?? "");
    await expect.poll(async () => (await told()).length, { timeout: 20_000 }).toBeGreaterThan(0);
    expect("stopped" in ((await told())[0] ?? {})).toBe(false);
  });
});
