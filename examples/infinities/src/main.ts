import { care, levels } from "./care.ts";
import * as clock from "./clock.peras";
import { apart, COUNT } from "./cosmos.ts";
import type { News, Order } from "./forge.ts";
import Forge from "./forge.ts?worker&inline";
import { guided, needed } from "./guide.ts";
import { hand } from "./hand.ts";
import {
  ageText,
  matching,
  momentAt,
  placeOf,
  stops,
  told,
  word,
  type Moment,
} from "./journey.apeiron";
import { french, locale, tr } from "./lang.ts";
import { glow } from "./light.ts";
import { names } from "./names.ts";
import { wideAt } from "./path.apeiron";
import { pictures } from "./pictures.ts";
import {
  LAYERS,
  MARKS,
  OPEN,
  SMALL,
  scene,
  type Picture,
  type Shape,
  type Thing,
} from "./scene.ts";
import { solids } from "./solid.ts";
import {
  back,
  curve,
  mix,
  scaled,
  smooth,
  spun,
  times,
  turned,
  type Mat3,
  type Vec3,
} from "./space.ts";
import { BREATH, DAWN as FIRST, GROAN, SHOCK, STAR, sound } from "./sound.ts";
import type { Wish } from "./tide.ts";
import Tide from "./tide.ts?worker&inline";
import type { Delivery, Plan, Works } from "./yard.ts";
import Yard from "./yard.ts?worker&inline";
import { MEETING, NEAREST, PARTS, PHOTOS, SWAY, things, today } from "./today.ts";
import { wheel } from "./wheel.ts";

declare global {
  interface Window {
    /** Shows, on the page that opens, whether sound is wished for. */
    wished(on: boolean): void;
  }
}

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
/** A phone carries the 262,144 masses of the universe; a computer, four
 * points for each. */
const TOTAL = matchMedia("(pointer: coarse)").matches || innerWidth < 700 ? COUNT : 4 * COUNT;
const LOOP = 420;
/** The side of the sheet of fluid, in cells: a finger covers five of them. */
const CELLS = TOTAL > COUNT ? 256 : 128;

const journey = stops(french);
const sky = scene(canvas, TOTAL, LOOP);
const photos = pictures(sky.gl, TOTAL > COUNT ? 4096 : 2048);
const solid = solids(sky.gl, photos);
const loops = clock.__perasHeap.array("f32", 3 * 90 * LOOP);
const label = names($("names"));

// --- Curves -----------------------------------------------------------------

/** The ring's place unrolled: the foot, -0.05 to 0.95. */
const unrolled = (at: number): number => (at >= 0.95 ? at - 1 : at);
/** The first stops were drawn on a wider ring: their curves keep its places. */
const was = (place: number): number => {
  // Between the web and the cluster its clock waits: a quasar is gone into.
  const now = [-0.05, 0.02, 0.043, 0.068, 0.1, 0.122, 0.165, 0.24, 0.28, 0.32];
  const then = [-0.05, 0.045, 0.11, 0.175, 0.24, 0.295, 0.3282, 0.3282, 0.445, 0.485];
  let i = 1;
  while (i < now.length - 1 && place > (now[i] ?? 1)) i++;
  const [a, b] = [now[i - 1] ?? 0, now[i] ?? 1];
  return mix(then[i - 1] ?? 0, then[i] ?? 1, (place - a) / (b - a));
};

// The universe along the ring.
const swell = curve([0.058, Math.log(0.07)], [0.1, 0]);
const gasOf = curve([0.03, 0.1], [0.058, 0.4], [0.11, 0.5], [0.175, 0.5], [0.22, 0.42], [0.272, 0]);
const contrastOf = curve([0.05, 4.8], [0.1, 4], [0.122, 2.6], [0.175, 2.8], [0.212, 4.8]);
const veilOf = curve([0.086, 0], [0.114, 0.55], [0.15, 0.4], [0.176, 0.34], [0.2, 0]);
const litOf = curve([0.238, 0], [0.29, 1.7], [0.345, 1.25], [0.398, 1], [0.43, 0.26]);
const nearOf = curve([0.4, 0.62], [0.436, 0.2]);
const diveOf = curve(
  [0.408, 0],
  [0.436, Math.log(3.4)],
  [0.448, Math.log(4)],
  [0.48, Math.log(16)],
);
/** The dive into the crossing where a quasar shines, and the way back out. */
const into = curve([0.148, 0], [0.18, Math.log(11)]);
const outOf = curve([0.226, Math.log(11)], [0.256, 0]);
const plunge = (place: number): number => (place < 0.202 ? into(place) : outOf(place));
const lightOf = curve([0.4, 1], [0.436, 0.5], [0.47, 1]);
/** The first light is the lifting of a fog. */
const fogOf = curve([0.1, 0], [0.12, 6], [0.182, 6], [0.214, 0]);
const stringsOf = curve([-0.075, 0], [-0.035, 1], [0.028, 1], [0.05, 0]);
const loopsOf = curve([-0.08, 0.35], [-0.022, 1], [0.022, 1], [0.052, 0.03]);

const heatColour = (kelvin: number): Vec3 => glow(Math.max(900, Math.min(40000, kelvin)));
const DAWN: Vec3 = [0.62, 0.8, 1];

function layerOf(a: number): number {
  if (a <= 0) return 0;
  if (a <= START) return clock.growth(a) / clock.growth(START);
  return Math.min(LAYERS - 1.001, 1 + (a - START) / BETWEEN);
}

// --- The state --------------------------------------------------------------

/** Where the ring is asked to be, and where the eye is on its way to it. */
let [at, eye] = [0, 0];
let playing = !calm;
let ready = false;
let cluster: Vec3 = [0.5, 0.5, 0.5];
/** Another universe asked about at the cosmic web: whether its panel is open,
 * the run the page waits for, the last state of it that came, and how long its
 * history has played again, or -1. */
