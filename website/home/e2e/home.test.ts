// The home page as a reader meets it, built as it is online: its picture, its
// tabs, both languages, and every way it opens.
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser, type Locator, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { build, preview, type PreviewServer } from "vite";
import { address, googleVerification } from "../../site.ts";
import { root } from "../data.ts";
import { everyPage } from "../sitemap.ts";

const out = mkdtempSync(join(tmpdir(), "peras-home-"));
const configFile = join(import.meta.dirname, "..", "vite.config.ts");
let server: PreviewServer;
let browser: Browser;
let at: string;
const read = (file: string): string => readFileSync(join(out, file), "utf8");

/** A page opened, and every error it said. */
async function open(path: string, options: Parameters<Browser["newContext"]>[0] = {}) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, ...options });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto(at + path);
  return { page, errors };
}

/** Where the picture has light, as the middle of it, and how many points do. */
const light = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("#sky");
    const data = canvas?.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data;
    let [lit, sum] = [0, 0];
    for (let i = 3; i < (data?.length ?? 0); i += 4) {
      if ((data?.[i] ?? 0) > 40) lit += 1;
      sum += data?.[i] ?? 0;
    }
    return { lit, sum };
  });

beforeAll(async () => {
  await build({ configFile, logLevel: "warn", build: { outDir: out, emptyOutDir: true } });
  server = await preview({ configFile, build: { outDir: out }, preview: { port: 0 } });
  at = server.resolvedUrls?.local[0] ?? "";
  browser = await chromium.launch({
    ...(process.env.PERAS_CHROMIUM ? { executablePath: process.env.PERAS_CHROMIUM } : {}),
  });
}, 120_000);

afterAll(async () => {
  await browser.close();
  await server.close();
  rmSync(out, { recursive: true, force: true });
});

