import { START, SIDE, glow, universe, vibrating, type Fields } from "./cosmos.ts";
import { race } from "./race.ts";
import { scene, type Look } from "./scene.ts";
import { ageText, chapters, heatText, momentAt, widthText, type Moment } from "./story.ts";
import { growth } from "./universe.peras";

const $ = (id: string): HTMLElement => {
  const found = document.getElementById(id);
  if (found === null) throw new Error(id);
  return found;
};
const canvas = $("sky") as HTMLCanvasElement;
const bar = $("time") as HTMLInputElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

const LOOPS = 90;
const LOOP_POINTS = 420;
const sky = scene(canvas, LOOP_POINTS);
const vibrate = vibrating(LOOPS, LOOP_POINTS);

// The states of the universe: the first is the mesh itself, the ripples not
// grown yet, then those gravity gives.
const states: number[] = [0];
let cluster: [number, number, number] = [0.5, 0.5, 0.5];
let fields: Fields | null = null;
{
  const n = 64;
  const data = new Uint16Array(4 * n * n * n);
  for (let i = 0; i < n * n * n; i++) {
    data[4 * i] = ((i % n) * 65536) / n;
    data[4 * i + 1] = ((Math.floor(i / n) % n) * 65536) / n;
    data[4 * i + 2] = (Math.floor(i / n / n) * 65536) / n;
    data[4 * i + 3] = 16384;
  }
  sky.add({ a: 0, data });
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The temperature's colour, softened while the eye could not bear it. */
function heat(m: Moment): [number, number, number] {
  return glow(Math.max(900, Math.min(40000, m.kelvin)));
}

let [yaw, pitch, zoom] = [0.6, 0.28, 1];
let [drift, spin] = [0, 0];

function lookAt(m: Moment): Look {
  const t = m.inside;
  // Where the moment is among the states kept.
  let [from, to, mixing] = [0, 0, 0];
  if (states.length > 1) {
    if (m.a <= START) [from, to, mixing] = [0, 1, m.a > 0 ? growth(m.a) / growth(START) : 0];
    else {
      to = states.findIndex((a) => a >= m.a - 1e-9);
      if (to < 0) to = states.length - 1;
      from = Math.max(1, to - 1);
      const [a0, a1] = [states[from] ?? 0, states[to] ?? 1];
      mixing = a1 > a0 ? Math.min(1, (m.a - a0) / (a1 - a0)) : 0;
    }
  }
  const look: Look = {
    from,
    to,
    mixing,
    target: cluster,
    yaw: yaw + drift,
    pitch,
    away: 0.62 / zoom,
    size: 0.0011,
    reach: 0.5,
    lit: 0,
    gas: 0,
    heat: [1, 1, 1],
    contrast: 1,
    lattice: 1 - smooth(START, 0.45, m.a),
    stretch: 1,
    veil: [0, 0, 0],
    exposure: 1,
    strings: 0,
    grown: 1,
  };
  switch (m.chapter) {
    case 0:
      look.strings = smooth(0, 0.12, t);
      look.grown = mix(1.9, 1, smooth(0, 0.8, t)) * mix(1, 0.12, smooth(0.78, 1, t));
      look.strings *= 1 - smooth(0.93, 1, t);
      break;
    case 1: {
      // From less than an atom to more than a galaxy: an exponential.
      look.stretch = 0.004 ** (1 - smooth(0, 0.72, t));
      look.heat = [0.62, 0.8, 1];
      look.contrast = 4.6;
      look.gas = 0.42;
      look.strings = 1 - smooth(0, 0.18, t);
      look.grown = 0.12 * (1 - smooth(0, 0.2, t));
      const flash = smooth(0.82, 1, t);
      look.veil = [2.1 * flash, 2.4 * flash, 3.4 * flash];
      break;
    }
    case 2: {
      const hot = heat(m);
      const thick = mix(3.4, 0.9, smooth(0.2, 1, t));
      look.heat = hot;
      look.gas = 0.55;
      look.contrast = mix(0.8, 1.6, t);
      look.veil = [hot[0] * thick, hot[1] * thick, hot[2] * thick];
      break;
    }
    case 3: {
      const hot = heat(m);
      const thick = 0.9 * (1 - smooth(0, 0.55, t));
      look.heat = hot;
      look.gas = mix(0.55, 0.42, t);
      look.contrast = mix(1.6, 4.6, smooth(0.1, 0.7, t));
      look.veil = [hot[0] * thick, hot[1] * thick, hot[2] * thick];
      break;
    }
    case 4:
      look.heat = heat(m);
      look.gas = 0.42 * (1 - smooth(0, 0.55, t));
      look.contrast = 4.6;
      look.lit = 1.9 * smooth(0.3, 1, t);
      break;
    case 5:
      look.lit = mix(1.9, 1, smooth(0.1, 0.65, t));
      break;
    default:
      look.lit = 1;
      look.away = mix(0.62, 0.17, smooth(0, 0.85, t)) / zoom;
      look.exposure = mix(1, 0.34, smooth(0, 0.85, t));
  }
  return look;
}

// --- The timeline -----------------------------------------------------------

let at = 0;
let playing = !calm;
let shown = -1;
$("ticks").replaceChildren(
  ...chapters.map((c, i) => {
    const b = document.createElement("button");
    const from = chapters[i - 1]?.end ?? 0;
    b.type = "button";
    b.style.left = `${String(from * 100)}%`;
    b.style.width = `${String((c.end - from) * 100)}%`;
    b.setAttribute("aria-label", `Aller à : ${c.name}`);
    b.addEventListener("click", () => {
      go(from + (c.end - from) * 0.02);
    });
    return b;
  }),
);
function go(s: number): void {
  at = Math.max(0, Math.min(1, s));
  bar.value = String(at);
}
function play(on: boolean): void {
  if (on && at >= 1) go(0);
  playing = on;
  $("play").setAttribute("aria-label", on ? "Pause" : "Lecture");
  $("play").dataset.on = String(on);
}
$("play").addEventListener("click", () => {
  play(!playing);
});
bar.addEventListener("input", () => {
  play(false);
  at = Number(bar.value);
});
$("next").addEventListener("click", () => {
  const { chapter } = momentAt(at);
  go((chapters[chapter]?.end ?? 1) + 0.004);
});
$("previous").addEventListener("click", () => {
  const { chapter, inside } = momentAt(at);
  go((chapters[chapter - (inside < 0.12 ? 2 : 1)]?.end ?? -0.004) + 0.004);
});
addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLButtonElement || ($("race") as HTMLDialogElement).open) return;
  if (e.key === " ") play(!playing);
  else if (e.key === "ArrowRight" && e.target !== bar) go(at + 0.005);
  else if (e.key === "ArrowLeft" && e.target !== bar) go(at - 0.005);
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
const closer = (by: number): void => {
  zoom = Math.max(0.6, Math.min(5, zoom * by));
};
canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    closer(Math.exp(-e.deltaY * 0.0012));
  },
  { passive: false },
);

