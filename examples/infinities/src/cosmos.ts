import * as peras from "./universe.peras";
import type { PerasArray } from "./universe.peras";

// The universe, computed once in Peras: a cube of space that keeps its share
// of matter, followed from 65 million years to today.

/** Points on a side of the cube, and as many cells of the mesh. */
export const N = 64;
export const COUNT = N * N * N;
/** The cube's side today, in millions of parsecs. */
export const SIDE = 150;
/** The scale factor gravity's computation starts at; before it, the ripples
 * are small and only grow, all alike. */
export const START = 0.04;
const STEPS = 40;
/** Steps between two states kept for the timeline. */
const KEPT = 2;

type Floats = PerasArray<"f32">;
const heap = peras.__perasHeap;
const floats = (n: number): Floats => heap.array("f32", n);

/** A state kept: its scale factor and four numbers of 16 bits a point. */
export interface Snapshot {
  a: number;
  data: Uint16Array;
}

export interface Fields {
  x: Floats;
  y: Floats;
  z: Floats;
  px: Floats;
  py: Floats;
  pz: Floats;
  re: Floats;
  im: Floats;
  gx: Floats;
  gy: Floats;
  gz: Floats;
  br: Floats;
  bi: Floats;
  cosine: Floats;
  sine: Floats;
}

/** The computation, a state at a time, so that the page breathes between. */
export function* universe(
  seed: number,
): Generator<Snapshot, { ripples: Uint8Array; cluster: [number, number, number]; fields: Fields }> {
  const all = (): Floats => floats(COUNT);
  const f: Fields = {
    x: all(),
    y: all(),
    z: all(),
    px: all(),
    py: all(),
    pz: all(),
    re: all(),
    im: all(),
    gx: all(),
    gy: all(),
    gz: all(),
    br: floats(N * N),
    bi: floats(N * N),
    cosine: floats(N / 2),
    sine: floats(N / 2),
  };
  const fourier = (re: Floats, im: Floats, way: number): void => {
    peras.fourier(re, im, f.br, f.bi, f.cosine, f.sine, N, way);
  };
  peras.turns(f.cosine, f.sine, N);
  peras.draws(f.re, f.im, COUNT, seed);
  fourier(f.re, f.im, -1);
  peras.colour(f.re, f.im, N, SIDE / N);
  peras.displace(f.re, f.im, f.gx, f.gy, N, 0, 1);
  fourier(f.gx, f.gy, 1);
  peras.start(f.x, f.px, f.gx, N, 0, START);
  peras.start(f.y, f.py, f.gy, N, 1, START);
  peras.displace(f.re, f.im, f.gx, f.gy, N, 2, 3);
  fourier(f.gx, f.gy, 1);
  peras.start(f.z, f.pz, f.gx, N, 2, START);
  // The first ripples, where each point starts: 128 the mean.
  const linear = f.gy.view();
  let spread = 0;
  for (const d of linear) spread += d * d;
  spread = Math.sqrt(spread / COUNT);
  const ripples = Uint8Array.from(linear, (d) =>
    Math.max(0, Math.min(255, 128 + (42 * d) / spread)),
  );

  const packed = heap.array("u16", 4 * COUNT);
  const da = (1 - START) / STEPS;
  let a = START;
  for (let step = 0; ; step++) {
    peras.deposit(f.x, f.y, f.z, f.re, f.im, COUNT, N);
    if (step % KEPT === 0) {
      peras.pack(f.x, f.y, f.z, f.re, packed, COUNT, N);
      yield { a, data: packed.view().slice() };
    }
    if (step === STEPS) break;
    fourier(f.re, f.im, -1);
    peras.potential(f.re, f.im, N, a);
    fourier(f.re, f.im, 1);
    peras.pull(f.re, f.gx, f.gy, f.gz, N);
    const kick = peras.weight(a) * (step === 0 ? da / 2 : da);
    const middle = a + da / 2;
    const drift = (peras.weight(middle) / (middle * middle)) * da;
    peras.move(f.x, f.y, f.z, f.px, f.py, f.pz, f.gx, f.gy, f.gz, COUNT, N, kick, drift);
    a += da;
  }
  const at = peras.heaviest(f.re, N);
  const cell = (i: number): number => ((i % N) + 0.5) / N;
  return {
    ripples,
    cluster: [cell(at), cell(Math.floor(at / N)), cell(Math.floor(at / N / N))],
    fields: f,
  };
}

/** The colour of a body at `kelvin`, its light seen by an eye: Planck's law
 * through the eye's three responses (Wyman, Sloan and Shirley, 2013), as
 * linear red, green and blue, the brightest 1. */
export function glow(kelvin: number): [number, number, number] {
  const bell = (l: number, m: number, below: number, above: number): number =>
    Math.exp(-0.5 * ((l - m) * (l < m ? below : above)) ** 2);
  let [x, y, z] = [0, 0, 0];
  for (let l = 380; l <= 780; l += 5) {
    const m = l * 1e-9;
    // Over its value at 560 nm, so that no exponential is out of reach.
    const e = 0.01438777 / kelvin;
    const power = (560 / l) ** 5 * (Math.expm1(e / 560e-9) / Math.expm1(e / m));
    const light = Number.isFinite(power) ? power : (560 / l) ** 5 * Math.exp(e / 560e-9 - e / m);
    x +=
      light *
      (1.056 * bell(l, 599.8, 0.0264, 0.0323) +
        0.362 * bell(l, 442, 0.0624, 0.0374) -
        0.065 * bell(l, 501.1, 0.049, 0.0382));
    y += light * (0.821 * bell(l, 568.8, 0.0213, 0.0247) + 0.286 * bell(l, 530.9, 0.0613, 0.0322));
    z += light * (1.217 * bell(l, 437, 0.0845, 0.0278) + 0.681 * bell(l, 459, 0.0385, 0.0725));
  }
  const rgb = [
    3.2406 * x - 1.5372 * y - 0.4986 * z,
    -0.9689 * x + 1.8758 * y + 0.0415 * z,
    0.0557 * x - 0.204 * y + 1.057 * z,
  ].map((c) => Math.max(0, c));
  const most = Math.max(...rgb, 1e-9);
  return [(rgb[0] ?? 0) / most, (rgb[1] ?? 0) / most, (rgb[2] ?? 0) / most];
}

/** Closed strings that vibrate: `count` loops of `points` points. */
export function vibrating(count: number, points: number): (time: number) => Float32Array {
  const out = floats(3 * count * points);
  return (time) => {
    peras.strings(out, count, points, time);
    return out.view();
  };
}

export const { age, scaleAt } = peras;
