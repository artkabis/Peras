import * as matter from "./matter.peras";
import { french, tr } from "./lang.ts";
import { eyeAt } from "./path.apeiron";
import type { Passage } from "./forge.ts";
import type { Name } from "./names.ts";
import type { Picture, Thing, View } from "./scene.ts";
import { SHORE_PICTURES, shoreAt } from "./shore.ts";
import { EARTH, HOME, type Ball, type Solids } from "./solid.ts";
import {
  applied,
  back,
  between,
  cross,
  curve,
  facing,
  mix,
  mixed,
  plus,
  scaled,
  smooth,
  times,
  turned,
  unit,
  type Mat3,
  type Vec3,
} from "./space.ts";
import type { Plan } from "./yard.ts";

// The things of today, from the Milky Way to the Higgs field: how each is
// lit and turned, what of it is solid, and the one camera that falls from the
// Solar System to the heart of the detector.

export interface Kind {
  palette: Float32Array;
  /** Its colour on the ring. */
  sign: Vec3;
  lit: number;
  /** How much of the picture it takes. */
  size: number;
  tilt: number;
  roll: number;
  spin: number;
  /** Stays face to the eye: turns back against the slow turn of the view,
   * which would show a face from behind and a flat thing on its edge. */
  facing?: boolean;
  /** How its points move, by a number `thing` of scene.ts knows. */
  play: number;
  beat?: number;
  /** The gas between its points. */
  gas: number;
  /** All of it in focus: a thing to read, not only to see. */
  sharp?: boolean;
}
const rgb = (...c: Vec3[]): Float32Array => Float32Array.from(c.flat());

/** How fast the view turns around what it sees, in radians a second. */
export const SWAY = 0.035;