let wondering = false;
let run = 0;
let reached = 0;
/** For each layer of the universe drawn, how much its points are still in the
 * rows they started in, 0 to 1: told of another content only, whose matter may
 * never leave them (finding M098). */
const rows = new Float32Array(LAYERS);
let replay = -1;
/** Whether the states hold another universe than ours. */
let changed = false;
/** The matter in dense places in ours, told by the first computation. */
let gatheredOurs = NaN;
let [yaw, pitch, zoom] = [0.6, 0.2, 1];
/** What the hand adds to a view that has a way of its own. */
let [leanX, leanY] = [0, 0];
// Not at 0: where nothing may move, a collision is still seen halfway.
let [clockTime, spin] = [2.9, 0];
/** How open the light cone is, and whether it is kept open. */
let cone = 0;
let kept = false;
let far = 1;
/** What the graphics card is seen to carry. */
const drawn = levels(TOTAL, devicePixelRatio);
const carried = care(drawn.length);
let level = drawn[0] ?? { grains: 1, part: 1, fine: 1 };
/** Grains a point is drawn as: more as one comes close, or matter would be
 * seen to be made of so few. */
const FEW = TOTAL > COUNT ? 1 : 2;
const grainsAt = (near: number): number => FEW + (8 - FEW) * smooth(1.1, 3.4, near);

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
  const m = momentAt(Math.min(place, 0.2799));
  const then = was(Math.min(place, 0.3));
  past[i] = layerOf(m.a);
  shining[i] = 1.5 * smooth(0.235, 0.3, then);
  const c = m.a > 0 ? heatColour(m.kelvin) : DAWN;
  const power = gasOf(then) * 1.15 + 0.7 * smooth(0.215, 0.17, then) * smooth(0.02, 0.1, then);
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
const asked = new Set<string>();
const built = new Set<string>();
let starred = false;
let heading = 1;
/** Keeps what is seen, what was before it and the two that come after: their
 * shapes, their photographs, their machines. */
function slide(stop: number): void {
  const wanted = new Set<string>();
  for (const step of [0, heading, -heading, 2 * heading])
    wanted.add(journey[(stop + step + journey.length) % journey.length]?.id ?? "");
  for (const id of [...asked])
    if (!wanted.has(id)) {
      asked.delete(id);
      sky.forget(id);
    }
  for (const id of wanted) {
    if (id in things && !asked.has(id)) {
      asked.add(id);
      if (id in DRAWN || id === "humain") portrait(id);
      else ask({ kind: "form", id, count: TOTAL });
    }
    for (const part of PARTS[id] ?? []) raise(part);
  }
  if (wanted.has("trounoir") && !built.has("tear")) {
    built.add("tear");
    ask({ kind: "tear" });
  }
  const pictured = [...wanted].flatMap((id) => PHOTOS[id] ?? []);
  photos.want(pictured);
  solid.shore.want(pictured.some((name) => name.startsWith("shore/")));
  if (!starred && pictured.includes("sky")) {
    starred = true;
    fetch(new URL("./stars.json", document.baseURI))
      .then((answer) => answer.json())
      .then((text: string) => {
        solid.stars(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)));
      })
      .catch(() => {
        starred = false;
      });
  }
}
/** The people of the collider, asked for once: with none it is empty, and
 * still there. */
let crowd: Promise<Uint8Array<ArrayBuffer>> | null = null;
const people = async (): Promise<Uint8Array<ArrayBuffer>> => {
  const answer = await fetch(new URL("./people.json", document.baseURI));
  if (!answer.ok) throw new Error(String(answer.status));
  const packed = Uint8Array.from(atob((await answer.json()) as string), (c) => c.charCodeAt(0));
  const plain = new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(plain).arrayBuffer());
};
/** What of a photograph a computation reads, four numbers a point. */
async function pixels(name: string, wide: number, high: number): Promise<Uint8Array<ArrayBuffer>> {
  const answer = await fetch(new URL(`./${name}.webp`, document.baseURI));
  if (!answer.ok) throw new Error(String(answer.status));
  const image = await createImageBitmap(await answer.blob(), {
    resizeWidth: wide,
    resizeHeight: high,
    resizeQuality: "high",
  });
  const paper = document.createElement("canvas");
  [paper.width, paper.height] = [wide, high];
  const pen = paper.getContext("2d", { willReadFrequently: true });
  if (pen === null) throw new Error("2d");
  pen.drawImage(image, 0, 0);
  image.close();
  return new Uint8Array(pen.getImageData(0, 0, wide, high).data.buffer);
}
/** Has a part of the collider built, in a worker of its own. */
function raise(part: Plan): void {
  if (built.has(part)) return;
  built.add(part);
  const yard = new Yard();
  yard.addEventListener("message", (e: MessageEvent<Delivery>) => {
    const told = e.data;
    if (told.kind === "solid") solid.machine.built(told);
    else if (told.kind === "grain") solid.machine.grain(told.data, told.side);
    else if (told.kind === "land") solid.land(told.corners, told.faces);
    else dispatchEvent(new ErrorEvent("error", { message: told.why }));
  });
  const send = (given: Uint8Array<ArrayBuffer>): void => {
    yard.postMessage({ plan: part, given } satisfies Works);
  };
  if (part === "land") {
    // With no heights the country stays as the satellite has it, flat there.
    pixels("cern-shape", 1024, 1280).then(send, () => {
      yard.terminate();
    });
    return;
  }
  crowd ??= people().catch(() => new Uint8Array(32));
  void crowd.then(send);
}
/** Shapes whose points are born in a photograph, and how much of it is read:
 * the map of the first light, the jets of a quasar, the Milky Way. */
