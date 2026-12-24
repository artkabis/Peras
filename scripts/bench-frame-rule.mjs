// Decision 0081, W1: a long flight. The game's page in Chromium for 18,000
// frames (five minutes at sixty a second), its WebAssembly memory read every
// 600 frames, with a0's build (the kernels without `@frame`) and the option's
// (the eight kernels marked `@frame`, the game as committed). The protocol is
// docs/en/decisions/0081-the-frame-rule.md, registered before any measure.
//
// Each version is built by Vite as the game is (`pnpm -C examples/game exec
// vite build`), a0's through a wrapper of perasc that drops the `@frame`
// lines. The page is served from this process, Peras chosen as the engine,
// the game started and the jet pack flown forward (KeyW held), so that the
// city is built and freed as the player goes. Each frame's work is the time
// of its requestAnimationFrame callbacks, measured in the page.
//
// Usage: node scripts/bench-frame-rule.mjs [--check] [--runs N]
//        --check: one run of each version, 1,200 frames, nothing written.
// Writes bench/frame-rule/w1.json otherwise: every run's readings and frames.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { cpus } from "node:os";
import { extname, join, normalize } from "node:path";

const argv = process.argv.slice(2);
for (const a of argv)
  if (!["--check", "--runs"].includes(a) && !/^\d+$/.test(a)) {
    console.error(`bench-frame-rule: unknown argument ${a}`);
    process.exit(2);
  }
const check = argv.includes("--check");
const runsAt = argv.indexOf("--runs");
const RUNS = check ? 1 : runsAt >= 0 ? Number(argv[runsAt + 1]) : 3;
const FRAMES = check ? 1200 : 18000;
const EVERY = 600;
const root = process.cwd();
const work = join(root, "target", "w1");
const perasc = join(root, "target", "release", "perasc");
mkdirSync(work, { recursive: true });

/**
 * @param {string} cmd
 * @param {string[]} args
 * @param {Record<string, string>} [env]
 * @returns {string}
 */
function sh(cmd, args, env = {}) {
  const r = spawnSync(cmd, args, {
    cwd: root,
    env: { ...process.env, ...env },
    encoding: "utf8",
    timeout: 600_000,
  });
  if (r.status !== 0) {
    console.error(r.stdout, r.stderr);
    throw new Error(`${cmd} ${args.join(" ")} failed`);
  }
  return r.stdout.trim();
}

// a0: perasc given the game without its `@frame` lines.
const wrapper = join(work, "perasc-a0.sh");
writeFileSync(
  wrapper,
  `#!/usr/bin/env bash
set -euo pipefail
args=()
for a in "$@"; do
  if [[ "$a" == *.peras ]]; then
    d=$(mktemp -d)
    sed '/^@frame$/d' "$a" > "$d/game.peras"
    a="$d/game.peras"
  fi
  args+=("$a")
done
exec "${perasc}" "\${args[@]}"
`,
);
chmodSync(wrapper, 0o755);

const versions = { a0: wrapper, frame: perasc };
for (const [name, compiler] of Object.entries(versions)) {
  const out = join(work, name);
  console.log(`build ${name}`);
  sh("pnpm", ["-C", "examples/game", "exec", "vite", "build", "--outDir", out, "--emptyOutDir"], {
    PERASC: compiler,
  });
  // Each version does its work (M051): only the option's loader refuses a
  // value that is not a PerasArray.
  const js = spawnSync("grep", ["-rl", "a @frame function takes", join(out, "assets")], {
    encoding: "utf8",
  }).stdout;
  if (js.length > 0 !== (name === "frame"))
    throw new Error(`${name}: the loader is not the version's`);
}

/** @type {Record<string, string>} */
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".wasm": "application/wasm",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".ogg": "audio/ogg",
  ".mp3": "audio/mpeg",
  ".glb": "model/gltf-binary",
};
/**
 * @param {string} dir
 * @returns {Promise<import("node:http").Server>}
 */
function serve(dir) {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/"));
    const file = join(dir, path === "/" ? "index.html" : path);
    if (!file.startsWith(dir) || !existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  });
  return new Promise((ok) =>
    server.listen(0, "127.0.0.1", () => {
      ok(server);
    }),
  );
}

// In the page, before its scripts: each frame's work, and the module's
// memory every EVERY frames.
const probe = `(() => {
  const raf = window.requestAnimationFrame.bind(window);
  const w = (window.__w1 = { frames: [], pages: [], at: -1, sum: 0, arr: null, errors: [] });
  window.requestAnimationFrame = (cb) => raf((t) => {
    if (t !== w.at) {
      if (w.at >= 0) {
        w.frames.push(Math.round(w.sum * 100) / 100);
        if (w.arr && w.frames.length % ${String(EVERY)} === 0)
          w.pages.push(w.arr.view().buffer.byteLength / 65536);
      }
      w.at = t;
      w.sum = 0;
    }
    const s = performance.now();
    try { cb(t); } finally { w.sum += performance.now() - s; }
  });
})();`;

