import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { Both } from "./both.ts";

// An enumeration that holds a text or an array moves as they do: returned,
// assigned, kept in an array, a map or a structure, given to a `sink`, taken
// out again, copied. An owned module stopped the compiler on each of these
// but the values written in place, "this is a bug in perasc" (finding F457).
let both: Both;

beforeAll(async () => {
  both = await Both.of(fileURLToPath(new URL("fixtures/owned/shapes.peras", import.meta.url)));
});

describe("an enumeration that holds a text or an array", () => {
  it("is moved, kept and copied as both modes do, no block left", () => {
    const sums = Array.from({ length: 24 }, (_, n) => both.answer("run", n));
    // The first two by hand: an empty shape twice, then `grown` and `n1`.
    expect(sums.slice(0, 4)).toEqual([2, 74, 359, 1363]);
    for (let n = 0; n < 12; n++) both.answer("options", n);
  });

  it("goes to JavaScript as its variant and its data", () => {
    expect(both.answer("pick", 0)).toEqual({ kind: "Empty", values: [] });
    expect(both.answer("pick", 1)).toEqual({ kind: "Named", values: ["n1"] });
    expect(both.answer("pick", 2)).toEqual({ kind: "Many", values: [[2, 3], "many"] });
  });
});