const DRAWN: Record<string, readonly [string, number, number]> = {
  lumiere: ["planck-shape", 1024, 512],
  quasar: ["hercules", 320, 512],
  galaxie: ["milkyway", 512, 512],
};
/** Without its photograph, such a shape is drawn from laws alone. */
function portrait(id: string): void {
  // The person is drawn on the mesh of the people of the detector, whole and,
  // for the cone, small.
  if (id === "humain") {
    crowd ??= people().catch(() => new Uint8Array(32));
    void crowd.then((given) => {
      for (const count of [TOTAL, SMALL])
        ask({ kind: "portrait", id, count, picture: given, wide: 0, high: 0 });
    });
    return;
  }
  const [name, wide, high] = DRAWN[id] ?? ["", 1, 1];
  pixels(name, wide, high)
    .then((picture) => {
      ask({ kind: "portrait", id, count: TOTAL, picture, wide, high });
    })
    .catch(() => {
      ask({ kind: "form", id, count: TOTAL });
    });
}
function progress(part: number, words: string): void {
  $("done").style.strokeDasharray = `${String(part)} 100`;
  $("percent").textContent = `${String(part)} %`;
  $("doing").textContent = words;
}
forge.addEventListener("error", (e) => {
  dispatchEvent(
    new ErrorEvent("error", {
      message: e.message || tr("the computation could not start", "le calcul n’a pas pu démarrer"),
    }),
  );
});
/** The last state of the universe, kept until its galaxies are placed. */
let latest: Uint16Array | null = null;
/** Where the galaxies are: on the densest matter around the cluster. Five
 * numbers each: its place from the middle, its size, its picture. */
function settled(state: Uint16Array, [cx, cy, cz]: Vec3): Float32Array {
  const out: number[] = [];
  const near = (v: number): number => v - Math.round(v);
  for (let i = 0; i < COUNT && out.length < 5 * 420; i++) {
    const [x, y, z] = [cx, cy, cz].map((c, k) => near((state[4 * i + k] ?? 0) / 65536 - c)) as Vec3;
    const far = Math.hypot(x, y, z);
    if (far > 0.17) continue;
    const dense = 2 ** (((state[4 * i + 3] ?? 0) - 16384) / 4096);
    // One mass of the simulation is worth a galaxy, but in the crowd.
    const luck = (Math.imul(i, 2654435761) >>> 0) / 2 ** 32;
    if (dense < 18 || luck > (far < 0.03 ? 0.05 : 0.1)) continue;
    const other = (Math.imul(i, 1597334677) >>> 0) / 2 ** 32;
    // Old round ones where it is crowded, spirals away from there.
    const round = other < (far < 0.02 ? 0.75 : 0.18);
    const kinds = round ? [7, 8, 9] : [0, 1, 2, 3, 4, 5, 6, 10, 11];
    const kind = kinds[Math.floor(luck * 9973) % kinds.length] ?? 0;
    out.push(x, y, z, (round ? 0.0036 : 0.003) * (0.6 + 0.9 * other), kind);
  }
  // The giant at the middle, made of those it has eaten.
  out.push(0, 0, 0, 0.0095, 8);
  return Float32Array.from(out);
}
let raced: ((ms: { peras: number; plain: number }) => void) | null = null;
forge.addEventListener("message", (e: MessageEvent<News>) => {
  const news = e.data;
  switch (news.kind) {
    case "state":
      // Another universe's states take the place of ours, while it is wanted.
      if (news.run !== undefined) {
        if (news.run !== run) break;
        rows[news.index] = changed ? 1 - smooth(0.25, 2.7, apart(news.data)) : 0;
        sky.state(news.index, news.data);
        reached = news.index;
        computing(`${String(Math.round((100 * reached) / (LAYERS - 1)))} %`);
        break;
      }
      sky.state(news.index, news.data);
      if (news.index === LAYERS - 1) latest = news.data;
      if (news.index > 0)
        progress(
          Math.round(news.a * 100),
          `${tr("Gravity on 262,144 masses", "Gravité de 262 144 masses")}${tr(": ", " : ")}${told(momentAt(placeOf(clock.age(news.a) * 3.15576e16)), SIDE, 1, french).first}`,
        );
      break;
    case "ready":
      cluster = news.cluster;
      gatheredOurs = news.gathered;
      ready = true;
      if (latest !== null) solid.settle(settled(latest, cluster));
      latest = null;
      $("wait").style.opacity = "0";
      setTimeout(() => {
        $("wait").hidden = true;
      }, 700);
      $("computed").textContent =
        tr(
          "262,144 masses, 13.7 billion years computed here in ",
          "262 144 masses, 13,7 milliards d’années calculées ici en ",
        ) + `${(news.ms / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} s`;
      ($("measure") as HTMLButtonElement).disabled = false;
      // Offered long enough to be seen, then the scene has its place again.
      $("listen").hidden = heard.on;
      setTimeout(() => {
        $("listen").hidden = true;
      }, 25_000);
      break;
    case "made":
      if (news.run === run) made(news.gathered, news.ms);
      break;
    case "form":
      if (news.small || asked.has(news.id)) sky.form(news.id, news.data, news.small);
      break;
    case "bend":
      solid.bent(news.data, news.wide);
      break;
    case "tear":
      sky.fall(news.data, news.wide, news.high);
      passes(news);
      break;
    case "round":
      $("verdict").textContent =
        `${tr("Round", "Tour")} ${String(news.done)} ${tr("of", "sur")} ${String(ROUNDS)}…`;
      break;
    case "race":
      raced?.(news);
      break;
    default:
      dispatchEvent(new ErrorEvent("error", { message: news.why }));
  }
});

// --- The things of today ----------------------------------------------------

const { now: seenNow, passes } = today(
  solid,
  Object.fromEntries(journey.map((s) => [s.id, [s.from, s.to] as const])),
);
ask({ kind: "bend" });
ask({ kind: "start", seed: 20261224 });
for (const id of Object.keys(things)) ask({ kind: "form", id, count: SMALL });

