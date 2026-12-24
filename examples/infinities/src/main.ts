import * as clock from "./clock.peras";
import type { News, Order } from "./forge.ts";
import Forge from "./forge.ts?worker&inline";
import { matching, momentAt, placeOf, stops, told, type Moment } from "./journey.apeiron";
import { glow } from "./light.ts";
import {
  LAYERS,
  MARKS,
  OPEN,
  scene,
  type Cloud,
  type Picture,
  type Vec3,
  type Web,
} from "./scene.ts";
import { wheel } from "./wheel.ts";

const $ = (id: string): HTMLElement => {
  const found = document.getElementById(id);
  if (found === null) throw new Error(id);
  return found;
};
const canvas = $("sky") as HTMLCanvasElement;
const bar = $("time") as HTMLInputElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The scale factor of the first state computed, and between two states. */
const START = 0.04;
const BETWEEN = (1 - START) / (LAYERS - 2);
/** The cube's side today, in millions of parsecs. */
const SIDE = 150;
const FULL = 262144;
const THIN = 32768;
const SMALL = 8192;

const journey = stops();
const sky = scene(canvas, 420);
const loops = clock.__perasHeap.array("f32", 3 * 90 * 420);

// --- Curves -----------------------------------------------------------------

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** A value that passes through points along the ring, with no corner. */
const curve =
  (...points: [number, number][]) =>
  (x: number): number => {
    for (let i = 1; i < points.length; i++) {
      const [x1, y1] = points[i] ?? [0, 0];
      const [x0, y0] = points[i - 1] ?? [0, 0];
      if (x <= x1) return mix(y0, y1, smooth(x0, x1, x));
    }
    return points.at(-1)?.[1] ?? 0;
  };
const rgb = (...c: Vec3[]): Float32Array => Float32Array.from(c.flat());

/** The ring's place unrolled: the foot, -0.05 to 0.95. */
const unrolled = (at: number): number => (at >= 0.95 ? at - 1 : at);

// The universe along the ring.
const swell = curve([0.05, Math.log(0.004)], [0.1, 0]);
const gasOf = curve([0.048, 0], [0.07, 0.46], [0.11, 0.5], [0.175, 0.5], [0.22, 0.42], [0.272, 0]);
const contrastOf = curve([0.05, 4.8], [0.1, 4], [0.122, 1], [0.175, 1.5], [0.212, 4.8]);
const veilOf = curve([0.086, 0], [0.114, 3], [0.15, 1.3], [0.182, 0.85], [0.215, 0]);
const litOf = curve([0.238, 0], [0.29, 1.7], [0.345, 1.25], [0.405, 1], [0.436, 1], [0.452, 0]);
const nearOf = curve([0.4, 0.62], [0.436, 0.2]);
const diveOf = curve([0.43, 0], [0.454, Math.log(12)]);
const lightOf = curve([0.4, 1], [0.436, 0.5], [0.455, 1]);
const stringsOf = curve([-0.06, 0], [-0.03, 1], [0.034, 1], [0.056, 0]);
const loopsOf = curve([-0.06, 0.1], [-0.022, 1], [0.03, 1], [0.056, 0.12]);

