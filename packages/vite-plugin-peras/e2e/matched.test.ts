import { fileURLToPath } from "node:url";
import { beforeAll, expect, it } from "vitest";
import { Both } from "./both.ts";

// Finding F469: a text or an array a `match` gives, read and not kept, stopped
// the compiler in an owned module when an arm only lent it, `"a" + match (b) {
// true => s, false => "none" }`, "this is a bug in perasc".
let both: Both;

beforeAll(async () => {
  both = await Both.of(fileURLToPath(new URL("fixtures/owned/matched.peras", import.meta.url)));
});

it.each([
  ["added", [true, "x"], "ax"],
  ["added", [false, "x"], "anone"],
  ["shown", [true, "s", "t"], "<s>"],
  ["shown", [false, "s", "t"], "<t!>"],
  ["given", [true, "ab"], 2],
  ["given", [false, "ab"], 5],
  ["asked", [true, "none"], true],
  ["asked", [true, "x"], false],
  ["asked", [false, "x"], true],
  ["held", [4], "0, 1;3"],
  ["arrays", [true, [5], [7, 8]], 308],
  ["arrays", [false, [5], [7, 8]], 320],
  ["walked", [true, [1, 2], [3]], 12],
  ["walked", [false, [1, 2], [3]], 3],
  ["part", [true, 4], "Zoe"],
  ["part", [false, 4], "Ada4x+y4"],
  ["inside", [1, "s"], "shape s"],
  ["inside", [0, "s"], "shape point"],
  ["inside", [-1, "s"], "shape s"],
] as const)("%s(%j) reads what its match gives, and frees it once", (name, args, expected) => {
  expect(both.answer(name, ...args)).toEqual(expected);
});