// --- The hand on matter -----------------------------------------------------

const touch = hand(
  canvas,
  (x, y) => {
    spin = x;
    yaw += x;
    pitch = Math.max(-1.4, Math.min(1.4, pitch + y));
    leanX += x;
    leanY = Math.max(-1.2, Math.min(1.2, leanY + y));
  },
  (by) => {
    zoom = Math.max(0.6, Math.min(5, zoom * by));
  },
);
const tide = new Tide();
/** The fluid answers a picture or two later: one wish at a time. */
let [answered, owed] = [true, 0];
let used: Float32Array | null = null;
tide.addEventListener("message", (e: MessageEvent<Float32Array>) => {
  sky.tide(e.data, CELLS);
  [used, answered] = [e.data, true];
});
/** Seconds since matter was last touched. */
let stillFor = Infinity;
/** How much what is drawn whole is a gas under a finger, not something firm. */
const LOOSE: Record<string, number> = {
  lumiere: 1,
  quasar: 1,
  trounoir: 1,
  amas: 1,
  galaxie: 1,
};
/** Lets the fluid flow `dt` seconds. */
function flowed(dt: number, forget: boolean): void {
  owed = Math.min(owed + 60 * dt, 4);
  if (!answered || owed < 1) return;
  const steps = Math.floor(owed);
  const wish: Wish = { cells: CELLS, finger: touch.sheet(CELLS), forget, steps, used };
  [owed, answered] = [owed - steps, false];
  tide.postMessage(wish, used === null ? [] : [used.buffer]);
  used = null;
}
/** The view of the last picture: matter is late when a hand turns it. */
let facing: Mat3 | null = null;

// --- The picture ------------------------------------------------------------

const last_ = journey.length - 1;
/** How far on each side of a limit the change goes: a third of a stop. */
const lead = (i: number): number => {
  const s = journey[i];
  return s === undefined ? 0 : 0.33 * (s.to - s.from);
};
/** The stops the matter is between, and how far from one to the other. */
function change(stop: number, place: number): { from: number; to: number; done: number } {
  const s = journey[stop];
  if (s === undefined) return { from: 0, to: 0, done: 0 };
  const next = stop === last_ ? 0 : stop + 1;
  const before = stop === 0 ? last_ : stop - 1;
  if (place > s.to - lead(stop))
    return {
      from: stop,
      to: next,
      done: (place - s.to + lead(stop)) / (lead(stop) + lead(next)),
    };
  if (place < s.from + lead(stop))
    return {
      from: before,
      to: stop,
      done: (place - s.from + lead(before)) / (lead(before) + lead(stop)),
    };
  return { from: stop, to: stop, done: 0 };
}
const named = (id: string): number => journey.findIndex((s) => s.id === id);
/** Stops that are the universe itself, one state after another. */
const UNIVERSE = new Set(["inflation", "plasma", "sombres", "toile", "amas"].map(named));
const universal = (stop: number): boolean => UNIVERSE.has(stop);
const [CLUSTER, OURS] = [named("amas"), named("galaxie")];

/** The scene moves aside for the words: right on a wide screen, up on a phone. */
const asideNow = (): [number, number] =>
  innerHeight > innerWidth ? [0, mix(0.2, 0.5, room)] : [0.3 * room, 0.2];

/** The star the hole tears, and the protons that meet, as the last picture had
 * them. */