interface Thing {
  stop: number;
  palette: Float32Array;
  lit: number;
  /** How much of the picture it takes. */
  size: number;
  tilt: number;
  roll: number;
  spin: number;
}
const things: Record<string, Thing> = {
  galaxie: {
    stop: 7,
    palette: rgb(
      [1, 0.32, 0.4],
      [0.42, 0.62, 1],
      [0.78, 0.8, 0.92],
      [1, 0.8, 0.55],
      [1, 0.86, 0.62],
    ),
    lit: 0.03,
    size: 0.52,
    tilt: 0.55,
    roll: 0.12,
    spin: 1,
  },
  vous: {
    stop: 8,
    palette: rgb(
      [0.2, 0.42, 0.8],
      [0.24, 0.62, 0.72],
      [0.95, 0.62, 0.42],
      [1, 0.4, 0.3],
      [1, 0.95, 0.8],
    ),
    lit: 0.028,
    size: 0.56,
    tilt: 0.1,
    roll: 0,
    spin: 1.4,
  },
  adn: {
    stop: 9,
    palette: rgb(
      [1, 0.6, 0.2],
      [0.72, 0.8, 0.92],
      [0.12, 0.78, 0.72],
      [0.95, 0.32, 0.28],
      [1, 0.86, 0.36],
    ),
    lit: 0.034,
    size: 0.5,
    tilt: 0,
    roll: 0.42,
    spin: 4,
  },
  atome: {
    stop: 10,
    palette: rgb([0.1, 0.4, 1], [0.2, 0.62, 1], [1, 0.52, 0.2], [1, 0.62, 0.3], [1, 1, 1]),
    lit: 0.04,
    size: 0.5,
    tilt: 0.15,
    roll: 0.35,
    spin: 2,
  },
  proton: {
    stop: 11,
    palette: rgb(
      [0.05, 0.2, 0.42],
      [1, 0.2, 0.14],
      [0.24, 0.95, 0.36],
      [0.25, 0.42, 1],
      [1, 0.8, 0.45],
    ),
    lit: 0.045,
    size: 0.52,
    tilt: 0.3,
    roll: 0,
    spin: 5,
  },
  higgs: {
    stop: 12,
    palette: rgb(
      [0.08, 0.36, 0.42],
      [0.16, 0.6, 0.62],
      [0.9, 0.42, 0.28],
      [1, 0.62, 0.36],
      [1, 0.94, 0.8],
    ),
    lit: 0.034,
    size: 0.5,
    tilt: 0.42,
    roll: 0,
    spin: 1.6,
  },
};

const heatColour = (kelvin: number): Vec3 => glow(Math.max(900, Math.min(40000, kelvin)));
const DAWN: Vec3 = [0.62, 0.8, 1];

function layerOf(a: number): number {
  if (a <= 0) return 0;
  if (a <= START) return clock.growth(a) / clock.growth(START);
  return Math.min(LAYERS - 1.001, 1 + (a - START) / BETWEEN);
}

/** Rotation by angles about x, y and z, in that order, by columns. */
function turned(x: number, y: number, z: number): number[] {
  const [a, b] = [Math.cos(x), Math.sin(x)];
  const [c, d] = [Math.cos(y), Math.sin(y)];
  const [e, f] = [Math.cos(z), Math.sin(z)];
  return [
    c * e,
    a * f + b * d * e,
    b * f - a * d * e,
    -c * f,
    a * e - b * d * f,
    b * e + a * d * f,
    d,
    -b * c,
    a * c,
  ];
}

// --- The state --------------------------------------------------------------

/** Where the ring is asked to be, and where the eye is on its way to it. */
let [at, eye] = [0, 0];
let playing = !calm;
let ready = false;
let cluster: Vec3 = [0.5, 0.5, 0.5];
let [yaw, pitch, zoom] = [0.6, 0.2, 1];
let [clockTime, spin] = [0, 0];
/** How open the light cone is, and whether it is kept open. */
let cone = 0;
let kept = false;
let far = 1;

const around = (u: number): number => ((u % 1) + 1) % 1;
/** The shorter way from one place of the ring to another. */
const way = (from: number, to: number): number => around(to - from + 0.5) - 0.5;
function go(to: number): void {
  at = around(to);
  bar.value = String(at);
}

// What the cone shows at each distance: the moment light left there.
const past = new Float32Array(MARKS);
const tone = new Float32Array(3 * MARKS);
const shining = new Float32Array(MARKS);
for (let i = 0; i < MARKS; i++) {
  const place = 0.5 - i / (MARKS - 1) / 2;
  const m = momentAt(Math.min(place, 0.4449));
  past[i] = layerOf(place > 0.405 ? 1 : m.a);
  shining[i] = place > 0.3 ? 1.5 : 1.5 * smooth(0.235, 0.3, place);
  const c = m.a > 0 ? heatColour(m.kelvin) : DAWN;
  const power = gasOf(place) * 1.15 + 0.7 * smooth(0.215, 0.17, place) * smooth(0.02, 0.1, place);
  tone.set(
    c.map((v) => v * power),
    3 * i,
  );
}

// --- The worker, and the window that slides ---------------------------------