const { chromium } = await import("playwright");
const browser = await chromium.launch({
  executablePath: process.env.PERAS_CHROMIUM ?? "/opt/pw-browsers/chromium",
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const engine = browser.version();

/** @typedef {{ frames: number[], pages: number[] }} Flight */
/**
 * @param {string} name
 * @returns {Promise<Flight>}
 */
async function flight(name) {
  const server = await serve(join(work, name));
  const page = await browser.newPage({ viewport: { width: 400, height: 225 } });
  /** @type {string[]} */
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(probe);
  const address = /** @type {import("node:net").AddressInfo} */ (server.address());
  await page.goto(`http://127.0.0.1:${String(address.port)}/`);
  await page.waitForFunction("window.__peras", null, { timeout: 60_000 });
  await page.evaluate(
    'const r = document.getElementById("engP"); r.checked = true; r.dispatchEvent(new Event("change"));',
  );
  await page.click("#play");
  // The memory is read through a PerasArray made once, before the first reading.
  await page.evaluate(
    'window.__w1.arr = window.__peras.H.array("f64", [0]); window.__w1.frames.length = 0; window.__w1.pages.length = 0;',
  );
  await page.keyboard.down("KeyW");
  const started = Date.now();
  let last = 0;
  for (;;) {
    const n = /** @type {number} */ (await page.evaluate("window.__w1.frames.length"));
    if (n >= FRAMES) break;
    if (Date.now() - started > (FRAMES / 4) * 1000)
      throw new Error(
        `${name}: ${String(n)} frames of ${String(FRAMES)} after ${String((Date.now() - started) / 1000)} s`,
      );
    if (n - last >= 3000) {
      console.log(`  ${name}: ${String(n)} frames`);
      last = n;
    }
    await page.waitForTimeout(1000);
  }
  await page.keyboard.up("KeyW");
  const engineP = /** @type {boolean} */ (
    await page.evaluate('document.getElementById("engP").checked')
  );
  const { frames, pages } = /** @type {Flight} */ (
    await page.evaluate(
      `({ frames: window.__w1.frames.slice(0, ${String(FRAMES)}), pages: window.__w1.pages.slice() })`,
    )
  );
  await page.close();
  server.close();
  if (!engineP) throw new Error(`${name}: Peras was not the engine`);
  if (errors.length) throw new Error(`${name}: ${errors.join("; ")}`);
  if (pages.length < FRAMES / EVERY) throw new Error(`${name}: ${String(pages.length)} readings`);
  return { frames, pages: pages.slice(0, FRAMES / EVERY) };
}

/** @param {number[]} xs */
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? (s[m] ?? NaN) : ((s[m - 1] ?? NaN) + (s[m] ?? NaN)) / 2;
};

/** @typedef {{ order: string[], a0: Flight, frame: Flight }} Run */
/** @type {Run[]} */
const runs = [];
for (let r = 0; r < RUNS; r++) {
  const order = r % 2 === 0 ? ["a0", "frame"] : ["frame", "a0"];
  /** @type {Record<string, Flight>} */
  const got = {};
  for (const name of order) {
    console.log(`run ${String(r + 1)}/${String(RUNS)}: ${name}`);
    got[name] = await flight(name);
  }
  const a0 = got.a0;
  const frame = got.frame;
  if (!a0 || !frame) throw new Error("a version did not run");
  runs.push({ order, a0, frame });
}
await browser.close();

console.log("\nrun  version  pages (first, last, max)   flat after first  frame median (ms)");
for (const [r, run] of runs.entries())
  for (const name of /** @type {const} */ (["a0", "frame"])) {
    const { pages, frames } = run[name];
    const flat = pages.slice(1).every((p) => p === pages[1]);
    console.log(
      `${String(r + 1)}    ${name.padEnd(7)}  ${String(pages[0])}, ${String(pages.at(-1))}, ${String(Math.max(...pages))}`.padEnd(
        40,
      ) +
        (flat ? "yes" : "no").padEnd(18) +
        median(frames).toFixed(3),
    );
  }
const ratios = runs.map((run) => median(run.frame.frames) / median(run.a0.frames));
const a0s = runs.map((run) => median(run.a0.frames));
/** @type {number[]} */
const aa = [];
for (let i = 0; i < a0s.length; i++)
  for (let j = i + 1; j < a0s.length; j++) aa.push((a0s[j] ?? NaN) / (a0s[i] ?? NaN));
const margin = aa.length ? Math.max(...aa.map((x) => Math.abs(x - 1))) : NaN;
console.log(
  `\nframe/a0, frames' median, run by run: ${ratios.map((x) => x.toFixed(3)).join(", ")}`,
);
console.log(
  `median ratio ${median(ratios).toFixed(3)}; A/A of a0, its largest gap ${margin.toFixed(3)}`,
);

if (!check) {
  mkdirSync(join(root, "bench", "frame-rule"), { recursive: true });
  const out = {
    protocol: "docs/en/decisions/0081-the-frame-rule.md, W1",
    date: new Date().toISOString(),
    commit: sh("git", ["rev-parse", "HEAD"]),
    machine: `${cpus()[0]?.model ?? "?"} (${String(cpus().length)} cores), ${process.platform}`,
    node: process.version,
    chromium: engine,
    perasc: sh(perasc, ["--version"]),
    builds: "Vite production builds of examples/game, allocator tlsf; a0 without the @frame lines",
    frames: FRAMES,
    every: EVERY,
    ratios,
    aaLargestGap: margin,
    runs,
  };
  writeFileSync(join(root, "bench", "frame-rule", "w1.json"), JSON.stringify(out));
  console.log("written bench/frame-rule/w1.json");
}