let [torn, meeting] = [{ gone: 0, fed: 0 }, 0];
function paint(m: Moment, place: number, dt: number): Picture {
  const open = smooth(0, 1, cone);
  const portrait = innerHeight > innerWidth;
  const aside = asideNow();
  const sway = clockTime * SWAY;
  const view = turned(-pitch, -(yaw + sway), 0);
  const most = (v: number): number => Math.max(-6, Math.min(6, v));
  const swing: Vec3 =
    facing === null || dt <= 0 ? [0, 0, 0] : (spun(facing, view).map((v) => most(v / dt)) as Vec3);
  facing = view;
  // The universe, held at its first and its last moment for the changes.
  const within = momentAt(Math.max(0.0201, Math.min(0.2799, place)));
  const then = was(place);
  const heat: Vec3 = within.a > 0 ? heatColour(within.kelvin) : DAWN;
  const dawn = smooth(0.1, 0.122, then);
  const colour = heat.map((v, i) => mix(DAWN[i] ?? 1, v, dawn)) as Vec3;
  // Another universe: its history as it is computed, or as it plays again,
  // then its last state.
  const other = replay >= 0 ? 1 + (replay / REPLAY) * (LAYERS - 2) : reached || LAYERS - 1;
  const layer = wondering ? Math.min(LAYERS - 1.001, other) : layerOf(within.a);
  const aShown = wondering ? START + (layer - 1) * BETWEEN : within.a;
  const under = Math.floor(layer);
  const inRows = mix(rows[under] ?? 0, rows[under + 1] ?? 0, layer - under);
  const web: Picture["web"] = {
    layer,
    target: cluster,
    reach: 0.5,
    lit: litOf(then),
    gas: gasOf(then) * Math.exp(swell(then) * 1.1) * (1 + 1.6 * fogOf(then)),
    fog: fogOf(then),
    heat: colour,
    contrast: contrastOf(then),
    lattice: Math.max(1 - smooth(START, 0.45, aShown), inRows),
    cold: 0.8 * smooth(0.398, 0.432, then),
    way: scaled(view, Math.exp(swell(then) + diveOf(then) + plunge(place))),
    from: [0, 0, nearOf(then) / zoom],
  };
  const nearFoot = place > 0.5 ? place - 1 : place;
  const knot: Picture["knot"] = {
    way: view,
    from: [0, 0, 0.62 / zoom],
    lit: stringsOf(was(nearFoot)),
    grown: loopsOf(was(nearFoot)),
  };
  const now = seenNow(place, {
    yaw: yaw + sway,
    pitch,
    zoom,
    lean: [leanX, leanY],
    time: clockTime,
    view,
    shut: (1 - open) ** 2,
    tall: portrait,
    still: calm,
  });
  [torn, meeting] = [now.star, now.meeting];
  const shapeOf = (stop: number): Shape => {
    if (universal(stop)) return { web: true };
    const id = journey[stop]?.id ?? "";
    return stop === 0 ? { knot: true } : { thing: now.thing(id) };
  };
  const { from, to, done } = change(m.stop, place);
  const same = from === to || (universal(from) && universal(to));
  const strings = knot.lit > 0.002 || from === 0 || to === 0;
  const solidity = now.solid;
  const softly = (stop: number): number => things[journey[stop]?.id ?? ""]?.gas ?? 1;
  const focused = (stop: number): number =>
    things[journey[stop]?.id ?? ""]?.sharp === true ? 0 : 1;
  let widening: Picture["cone"] = null;
  if (open > 0.002 && ready) {
    const spot = (place - 0.5) * 2;
    const held: Vec3 = [spot * 0.55, 0, 0];
    const coned = turned(
      -pitch * 0.6,
      -(0.35 * Math.sin(clockTime * 0.12) + (yaw - 0.6)),
      portrait ? 1.18 : -0.1,
    );
    const before: Vec3 = [0, 0, (portrait ? 1.42 : 1.22) / zoom];
    const hoops = journey.map((s, i) => ({
      h: Math.max(-1, (s.from - 0.5) * 2),
      colour: (colours[i] ?? DAWN).map((v) => v * 0.05 * open) as Vec3,
    }));
    hoops.push({ h: 1, colour: [0.05 * open, 0.05 * open, 0.06 * open] });
    hoops.push({ h: spot, colour: colour.map((v) => (0.35 * v + 0.25) * open) as Vec3 });
    const small: Thing[] = [];
    for (const [id, t] of Object.entries(things)) {
      const s = journey.find((x) => x.id === id);
      // The first light is the cone's own far end.
      if (s === undefined || id === "lumiere") continue;
      const middle = (s.from + s.to) / 2;
      const h = (middle - 0.5) * 2;
      const own = turned(t.tilt, clockTime * 0.05 * t.spin, t.roll);
      // On the side of time, a thing is small in the universe around it.
      const size = Math.max(0.05, Math.min(h < -0.45 ? 0.14 : 1, Math.abs(h) * OPEN * 1.7)) * far;
      const [x, y, z] = [0, 1, 2].map(
        (k) => (coned[k] ?? 0) * (h - held[0]) * far + (before[k] ?? 0),
      ) as Vec3;
      small.push({
        id,
        palette: t.palette,
        way: scaled(times(coned, own), size),
        from: [x, y, z],
        lit:
          t.lit *
          Math.min(0.9, Math.abs(h) * 3) *
          open *
          (1 + 1.6 * Math.exp(-((place - middle) ** 2) * 900)),
        // Seen from so far, no star passes there.
        play: id === "trounoir" ? 14 : 0,
        beat: 0,
        over: 1,
      });
    }
    widening = {
      way: scaled(coned, far),
      from: before,
      held,
      lit: 1.1,
      past,
      tone,
      shining,
      hoops,
      things: small,
    };
  }
  // The galaxies: in the cluster, then so far behind ours that they are the
  // ground of its sky.
  const leaving = from === CLUSTER && to === OURS ? done : place > 0.28 ? 1 : 0;
  const peopled = smooth(0.372, 0.41, then) * (1 - smooth(0.3, 0.7, leaving)) * (1 - open) ** 2;
  const behind =
    1.1 * smooth(0.45, 0.95, leaving) * (1 - smooth(0.304, 0.32, place)) * (1 - open) ** 2;
  const veil = veilOf(then) * (1 - open) ** 1.5;
  label.show(now.names, aside, canvas.width, canvas.height, (1 - open) ** 4 * naming);
  const gas = mix(mix(softly(from), softly(to), same ? 0 : done), 0.75, open);
  const loosely = (stop: number): number => LOOSE[journey[stop]?.id ?? ""] ?? 0;
  return {
    shape: shapeOf(from),
    next: same ? null : shapeOf(to),
    morph: same ? 0 : done,
    web,
    knot,
    strings: strings ? vibrated() : null,
    cone: widening,
    open,
    focus: mix(
      universal(m.stop) ? nearOf(then) / zoom : 0.62,
      (portrait ? 1.42 : 1.22) / zoom,
      open,
    ),
    size: 0.00105,
    veil: colour.map((v) => v * veil) as Vec3,
    back: back(view),
    exposure: mix(place < 0.32 ? lightOf(then) : 1, 1, open),
    blur: mix(0.0032 * (1 - solidity) * mix(focused(from), focused(to), same ? 0 : done), 0, open),
    aside,
    gas,
    floor: mix(0.9, 3, now.film) * solidity,
    time: clockTime,
    part: level.part,
    finger: touch.finger,
    dt: calm ? 0 : dt,
    swing,
    calm: 0.35 * gas * (1 - solidity),
    near: zoom,
    grains: Math.min(level.grains, grainsAt(zoom)),
    touched: 1 - smooth(1.8, 3.4, stillFor),
    shiver: 0.03 + 0.07 * touch.speed,
    solid:
      peopled + behind > 0.003
        ? {
            draw: (seen) => {
              if (peopled > 0.003) solid.galaxies(seen, peopled, web.way, web.from, 0);
              if (behind > 0.003) solid.galaxies(seen, behind, view, [0, 0, 0], 40);
              now.draw?.draw(seen);
            },
            fine: false,
          }
        : now.draw,
    loose: mix(loosely(from), loosely(to), same ? 0 : done),
    film: now.film * (1 - open),
  };
}
function vibrated(): Float32Array {
  clock.strings(loops, 90, LOOP, clockTime * 0.9);
  return loops.view();
}

