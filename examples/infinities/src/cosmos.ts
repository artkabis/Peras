import { lambdaOf, matterOf } from "./clock.peras";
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

/** Gives back all that a universe holds. */
export function release(fields: Fields): void {
  for (const name of Object.keys(fields) as (keyof Fields)[]) fields[name].release();
}

/** A state kept: its scale factor and four numbers of 16 bits a point. */
export interface Snapshot {
  a: number;
  data: Uint16Array;
}

/** How far the points of a state have gone from where they started, on
 * average, in cells of the mesh: a sample of them tells. */
export function apart(data: Uint16Array): number {
  const cell = 65536 / N;
  let [sum, seen] = [0, 0];
  for (let i = 0; i < COUNT; i += 97) {
    for (const [k, home] of [i % N, Math.floor(i / N) % N, Math.floor(i / N / N)].entries()) {
      let d = (data[4 * i + k] ?? 0) / cell - home;
      // The box goes round: the shorter way.
      d -= N * Math.round(d / N);
      sum += d * d;
    }
    seen++;
  }
  return Math.sqrt(sum / seen);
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

/** What a universe is made of: its matter, dark and ordinary, and its dark
 * energy, as parts of what would make space flat. */
export interface Content {
  matter: number;
  lambda: number;
}
export const OURS: Content = { matter: matterOf(1), lambda: lambdaOf(1) };

/** The computation, a state at a time, so that the page breathes between.
 * `height` is that of the ripples, 1 the universe's: where they are small, how
 * they grow is known exactly. `content` is ours, or one asked about. */
export function* universe(
  seed: number,
  height = 1,
  content: Content = OURS,
): Generator<
  Snapshot,
  { ripples: Uint8Array; cluster: [number, number, number]; gathered: number; fields: Fields }
> {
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
  // Left before its end, as when another universe is asked for, it gives back
  // all it holds.
  let ended = false;
  const packed = heap.array("u16", 4 * COUNT);
  try {
    peras.turns(f.cosine, f.sine, N);
    peras.draws(f.re, f.im, COUNT, seed);
    fourier(f.re, f.im, -1);
    const { matter, lambda } = content;
    peras.colour(f.re, f.im, N, SIDE / N, matter, lambda);
    if (height !== 1)
      for (const part of [f.re.view(), f.im.view()]) part.set(part.map((v) => v * height));
    peras.displace(f.re, f.im, f.gx, f.gy, N, 0, 1);
    fourier(f.gx, f.gy, 1);
    peras.start(f.x, f.px, f.gx, N, 0, START, matter, lambda);
    peras.start(f.y, f.py, f.gy, N, 1, START, matter, lambda);
    peras.displace(f.re, f.im, f.gx, f.gy, N, 2, 3);
    fourier(f.gx, f.gy, 1);
    peras.start(f.z, f.pz, f.gx, N, 2, START, matter, lambda);
    // The first ripples, where each point starts: 128 the mean.
    const linear = f.gy.view();
    let spread = 0;
    for (const d of linear) spread += d * d;
    spread = Math.sqrt(spread / COUNT);
    const ripples = Uint8Array.from(linear, (d) =>
      Math.max(0, Math.min(255, 128 + (42 * d) / spread)),
    );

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
        // Poisson's equation weighs the matter there is: as if at another a.
        peras.potential(f.re, f.im, N, (a * OURS.matter) / matter);
        fourier(f.re, f.im, 1);
        peras.pull(f.re, f.gx, f.gy, f.gz, N);
        // The momenta are those of the middle of a step: half of the one before,
        // half of this one.
        const kick = (peras.weight(a, matter, lambda) * (before + da)) / 2;
        const middle = a + da / 2;
        const drift = (peras.weight(middle, matter, lambda) / (middle * middle)) * da;
        peras.move(f.x, f.y, f.z, f.px, f.py, f.pz, f.gx, f.gy, f.gz, COUNT, N, kick, drift);
        before = da;
        a += da;
      }
    }
    const at = peras.heaviest(f.re, N);
    const cell = (i: number): number => ((i % N) + 0.5) / N;
    ended = true;
    return {
      ripples,
      cluster: [cell(at), cell(Math.floor(at / N)), cell(Math.floor(at / N / N))],
      // The part of the matter today in places ten times denser than the mean.
      gathered: f.re.view().reduce((sum, d) => sum + (d > 9 ? 1 + d : 0), 0) / COUNT,
      fields: f,
    };
  } finally {
    packed.release();
    if (!ended) release(f);
  }
}
