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
/** States kept for the timeline, after the first. */
const STATES = 20;
/** Steps from one state to the next; twice as many to the first, when the
 * universe grows the fastest: gravity is then right to 1 %, not to 1.5. */
const steps = (state: number): number => (state === 0 ? 4 : 2);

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

/** The computation, a state at a time, so that the page breathes between.
 * `height` is that of the ripples, 1 the universe's: where they are small, how
 * they grow is known exactly. */
export function* universe(
  seed: number,
  height = 1,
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
  if (height !== 1)
    for (const part of [f.re.view(), f.im.view()]) part.set(part.map((v) => v * height));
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
  let a = START;
  let before = 0;
  for (let state = 0; ; state++) {
    peras.deposit(f.x, f.y, f.z, f.re, f.im, COUNT, N);
    peras.pack(f.x, f.y, f.z, f.re, packed, COUNT, N);
    yield { a, data: packed.view().slice() };
    if (state === STATES) break;
    const da = (1 - START) / STATES / steps(state);
    for (let step = 0; step < steps(state); step++) {
      if (step > 0) peras.deposit(f.x, f.y, f.z, f.re, f.im, COUNT, N);
      fourier(f.re, f.im, -1);
      peras.potential(f.re, f.im, N, a);
      fourier(f.re, f.im, 1);
      peras.pull(f.re, f.gx, f.gy, f.gz, N);
      // The momenta are those of the middle of a step: half of the one before,
      // half of this one.
      const kick = (peras.weight(a) * (before + da)) / 2;
      const middle = a + da / 2;
      const drift = (peras.weight(middle) / (middle * middle)) * da;
      peras.move(f.x, f.y, f.z, f.px, f.py, f.pz, f.gx, f.gy, f.gz, COUNT, N, kick, drift);
      before = da;
      a += da;
    }
  }
  const at = peras.heaviest(f.re, N);
  const cell = (i: number): number => ((i % N) + 0.5) / N;
  return {
    ripples,
    cluster: [cell(at), cell(Math.floor(at / N)), cell(Math.floor(at / N / N))],
    fields: f,
  };
}
