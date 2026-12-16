// Plato's cave and the harmony of the spheres (decisions 0076 and 0075), as
// animations for the READMEs.
//
// The cave: TypeScript as usually written (A) and Peras (C) draw the same
// shadows side by side, frame by frame, with bench/cave's own builds (served
// by `node scripts/bench-cave.mjs --scene`); on each side the blur's radius
// grows to the radius that version held at sixty frames a second in the
// measure, the median of its rounds in bench/cave/results.json (Chromium),
// then holds. WebKit's figures are written beneath, from results-webkit.json.
// The spheres: the scene's two skies (bench/spheres/scene/index.html, its way
// of placing a voice copied here), voices added one by one to the number each
// version held before its first dropout in the measure, the median of its
// rounds in bench/spheres/results.json; nothing is played.
//
// Nothing is timed here: the radii and the voices are the measures', the
// pixels of the cave the versions' own.
//
// Usage: PERAS_CHROMIUM=… node scripts/scenes-showcase.mjs [--check] [--only cave|spheres]
//        --check: three frames of each scene in each language, nothing written.
// Writes docs/assets/cave.webp, cave.fr.webp, spheres.webp and
// spheres.fr.webp, each at most 1 MiB (scripts/check-size.mjs).
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const check = process.argv.includes("--check");
// --only cave or --only spheres: that scene alone.
const only = process.argv.includes("--only")
  ? process.argv[process.argv.indexOf("--only") + 1]
  : "";
const root = join(import.meta.dirname, "..");
const work = join(root, "target", "scenes-showcase");
/** @type {("en" | "fr")[]} */
const LANGS = ["en", "fr"];
const FPS = 12;
const LIMIT = 1024 * 1024;

/** @param {number[]} xs */
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
/** @typedef {{ held: Record<string, number[]> }} CaveResults */
/** @typedef {{ runs: { p1: Record<string, { held: number }>[] }[] }} SphereResults */
/** @param {string} file @returns {unknown} */
const json = (file) => JSON.parse(readFileSync(join(root, file), "utf8"));
/** @param {string} name @param {unknown[]} args */
const call = (name, ...args) => `window.${name}(${JSON.stringify(args).slice(1, -1)})`;

const cave = /** @type {CaveResults} */ (json("bench/cave/results.json"));
const caveWk = /** @type {CaveResults} */ (json("bench/cave/results-webkit.json"));
/** @param {CaveResults} r @param {string} n @returns {number} */
const held = (r, n) => median(r.held[n] ?? []);
const R = { A: held(cave, "A"), B: held(cave, "B"), C: held(cave, "C") };
const RW = { A: held(caveWk, "A"), B: held(caveWk, "B"), C: held(caveWk, "C") };

const spheres = /** @type {SphereResults} */ (json("bench/spheres/results.json"));
/** @type {Record<string, number[]>} */
const voices = {};
for (const run of spheres.runs)
  for (const round of run.p1)
    for (const [k, v] of Object.entries(round)) (voices[k] ??= []).push(v.held);
const VA = median(voices.A ?? []);
const VB = median(voices.B ?? []);
const VC = median(voices.C ?? []);
const VF = median(voices.F ?? []);

const text = {
  en: {
    a: "TypeScript, as usually written",
    c: "Peras",
    growing: (/** @type {number} */ r) => `radius ${String(r)}, growing`,
    held: (/** @type {number} */ r) => `holds a radius of ${String(r)} at sixty frames a second`,
    caveFoot: `Measured: in Chromium a radius of ${String(R.A)} against ${String(R.C)} (JavaScript written for speed ${String(R.B)}); in WebKit ${String(RW.A)} against ${String(RW.C)} (${String(RW.B)}).`,
    voices: (/** @type {number} */ n) => `${String(n)} voices`,
    click: (/** @type {number} */ n) => `${String(n)} voices, then a click`,
    sphFoot: `Measured, the median before the first dropout: JavaScript written for speed ${String(VB)}, the floor by hand ${String(VF)}. Peras holds as many voices as JavaScript written for speed: no lead.`,
  },
  fr: {
    a: "TypeScript, tel qu’on l’écrit",
    c: "Peras",
    growing: (/** @type {number} */ r) => `rayon ${String(r)}, il grandit`,
    held: (/** @type {number} */ r) =>
      `tient un rayon de ${String(r)} à soixante images par seconde`,
    caveFoot: `Mesuré : dans Chromium un rayon de ${String(R.A)} contre ${String(R.C)} (JavaScript écrit pour la vitesse ${String(R.B)}) ; dans WebKit ${String(RW.A)} contre ${String(RW.C)} (${String(RW.B)}).`,
    voices: (/** @type {number} */ n) => `${String(n)} voix`,
    click: (/** @type {number} */ n) => `${String(n)} voix, puis un clic`,
    sphFoot: `Mesuré, la médiane avant le premier décrochage : JavaScript écrit pour la vitesse ${String(VB)}, le plancher écrit à la main ${String(VF)}. Peras tient autant de voix que JavaScript écrit pour la vitesse : pas d’avance.`,
  },
};

