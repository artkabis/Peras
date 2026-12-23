// Decision 0085, C1 to C4: what the ports are written from.

// C1: the smallest of an array.
export function smallest(xs: number[]): number {
  let low = Infinity;
  for (const x of xs) {
    if (x < low) low = x;
  }
  return low;
}

// C2: the largest integer of an array, which may be all negative.
export function largest(xs: number[]): number {
  let top = -Infinity;
  for (const x of xs) {
    if (x > top) top = x;
  }
  return top;
}

// C3: the mean of the measures, those that are no number left out.
export function mean(xs: number[]): number {
  let sum = 0;
  let n = 0;
  for (const x of xs) {
    if (Number.isNaN(x)) continue;
    sum += x;
    n += 1;
  }
  return sum / n;
}

// C4: a wave.
const TAU = 2 * Math.PI;

export function wave(t: number): number {
  return Math.sin(TAU * t);
}