/** Each stop's colour, its own light's where it has one. */
const colours: Vec3[] = journey.map((s, i) => {
  if (i === 0) return [0.8, 0.86, 1];
  if (i === 1) return DAWN;
  const t = things[s.id];
  if (t !== undefined) return t.sign;
  if (s.id === "plasma") return heatColour(momentAt((s.from + s.to) / 2).kelvin);
  return s.id === "sombres"
    ? [0.3, 0.42, 0.62]
    : s.id === "toile"
      ? [1, 0.62, 0.42]
      : [1, 0.86, 0.66];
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

/** Writes a text, its powers of ten as raised figures: few fonts hold them
 * all, and those they lack come from another, of another size. */
const written = new Map<string, string>();
function write(id: string, text: string): void {
  if (written.get(id) === text) return;
  written.set(id, text);
  const parts = text.split(/([⁰¹²³⁴-⁹⁻]+)/).map((part, i) => {
    if (i % 2 === 0) return part;
    const raised = document.createElement("sup");
    raised.textContent = part.normalize("NFKC").replace("-", "−");
    return raised;
  });
  $(id).replaceChildren(...parts);
}
let shown = -1;
let tie: number | null = null;
let light = css(DAWN);
let passing: ReturnType<typeof setTimeout> | undefined;
/** Whether the explanation is open, and how far the scene has made room. */
let reading = false;
let room = 0;
/** The names in the scene wait until the title has passed over it. */
let naming = 1;
function say(m: Moment): void {
  const place = unrolled(eye);
  const s0 = journey[m.stop];
  const dived = nearOf(was(place)) / 0.62 / Math.exp(diveOf(was(place)) + plunge(place));
  const wide = (s0 !== undefined && s0.size > 0 ? wideAt(place) : dived) / zoom;
  const t = told(m, SIDE, wide, french);
  for (const [id, text] of [
    ["first", t.first],
    ["second", t.second],
    ["third", t.third],
    ["first-name", t.firstName],
    ["second-name", t.secondName],
    ["third-name", t.thirdName],
  ] as const)
    write(id, text);
  const own = s0?.id === "plasma" ? heatColour(m.kelvin) : (colours[m.stop] ?? DAWN);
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
  $("name").textContent = s.id === "vous" ? tr("You, in the middle", "Vous, au milieu") : s.short;
  $("said").textContent = s.name;
  write("text", s.text);
  write("why", s.why);
  $("credit").textContent = s.credit;
  $("standing").textContent = word(s.standing, french);
  $("standing").dataset.kind = s.standing;
  bar.setAttribute("aria-valuetext", s.name);
  tie = s.size > 0 && s.fact === "" ? placeOf(matching(s.size)) : null;
  slide(shown);
}

// --- What if ----------------------------------------------------------------

const WEB = named("toile");
/** Where another universe is offered: where matter gathers, from its first
 * ripples to a cluster of galaxies. */
const ASKED = new Set(["lumiere", "sombres", "toile", "amas"].map(named));
/** Seconds a universe's history takes to play again. */
const REPLAY = 5;
const dark = $("dark") as HTMLInputElement;
const energy = $("energy") as HTMLInputElement;
/** What the sliders ask the universe to be made of. */
const content = (): { matter: number; lambda: number } => ({
  matter: clock.matterOf(Number(dark.value)),
  lambda: clock.lambdaOf(Number(energy.value)),
});
const share = (part: number): string =>
  `${(100 * part).toLocaleString(locale, { maximumFractionDigits: 0 })} %`;
/** What is known of a content before any computation: its age today and the
 * shape of its space. */
function describe(): void {
  const { matter, lambda } = content();
  for (const [input, id] of [
    [dark, "dark-times"],
    [energy, "energy-times"],
  ] as const)
    $(id).textContent = `×${Number(input.value).toLocaleString(locale)}`;
  $("w-age").textContent = ageText(clock.ageIn(1, matter, lambda) * 1e9 * 31557600, french);
  const curve = clock.curvature(matter, lambda);
  $("w-space").textContent =
    curve === 0
      ? tr("flat", "plat")
      : curve < 0
        ? tr("like a sphere", "comme une sphère")
        : tr("like a saddle", "comme une selle");
}
function computing(words: string): void {
  $("computing").textContent = words;
}
/** Asks the worker for the universe of the sliders, from the same first
 * ripples. */
function another(): void {
  changed = dark.value !== "1" || energy.value !== "1";
  run++;
  [reached, replay] = [1, -1];
  $("w-gathered").textContent = "–";
  computing(tr("Computing…", "Calcul…"));
  ask({ kind: "what", ...content(), run });
}
function made(gathered: number, ms: number): void {
  $("w-gathered").textContent = share(gathered);
  const took = (ms / 1000).toLocaleString(locale, { maximumFractionDigits: 1 });
  computing(tr(`Computed here in ${took} s`, `Calculé ici en ${took} s`));
}
function wonder(on: boolean): void {
  if (on === wondering) return;
  wondering = on;
  $("whatif").hidden = !on;
  document.querySelector("main")?.classList.toggle("wondering", on);
  [reached, replay] = [0, -1];
  if (on) {
    play(false);
    if (reading) read(false);
    dark.value = energy.value = "1";
    describe();
    $("w-gathered").textContent = share(gatheredOurs);
    computing("");
    dark.focus({ preventScroll: true });
  } else if (changed) {
    // Our universe back where it was.
    dark.value = energy.value = "1";
    another();
  }
}
$("if").addEventListener("click", () => {
  // Another universe is seen on the web: one goes there.
  const web = journey[WEB];
  if (web !== undefined && momentAt(at).stop !== WEB) go((web.from + web.to) / 2);
  wonder(true);
});
$("unwonder").addEventListener("click", () => {
  wonder(false);
});
for (const input of [dark, energy]) {
  input.addEventListener("input", describe);
  input.addEventListener("change", another);
}
$("ours").addEventListener("click", () => {
  dark.value = energy.value = "1";
  describe();
  another();
});
$("replay").addEventListener("click", () => {
  replay = 0;
});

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
  $("play").setAttribute("aria-label", on ? "Pause" : tr("Play", "Lecture"));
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
  if (($("race") as HTMLDialogElement).open) return;
  // A button has its own keys, but the ring keeps its arrows.
  if (e.target instanceof HTMLButtonElement && (e.key === " " || e.key === "Enter")) return;
  if (e.key === "Escape") {
    if (wondering) wonder(false);
    else read(false);
  } else if (e.target instanceof HTMLInputElement && e.target !== bar) return;
  else if (e.key === " ") play(!playing);
  else if (e.key === "ArrowRight" && e.target !== bar) jump(1);
  else if (e.key === "ArrowLeft" && e.target !== bar) jump(-1);
  else return;
  e.preventDefault();
});

