import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applications,
  bugs,
  cores,
  frames,
  machine,
  middleOf,
  ratio,
  since,
  tally,
} from "../src/recorded.ts";

// The page reads the repository's results files as the benchmarks write
// them: read here from the same files, so that a change of their format
// fails a test, not the page in silence.
const read = (path: string) =>
  readFileSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)), "utf8");

describe("the recorded figures", () => {
  it("reads a ratio with or without its range", () => {
    expect(ratio("5.800 (2.945 to 7.082)")).toEqual({ median: 5.8, low: 2.945, high: 7.082 });
    expect(ratio("1.798")).toEqual({ median: 1.798 });
    expect(ratio("–")).toBeUndefined();
  });

  it("reads decision 0046's four applications with their control", () => {
    const apps = applications(read("bench/next/RESULTS.md"));
    expect(apps.map((a) => a.label.slice(0, 2))).toEqual(["A1", "A2", "A3", "A4"]);
    for (const a of apps) {
      expect(a.peras.median).toBeGreaterThan(0);
      expect(a.peras.low).toBeLessThanOrEqual(a.peras.median);
      expect(a.control?.median).toBeGreaterThan(0);
    }
  });

  it("reads decision 0047's programs, f3 against TypeScript, f0 before it", () => {
    const text = read("bench/frame/RESULTS.md");
    const progs = frames(text);
    expect(progs.map((p) => p.label.slice(0, 2))).toEqual(["A3", "P2"]);
    for (const p of progs) {
      expect(p.before?.median).toBeGreaterThan(p.peras.median);
      expect(p.control?.median).toBeGreaterThan(0.9);
    }
    expect(machine(text)).toMatch(/cores/);
  });

  it("reads the seventeen bugs and tallies where each toolchain stops them", () => {
    const list = bugs(read("bench/web-bugs/RESULTS.md"));
    expect(list).toHaveLength(17);
    const ts = tally(list, "typescript");
    const peras = tally(list, "peras");
    expect(ts.compile + ts.run + ts.silent + ts.none).toBe(17);
    expect(peras.compile + peras.run + peras.silent + peras.none).toBe(17);
  });
});

describe("the strengths recorded", () => {
  it("reads the stream's speed-ups as ratios of times, at 100,000 rows", async () => {
    const { stream } = await import("../src/recorded.ts");
    const s = stream(read("bench/stream/RESULTS.md"));
    expect(s.map((m) => m.against)).toEqual(["usual", "tuned"]);
    for (const m of s) expect(m.peras.median).toBeLessThan(1);
  });

  it("reads the candle, the demo and the kernels", async () => {
    const { candle, demo, kernels } = await import("../src/recorded.ts");
    expect(candle(read("bench/candle/RESULTS.md"))).toHaveLength(2);
    expect(demo(read("bench/demo/RESULTS.md"))).toHaveLength(2);
    const k = kernels(read("bench/browser/RESULTS.md"));
    expect(k.length).toBeGreaterThanOrEqual(5);
    for (const m of k) expect(m.peras.median).toBeGreaterThan(0);
  });

  it("writes a power of two as it is written", async () => {
    const { bugs } = await import("../src/recorded.ts");
    expect(bugs(read("bench/web-bugs/RESULTS.md")).some((b) => b.name.endsWith("2⁵³"))).toBe(true);
  });
});

describe("the cores recorded", () => {
  it("reads Peras's parallel for against both TypeScripts, with the control", () => {
    const [usual, tuned] = cores(read("bench/frame/PARALLEL.md"));
    expect(usual?.against).toBeUndefined();
    expect(usual?.control?.median).toBeGreaterThan(0.5);
    expect(tuned?.against).toBe("tuned");
    expect(tuned?.peras.median).toBeGreaterThan(usual?.peras.median ?? 0);
    expect(cores("")).toEqual([]);
  });
});

describe("the passes of a measure", () => {
  const row = (median: number, low?: number, high?: number) => [
    {
      label: "a",
      source: "x",
      peras: { median, ...(low === undefined || high === undefined ? {} : { low, high }) },
    },
  ];

  it("gives the median of three, from the least to the most any of them gave", () => {
    const [m] = middleOf([row(0.5, 0.4, 0.6), row(0.7), row(0.55)]);
    expect(m?.peras).toEqual({ median: 0.55, low: 0.4, high: 0.7 });
  });

  it("sets the figure before beside the same program against the same rival alone", () => {
    const [m] = since(row(0.5), row(0.8));
    expect(m?.before).toEqual({ median: 0.8 });
    const [other] = since(
      row(0.5).map((x) => ({ ...x, against: "tuned" as const })),
      row(0.8),
    );
    expect(other?.before).toBeUndefined();
  });
});
