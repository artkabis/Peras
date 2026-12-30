// The pictures of the site's home page, each taken in the page it leads to:
// the laboratory's six, and the one that a shared link shows (share.jpg).
// The whole site is built first, in website/dist, by the same commands as
// .github/workflows/docs.yml. Nothing is measured here.
// Usage: PERAS_CHROMIUM=… node scripts/home-pictures.mjs [--check] [name…]
//        a name: infinities, observatory, garden, stream, game, try, share.
//        --check: nothing drawn; fails when a picture is missing or too large.
// Writes website/home/src/pictures/*.webp and website/home/public/share.jpg.
import { Buffer } from "node:buffer";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { chromium } from "playwright";

const root = join(import.meta.dirname, "..");
const home = join(root, "website", "home");
const dist = join(root, "website", "dist");
/** A card's picture, as the page draws it at its largest on a fine screen. */
const [WIDE, HIGH] = [960, 600];
const LIMIT = 150 * 1024;

/** @typedef {import("playwright").Page} Page */
/** @typedef {{ x: number, y: number, width: number, height: number }} Clip */
/**
 * @typedef {object} Shot
 * @property {string} path
 * @property {{ width: number, height: number }} [size] of the picture, a card's otherwise
 * @property {number} [scale] how many points of the picture for one of the page
 * @property {string} [clock] a script run before the page's own
 * @property {(page: Page) => Promise<Clip | Buffer | undefined>} take what is done
 *   before the picture; gives the part of the page to show, or the picture itself
 */

/** The infinities with no graphics card, as in infinities-showcase.mjs: a frame
 * takes a second, and is drawn when it is asked for. */
const CLOCK = `
  let next = null;
  let now = performance.now();
  window.requestAnimationFrame = (f) => ((next = f), 0);
  window.drawn = (place, frames, ms) => {
    const bar = document.getElementById("time");
    bar.step = "any";
    bar.value = String(place);
    bar.dispatchEvent(new Event("input"));
    for (let i = 0; i < frames; i++) {
      const frame = next;
      next = null;
      now += ms;
      frame?.(now);
    }
    return document.getElementById("sky").toDataURL("image/png");
  };
`;

/** The part of a page that begins at an element, `above` it.
 * @param {Page} page @param {string} selector */
const from = async (page, selector, above = 0) => {
  const box = await page.locator(selector).first().boundingBox();
  const view = page.viewportSize();
  if (box === null || view === null) throw new Error(`${selector}: not in the page`);
  return { x: 0, y: Math.max(0, box.y - above), ...view };
};

/** @type {Record<string, Shot>} */
const SHOTS = {
  infinities: {
    path: "infinities/index.html?lang=en",
    clock: CLOCK,
    take: async (page) => {
      await page.waitForFunction(
        "document.getElementById('wait') === null || document.getElementById('wait').hidden || !document.getElementById('wait').checkVisibility()",
        undefined,
        { timeout: 180_000, polling: 500 },
      );
      // The black hole, its disc bent over its shadow.
      let data = "";
      for (let i = 0; i < 24; i++) data = await page.evaluate("drawn(0.219, 4, 25)");
      return Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
    },
  },
  observatory: {
    path: "observatory/index.html?lang=en",
    take: async (page) => {
      await page.waitForFunction("Number(document.body.dataset.frames) >= 61", undefined, {
        timeout: 120_000,
      });
      // Every figure of the repository on one axis, the slower ones too.
      return from(page, "#map", 24);
    },
  },
  garden: {
    path: "playground/index.html?lang=en#z=64&x=0.37&y=0.83",
    take: async (page) => {
      await page.waitForTimeout(8000);
      return from(page, "canvas", 60);
    },
  },
  stream: {
    path: "stream/index.html?lang=en",
    take: async (page) => {
      await page.click("#run:not([disabled])", { timeout: 60_000 });
      await page.waitForTimeout(15_000);
      return from(page, "#tiles", 16);
    },
  },
  game: {
    path: "game/index.html",
    take: async (page) => {
      await page.locator("#play").click({ timeout: 60_000 });
      await page.waitForTimeout(12_000);
      // The street alone, without what is written over it.
      await page.addStyleTag({
        content: `
          body > :not(:has(canvas)):not(canvas) { opacity: 0 !important; }
          #toast { display: none !important; }
        `,
      });
      await page.waitForTimeout(4000);
      return undefined;
    },
  },
  try: {
    path: "en/try.html#silk",
    take: async (page) => {
      await page.waitForSelector("#peras-try .try-picture:not([hidden])", { timeout: 60_000 });
      // The threads come out little by little.
      await page.waitForTimeout(6000);
      const data = String(
        await page.evaluate(
          "document.querySelector('#peras-try .try-picture').toDataURL('image/png')",
        ),
      );
      return Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
    },
  },
  share: {
    path: "en/index.html",
    size: { width: 1200, height: 630 },
    take: async (page) => {
      // Read small, in a list of links: the name, what it is, and the letter.
      await page.addStyleTag({
        content: `
          .bar, .origin, .lead, .acts, .hero-foot { display: none !important; }
          .hero { min-height: 100vh; padding: 0 4.5rem; }
          .hero h1 { font-size: 3.6rem; max-width: 8.5em; }
          .hero h1::before { display: block; margin-bottom: 0.35em; content: "Peras"; font-size: 1.9em; }
        `,
      });
      await page.waitForTimeout(9000);
      return undefined;
    },
  },
};

