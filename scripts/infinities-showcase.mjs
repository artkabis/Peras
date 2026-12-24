// The two infinities, animated for the READMEs: once round the ring of
// examples/infinities, drawn frame by frame by the page itself, then put
// together by ffmpeg. The ring has no end, nor has the image: its last frames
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
/** Steps of the page's clock in a frame: under a thirtieth of a second each,
 * or the page would believe the machine slow and draw less. */
const TICKS = 4;
const MELT = 0.5;
const LIMIT = 1024 * 1024;

/** Where the ring stops, and for how many seconds; between two, so many more. */
const TRAVEL = 0.36;
/** @type {[place: number, seconds: number][]} */
const STOPS = [
  [0.05, 0.1],
  [0.086, 0.8],
  [0.15, 0.3],
  [0.183, 0.6],
  [0.222, 1.3],
  [0.258, 0.4],
  [0.302, 0.6],
  [0.342, 0.4],
  [0.383, 0.7],
  [0.42, 0.7],
  [0.448, 0.3],
  [0.474, 0.7],
  [0.51, 0.6],
  [0.56, 0.4],
  [0.63, 0.3],
  [0.7, 0.3],
  [0.765, 0.3],
  [0.84, 0.4],
  [0.915, 0.2],
  [1.0, 0.4],
  [1.05, 0.1],
];
/** The ring's place at each frame, eased from a stop to the next. */
function places() {
  /** @type {number[]} */
  const out = [];
  let clock = 0;
  for (const [i, [place, seconds]] of STOPS.entries()) {
    const next = STOPS[i + 1];
    for (const until = clock + seconds; clock < until - 1e-9; clock += 1 / FPS) out.push(place);
    if (next === undefined) continue;
    const from = clock;
    for (; clock < from + TRAVEL - 1e-9; clock += 1 / FPS) {
      const t = (clock - from) / TRAVEL;
      out.push(place + (next[0] - place) * t * t * (3 - 2 * t));
    }
  }
  return out;
}

/** In the page: its clock is the film's, and a frame is drawn when it is asked
 * for, the ring at `place`, `ticks` steps of `ms` after the last. */
const CLOCK = `
  let next = null;
  let now = performance.now();
  window.requestAnimationFrame = (f) => {
    next = f;
    return 0;
  };
  window.draw = (place, ms, ticks) => {
    const bar = document.getElementById("time");
    bar.step = "any";
    bar.value = String(place);
    bar.dispatchEvent(new Event("input"));
    for (let i = 0; i < ticks; i++) {
      const frame = next;
      next = null;
      now += ms;
      frame?.(now);
    }
    return document.getElementById("sky").toDataURL("image/png");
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
  await page.route(/fonts\.g/, (route) => route.abort());
  await page.addInitScript(CLOCK);
  await page.goto(server.resolvedUrls?.local[0] ?? "");
  await page.locator("#measure:not([disabled])").waitFor({ timeout: 90_000 });
  /** A frame's picture, `ticks` steps after the last. */
  const drawn = async (/** @type {number} */ place, ticks = TICKS) => {
    const ms = String(1000 / FPS / TICKS);
    const data = /** @type {string} */ (
      await page.evaluate(`draw(${String(place % 1)}, ${ms}, ${String(ticks)})`)
    );
    return Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
  };
  if (check) {
    for (const place of [0.086, 0.222, 0.42]) {
      await drawn(place, 8);
      const size = (await drawn(place, 1)).length;
      if (size < 60_000) errors.push(`the frame at ${String(place)} is ${String(size)} bytes`);
    }
  } else {
    rmSync(frames, { recursive: true, force: true });
    mkdirSync(frames, { recursive: true });
    const all = places();
    // What the first stops need comes while the eye goes to them.
    await drawn(all[0] ?? 0, 40);
    await page.waitForTimeout(2000);
    for (const [i, place] of all.entries())
      writeFileSync(join(frames, `${String(i).padStart(4, "0")}.png`), await drawn(place));
    const length = all.length / FPS;
    for (const quality of [52, 48, 44, 40, 34]) {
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
    }
  }
  if (errors.length > 0) throw new Error(errors.join("\n"));
  if (check) console.log("the two infinities' film: three frames drawn, no error");
} finally {
  await browser.close();
  await server.close();
}
