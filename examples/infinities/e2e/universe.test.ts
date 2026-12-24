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
    page = await browser.newPage({ viewport: { width: 480, height: 640 } });
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route(/fonts\.g/, (route) => route.abort());
  });
  afterAll(async () => {
    await browser.close();
    await server.close();
  });

  it("dates the universe as Planck did, and its first light", async () => {
    const m = (await server.ssrLoadModule("/src/clock.peras")) as {
      age(a: number): number;
      scaleAt(billions: number): number;
      growth(a: number): number;
    };
    const { transfer } = (await server.ssrLoadModule("/src/universe.peras")) as {
      transfer: (k: number) => number;
    };
    // 13.787 ± 0.020 billion years, 372,900 ± 1,000 years at z = 1089.8.
    expect(m.age(1)).toBeCloseTo(13.787, 2);
    expect(Math.abs(m.age(1 / 1090.8) * 1e9 - 372_900)).toBeLessThan(2000);
    expect(m.age(m.scaleAt(5))).toBeCloseTo(5, 6);
    // While matter leads, ripples grow as the scale factor.
    expect(m.growth(0.02) / m.growth(0.01)).toBeCloseTo(2, 2);
    expect(transfer(1e-6)).toBeCloseTo(1, 3);
  });

  it("makes the large waves grow as small ripples do, and keeps every mass in the box", async () => {
    const { universe, START, N } = (await server.ssrLoadModule(
      "/src/cosmos.ts",
    )) as typeof import("../src/cosmos.ts");
    const kernel = (await server.ssrLoadModule("/src/clock.peras")) as {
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

  it("draws each thing by its law", async () => {
    const matter = (await server.ssrLoadModule(
      "/src/matter.peras",
    )) as typeof import("../src/matter.peras");
    const count = 60_000;
    const drawn = (make: typeof matter.atom): Uint16Array => {
      const out = new Uint16Array(4 * count);
      make(out, count);
      return out;
    };
    const mean = (
      data: Uint16Array,
      of: (x: number, y: number, z: number, v: number) => number,
    ): number => {
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [x = 0, y = 0, z = 0, v = 0] = data.subarray(i, i + 4);
        sum += of(x / 65536 - 0.5, y / 65536 - 0.5, z / 65536 - 0.5, v / 65535);
      }
      return sum / count;
    };
    // The electron of 3d is 10.5 Bohr radii from the nucleus, on average.
    const atom = mean(drawn(matter.atom), (x, y, z, v) =>
      v > 0.99 ? 10.5 : Math.hypot(x, y, z) * 60,
    );
    expect(atom).toBeCloseTo(10.5, 0);
    // The phosphates of DNA are about 0.95 nm from its axis.
    let [far, phosphates] = [0, 0];
    mean(drawn(matter.dna), (x, _y, z, v) => {
      if (v < 0.1) {
        far += Math.hypot(x, z) * 9;
        phosphates++;
      }
      return 0;
    });
    expect(far / phosphates).toBeCloseTo(0.95, 1);
    // The Higgs field has settled on a ring: the lowest is not the middle.
    const higgs = drawn(matter.higgs);
    let [low, where] = [1, 0];
    mean(higgs, (x, y, z) => {
      if (y < low) [low, where] = [y, Math.hypot(x, z) / 0.29];
      return 0;
    });
    expect(where).toBeCloseTo(1, 1);
  });

  it("tells the ring's places, and ties what is small to its time", async () => {
    const j = (await server.ssrLoadModule(
      "/src/journey.apeiron",
    )) as typeof import("../src/journey.apeiron");
    const stops = j.stops();
    for (const [i, s] of stops.entries()) {
      if (i > 0) expect(s.from).toBe(stops[i - 1]?.to);
      expect(j.momentAt((((s.from + s.to) / 2) % 1) + (s.from + s.to < 0 ? 1 : 0)).stop).toBe(i);
    }
    // The ring has no end: 0.95 and -0.05 are one place.
    expect(stops[0]?.from).toBeCloseTo((stops.at(-1)?.to ?? 0) - 1, 9);
    expect(j.ageText(13.787e9 * 31557600)).toBe("13,8 milliards d’années");
    expect(j.sizeText(9e-9)).toBe("9 nanomètres");
    // Quarks were set free within the first tenth of a millisecond.
    expect(j.matching(4e-15)).toBeLessThan(1e-3);
    expect(j.matching(4e-15)).toBeGreaterThan(1e-6);
    const at = j.placeOf(380_000 * 31557600);
    expect(stops[j.momentAt(at).stop]?.id).toBe("lumiere");
  });

  it("goes round the ring, tells on demand, and computes the same step in both languages", async () => {
    await page.goto(server.resolvedUrls?.local[0] ?? "");
    await page.locator("#measure:not([disabled])").waitFor({ timeout: 90_000 });
    expect(await page.locator("#sheet").isVisible()).toBe(false);
    const go = (at: string): Promise<void> =>
      page.locator("#time").evaluate((bar, value) => {
        (bar as HTMLInputElement).value = value;
        bar.dispatchEvent(new Event("input"));
      }, at);
    for (const [at, name, standing] of [
      ["0.01", "Cordes", "hypothèse"],
      ["0.21", "Première lumière", "observé"],
      ["0.35", "Toile cosmique", "observé"],
      ["0.59", "ADN", "observé"],
      ["0.88", "Higgs", "observé"],
    ] as const) {
      await go(at);
      await page.locator("#name", { hasText: name }).waitFor();
      expect(await page.textContent("#standing")).toBe(standing);
    }
    await page.click("#label");
    await page.locator("#sheet").waitFor();
    expect(await page.textContent("#text")).toContain("boson de Higgs");
    // A push of the ring turns it, and folds the words.
    const ring = await page.locator("#ring").boundingBox();
    if (ring === null) throw new Error("no ring");
    const [x, y] = [ring.x + ring.width / 2, ring.y + ring.height - 30];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 150, y, { steps: 5 });
    await page.mouse.up();
    await page.locator("#sheet").waitFor({ state: "hidden" });
    expect(Number(await page.inputValue("#time"))).toBeLessThan(0.87);
    await page.click("#measure");
    await page.click("#run");
    await page.locator("#verdict", { hasText: "Sur cet appareil" }).waitFor({ timeout: 60_000 });
    expect(errors).toEqual([]);
  });
});
