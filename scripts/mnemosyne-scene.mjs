// The data of the spring of Mnemosyne's scene (decision 0052, L3), the third
// scene of the observatory: from a run's full record, the one
// scripts/bench-mnemosyne.mjs writes in target/mnemosyne-run, it keeps for
// each size and version the round whose time to a usable field is the
// median of its rounds, with the lists the scene replays (its long tasks,
// its windows, its frames), and computes every figure the scene writes:
// medians and 95 % intervals by a bootstrap, ratios round by round,
// exponents. Nothing the scene shows is chosen by hand.
//
// Usage: node scripts/mnemosyne-scene.mjs [target/mnemosyne-run/results.json]
// Writes bench/mnemosyne/scene.json. scripts/bench-mnemosyne.mjs calls
// `scene` at the end of each run.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bootstrapMedian, exponent, ratios } from "./stats.mjs";

/**
 * @typedef {{ usable: number, readable?: number, workerParse?: number, openingTaskMs: number,
 *   climbTaskMs: number, framesLate: number, busyOpening: number, busyClimb: number | null,
 *   nodes: number, heap: number, tasks: { start: number, duration: number }[],
 *   windows: { at: number, first: number, last: number }[], frameIntervals: number[],
 *   climbStart: number }} Journey
 * @typedef {{ commit: string, machine: string, node: string, chromium: string, rounds: number,
 *   sizes: number[], climb: { size: number, ms: number }, runs: Record<string, Record<string, Journey[]>> }} Full
 * @typedef {{ m: number, lo: number, hi: number }} Interval
 */

const VERSIONS = ["A", "B", "C", "D", "E"];

/** @param {number[]} xs @returns {Interval} */
const iv = (xs) => {
  const b = bootstrapMedian(xs);
  return { m: b.median, lo: b.low, hi: b.high };
};

/** The index of the round whose time to a usable field is the median. @param {Journey[]} runs */
function medianRound(runs) {
  const sorted = runs.map((r, i) => [r.usable, i]).sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0));
  return sorted[Math.floor((sorted.length - 1) / 2)]?.[1] ?? 0;
}

/** @param {Full} record */
export function scene(record) {
  const climb = record.climb.size;
  /** @param {string} n @param {string} v */
  const runsOf = (n, v) => record.runs[n]?.[v] ?? [];
  const rounds = Math.min(
    ...Object.values(record.runs).flatMap((s) => Object.values(s).map((r) => r.length)),
  );
  /** @type {Record<string, unknown>} */
  const bySize = {};
  for (const size of record.sizes) {
    const n = String(size);
    /** @type {Record<string, unknown>} */
    const pick = {};
    for (const v of VERSIONS) {
      const rs = runsOf(n, v).slice(0, rounds);
      const k = medianRound(rs);
      const r = rs[k];
      if (r === undefined) throw new Error(`no round of ${v} at ${n}`);
      /** @param {(j: Journey) => number | null | undefined} f */
      const of = (f) => iv(rs.map((x) => f(x) ?? Number.NaN));
      pick[v] = {
        round: k + 1,
        usable: r.usable,
        readable: r.readable ?? -1,
        tasks: r.tasks
          .filter((t) => t.start <= r.usable + 1)
          .map((t) => [Math.round(t.start), t.duration]),
        windows: r.windows.map((w) => [Math.round(w.at), w.first, w.last]),
        climbTasks:
          r.climbStart < 0
            ? []
            : r.tasks
                .filter((t) => t.start >= r.climbStart)
                .map((t) => [Math.round(t.start - r.climbStart), t.duration]),
        frames: r.frameIntervals.map((f) => Math.round(f * 10) / 10),
        busyClimb: r.busyClimb ?? 0,
        stats: {
          usable: of((x) => x.usable),
          readable: of((x) => x.readable),
          workerParse: of((x) => x.workerParse),
          nodes: of((x) => x.nodes),
          ...(size === climb
            ? { climbTaskMs: of((x) => x.climbTaskMs), framesLate: of((x) => x.framesLate) }
            : {}),
        },
      };
    }
    /** @param {string} v @param {(j: Journey) => number | undefined} f */
    const col = (v, f) =>
      runsOf(n, v)
        .slice(0, rounds)
        .map((x) => f(x) ?? Number.NaN);
    /** @param {string} a @param {string} b @param {(j: Journey) => number | undefined} f */
    const ratio = (a, b, f) => iv(ratios(col(a, f), col(b, f)));
    bySize[n] = {
      pick,
      aa: ratio("A again", "A", (x) => x.usable),
      ca: ratio("C", "A", (x) => x.usable),
      ed: ratio("E", "D", (x) => x.usable),
      workerED: ratio("E", "D", (x) => x.workerParse),
      readableED: ratio("E", "D", (x) => x.readable),
    };
  }
  /** @type {Record<string, Interval & { k: number }>} */
  const exponents = {};
  for (const v of VERSIONS) {
    const e = exponent(
      record.sizes,
      record.sizes.map((s) =>
        runsOf(String(s), v)
          .slice(0, rounds)
          .map((x) => x.usable),
      ),
    );
    exponents[v] = { k: e.k, m: e.k, lo: e.low, hi: e.high };
  }
  const c = runsOf(String(climb), "C").slice(0, rounds);
  const d = runsOf(String(climb), "D").slice(0, rounds);
  return {
    commit: record.commit,
    machine: record.machine,
    chromium: record.chromium,
    node: record.node,
    sizes: record.sizes,
    climb,
    rounds,
    bySize,
    exponents,
    h10: { C: iv(c.map((x) => x.climbTaskMs)), D: iv(d.map((x) => x.climbTaskMs)) },
  };
}

if (import.meta.filename === process.argv[1]) {
  const root = join(import.meta.dirname, "..");
  const from = process.argv[2] ?? join(root, "target", "mnemosyne-run", "results.json");
  /** @type {unknown} */
  const read = JSON.parse(readFileSync(from, "utf8"));
  const out = join(root, "bench", "mnemosyne", "scene.json");
  const text = `${JSON.stringify(scene(/** @type {Full} */ (read)))}\n`;
  writeFileSync(out, text);
  console.log(`scene: ${out}, ${String(text.length)} bytes`);
}
