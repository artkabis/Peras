// The two infinities, animated for the READMEs: once round the ring of
// examples/infinities, drawn frame by frame by the page itself, then put
// together by ffmpeg. On the way the black hole tears a star, faster than on
// the page, and a hand goes through the galaxy and the cell: matter parts. The
// ring has no end, nor has the image: its last frames
// melt into its first, in the fog before the first light. Nothing is measured
// here.
// Usage: PERAS_CHROMIUM=… node scripts/infinities-showcase.mjs [--check]
//        --check: three frames, no error, none of them empty, nothing written.
// Writes docs/assets/infinities.webp, at most 1 MiB (scripts/check-size.mjs).
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";

const check = process.argv.includes("--check");
const root = join(import.meta.dirname, "..");
const app = join(root, "examples", "infinities");
const frames = join(root, "target", "infinities-showcase");
const FPS = 10;
/** Drawn larger than shown: a point of light is then a point, not a pixel. The
 * page leaves its foot to the ring, which an image cannot turn: it is cut. */
const [WIDE, HIGH, KEPT, SHOWN] = [960, 600, 480, 540];
/** Steps of the page's clock in a frame: under a fortieth of a second each, or
 * the page would believe the machine slow and draw less. */
const TICKS = 5;
const MELT = 0.5;
const LIMIT = 1024 * 1024;
/** Tried in turn until the film fits. */
const QUALITIES = [52, 48, 44, 40, 34];
const mix = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ t) =>
  a + (b - a) * t;

/** Where the ring stops, and for how many seconds; between two, so many more.
 * Where a hand goes through the picture, from where to where, in parts of it;
 * and how many times faster the page's clock goes there. */
const TRAVEL = 0.3;
/** @typedef {[x: number, y: number]} At */
/** @type {[place: number, seconds: number, first?: At | null, to?: At | null, fast?: number][]} */
const STOPS = [
  [0.05, 0.1],
  [0.086, 0.6],
  [0.15, 0.3],
  [0.183, 0.5],
  [0.219, 4.2, null, null, 4],
  [0.258, 0.4],
  [0.302, 1.0, [0.36, 0.24], [0.56, 0.5]],
  [0.342, 0.4],
  [0.383, 0.5],
  // A person by the lake, a hand, its skin, the first cell, down to a proton.
  [0.422, 0.5],
  [0.452, 0.4],
  [0.476, 0.4],
  [0.5, 1.1, [0.38, 0.5], [0.6, 0.3]],
  [0.5345, 0.4],
  [0.5845, 0.3],
  [0.6395, 0.3],
  // Then the greatest machine, to see smaller still.
  [0.682, 0.4],
  [0.6946, 0.3],
  [0.71, 0.4],
  [0.736, 0.6],
  [0.78, 0.3],
  [0.845, 0.4],
  [0.915, 0.2],
  [1.0, 0.3],
  [1.05, 0.1],
];
/** The ring's place at each frame, eased from a stop to the next, and the hand's. */
function places() {
  /** @type {{ place: number, hand?: At, fast?: number }[]} */
  const out = [];
  let clock = 0;
  for (const [i, [place, seconds, first, to, fast = 1]] of STOPS.entries()) {
    const next = STOPS[i + 1];
    for (const start = clock; clock < start + seconds - 1e-9; clock += 1 / FPS) {
      // It leaves a little before the ring does.
      const t = (clock - start) / (0.72 * seconds);
      if (!first || !to || t > 1) out.push({ place, fast });
      else out.push({ place, hand: [mix(first[0], to[0], t), mix(first[1], to[1], t)] });
    }
    if (next === undefined) continue;
    const from = clock;
    for (; clock < from + TRAVEL - 1e-9; clock += 1 / FPS) {
      const t = (clock - from) / TRAVEL;
      out.push({ place: mix(place, next[0], t * t * (3 - 2 * t)) });
    }
  }
  return out;
}

/** In the page: its clock is the film's, and a frame is drawn when it is asked
 * for, the ring at `place`, `ticks` steps of `ms` after the last, a hand going
 * to `hand` or gone. */