export const things: Record<string, Kind> = {
  lumiere: {
    palette: rgb(
      [0.08, 0.26, 0.95],
      [0.34, 0.66, 1],
      [1, 0.95, 0.82],
      [1, 0.6, 0.18],
      [1, 0.2, 0.05],
    ),
    sign: [1, 0.72, 0.36],
    lit: 0.04,
    size: 0.62,
    tilt: -0.15,
    roll: 0.3,
    spin: 1.2,
    play: 13,
    gas: 0.12,
    sharp: true,
  },
  quasar: {
    palette: rgb(
      [0.42, 0.05, 0.14],
      [0.95, 0.3, 0.52],
      [1, 0.72, 0.95],
      [0.6, 0.78, 1],
      [1, 0.82, 0.55],
    ),
    sign: [1, 0.46, 0.72],
    lit: 0.02,
    size: 0.8,
    tilt: 0,
    roll: 0,
    spin: 0,
    play: 12,
    gas: 0.4,
  },
  trounoir: {
    palette: rgb(
      [0.26, 0.05, 0.02],
      [0.85, 0.3, 0.08],
      [1, 0.66, 0.32],
      [0.42, 0.6, 1],
      [0.7, 0.85, 1],
    ),
    sign: [1, 0.6, 0.24],
    lit: 0.022,
    size: 1,
    tilt: 0,
    roll: 0,
    spin: 0,
    play: 10,
    gas: 0.05,
  },
  galaxie: {
    palette: rgb(
      [1, 0.32, 0.4],
      [0.42, 0.62, 1],
      [0.78, 0.8, 0.92],
      [1, 0.8, 0.55],
      [1, 0.86, 0.62],
    ),
    sign: [1, 0.8, 0.55],
    lit: 0.017,
    size: 0.62,
    tilt: -0.95,
    roll: 0.2,
    spin: 1,
    play: 0,
    gas: 0.2,
  },
  soleil: {
    palette: rgb(
      [0.32, 0.5, 0.85],
      [0.4, 0.58, 0.85],
      [0.75, 0.6, 0.46],
      [1, 0.74, 0.44],
      [1, 0.78, 0.48],
    ),
    sign: [1, 0.76, 0.4],
    lit: 0.02,
    size: 1,
    tilt: 0,
    roll: 0,
    spin: 0,
    play: 1,
    gas: 0.55,
  },
  terre: {
    palette: rgb(
      [0.22, 0.5, 1],
      [0.4, 0.3, 0.95],
      [0.2, 1, 0.45],
      [1, 0.22, 0.34],
      [0.95, 0.97, 1],
    ),
    sign: [0.35, 0.62, 1],
    lit: 0.035,
    size: 1,
    tilt: 0,
    roll: 0,
    spin: 0,
    play: 2,
    gas: 0.4,
  },
  cern: {
    palette: rgb(
      [0.8, 0.86, 0.95],
      [1, 0.76, 0.36],
      [0.16, 0.42, 1],
      [0.36, 0.76, 1],
      [0.82, 0.96, 1],
    ),
    sign: [0.4, 0.85, 0.75],
    lit: 0.026,
    size: 1,
    tilt: 0,
    roll: 0,
    spin: 0,
    play: 3,
    gas: 0.25,
  },
  tunnel: {
    palette: rgb([0.42, 0.78, 1], [0.4, 0.7, 1], [0.34, 0.32, 0.28], [1, 0.7, 0.5], [1, 0.62, 0.4]),
    sign: [0.36, 0.52, 1],
    lit: 0.05,
    size: 1,
    tilt: 0,
    roll: 0,
    spin: 0,
    play: 4,
    gas: 0.2,
  },
  detecteur: {
    palette: rgb([0.35, 0.76, 1], [1, 0.74, 0.28], [0.46, 1, 0.62], [1, 0.4, 0.36], [1, 0.26, 0.2]),
    sign: [1, 0.55, 0.2],
    lit: 0.06,
    size: 1,
    tilt: 0,
    roll: 0,
    spin: 0,
    play: 5,
    gas: 0.3,
  },
  humain: {
    palette: rgb(
      [0.12, 0.32, 0.62],
      [0.42, 0.3, 0.3],
      [0.85, 0.6, 0.48],
      [1, 0.8, 0.62],
      [1, 0.95, 0.88],
    ),
    sign: [1, 0.7, 0.55],
    lit: 0.03,
    size: 0.75,
    tilt: 0,
    roll: 0,
    spin: 0,
    facing: true,
    play: 7,
    beat: 0.0006,
    gas: 0.3,
    sharp: true,
  },
  main: {
    palette: rgb(
      [0.22, 0.07, 0.05],
      [0.58, 0.25, 0.17],
      [0.92, 0.52, 0.38],
      [1, 0.74, 0.55],
      [1, 0.94, 0.84],
    ),
    sign: [1, 0.66, 0.5],
    lit: 0.03,
    size: 0.75,
    tilt: 0,
    roll: -0.1,
    spin: 0,
    facing: true,
    play: 7,
    beat: 0.0008,
    gas: 0.3,
    sharp: true,
  },
  peau: {
    palette: rgb(
      [0.22, 0.07, 0.05],
      [0.58, 0.25, 0.17],
      [0.92, 0.52, 0.38],
      [1, 0.74, 0.55],
      [1, 0.94, 0.84],
    ),
    sign: [0.95, 0.58, 0.44],
    lit: 0.03,
    size: 0.56,
    tilt: -0.12,
    roll: 0,
    spin: 0,
    facing: true,
    play: 0,
    gas: 0.2,
    sharp: true,
  },
  vous: {
    palette: rgb(
      [0.24, 0.5, 0.95],
      [0.22, 0.52, 0.72],
      [1, 0.58, 0.36],
      [1, 0.36, 0.3],
      [1, 0.96, 0.86],
    ),
    sign: [1, 0.62, 0.45],
    lit: 0.075,
    size: 0.6,
    tilt: 0.1,
    roll: 0,
    spin: 1.4,
    play: 9,
    beat: 0.0012,
    gas: 1,
  },
  adn: {
    palette: rgb(
      [1, 0.6, 0.2],
      [0.72, 0.8, 0.92],
      [0.12, 0.78, 0.72],
      [0.95, 0.32, 0.28],
      [1, 0.86, 0.36],
    ),
    sign: [0.3, 0.85, 0.75],
    lit: 0.034,
    size: 0.5,
    tilt: 0,
    roll: 0.42,
    spin: 4,
    play: 7,
    beat: 0.0018,
    gas: 1,
  },
  atome: {
    palette: rgb([0.1, 0.4, 1], [0.2, 0.62, 1], [1, 0.52, 0.2], [1, 0.62, 0.3], [1, 1, 1]),
    sign: [0.3, 0.6, 1],
    lit: 0.04,
    size: 0.5,
    tilt: 0.15,
    roll: 0.35,
    spin: 2,
    play: 8,
    gas: 1,
  },
  proton: {
    palette: rgb(
      [0.05, 0.2, 0.42],
      [1, 0.2, 0.14],
      [0.24, 0.95, 0.36],
      [0.25, 0.42, 1],
      [1, 0.8, 0.45],
    ),
    sign: [1, 0.8, 0.45],
    lit: 0.07,
    size: 0.8,
    tilt: 0.3,
    roll: 0,
    spin: 5,
    play: 7,
    beat: 0.006,
    gas: 1,
  },
  collision: {
    palette: rgb([0.3, 0.55, 1], [1, 0.42, 0.3], [0.9, 0.8, 0.5], [1, 0.75, 0.4], [1, 0.95, 0.85]),
    sign: [1, 0.5, 0.36],
    lit: 0.1,
    size: 0.72,
    tilt: 0.25,
    roll: 0.1,
    spin: 1.5,
    play: 6,
    gas: 1,
  },
  higgs: {
    palette: rgb(
      [0.08, 0.36, 0.42],
      [0.16, 0.6, 0.62],
      [0.9, 0.42, 0.28],
      [1, 0.62, 0.36],
      [1, 0.94, 0.8],
    ),
    sign: [0.4, 0.8, 0.8],
    lit: 0.034,
    size: 0.5,
    tilt: -0.42,
    roll: 0,
    spin: 1.6,
    play: 0,
    gas: 1,
  },
  trame: {
    palette: rgb(
      [0.36, 0.46, 1],
      [0.42, 0.52, 1],
      [0.6, 0.45, 1],
      [0.42, 0.52, 1],
      [0.85, 0.85, 1],
    ),
    sign: [0.62, 0.58, 1],
    lit: 0.1,
    size: 1.15,
    tilt: -0.42,
    roll: 0.2,
    spin: 1,
    play: 11,
    gas: 0.8,
    sharp: true,
  },
};

