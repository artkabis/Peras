import { describe, expect, it } from "vitest";
import { recorded, verdicts, type Interval, type Scene } from "../src/mnemosyne.ts";

// The third scene writes its verdicts from the recorded rounds: each is held
// only when its whole interval is on the right side of the threshold, not
// held when the whole interval is on the wrong side, not shown otherwise
// (decision 0054's grid). What the scene says of the run recorded is what
// decision 0052's record says.
const iv = (m: number, lo: number, hi: number): Interval => ({ m, lo, hi });
const scene = (ca: Interval, eA: Interval, eC: Interval, worker: Interval): Scene => ({
  ...recorded,
  climb: 5000,
  bySize: {
    "5000": {
      pick: {},
      aa: iv(1, 0.98, 1.03),
      ca,
      ed: iv(1, 0.95, 1.02),
      workerED: worker,
      readableED: iv(1, 0.97, 1.03),
    },
  },
  exponents: { A: eA, C: eC },
  h10: { C: iv(0, 0, 0), D: iv(0, 0, 0) },
});

describe("the spring of Mnemosyne", () => {
  it("holds a hypothesis only on its whole interval", () => {
    const held = verdicts(
      scene(iv(0.13, 0.12, 0.14), iv(0.9, 0.85, 0.95), iv(0.1, 0.05, 0.15), iv(0.8, 0.75, 0.85)),
    );
    expect([held.h9, held.h11]).toEqual([true, true]);
    const straddles = verdicts(
      scene(iv(0.13, 0.12, 0.14), iv(0.81, 0.77, 0.82), iv(0.1, 0.05, 0.15), iv(0.9, 0.85, 0.95)),
    );
    expect([straddles.h9, straddles.h11]).toEqual([null, null]);
    const fails = verdicts(
      scene(iv(0.6, 0.55, 0.65), iv(0.9, 0.85, 0.95), iv(0.1, 0.05, 0.15), iv(1.8, 1.7, 1.9)),
    );
    expect([fails.h9, fails.h11]).toEqual([false, false]);
  });

  it("cannot halve a sum of zero", () => {
    expect(verdicts(recorded).h10).toBeNull();
  });

  it("says of the recorded run what decision 0052 says", () => {
    expect(verdicts(recorded)).toEqual({ h9: null, h10: null, h11: false, tie: true });
    expect(recorded.rounds).toBe(18);
  });
});
