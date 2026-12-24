import * as matter from "./matter.peras";
import { eyeAt } from "./path.apeiron";
import type { Name } from "./names.ts";
import type { Picture, Thing, View } from "./scene.ts";
import { EARTH, HOME, type Ball, type Solids } from "./solid.ts";
import {
  applied,
  back,
  between,
  cross,
  curve,
  facing,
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

// The things of today, from the Milky Way to the Higgs field: how each is
// lit and turned, what of it is solid, and the one camera that falls from the
// Solar System to the visitor of the detector.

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
  /** How its points move, by a number `thing` of scene.ts knows. */
  play: number;
  beat?: number;
  /** The gas between its points. */
  gas: number;
}
const rgb = (...c: Vec3[]): Float32Array => Float32Array.from(c.flat());

export const things: Record<string, Kind> = {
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
    palette: rgb([0.42, 0.78, 1], [0.4, 0.7, 1], [0.9, 0.84, 0.74], [1, 0.7, 0.5], [1, 0.62, 0.4]),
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
};

const PLANETS = ["mercury", "venus", "", "mars", "jupiter", "saturn", "uranus", "neptune"];
/** The photographs each stop needs beside it. */
export const PHOTOS: Record<string, string[]> = {
  toile: ["galaxies"],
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
  ],
  cern: ["earth-day", "earth-shape", "europe", "alps", "geneva", "geneva-wide", "geneva-shape"],
};
/** And the machines. */
export const FACES: Record<string, ("tunnel" | "detector")[]> = {
  cern: ["tunnel"],
  tunnel: ["tunnel", "detector"],
  detecteur: ["tunnel", "detector"],
};

/** Where the ring's places of these stops are. */
const PLACE = {
  galaxie: [0.28, 0.32],
  soleil: [0.32, 0.36],
  vous: [0.488, 0.53],
  adn: [0.53, 0.595],
  atome: [0.595, 0.665],
  proton: [0.665, 0.745],
  collision: [0.745, 0.835],
  higgs: [0.835, 0.95],
} as const;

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
const FRENCH = ["Mercure", "Vénus", "Terre", "Mars", "Jupiter", "Saturne", "Uranus", "Neptune"];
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

export interface Hand {
  yaw: number;
  pitch: number;
  zoom: number;
  lean: [number, number];
  time: number;
  view: Mat3;
  /** What the open cone leaves of the solids. */
  shut: number;
}
export interface Now {
  thing(id: string): Thing;
  /** How much of the picture is solid, 0 to 1. */
  solid: number;
  draw: Picture["solid"];
  names: Name[];
}

