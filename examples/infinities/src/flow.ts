import * as fluid from "./fluid.peras";

/** A finger on the sheet of fluid, in cells of its mesh and cells a second. */
export interface Finger {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  /** How firmly it holds what it covers, 0 to 1. */
  hold: number;
  /** How fast it grows, or goes: matter is pushed away, or called back. */
  swell: number;
}
export interface Flow {
  /** A sixtieth of a second passes. Of the way matter has come from its place,
   * `kept` is the part it keeps. */
  step(finger: Finger | null, kept?: number): void;
  /** Writes four numbers a cell, its speed, its pressure and its whirl; then
   * two a cell, how far its matter has come from its own place. */
  tell(out: Float32Array): void;
}

/** Numbers told of each cell. */
export const TOLD = 6;

/** A sheet of fluid of `n` by `n` cells, `n` a power of 2. */
export function flow(n: number): Flow {
  const heap = fluid.__perasHeap;
  const array = (length: number): ReturnType<typeof heap.array<"f32">> => heap.array("f32", length);
  const sheet = (): ReturnType<typeof array> => array(n * n);
  const [ux, uy, re, im, br, bi] = [sheet(), sheet(), sheet(), sheet(), sheet(), sheet()];
  const [pr, pi, wr, wi, dx, dy] = [sheet(), sheet(), sheet(), sheet(), sheet(), sheet()];
  const [turnC, turnS] = [array(n / 2), array(n / 2)];
  // Every squared length a wave may have.
  const lengths = (n * n) / 2 + 1;
  const [soundC, soundS, whirl] = [array(lengths), array(lengths), array(lengths)];
  const told = array(TOLD * n * n);
  fluid.tables(turnC, turnS, n);
  fluid.fades(soundC, soundS, whirl, n);
  return {
    step(finger, kept = 0.965) {
      if (finger !== null) {
        const { x, y, vx, vy, radius, hold, swell } = finger;
        fluid.press(ux, uy, n, x, y, vx, vy, radius, hold, swell);
      }
      fluid.drift(dx, dy, ux, uy, re, im, n, kept);
      fluid.carry(ux, uy, re, im, n);
      fluid.toWaves(re, im, br, bi, turnC, turnS, n);
      fluid.evolve(br, bi, pr, pi, wr, wi, soundC, soundS, whirl, n);
      fluid.fromWaves(br, bi, ux, uy, turnC, turnS, n);
      fluid.fromWaves(wr, wi, re, im, turnC, turnS, n);
    },
    tell(out) {
      fluid.told(ux, uy, re, im, dx, dy, told, n);
      out.set(told.view());
    },
  };
}
