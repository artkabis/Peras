import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { steps, undrawn } from "./steps.ts";

// What is heard in the infinities (idea I111): the music against the physics it
// is drawn from, the voice against its words, then both in the page, as the
// ring is turned either way.
const app = fileURLToPath(new URL("..", import.meta.url));

/** Follows what goes to the loudspeaker: how loud it is now, how many contexts
 * were made, and the words written under the voice, each with its stop. */
function overheard(): void {
  const told: string[] = [];
  let meter: AnalyserNode | null = null;
  const Real = window.AudioContext;
  const made: AudioContext[] = [];
  window.AudioContext = class extends Real {
    constructor(how?: AudioContextOptions) {
      super(how);
      made.push(this);
    }
  };
  const all = AudioNode.prototype;
  // eslint-disable-next-line @typescript-eslint/unbound-method -- called on its own node below
  const connect: (this: AudioNode, to: AudioNode) => AudioNode = all.connect;
  all.connect = function (this: AudioNode, to: AudioNode) {
    if (to instanceof AudioDestinationNode && meter === null) {
      meter = this.context.createAnalyser();
      meter.fftSize = 8192;
      connect.call(this, meter);
    }
    return connect.call(this, to);
  } as typeof all.connect;
  addEventListener("DOMContentLoaded", () => {
    const box = document.getElementById("caption");
    const stop = document.getElementById("name");
    if (box === null) return;
    new MutationObserver(() => {
      const line = `${stop?.textContent ?? ""}: ${box.classList.contains("on") ? box.textContent : ""}`;
      if (told.at(-1) !== line) told.push(line);
    }).observe(box, { attributes: true, childList: true, characterData: true, subtree: true });
  });
  Object.assign(window, {
    told,
    heard: () => ({
      contexts: made.length,
      state: made[0]?.state ?? "none",
      loud: (() => {
        if (meter === null) return 0;
        const wave = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(wave);
        return Math.sqrt(wave.reduce((sum, x) => sum + x * x, 0) / wave.length);
      })(),
    }),
  });
}
interface Overheard {
  told: string[];
  heard(): { contexts: number; state: string; loud: number };
}