export function today(solid: Solids): (place: number, hand: Hand) => Now {
  const days = (Date.now() - Date.UTC(2000, 0, 1, 12)) / DAY;
  const held = matter.__perasHeap.array("f32", 24);
  matter.planets(held, days);
  const planets = Array.from({ length: 8 }, (_, i) => {
    const v = held.view();
    return [v[3 * i] ?? 0, v[3 * i + 1] ?? 0, v[3 * i + 2] ?? 0] as Vec3;
  });
  held.release();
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
  /** The place of the ring, from 0 to 1 in a stop, less or more around it. */
  const inside = (place: number, [from, to]: readonly [number, number]): number => {
    const middle = (from + to) / 2;
    const near = place - Math.round(place - middle);
    return (near - from) / (to - from);
  };

  return (place, hand) => {
    const { time, zoom, lean, view, shut } = hand;
    const e = eyeAt(place);
    const wide = e.wide / zoom;
    const anchor: Vec3 = [e.x, e.y, e.z];

    // --- The views of the one camera, each from the ground of Geneva.
    const over = 0.42 + 0.35 * lean[1];
    const aside = 0.42 - lean[0];
    const above = aboveGlobe(over, aside);
    const globeView = facing(scaled3(above, -1), POLE);
    const groundView = turned(-(0.43 + lean[1] * 0.8), -(2.24 + lean[0]), 0);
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
    const xs = inside(place, PLACE.soleil);
    const orbitView = turned(-(0.42 + lean[1] * 0.8), faced - lean[0], 0);
    const sizeOfAll = Math.exp(stretch(xs)) * zoom;
    const toEarth = smooth(0.42, 0.86, xs);
    const focus = scaled3(earthAt, toEarth);
    const inOrbit = (p: Vec3): Vec3 =>
      plus(scaled3(applied(orbitView, plus(p, focus, -1)), sizeOfAll), [0, 0, AWAY]);
    const sunBall = inOrbit([0, 0, 0]);
    const landing = smooth(0.35, 0.362, place);

    // --- The Earth.
    const big = EARTH / wide;
    const globe = mixed(inOrbit(earthAt), seenAt([0, -EARTH, 0]), landing);
    const upward = applied(camera, [0, 1, 0]);
    const fromSun = unit(plus(sunBall, globe, -1));
    const daylight = unit(mixed(fromSun, applied(camera, sun), smooth(0.342, 0.368, place)));

    const thing = (id: string): Thing => {
      const t = things[id];
      if (t === undefined) throw new Error(id);
      const base = { id, palette: t.palette, lit: t.lit, play: t.play, beat: t.beat ?? 0, over: 1 };
      switch (id) {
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
            lit: t.lit * (1 - 0.8 * smooth(0.39, 0.404, place)),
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
          const x = inside(place, PLACE[id as keyof typeof PLACE]);
          const own = turned(t.tilt, time * 0.05 * t.spin, t.roll);
          const size = Math.exp(stretch(x)) * t.size * zoom;
          let from: Vec3 = [0, 0, AWAY];
          if (id === "galaxie") {
            // The dive goes to the Sun, 8.2 kpc from the middle of 38.
            const there = scaled3(SUN_IN_GALAXY, -size * smooth(0.45, 0.95, x));
            from = plus(applied(times(view, own), there), [0, 0, AWAY]);
          }
          return {
            ...base,
            way: scaled(times(view, own), size),
            from,
            beat: id === "collision" ? (time / 5.2) % 1 : base.beat,
          };
        }
      }
    };

    // --- What is solid, how much of each has gathered.
    const disc =
      smooth(-0.05, 0.28, inside(place, PLACE.galaxie)) *
      (1 - smooth(0.72, 1.05, inside(place, PLACE.galaxie))) *
      shut;
    const starry = smooth(0.312, 0.332, place) * (1 - smooth(0.396, 0.408, place)) * shut;
    const system = smooth(0.318, 0.333, place) * (1 - smooth(0.358, 0.372, place)) * shut;
    const earthly = smooth(0.32, 0.334, place) * (1 - smooth(0.4285, 0.4345, place)) * shut;
    const country = smooth(0.396, 0.409, place) * (1 - smooth(0.4305, 0.4372, place)) * shut;
    const tunnelled = smooth(0.428, 0.4365, place) * (1 - smooth(0.4625, 0.4685, place)) * shut;
    const hall = smooth(0.4585, 0.4675, place) * (1 - smooth(0.4895, 0.4945, place)) * shut;
    const any = Math.max(starry * 0.5, system, earthly, tunnelled, hall);

    const names: Name[] = [];
    const calmly = (from: number, to: number): number =>
      smooth(from, from + 0.006, place) * (1 - smooth(to - 0.006, to, place));
    if (system > 0) {
      const s = calmly(0.326, 0.351);
      names.push({ text: "Soleil", at: inOrbit([0, -0.045, 0]), seen: s });
      for (const [i, p] of planets.entries())
        names.push({
          text: FRENCH[i] ?? "",
          at: plus(inOrbit(p), [0, -((RADII[i] ?? 0) + 0.016) * sizeOfAll, 0]),
          seen: s,
        });
    }
    if (disc > 0)
      names.push({
        text: "Nous sommes ici",
        at: plus(thing("galaxie").from, applied(thing("galaxie").way, SUN_IN_GALAXY)),
        seen: calmly(0.292, 0.316),
      });
    if (earthly > 0) {
      names.push({ text: "Genève", at: seenAt([0, 0, 0]), seen: calmly(0.385, 0.4) });
      const n = calmly(0.4125, 0.4275);
      for (const [text, x, y, z] of PLACES) names.push({ text, at: seenAt([x, y, z]), seen: n });
    }
    if (tunnelled > 0) {
      const n = calmly(0.443, 0.456);
      const at = (x: number, y: number, z: number): Vec3 => {
        const gone = Math.max(0, -26.5 - x);
        return seenAt(
          plus(plus(plus(HALL, BEAM, x), [0, 1, 0], y), INWARD, z + (gone * gone) / 8486),
        );
      };
      names.push({ text: "Aimant, −271 °C", at: at(e.along + 5.5, 0.52, 0), seen: n });
      names.push({ text: "Hélium", at: at(e.along + 7, 0.85, -0.82), seen: n });
    }
    if (hall > 0) {
      const n = calmly(0.4685, 0.482);
      const at = (x: number, y: number, z: number): Vec3 =>
        seenAt(plus(plus(plus(HALL, BEAM, x), [0, 1, 0], y), INWARD, z));
      names.push({ text: "Vous", at: at(-13.6, -2.4, 0.12), seen: n });
      names.push({ text: "Collision", at: at(0, 0.9, 0), seen: n });
      names.push({ text: "Aimant toroïdal", at: at(-10.9, 7.6, 7.6), seen: n });
    }

    const draw = (v: View): void => {
      const fromSky = between(
        times(orbitView, toOrbit),
        times(camera, toGround),
        smooth(0.345, 0.372, place),
      );
      if (starry > 0.003) solid.sky(v, starry, fromSky, back(fromSky), time);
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
        const moonly = smooth(0.358, 0.37, place) * (1 - smooth(0.392, 0.4, place)) * shut;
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
        solid.globe(
          v,
          {
            seen: earthly,
            at: plus(globe, upward, big),
            up: upward,
            east: applied(camera, [1, 0, 0]),
            north: applied(camera, [0, 0, 1]),
            sun: daylight,
            big,
            cloudy: 1 - smooth(0.392, 0.402, place),
            low: smooth(0.39, 0.405, place),
          },
          time,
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
            tall: 1.5 * smooth(0.396, 0.41, place),
            ringed: smooth(0.4, 0.409, place),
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
        flash: 1.6 * Math.exp(-6 * beat(time)),
      };
      if (hall > 0.003)
        solid.machine(v, "detector", { ...machine, seen: hall, under: false }, time);
      if (tunnelled > 0.003)
        solid.machine(v, "tunnel", { ...machine, seen: tunnelled, under: country > 0.003 }, time);
    };
    return {
      thing,
      solid: any,
      names,
      draw:
        Math.max(any, disc) > 0.003
          ? { draw, fine: Math.max(country, tunnelled, hall) > 0.003 }
          : null,
    };
  };
}

/** Where the Sun is in the picture of the galaxy. */
const SUN_IN_GALAXY: Vec3 = [0, 0, -0.2155];
/** A collision every three seconds and a half: how far the last is gone. */
const beat = (time: number): number => (time / 3.6) % 1;
/** A ball whose first meridian looks at the eye. */
function shown(centre: Vec3): Mat3 {
  const f = facing(centre, [0.15, 1, 0]);
  return [0, 3, 6].flatMap((k) => [-(f[k + 2] ?? 0), f[k + 1] ?? 0, f[k] ?? 0]);
}
const scaled3 = (a: Vec3, by: number): Vec3 => [a[0] * by, a[1] * by, a[2] * by];
/** Names of the country, in metres east, up, north of the ring's middle. */
const PLACES: [string, number, number, number][] = [
  ["ATLAS", -820, 260, -4080],
  ["CMS", 840, 340, 4120],
  ["ALICE", -3530, 280, -2330],
  ["LHCb", 2360, 210, -3460],
  ["Genève", 6200, 200, -7700],
  ["Lac Léman", 11800, 0, 700],
  ["Salève", 9000, 1700, -17500],
  ["Mont Blanc", 61600, 6900, -49000],
];