// --- What is heard ----------------------------------------------------------

function subtitle(words: string): void {
  const box = $("caption");
  // The last words stay in the box while it fades.
  if (words !== "" && box.textContent !== words) box.textContent = words;
  box.classList.toggle("on", words !== "");
}
const heard = sound((why) => {
  hear(false);
  subtitle(`${tr("No sound here: ", "Pas de son ici : ")}${why}`);
  setTimeout(subtitle, 12000, "");
});
const guide = guided(heard, subtitle);
function hear(wanted: boolean): void {
  heard.turn(wanted);
  // What the browser made of it, not what was wanted.
  const { on } = heard;
  $("sound").setAttribute("aria-pressed", String(on));
  window.wished(on);
  if (on) $("listen").hidden = true;
  $("voice").hidden = !on;
  spaced();
}
/** The words said need their place: what is there moves up. */
function spaced(): void {
  document.querySelector("main")?.classList.toggle("told", guide.on);
}
for (const id of ["sound", "listen"])
  $(id).addEventListener("click", () => {
    hear(!heard.on);
  });
/** Whether sound was wished for while the page was opening. */
const wished = (): boolean => $("hear").getAttribute("aria-pressed") === "true";
addEventListener("wish", () => {
  hear(wished());
});
if (wished()) hear(true);
/** What the sound is doing, said while there is nothing yet to hear, so that no
 * one touches again and turns it off. */
let stateThen = "off";
function tuned(): void {
  const { state } = heard;
  if (state === stateThen) return;
  if (state === "tuning") subtitle(tr("The orchestra is tuning…", "L’orchestre s’accorde…"));
  else if (state === "held")
    subtitle(tr("Touch the screen: sound is held back", "Touchez l’écran : le son est retenu"));
  else if (stateThen !== "off") subtitle("");
  $("sound").classList.toggle("tuning", state === "tuning" || state === "held");
  stateThen = state;
}
$("voice").addEventListener("click", () => {
  guide.turn(!guide.on);
  $("voice").setAttribute("aria-pressed", String(guide.on));
  spaced();
});

const [FOG, HOLE, SHOCKED] = ["lumiere", "trounoir", "collision"].map(named);
/** What sounds once at a stop, made ready as one comes near it. */
const BLOWS = new Map([
  [FOG, FIRST],
  [HOLE, STAR],
  [SHOCKED, SHOCK],
]);
/** Seconds before the shock when the voice begins there: its first words, then
 * nothing, then the shock. */
const WORDS = 2.2;
/** The stop one is at, how long the eye has rested there, and its blows. */
let [here, rested, blows] = [-1, 0, 0];
/** The scene's own clocks, a picture before. */
let [starThen, meetingThen] = [0, 0];
/** Whether a clock went past a moment since the last picture; one that goes
 * round may have begun again. */
const passed = (then: number, now: number, moment: number): boolean =>
  then <= now ? then < moment && now >= moment : then < moment || now >= moment;
/** The music flows as matter does, a blow falls when it is seen to fall, and
 * the voice comes where the eye rests: not where the ring flies over. */
function listen(m: Moment, place: number, speed: number, dt: number): void {
  const star = passed(starThen, torn.gone, NEAREST - GROAN - heard.late);
  const { every, at: shock } = MEETING;
  const breath = passed(meetingThen, meeting, shock - BREATH - heard.late);
  const words = passed(meetingThen, meeting, (shock - WORDS + every) % every);
  [starThen, meetingThen] = [torn.gone, meeting];
  if (ready) tuned();
  if (!heard.on || !ready) return;
  const goal = momentAt(at).stop;
  const after = (goal + heading + journey.length) % journey.length;
  const { there, x, y } = touch.finger;
  const finger = { speed: there * touch.speed, x, y };
  heard.step({ ...change(m.stop, place), goal, after, speed, fed: torn.fed, finger }, dt);
  for (const stop of [goal, after]) {
    const blow = BLOWS.get(stop);
    if (blow !== undefined) heard.ready(blow);
  }
  if (m.stop !== here) [here, rested, blows] = [m.stop, 0, 0];
  const busy = ring.held || box.open || reading || wondering;
  const resting = !busy && speed < 0.03 && Math.abs(way(eye, at)) < 0.02;
  rested = resting ? rested + dt : 0;
  if (here === FOG && blows === 0 && resting && heard.once(FIRST, 0.8)) blows = 1;
  if (here === HOLE && star) heard.once(STAR, 0.85);
  const id = journey[here]?.id ?? "";
  // Where two protons meet, the voice waits for them; then they wait for no one.
  const speaks = here !== SHOCKED || words || calm || !guide.waits(id);
  guide.step(busy ? null : id, rested > 0.7 && speaks, journey[after]?.id ?? "");
  if (here === SHOCKED && breath && rested > 0.5 && !guide.waits(id))
    if (heard.once(SHOCK, blows === 0 ? 1 : 0.24)) blows++;
}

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
        `${ms[name].toLocaleString(locale, { maximumFractionDigits: 1 })} ms`;
      $(`${name}-run`).hidden = false;
    }
    const ratio = ms.plain / ms.peras;
    const by = Math.max(ratio, 1 / ratio).toLocaleString(locale, { maximumFractionDigits: 2 });
    $("verdict").textContent = french
      ? `Sur cet appareil, Peras est ${by} fois plus ${ratio >= 1 ? "rapide" : "lent"}.`
      : `On this device, Peras is ${by} times ${ratio >= 1 ? "faster" : "slower"}.`;
    button.disabled = false;
    button.textContent = tr("Measure again", "Mesurer de nouveau");
  };
  ask({ kind: "race", rounds: ROUNDS });
});