/** @param {string} name */
const fileOf = (name) =>
  name === "share"
    ? join(home, "public", "share.jpg")
    : join(home, "src", "pictures", `${name}.webp`);

const asked = process.argv.slice(2).filter((one) => !one.startsWith("--"));
for (const one of asked) if (!(one in SHOTS)) throw new Error(`no picture named ${one}`);
if (process.argv.includes("--check")) {
  for (const name of Object.keys(SHOTS)) {
    const file = fileOf(name);
    if (!existsSync(file)) throw new Error(`${file}: missing, run node scripts/home-pictures.mjs`);
    if (statSync(file).size > LIMIT) throw new Error(`${file}: too large for the home page`);
  }
  console.log("the home page has its pictures");
  process.exit(0);
}

/** @type {Record<string, string>} */
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".json": "application/json",
};
const server = createServer((request, response) => {
  let file = join(dist, decodeURIComponent(new URL(request.url ?? "/", "http://x").pathname));
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!existsSync(file)) {
    response.writeHead(404).end();
    return;
  }
  const type = types[extname(file)] ?? "application/octet-stream";
  // Isolated, as the observatory's page makes itself: its threads need it.
  response.writeHead(200, {
    "content-type": type,
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-embedder-policy": "require-corp",
  });
  response.end(readFileSync(file));
});
await new Promise((resolve) => {
  server.listen(0, "127.0.0.1", () => {
    resolve(undefined);
  });
});
const listening = server.address();
const port = typeof listening === "object" && listening !== null ? listening.port : 0;

const executablePath = process.env.PERAS_CHROMIUM;
const browser = await chromium.launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  ...(executablePath !== undefined && { executablePath }),
});
mkdirSync(join(home, "src", "pictures"), { recursive: true });
try {
  for (const [name, shot] of Object.entries(SHOTS)) {
    if (asked.length > 0 && !asked.includes(name)) continue;
    const { width, height } = shot.size ?? { width: WIDE, height: HIGH };
    const scale = shot.scale ?? 1;
    const context = await browser.newContext({
      viewport: { width: width / scale, height: height / scale },
      deviceScaleFactor: scale,
      colorScheme: "dark",
      locale: "en-GB",
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => {
      console.error(`${name}: ${error.message}`);
    });
    if (shot.clock !== undefined) await page.addInitScript(shot.clock);
    await page.goto(`http://127.0.0.1:${String(port)}/${shot.path}`);
    const taken = await shot.take(page);
    const png =
      taken instanceof Buffer
        ? taken
        : await page.screenshot({
            type: "png",
            timeout: 180_000,
            ...(taken !== undefined && { clip: taken, fullPage: true }),
          });
    const blank = await context.newPage();
    const type = name === "share" ? "image/jpeg" : "image/webp";
    /** @type {string} */
    const encoded = await blank.evaluate(`(async () => {
      const picture = await createImageBitmap(
        await (await fetch("data:image/png;base64,${png.toString("base64")}")).blob());
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [${String(width)}, ${String(height)}];
      canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("${type}", 0.8);
    })()`);
    const bytes = Buffer.from(encoded.slice(encoded.indexOf(",") + 1), "base64");
    writeFileSync(fileOf(name), bytes);
    console.log(`${name}: ${String(bytes.length)} bytes`);
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