const CLOCK = `
  let next = null;
  let now = performance.now();
  window.requestAnimationFrame = (f) => {
    next = f;
    return 0;
  };
  let was = null;
  window.draw = (place, ms, ticks, hand) => {
    const sky = document.getElementById("sky");
    const send = (type, [x, y]) =>
      sky.dispatchEvent(
        new PointerEvent(type, {
          pointerType: "mouse",
          clientX: x * innerWidth,
          clientY: y * innerHeight,
        }),
      );
    if (hand === null && was !== null) send("pointerleave", was);
    const from = was ?? hand;
    was = hand;
    const bar = document.getElementById("time");
    bar.step = "any";
    bar.value = String(place);
    bar.dispatchEvent(new Event("input"));
    for (let i = 0; i < ticks; i++) {
      const t = (i + 1) / ticks;
      if (hand !== null)
        send("pointermove", [0, 1].map((k) => from[k] + (hand[k] - from[k]) * t));
      const frame = next;
      next = null;
      now += ms;
      frame?.(now);
    }
    return sky.toDataURL("image/png");
  };
`;

const server = await createServer({
  root: app,
  configFile: join(app, "vite.config.ts"),
  logLevel: "silent",
  server: { port: 0 },
});
await server.listen();
const executablePath = process.env.PERAS_CHROMIUM;
const browser = await chromium.launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  ...(executablePath !== undefined && { executablePath }),
});
try {
  // A phone's points: at this size a computer's would not be told from them.
  const context = await browser.newContext({
    viewport: { width: WIDE, height: HIGH },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  /** @type {string[]} */
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.text().includes("INVALID_")) errors.push(m.text());
  });
  await page.route(/fonts\.g/, (route) => route.abort());
  await page.addInitScript(CLOCK);
  await page.goto(server.resolvedUrls?.local[0] ?? "");
  await page.locator("#measure:not([disabled])").waitFor({ timeout: 90_000 });
  /** A frame's picture, `ticks` steps after the last. */
  const drawn = async (
    /** @type {number} */ place,
    ticks = TICKS,
    /** @type {At | null} */ hand = null,
  ) => {
    const ms = String(1000 / FPS / TICKS);
    const data = /** @type {string} */ (
      await page.evaluate(
        `draw(${String(place % 1)}, ${ms}, ${String(ticks)}, ${JSON.stringify(hand)})`,
      )
    );
    return Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
  };
  if (check) {
    for (const place of [0.086, 0.222, 0.682]) {
      await drawn(place, 8);
      const size = (await drawn(place, 1, [0.5, 0.4])).length;
      if (size < 60_000) errors.push(`the frame at ${String(place)} is ${String(size)} bytes`);
    }
  } else {
    rmSync(frames, { recursive: true, force: true });
    mkdirSync(frames, { recursive: true });
    const all = places();
    // What the first stops need comes while the eye goes to them.
    await drawn(all[0]?.place ?? 0, 40);
    await page.waitForTimeout(2000);
    for (const [i, { place, hand, fast = 1 }] of all.entries())
      writeFileSync(
        join(frames, `${String(i).padStart(4, "0")}.png`),
        await drawn(place, TICKS * fast, hand),
      );
    const length = all.length / FPS;
    for (const quality of QUALITIES) {
      const out = join(root, "docs", "assets", "infinities.webp");
      const film = spawnSync(
        "ffmpeg",
        [
          "-y",
          "-loglevel",
          "error",
          "-framerate",
          String(FPS),
          "-i",
          join(frames, "%04d.png"),
          "-filter_complex",
          // The glitter of a million points is calmed, or it takes all the bytes.
          `[0:v]crop=${String(WIDE)}:${String(KEPT)}:0:0,hqdn3d=1.5:1.5:5:5,scale=${String(SHOWN)}:-2:flags=lanczos,format=yuv420p,split[a][b];` +
            `[a]trim=start=${String(MELT)},setpts=PTS-STARTPTS[body];` +
            `[b]trim=end=${String(MELT)},setpts=PTS-STARTPTS[start];` +
            `[body][start]xfade=transition=fade:duration=${String(MELT)}:offset=${String(length - 2 * MELT)}`,
          "-c:v",
          "libwebp_anim",
          "-quality",
          String(quality),
          "-compression_level",
          "6",
          "-loop",
          "0",
          out,
        ],
        { encoding: "utf8" },
      );
      if (film.status !== 0) throw new Error(`ffmpeg: ${film.stderr}`);
      const size = statSync(out).size;
      console.log(
        `docs/assets/infinities.webp: ${String(all.length)} frames, ${length.toFixed(1)} s, quality ${String(quality)}, ${String(size)} bytes`,
      );
      if (size <= LIMIT) break;
      if (quality === QUALITIES.at(-1))
        errors.push(`the film is ${String(size)} bytes at the lowest quality: it must be shorter`);
    }
  }
  if (errors.length > 0) throw new Error(errors.join("\n"));
  if (check) console.log("the two infinities' film: three frames drawn, no error");
} finally {
  await browser.close();
  await server.close();
}