const forge = new Forge();
const ask = (order: Order): void => {
  forge.postMessage(order);
};
const asked = new Map<string, number>();
let heading = 1;
/** Keeps the thing seen, the one before and the two after; a far jump gets a
 * thin cloud first. */
function slide(stop: number): void {
  const wanted = new Set<string>();
  for (const step of [0, heading, 2 * heading, -heading]) {
    const i = (stop + step + journey.length) % journey.length;
    const id = journey[i]?.id ?? "";
    if (!(id in things)) continue;
    wanted.add(id);
    const has = asked.get(id) ?? 0;
    if (has === 0 && step === 0) ask({ kind: "cloud", id, count: THIN });
    if (has < FULL) {
      ask({ kind: "cloud", id, count: FULL });
      asked.set(id, FULL);
    }
  }
  for (const id of [...asked.keys()])
    if (!wanted.has(id)) {
      asked.delete(id);
      sky.forget(id);
    }
}
function progress(part: number, words: string): void {
  $("done").style.strokeDasharray = `${String(part)} 100`;
  $("percent").textContent = `${String(part)} %`;
  $("doing").textContent = words;
}
forge.addEventListener("error", (e) => {
  dispatchEvent(new ErrorEvent("error", { message: e.message || "le calcul n’a pas pu démarrer" }));
});
let raced: ((ms: { peras: number; plain: number }) => void) | null = null;
forge.addEventListener("message", (e: MessageEvent<News>) => {
  const news = e.data;
  switch (news.kind) {
    case "state":
      sky.state(news.index, news.data);
      if (news.index > 0)
        progress(
          Math.round(news.a * 100),
          `Gravité de 262 144 masses : ${told(momentAt(placeOf(clock.age(news.a) * 3.15576e16)), SIDE, 1).first}`,
        );
      break;
    case "ready":
      cluster = news.cluster;
      ready = true;
      $("wait").style.opacity = "0";
      setTimeout(() => {
        $("wait").hidden = true;
      }, 700);
      $("computed").textContent =
        `262 144 masses, 13,7 milliards d’années calculées ici en ${(news.ms / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s`;
      ($("measure") as HTMLButtonElement).disabled = false;
      break;
    case "cloud":
      if (news.data.length === 4 * SMALL) sky.cloud(news.id, news.data, true);
      else if (asked.has(news.id) && news.data.length / 4 >= sky.holds(news.id))
        sky.cloud(news.id, news.data, false);
      break;
    case "round":
      $("verdict").textContent = `Tour ${String(news.done)} sur ${String(ROUNDS)}…`;
      break;
    case "race":
      raced?.(news);
      break;
    default:
      dispatchEvent(new ErrorEvent("error", { message: news.why }));
  }
});
ask({ kind: "start", seed: 20261224 });
for (const id of Object.keys(things)) ask({ kind: "cloud", id, count: SMALL });

// --- The picture ------------------------------------------------------------

