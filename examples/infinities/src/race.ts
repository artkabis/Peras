import * as peras from "./universe.peras";
import { COUNT, N, type Fields } from "./cosmos.ts";
import * as plain from "./plain.ts";

/** One step of gravity on the universe of today, in milliseconds: the median
 * of `rounds`, Peras and JavaScript in turn, on the same numbers. */
export async function race(
  f: Fields,
  rounds: number,
  told: (done: number) => void,
): Promise<{ peras: number; plain: number }> {
  const names = Object.keys(f) as (keyof Fields)[];
  const copy = Object.fromEntries(names.map((k) => [k, f[k].view().slice()])) as Record<
    keyof Fields,
    Float32Array
  >;
  const a = 1;
  // Nothing moves far: the same work at each round.
  const [kick, drift] = [1e-6, 1e-6];
  const steps = {
    peras(): void {
      peras.deposit(f.x, f.y, f.z, f.re, f.im, COUNT, N);
      peras.fourier(f.re, f.im, f.br, f.bi, f.cosine, f.sine, N, -1);
      peras.potential(f.re, f.im, N, a);
      peras.fourier(f.re, f.im, f.br, f.bi, f.cosine, f.sine, N, 1);
      peras.pull(f.re, f.gx, f.gy, f.gz, N);
      peras.move(f.x, f.y, f.z, f.px, f.py, f.pz, f.gx, f.gy, f.gz, COUNT, N, kick, drift);
    },
    plain(): void {
      const c = copy;
      plain.deposit(c.x, c.y, c.z, c.re, c.im, COUNT, N);
      plain.fourier(c.re, c.im, c.br, c.bi, c.cosine, c.sine, N, -1);
      plain.potential(c.re, c.im, N, a);
      plain.fourier(c.re, c.im, c.br, c.bi, c.cosine, c.sine, N, 1);
      plain.pull(c.re, c.gx, c.gy, c.gz, N);
      plain.move(c.x, c.y, c.z, c.px, c.py, c.pz, c.gx, c.gy, c.gz, COUNT, N, kick, drift);
    },
  };
  const times: Record<keyof typeof steps, number[]> = { peras: [], plain: [] };
  for (let round = -3; round < rounds; round++) {
    const order = round % 2 === 0 ? (["peras", "plain"] as const) : (["plain", "peras"] as const);
    for (const name of order) {
      const from = performance.now();
      steps[name]();
      if (round >= 0) times[name].push(performance.now() - from);
    }
    told(Math.max(0, round + 1));
    await new Promise((done) => setTimeout(done));
  }
  // The same universe on both sides, or the times mean nothing.
  const mine = f.gx.view();
  let apart = 0;
  let size = 0;
  for (let i = 0; i < COUNT; i++) {
    const here = mine[i] ?? NaN;
    apart += Math.abs(here - (copy.gx[i] ?? NaN));
    size += Math.abs(here);
  }
  if (!(apart <= size * 1e-3)) throw new Error("the two computations differ");
  const middle = (xs: number[]): number => xs.sort((p, q) => p - q)[xs.length >> 1] ?? NaN;
  return { peras: middle(times.peras), plain: middle(times.plain) };
}