function tell(m: Moment): void {
  $("age").textContent = m.chapter === 0 ? "avant 10⁻³⁶ seconde" : ageText(m.seconds);
  $("heat").textContent = heatText(m);
  const [r, g, b] = m.chapter < 2 ? [0.62, 0.8, 1] : m.kelvin > 900 ? heat(m) : [1, 0.86, 0.7];
  const byte = (c: number): string => String(Math.round(255 * Math.max(0.12, c) ** (1 / 2.2)));
  document.documentElement.style.setProperty("--light", `rgb(${byte(r)} ${byte(g)} ${byte(b)})`);
  bar.setAttribute("aria-valuetext", ageText(m.seconds));
  if (m.chapter === shown) return;
  shown = m.chapter;
  const c = chapters[shown];
  if (c === undefined) return;
  $("name").textContent = c.name;
  $("text").textContent = c.text;
  $("why").textContent = c.why;
  $("standing").textContent = c.standing;
  $("standing").dataset.kind = c.standing;
  for (const [i, tick] of [...$("ticks").children].entries())
    tick.toggleAttribute("aria-current", i === shown);
}

// --- Peras beside JavaScript ------------------------------------------------

$("measure").addEventListener("click", () => {
  play(false);
  ($("race") as HTMLDialogElement).showModal();
});
$("close").addEventListener("click", () => {
  ($("race") as HTMLDialogElement).close();
});
$("run").addEventListener("click", () => {
  const f = fields;
  if (f === null) return;
  const button = $("run") as HTMLButtonElement;
  button.disabled = true;
  const rounds = 15;
  race(f, rounds, (done) => {
    $("verdict").textContent = `Tour ${String(done)} sur ${String(rounds)}…`;
  })
    .then((ms) => {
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
    })
    .catch(() => {
      $("verdict").textContent = "La mesure a échoué : les deux calculs ne concordent pas.";
    })
    .finally(() => {
      button.disabled = false;
      button.textContent = "Mesurer de nouveau";
    });
});

// --- The computation, then the frames ---------------------------------------

const work = universe(20261224);
const took = { ms: 0 };
function compute(): void {
  const from = performance.now();
  const next = work.next();
  took.ms += performance.now() - from;
  if (next.done !== true) {
    states.push(next.value.a);
    sky.add(next.value);
    return;
  }
  sky.ripples(next.value.ripples);
  cluster = next.value.cluster;
  fields = next.value.fields;
  ($("measure") as HTMLButtonElement).disabled = false;
  $("computed").textContent =
    `262 144 masses, 13,7 milliards d’années calculées ici en ${(took.ms / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s`;
}

let last = performance.now();
let clock = 0;
let quality = Math.min(devicePixelRatio, 2);
let slow = 0;
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  // A screen too large for the graphics processor is drawn a little coarser.
  slow = mix(slow, dt, 0.05);
  if (fields !== null && slow > 1 / 26 && quality > 0.8) {
    quality = Math.max(0.8, quality * 0.85);
    slow = 0;
  }
  const w = Math.round(innerWidth * quality);
  const h = Math.round(innerHeight * quality);
  if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
  if (fields === null) compute();
  if (!calm) {
    clock += dt;
    drift += dt * 0.035;
  }
  if (fingers.size === 0) {
    yaw += spin;
    spin *= 0.94;
  }
  // The universe is not reached before it is computed.
  if (playing) go(Math.min(at + dt / 80, fields === null ? 0.095 : 1));
  if (at >= 1 && playing) play(false);
  const m = momentAt(at);
  tell(m);
  const look = lookAt(m);
  $("width").textContent = widthText(m, (SIDE * look.away) / 0.62);
  sky.draw(look, look.strings > 0 ? vibrate(clock * 0.9) : null);
  requestAnimationFrame(frame);
}
play(playing);
if (location.hash !== "") {
  const i = chapters.findIndex((c) => `#${c.id}` === location.hash);
  if (i > 0) go((chapters[i - 1]?.end ?? 0) + 0.02);
}
requestAnimationFrame(frame);