function paint(m: Moment, place: number): Picture {
  const open = smooth(0, 1, cone);
  const shut = 1 - open;
  const portrait = innerHeight > innerWidth;
  const heat: Vec3 = m.a > 0 ? heatColour(m.kelvin) : DAWN;
  const dawn = smooth(0.1, 0.122, place);
  const colour = heat.map((v, i) => mix(DAWN[i] ?? 1, v, dawn)) as Vec3;
  // The place of the moment on the cone: time on one side, sizes on the other.
  const spot: Vec3 = [(place - 0.5) * 2, 0, 0];
  const webs: Web[] = [];
  const clouds: Cloud[] = [];
  const base = {
    layer: layerOf(m.a),
    target: cluster,
    reach: 0.5,
    heat: colour,
    contrast: contrastOf(place),
    lattice: 1 - smooth(START, 0.45, m.a),
  };
  const scenes = shut ** 1.5;
  const lit = litOf(place);
  const gas = gasOf(place);
  if (scenes > 0.002 && lit + gas > 0.001)
    webs.push({
      ...base,
      lit: lit * scenes,
      gas: gas * scenes * Math.exp(swell(place) * 1.1),
      stretch: Math.exp(swell(place) + diveOf(place)) * mix(1, 0.16, open),
      focus: [0, 0, 0],
      cone: null,
    });
  // Things of today, each met far off, then around us, then passed through.
  for (const [id, t] of Object.entries(things)) {
    const stop = journey[t.stop];
    if (stop === undefined) continue;
    const middle = (stop.from + stop.to) / 2;
    const x = (place - stop.from) / (stop.to - stop.from);
    const own = turned(t.tilt, clockTime * 0.05 * t.spin, t.roll);
    const seen = smooth(-0.2, 0.12, x) * (1 - smooth(0.84, 1.1, x)) * scenes;
    if (seen > 0.002)
      clouds.push({
        id,
        small: false,
        palette: t.palette,
        place: [0, 0, 0],
        own,
        lit: t.lit * seen,
        stretch:
          Math.exp(curve([-0.2, Math.log(0.03)], [0.2, 0], [0.75, 0.12], [1.12, Math.log(16)])(x)) *
          t.size *
          mix(1, 0.16, open),
      });
    if (open > 0.002) {
      const h = (middle - 0.5) * 2;
      clouds.push({
        id,
        small: true,
        palette: t.palette,
        place: [(h - spot[0] * 0.55) * far, 0, 0],
        own,
        lit:
          t.lit *
          Math.min(0.9, Math.abs(h) * 3) *
          open *
          (1 + 1.6 * Math.exp(-((place - middle) ** 2) * 900)),
        stretch: Math.max(0.05, Math.abs(h) * OPEN * 1.7) * far,
      });
    }
  }
  const held: Vec3 = [spot[0] * 0.55, 0, 0];
  let hoops: Picture["hoops"] = null;
  if (open > 0.002) {
    if (ready)
      webs.push({
        ...base,
        lit: open * 1.1,
        gas: 0,
        contrast: 3.4,
        stretch: far,
        focus: held,
        cone: { past, tone, shining },
      });
    const list = journey.map((s, i) => {
      const h = (s.from - 0.5) * 2;
      const c = colours[i] ?? DAWN;
      return { h: Math.max(-1, h), colour: c.map((v) => v * 0.05 * open) as Vec3 };
    });
    list.push({ h: 1, colour: [0.05 * open, 0.05 * open, 0.06 * open] });
    list.push({ h: spot[0], colour: colour.map((v) => (0.35 * v + 0.25) * open) as Vec3 });
    hoops = { list, stretch: far, focus: held };
  }
  const strings = stringsOf(place) * scenes;
  const veil = veilOf(place) * scenes;
  const sway = clockTime * 0.035;
  const view = turned(
    pitch * mix(1, 0.6, open),
    (yaw + sway) * shut + open * (0.35 * Math.sin(clockTime * 0.12) + (yaw - 0.6)),
    portrait ? open * 1.18 : open * -0.1,
  );
  return {
    turn: view,
    away: mix(nearOf(place) / zoom, (portrait ? 1.42 : 1.22) / zoom, open),
    size: mix(0.00105, 0.0011, open),
    webs,
    clouds,
    hoops,
    strings:
      strings > 0.002
        ? { at: vibrated(), lit: strings, grown: loopsOf(place) * mix(1, 0.2, open) }
        : null,
    veil: colour.map((v) => v * veil) as Vec3,
    exposure: mix(lightOf(place), 1, open),
    blur: mix(0.0032, 0, open),
    // The scene moves aside for the words: right on a wide screen, up on a
    // phone.
    aside: portrait ? [0, mix(0.2, 0.5, room)] : [0.3 * room, 0.2],
    gas: mix(1, 0.75, open),
  };
}
function vibrated(): Float32Array {
  clock.strings(loops, 90, 420, clockTime * 0.9);
  return loops.view();
}

/** Each stop's colour, its own light's where it has one. */
const colours: Vec3[] = journey.map((s, i) => {
  if (i === 0) return [0.8, 0.86, 1];
  if (i === 1) return DAWN;
  if (i <= 3) return heatColour(momentAt((s.from + s.to) / 2).kelvin);
  const p = things[s.id]?.palette;
  if (p !== undefined) return [p[9] ?? 1, p[10] ?? 1, p[11] ?? 1];
  return i === 4 ? [0.3, 0.42, 0.62] : i === 5 ? [1, 0.62, 0.42] : [1, 0.86, 0.66];
});
const css = (c: Vec3): string => {
  const most = Math.max(...c);
  return `rgb(${c.map((v) => String(Math.round(255 * Math.max(0.14, v / most) ** (1 / 2.2)))).join(" ")})`;
};
const ring = wheel(
  $("ring") as HTMLCanvasElement,
  journey,
  colours.map(css),
  (by) => {
    play(false);
    if (reading) read(false);
    go(at + by);
  },
  (to) => {
    play(false);
    go(to);
  },
);

