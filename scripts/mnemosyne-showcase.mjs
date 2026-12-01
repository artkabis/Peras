// The spring of Mnemosyne, animated for the READMEs: the observatory's third
// scene (examples/observatory/src/mnemosyne.ts) drawn frame by frame from
// bench/mnemosyne/scene.json, its recorded rounds, then put together by
// ffmpeg. Nothing is measured here: each frame is the replay at a chosen
// instant, the opening slowed as on the page, the climb shown faster, the
// image saying by how much. An image carries no sound; the README links to
// the page for it.
// Usage: PERAS_CHROMIUM=… node scripts/mnemosyne-showcase.mjs [--check]
//        --check: three frames in each language, no error, nothing written.
// Writes docs/assets/mnemosyne.webp and mnemosyne.fr.webp, each at most
// 1 MiB (scripts/check-size.mjs).
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";

/** @typedef {{ span: number, slow: number, climb: number, opening: (real: number) => void, climbing: (real: number, speed: number) => void, end: () => void }} Replay */

const check = process.argv.includes("--check");
const root = join(import.meta.dirname, "..");
const app = join(root, "examples", "observatory");
const frames = join(root, "target", "mnemosyne-showcase");
const FPS = 12;
const SPEED = 4;
const HOLD = 3;
const LIMIT = 1024 * 1024;

// The frame shows the question, the opening, the climb and the verdicts: the
// page's other parts, read on the page itself, are left out of the image.
const CROP = `
  .mn { margin: 0 !important; border-radius: 0 !important; }
  .mn .mn-controls, .mn .mn-epigraph cite, .mn .mn-lead, .mn .mn-holds,
  .mn > h4:nth-of-type(2), .mn .mn-legend, .mn .mn-foot, .mn .mn-verdict small { display: none !important; }
`;

const server = await createServer({
  root: app,
  configFile: join(app, "vite.config.ts"),
  logLevel: "silent",
  server: { port: 0 },
});
await server.listen();
const executablePath = process.env.PERAS_CHROMIUM;
const browser = await chromium.launch(executablePath === undefined ? {} : { executablePath });
/** @type {string[]} */
const written = [];
try {
  for (const lang of /** @type {const} */ (["en", "fr"])) {
    const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
    /** @type {string[]} */
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${server.resolvedUrls?.local[0] ?? ""}?lang=${lang}`);
    await page.waitForSelector("body[data-ready=true]", { state: "attached", timeout: 90_000 });
    await page.addStyleTag({ content: CROP });
    const box = page.locator("#mnemosyne .mn");
    const replay = /** @type {{ span: number, slow: number, climb: number }} */ (
      await page.evaluate(() => {
        const r = /** @type {{ __mnemosyne: Replay }} */ (/** @type {unknown} */ (globalThis))
          .__mnemosyne;
        return { span: r.span, slow: r.slow, climb: r.climb };
      })
    );
    /** @type {{ kind: "opening" | "climbing" | "end", real: number }[]} */
    const plan = [];
    const opening = Math.ceil(((replay.span * replay.slow) / 1000) * FPS);
    for (let i = 0; i <= opening; i++)
      plan.push({ kind: "opening", real: (i / FPS / replay.slow) * 1000 });
    for (let i = 0; i < FPS; i++) plan.push({ kind: "opening", real: replay.span });
    const climbing = Math.ceil((replay.climb / 1000 / SPEED) * FPS);
    for (let i = 0; i <= climbing; i++)
      plan.push({ kind: "climbing", real: (i / FPS) * SPEED * 1000 });
    for (let i = 0; i < HOLD * FPS; i++) plan.push({ kind: "end", real: 0 });
    const shots = check ? [plan[0], plan[opening], plan.at(-1)] : plan;
    const dir = join(frames, lang);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    let n = 0;
    for (const step of shots) {
      if (step === undefined) continue;
      await page.evaluate((s) => {
        const r = /** @type {{ __mnemosyne: Replay }} */ (/** @type {unknown} */ (globalThis))
          .__mnemosyne;
        if (s.kind === "opening") r.opening(s.real);
        else if (s.kind === "climbing") r.climbing(s.real, 4);
        else r.end();
      }, step);
      await box.screenshot({ path: join(dir, `f${String(n++).padStart(4, "0")}.png`) });
    }
    await page.close();
    if (errors.length > 0) throw new Error(`${lang}: ${errors.join("; ")}`);
    console.log(`${lang}: ${String(n)} frames`);
    if (check) continue;
    const out = join(
      root,
      "docs",
      "assets",
      lang === "en" ? "mnemosyne.webp" : "mnemosyne.fr.webp",
    );
    // The lowest quality first that is clear, then lower until it fits.
    for (const q of [70, 60, 50, 40]) {
      const made = spawnSync(
        "ffmpeg",
        [
          "-y",
          "-loglevel",
          "error",
          "-framerate",
          String(FPS),
          "-i",
          join(dir, "f%04d.png"),
          "-vf",
          "scale=800:-2:flags=lanczos",
          "-c:v",
          "libwebp_anim",
          "-lossless",
          "0",
          "-quality",
          String(q),
          "-compression_level",
          "6",
          "-loop",
          "0",
          out,
        ],
        { encoding: "utf8" },
      );
      if (made.status !== 0) throw new Error(`ffmpeg: ${made.stderr}`);
      const size = statSync(out).size;
      console.log(`${lang}: quality ${String(q)}, ${String(size)} bytes`);
      if (size <= LIMIT) {
        written.push(out);
        break;
      }
    }
    if (!written.includes(out)) throw new Error(`${out}: over 1 MiB at every quality`);
  }
} finally {
  await browser.close();
  await server.close();
}
if (!check) writeFileSync(join(frames, "written.txt"), `${written.join("\n")}\n`);
