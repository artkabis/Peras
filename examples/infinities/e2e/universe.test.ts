import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// The infinities (idea I077): the physics against what is measured or known
// in closed form, then the page itself.
const app = fileURLToPath(new URL("..", import.meta.url));

describe("the two infinities", { timeout: 120_000 }, () => {
  let server: ViteDevServer;
  let browser: Browser;
  let page: Page;
  const errors: string[] = [];

  beforeAll(async () => {
    server = await createServer({
      root: app,
      configFile: fileURLToPath(new URL("../vite.config.ts", import.meta.url)),
      logLevel: "silent",
      server: { port: 0 },
    });
    await server.listen();
    const executablePath = process.env.PERAS_CHROMIUM;
    browser = await chromium.launch({
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
      ...(executablePath !== undefined && { executablePath }),
    });
    page = await browser.newPage({ viewport: { width: 480, height: 320 } });
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route(/fonts\.g/, (route) => route.abort());
  });
  afterAll(async () => {
    await browser.close();
    await server.close();
  });

  it("dates the universe as Planck did, and its first light", async () => {
    const m = (await server.ssrLoadModule("/src/universe.peras")) as {
      age(a: number): number;
      scaleAt(billions: number): number;
      growth(a: number): number;
      transfer(k: number): number;
    };
    // 13.787 ± 0.020 billion years, 372,900 ± 1,000 years at z = 1089.8.
    expect(m.age(1)).toBeCloseTo(13.787, 2);
    expect(Math.abs(m.age(1 / 1090.8) * 1e9 - 372_900)).toBeLessThan(2000);
    expect(m.age(m.scaleAt(5))).toBeCloseTo(5, 6);
    // While matter leads, ripples grow as the scale factor.
    expect(m.growth(0.02) / m.growth(0.01)).toBeCloseTo(2, 2);
    expect(m.transfer(1e-6)).toBeCloseTo(1, 3);
  });

  it("makes the large waves grow as small ripples do, and keeps every mass in the box", async () => {
    const { universe, START, N } = (await server.ssrLoadModule(
      "/src/cosmos.ts",
    )) as typeof import("../src/cosmos.ts");
    const kernel = (await server.ssrLoadModule("/src/universe.peras")) as {
      growth(a: number): number;
    };
    // The longest waves along each axis, read from the places alone.
    const long = (data: Uint16Array): number => {
      let power = 0;
      for (let axis = 0; axis < 3; axis++) {
        let [c, s] = [0, 0];
        for (let i = axis; i < data.length; i += 4) {
          const angle = (2 * Math.PI * (data[i] ?? 0)) / 65536;
          c += Math.cos(angle);
          s += Math.sin(angle);
        }
        power += c * c + s * s;
      }
      return Math.sqrt(power);
    };
    const states = universe(7);
    let next = states.next();
    if (next.done === true) throw new Error("no state");
    const first = long(next.value.data);
    let last = first;
    let a = START;
    for (; next.done !== true; next = states.next()) {
      last = long(next.value.data);
      a = next.value.a;
    }
    expect(a).toBeCloseTo(1, 9);
    expect(last / first / (kernel.growth(1) / kernel.growth(START))).toBeGreaterThan(0.85);
    expect(last / first / (kernel.growth(1) / kernel.growth(START))).toBeLessThan(1.15);
    const { x, y, z } = next.value.fields;
    for (const v of [x.view(), y.view(), z.view()])
      expect(v.every((p) => p >= 0 && p <= N)).toBe(true);
  });

  it("goes along the timeline, and computes the same step in both languages", async () => {
    await page.goto(server.resolvedUrls?.local[0] ?? "");
    await page.locator("#measure:not([disabled])").waitFor({ timeout: 90_000 });
    const go = (at: string): Promise<void> =>
      page.locator("#time").evaluate((bar, value) => {
        (bar as HTMLInputElement).value = value;
        bar.dispatchEvent(new Event("input"));
      }, at);
    for (const [at, name, standing] of [
      ["0.05", "cordes", "hypothèse"],
      ["0.38", "première lumière", "observé"],
      ["0.7", "toile", "observé"],
      ["1", "amas", "observé"],
    ] as const) {
      await go(at);
      await page.locator("#name", { hasText: name }).waitFor();
      expect(await page.textContent("#standing")).toBe(standing);
    }
    expect(await page.textContent("#age")).toContain("13,8 milliards");
    await page.click("#measure");
    await page.click("#run");
    await page.locator("#verdict", { hasText: "Sur cet appareil" }).waitFor({ timeout: 60_000 });
    expect(errors).toEqual([]);
  });
});