// --- What is said -----------------------------------------------------------

let shown = -1;
let tie: number | null = null;
let light = css(DAWN);
let passing: ReturnType<typeof setTimeout> | undefined;
/** Whether the explanation is open, and how far the scene has made room. */
let reading = false;
let room = 0;
function say(m: Moment): void {
  const t = told(m, SIDE, m.stop === 6 ? nearOf(unrolled(eye)) / 0.62 / zoom : 1 / zoom);
  for (const [id, text] of [
    ["first", t.first],
    ["second", t.second],
    ["third", t.third],
    ["first-name", t.firstName],
    ["second-name", t.secondName],
    ["third-name", t.thirdName],
  ] as const) {
    const e = $(id);
    if (e.textContent !== text) e.textContent = text;
  }
  const own = m.a > 0 && m.stop < 4 ? heatColour(m.kelvin) : (colours[m.stop] ?? DAWN);
  const next = css(own);
  if (next !== light) {
    light = next;
    document.documentElement.style.setProperty("--light", light);
  }
  if (m.stop === shown) return;
  heading = shown < 0 || way(shown / journey.length, m.stop / journey.length) >= 0 ? 1 : -1;
  const opening = shown < 0;
  shown = m.stop;
  const s = journey[shown];
  if (s === undefined) return;
  // The title passes as in a film, then leaves the scene to itself.
  const title = $("title");
  title.classList.remove("on");
  clearTimeout(passing);
  passing = setTimeout(
    () => {
      title.textContent = s.name;
      title.classList.add("on");
      passing = setTimeout(() => {
        title.classList.remove("on");
      }, 2600);
    },
    opening ? 0 : 350,
  );
  $("name").textContent = s.short === "Vous" ? "Vous, au milieu" : s.short;
  $("said").textContent = s.name;
  $("text").textContent = s.text;
  $("why").textContent = s.why;
  $("standing").textContent = s.standing;
  $("standing").dataset.kind = s.standing;
  bar.setAttribute("aria-valuetext", s.name);
  tie = shown >= 9 ? placeOf(matching(s.size)) : null;
  slide(shown);
}

// --- The hands --------------------------------------------------------------

function read(on: boolean): void {
  reading = on;
  $("sheet").hidden = !on;
  $("label").setAttribute("aria-expanded", String(on));
  if (on) {
    play(false);
    $("title").classList.remove("on");
    clearTimeout(passing);
  }
}
$("label").addEventListener("click", () => {
  read(!reading);
});
$("fold").addEventListener("click", () => {
  read(false);
  $("label").focus();
});

function play(on: boolean): void {
  playing = on;
  $("play").setAttribute("aria-label", on ? "Pause" : "Lecture");
  $("play").dataset.on = String(on);
}
$("play").addEventListener("click", () => {
  play(!playing);
});
$("cone").addEventListener("click", () => {
  kept = !kept;
  $("cone").setAttribute("aria-pressed", String(kept));
});
bar.addEventListener("input", () => {
  play(false);
  at = around(Number(bar.value));
  ring.stop();
});
function jump(by: number): void {
  play(false);
  const i = momentAt(at).stop + by;
  const s = journey[(i + journey.length) % journey.length];
  if (s !== undefined) go((s.from + s.to) / 2);
}
addEventListener("keydown", (e) => {
  if (($("race") as HTMLDialogElement).open || e.target instanceof HTMLButtonElement) return;
  if (e.key === "Escape") read(false);
  else if (e.key === " ") play(!playing);
  else if (e.key === "ArrowRight" && e.target !== bar) jump(1);
  else if (e.key === "ArrowLeft" && e.target !== bar) jump(-1);
  else return;
  e.preventDefault();
});