// --- The frames -------------------------------------------------------------

/** Seconds given to each stop when the journey goes by itself. */
const SECONDS: Record<string, number> = {
  cordes: 12,
  lumiere: 11,
  toile: 13,
  quasar: 13,
  trounoir: 27,
  amas: 15,
  galaxie: 11,
  soleil: 13,
  terre: 17,
  cern: 13,
  tunnel: 11,
  detecteur: 15,
  humain: 12,
  main: 12,
  peau: 11,
  higgs: 12,
  trame: 12,
};
/** Seconds a stop is given: enough for the voice to say all it has to. */
const given = (id: string): number => {
  const waits = id === "collision" ? MEETING.first - WORDS : 0;
  return Math.max(SECONDS[id] ?? 9, guide.on ? needed(id) + waits : 0);
};
/** Turns of the ring a second, with no jolt from one stop to the next. */
function pace(place: number): number {
  let [sum, weight] = [0, 0];
  for (const s of journey) {
    const middle = (s.from + s.to) / 2;
    const half = (s.to - s.from) / 2;
    const off = Math.abs(way(place, middle)) / half;
    const w = Math.max(0, 1 - smooth(0.6, 1.4, off));
    sum += (w * (s.to - s.from)) / given(s.id);
    weight += w;
  }
  return sum / Math.max(weight, 1e-6);
}
/** The fastest one may go for the voice to have said all it has to say here
 * before one leaves. */
function patience(): number {
  const s = journey[here];
  if (s === undefined || guide.left === 0) return Infinity;
  return Math.max(0, s.to - unrolled(at)) / guide.left;
}
let last = performance.now();
/** Whether two steps of what is drawn are now the same: only grains no one
 * is close enough to see tell them apart. */
function alike(a: number, b: number): boolean {
  const [p, q, most] = [drawn[a], drawn[b], grainsAt(zoom)];
  if (p?.part !== q?.part || p?.fine !== q?.fine) return false;
  return Math.min(p?.grains ?? 1, most) === Math.min(q?.grains ?? 1, most);
}
function frame(now: number): void {
  const gone = (now - last) / 1000;
  const dt = Math.min(0.1, gone);
  last = now;
  if (ready && !box.open) carried.shown(gone, alike);
  level = drawn[carried.level] ?? level;
  photos.step(dt);
  solid.shore.step(dt);
  // For the tests: she is drawn whole from now on.
  if (solid.shore.ready === 1) document.documentElement.dataset.shore ??= "ready";
  const w = Math.round(innerWidth * level.fine);
  const h = Math.round(innerHeight * level.fine);
  if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
  if (!calm) clockTime += dt;
  // A finger that stops before it leaves does not throw the view.
  if (touch.held) spin *= Math.exp(-dt * 12);
  else {
    yaw += spin;
    leanX += spin;
    spin *= Math.exp(-dt * 4);
    // While the journey goes on, a view that has its own way comes back to it.
    if (playing) {
      leanX *= Math.exp(-dt * 0.35);
      leanY *= Math.exp(-dt * 0.35);
    }
  }
  const push = ring.step(dt);
  if (push !== 0) go(at + push);
  if (playing && ready) go(at + dt * Math.min(pace(unrolled(eye)), patience()));
  // The eye follows the ring, never jumps: a far place is reached in a second.
  const left = way(eye, at);
  const step = left * (1 - Math.exp(-dt * (playing ? 12 : 5.5)));
  eye = around(eye + step);
  // The cone opens while the ring is held or travels far, and shuts on
  // the moment chosen: one goes into it.
  const wide = (ring.held && !box.open) || Math.abs(left) > 0.06 || kept ? 1 : 0;
  cone += (wide - cone) * (1 - Math.exp(-dt * (wide === 1 ? 5 : 3)));
  if (cone < 0.001) cone = 0;
  room = mix(reading || wondering ? 1 : 0, room, Math.exp(-dt * 5));
  if (replay >= 0) replay = replay + dt < REPLAY ? replay + dt : -1;
  const titled = $("title").classList.contains("on");
  naming = mix(titled ? 0 : 1, naming, Math.exp(-dt * (titled ? 8 : 3)));
  far = mix(2.6, 1, smooth(0, 1, cone));
  touch.step(dt, now / 1000, asideNow());
  stillFor = touch.finger.there > 0 && !calm ? 0 : stillFor + dt;
  // Six seconds after the last touch nothing is left of its wake, and the
  // fluid is no longer computed.
  if (stillFor < 6) flowed(dt, stillFor > 0 && Math.abs(left) > 0.004);
  const m = momentAt(eye);
  say(m);
  // Left as soon as one moves away, and not while the eye comes to the web.
  if (wondering && momentAt(at).stop !== WEB) wonder(false);
  const offered = ready && !wondering && !reading && ASKED.has(m.stop);
  if ($("if").hidden === offered) $("if").hidden = !offered;
  sky.draw(paint(m, unrolled(eye), dt));
  listen(m, unrolled(eye), dt > 0 ? Math.abs(step) / dt : 0, dt);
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
