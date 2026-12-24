// How much is drawn: as much as the graphics card carries with no picture
// late. Where they are, it goes down a step: fewer grains, then half the
// points, and the fineness of the picture last, for points are missed less
// than sharpness. And it comes back up: a page slow for a moment, while it
// computes or another is open, is not slow for good.

export interface Level {
  /** The most grains a point is drawn as, when one comes close to it. */
  grains: number;
  /** The part of the points: 1, a half, a quarter… */
  part: number;
  /** Points of the picture for each of the page's. */
  fine: number;
}

/** From the best down, for `total` points on a screen of `ratio` points for
 * each of the page's. */
export function levels(total: number, ratio: number): Level[] {
  const best = Math.min(ratio, 2);
  const made: Level[] = [8, 5, 3, 2, 1].map((grains) => ({ grains, part: 1, fine: best }));
  let part = 1;
  for (; total * part > 262_144; part /= 2) made.push({ grains: 1, part: part / 2, fine: best });
  const less = Math.max(1, best * 0.8);
  if (less < best) made.push({ grains: 1, part, fine: less });
  made.push({ grains: 1, part: part / 2, fine: less });
  if (less > 1) made.push({ grains: 1, part: part / 2, fine: 1 });
  made.push({ grains: 1, part: part / 4, fine: 1 });
  // Never coarser than the page's own points, but where nothing else is left.
  made.push({ grains: 1, part: part / 4, fine: 0.8 });
  return made;
}

/** Seconds a picture may take. */
const LATE = 1 / 40;
/** Seconds before a step is judged; with none late, before a better one is
 * tried, and before the next where that one held. */
const LOOK = 0.7;
const TRY = 3;
const AGAIN = 1.4;
/** Seconds a step must hold to be known to. */
const TRIAL = 4;

export interface Care {
  /** The step drawn, 0 for the best. */
  readonly level: number;
  /** A picture was shown, `dt` seconds after the one before. `alike` says
   * whether two steps would now draw the same. */
  shown(dt: number, alike: (a: number, b: number) => boolean): void;
}

export function care(many: number): Care {
  let level = 0;
  let limit = LATE;
  let times: number[] = [];
  let sum = 0;
  /** Seconds with no late picture, and how many are asked before going up:
   * twice as many each time the step above does not hold. */
  let [good, asked, patience] = [0, TRY, TRY];
  /** Seconds since it went up, while that is on trial. */
  let since = Infinity;
  /** Where it began to go down, and how long a picture took there. */
  let top: { level: number; mean: number } | null = null;
  const settle = (to: number): void => {
    level = to;
    times = [];
    sum = 0;
    good = 0;
  };
  return {
    get level() {
      return level;
    },
    shown(dt, alike) {
      // The page was away.
      if (dt > 0.4) return;
      since += dt;
      times.push(dt);
      sum += dt;
      if (sum < LOOK || times.length < 8) return;
      // A picture late by itself says nothing: one in eight is let go.
      times.sort((a, b) => a - b);
      const kept = times.slice(0, Math.ceil(times.length * 0.875));
      const mean = kept.reduce((a, b) => a + b, 0) / kept.length;
      const spent = sum;
      times = [];
      sum = 0;
      if (mean < 0.8 * LATE) limit = LATE;
      if (mean > limit) {
        top ??= { level, mean };
        let to = level + 1;
        while (to < many - 1 && alike(level, to)) to++;
        if (to < many) {
          if (since < TRIAL) patience = Math.min(patience * 2, 160);
          [asked, since] = [patience, Infinity];
          settle(to);
        } else if (mean > 0.9 * top.mean) {
          // To draw less made nothing faster: the screen shows thirty pictures
          // a second, or the page itself is late. All is drawn again.
          limit = mean * 1.2;
          settle(top.level);
          top = null;
        }
        return;
      }
      top = null;
      if (since >= TRIAL && since < Infinity) [patience, since] = [TRY, Infinity];
      if (mean < 0.8 * limit) good += spent;
      else good = 0;
      if (level === 0 || good < asked) return;
      let to = level - 1;
      while (to > 0 && alike(level, to)) to--;
      [asked, since] = [AGAIN, 0];
      settle(to);
    },
  };
}