// Longer than all the waits of a test in turn: the one that runs out is named.
describe("what is heard in the two infinities", { timeout: 240_000 }, () => {
  let server: ViteDevServer;
  let browser: Browser;
  let guide: typeof import("../src/guide.ts").guide;
  let stops: { id: string; short: string }[];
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
    guide = JSON.parse(readFileSync(`${app}/src/guide.json`, "utf8")) as typeof guide;
    const journey = (await server.ssrLoadModule("/src/journey.apeiron")) as {
      stops(french: boolean): { id: string; short: string }[];
    };
    stops = journey.stops(true);
  });
  // By a failure too: left open, a page would go on, and the next test would pay.
  afterEach(async () => {
    for (const context of browser.contexts()) await context.close();
  }, 100_000);
  afterAll(async () => {
    await browser.close();
    await server.close();
  });

  const opened = async (at: string): Promise<Page> => {
    const page = await browser.newPage({ locale: "fr-FR", viewport: { width: 390, height: 780 } });
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route(/fonts\.g/, (route) => route.abort());
    await page.route(/\/shore\//, (route) => route.abort());
    await page.addInitScript(undrawn);
    await page.addInitScript(overheard);
    await page.goto(`${server.resolvedUrls?.local[0] ?? ""}#${at}`);
    await page.locator("#measure:not([disabled])").waitFor({ timeout: 90_000 });
    return page;
  };
  const sounds = (page: Page): Promise<ReturnType<Overheard["heard"]>> =>
    page.evaluate(() => (window as unknown as Overheard).heard());
  const told = (page: Page): Promise<string[]> =>
    page.evaluate(() => (window as unknown as Overheard).told);

  it("has the motif of the light of hydrogen, and at CERN that of the protons", async () => {
    const { lightOf, noteOf } = (await server.ssrLoadModule("/src/score.peras")) as {
      lightOf: (line: number) => number;
      noteOf: (round: number, line: number) => number;
    };
    const hertz = (note: number): number => 440 * 2 ** ((note - 69) / 12);
    /** Hundredths of a half tone from one to the other. */
    const apart = (a: number, b: number): number => 1200 * Math.log2(a / b);
    // Its four visible lines in a vacuum, in nanometres (NIST), forty octaves
    // down.
    for (const [line, length] of [656.47, 486.27, 434.17, 410.29].entries()) {
      const light = 299_792_458 / (length * 1e-9) / 2 ** 40;
      expect(Math.abs(apart(lightOf(line), light)), `line ${String(line)}`).toBeLessThan(1);
      // An organ has only the notes of its keys: the nearest, less than a
      // quarter of a half tone away.
      expect(Math.abs(apart(hertz(noteOf(1, line)), light))).toBeLessThan(25);
    }
    // The protons turn 11,245 times a second: four octaves down, the major
    // third over the root of the round.
    expect(Math.abs(apart(hertz(noteOf(4, 3)), 11_245 / 2 ** 4))).toBeLessThan(15);
    expect([noteOf(4, 3) - noteOf(4, 1), noteOf(1, 3) - noteOf(1, 1)]).toEqual([4, 3]);
  });

  it("plays every stop whole, none too loud, and goes round with no seam", async () => {
    const score = (await server.ssrLoadModule("/src/score.peras")) as {
      __perasHeap: { array(kind: "f32", length: number): { view(): Float32Array } };
      hall(re: unknown, im: unknown, last: number, seed: number): void;
      play(stop: number, l: unknown, r: unknown, re: unknown, im: unknown): void;
      once(which: number, l: unknown, r: unknown, re: unknown, im: unknown): void;
    };
    const long = 524_288;
    const [l, r, re, im] = [0, 1, 2, 3].map(() => score.__perasHeap.array("f32", long));
    if (l === undefined || r === undefined) throw new Error("no memory");
    score.hall(re, im, 5.2, 7);
    const measured = (side: Float32Array): { peak: number; loud: number; seam: number } => {
      let [peak, sum, step] = [0, 0, 0];
      for (let i = 0; i < side.length; i++) {
        const x = side[i] ?? NaN;
        peak = Math.max(peak, Math.abs(x));
        sum += x * x;
        if (i > 0) step = Math.max(step, Math.abs(x - (side[i - 1] ?? NaN)));
      }
      const seam = Math.abs((side[0] ?? NaN) - (side[side.length - 1] ?? NaN));
      return { peak, loud: Math.sqrt(sum / side.length), seam: seam / step };
    };
    const seen = new Set<string>();
    for (const [stop, { id }] of stops.entries()) {
      score.play(stop, l, r, re, im);
      for (const side of [l, r]) {
        const { peak, loud, seam } = measured(side.view());
        expect(peak, id).toBeLessThan(0.95);
        expect(loud, id).toBeGreaterThan(0.01);
        // The last sample leads to the first as any to the next.
        expect(seam, id).toBeLessThan(1);
        if (side === l) seen.add(loud.toFixed(6));
      }
    }
    // Each its own.
    expect(seen.size).toBe(stops.length);
    // The shock: a breath, nothing, then the loudest there is.
    score.once(0, l, r, re, im);
    const shock = l.view().slice(0, 288_000);
    const part = (from: number, to: number): number =>
      measured(shock.subarray(from * 32_000, to * 32_000)).loud;
    expect(part(1.2, 1.27)).toBeLessThan(0.25 * part(0.9, 1.1));
    expect(part(1.3, 1.6)).toBeGreaterThan(4 * part(0.9, 1.1));
    expect(part(8.9, 9)).toBeLessThan(0.001);
  });

  it("has every stop said in both languages, its words in step with its voice", async () => {
    const page = await browser.newPage();
    // Its voice alone is read: the program would compute a universe beside it.
    await page.route(/fonts\.g|\/src\/main\.ts/, (route) => route.abort());
    await page.goto(server.resolvedUrls?.local[0] ?? "");
    for (const language of ["en", "fr"] as const) {
      const files = readdirSync(`${app}/public/voice/${language}`).sort();
      expect(files).toEqual(stops.map(({ id }) => `${id}.mp3`).sort());
      const lengths = await page.evaluate(
        async ([ids, folder]) => {
          const context = new OfflineAudioContext(1, 1, 32_000);
          const one = async (id: string): Promise<number> => {
            const answer = await fetch(`./voice/${folder}/${id}.mp3`);
            return (await context.decodeAudioData(await answer.arrayBuffer())).duration;
          };
          return Promise.all(ids.map(one));
        },
        [stops.map(({ id }) => id), language] as const,
      );
      for (const [i, { id }] of stops.entries()) {
        const line = guide[id]?.[language];
        if (line === undefined) throw new Error(`${id} is not said in ${language}`);
        // The recording ends within a second of its last word.
        const rest = (lengths[i] ?? 0) - line.long;
        expect(rest, id).toBeGreaterThan(0);
        expect(rest, id).toBeLessThan(1);
        expect(line.at.length, id).toBe(line.said.length);
        expect(line.at[0]).toBe(0);
        for (const [k, from] of line.at.entries()) {
          // Slow enough to be read, fast enough to be speech.
          const until = line.at[k + 1] ?? line.long;
          const letters = (line.said[k] ?? "").length / (until - from);
          expect(letters, `${id}: ${line.said[k] ?? ""}`).toBeGreaterThan(5);
          expect(letters, `${id}: ${line.said[k] ?? ""}`).toBeLessThan(25);
        }
      }
    }
    await page.close();
  });

  it("takes the wish for sound at the first touch, before the program is there", async () => {
    const done = steps("the wish for sound");
    const page = await browser.newPage({
      locale: "fr-FR",
      viewport: { width: 390, height: 780 },
      hasTouch: true,
    });
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route(/fonts\.g|\/shore\//, (route) => route.abort());
    await page.addInitScript(undrawn);
    await page.addInitScript(overheard);
    // The program comes late, as on a slow line.
    let come = (): void => undefined;
    const late = new Promise<void>((done) => {
      come = done;
    });
    await page.route(/\/src\/main\.ts/, async (route) => {
      await late;
      await route.continue();
    });
    await page.goto(server.resolvedUrls?.local[0] ?? "", { waitUntil: "commit" });
    done("page");
    const wish = page.locator("#hear");
    await wish.tap();
    done("touch");
    // It answers at once, and is kept.
    expect(await wish.getAttribute("aria-pressed")).toBe("true");
    expect(await wish.textContent()).toBe("Le son viendra avec l’univers");
    come();
    await page.locator("#name", { hasText: /\S/ }).waitFor({ timeout: 90_000 });
    done("program");
    await page.locator("#measure:not([disabled])").waitFor({ timeout: 90_000 });
    done("universe");
    expect(await page.getAttribute("#sound", "aria-pressed")).toBe("true");
    // Nothing more is offered to one who has it, and what is awaited is said.
    expect(await page.locator("#listen").isVisible()).toBe(false);
    await expect
      .poll(() => told(page), { timeout: 20_000 })
      .toContain("Cordes: Nous partons du plus petit.");
    done("words");
    await expect
      .poll(async () => (await sounds(page)).loud, { timeout: 20_000 })
      .toBeGreaterThan(0.005);
    done("sound");
    expect(errors).toEqual([]);
  });

  it("is silent until it is asked, then follows the ring either way", async () => {
    const page = await opened("sombres");
    const asked: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/voice/")) asked.push(new URL(r.url()).pathname);
    });
    await page.waitForTimeout(1500);
    expect(await sounds(page)).toEqual({ contexts: 0, state: "none", loud: 0 });
    expect(asked).toEqual([]);
    expect(await page.locator("#voice").isVisible()).toBe(false);

    // A great button offers it, under the thumb; what it does is said at once.
    await page.click("#listen");
    expect(await page.locator("#listen").isVisible()).toBe(false);
    await expect
      .poll(() => told(page), { timeout: 10_000 })
      .toContain("Âges sombres: L’orchestre s’accorde…");
    const loud = async (): Promise<number> => (await sounds(page)).loud;
    await expect.poll(loud, { timeout: 30_000 }).toBeGreaterThan(0.005);
    await expect
      .poll(() => told(page), { timeout: 20_000 })
      .toContain("Âges sombres: Puis tout s’éteint.");
    expect(asked[0]).toBe("/voice/fr/sombres.mp3");
    // The journey goes on by itself, once all is said.
    await expect.poll(() => page.textContent("#name"), { timeout: 40_000 }).toBe("Toile cosmique");
    expect(await told(page)).toContain("Âges sombres: Dans ce noir, la gravité travaille déjà.");

    // The ring is turned far: the voice falls silent, and tells where one
    // lands, not what one flew over.
    const caption = page.locator("#caption");
    await expect
      .poll(async () => (await told(page)).at(-1), { timeout: 20_000 })
      .toMatch(/^Toile cosmique: \S/);
    await page.locator("#time").evaluate((bar: HTMLInputElement) => {
      bar.value = "0.3";
      bar.dispatchEvent(new Event("input"));
    });
    await expect.poll(() => caption.getAttribute("class"), { timeout: 5000 }).not.toBe("on");
    const landed = "Voie lactée: Celle-ci est la nôtre : la Voie lactée.";
    await expect.poll(() => told(page), { timeout: 30_000 }).toContain(landed);
    for (const flown of ["Quasar", "Trou noir", "Amas"])
      expect(
        (await told(page)).filter((line) => line.startsWith(`${flown}: `) && line !== `${flown}: `),
      ).toEqual([]);
    // Back, against time.
    await page.keyboard.press("ArrowLeft");
    await expect
      .poll(() => told(page), { timeout: 30_000 })
      .toContain("Amas: Dix milliards d’années ont passé.");

    // The voice alone is turned off, then all of it.
    await page.click("#voice");
    await expect.poll(() => caption.getAttribute("class"), { timeout: 5000 }).not.toBe("on");
    await expect.poll(loud, { timeout: 5000 }).toBeGreaterThan(0.005);
    await page.click("#sound");
    await expect.poll(async () => (await sounds(page)).state, { timeout: 5000 }).toBe("suspended");
    expect(await page.locator("#voice").isVisible()).toBe(false);
    expect(errors).toEqual([]);
  });
});