const STYLE = `body{margin:0;background:#0b0805;font:15px/1.4 Georgia,serif;color:#f3e3cc}
#f{display:inline-block;padding:18px 20px 14px;background:#0b0805}
.row{display:flex;gap:16px}.col{display:flex;flex-direction:column;gap:6px}
.name{font-weight:bold}.state{color:#e8c46a;min-height:20px}.foot{color:#a08a70;font-size:13px;margin-top:10px;max-width:980px}
canvas{display:block}`;

// The cave's page: the bench's harness draws A and C into canvases placed here.
const CAVE_PAGE = `const h = await import("/harness.js"); await h.load(["A", "C"]);
for (const n of ["A", "C"]) { const el = document.getElementById(n); el.appendChild(h.v[n].ctx.canvas);
  const s = document.createElement("div"); s.className = "state"; el.appendChild(s); }
window.step = (k, a, c, la, lc) => { h.frame("A", k * 2, a); h.frame("C", k * 2, c);
  const st = document.querySelectorAll(".state"); st[0].textContent = la; st[1].textContent = lc; };
document.body.dataset.ready = "true";`;

// The spheres' page: the scene's way of placing a voice, in its sky.
const SKY_PAGE = `const QUANTUM_S = 128 / 48000;
const place = (i, quanta, size) => {
  const k = i % 12, o = Math.floor(i / 12) % 4, radius = size * (0.1 + 0.085 * o + 0.006 * k);
  const age = Math.max(0, quanta - i * 8), angle = (2 * Math.PI * age * QUANTUM_S) / (3 + (i % 7)) + i * 2.399;
  return { x: size / 2 + radius * Math.cos(angle), y: size / 2 + radius * Math.sin(angle), k, light: Math.min(1, age / 38) * (0.75 + 0.25 * Math.sin(angle)) };
};
const sky = (id, spheres, quanta, broken) => {
  const c = document.getElementById(id), g = c.getContext("2d"), size = c.width;
  g.fillStyle = "#070a16"; g.fillRect(0, 0, size, size);
  g.strokeStyle = "rgba(232, 196, 106, 0.08)";
  for (let o = 0; o < 4; o++) { g.beginPath(); g.arc(size / 2, size / 2, size * (0.1 + 0.085 * o + 0.033), 0, 2 * Math.PI); g.stroke(); }
  g.fillStyle = "#f3e7c0"; g.beginPath(); g.arc(size / 2, size / 2, 6, 0, 2 * Math.PI); g.fill();
  for (let i = 0; i < spheres; i++) { const s = place(i, quanta, size), dark = i === broken;
    g.fillStyle = dark ? "rgba(90, 90, 100, 0.9)" : "hsla(" + (30 * s.k + 30) + ", 70%, 70%, " + (0.25 + 0.75 * s.light) + ")";
    g.beginPath(); g.arc(s.x, s.y, dark ? 5 : 2.5 + 2 * s.light, 0, 2 * Math.PI); g.fill(); }
};
window.frame = (a, c, q, va, sa, sc) => { sky("A", a, q, a >= va ? a - 1 : -1); sky("C", c, q, -1);
  document.getElementById("sA").textContent = sa; document.getElementById("sC").textContent = sc; };
document.body.dataset.ready = "true";`;