const PLANETS = ["mercury", "venus", "", "mars", "jupiter", "saturn", "uranus", "neptune"];
/** The photographs each stop needs beside it. */
export const PHOTOS: Record<string, string[]> = {
  lumiere: ["planck-shape"],
  quasar: ["hercules"],
  trounoir: ["galaxies"],
  amas: ["galaxies"],
  galaxie: ["milkyway", "sky"],
  soleil: [
    "sky",
    "sun",
    ...["venus", "mars", "jupiter", "saturn", "uranus", "neptune"].map((p) => `planet-${p}`),
  ],
  terre: [
    "sky",
    "planet-moon",
    "earth-day",
    "earth-night",
    "earth-shape",
    "earth-clouds",
    "europe",
    "alps",
    "geneva-wide",
    "geneva-shape",
    ...SHORE_PICTURES,
  ],
  humain: [
    ...["earth-day", "earth-shape", "europe", "alps", "geneva", "geneva-wide", "geneva-shape"],
    ...SHORE_PICTURES,
  ],
  main: SHORE_PICTURES,
  peau: SHORE_PICTURES,
  cern: [
    ...["earth-day", "earth-shape", "europe", "alps", "geneva", "geneva-wide", "geneva-shape"],
    ...["cern-wide", "cern-near", "cern-foot", "light-tunnel", "people"],
  ],
  tunnel: ["light-tunnel", "light-hall", "light-spark", "people"],
  detecteur: ["light-tunnel", "light-hall", "light-spark", "people"],
};
/** And the machines. */
export const PARTS: Record<string, Plan[]> = {
  terre: ["grain", "tunnel"],
  humain: ["land"],
  cern: ["land", "grain", "tunnel", "hall"],
  tunnel: ["grain", "tunnel", "hall"],
  detecteur: ["grain", "tunnel", "hall"],
};

// --- The Solar System -------------------------------------------------------

