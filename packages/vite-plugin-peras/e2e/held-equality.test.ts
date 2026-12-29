import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { Both } from "./both.ts";

// `==` between values that hold others, structures, options, results and
// enumerations, compares what they hold, in both modes and both builds. An
// owned module refused it, a plain `mode == Mode.Fast` among them, while a
// managed one compiled it (finding F455).
let both: Both;

beforeAll(async () => {
  both = await Both.of(fileURLToPath(new URL("fixtures/javascript/equal.peras", import.meta.url)));
});

const answer = (name: string, ...args: unknown[]): unknown => both.answer(name, ...args);

const some = <T>(value: T | undefined): T | undefined => value;

describe("`==` on values that hold others", () => {
  it("compares made values as both modes do", () => {
    let equal = 0;
    for (let a = 0; a < 9; a++) {
      for (let b = 0; b < 9; b++) {
        for (const name of ["modes", "items", "results", "generic", "tuples"]) {
          if (answer(name, a, b) === true) equal += 1;
        }
        expect(answer("differs", a, b)).toBe(answer("modes", a, b) !== true);
        answer("once", a, b);
      }
      expect(answer("items", a, a)).toBe(true);
    }
    expect(equal).toBeGreaterThan(50);
  });

  it("compares floats as JavaScript does, NaN and -0 among them", () => {
    const numbers = [0, -0, 1, NaN, Infinity];
    for (const x of numbers) {
      for (const y of numbers) {
        expect(answer("given", { x, y: 2 }, { x: y, y: 2 })).toBe(x === y);
        expect(answer("given", { x, y: 2 }, { x: y, y: 3 })).toBe(false);
      }
    }
  });

  it("compares options, `None` on either side", () => {
    const numbers = [some(0), some(1), undefined];
    const texts = [some(""), some("x"), undefined];
    for (const a of [0, 1, 2]) {
      for (const b of [0, 1, 2]) {
        expect(answer("options", numbers[a], numbers[b])).toBe(a === b);
        expect(answer("texts", texts[a], texts[b])).toBe(a === b);
      }
    }
    expect(answer("none", undefined)).toBe(true);
    expect(answer("none", "")).toBe(false);
    expect(answer("popped")).toBe(true);
  });

  it("evaluates each side once, whatever the first one gives", () => {
    for (let a = 0; a < 4; a++) {
      for (let b = 0; b < 4; b++) {
        expect(Math.trunc(Number(answer("once", a, b)) / 100)).toBe(4);
      }
    }
  });

  it("reads in a condition", () => {
    const said = Array.from({ length: 8 }, (_, k) => answer("guard", k));
    expect(said.slice(0, 2)).toEqual(["plain", "plain"]);
    expect(said.slice(2)).toEqual([
      "first 2",
      "first 3",
      "first 4",
      "first 5",
      "first 6",
      "first 5",
    ]);
  });
});