describe("the home page", () => {
  it("draws its picture, says what it costs, and changes its form", async () => {
    const { page, errors } = await open("en/index.html");
    await page.waitForFunction(
      () => /\d grains.*\d\sms/.test(document.querySelector("#live")?.textContent ?? ""),
      undefined,
      { timeout: 30_000 },
    );
    expect((await light(page)).lit).toBeGreaterThan(1000);
    await page.click('[data-form="apeiron"]');
    expect(await page.getAttribute('[data-form="apeiron"]', "aria-pressed")).toBe("true");
    expect(await page.getAttribute('[data-form="peras"]', "aria-pressed")).toBe("false");
    expect(errors).toEqual([]);
  });

  it("draws one still picture for who asks for less movement", async () => {
    const { page, errors } = await open("fr/index.html", { reducedMotion: "reduce" });
    await page.waitForFunction(() => document.querySelector("#live")?.textContent !== "");
    const first = await light(page);
    await page.waitForTimeout(400);
    expect(await light(page)).toEqual(first);
    expect(first.lit).toBeGreaterThan(1000);
    expect(errors).toEqual([]);
  });

  it("draws fewer points where the machine is slow", async () => {
    // A phone, its processor held to a tenth: the picture finds what it can do.
    const { page, errors } = await open("en/index.html", {
      viewport: { width: 393, height: 760 },
      deviceScaleFactor: 2,
    });
    const points = () =>
      page.evaluate(() => {
        const canvas = document.querySelector<HTMLCanvasElement>("#sky");
        return (canvas?.width ?? 0) * (canvas?.height ?? 0);
      });
    // Sized by the page, no longer the 300 by 150 a canvas begins with.
    await expect.poll(points).not.toBe(300 * 150);
    const slow = await page.context().newCDPSession(page);
    await slow.send("Emulation.setCPUThrottlingRate", { rate: 10 });
    // Of the 420,000 a phone begins with.
    await expect.poll(points, { timeout: 40_000 }).toBeLessThan(200_000);
    await slow.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    expect((await light(page)).lit).toBeGreaterThan(300);
    expect(errors).toEqual([]);
  });

  it("shows one bug at a time, as the compiler says it, in both languages", async () => {
    for (const [lang, word] of [
      ["en", "released as soon as"],
      ["fr", "libérée dès"],
    ] as const) {
      const { page } = await open(`${lang}/index.html`, { reducedMotion: "reduce" });
      const tabs = page.locator("[role=tab]");
      expect(await tabs.count()).toBe(4);
      expect(await page.locator(".bug:visible").count()).toBe(1);
      expect(await page.locator(".bug:visible .bug-title").textContent()).toContain(word);
      for (let i = 1; i < 4; i++) {
        await tabs.nth(i).click();
        expect(await page.locator(".bug:visible").count()).toBe(1);
        expect(await tabs.nth(i).getAttribute("aria-selected")).toBe("true");
      }
      await tabs.nth(3).press("ArrowRight");
      expect(await tabs.nth(0).getAttribute("aria-selected")).toBe("true");
    }
  });

  it("runs its races when they are seen, each at its measured speed", async () => {
    /** How far the head of each lane of a race has gone, over the lane's length. */
    const far = (heat: Locator): Promise<number[]> =>
      heat.locator(".lanes i").evaluateAll((lanes) =>
        lanes.map((lane) => {
          const { transform } = getComputedStyle(lane, "::after");
          return new DOMMatrix(transform).m41 / lane.getBoundingClientRect().width;
        }),
      );
    const speeds = (heat: Locator): Promise<number[]> =>
      heat
        .locator(".lanes i")
        .evaluateAll((lanes) =>
          lanes.map((lane) => Number((lane as HTMLElement).style.getPropertyValue("--go"))),
        );
    const near = (got: number[], wanted: number[]): void => {
      expect(got.length).toBe(wanted.length);
      for (const [i, at] of got.entries()) expect(at).toBeCloseTo(wanted[i] ?? NaN, 2);
    };
    const { page, errors } = await open("fr/index.html", {
      viewport: { width: 390, height: 844 },
    });
    const heats = page.locator(".heat");
    expect(await heats.count()).toBe(8);
    expect(await page.locator(".heat.go").count()).toBe(0);
    await heats.first().scrollIntoViewIfNeeded();
    await page.locator(".heat.go").first().waitFor();
    // Held at half the time of the race, each is at half its way.
    const seek = (ms: number): Promise<void> =>
      heats.first().evaluate((heat, at) => {
        for (const moved of heat.getAnimations({ subtree: true })) {
          moved.pause();
          moved.currentTime = at;
        }
      }, ms);
    const wanted = await speeds(heats.first());
    expect(Math.max(...wanted)).toBe(1);
    await seek(1300);
    near(
      await far(heats.first()),
      wanted.map((speed) => speed / 2),
    );
    await seek(5000);
    near(await far(heats.first()), wanted);
    // The last ones have not left: nobody has seen them.
    expect(await heats.last().getAttribute("class")).not.toContain("go");
    await page.locator(".again").click();
    expect(await page.locator(".heat.go").count()).toBe(8);
    expect((await far(heats.first()))[0]).toBeLessThan(0.9);
    // One who wants less movement finds them run.
    const still = await open("en/index.html", { reducedMotion: "reduce" });
    expect(await still.page.locator(".held").count()).toBe(0);
    expect(await still.page.locator(".again").isVisible()).toBe(false);
    near(
      await far(still.page.locator(".heat").last()),
      await speeds(still.page.locator(".heat").last()),
    );
    expect([...errors, ...still.errors]).toEqual([]);
  });

  it("keeps its tabs and its words where the module does not load", async () => {
    const context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const page = await context.newPage();
    await page.route(/\.wasm$/, (route) => route.abort());
    await page.goto(`${at}en/index.html`);
    await page.locator(".forms").waitFor({ state: "detached" });
    await page.locator("[role=tab]").nth(2).click();
    expect(await page.locator(".bug:visible").getAttribute("id")).toContain("w07");
    await context.close();
  });

  it("fits a phone, with nothing past its edge", async () => {
    const { page } = await open("fr/index.html", {
      viewport: { width: 360, height: 740 },
      reducedMotion: "reduce",
    });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide).toBeLessThanOrEqual(360);
  });

  it("opens in the reader's language, until they choose another", async () => {
    const french = await open("", { locale: "fr-FR", reducedMotion: "reduce" });
    await french.page.waitForURL(/\/fr\/index\.html$/);
    await french.page.click("a.lang");
    await french.page.waitForURL(/\/en\/index\.html$/);
    await french.page.goto(at);
    expect(await french.page.getAttribute("html", "lang")).toBe("en");
    const english = await open("", { locale: "de-DE", reducedMotion: "reduce" });
    expect(await english.page.getAttribute("html", "lang")).toBe("en");
    expect(new URL(english.page.url()).pathname).toBe("/");
  });

  it("leads to what exists, by the same ways in both languages", () => {
    const pages = new Set(everyPage());
    const ways = ["en", "fr"].map((lang) => {
      const html = read(`${lang}/index.html`);
      const links = [...html.matchAll(/ href="([^"]+)"/g)].map((m) => m[1] ?? "");
      for (const link of links) {
        if (link.startsWith("#")) {
          expect(html, link).toContain(`id="${link.slice(1)}"`);
        } else if (link.startsWith("https://github.com/artkabis/Peras/blob/main/")) {
          expect(existsSync(join(root, link.split("/blob/main/")[1] ?? "")), link).toBe(true);
        } else if (!link.startsWith("https:")) {
          const { pathname } = new URL(link, `https://site/${lang}/index.html`);
          const path = pathname.slice(1);
          const known =
            pages.has(path) ||
            pages.has(path.replace(/index\.html$/, "")) ||
            path === "en/index.html" ||
            existsSync(join(out, path));
          expect(known, `${lang}: ${link}`).toBe(true);
        }
      }
      return links.length;
    });
    expect(ways[0]).toBe(ways[1]);
  });

  it("tells search engines who owns the site, on its root alone, and every page it has", () => {
    expect(read("index.html")).toContain(googleVerification);
    expect(read("en/index.html")).not.toContain(googleVerification);
    expect(read("fr/index.html")).not.toContain(googleVerification);
    // The plan holds addresses and nothing else, one to a block: any other
    // element, and the format's schema refuses it, and a browser shows it as a
    // heap of words (finding M126).
    const plan = read("sitemap.xml");
    const [open, ...blocks] = plan.split("  <url>\n");
    expect(open).toBe(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`,
    );
    expect(blocks.pop()).toMatch(/^ {4}<loc>[^<>&"' ]+<\/loc>\n {2}<\/url>\n<\/urlset>\n$/);
    for (const block of blocks)
      expect(block).toMatch(/^ {4}<loc>[^<>&"' ]+<\/loc>\n {2}<\/url>\n$/);
    const said = [...plan.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1] ?? "");
    expect(new Set(said).size).toBe(said.length);
    expect(said).toContain(address);
    expect(said).toContain(`${address}fr/`);
    expect(said).toContain(`${address}en/docs.html`);
    expect(said).toContain(`${address}infinities/`);
    expect(said.length).toBeGreaterThan(400);
    // A page tells its translation in its own head.
    for (const page of ["index.html", "fr/index.html"])
      for (const [lang, at] of [
        ["en", ""],
        ["fr", "fr/"],
      ] as const)
        expect(read(page)).toContain(
          `<link rel="alternate" hreflang="${lang}" href="${address}${at}" />`,
        );
  });
});