const DAY = 86400000;
const RADII = [0.0045, 0.0065, 0.007, 0.0055, 0.024, 0.02, 0.013, 0.0125];
const TILTS = [0, 3.1, 0.41, 0.44, 0.054, 0.466, 1.706, 0.494];
const PLAIN: Vec3[] = [
  [0.33, 0.3, 0.27],
  [0.75, 0.62, 0.4],
  [0, 0, 0],
  [0.55, 0.26, 0.13],
  [0.62, 0.5, 0.38],
  [0.7, 0.58, 0.38],
  [0.42, 0.66, 0.7],
  [0.16, 0.3, 0.72],
];
const PLANET_NAMES = french
  ? ["Mercure", "Vénus", "Terre", "Mars", "Jupiter", "Saturne", "Uranus", "Neptune"]
  : ["Mercury", "Venus", "Earth", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"];
/** The Earth's axis on its orbit. */
const LEANS = 23.4393 * (Math.PI / 180);

// --- The collider -----------------------------------------------------------

/** The beam at the detector: its way, and the detector's place from the
 * middle of the ring, in metres east, up, north. As path.apeiron has them. */
const BEAM: Vec3 = [0.98, 0, -0.197];
const INWARD: Vec3 = [0.197, 0, 0.98];
const HALL: Vec3 = [-836, 0, -4160];
const MACHINE: Mat3 = [...BEAM, 0, 1, 0, ...INWARD];
const AWAY = 0.62;
/** The machine is come to after the proton: its story, seen from the ground,
 * is told this much later on the ring than where its camera keeps it. */
const LATER = 0.262;

export interface Hand {
  yaw: number;
  pitch: number;
  zoom: number;
  lean: [number, number];
  time: number;
  view: Mat3;
  /** What the open cone leaves of the solids. */
  shut: number;
  /** Whether the screen is higher than wide. */
  tall: boolean;
  /** Whether nothing may move: what passes is then seen halfway. */
  still: boolean;
}
export interface Now {
  thing(id: string): Thing;
  /** How much of the picture is solid, 0 to 1. */
  solid: number;
  draw: Picture["solid"];
  /** How much it is seen as a camera would, 0 to 1. */
  film: number;
  names: Name[];
  /** The star the hole tears: seconds since it set out, and how much the disc
   * shines of it. */
  star: { gone: number; fed: number };
  /** Seconds into the meeting of two protons, seen from the nearest. */
  meeting: number;
}

/** Whose place on the ring is asked by name, from and to. */
export type Places = Record<string, readonly [number, number]>;

export function today(
  solid: Solids,
  places: Places,
): { now: (place: number, hand: Hand) => Now; passes: (star: Passage) => void } {
  const days = (Date.now() - Date.UTC(2000, 0, 1, 12)) / DAY;
  const sky = matter.__perasHeap.array("f32", 24);
  matter.planets(sky, days);
  const planets = Array.from({ length: 8 }, (_, i) => {
    const v = sky.view();
    return [v[3 * i] ?? 0, v[3 * i + 1] ?? 0, v[3 * i + 2] ?? 0] as Vec3;
  });
  sky.release();
  // The four letters of the rungs of the DNA, on one in two of them.
  const told8 = matter.__perasHeap.array("f32", 216);
  matter.rungs(told8);
  const letters = Array.from(told8.view())
    .flatMap((v, i, all) =>
      i % 4 === 0 ? [["AGTC"[v] ?? "", [all[i + 1], all[i + 2], all[i + 3]] as Vec3] as const] : [],
    )
    .filter((_, i) => Math.floor(i / 2) % 2 === 1 && i > 8 && i < 44);
  told8.release();
  const earthAt = planets[2] ?? [0, 0, 0];

  // Where the Sun is in the sky of Geneva: the season of the day, an hour of
  // the afternoon, so that night has come to Asia. In metres east, up, north.
  const long = Math.atan2(-earthAt[2], -earthAt[0]);
  const rise = Math.asin(Math.sin(LEANS) * Math.sin(long));
  const right = Math.atan2(Math.cos(LEANS) * Math.sin(long), Math.cos(long));
  const homeNorth = HOME[1];
  /** The Earth's axis and the meridian of Geneva, seen from its ground. */
  const POLE: Vec3 = [0, Math.sin(homeNorth), Math.cos(homeNorth)];
  const NOON: Vec3 = [0, Math.cos(homeNorth), -Math.sin(homeNorth)];
  const hour = 0.8;
  const sunAt = (high: number, h: number): Vec3 =>
    unit(
      plus(
        plus(
          [NOON[0], NOON[1] * Math.cos(high) * Math.cos(h), NOON[2] * Math.cos(high) * Math.cos(h)],
          [-Math.cos(high) * Math.sin(h), 0, 0],
        ),
        POLE,
        Math.sin(high),
      ),
    );
  // In winter the Sun of Geneva is low: raised a little, for its light.
  const sun = sunAt(Math.max(rise, 0.12), hour);

  // The sky's frame, its poles and the point of spring, to each of ours.
  const [ce, se] = [Math.cos(LEANS), Math.sin(LEANS)];
  /** To the Solar System's: x and z in the Earth's orbit, y its north. */
  const toOrbit: Mat3 = [1, 0, 0, 0, -se, ce, 0, ce, se];
  /** To the ground's of Geneva, at that hour. */
  const turn = right + hour;
  const [ct, st] = [Math.cos(turn), Math.sin(turn)];
  const toGround: Mat3 = [
    ...plus(scaled3(NOON, ct), [1, 0, 0], -st),
    ...plus(scaled3(NOON, st), [1, 0, 0], ct),
    ...POLE,
  ];

  /** From the middle of the Earth to an eye over a latitude, `aside` of the
   * meridian of Geneva. */
  const aboveGlobe = (over: number, aside: number): Vec3 =>
    plus(
      plus(scaled3(NOON, Math.cos(over) * Math.cos(aside)), [
        Math.cos(over) * Math.sin(aside),
        0,
        0,
      ]),
      POLE,
      Math.sin(over),
    );
  // The Solar System is turned so that its Sun is, from the Earth, where the
  // globe that comes next has its light from.
  const above = aboveGlobe(0.42, 0.42);
  const lit = applied(facing(scaled3(above, -1), POLE), sun);
  const faced = Math.atan2(-earthAt[2], -earthAt[0]) - Math.atan2(lit[2], lit[0]);

  const stretch = curve([-0.36, Math.log(0.32)], [0.24, 0], [0.7, 0.1], [1.36, Math.log(7)]);
  /** The hole is come to, from far enough to see a star go round it, then
   * left backward: nothing goes through it. */
  const depthOfHole = curve(
    [-0.36, Math.log(0.1)],
    [0.1, Math.log(0.71)],
    [0.5, Math.log(0.75)],
    [0.8, 0],
    [1.36, Math.log(0.1)],
  );
  let passage: Passage | null = null;
  /** When the star of now set out, whether the reader is there, and the time
   * of what turns around the hole. */
  let [began, leant, there] = [0, 0, false];
  /** When two protons set out to meet, and whether one is beside them. */
  let [met, close] = [0, false];
  let [spun, last] = [0, 0];
  /** The place of the ring, from 0 to 1 in a stop, less or more around it. */
  const inside = (place: number, id: string): number => {
    const [from, to] = places[id] ?? [0, 1];
    const middle = (from + to) / 2;
    const near = place - Math.round(place - middle);
    return (near - from) / (to - from);
  };

  const now = (place: number, hand: Hand): Now => {
    const { time, zoom, lean, view, shut, tall } = hand;
    // The ground is told twice: the fall from the Earth to the shore of the
    // lake, where a person takes over; then, after the proton, the machine that
    // sees smaller, come to on the ring later than its camera keeps it.
    const later = place > 0.645 && place < 0.78;
    const on = later ? Math.max(0.405, place - LATER) : Math.min(place, 0.425);
    // The shore, once its person can be drawn: its cloud hides the country
    // going, and it goes out as the print of her finger turns into matter.
    const { ready } = solid.shore;
    const stage = shoreAt(place);
    const shored = stage.seen * ready * shut;
    const clouded = stage.cloud * ready * shut;
    const covered = mix(smooth(0.403, 0.416, place), smooth(0.408, 0.413, place), ready);
    const come = later ? smooth(0.657, 0.677, place) : 1 - covered;
    const e = eyeAt(on);
    const wide = e.wide / zoom;
    const anchor: Vec3 = [e.x, e.y, e.z];

    // --- The views of the one camera, each from the ground of Geneva.
    const over = 0.42 + 0.35 * lean[1];
    const aside = 0.42 - lean[0];
    const above = aboveGlobe(over, aside);
    const globeView = facing(scaled3(above, -1), POLE);
    // Then it falls, ever steeper, on the roofs over the detector.
    const falls = 0.43 + 0.5 * smooth(0.4265, 0.4335, on);
    const groundView = turned(-(falls + lean[1] * 0.8), -(2.24 + lean[0]), 0);
    const pastMouth = Math.max(0, -26.5 - e.along);
    const beamWay = Math.atan2(BEAM[0], BEAM[2]) + pastMouth / 4243;
    const tunnelView = turned(
      -(0.05 + Math.max(-0.4, Math.min(0.5, lean[1]))),
      -(beamWay + 0.1 * Math.min(1, 8 / e.wide) ** 2 + Math.max(-1.1, Math.min(1.1, lean[0]))),
      0,
    );
    const hallView = turned(
      -(0.02 + Math.max(-0.5, Math.min(1.1, lean[1]))),
      -(beamWay + 0.17 + lean[0] + 0.05 * Math.sin(time * 0.11)),
      0,
    );
    const camera = between(
      between(between(globeView, groundView, e.landed), tunnelView, e.entered),
      hallView,
      e.arrived,
    );
    /** From metres around Geneva to before the eye. */
    const seenAt = (p: Vec3): Vec3 => {
      const q = applied(camera, plus(p, anchor, -1));
      return [q[0] / wide, q[1] / wide, q[2] / wide + AWAY];
    };
    const eyeOnGround = plus(anchor, applied(back(camera), [0, 0, -AWAY * wide]));

    // --- The Solar System, drawn to its own measure.
    const xs = inside(place, "soleil");
    const orbitView = turned(-(0.42 + lean[1] * 0.8), faced - lean[0], 0);
    const sizeOfAll = Math.exp(stretch(xs)) * zoom;
    const toEarth = smooth(0.42, 0.86, xs);
    const focus = scaled3(earthAt, toEarth);
    const inOrbit = (p: Vec3): Vec3 =>
      plus(scaled3(applied(orbitView, plus(p, focus, -1)), sizeOfAll), [0, 0, AWAY]);
    const sunBall = inOrbit([0, 0, 0]);
    const landing = smooth(0.35, 0.362, on);

    // --- The Earth.
    const big = EARTH / wide;
    const globe = mixed(inOrbit(earthAt), seenAt([0, -EARTH, 0]), landing);
    const upward = applied(camera, [0, 1, 0]);
    const fromSun = unit(plus(sunBall, globe, -1));
    const daylight = unit(mixed(fromSun, applied(camera, sun), smooth(0.342, 0.368, on)));

    // --- The quasar and its hole, one axis for both: along the jets as they
    // were seen, then upright, the disc almost edge on.
    const xq = inside(place, "quasar");
    const xh = inside(place, "trounoir");
    const axis = between(
      times(turned(0, 0, 1.13), turned(-(0.12 + lean[1] * 0.8), -(time * 0.03 + lean[0]), 0)),
      times(turned(0, 0, -0.24), turned(-(0.15 + lean[1] * 0.8), -(time * 0.012 + lean[0]), 0)),
      smooth(-0.35, 0.2, xh),
    );
    const reachOfJets = Math.exp(stretch(xq)) * 0.8 * zoom;
    const rs = 0.033 * Math.exp(depthOfHole(xh)) * zoom;
    // A star sets out when the reader comes, then another as soon as nothing
    // is left of it. It always comes from the same side of the picture.
    const span = passage?.span ?? 1;
    // Two protons set out as the reader comes, and meet a moment later.
    const xc = inside(place, "collision");
    const beside = xc > -0.04 && xc < 1.04;
    if (beside && !close) met = time + MEETING.first - MEETING.at;
    close = beside;
    const { every } = MEETING;
    const meeting = hand.still ? time % every : (((time - met) % every) + every) % every;
    const near = xh > -0.04 && xh < 1.2;
    if (near && (!there || time - began >= span)) [began, leant] = [time, lean[0]];
    there = near;
    const gone = hand.still ? 13.2 : time - began;
    const row = Math.max(0, Math.min(1, gone / span)) * ((passage?.high ?? 1) - 1);
    const told = (list: Float32Array | undefined, each: number, k: number): number => {
      const [i, g] = [Math.floor(row), row % 1];
      const [a, b] = [list?.[each * i + k] ?? 0, list?.[each * (i + 1) + k]];
      return a + ((b ?? a) - a) * g;
    };
    const fed = passage === null ? 0 : told(passage.feast, 1, 0);
    // What turns there turns faster than it did, and faster still when fed.
    spun += Math.max(0, time - last) * (3 + 2 * fed);
    last = time;
    const from = turned(0, (hand.still ? time : began) * 0.012 + leant, 0);
    const starway = scaled(times(axis, from), rs);
    const thing = (id: string): Thing => {
      const t = things[id];
      if (t === undefined) throw new Error(id);
      const base = { id, palette: t.palette, lit: t.lit, play: t.play, beat: t.beat ?? 0, over: 1 };
      switch (id) {
        case "quasar":
          return { ...base, way: scaled(axis, reachOfJets), from: [0, 0, AWAY] };
        case "trounoir":
          return {
            ...base,
            way: scaled(axis, 120 * rs),
            from: [0, 0, AWAY],
            beat: rs,
            star: { way: starway, at: gone / span },
          };
        case "soleil":
          return { ...base, way: scaled(orbitView, sizeOfAll), from: inOrbit([0, 0, 0]) };
        case "terre": {
          // Its x toward the Sun, its y the magnetic north, 11° from the axis.
          const toSun = applied(back(camera), daylight);
          const north = unit(plus(POLE, [0.18, 0.06, 0]));
          const side = unit(cross(toSun, north));
          const x = cross(north, side);
          const own: Mat3 = [...x, ...north, ...side];
          return {
            ...base,
            way: scaled(times(camera, own), 16 * big),
            from: globe,
            lit: t.lit * (1 - 0.8 * smooth(0.39, 0.404, on)),
          };
        }
        case "cern":
          return {
            ...base,
            way: scaled(camera, 48000 / wide),
            from: seenAt([0, 0, 0]),
            over: 3,
          };
        case "tunnel": {
          const ahead = e.along + 8;
          const gone = Math.max(0, -26.5 - ahead);
          const lean_ = -gone / 4243;
          const own = times(MACHINE, [1, 0, lean_, 0, 1, 0, -lean_, 0, 1]);
          const middle = plus(plus(HALL, BEAM, ahead), INWARD, (gone * gone) / 8486);
          return {
            ...base,
            way: scaled(times(camera, own), 64 / wide),
            from: seenAt(middle),
            over: 1.9,
          };
        }
        case "detecteur":
          return {
            ...base,
            way: scaled(times(camera, MACHINE), 50 / wide),
            from: seenAt(HALL),
            beat: beat(time),
            over: 1.3,
          };
        default: {
          const x = inside(place, id);
          const own = t.facing
            ? times(turned(0, time * SWAY, 0), turned(t.tilt, 0, t.roll))
            : turned(t.tilt, time * 0.05 * t.spin, t.roll);
          const size = Math.exp(stretch(x)) * t.size * zoom;
          let from: Vec3 = [0, 0, AWAY];
          if (id === "humain") {
            // The person is left through a hand, brought to the middle; its
            // depth is kept, or the dive would push the person back.
            const there = scaled3(PERSON_HAND, -size * smooth(0.55, 1, x));
            const [right, up] = applied(times(view, own), there);
            from = [right, up, AWAY];
          }
          if (id === "main") {
            // The hand is left through the tip of its forefinger.
            const there = scaled3(FINGERTIP, -size * smooth(0.55, 1, x));
            from = plus(applied(times(view, own), there), [0, 0, AWAY]);
          }
          if (id === "galaxie") {
            // The dive goes to the Sun, 8.2 kpc from the middle of 38.
            const there = scaled3(SUN_IN_GALAXY, -size * smooth(0.45, 0.95, x));
            from = plus(applied(times(view, own), there), [0, 0, AWAY]);
          }
          // She stands for her points once she is there; the fingertip's come
          // back as its print goes.
          const stood =
            id === "humain" || id === "main"
              ? 1
              : id === "peau"
                ? 1 - smooth(0.476, 0.486, place)
                : 0;
          return {
            ...base,
            lit: base.lit * (1 - stood * ready * shut),
            way: scaled(times(view, own), size),
            from,
            beat:
              id === "collision"
                ? meeting / MEETING.every
                : id === "trame"
                  ? Math.max(0, Math.min(1, (x + 0.1) / 0.95))
                  : base.beat,
          };
        }
      }
    };

    // --- What is solid, how much of each has gathered.
    const disc =
      smooth(-0.05, 0.28, inside(place, "galaxie")) *
      (1 - smooth(0.72, 1.05, inside(place, "galaxie"))) *
      shut;
    const jetted = smooth(-0.15, 0.25, xq) * (1 - smooth(0.78, 1.12, xq)) * shut;
    const holed = smooth(-0.32, 0.02, xh) * (1 - smooth(0.85, 1.25, xh)) * shut;
    const xl = inside(place, "lumiere");
    const firstly = smooth(0.02, 0.34, xl) * (1 - smooth(0.68, 0.96, xl)) * shut;
    const starry = smooth(0.312, 0.332, place) * (1 - smooth(0.396, 0.408, place)) * shut;
    const system = smooth(0.318, 0.333, place) * (1 - smooth(0.358, 0.372, place)) * shut;
    // The globe has the sky of the country: both go together.
    const entered = 1 - smooth(0.4325, 0.4352, on);
    const earthly = smooth(0.32, 0.334, on) * entered * come * shut;
    const country = smooth(0.396, 0.409, on) * entered * come * shut;
    const tunnelled = smooth(0.4305, 0.4365, on) * (1 - smooth(0.4625, 0.4685, on)) * come * shut;
    const hall = smooth(0.4585, 0.4675, on) * (1 - smooth(0.4895, 0.4945, on)) * come * shut;
    const any = Math.max(
      starry * 0.5,
      system,
      earthly,
      tunnelled,
      hall,
      holed * 0.9,
      jetted * 0.3,
      firstly * 0.6,
      shored,
    );

    const names: Name[] = [];
    const held = (x: number): number => smooth(0.22, 0.36, x) * (1 - smooth(0.62, 0.74, x));
    if (firstly > 0) {
      // Beside the ball, under it on a phone.
      const { from, way } = thing("lumiere");
      const r = 0.419 * Math.hypot(way[0] ?? 0, way[1] ?? 0, way[2] ?? 0);
      const limb = (r * AWAY) / Math.sqrt(Math.max(AWAY * AWAY - r * r, 0.01));
      names.push({
        text: tr("Map by the Planck satellite", "Carte du satellite Planck"),
        at: plus(from, tall ? [-0.17, -limb - 0.035, 0] : [limb * 0.8, -limb * 0.62, 0]),
        seen: held(xl),
      });
    }
    if (jetted > 0) {
      const n = held(xq);
      const at = (y: number, z: number): Vec3 =>
        plus(scaled3(applied(axis, [0, y, 0]), reachOfJets), [0, z, AWAY]);
      names.push({ text: tr("Black hole", "Trou noir"), at: at(0, -0.035), seen: n });
      names.push({ text: "Jet", at: at(0.19, 0), seen: n });
      names.push({
        text: tr("Cloud of 500,000 light‑years", "Nuage de 500 000 années‑lumière"),
        at: at(-0.37, 0),
        seen: n,
      });
    }
    if (holed > 0) {
      const n = held(xh);
      const at = (p: Vec3): Vec3 => plus(scaled3(applied(axis, p), rs), [0, 0, AWAY]);
      // The side of the disc that comes toward the eye.
      const eye = applied(back(axis), [0, 0, -1]);
      const side = unit([-eye[2], 0, eye[0]]);
      // The star first; what is always there is named once it is gone.
      const quiet = passage === null ? n : n * smooth(15, 16.5, gone);
      names.push({ text: tr("Shadow", "Ombre"), at: at([0, 0, 0]), seen: quiet });
      names.push({
        text: tr("Comes toward us", "Vient vers nous"),
        at: at(scaled3(side, 10.5)),
        seen: quiet,
      });
      names.push({
        text: tr("Moves away", "S’éloigne"),
        at: at(scaled3(side, -10.5)),
        seen: quiet,
      });
      const starAt = (k: number, below: number): Vec3 =>
        plus(applied(starway, [0, 1, 2].map((x) => told(passage?.ways, 6, 3 * k + x)) as Vec3), [
          0,
          -below * rs,
          AWAY,
        ]);
      const starred = passage === null ? 0 : smooth(-0.1, 0.1, xh) * (1 - smooth(0.8, 0.95, xh));
      names.push({
        text: tr("Giant star", "Étoile géante"),
        at: starAt(0, 2.6),
        seen: starred * smooth(0.6, 1.6, gone) * (1 - smooth(3.6, 4.4, gone)),
      });
      names.push({
        text: tr("Torn star", "Étoile déchirée"),
        at: starAt(0, 2.6),
        seen: starred * smooth(6, 7, gone) * (1 - smooth(9.4, 10.4, gone)),
      });
    }
    const calmly = (from: number, to: number): number =>
      smooth(from, from + 0.006, on) * (1 - smooth(to - 0.006, to, on));
    if (system > 0) {
      const s = calmly(0.326, 0.351);
      names.push({ text: tr("Sun", "Soleil"), at: inOrbit([0, -0.045, 0]), seen: s });
      for (const [i, p] of planets.entries())
        names.push({
          text: PLANET_NAMES[i] ?? "",
          at: plus(inOrbit(p), [0, -((RADII[i] ?? 0) + 0.016) * sizeOfAll, 0]),
          seen: s,
        });
    }
    if (disc > 0)
      names.push(
        {
          text: tr("Central black hole", "Trou noir central"),
          at: thing("galaxie").from,
          seen: calmly(0.292, 0.31),
        },
        {
          text: tr("We are here", "Nous sommes ici"),
          at: plus(thing("galaxie").from, applied(thing("galaxie").way, SUN_IN_GALAXY)),
          seen: calmly(0.292, 0.316),
        },
      );
    if (earthly > 0) {
      names.push({ text: tr("Geneva", "Genève"), at: seenAt([0, 0, 0]), seen: calmly(0.385, 0.4) });
      const n = later ? calmly(0.4125, 0.4275) : calmly(0.396, 0.41);
      // On the way down, the country alone: the machine is come to later.
      for (const [text, x, y, z] of later ? [...DETECTORS, ...LANDMARKS] : LANDMARKS)
        names.push({ text, at: seenAt([x, y, z]), seen: n });
    }
    if (tunnelled > 0) {
      const n = calmly(0.443, 0.456);
      const at = (x: number, y: number, z: number): Vec3 => {
        const gone = Math.max(0, -26.5 - x);
        return seenAt(
          plus(plus(plus(HALL, BEAM, x), [0, 1, 0], y), INWARD, z + (gone * gone) / 8486),
        );
      };
      names.push({
        text: tr("Magnet, −271 °C", "Aimant, −271 °C"),
        at: at(e.along + 5.5, 0.52, 0),
        seen: n,
      });
      names.push({ text: tr("Helium", "Hélium"), at: at(e.along + 7, 0.85, -0.82), seen: n });
    }
    if (hall > 0) {
      const n = calmly(0.4685, 0.482);
      const at = (x: number, y: number, z: number): Vec3 =>
        seenAt(plus(plus(plus(HALL, BEAM, x), [0, 1, 0], y), INWARD, z));
      names.push({ text: tr("A person", "Une personne"), at: at(-13.1, -2.5, 0.12), seen: n });
      names.push({ text: "Collision", at: at(0, 0.9, 0), seen: n });
      names.push({
        text: tr("Toroid magnet", "Aimant toroïdal"),
        at: at(-11.4, 3.6, 8.7),
        seen: n,
      });
    }

    const written = held(inside(place, "adn")) * shut;
    if (written > 0) {
      const { from, way } = thing("adn");
      for (const [text, p] of letters)
        names.push({ text, at: plus(applied(way, p), from), seen: written });
    }

    const draw = (v: View): void => {
      const fromSky = between(
        times(orbitView, toOrbit),
        times(camera, toGround),
        smooth(0.345, 0.372, on),
      );
      if (starry > 0.003) solid.sky(v, starry, fromSky, back(fromSky), time);
      if (firstly > 0.003) {
        const l = thing("lumiere");
        const size = Math.hypot(l.way[0] ?? 0, l.way[1] ?? 0, l.way[2] ?? 0);
        solid.first(v, firstly, l.from, 0.419 * size, back(scaled(l.way, 1 / size)));
      }
      if (jetted > 0.003) solid.jets(v, jetted, scaled(axis, reachOfJets), [0, 0, AWAY]);
      if (holed > 0.003) solid.hole(v, holed, [0, 0, AWAY], rs, back(axis), spun, fed);
      if (disc > 0.003) {
        const g = thing("galaxie");
        solid.plate(v, disc, g.way, g.from);
      }
      if (system > 0.003) {
        // The far ones first.
        const bodies: [number, () => void][] = planets.flatMap((p, i) => {
          if (i === 2) return [];
          const centre = inOrbit(p);
          const ball: Ball = {
            face: `planet-${PLANETS[i] ?? ""}`,
            centre,
            r: (RADII[i] ?? 0.01) * sizeOfAll,
            back: back(times(orbitView, turned(TILTS[i] ?? 0, time * 0.12 + i, 0))),
            gas: i === 1 || i > 3 ? 1 : 0,
            ringed: i === 5,
            plain: PLAIN[i] ?? [0.5, 0.5, 0.5],
          };
          return [
            [
              centre[2],
              (): void => {
                solid.ball(v, system, ball, sunBall);
              },
            ],
          ];
        });
        bodies.push([
          sunBall[2],
          (): void => {
            solid.sun(v, system, sunBall, 0.034 * sizeOfAll, back(orbitView), time);
          },
        ]);
        for (const [z, show] of bodies.sort((a, b) => b[0] - a[0])) if (z > -0.5) show();
      }
      if (earthly > 0.003) {
        // The Moon, its size true, nearer than it is.
        const moonly = smooth(0.358, 0.37, on) * (1 - smooth(0.392, 0.4, on)) * come * shut;
        if (moonly > 0.003) {
          const r = 0.2725 * big;
          const centre = plus(globe, [-1.75 * big, 0.95 * big, 2.6 * big]);
          const moon: Ball = {
            face: "planet-moon",
            centre,
            r,
            // It always shows the Earth the same face.
            back: shown(centre),
            gas: 0,
            ringed: false,
            plain: [0.36, 0.35, 0.34],
          };
          solid.ball(v, moonly, moon, plus(centre, daylight, 1000));
        }
        // Under the country it sinks: a lake or a valley is lower than the
        // detector's ground, and the globe would hide it.
        const round = big - (700 * smooth(0.396, 0.403, on)) / wide;
        solid.globe(
          v,
          {
            seen: earthly,
            at: plus(globe, upward, round),
            up: upward,
            east: applied(camera, [1, 0, 0]),
            north: applied(camera, [0, 0, 1]),
            sun: daylight,
            big: round,
            cloudy: 1 - smooth(0.392, 0.402, on),
            low: smooth(0.39, 0.405, on),
          },
          time,
        );
      }
      // Along the tunnel and across it. The rock is seen from the ground to the
      // tunnel, then beside the cavern, whose near wall is left out.
      const along = back(MACHINE);
      const before = -26.5 - applied(along, plus(eyeOnGround, HALL, -1))[0];
      const buried = Math.max(
        smooth(0.4335, 0.4352, on) * (1 - smooth(0.4375, 0.4395, on)) * come * shut,
        hall * smooth(0, 1.5, before),
      );
      if (buried > 0.003) {
        solid.rock(
          v,
          buried,
          times(along, back(camera)),
          applied(along, eyeOnGround),
          applied(along, HALL),
        );
      }
      if (country > 0.003)
        solid.country(
          v,
          {
            seen: country,
            turn: camera,
            shift: plus(applied(back(camera), [0, 0, AWAY]), anchor, -1 / wide),
            scale: 1 / wide,
            tall: 1.5 * smooth(0.396, 0.41, on),
            ringed: later ? smooth(0.4, 0.409, on) : 0,
            sun,
            eye: eyeOnGround,
          },
          time,
        );
      const local = times(camera, MACHINE);
      const machine = {
        turn: local,
        shift: applied(back(local), seenAt(HALL)),
        scale: 1 / wide,
        eye: applied(back(MACHINE), plus(eyeOnGround, HALL, -1)),
        flash: 90 * Math.exp(-7 * beat(time)),
      };
      if (hall > 0.003) solid.machine.draw(v, "hall", { ...machine, seen: hall, under: false });
      if (tunnelled > 0.003)
        solid.machine.draw(v, "tunnel", {
          ...machine,
          seen: tunnelled,
          under: country > 0.003,
        });
      if (shored > 0.003 || clouded > 0.003)
        solid.shore.draw(v, {
          place,
          lean,
          zoom,
          time: hand.still ? 8 : time,
          seen: shored,
          cloud: clouded,
        });
    };
    return {
      thing,
      solid: any,
      film: Math.max(tunnelled, hall, shored, clouded),
      names,
      star: near ? { gone, fed } : { gone: 0, fed: 0 },
      meeting,
      draw:
        Math.max(any, disc, jetted, clouded) > 0.003
          ? { draw, fine: Math.max(country, tunnelled, hall, shored) > 0.003 }
          : null,
    };
  };
  return {
    now,
    passes: (star) => {
      passage = star;
    },
  };
}

/** Where the Sun is in the picture of the galaxy. */
const SUN_IN_GALAXY: Vec3 = [0, 0, -0.2155];
/** The pad of the hand's forefinger, as matter.peras lays it. */
const FINGERTIP: Vec3 = [0.113, 0.295, -0.05];
/** The person's right hand, as matter.peras lays it. */
const PERSON_HAND: Vec3 = [-0.135, 0.077, -0.14];
/** A collision every three seconds and a half: how far the last is gone. */
const beat = (time: number): number => (time / 3.6) % 1;
/** Seen from the nearest, two protons meet: how many seconds from one meeting to
 * the next, when in that time they meet, and how long after one comes there the
 * first time is. */
export const MEETING = { every: 5.2, at: 0.42 * 5.2, first: 4.2 };
/** Seconds the star takes to be nearest to the hole, as tear.peras lays it. */
export const NEAREST = 4.7;
/** A ball whose first meridian looks at the eye. */
function shown(centre: Vec3): Mat3 {
  const f = facing(centre, [0.15, 1, 0]);
  return [0, 3, 6].flatMap((k) => [-(f[k + 2] ?? 0), f[k + 1] ?? 0, f[k] ?? 0]);
}
const scaled3 = (a: Vec3, by: number): Vec3 => [a[0] * by, a[1] * by, a[2] * by];
/** Names of the country, in metres east, up, north of the ring's middle. */
/** The experiments around the ring, named when the machine is come to. */
const DETECTORS: [string, number, number, number][] = [
  ["ATLAS", -820, 260, -4080],
  ["CMS", 840, 340, 4120],
  ["ALICE", -3530, 280, -2330],
  ["LHCb", 2360, 210, -3460],
];
/** The country around Geneva, seen at both passes. */
const LANDMARKS: [string, number, number, number][] = [
  [tr("Geneva", "Genève"), 6200, 200, -7700],
  [tr("Lake Geneva", "Lac Léman"), 11800, 0, 700],
  ["Salève", 9000, 1700, -17500],
  ["Mont Blanc", 61600, 6900, -49000],
];