// Turned by one finger or the mouse, brought closer by two or the wheel.
const fingers = new Map<number, [number, number]>();
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
});
for (const name of ["pointerup", "pointercancel"] as const)
  canvas.addEventListener(name, (e) => fingers.delete(e.pointerId));
const closer = (by: number): void => {
  zoom = Math.max(0.6, Math.min(5, zoom * by));
};
canvas.addEventListener("pointermove", (e) => {
  const last = fingers.get(e.pointerId);
  if (last === undefined) return;
  const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
  if (other === undefined) {
    spin = (e.clientX - last[0]) * 0.005;
    yaw += spin;
    pitch = Math.max(-1.4, Math.min(1.4, pitch + (e.clientY - last[1]) * 0.005));
  } else {
    const apart = (p: [number, number]): number => Math.hypot(p[0] - other[0], p[1] - other[1]);
    closer(apart([e.clientX, e.clientY]) / Math.max(1, apart(last)));
  }
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
});
canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    closer(Math.exp(-e.deltaY * 0.0012));
  },
  { passive: false },
);

// --- Peras beside JavaScript ------------------------------------------------

const ROUNDS = 15;
const box = $("race") as HTMLDialogElement;
$("measure").addEventListener("click", () => {
  play(false);
  box.showModal();
});
$("close").addEventListener("click", () => {
  box.close();
});
$("run").addEventListener("click", () => {
  const button = $("run") as HTMLButtonElement;
  button.disabled = true;
  raced = (ms) => {
    const most = Math.max(ms.peras, ms.plain);
    for (const name of ["peras", "plain"] as const) {
      $(`${name}-bar`).style.width = `${String((ms[name] / most) * 100)}%`;
      $(`${name}-ms`).textContent =
        `${ms[name].toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ms`;
    }
    const ratio = ms.plain / ms.peras;
    const by = Math.max(ratio, 1 / ratio).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
    $("verdict").textContent =
      `Sur cet appareil, Peras est ${by} fois plus ${ratio >= 1 ? "rapide" : "lent"}.`;
    button.disabled = false;
    button.textContent = "Mesurer de nouveau";
  };
  ask({ kind: "race", rounds: ROUNDS });
});

// --- The frames -------------------------------------------------------------

let last = performance.now();
let quality = Math.min(devicePixelRatio, 2);
let slow = 1 / 60;
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  // A screen too large for the graphics processor is drawn a little coarser.
  slow = mix(slow, dt, 0.04);
  if (ready && !box.open && slow > 1 / 30 && quality > 0.75) {
    quality = Math.max(0.75, quality * 0.88);
    slow = 1 / 60;
  }
  const w = Math.round(innerWidth * quality);
  const h = Math.round(innerHeight * quality);
  if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
  if (!calm) clockTime += dt;
  if (fingers.size === 0) {
    yaw += spin;
    spin *= Math.exp(-dt * 4);
  }
  const push = ring.step(dt);
  if (push !== 0) go(at + push);
  if (playing && ready) go(at + dt / 170);
  // The eye follows the ring, never jumps: a far place is reached in a second.
  const left = way(eye, at);
  eye = around(eye + left * (1 - Math.exp(-dt * (playing ? 12 : 5.5))));
  // The cone opens while the ring is held or travels far, and shuts on
  // the moment chosen: one goes into it.
  const wide = (ring.held && !box.open) || Math.abs(left) > 0.06 || kept ? 1 : 0;
  cone += (wide - cone) * (1 - Math.exp(-dt * (wide === 1 ? 5 : 3)));
  if (cone < 0.001) cone = 0;
  room = mix(reading ? 1 : 0, room, Math.exp(-dt * 5));
  far = mix(2.6, 1, smooth(0, 1, cone));
  const m = momentAt(eye);
  say(m);
  sky.draw(paint(m, unrolled(eye)));
  ring.draw(eye, light, tie, cone);
  requestAnimationFrame(frame);
}
play(playing);
{
  const s = journey.find((x) => `#${x.id}` === location.hash);
  if (s !== undefined) {
    go((s.from + s.to) / 2);
    eye = at;
  }
}
requestAnimationFrame(frame);
