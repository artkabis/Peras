import { Buffer } from "node:buffer";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Vec3 } from "../src/space.ts";
import { steps, undrawn } from "./steps.ts";

// The infinities (idea I077): the physics against what is measured or known
// in closed form, then the page itself.
const app = fileURLToPath(new URL("..", import.meta.url));

// These machines draw with no graphics card, where a cloud of 262,144 points
// takes seconds. Both run in the page before its own program.

/** Where words are read, or a solid, and not a cloud: one of its points in so
 * many, which is the whole of it, thinner. The page tells its shaders so by a
 * number of its own, `each`. */
function thinned(many: number): void {
  const all = WebGL2RenderingContext.prototype;
  /* eslint-disable @typescript-eslint/unbound-method -- each called on its own context below */
  const [draw, find, tell] = [all.drawArrays, all.getUniformLocation, all.uniform1ui];
  /* eslint-enable @typescript-eslint/unbound-method */
  const each = new Set<WebGLUniformLocation>();
  all.getUniformLocation = function (program, name) {
    const place = find.call(this, program, name);
    if (name === "each" && place !== null) each.add(place);
    return place;
  };
  all.uniform1ui = function (place, value) {
    tell.call(this, place, place !== null && each.has(place) ? value * many : value);
  };
  all.drawArrays = function (mode, first, count) {
    draw.call(this, mode, first, mode === this.POINTS ? Math.ceil(count / many) : count);
  };
}
/** Notes in `window.lattice` how far aside of the mesh the page draws its
 * points while they are in rows, as it tells its shaders. */
function watched(): void {
  const all = WebGL2RenderingContext.prototype;
  /* eslint-disable @typescript-eslint/unbound-method -- each called on its own context below */
  const [find, tell] = [all.getUniformLocation, all.uniform1f];
  /* eslint-enable @typescript-eslint/unbound-method */
  const lattice = new Set<WebGLUniformLocation>();
  all.getUniformLocation = function (program, name) {
    const place = find.call(this, program, name);
    if (name === "lattice" && place !== null) lattice.add(place);
    return place;
  };
  all.uniform1f = function (place, value) {
    if (place !== null && lattice.has(place)) Object.assign(window, { lattice: value });
    tell.call(this, place, value);
  };
}
/** Gives the page `draws(n, seen)`: n frames more, then none until it is asked
 * again, so that a picture of it is taken at leisure; of those, the last `seen`
 * alone are drawn, all of them unless told. None comes while the universe is
 * computed. With no graphics card, a frame costs up to a second and a half in
 * the CI: none is drawn that no one looks at (finding M125). */
function counted(): void {
  const ask = requestAnimationFrame.bind(window);
  let [left, seen] = [Infinity, Infinity];
  let next: FrameRequestCallback[] = [];
  let drawn: (() => void) | null = null;
  const all = WebGL2RenderingContext.prototype;
  for (const name of [
    "drawArrays",
    "drawArraysInstanced",
    "drawElements",
    "drawElementsInstanced",
  ] as const) {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called on its own context below
    const draw = all[name] as (...given: unknown[]) => void;
    Object.assign(all, {
      [name](this: WebGL2RenderingContext, ...given: unknown[]) {
        // Within a frame, `left` counts those that come after it. Unless told,
        // all are drawn: the graphics card moves matter from one to the next.
        if (seen === Infinity || left < seen) draw.apply(this, given);
      },
    });
  }
  const begin = (): void => {
    if (document.querySelector("#measure:not([disabled])") === null) setTimeout(begin, 100);
    else ask(step);
  };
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
    if (next.push(f) === 1) begin();
    return 0;
  };
  const draws = (many: number, last = Infinity): Promise<void> =>
    new Promise((done) => {
      const stopped = left <= 0;
      [left, seen, drawn] = [many, last, done];
      if (stopped) ask(step);
    });
  Object.assign(window, { draws });
}
/** Notes in `shapes` each whole shape the page's worker has given it: before,
 * eight thousand points stand for it. */
function shaped(): void {
  const shapes = new Set<string>();
  Object.assign(window, { shapes });
  const True = window.Worker;
  window.Worker = class extends True {
    constructor(...given: ConstructorParameters<typeof Worker>) {
      super(...given);
      this.addEventListener(
        "message",
        (e: MessageEvent<{ kind?: string; id?: string; small?: boolean; name?: string }>) => {
          if (e.data.small === false && e.data.id !== undefined) shapes.add(e.data.id);
          if (e.data.kind === "tear" || e.data.kind === "grain") shapes.add(e.data.kind);
          if (e.data.kind === "solid" && e.data.name !== undefined) shapes.add(e.data.name);
        },
      );
    }
  };
}

/** Frames 50 ms apart whatever the machine, as on a phone at twenty pictures
 * a second: the view turns with the time of its frames, and what is compared
 * before and after would turn with it (finding M097). */
function steady(): void {
  const ask = window.requestAnimationFrame.bind(window);
  let clock: number | null = null;
  window.requestAnimationFrame = (f) =>
    ask((time) => {
      clock = (clock ?? time) + 50;
      f(clock);
    });
}

/** A page whose shore never comes: her meshes and pictures are refused, and
 * the points stand for her. */
function ashore(): void {
  const get = window.fetch.bind(window);
  window.fetch = (input, init) =>
    String(input instanceof Request ? input.url : input).includes("/shore/")
      ? Promise.reject(new TypeError("no shore"))
      : get(input, init);
}

/** Refuses her meshes and pictures to a page whose test does not look at her:
 * drawn in software, she would only slow it. */
const SHORE = /\/shore\//;
const unshored = (page: Page): Promise<unknown> => page.route(SHORE, (route) => route.abort());

/** With no graphics card, on a machine that is slow that day, a picture or the
 * way out of a page may take more than the thirty seconds they are given: they
 * have the test's own time (finding M122). */
const PATIENT = { timeout: 90_000 };

