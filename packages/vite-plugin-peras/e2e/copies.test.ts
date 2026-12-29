import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compile, moduleCode } from "../src/index.ts";

// Finding F403: a value that cannot be copied into the module, or read back
// from it, leaves no block, whatever was copied before it, and the calls that
// follow are as before. A production build looks at no value first; a debug
// one refuses most of these before the copy, and not all.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");

interface Held {
  readonly length: number;
  toArray(): number[];
  view(): Int32Array;
  release(): void;
}
interface Heap {
  live(): number;
  array(kind: string, init: unknown): Held;
}
type Fixture = "lent" | "copies";
interface Loaded {
  readonly code: string;
  readonly heap: Heap;
  call(name: string, args: readonly unknown[]): unknown;
}

let loads = 0;

/** A new instance each time: the same URL would give the cached module. */
async function load(fixture: Fixture, allocator: "debug" | "tlsf"): Promise<Loaded> {
  const source = fileURLToPath(new URL(`fixtures/copies/${fixture}.peras`, import.meta.url));
  const code = moduleCode(await compile(source, { perasc, allocator }));
  loads += 1;
  const text = `${code}\n// load ${String(loads)}\n`;
  const url = `data:text/javascript;base64,${Buffer.from(text).toString("base64")}`;
  const module = (await import(url)) as { readonly __perasHeap: Heap };
  const calls = module as unknown as Record<string, (...args: unknown[]) => unknown>;
  const call = (name: string, args: readonly unknown[]) => calls[name]?.(...args);
  return { code, heap: module.__perasHeap, call };
}

const row = { a: 1, name: "é" };
const point = { x: 1, y: 2 };
const still = Object.freeze({ x: 1, y: 2 });
const none = undefined;
type Case = [name: string, args: unknown[]];

/** Values that cannot be copied, by module, each after some that can. */
const wrong: Record<Fixture, Case[]> = {
  lent: [
    ["longs", [[1n, 2]]],
    ["two", [[1, 2], none]],
    ["two", [[1, 2], [1n]]],
    ["two", [[1, 2n], [1]]],
    ["texts", ["abc", none]],
    ["texts", ["abc", ["d"]]],
    ["said", ["a", [1], none]],
    ["said", ["a", none, "b"]],
    ["said", ["a", [Symbol("b")], "b"]],
    ["points", [[point, none], [1]]],
    ["points", [[point, { x: 1, y: 1n }], [1]]],
    ["points", [[point], none]],
    ["maybe", [[1], none]],
    ["maybe", [none, [1n]]],
    ["changed", [[1], none]],
    ["changed", [[1], [1n]]],
  ],
  copies: [
    ["texts", ["abc", none]],
    ["both", [[1, 2], none]],
    [
      "both",
      [
        [1, 2],
        [row, none],
      ],
    ],
    ["names", [[row, { a: 1 }]]],
    ["names", [[row, { a: 1n, name: "b" }]]],
    ["nested", [[["a", "b"], none]]],
    [
      "nested",
      [
        [
          ["a", "b"],
          ["c", none],
        ],
      ],
    ],
    [
      "index",
      [
        new Map([
          ["a", row],
          ["b", none],
        ]),
      ],
    ],
    [
      "index",
      [
        new Map<string, unknown>([
          ["a", row],
          ["b", { a: 1 }],
        ]),
      ],
    ],
    [
      "counts",
      [
        new Map<string, unknown>([
          ["a", 1n],
          ["b", 2],
        ]),
      ],
    ],
    ["one", [row, none]],
    ["one", [row, { kind: "Nope", values: [] }]],
    ["one", [row, { kind: "Words", values: [["a", none]] }]],
    ["grown", [[1], [1]]],
    ["taken", [[1, 2], none]],
    ["taken", [[1, 2], [none]]],
    ["given", [[1, 2], 1n]],
    ["placed", ["abc", none]],
    ["placed", [["a"], point]],
    ["moved", [still]],
  ],
};
/** Calls every type takes, and what each gives. */
const right: Record<Fixture, [...Case, result: unknown][]> = {
  lent: [
    ["longs", [[1n, 2n]], 2],
    ["two", [[1, 2], [3]], 3],
    ["texts", ["abc", "é"], 5],
    ["said", ["a", [1], "bc"], 4],
    ["points", [[point], [1]], 2],
    ["maybe", [none, [1]], 1],
    ["changed", [[1], [1, 2]], 1],
  ],
  copies: [
    ["texts", ["abc", "é"], 5],
    ["both", [[1], [row]], 2],
    ["nested", [[["a"], []]], 2],
    ["index", [new Map([["a", row]])], 1],
    ["one", [row, { kind: "Dot", values: ["abc", 2] }], 6],
    ["grown", [[1], [1n]], 2],
    ["taken", [[1], [row]], 2],
    ["given", [[1], 2], 3],
    ["placed", ["abc", point], 4],
    ["moved", [{ ...point }], "moved"],
  ],
};

const fixtures = ["lent", "copies"] as const;
describe.each(["debug", "tlsf"] as const)("a value that cannot be copied, %s", (allocator) => {
  it.each(fixtures)("leaves no block of the others, %s", async (fixture) => {
    const m = await load(fixture, allocator);
    // The first module has nothing but each copy's name to give it back.
    expect(m.code.includes("$settle")).toBe(fixture === "copies");
    const before = m.heap.live();
    for (let round = 0; round < 3; round++) {
      for (const [k, [name, args]] of wrong[fixture].entries()) {
        const which = `${name}, the value ${String(k)} of ${fixture}`;
        expect(() => m.call(name, args), which).toThrow(/./);
        expect(m.heap.live(), which).toBe(before);
      }
      for (const [name, args, result] of right[fixture]) {
        // Copied: some change what they are given.
        expect(m.call(name, structuredClone(args)), name).toEqual(result);
      }
      expect(m.heap.live()).toBe(before);
    }
  });

  it.each(fixtures)("keeps the arrays the page holds, %s", async (fixture) => {
    const m = await load(fixture, allocator);
    const name = fixture === "lent" ? "two" : "both";
    const before = m.heap.live();
    const held = m.heap.array("i32", [1, 2, 3]);
    expect(() => m.heap.array("i32", [1, 2n])).toThrow(TypeError);
    for (const second of [none, [1n], held]) {
      expect(() => m.call(name, [held, second])).toThrow();
      await Promise.resolve();
    }
    expect(held.toArray()).toEqual([1, 2, 3]);
    held.release();
    expect(m.heap.live()).toBe(before);
  });
});
