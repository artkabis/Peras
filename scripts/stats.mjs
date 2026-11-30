// Decision 0054, C2: the statistics every comparison uses, written once, no
// package. A 95 % interval of a median by a bootstrap of 10,000 resamples,
// seeded, as decision 0015's; a median of ratios taken round by round; and
// the exponent k of t ≈ c · n^k by least squares on the logarithms, its
// interval by resampling the rounds of each size.

/** A seeded stream of uniform draws in [0, 1), from lowbias32. @param {number} seed */
export function draws(seed) {
  let n = 0;
  return () => {
    n += 1;
    let x = (Math.imul(seed, 2654435761) + Math.imul(n, 40503)) >>> 0;
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d) >>> 0;
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b) >>> 0;
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
  };
}

/** @param {number[]} xs */
export function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const k = s.length;
  if (k === 0) return Number.NaN;
  return k % 2 === 1 ? (s[(k - 1) / 2] ?? Number.NaN) : ((s[k / 2 - 1] ?? 0) + (s[k / 2] ?? 0)) / 2;
}

/**
 * The median of `xs` and its 95 % interval by a bootstrap.
 * @param {number[]} xs
 * @param {number} [resamples]
 * @param {number} [seed]
 * @returns {{ median: number, low: number, high: number, halfWidth: number }}
 */
export function bootstrapMedian(xs, resamples = 10000, seed = 54) {
  const draw = draws(seed);
  const m = median(xs);
  if (xs.length === 0)
    return { median: m, low: Number.NaN, high: Number.NaN, halfWidth: Number.NaN };
  const boots = new Float64Array(resamples);
  /** @type {number[]} */
  const sample = new Array(xs.length).fill(0);
  for (let r = 0; r < resamples; r++) {
    for (let i = 0; i < xs.length; i++) sample[i] = xs[Math.floor(draw() * xs.length)];
    boots[r] = median(sample);
  }
  boots.sort();
  const low = boots[Math.floor(resamples * 0.025)] ?? Number.NaN;
  const high = boots[Math.ceil(resamples * 0.975) - 1] ?? Number.NaN;
  return { median: m, low, high, halfWidth: (high - low) / 2 };
}

/** Ratios round by round. @param {number[]} a @param {number[]} b */
export function ratios(a, b) {
  return a.map((x, i) => x / (b[i] ?? Number.NaN));
}

/** Least squares slope of log t on log n. @param {number[]} ns @param {number[]} ts */
function slope(ns, ts) {
  const xs = ns.map(Math.log);
  const ys = ts.map(Math.log);
  const mx = xs.reduce((s, x) => s + x, 0) / xs.length;
  const my = ys.reduce((s, y) => s + y, 0) / ys.length;
  let num = 0;
  let den = 0;
  for (let i = 0; i < xs.length; i++) {
    num += ((xs[i] ?? 0) - mx) * ((ys[i] ?? 0) - my);
    den += ((xs[i] ?? 0) - mx) ** 2;
  }
  return num / den;
}

/**
 * The exponent of t ≈ c · n^k over sizes, each size's median, and its 95 %
 * interval by resampling each size's rounds.
 * @param {number[]} ns the sizes
 * @param {number[][]} rounds each size's times, round by round
 * @param {number} [resamples]
 * @param {number} [seed]
 */
export function exponent(ns, rounds, resamples = 10000, seed = 54) {
  const draw = draws(seed);
  const k = slope(ns, rounds.map(median));
  const boots = new Float64Array(resamples);
  for (let r = 0; r < resamples; r++) {
    const meds = rounds.map((xs) =>
      median(xs.map(() => xs[Math.floor(draw() * xs.length)] ?? Number.NaN)),
    );
    boots[r] = slope(ns, meds);
  }
  boots.sort();
  return {
    k,
    low: boots[Math.floor(resamples * 0.025)] ?? Number.NaN,
    high: boots[Math.ceil(resamples * 0.975) - 1] ?? Number.NaN,
  };
}