describe("the two infinities", { timeout: 120_000 }, () => {
  let server: ViteDevServer;
  let browser: Browser;
  let page: Page;
  const errors: string[] = [];
  /** Hears what goes wrong in a page: an order the graphics card refuses is
   * only a warning, and the picture goes on without it. */
  const heard = (from: Page): void => {
    from.on("pageerror", (e) => errors.push(e.message));
    from.on("console", (m) => {
      if (m.text().includes("INVALID_")) errors.push(m.text());
    });
  };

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
    // In French, as the owner reads it; English has its own test.
    page = await browser.newPage({ locale: "fr-FR", viewport: { width: 480, height: 640 } });
    heard(page);
    await page.route(/fonts\.g/, (route) => route.abort());
    await page.addInitScript(thinned, 64);
  });
  /** The pages of one test, each closed when it ends, by a failure too: left
   * open, it would go on drawing, and the next test would pay for it. */
  const opened = new Set<Page>();
  const opens = async (options: Parameters<Browser["newPage"]>[0]): Promise<Page> => {
    const own = await browser.newPage(options);
    opened.add(own);
    own.once("close", () => opened.delete(own));
    return own;
  };
  afterEach(async () => {
    for (const own of opened) await own.close();
  }, 100_000);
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
    expect(Math.abs(m.age(1 / 1090.8) * 1e9 - 372_900)).toBeLessThan(1500);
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
    // How much they have grown by today, over what small ripples do.
    const grown = (seed: number, height?: number): number => {
      const states = universe(seed, height);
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
      const { x, y, z } = next.value.fields;
      for (const v of [x.view(), y.view(), z.view()])
        expect(v.every((p) => p >= 0 && p < N)).toBe(true);
      return last / first / (kernel.growth(1) / kernel.growth(START));
    };
    // Fifty times lower, ripples stay small: the theory is exact, and what is
    // missing is the computation's own error (M093).
    expect(Math.abs(grown(20261224, 0.02) - 1)).toBeLessThan(0.01);
    // At their own height the small ones take a little from the large ones.
    const own = grown(20261224);
    expect(own).toBeGreaterThan(0.95);
    expect(own).toBeLessThan(1);
    // A mass so near to the edge of the box that 32 bits put it there (M095).
    expect(universe(54).next().done).toBe(false);
  });

  it("ages and grows a universe of any content, and weaves its web from it", async () => {
    const c = (await server.ssrLoadModule(
      "/src/clock.peras",
    )) as typeof import("../src/clock.peras");
    const { universe, release } = (await server.ssrLoadModule(
      "/src/cosmos.ts",
    )) as typeof import("../src/cosmos.ts");
    // Matter alone, making space flat (Einstein and de Sitter): two thirds of
    // 1 / H0, its ripples growing as the scale factor. Open, the closed form.
    const hubble = 977.8 / 67.66;
    expect(c.ageIn(1, 1, 0)).toBeCloseTo((2 / 3) * hubble, 2);
    expect(c.growthIn(0.5, 1, 0)).toBeCloseTo(0.5, 3);
    const open = 0.3;
    const closed = 1 / (1 - open) - (open / (2 * (1 - open) ** 1.5)) * Math.acosh(2 / open - 1);
    expect(c.ageIn(1, open, 0)).toBeCloseTo(hubble * closed, 2);
    // Ours is what it was, to the last figure.
    expect([c.matterOf(1), c.lambdaOf(1)]).toEqual([0.3111, 0.6889]);
    expect(c.ageIn(1, c.matterOf(1), c.lambdaOf(1))).toBe(c.age(1));
    expect(c.curvature(c.matterOf(1), c.lambdaOf(1))).toBe(0);
    // From the same first ripples: no dark matter, no web; three times as much,
    // twice as much gathered; no dark energy, space like a saddle, much less.
    const gathered = (dark: number, energy: number): number => {
      const run = universe(20261224, 1, { matter: c.matterOf(dark), lambda: c.lambdaOf(energy) });
      let next = run.next();
      while (next.done !== true) next = run.next();
      release(next.value.fields);
      return next.value.gathered;
    };
    const ours = gathered(1, 1);
    expect(ours).toBeGreaterThan(0.2);
    expect(ours).toBeLessThan(0.3);
    expect(gathered(0, 1)).toBeLessThan(0.001);
    expect(gathered(3, 1)).toBeGreaterThan(2 * ours);
    expect(gathered(1, 0)).toBeLessThan(ours / 2);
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
    expect(Math.abs(atom - 10.5)).toBeLessThan(0.05);
    // The phosphates of DNA are about 0.95 nm from its axis.
    let [far, phosphates] = [0, 0];
    mean(drawn(matter.dna), (x, _y, z, v) => {
      if (v < 0.1) {
        far += Math.hypot(x, z) * 9;
        phosphates++;
      }
      return 0;
    });
    expect(Math.abs(far / phosphates - 0.95)).toBeLessThan(0.01);
    // The charge of a proton spreads over 0.8408 fm (CODATA 2022), in the mean
    // of squares: its cloud, in a box of 4 fm (M094).
    let [square, cloud] = [0, 0];
    mean(drawn(matter.proton), (x, y, z, v) => {
      if (v <= 0.031) {
        square += 16 * (x * x + y * y + z * z);
        cloud++;
      }
      return 0;
    });
    expect(Math.abs(Math.sqrt(square / cloud) / 0.8408 - 1)).toBeLessThan(0.02);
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
    // The same turn by another way, at sixty distances: the cubic by its roots,
    // then Simpson's rule, after a change that leaves nothing infinite.
    const other = (b: number): number => {
      let [low, high] = [0, 2 / 3];
      for (let i = 0; i < 100; i++) {
        const middle = (low + high) / 2;
        if (middle ** 2 - middle ** 3 < 1 / b ** 2) low = middle;
        else high = middle;
      }
      const near = (low + high) / 2;
      const apart = Math.sqrt((1 - near) ** 2 + 4 * near * (1 - near));
      const [first, last] = [(1 - near - apart) / 2, (1 - near + apart) / 2];
      const value = (t: number): number => {
        const u = near * (1 - t * t);
        return (2 * Math.sqrt(near)) / Math.sqrt((u - first) * (last - u));
      };
      const parts = 4000;
      let sum = value(0) + value(1);
      for (let i = 1; i < parts; i++) sum += value(i / parts) * (i % 2 === 1 ? 4 : 2);
      return sum / parts / 3;
    };
    for (let i = 0; i < 60; i++) {
      const b = (Math.sqrt(27) / 2) * (1 + 10 ** (-4 + (i / 59) * 7.5));
      // The whole turn is twice this; the gap, in degrees.
      expect(Math.abs(turnedBy(b) - other(b)) * (360 / Math.PI)).toBeLessThan(0.001);
    }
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

  it("tears a star as the law of the hole has it, and feeds the disc with it", async () => {
    const { around, span, tear } = (await server.ssrLoadModule(
      "/src/tear.peras",
    )) as typeof import("../src/tear.peras");
    // From one nearest place to the next a way turns by more than a circle:
    // the integral of Schwarzschild's law, here by the rule of trapezoids.
    const whole = (near: number, away: number): number => {
      const [low, high] = [1 / away, 1 / near];
      let sum = 0;
      for (let i = 0; i < 2000; i++) {
        const u = (low + high) / 2 + ((high - low) / 2) * Math.sin((Math.PI * (i + 0.5)) / 1000);
        sum += Math.PI / 1000 / Math.sqrt(1 - low - high - u);
      }
      return sum;
    };
    for (const [near, away] of [
      [7.5, 26.5],
      [30, 45],
      [800, 1700],
    ] as const)
      expect(Math.abs(around(near, away) / whole(near, away) - 1)).toBeLessThan(1e-5);
    // Einstein's formula far from it: 6π GM / (c² p), GM being a half here.
    const p = (2 * 800 * 1700) / 2500;
    expect(((around(800, 1700) - 2 * Math.PI) * p) / (3 * Math.PI)).toBeCloseTo(1, 1);

    const [wide, high] = [64, 512];
    const [out, feast] = [new Float32Array(12 * wide * high), new Float32Array(high)];
    tear(out, feast, wide, high);
    expect(out.every(Number.isFinite)).toBe(true);
    const at = (layer: number, second: number, slice: number, k: number): number =>
      out[
        4 * (wide * high * layer + Math.round((second / span()) * (high - 1)) * wide + slice) + k
      ] ?? 0;
    const far = (second: number, slice: number): number =>
      Math.hypot(at(0, second, slice, 0), at(0, second, slice, 1), at(0, second, slice, 2));
    const apart = (second: number, a: number, b: number): number =>
      Math.hypot(...[0, 1, 2].map((k) => at(0, second, a, k) - at(0, second, b, k)));
    // Whole while it comes, its two ends as far apart as it is wide; then four
    // times, ten times farther.
    const size = apart(1, 0, wide - 1);
    expect(apart(3, 0, wide - 1) / size).toBeCloseTo(1, 2);
    expect(apart(5.4, 0, wide - 1) / size).toBeGreaterThan(4);
    expect(apart(9, 0, wide - 1) / size).toBeGreaterThan(10);
    // What was nearest to the hole is held by it the most: it comes back first.
    expect(far(11, wide - 1)).toBeLessThan(0.5 * far(11, 0));
    // In the end all of it turns with the disc, almost flat where it came by a
    // tilted way, and shines no more by itself.
    const last = span() - 0.1;
    for (const slice of [0, 20, 40, wide - 1]) {
      expect(far(last, slice)).toBeLessThan(13);
      expect(Math.abs(at(0, last, slice, 1))).toBeLessThan(0.2 * far(last, slice));
      expect(at(0, last, slice, 3)).toBeCloseTo(0, 3);
    }
    const most = feast.indexOf(Math.max(...feast)) / (high - 1);
    expect(Math.max(...feast)).toBeCloseTo(1, 5);
    expect(most * span()).toBeGreaterThan(14);
    expect(feast[0]).toBe(0);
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
    // Points of neighbouring numbers are near: nothing crosses the whole shape.
    const place = (i: number): number[] => [...after.subarray(4 * i, 4 * i + 3)];
    let far = 0;
    for (let i = 1; i < count; i++) {
      const [a, b] = [place(i - 1), place(i)];
      far += Math.hypot(...a.map((v, k) => v - (b[k] ?? 0)));
    }
    expect(far / count / 65536).toBeLessThan(0.03);
    // And one point in eight is the whole galaxy, thinner.
    const middle = (each: number): number => {
      let sum = 0;
      for (let i = 0; i < count; i += each) sum += Math.abs((after[4 * i] ?? 0) - 32768);
      return (sum * each) / count;
    };
    expect(middle(8) / middle(1)).toBeCloseTo(1, 1);
  });

  it("lets a finger go through a fluid: rings of sound, then whirls that fade", async () => {
    const { flow, TOLD } = (await server.ssrLoadModule(
      "/src/flow.ts",
    )) as typeof import("../src/flow.ts");
    const n = 64;
    const out = new Float32Array(TOLD * n * n);
    // What each cell tells: 0 and 1 its speed, 2 its pressure, 3 its whirl.
    const at = (x: number, y: number, k: number): number =>
      out[4 * ((y & 63) * n + (x & 63)) + k] ?? 0;
    const all = (of: (x: number, y: number) => number): number => {
      let sum = 0;
      for (let i = 0; i < n * n; i++) sum += of(i % n, i >> 6);
      return sum;
    };
    const still = { x: 32, y: 32, vx: 0, vy: 0, radius: 4, hold: 1, swell: 0 };
    // Where a finger grows, matter is pushed away: a ring leaves it at the
    // speed of sound, 1.4 times the sheet's side in a second.
    const bell = flow(n);
    bell.step({ ...still, hold: 0, swell: 400 });
    for (let i = 1; i < 14; i++) bell.step(null);
    bell.tell(out);
    const [mass, reach] = [
      all((x, y) => at(x, y, 2) ** 2),
      all((x, y) => at(x, y, 2) ** 2 * Math.hypot(x - 31.5, y - 31.5)),
    ];
    expect(reach / mass / ((1.4 * n * 14) / 60)).toBeGreaterThan(0.95);
    expect(reach / mass / ((1.4 * n * 14) / 60)).toBeLessThan(1.1);
    // A finger drawn through it leaves whirls, one each way on each side of its
    // way; once the sound is gone they push nothing apart or together.
    const wake = flow(n);
    for (let i = 0; i < 20; i++) wake.step({ ...still, x: 16 + i * 1.6, vx: 96 });
    const moving = (): number => {
      wake.tell(out);
      return all((x, y) => at(x, y, 0) ** 2 + at(x, y, 1) ** 2);
    };
    let before = moving();
    expect(at(40, 38, 3) * at(40, 26, 3)).toBeLessThan(0);
    for (let second = 0; second < 3; second++) {
      for (let i = 0; i < 60; i++) wake.step(null);
      const now = moving();
      expect(now).toBeLessThan(before / 3);
      before = now;
    }
    const [apart, round] = [
      all(
        (x, y) =>
          ((at(x + 1, y, 0) - at(x - 1, y, 0) + at(x, y + 1, 1) - at(x, y - 1, 1)) / 2) ** 2,
      ),
      all(
        (x, y) =>
          ((at(x + 1, y, 1) - at(x - 1, y, 1) - at(x, y + 1, 0) + at(x, y - 1, 0)) / 2) ** 2,
      ),
    ];
    expect(apart / round).toBeLessThan(0.02);
    // However hard it is struck, every number stays one.
    for (let i = 0; i < 40; i++) wake.step({ ...still, vx: 1e5 * (-1) ** i, vy: 1e5, swell: 1e5 });
    wake.tell(out);
    expect(out.every(Number.isFinite)).toBe(true);
  });

  it("draws less where pictures are late, sharpness last, and more again after", async () => {
    const { care, levels } = (await server.ssrLoadModule(
      "/src/care.ts",
    )) as typeof import("../src/care.ts");
    const drawn = levels(1_048_576, 2);
    const never = (): boolean => false;
    /** Plays `seconds` of pictures, each as long as its step takes. */
    const play = (
      c: ReturnType<typeof care>,
      seconds: number,
      takes: (step: number) => number,
    ): void => {
      for (let t = 0; t < seconds;) {
        const dt = Math.max(1 / 60, takes(c.level));
        c.shown(dt, never);
        t += dt;
      }
    };
    // A card that carries a quarter of the points and no more: it keeps the
    // whole fineness of the screen.
    const slow = care(drawn.length);
    play(slow, 30, (i) => ((drawn[i]?.part ?? 1) > 0.25 ? 0.05 : 0.016));
    expect(drawn[slow.level]).toEqual({ grains: 1, part: 0.25, fine: 2 });
    // Tried above again, but less and less often: hardly a picture is late.
    let late = 0;
    play(slow, 120, (i) => {
      const long = (drawn[i]?.part ?? 1) > 0.25 ? 0.05 : 0.016;
      late += long > 0.03 ? long : 0;
      return long;
    });
    expect(late).toBeLessThan(6);
    // A page slow for a moment, as it computes, comes back to all it can draw.
    const busy = care(drawn.length);
    play(busy, 5, () => 0.08);
    expect(busy.level).toBeGreaterThan(3);
    play(busy, 25, () => 0.012);
    expect(busy.level).toBe(0);
    // A screen that shows thirty pictures a second is not a slow card: to draw
    // less there changes nothing, and all is drawn again.
    const thirty = care(drawn.length);
    play(thirty, 20, () => 1 / 30);
    expect(thirty.level).toBe(0);
  });

  /** The people of the collider, as the page unpacks them. */
  const people = (): Uint8Array<ArrayBuffer> => {
    const packed: unknown = JSON.parse(readFileSync(`${app}public/people.json`, "utf8"));
    return Uint8Array.from(gunzipSync(Buffer.from(String(packed), "base64")));
  };

  it("pairs the letters of the DNA, two to a rung, A with T and G with C", async () => {
    const { rungs, __perasHeap: heap } = (await server.ssrLoadModule(
      "/src/matter.peras",
    )) as typeof import("../src/matter.peras");
    const out = heap.array("f32", 27 * 8);
    rungs(out);
    const told = out.view().slice();
    out.release();
    const met = new Set<number>();
    for (let n = 0; n < 27; n++) {
      const [a = 9, ax = 0, ay = 0, az = 0, b = 9, bx = 0, by = 0, bz = 0] = told.subarray(
        8 * n,
        8 * n + 8,
      );
      // 0 adenine, 1 guanine, 2 thymine, 3 cytosine.
      expect((a + 2) % 4).toBe(b);
      met.add(a);
      // On one level, 0.34 nm over the last, and near enough to hold hands.
      expect(ay).toBe(by);
      expect(ay * 9).toBeCloseTo((n - 13) * 0.34, 5);
      expect(Math.hypot(ax - bx, az - bz) * 9).toBeLessThan(1.1);
    }
    expect(met.size).toBe(4);
  });

  it("puts people where they stand, their hands on the rail", async () => {
    const { bodies } = (await server.ssrLoadModule(
      "/src/people.ts",
    )) as typeof import("../src/people.ts");
    const { raised } = (await server.ssrLoadModule(
      "/src/yard.ts",
    )) as typeof import("../src/yard.ts");
    const { corners, faces, starts } = bodies(people());
    for (let who = 0; who < 2; who++) {
      const [from = 0, face = 0, to = 0, last = 0] = starts.subarray(2 * who, 2 * who + 4);
      const own = Array.from({ length: to - from }, (_, i) => corners.subarray(9 * (from + i)));
      const [low, high] = [Math.min, Math.max].map((f) => own.reduce((v, c) => f(v, c[1] ?? 0), 1));
      expect(low).toBeCloseTo(0, 2);
      expect(high).toBeGreaterThan(1.65);
      expect(high).toBeLessThan(1.8);
      // Each way is a way, each face three of its own corners.
      for (const c of own) expect(Math.hypot(c[3] ?? 0, c[4] ?? 0, c[5] ?? 0)).toBeCloseTo(1, 1);
      expect(Math.max(...faces.subarray(3 * face, 3 * last))).toBe(own.length - 1);
    }
    // The reader's hands are on the rail at the end of the bridge, not in it
    // nor over it.
    const hall = raised("hall", people());
    let nearest = 9;
    for (let c = 0; c < hall.corners.length; c += 16) {
      const [x = 0, y = 0, z = 0] = hall.corners.subarray(c, c + 3);
      if (hall.corners[c + 6] !== 14 || Math.abs(z - 0.12) > 0.5 || x < -13.6 || x > -12) continue;
      nearest = Math.min(nearest, Math.hypot(x + 12.7, y + 3.57));
    }
    expect(nearest).toBeGreaterThan(0.005);
    expect(nearest).toBeLessThan(0.05);
  });

  it("keeps in pictures the light that rays bring to the collider", async () => {
    const { raised, places, thicket, PLANS, SPOT } = (await server.ssrLoadModule(
      "/src/yard.ts",
    )) as typeof import("../src/yard.ts");
    const { KEPT } = (await server.ssrLoadModule(
      "/src/machine.ts",
    )) as typeof import("../src/machine.ts");
    const rays = (await server.ssrLoadModule(
      "/src/rays.peras",
    )) as typeof import("../src/rays.peras");
    const heap = rays.__perasHeap;
    for (const name of ["tunnel", "hall"] as const) {
      const { side } = PLANS[name];
      const solid = raised(name, people());
      const { spots, back } = places(solid, side);
      const wood = thicket(solid, name, false);
      // What shines shows the ground and the walls: each of the sheets it reads
      // is the one it takes it for, by what it is made of and where it is.
      const shown = [0, 1, 2, 3].map((i) => {
        const [x, y] = solid.marks.slice(5 * i, 5 * i + 2);
        for (let k = 0; k < solid.sheets.length; k += 9) {
          const c = solid.corners.subarray(16 * (solid.sheets[k] ?? 0));
          if (Math.round(c[8] ?? 0) === x && Math.round(c[9] ?? 0) === y)
            return [c[6], Math.sign(c[2] ?? 0)];
        }
        return [];
      });
      const [WALL, GROUND, PIPE, PANEL, FLOOR] = [0, 1, 3, 9, 10];
      if (name === "tunnel")
        expect(shown.slice(0, 3)).toEqual([
          [WALL, 1],
          [GROUND, -1],
          [PIPE, -1],
        ]);
      else
        expect(shown).toEqual([
          [FLOOR, -1],
          [PANEL, -1],
          [PANEL, 1],
          [PANEL, 1],
        ]);
      // The picture, as a browser reads it.
      await page.goto(`${server.resolvedUrls?.local[0] ?? ""}light-${name}.webp`);
      const picture = Buffer.from(
        await page.evaluate(async () => {
          const image = await createImageBitmap(await (await fetch(location.href)).blob());
          const paper = new OffscreenCanvas(image.width, image.height);
          const pen = paper.getContext("2d");
          pen?.drawImage(image, 0, 0);
          const all = pen?.getImageData(0, 0, image.width, image.height).data ?? [];
          let text = "";
          for (let i = 0; i < all.length; i += 4)
            text += String.fromCharCode(all[i] ?? 0, all[i + 1] ?? 0, all[i + 2] ?? 0);
          return btoa(text);
        }),
        "base64",
      );
      expect(picture.length).toBe(3 * side * solid.rows);
      const light = (texel: number, n: number): number =>
        KEPT.dark * (2 ** (((picture[3 * texel + n] ?? 0) / 255) * KEPT.stops) - 1);
      // Four hundred places, but the lamps themselves.
      const all = spots[0] ?? [];
      const step = Math.floor(all.length / SPOT / 400);
      const some = Array.from({ length: 400 }, (_, i) =>
        all.slice(SPOT * i * step, SPOT * (i * step + 1)),
      ).filter((s) => ![5, 6, 19].includes(s[7] ?? 0));
      const reals = (data: ArrayLike<number>): ReturnType<typeof heap.array<"f32">> => {
        const made = heap.array("f32", data.length);
        made.view().set(data);
        return made;
      };
      const count = wood.faces.length / 3;
      const [corners, lamps, mine] = [reals(wood.corners), reals(wood.lamps), reals(some.flat())];
      const faces = heap.array("i32", 3 * count);
      faces.view().set(wood.faces);
      const [boxes, packs] = [heap.array("f32", 24 * count), heap.array("f32", 36 * count)];
      const [kids, names] = [heap.array("i32", 4 * count), heap.array("i32", 4 * count)];
      rays.grow(corners, faces, count, boxes, kids, packs, names);
      const BEYOND = 192;
      const [got, seen] = [
        heap.array("f32", 4 * some.length),
        heap.array("i32", BEYOND * some.length),
      ];
      rays.shine(
        ...([corners, faces, boxes, kids, packs, names, lamps, lamps.length / 12] as const),
        ...([mine, 0, some.length, side, 128, 4, BEYOND, got, seen] as const),
      );
      // What comes straight, and what each face seen sends on of its own light
      // is the light of the place: the picture agrees with itself.
      const [straight, met] = [got.view(), seen.view()];
      const off = some.map((s, i) => {
        let sum = straight[4 * i + 1] ?? 0;
        for (let j = 0; j < BEYOND; j++) {
          const t = met[BEYOND * i + j] ?? -1;
          if (t >= 0) sum += ((back[3 * t + 1] ?? 0) * light(t, 1)) / BEYOND;
        }
        return Math.abs(Math.log2((sum + KEPT.dark) / (light(s[6] ?? 0, 1) + KEPT.dark)));
      });
      off.sort((a, b) => a - b);
      expect(off[Math.floor(off.length / 2)]).toBeLessThan(0.08);
      expect(off[Math.floor(off.length * 0.9)]).toBeLessThan(0.3);
      for (const l of [corners, lamps, mine, boxes, packs, got]) l.release();
      for (const l of [faces, kids, names, seen]) l.release();
    }
  });

  it("draws the land over the collider with few faces, each where the ground is", async () => {
    const { landed } = (await server.ssrLoadModule(
      "/src/yard.ts",
    )) as typeof import("../src/yard.ts");
    const { LAND } = (await server.ssrLoadModule(
      "/src/land.ts",
    )) as typeof import("../src/land.ts");
    await page.goto(`${server.resolvedUrls?.local[0] ?? ""}cern-shape.webp`);
    const read = await page.evaluate(async () => {
      const image = await createImageBitmap(await (await fetch(location.href)).blob());
      const paper = new OffscreenCanvas(image.width, image.height);
      const pen = paper.getContext("2d");
      pen?.drawImage(image, 0, 0);
      const all = pen?.getImageData(0, 0, image.width, image.height).data ?? [];
      let text = "";
      for (let i = 0; i < all.length; i += 4) text += String.fromCharCode(all[i] ?? 0);
      return btoa(text);
    });
    const heights = Buffer.from(read, "base64");
    expect(heights.length).toBe(1024 * 1280);
    const picture = new Uint8Array(4 * heights.length);
    for (const [i, v] of heights.entries()) picture[4 * i] = v;
    const { corners, faces } = landed(picture);
    // One in fifteen of the two million of the whole.
    expect(faces.length / 3).toBeLessThan((2 * 1024 * 1024) / 15);
    // No crack: a side is that of two faces, or lies at the edge.
    const [half, sides] = [LAND.half, new Map<number, number>()];
    const many = corners.length / 4;
    const place = (i: number): [number, number, number] => [
      ((corners[4 * i] ?? 0) - LAND.middle[0] + half) / 2,
      (LAND.middle[1] + half - (corners[4 * i + 1] ?? 0)) / 2,
      (corners[4 * i + 2] ?? 0) + (corners[4 * i + 3] ?? 0),
    ];
    const off: number[] = [];
    const metres: number[] = [];
    for (let f = 0; f < faces.length; f += 3) {
      const own = [0, 1, 2].map((k) => faces[f + k] ?? 0);
      for (const [k, a] of own.entries()) {
        const b = own[(k + 1) % 3] ?? 0;
        const side = many * Math.min(a, b) + Math.max(a, b);
        sides.set(side, (sides.get(side) ?? 0) + 1);
      }
      // The height in the middle of the face, against that of the ground there.
      if (f % 21 > 0) continue;
      const [a, b, c] = own.map(place) as [Vec3, Vec3, Vec3];
      const [x, y, h] = [0, 1, 2].map((k) => ((a[k] ?? 0) + (b[k] ?? 0) + (c[k] ?? 0)) / 3) as Vec3;
      const at = (n: number): number => Math.min(1023, Math.round(n));
      const stands = (heights[1024 * at(y) + at(x)] ?? 0) / 4;
      const [i, j] = [Math.min(254, Math.floor(x / 4)), Math.min(254, Math.floor(y / 4))];
      const ground = 405 + (heights[1024 * (1024 + j) + i] ?? 0) / 4;
      const far = Math.hypot(x - 512 + 26.5, y - 512 + 26.5);
      off.push(Math.abs(h - ground - stands) / (0.5 + 0.0075 * far));
      // A cell of the ground is two metres wide.
      if (2 * far < 100) metres.push(Math.abs(h - ground - stands));
    }
    for (const [side, times] of sides) {
      if (times === 2) continue;
      const [a, b] = [place(Math.floor(side / many)), place(side % many)];
      expect([0, 1].some((k) => a[k] === b[k] && (a[k] === 0 || a[k] === 1024))).toBe(true);
    }
    off.sort((a, b) => a - b);
    // In tolerances: what is cut is never judged but at the middle of a side.
    const nth = (part: number): number => off[Math.floor(part * off.length)] ?? 9;
    expect(nth(0.5)).toBeLessThan(0.5);
    expect(nth(0.9)).toBeLessThan(1.4);
    expect(nth(0.99)).toBeLessThan(4);
    // In metres, within a hundred of where the eye comes down.
    metres.sort((a, b) => a - b);
    expect(metres[Math.floor(metres.length / 2)]).toBeLessThan(0.5);
    expect(metres[Math.floor(metres.length * 0.9)]).toBeLessThan(2);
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
      expect(apart).toBeLessThan(0.1);
    }
    // A year later the Earth is back.
    expect(Math.abs(degrees(at(365.256), 2) - degrees(at(0), 2))).toBeLessThan(0.1);
  });

  it("draws the hand about as fast as the fingertip", async () => {
    // Its skin's slope once cost four more measures of the whole hand at each
    // step, twenty times what the other shapes take (finding F398).
    const matter = (await server.ssrLoadModule(
      "/src/matter.peras",
    )) as typeof import("../src/matter.peras");
    const out = matter.__perasHeap.array("u16", 4 * 65_536);
    const best = (draw: () => void): number =>
      Math.min(
        ...[0, 1, 2].map(() => {
          const from = performance.now();
          draw();
          return performance.now() - from;
        }),
      );
    const hand = best(() => {
      matter.hand(out, 65_536);
    });
    const tip = best(() => {
      matter.fingertip(out, 65_536);
    });
    out.release();
    expect(hand).toBeLessThan(3 * tip);
  });

  it("keeps a person, a hand and a fingertip face to the eye as the journey runs", async () => {
    const { today, SWAY } = (await server.ssrLoadModule(
      "/src/today.ts",
    )) as typeof import("../src/today.ts");
    const { turned } = (await server.ssrLoadModule(
      "/src/space.ts",
    )) as typeof import("../src/space.ts");
    // Before the shore comes, when the points are what is seen of her.
    const solid = { shore: { ready: 0 } } as unknown as Parameters<typeof today>[0];
    const { now } = today(solid, {
      humain: [0.405, 0.44],
      main: [0.44, 0.464],
      peau: [0.464, 0.488],
    });
    for (const [id, place] of [
      ["humain", 0.42],
      ["main", 0.452],
      ["peau", 0.476],
    ] as const) {
      // How it lies before the eye, as the page turns its view (main.ts).
      const lies = (time: number): number[] => {
        const view = turned(-0.2, -(0.6 + SWAY * time), 0);
        const at = now(place, {
          yaw: 0.6,
          pitch: 0.2,
          zoom: 1,
          lean: [0, 0],
          time,
          view,
          shut: 1,
          tall: true,
          still: false,
        });
        const way = Array.from(at.thing(id).way);
        const long = Math.hypot(...way);
        return way.map((v) => v / long);
      };
      const [first, later] = [lies(0), lies(60)];
      expect(Math.hypot(...first.map((v, i) => v - (later[i] ?? 0))), id).toBeLessThan(0.01);
    }
  });

  it("falls from the galaxy into the machine with no cut", async () => {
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
    const stops = j.stops(true);
    expect(j.stops(false).map((s) => [s.id, s.from, s.to, s.standing])).toEqual(
      stops.map((s) => [s.id, s.from, s.to, s.standing]),
    );
    for (const [i, s] of stops.entries()) {
      if (i > 0) expect(s.from).toBe(stops[i - 1]?.to);
      expect(j.momentAt((((s.from + s.to) / 2) % 1) + (s.from + s.to < 0 ? 1 : 0)).stop).toBe(i);
    }
    // The ring has no end: 0.95 and -0.05 are one place.
    expect(stops[0]?.from).toBeCloseTo((stops.at(-1)?.to ?? 0) - 1, 9);
    for (const [seconds, english, french] of [
      [13.787e9 * 31557600, "13.8 billion years", "13,8 milliards d’années"],
      [1.96e9 * 31557600, "2 billion years", "2 milliards d’années"],
      [1, "1 second", "1 seconde"],
    ] as const) {
      expect(j.ageText(seconds, false)).toBe(english);
      expect(j.ageText(seconds, true)).toBe(french);
    }
    // French counts from two; English says one for exactly one.
    for (const [metres, english, french] of [
      [9e-9, "9 nanometres", "9 nanomètres"],
      [2.4e4, "24 km", "24 km"],
      [6.3, "6.3 metres", "6,3 mètres"],
      [1, "1 metre", "1 mètre"],
      [9e12, "8.3 light‑hours", "8,3 heures de lumière"],
      [1.5 * 9.4607e21, "1.5 million light‑years", "1,5 million d’années‑lumière"],
    ] as const) {
      expect(j.sizeText(metres, false)).toBe(english);
      expect(j.sizeText(metres, true)).toBe(french);
    }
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
    const told = (place: number, french: boolean): (string | undefined)[] => {
      const t = j.told(j.momentAt(place), 150, wideAt(Math.min(place, 0.9499)), french);
      return [t.first, t.second];
    };
    expect(told(0.9499, true)).toEqual(["10⁻⁴³ seconde", "10⁻³⁵ mètre"]);
    expect(told(0.9499, false)).toEqual(["10⁻⁴³ second", "10⁻³⁵ metre"]);
    for (const french of [true, false]) expect(told(0.9501, french)).toEqual(told(0.9499, french));
  });

  it("speaks the language its address asks for, else French where the browser's is", async () => {
    const done = steps("the language of the page");
    const seen = async (locale: string, asked = "", whole = false): Promise<(string | null)[]> => {
      const own = await opens({ locale, viewport: { width: 360, height: 640 } });
      heard(own);
      await own.route(/fonts\.g/, (route) => route.abort());
      await unshored(own);
      // Its words alone are read.
      await own.addInitScript(undrawn);
      await own.goto(`${server.resolvedUrls?.local[0] ?? ""}${asked}#terre`);
      const said = [
        await own.evaluate(() => document.documentElement.lang),
        await own.title(),
        await own.textContent("#measure"),
        await own.locator("#measured a").getAttribute("href"),
      ];
      // What the journey says comes with the universe, a while later.
      if (whole) {
        await own.locator("#name", { hasText: /\S/ }).waitFor({ timeout: 90_000 });
        for (const id of ["standing", "name", "second-name"])
          said.push(await own.textContent(`#${id}`));
      }
      await own.close();
      done(`${locale}${asked}`);
      return said;
    };
    const english = [
      "en",
      "The two infinities",
      "Measure Peras",
      expect.stringContaining("/docs/en/"),
      "observed",
      "Earth",
      "Width of what is shown",
    ];
    const french = [
      "fr",
      "Les deux infinis",
      "Mesurer Peras",
      expect.stringContaining("/docs/fr/"),
      "observé",
      "Terre",
      "Largeur de ce qui est montré",
    ];
    expect(await seen("en-US")).toEqual(english.slice(0, 4));
    expect(await seen("de-DE")).toEqual(english.slice(0, 4));
    expect(await seen("fr-CA")).toEqual(french.slice(0, 4));
    expect(await seen("en-US", "?lang=fr", true)).toEqual(french);
    expect(await seen("fr-FR", "?lang=en", true)).toEqual(english);
  });

  it("asks what if the universe were made otherwise, and gives ours back", async () => {
    const own = await opens({ locale: "fr-FR", viewport: { width: 390, height: 844 } });
    heard(own);
    await own.route(/fonts\.g/, (route) => route.abort());
    await own.addInitScript(thinned, 64);
    await own.addInitScript(watched);
    await own.goto(`${server.resolvedUrls?.local[0] ?? ""}#toile`);
    await own.locator("#if:not([hidden])").waitFor({ timeout: 90_000 });
    await own.click("#if");
    const facts = async (): Promise<(string | null)[]> =>
      Promise.all(["w-age", "w-gathered", "w-space"].map((id) => own.textContent(`#${id}`)));
    const ourAge = "13,8 milliards d’années";
    expect(await facts()).toEqual([ourAge, expect.stringMatching(/^2\d %$/), "plat"]);
    await own.locator("#dark").fill("0");
    await own.locator("#computing", { hasText: "Calculé ici" }).waitFor({ timeout: 60_000 });
    expect(await facts()).toEqual(["17,7 milliards d’années", "0 %", "comme une selle"]);
    // With no dark matter the points never leave the rows they started in: they
    // are drawn aside of them, or the mesh of the computation shows (M098).
    const aside = (): Promise<number> =>
      own.evaluate(() => (window as unknown as { lattice: number }).lattice);
    await expect.poll(aside).toBeGreaterThan(0.9);
    // Closed, ours is computed again and takes its place.
    await own.keyboard.press("Escape");
    await own.locator("#whatif").waitFor({ state: "hidden" });
    await expect.poll(() => own.textContent("#w-gathered"), { timeout: 60_000 }).toMatch(/^2\d %$/);
    await expect.poll(aside).toBeLessThan(0.9);
    // Turned away from the web, the panel and its button go.
    await own.click("#if");
    await own.locator("#time").evaluate((bar: HTMLInputElement) => {
      bar.value = "0.38";
      bar.dispatchEvent(new Event("input"));
    });
    await own.locator("#whatif").waitFor({ state: "hidden" });
    await own.locator("#if").waitFor({ state: "hidden" });
    await own.close();
    expect(errors).toEqual([]);
  });

  it("offers another universe where matter gathers, and takes one to the web", async () => {
    const own = await opens({
      locale: "fr-FR",
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    heard(own);
    await own.route(/fonts\.g/, (route) => route.abort());
    await own.addInitScript(undrawn);
    await own.goto(`${server.resolvedUrls?.local[0] ?? ""}#lumiere`);
    await own.locator("#measure:not([disabled])").waitFor({ timeout: 90_000 });
    // From the first light on, stop by stop: offered where matter gathers.
    for (const [name, offered] of [
      ["Fond diffus", true],
      ["Âges sombres", true],
      ["Toile cosmique", true],
      ["Quasar", false],
      ["Trou noir", false],
      ["Amas", true],
    ] as const) {
      await expect.poll(() => own.textContent("#name"), { timeout: 30_000 }).toBe(name);
      const shown = (): Promise<boolean> => own.locator("#if").isVisible();
      await expect.poll(shown, { message: name, timeout: 10_000 }).toBe(offered);
      if (name !== "Amas") await own.keyboard.press("ArrowRight");
    }
    // Touched away from the web, it takes one there, and the panel stays.
    await own.click("#if");
    await expect.poll(() => own.textContent("#name"), { timeout: 30_000 }).toBe("Toile cosmique");
    await own.waitForTimeout(500);
    expect(await own.locator("#whatif").isVisible()).toBe(true);
    await own.close();
    expect(errors).toEqual([]);
  });

  it("goes from the Earth to a person, a hand, its skin and the first cell", async () => {
    const own = await opens({
      locale: "fr-FR",
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    heard(own);
    await own.route(/fonts\.g/, (route) => route.abort());
    await own.addInitScript(undrawn);
    await own.addInitScript(shaped);
    await own.goto(`${server.resolvedUrls?.local[0] ?? ""}#humain`);
    await own.locator("#measure:not([disabled])").waitFor({ timeout: 90_000 });
    await own.waitForFunction(
      () => (window as unknown as { shapes: Set<string> }).shapes.has("humain"),
      undefined,
      { polling: 100, timeout: 60_000 },
    );
    await own.waitForFunction(() => document.documentElement.dataset.shore === "ready", undefined, {
      polling: 100,
      timeout: 60_000,
    });
    // From a person to a hand, to the ridges of one finger, then on.
    for (const [name, width] of [
      ["Humain", "2,1 mètres"],
      ["Main", "30 centimètres"],
      ["Peau", "1,2 centimètre"],
      ["Vous, au milieu", "0,3 millimètre"],
    ] as const) {
      await expect.poll(() => own.textContent("#name"), { timeout: 30_000 }).toBe(name);
      await expect.poll(() => own.textContent("#second"), { timeout: 10_000 }).toBe(width);
      if (name !== "Vous, au milieu") await own.keyboard.press("ArrowRight");
    }
    await own.close();
    expect(errors).toEqual([]);
  });

  it("shows her solid on her quay, then her hand, a print, and no more of her", async () => {
    // A phone's screen, at half its size: a quarter of the pixels to draw.
    const { own, draws, colour } = await alone("humain", [195, 422], 64);
    await own.waitForFunction(() => document.documentElement.dataset.shore === "ready", undefined, {
      polling: 100,
      timeout: 60_000,
    });
    const next = async (): Promise<void> => {
      await own.keyboard.press("ArrowRight");
      await draws(8, 2);
    };
    await draws(3);
    // The blue of the sky over the terracotta of her shirt.
    const [sky, shirt] = [await colour(35, 75, 6), await colour(100, 135, 4)];
    expect(sky[2]).toBeGreaterThan(sky[0]);
    expect(shirt[0]).toBeGreaterThan(1.8 * shirt[2]);
    await next();
    // Her palm, then the ridges of her finger: skin, red over blue.
    for (const [x, y] of [
      [85, 200],
      [100, 165],
    ] as const) {
      const skin = await colour(x, y, 8);
      expect(skin[0]).toBeGreaterThan(skin[1]);
      expect(skin[1]).toBeGreaterThan(skin[2]);
      await next();
    }
    // In the egg she is gone: the matter alone, on black.
    const [r, g, b] = await colour(15, 100, 10);
    expect(Math.max(r, g, b)).toBeLessThan(0.02);
    await own.close();
    expect(errors).toEqual([]);
  });

  it("closes on her hand with one camera, never cut", async () => {
    const { shoreShot, shoreAt, fit, SWITCH } = (await server.ssrLoadModule(
      "/src/shore.ts",
    )) as typeof import("../src/shore.ts");
    const { wideAt } = (await server.ssrLoadModule(
      "/src/path.apeiron",
    )) as typeof import("../src/path.apeiron");
    const eye = (place: number): { at: Vec3; dist: number } => {
      const s = shoreShot(place);
      return { at: s.at.map((v, i) => v + (s.dir[i] ?? 0) * s.dist) as Vec3, dist: s.dist };
    };
    // At each ten-thousandth of the ring the eye moves by less than a seventh
    // of its distance, and comes closer by less than an eighth.
    const step = 1e-4;
    for (let place = 0.404; place < 0.492; place += step) {
      const [a, b] = [eye(place), eye(place + step)];
      expect(Math.hypot(...a.at.map((v, i) => v - (b.at[i] ?? 0))) / a.dist).toBeLessThan(0.15);
      expect(Math.abs(Math.log10(b.dist / a.dist))).toBeLessThan(0.05);
    }
    // Where the journey dwells, a wide screen sees about as wide as it says,
    // from top to bottom (lengths in decimetres there, in metres here).
    for (const place of [0.4225, 0.452, 0.476]) {
      const s = shoreShot(place);
      const seen = (2 * s.dist * fit(Math.tan((s.fov * Math.PI) / 360), 16 / 9)) / 10;
      expect(seen / wideAt(place)).toBeGreaterThan(1 / 1.5);
      expect(seen / wideAt(place)).toBeLessThan(1.5);
    }
    // The cloud is whole where the shore takes over, and both are gone before
    // the egg.
    expect(shoreAt(SWITCH - 1e-6).seen).toBe(0);
    expect(shoreAt(SWITCH).cloud).toBeGreaterThan(0.99);
    expect(shoreAt(0.49)).toEqual({ seen: 0, cloud: 0 });
  });

  it("writes every figure whole on a small phone", async () => {
    const j = (await server.ssrLoadModule(
      "/src/journey.apeiron",
    )) as typeof import("../src/journey.apeiron");
    const { wideAt } = (await server.ssrLoadModule(
      "/src/path.apeiron",
    )) as typeof import("../src/path.apeiron");
    const sizes = j.stops(false).map((s) => s.size);
    const figures = [true, false].flatMap((french) =>
      Array.from({ length: 1000 }, (_, i) => {
        const [m, place] = [j.momentAt(i / 1000), i / 1000 >= 0.95 ? i / 1000 - 1 : i / 1000];
        const t = j.told(m, 150, (sizes[m.stop] ?? 0) > 0 ? wideAt(place) : 0.7, french);
        return [t.first, t.second, t.firstName, t.secondName];
      }),
    );
    const small = await opens({ viewport: { width: 360, height: 740 } });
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

  /** A page of its own at a stop, still or not, one point in `thin` drawn, the
   * picture without its words; and the mean light of a window of it, from 0 to
   * 1, before the screen's curve. */
  interface Alone {
    own: Page;
    draws: (frames: number, seen?: number) => Promise<void>;
    light: (x: number, y: number, half: number) => Promise<number>;
    /** The same, red, green and blue apart. */
    colour: (x: number, y: number, half: number) => Promise<Vec3>;
  }
  const alone = async (
    stop: string,
    [width, height]: [number, number],
    thin = 1,
    reducedMotion: "reduce" | "no-preference" = "reduce",
    first?: () => void,
  ): Promise<Alone> => {
    const done = steps(stop);
    const own = await opens({ reducedMotion, viewport: { width, height } });
    heard(own);
    await own.route(/fonts\.g/, (route) => route.abort());
    await own.addInitScript(counted);
    await own.addInitScript(shaped);
    if (thin > 1) await own.addInitScript(thinned, thin);
    if (first !== undefined) await own.addInitScript(first);
    await own.goto(`${server.resolvedUrls?.local[0] ?? ""}#${stop}`);
    done("page");
    await own.locator("#measure:not([disabled])").waitFor({ timeout: 90_000 });
    done("universe");
    // The waiting screen fades for 0.7 s once the universe is ready: a picture
    // taken then would have it over it (finding M097).
    await own.addStyleTag({ content: "main, #names, #wait { display: none !important }" });
    // The universe is all there; a thing comes whole a moment later.
    const whole = stop === "toile" ? [] : stop === "trounoir" ? [stop, "tear"] : [stop];
    await own.waitForFunction(
      (ids) => ids.every((id) => (window as unknown as { shapes: Set<string> }).shapes.has(id)),
      whole,
      { polling: 100, timeout: 60_000 },
    );
    done("shape");
    const colour = async (x: number, y: number, half: number): Promise<Vec3> => {
      const clip = { x: x - half, y: y - half, width: 2 * half, height: 2 * half };
      const shot = (await own.screenshot({ clip, ...PATIENT })).toString("base64");
      done("pictures");
      return own.evaluate(
        async ([data, side]) => {
          const image = await createImageBitmap(await (await fetch(data)).blob());
          const pen = new OffscreenCanvas(side, side).getContext("2d");
          if (pen === null) throw new Error("2d");
          pen.drawImage(image, 0, 0);
          const { data: all } = pen.getImageData(0, 0, side, side);
          const sum: [number, number, number] = [0, 0, 0];
          for (let i = 0; i < all.length; i++)
            if (i % 4 < 3) sum[i % 4] = (sum[i % 4] ?? 0) + ((all[i] ?? 0) / 255) ** 2.2;
          return sum.map((v) => v / (all.length / 4)) as typeof sum;
        },
        [`data:image/png;base64,${shot}`, 2 * half] as const,
      );
    };
    return {
      own,
      draws: async (frames, seen) => {
        await own.evaluate(
          ([many, last]) =>
            (window as unknown as { draws(many: number, last?: number): Promise<void> }).draws(
              many,
              last,
            ),
          [frames, seen] as const,
        );
        done("frames");
      },
      light: async (x, y, half) => (await colour(x, y, half))[1],
      colour,
    };
  };

  it("gives a phone held upright the light of a wide screen", async () => {
    // The points of a phone on both, all of them.
    const { own, draws, light } = await alone("higgs", [300, 540]);
    await draws(5);
    const upright = await light(150, 216, 50);
    await own.setViewportSize({ width: 540, height: 300 });
    await draws(5);
    const wide = await light(270, 120, 50);
    await own.close();
    expect(upright / wide).toBeGreaterThan(0.9);
    expect(upright / wide).toBeLessThan(1.1);
  });

  it("draws the person whole on a wide screen, in four times the points", async () => {
    // The page asks a large screen for four times the points, which the forge
    // must still take for the whole shape: alone() waits for it. Without her
    // quay, the points are what is seen.
    const { own, draws, light } = await alone("humain", [700, 200], 64, "reduce", ashore);
    await draws(2);
    // Lit where the person stands, dark beside.
    const [there, beside] = [await light(350, 100, 60), await light(80, 100, 60)];
    expect(there).toBeGreaterThan(0.0005);
    expect(there).toBeGreaterThan(5 * beside);
    await own.close();
  });

  it("keeps the light of matter as one comes close to it", async () => {
    // Brought five times closer, the same cloud fills twenty-five times more of
    // the picture: it used to fall apart in dots, a seventh of its light left.
    const { own, draws, light } = await alone("adn", [300, 300]);
    await draws(4);
    const far = await light(150, 120, 30);
    await own.evaluate(() => {
      const sky = document.getElementById("sky");
      sky?.dispatchEvent(new WheelEvent("wheel", { deltaY: -2000, cancelable: true }));
    });
    await draws(4);
    const near = await light(150, 120, 30);
    await own.close();
    expect(near / far).toBeGreaterThan(0.45);
    expect(near / far).toBeLessThan(1.4);
  });

  it("parts matter around a finger, and lets it come back", async () => {
    const { own, draws, light } = await alone("toile", [320, 320], 8, "no-preference", steady);
    // The journey must wait.
    await own.evaluate(() => {
      document.getElementById("play")?.click();
    });
    await draws(12);
    // Beside: both sides of the finger, wide enough that few points do not
    // decide it.
    const [under, beside] = [
      () => light(160, 128, 14),
      async () => (await light(236, 128, 16)) + (await light(84, 128, 16)),
    ];
    const before = [await under(), await beside()] as const;
    const finger = (type: string): Promise<void> =>
      own.evaluate((name) => {
        const sky = document.getElementById("sky");
        if (sky === null) return;
        // No true finger is there to be held.
        sky.setPointerCapture = () => undefined;
        const at = { pointerId: 9, pointerType: "touch", clientX: 160, clientY: 128 };
        sky.dispatchEvent(new PointerEvent(name, at));
      }, type);
    await finger("pointerdown");
    await draws(20);
    const during = [await under(), await beside()] as const;
    await finger("pointerup");
    await draws(60);
    const after = [await under(), await beside()] as const;
    await own.close();
    expect(during[0]).toBeLessThan(0.4 * before[0]);
    expect(during[1]).toBeGreaterThan(1.15 * before[1]);
    expect(after[0] / before[0]).toBeGreaterThan(0.75);
    expect(errors).toEqual([]);
  });

  it("draws matter even where a graphics card cannot move it", async () => {
    const { own, draws, light } = await alone("higgs", [300, 300], 1, "reduce", () => {
      // Such a card says yes, and writes nothing.
      WebGL2RenderingContext.prototype.getBufferSubData = () => undefined;
    });
    await draws(4);
    const blind = await light(150, 120, 50);
    await own.close();
    const whole = await alone("higgs", [300, 300]);
    await whole.draws(4);
    const seen = await whole.light(150, 120, 50);
    await whole.own.close();
    expect(blind / seen).toBeGreaterThan(0.8);
    expect(blind / seen).toBeLessThan(1.25);
    expect(errors).toEqual([]);
  });

  it("shows a black hole as its law has it: dark, and brighter where its disc comes", async () => {
    // The hole's radius is 10 points here, that of its shadow 2.6 times more.
    const { own, draws, light } = await alone("trounoir", [320, 240], 64);
    await draws(4);
    const shadow = await light(152, 84, 4);
    const [comes, goes] = [await light(210, 104, 5), await light(110, 79, 5)];
    await own.close();
    expect(goes).toBeGreaterThan(3 * shadow);
    expect(comes).toBeGreaterThan(3 * goes);
  });

  it("shows the thread of the star the black hole tears", async () => {
    // Where nothing may move it is seen halfway, the thread come back over the
    // right of the hole. The same page, its star kept from it, is dark there.
    const seen: number[] = [];
    for (const kept of [false, true]) {
      const { own, draws, light } = await alone(
        "trounoir",
        [320, 320],
        1,
        "reduce",
        kept
          ? () => {
              // eslint-disable-next-line @typescript-eslint/unbound-method -- called on its own worker below
              const send = Worker.prototype.postMessage as (what: unknown) => void;
              Worker.prototype.postMessage = function (what: { kind?: string }) {
                if (what.kind !== "tear") send.call(this, what);
                else (window as unknown as { shapes: Set<string> }).shapes.add("tear");
              };
            }
          : undefined,
      );
      await draws(4);
      seen.push(await light(292, 84, 8));
      await own.close();
    }
    expect(seen[0]).toBeGreaterThan(5 * (seen[1] ?? 1));
    expect(errors).toEqual([]);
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
    // Left there it would go on drawing the Earth beside the tests that follow.
    await page.goto("about:blank", PATIENT);
  });

  it("draws no star that is behind the eye", async () => {
    // They were all drawn in the corner of the picture, a white glow there.
    const { own, draws, light } = await alone("soleil", [320, 240], 1, "reduce", () => {
      // One point in sixty-four of matter, but every star.
      // eslint-disable-next-line @typescript-eslint/unbound-method -- called on its own context below
      const draw = WebGL2RenderingContext.prototype.drawArrays;
      WebGL2RenderingContext.prototype.drawArrays = function (mode, first, count) {
        draw.call(this, mode, first, mode === this.POINTS && count > 20_000 ? count >> 6 : count);
      };
    });
    await draws(6);
    const corner = await light(316, 4, 4);
    await own.close();
    expect(corner).toBeLessThan(0.05);
  });

  it("shows the lake of Geneva and its plain, both lower than the globe's level there", async () => {
    // The globe goes through the ground of the detector, 83 metres over the
    // lake: it lay on the lake, brown, and on every plain as low (M091).
    const { own, draws, colour } = await alone("cern", [240, 150], 64);
    // Once its pictures have come, the plain of the Rhône has its fields, one
    // unlike the other, and the end of the lake is blue.
    const fields = async (): Promise<number> => {
      await draws(1);
      const plain = await Promise.all([165, 172, 180, 188].map((x) => colour(x, 46, 2)));
      const greens = plain.map(([r, g]) => g / r);
      return Math.max(...greens) - Math.min(...greens);
    };
    await expect.poll(fields, { timeout: 60_000 }).toBeGreaterThan(0.18);
    const [r, , b] = await colour(100, 39, 2);
    expect(b / r).toBeGreaterThan(1.5);
    await own.close();
    expect(errors).toEqual([]);
  });

  it("lights the tunnel as its rays do", async () => {
    const { own, draws, light } = await alone("tunnel", [240, 150], 64);
    const lit = async (): Promise<number> => {
      await draws(1);
      return (await light(108, 118, 3)) / (await light(161, 117, 3));
    };
    // The ground one walks on, and the shadow under the magnets.
    await expect.poll(lit, { timeout: 90_000 }).toBeGreaterThan(4);
    await own.close();
    expect(errors).toEqual([]);
  });

  it("goes round the ring, tells on demand, and computes the same step in both languages", async () => {
    const done = steps("the tour of the ring");
    await unshored(page);
    await page.goto(server.resolvedUrls?.local[0] ?? "");
    await page.locator("#measure:not([disabled])").waitFor({ timeout: 90_000 });
    done("universe");
    expect(await page.locator("#sheet").isVisible()).toBe(false);
    // Every stop is drawn here, in a small window: a quarter of the pixels.
    const wide = page.viewportSize() ?? { width: 480, height: 640 };
    await page.setViewportSize({ width: wide.width / 2, height: wide.height / 2 });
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
      ["0.42", "Humain", "observé"],
      ["0.535", "ADN", "observé"],
      ["0.682", "CERN", "observé"],
      ["0.71", "Tunnel", "observé"],
      ["0.736", "Détecteur", "observé"],
      ["0.915", "Inconnu", "hypothèse"],
      ["0.84", "Higgs", "observé"],
    ] as const) {
      await go(at);
      await page.locator("#name", { hasText: name }).waitFor();
      expect(await page.textContent("#standing")).toBe(standing);
    }
    await page.setViewportSize(wide);
    done("tour");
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
    done("push");
    await page.click("#measure");
    // Two empty bars of one length read as two equal speeds (M096).
    expect(await page.locator("#peras-run").isVisible()).toBe(false);
    expect(await page.locator("#plain-run").isVisible()).toBe(false);
    await page.click("#run");
    await page.locator("#verdict", { hasText: "Sur cet appareil" }).waitFor({ timeout: 60_000 });
    done("race");
    expect(await page.locator("#peras-run").isVisible()).toBe(true);
    expect(await page.locator("#plain-run").isVisible()).toBe(true);
    // What was measured on two computers is told beside, from their files, to
    // two figures, with where it comes from (decision 0092).
    const computers = ["results.json", "second/results.json"].map(
      (file) =>
        JSON.parse(
          readFileSync(new URL(`../../../bench/scene/${file}`, import.meta.url), "utf8"),
        ) as {
          verdicts: Record<string, { told: Record<string, { all: { middle: number } }> }>;
        },
    );
    const range = (names: readonly string[], quantities: string[]): string => {
      const all = computers.flatMap((c) =>
        names.flatMap((n) => quantities.map((q) => c.verdicts[n]?.told[q]?.all.middle ?? NaN)),
      );
      const [low, high] = [Math.min(...all), Math.max(...all)].map((v) =>
        v.toPrecision(2).replace(".", ","),
      );
      return `${low ?? ""} à ${high ?? ""} fois plus`;
    };
    const measured = page.locator("#measured");
    for (const [row, names] of [
      ["speed", ["land speed", "gravity speed"]],
      ["usual", ["land usual"]],
      ["managed", ["land managed", "tunnel managed"]],
    ] as const)
      expect(await measured.locator(`tr[data-row="${row}"] td`).allTextContents()).toEqual([
        range(names, ["memory"]),
        range(names, ["cpuFirst", "cpuWarm"]),
      ]);
    expect(await measured.locator("a").getAttribute("href")).toContain("0092-what-a-scene-costs");
    await page.setViewportSize({ width: 320, height: 640 });
    const over = await page.locator("#race").evaluate((d) => d.scrollWidth - d.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
    await page.unroute(SHORE);
  });
});
