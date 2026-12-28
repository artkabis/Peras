import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compile, moduleCode } from "../src/index.ts";

// Finding F319: a call an error stops gives back what it had made, but never
// what JavaScript or a module variable holds.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");
const source = fileURLToPath(new URL("fixtures/stops/stops.peras", import.meta.url));

interface Held {
  readonly length: number;
  toArray(): number[];
  view(): Float64Array;
  release(): void;
}
interface Stops {
  past(i: number): number;
  divided(n: number): number;
  endless(n: number): number;
  piece(text: string, i: number): string;
  large(n: number): number;
  keep(x: number): number;
  sum(): number;
  extend(xs: number[] | Held, n: number): number;
  taken(xs: number[] | Held, i: number): number;
  __perasHeap: { live(): number; array(kind: "f64", init: number[] | number): Held };
}

let loads = 0;

/** A new instance each time: the same URL would give the cached module. */
async function load(allocator: "debug" | "tlsf"): Promise<Stops> {
  const compiled = await compile(source, { perasc, allocator });
  loads += 1;
  const code = `${moduleCode(compiled)}\n// load ${String(loads)}\n`;
  const url = `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
  return (await import(url)) as Stops;
}

describe.each(["debug", "tlsf"] as const)("a call an error stops, %s", (allocator) => {
  it("gives back what it had made", async () => {
    const m = await load(allocator);
    const before = m.__perasHeap.live();
    expect([m.past(0), m.divided(7), m.piece("a,b", 1)]).toEqual([1, 1, "b!"]);
    expect(m.__perasHeap.live()).toBe(before);
    expect(() => m.past(5)).toThrow("index 5 is out of bounds: the length is 1");
    expect(m.__perasHeap.live()).toBe(before);
    expect(() => m.divided(0)).toThrow("divide by zero");
    expect(m.__perasHeap.live()).toBe(before);
    expect(() => m.endless(0)).toThrow("Maximum call stack size exceeded");
    expect(m.__perasHeap.live()).toBe(before);
    expect(() => m.piece("a,b,c", 7)).toThrow(RangeError);
    expect(m.__perasHeap.live()).toBe(before);
    // And goes on, as before.
    expect([m.past(0), m.divided(7), m.piece("a,b", 1)]).toEqual([1, 1, "b!"]);
    expect(m.__perasHeap.live()).toBe(before);
  });

  it("keeps what the module's variables hold", async () => {
    const m = await load(allocator);
    expect(m.sum()).toBe(6);
    // The variable's array grows, moved in memory, before the call stops.
    expect(() => m.keep(2)).toThrow(RangeError);
    const after = m.__perasHeap.live();
    expect(m.sum()).toBe(86);
    expect(() => m.keep(3)).toThrow(RangeError);
    expect(m.__perasHeap.live()).toBe(after);
    expect(m.sum()).toBe(206);
  });

  it("keeps what JavaScript holds, and gives back what it gave", async () => {
    const m = await load(allocator);
    const before = m.__perasHeap.live();
    const xs = m.__perasHeap.array("f64", [1, 2]);
    const spare = m.__perasHeap.array("f64", 3);
    // Grown through `inout` before the call stops, it stays grown.
    expect(() => m.extend(xs, 50)).toThrow(RangeError);
    m.__perasHeap.live();
    expect(xs.length).toBe(52);
    expect(xs.toArray().slice(0, 3)).toEqual([1, 2, 1]);
    expect(Array.from(spare.view())).toEqual([0, 0, 0]);
    // A plain array gets its values back, its copy is released.
    const plain = [5];
    expect(() => m.extend(plain, 3)).toThrow(RangeError);
    expect(plain).toEqual([5, 1, 1, 1]);
    // Given for good: the module's, so given back when the call stops.
    expect(() => m.taken(m.__perasHeap.array("f64", [4]), 9)).toThrow(RangeError);
    expect(() => m.taken([4], 9)).toThrow(RangeError);
    xs.release();
    spare.release();
    expect(m.__perasHeap.live()).toBe(before);
  });

  it("asks for no count: the memory does not grow", async () => {
    const m = await load(allocator);
    const eye = m.__perasHeap.array("f64", 1);
    // 100 MB, were it kept.
    for (let batch = 0; batch < 50; batch++) {
      for (let i = 0; i < 50; i++) expect(() => m.large(10_000)).toThrow(RangeError);
      await Promise.resolve();
    }
    expect(eye.view().buffer.byteLength).toBeLessThan(20_000_000);
    eye.release();
  });
});
