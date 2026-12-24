import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// The infinities (idea I077): the physics against what is measured or known
// in closed form, then the page itself.
const app = fileURLToPath(new URL("..", import.meta.url));

// These machines draw with no graphics card, where a cloud of 262,144 points
// takes seconds. Both run in the page before its own program.

/** Where words are read, or a solid, and not a cloud: its first points alone,
 * which are the whole of it, thinner. */
function thinned(): void {
  const all = WebGL2RenderingContext.prototype;
  // eslint-disable-next-line @typescript-eslint/unbound-method -- called on its own context below
  const draw = all.drawArrays;
  all.drawArrays = function (mode, first, count) {
    draw.call(this, mode, first, mode === this.POINTS ? Math.min(count, 4096) : count);
  };
}
/** Gives the page `draws(n)`: n frames more, then none until it is asked
 * again, so that a picture of it is taken at leisure. */
function counted(): void {
  const ask = requestAnimationFrame.bind(window);
  let left = Infinity;
  let next: FrameRequestCallback[] = [];
  let drawn: (() => void) | null = null;
  const step = (time: number): void => {
    if (left <= 0) {
      drawn?.();
      return;
    }
    left--;
    const now = next;
    next = [];
    for (const f of now) f(time);
  };
  window.requestAnimationFrame = (f) => {
    next.push(f);
    return next.length === 1 ? ask(step) : 0;
  };
  const draws = (many: number): Promise<void> =>
    new Promise((done) => {
      const stopped = left <= 0;
      [left, drawn] = [many, done];
      if (stopped) ask(step);
    });
  Object.assign(window, { draws });
}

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
    await page.addInitScript(thinned);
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
    // Around the black hole nothing turns nearer than the last ring that can,
    // three of its radii, and the disc is thin.
    let [nearest, tall, inDisc] = [Infinity, 0, 0];
    mean(drawn(matter.vortex), (x, y, z, v) => {
      if (v > 0.52 || Math.abs(v - 0.3) < 0.001) return 0;
      nearest = Math.min(nearest, Math.hypot(x, z) * 120);
      tall += Math.abs(y) / Math.hypot(x, z);
      return inDisc++;
    });
    expect(nearest).toBeGreaterThan(3);
    expect(tall / inDisc).toBeLessThan(0.03);
    // The first light is a ball around us, as much of it colder as warmer; two
    // like jets leave a quasar. Both by their laws, with no picture.
    const blind =
      (make: typeof matter.jets): typeof matter.atom =>
      (out, n) => {
        make(out, n, [], 0, 0);
      };
    let [warm, still] = [0, 0];
    mean(drawn(blind(matter.firstLight)), (x, y, z, v) => {
      if (Math.abs(Math.hypot(x, y, z) - 0.42) > 0.01) return 0;
      warm += v;
      return still++;
    });
    expect(still / count).toBeGreaterThan(0.85);
    expect(warm / still).toBeCloseTo(0.5, 1);
    expect(mean(drawn(blind(matter.jets)), (_x, y) => Math.sign(y))).toBeCloseTo(0, 1);
  });

  it("bends light around a black hole as it is known to", async () => {
    const { bend, passing, turnedBy } = (await server.ssrLoadModule(
      "/src/bend.peras",
    )) as typeof import("../src/bend.peras");
    const bent = (b: number): number => 2 * turnedBy(b) - Math.PI;
    // Far from it, twice its radius over the distance: Einstein's angle.
    expect((bent(1e4) * 1e4) / 2).toBeCloseTo(1, 3);
    // At the edge of the shadow light goes round the hole before it leaves, by
    // the formula of Darwin (1959).
    const round = Math.log(216 * (7 - 4 * Math.sqrt(3))) - Math.PI;
    for (const near of [1e-3, 1e-4, 1e-5])
      expect(bent((Math.sqrt(27) / 2) * (1 + near))).toBeCloseTo(round - Math.log(near), 2);
    // Down its column of the table, what falls comes to the hole, and what
    // passes to its nearest point, where 1/b² is u² - u³.
    const [wide, high] = [512, 128];
    const out = new Float32Array(2 * wide * (high + 1));
    bend(out, wide, high);
    for (let i = 0; i < wide; i++) {
      const at = 2 * ((high - 1) * wide + i);
      const last = (out[at] ?? 0) + (out[at + 1] ?? 0);
      const whole = i < wide / 2 ? last : last ** 2 * (1 - last / passing(i, wide));
      expect(Math.abs(whole - 1)).toBeLessThan(0.001);
    }
  });

  it("gives each point a neighbour's place in the next shape, and loses none", async () => {
    const matter = (await server.ssrLoadModule(
      "/src/matter.peras",
    )) as typeof import("../src/matter.peras");
    const count = 32_768;
    const [before, after] = [new Uint16Array(4 * count), new Uint16Array(4 * count)];
    matter.galaxy(before, count);
    matter.galaxy(after, count);
    matter.arrange(after, count);
    const each = (data: Uint16Array): string[] =>
      Array.from({ length: count }, (_, i) => data.subarray(4 * i, 4 * i + 4).join()).sort();
    expect(each(after)).toEqual(each(before));
    // The step the page deals the points with is the module's own.
    const step = matter.stride(count);
    expect(step).toBe((Math.floor(count * 0.6180339887498949) | 1) >>> 0);
    // Two points of like rank are near: nothing crosses the whole shape.
    const place = (rank: number): number[] => [...after.subarray(4 * rank, 4 * rank + 3)];
    const byRank = new Array<number>(count);
    for (let i = 0; i < count; i++) byRank[Math.imul(i, step) & (count - 1)] = i;
    let far = 0;
    for (let r = 1; r < count; r++) {
      const [a, b] = [place(byRank[r - 1] ?? 0), place(byRank[r] ?? 0)];
      far += Math.hypot(...a.map((v, k) => v - (b[k] ?? 0)));
    }
    expect(far / count / 65536).toBeLessThan(0.03);
    // And the first eighth of the points is the whole galaxy, thinner.
    const middle = (data: Uint16Array): number => {
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += Math.abs((data[i] ?? 0) - 32768);
      return sum / (data.length / 4);
    };
    expect(middle(after.subarray(0, count / 2)) / middle(after)).toBeCloseTo(1, 1);
  });

  it("puts the planets where they are", async () => {
    const matter = (await server.ssrLoadModule(
      "/src/matter.peras",
    )) as typeof import("../src/matter.peras");
    const at = (days: number): Float32Array => {
      const out = new Float32Array(24);
      matter.planets(out, days);
      return out;
    };
    const degrees = (p: Float32Array, i: number): number =>
      ((Math.atan2(p[3 * i + 2] ?? 0, p[3 * i] ?? 0) * 180) / Math.PI + 360) % 360;
    // The days each was seen in line with the Earth and the Sun: the transits
    // of Mercury and Venus, the oppositions of the others.
    for (const [i, seen] of [
      [0, "2019-11-11T15:20Z"],
      [1, "2012-06-06T01:29Z"],
      [3, "2003-08-28T18:00Z"],
      [4, "2024-12-07T21:00Z"],
      [5, "2024-09-08T04:35Z"],
      [6, "2024-11-17T02:45Z"],
      [7, "2024-09-21T00:17Z"],
    ] as const) {
      const day = at((Date.parse(seen) - Date.UTC(2000, 0, 1, 12)) / 86_400_000);
      const apart = Math.abs(((degrees(day, i) - degrees(day, 2) + 540) % 360) - 180);
      expect(apart).toBeLessThan(1);
    }
    // A year later the Earth is back.
    expect(Math.abs(degrees(at(365.256), 2) - degrees(at(0), 2))).toBeLessThan(0.1);
  });

  it("falls from the galaxy to the visitor's cell with no cut", async () => {
    const { eyeAt, wideAt } = (await server.ssrLoadModule(
      "/src/path.apeiron",
    )) as typeof import("../src/path.apeiron");
    const step = 1e-4;
    // Never a jump: at each ten-thousandth of the ring, the width changes by
    // less than a quarter of a power of ten, and the point looked at moves by
    // less than a seventh of the picture.
    for (let place = 0.07; place < 0.949; place += step)
      expect(Math.abs(Math.log10(wideAt(place + step) / wideAt(place)))).toBeLessThan(0.25);
    for (let place = 0.34; place < 0.5; place += step) {
      const [a, b] = [eyeAt(place), eyeAt(place + step)];
      expect(Math.abs(Math.log10(b.wide / a.wide))).toBeLessThan(0.05);
      expect(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / a.wide).toBeLessThan(0.15);
    }
    // The whole Earth, the ring in its country, the tunnel, the detector.
    const wide = (place: number): number => eyeAt(place).wide;
    expect(wide(0.38)).toBeGreaterThan(2 * 6.371e6);
    expect(wide(0.42)).toBeGreaterThan(2 * 4243);
    expect(wide(0.45)).toBeLessThan(10);
    expect(wide(0.474)).toBeGreaterThan(40);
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
    expect(j.sizeText(2.4e4)).toBe("24 km");
    expect(j.sizeText(6.3)).toBe("6,3 mètres");
    expect(j.sizeText(9e12)).toBe("8,3 heures de lumière");
    // As French counts: from two.
    expect(j.sizeText(1.5 * 9.4607e21)).toBe("1,5 million d’années‑lumière");
    expect(j.ageText(1.96e9 * 31557600)).toBe("2 milliards d’années");
    // Every photograph shown is credited where it is explained.
    const pictured = ["lumiere", "quasar", "amas", "galaxie", "soleil", "terre", "cern"];
    for (const s of stops) expect(s.credit.includes("NASA")).toBe(pictured.includes(s.id));
    // Quarks were set free within the first tenth of a millisecond.
    expect(j.matching(4e-15)).toBeLessThan(1e-3);
    expect(j.matching(4e-15)).toBeGreaterThan(1e-6);
    const at = j.placeOf(380_000 * 31557600);
    expect(stops[j.momentAt(at).stop]?.id).toBe("lumiere");
    // Up its left side time never goes back, though it waits where a quasar is
    // gone into.
    let before = 0;
    for (let place = 0; place < 0.5; place += 0.001) {
      const { seconds } = j.momentAt(place);
      expect(seconds).toBeGreaterThanOrEqual(before);
      before = seconds;
    }
  });

  it("closes the ring: the smallest and the first are one place", async () => {
    const j = (await server.ssrLoadModule(
      "/src/journey.apeiron",
    )) as typeof import("../src/journey.apeiron");
    const { wideAt } = (await server.ssrLoadModule(
      "/src/path.apeiron",
    )) as typeof import("../src/path.apeiron");
    // To see what is smaller takes the energy of a younger universe: down the
    // last stop, the size and that age go back together.
    let [size, age] = [Infinity, Infinity];
    for (let place = 0.9; place < 0.95; place += 0.0005) {
      const [wide, tied] = [wideAt(place), j.matching(wideAt(place))];
      expect(wide).toBeLessThanOrEqual(size);
      expect(tied).toBeLessThanOrEqual(age);
      [size, age] = [wide, tied];
    }
    // And they come to the figures the first stop begins with.
    const told = (place: number): (string | undefined)[] => {
      const t = j.told(j.momentAt(place), 150, wideAt(Math.min(place, 0.9499)));
      return [t.first, t.second];
    };
    expect(told(0.9499)).toEqual(["10⁻⁴³ seconde", "10⁻³⁵ mètre"]);
    expect(told(0.9501)).toEqual(told(0.9499));
  });

  it("writes every figure whole on a small phone", async () => {
    const j = (await server.ssrLoadModule(
      "/src/journey.apeiron",
    )) as typeof import("../src/journey.apeiron");
    const { wideAt } = (await server.ssrLoadModule(
      "/src/path.apeiron",
    )) as typeof import("../src/path.apeiron");
    const figures = Array.from({ length: 1000 }, (_, i) => {
      const [m, place] = [j.momentAt(i / 1000), i / 1000 >= 0.95 ? i / 1000 - 1 : i / 1000];
      const t = j.told(m, 150, (j.stops()[m.stop]?.size ?? 0) > 0 ? wideAt(place) : 0.7);
      return [t.first, t.second, t.firstName, t.secondName];
    });
    const small = await browser.newPage({ viewport: { width: 360, height: 740 } });
    await small.route(/fonts\.g|main\.ts/, (route) => route.abort());
    await small.goto(server.resolvedUrls?.local[0] ?? "");
    const cut = await small.evaluate((all) => {
      const box = (id: string, text = ""): DOMRect => {
        const e = document.getElementById(id);
        const words = document.createRange();
        if (e === null) throw new Error(id);
        e.textContent = text;
        words.selectNodeContents(e);
        return words.getBoundingClientRect();
      };
      return all.filter(([first, second, firstName, secondName]) => {
        const [a, b] = [box("first", first), box("second", second)];
        const [c, d] = [box("first-name", firstName), box("second-name", secondName)];
        return a.left < 0 || a.right > b.left || c.right > d.left || b.right > innerWidth;
      });
    }, figures);
    await small.close();
    expect(cut).toEqual([]);
  });

  /** A page of its own at a stop, still, the picture without its words; and
   * the mean light of a window of it, from 0 to 1, before the screen's curve. */
  interface Alone {
    own: Page;
    draws: (frames: number) => Promise<void>;
    light: (x: number, y: number, half: number) => Promise<number>;
  }
  const alone = async (
    stop: string,
    [width, height]: [number, number],
    thin: boolean,
  ): Promise<Alone> => {
    const own = await browser.newPage({ reducedMotion: "reduce", viewport: { width, height } });
    await own.route(/fonts\.g/, (route) => route.abort());
    await own.addInitScript(counted);
    if (thin) await own.addInitScript(thinned);
    await own.goto(`${server.resolvedUrls?.local[0] ?? ""}#${stop}`);
    await own.locator("#measure:not([disabled])").waitFor({ timeout: 90_000 });
    await own.addStyleTag({ content: "main, #names { display: none !important }" });
    // The time the worker makes the whole shape in.
    await own.waitForTimeout(1500);
    return {
      own,
      draws: (frames) =>
        own.evaluate(
          (many) => (window as unknown as { draws(many: number): Promise<void> }).draws(many),
          frames,
        ),
      light: async (x, y, half) => {
        const clip = { x: x - half, y: y - half, width: 2 * half, height: 2 * half };
        const shot = (await own.screenshot({ clip })).toString("base64");
        return own.evaluate(
          async ([data, side]) => {
            const image = await createImageBitmap(await (await fetch(data)).blob());
            const pen = new OffscreenCanvas(side, side).getContext("2d");
            if (pen === null) throw new Error("2d");
            pen.drawImage(image, 0, 0);
            const { data: all } = pen.getImageData(0, 0, side, side);
            let sum = 0;
            for (let i = 0; i < all.length; i += 4) sum += ((all[i + 1] ?? 0) / 255) ** 2.2;
            return sum / (all.length / 4);
          },
          [`data:image/png;base64,${shot}`, 2 * half] as const,
        );
      },
    };
  };

  it("gives a phone held upright the light of a wide screen", async () => {
    // The points of a phone on both, all of them.
    const { own, draws, light } = await alone("higgs", [300, 540], false);
    await draws(5);
    const upright = await light(150, 216, 50);
    await own.setViewportSize({ width: 540, height: 300 });
    await draws(5);
    const wide = await light(270, 120, 50);
    await own.close();
    expect(upright / wide).toBeGreaterThan(0.9);
    expect(upright / wide).toBeLessThan(1.1);
  });

  it("shows a black hole as its law has it: dark, and brighter where its disc comes", async () => {
    // The hole's radius is 10 points here, that of its shadow 2.6 times more.
    const { own, draws, light } = await alone("trounoir", [320, 240], true);
    await draws(4);
    const shadow = await light(152, 84, 4);
    const [comes, goes] = [await light(210, 104, 5), await light(110, 79, 5)];
    await own.close();
    expect(goes).toBeGreaterThan(3 * shadow);
    expect(comes).toBeGreaterThan(3 * goes);
  });

  it("shows the photographs of the Earth, and lets go of them far away", async () => {
    const asked: string[] = [];
    const note = (request: { url(): string }): void => {
      const name = /([\w-]+)\.webp/.exec(request.url())?.[1];
      if (name !== undefined) asked.push(name);
    };
    page.on("request", note);
    await page.goto(`${server.resolvedUrls?.local[0] ?? ""}#terre`);
    await page.locator("#measure:not([disabled])").waitFor({ timeout: 90_000 });
    await expect.poll(() => asked, { timeout: 30_000 }).toContain("earth-day");
    // Only the window's: nothing of the cluster while at the Earth.
    expect(asked).toEqual(expect.arrayContaining(["earth-clouds", "geneva", "sun"]));
    expect(asked).not.toContain("galaxies");
    page.off("request", note);
    // The picture in the middle of the screen is not black.
    await page.waitForTimeout(3000);
    const shot = await page.screenshot({ clip: { x: 200, y: 220, width: 60, height: 60 } });
    expect(shot.length).toBeGreaterThan(1500);
    expect(errors).toEqual([]);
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
      ["0.085", "Fond diffus", "observé"],
      ["0.145", "Toile cosmique", "observé"],
      ["0.183", "Quasar", "observé"],
      ["0.221", "Trou noir", "observé"],
      ["0.302", "Voie lactée", "observé"],
      ["0.38", "Terre", "observé"],
      ["0.42", "CERN", "observé"],
      ["0.448", "Tunnel", "observé"],
      ["0.474", "Détecteur", "observé"],
      ["0.56", "ADN", "observé"],
      ["0.915", "Inconnu", "hypothèse"],
      ["0.84", "Higgs", "observé"],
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
    expect(Number(await page.inputValue("#time"))).toBeLessThan(0.838);
    await page.click("#measure");
    await page.click("#run");
    await page.locator("#verdict", { hasText: "Sur cet appareil" }).waitFor({ timeout: 60_000 });
    expect(errors).toEqual([]);
  });
});
