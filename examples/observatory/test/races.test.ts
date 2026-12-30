import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { races, type Race } from "../src/races.ts";
import { load, type Figures } from "../src/wins.ts";

// The home page draws these at their size (idea I135): a lane is as long as its
// speed was measured, and no word says more than the figures do.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const { figures } = load((path) => readFileSync(`${root}/${path}`, "utf8"));
const all = races(figures);
const named = (list: readonly Race[], name: string): Race => {
  const one = list.find((race) => race.name.en.includes(name));
  if (one === undefined) throw new Error(`no race of ${name}`);
  return one;
};

describe("the measures as races", () => {
  it("goes at the speeds measured, the first to the end of its lane", () => {
    expect(all.length).toBe(8);
    for (const race of all) {
      const far = [race.peras, race.usual ?? race.tuned, race.tuned];
      expect(Math.max(...far), race.name.en).toBe(1);
      expect(Math.min(...far), race.name.en).toBeGreaterThan(0);
      expect(race[race.first], race.name.en).toBe(1);
    }
    // A time of Peras over its rival's is how far the rival has gone.
    const [hash, zoom] = [named(all, "hash"), named(all, "zoom")];
    expect(hash.tuned / hash.peras).toBeCloseTo(figures.hash.mid, 9);
    expect((zoom.usual ?? 0) / zoom.peras).toBeCloseTo(figures.zoomUsual.mid, 9);
    expect(zoom.tuned / zoom.peras).toBeCloseTo(figures.zoomTuned.mid, 9);
    // The dashboard's are speeds already.
    const data = named(all, "dashboard");
    expect(data.peras / (data.usual ?? 0)).toBeCloseTo(figures.dataSpeed.mid, 9);
    expect(data.tuned / data.peras).toBeCloseTo(figures.dataBehind.mid, 9);
  });

  it("puts first those Peras wins, and in each group the widest gap", () => {
    const firsts = all.map((race) => race.first);
    expect(firsts).toEqual([...firsts].sort());
    expect(new Set(firsts)).toEqual(new Set(["peras", "tuned"]));
    const gaps = all.map(({ first, figure }) => [first, Number.parseFloat(figure.en)] as const);
    for (const who of ["peras", "tuned"]) {
      const group = gaps.filter(([first]) => first === who).map(([, gap]) => gap);
      expect(group).toEqual([...group].sort((a, b) => b - a));
    }
  });

  it("says against whom, with the range of the passes, and no more than they show", () => {
    const wide = (mid: number, low: number, high: number) => ({ mid, low, high });
    const told = (change: Partial<Figures>, name: string): Race =>
      named(races({ ...figures, ...change }), name);
    const cores = told({ cores: wide(0.5, 0.4, 0.5), workers: wide(0.97, 0.9, 1.06) }, "cores");
    expect(cores.figure).toEqual({ en: "2.0 times", fr: "2,0 fois" });
    expect(cores.said.en).toBe(
      "against TypeScript as usually written (2.0\u00a0to\u00a02.5); level with Web Workers written by hand",
    );
    // The rival is behind in every pass: it is not level any more.
    expect(told({ workers: wide(0.8, 0.8, 0.8) }, "cores").said.fr).toContain(
      "des Web Workers écrits à la main, 1,3 fois",
    );
    // A rival that passes Peras is the one that arrives first.
    const hash = told({ hash: wide(1.5, 1.5, 1.5) }, "hash");
    expect([hash.first, hash.tuned, hash.figure.fr]).toEqual(["tuned", 1, "1,5 fois"]);
    // Less processor time is not said to be faster.
    const zoom = named(all, "zoom");
    expect([zoom.how.en, zoom.said.en]).toEqual([
      "less",
      expect.stringMatching(/^where Peras takes [\d.]+ times less than/),
    ]);
  });
});