/** Puts the frames together, the quality lowered until the file is at most 1 MiB. @param {string} dir @param {string} out */
function encode(dir, out) {
  for (const quality of [60, 45, 32, 22, 14]) {
    const r = spawnSync(
      "ffmpeg",
      ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(dir, "f%04d.png")].concat([
        "-c:v",
        "libwebp_anim",
        "-loop",
        "0",
        "-quality",
        String(quality),
        out,
      ]),
      { encoding: "utf8" },
    );
    if (r.error !== undefined) throw r.error;
    if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr}`);
    const size = statSync(out).size;
    if (size <= LIMIT) return `${out}: ${String(size)} bytes, quality ${String(quality)}`;
  }
  throw new Error(`${out} is over 1 MiB at the lowest quality`);
}

/** @param {string} name */
function fresh(name) {
  const dir = join(work, name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  return dir;
}
const frameFile = (/** @type {string} */ dir, /** @type {number} */ k) =>
  join(dir, `f${String(k).padStart(4, "0")}.png`);

const server = spawn("node", ["scripts/bench-cave.mjs", "--scene"], {
  cwd: root,
  stdio: ["ignore", "pipe", "inherit"],
});
/** @type {string} */
const origin = await new Promise((resolve, reject) => {
  let out = "";
  server.stdout.on("data", (/** @type {Buffer} */ d) => {
    out += String(d);
    const m = /(http:\/\/[^\s/]+)\/scene/.exec(out);
    if (m?.[1] !== undefined) resolve(m[1]);
  });
  server.on("exit", (code) => {
    reject(new Error(`bench-cave --scene ended (${String(code)}): ${out}`));
  });
});

const executablePath = process.env.PERAS_CHROMIUM ?? "/opt/pw-browsers/chromium";
const browser = await chromium.launch({ executablePath });
/** @type {string[]} */
const written = [];
try {
  for (const lang of LANGS.filter(() => only !== "spheres")) {
    const t = text[lang];
    const page = await browser.newPage({ viewport: { width: 1040, height: 420 } });
    await page.goto(`${origin}/`);
    await page.setContent(`<style>${STYLE}</style><div id="f"><div class="row">
      <div class="col" id="A"><div class="name">${t.a}</div></div>
      <div class="col" id="C"><div class="name">${t.c}</div></div></div>
      <div class="foot">${t.caveFoot}</div></div>`);
    await page.addScriptTag({ type: "module", content: CAVE_PAGE });
    await page.waitForSelector("body[data-ready=true]", { state: "attached", timeout: 60_000 });
    const frames = check ? 3 : R.C * 3 + FPS * 4;
    const dir = fresh(`cave-${lang}`);
    for (let k = 0; k < frames; k++) {
      const rA = Math.min(R.A, Math.floor(k / 3));
      const rC = Math.min(R.C, Math.floor(k / 3));
      const la = rA < R.A ? t.growing(rA) : t.held(R.A);
      const lc = rC < R.C ? t.growing(rC) : t.held(R.C);
      await page.evaluate(call("step", k, rA, rC, la, lc));
      await page.locator("#f").screenshot({ path: frameFile(dir, k) });
    }
    await page.close();
    if (!check)
      written.push(
        encode(dir, join(root, "docs", "assets", `cave${lang === "fr" ? ".fr" : ""}.webp`)),
      );
  }
  for (const lang of LANGS.filter(() => only !== "cave")) {
    const t = text[lang];
    const page = await browser.newPage({ viewport: { width: 760, height: 470 } });
    await page.setContent(`<style>${STYLE.replaceAll("#0b0805", "#05060c")}</style><div id="f"><div class="row">
      <div class="col"><div class="name">${t.a}</div><canvas id="A" width="280" height="280"></canvas><div class="state" id="sA"></div></div>
      <div class="col"><div class="name">${t.c}</div><canvas id="C" width="280" height="280"></canvas><div class="state" id="sC"></div></div></div>
      <div class="foot" style="max-width:590px">${t.sphFoot}</div></div>`);
    await page.addScriptTag({ content: SKY_PAGE });
    await page.waitForSelector("body[data-ready=true]", { state: "attached", timeout: 60_000 });
    const per = 14;
    const frames = check ? 3 : Math.ceil(VC / per) + FPS * 3;
    const dir = fresh(`spheres-${lang}`);
    for (let k = 0; k < frames; k++) {
      const a = Math.min(VA, k * per);
      const c = Math.min(VC, k * per);
      const sa = a >= VA ? t.click(VA) : t.voices(a);
      await page.evaluate(call("frame", a, c, k * 64 + 400, VA, sa, t.voices(c)));
      await page.locator("#f").screenshot({ path: frameFile(dir, k) });
    }
    await page.close();
    if (!check)
      written.push(
        encode(dir, join(root, "docs", "assets", `spheres${lang === "fr" ? ".fr" : ""}.webp`)),
      );
  }
} finally {
  await browser.close();
  server.kill();
}
console.log(
  check
    ? "scenes-showcase: three frames of each scene in each language, nothing written"
    : written.join("\n"),
);
