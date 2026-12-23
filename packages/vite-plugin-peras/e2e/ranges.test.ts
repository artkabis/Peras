import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compile, compileManaged, moduleCode } from "../src/index.ts";

// Decision 0088: arrays filled at once, ranges and the index of an arrow give
// what the same JavaScript gives, on both allocators and managed.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");
const fixtures = fileURLToPath(new URL("fixtures/ranges", import.meta.url));

type Fn = (...args: (number | number[])[]) => number | string | number[];
type Module = Record<string, Fn> & { __perasHeap?: { live(): number } };

let loads = 0;

/** Imports JavaScript from its text, a new instance each time. */
async function importCode(code: string): Promise<Module> {
  loads += 1;
  const text = `${code}\n// load ${String(loads)}`;
  return (await import(
    /* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(text).toString("base64")}`
  )) as Module;
}

/** A fixture built in the three ways; each checked, no block left. */
async function each(name: string, check: (m: Module, mode: string) => void): Promise<void> {
  const file = join(fixtures, `${name}.peras`);
  for (const allocator of ["debug", "tlsf"] as const) {
    const m = await importCode(moduleCode(await compile(file, { perasc, allocator })));
    check(m, allocator);
    expect(m.__perasHeap?.live(), allocator).toBe(0);
  }
  const dir = await mkdtemp(join(tmpdir(), "peras-ranges-"));
  try {
    const managed = join(dir, `${name}.apeiron`);
    await copyFile(file, managed);
    check(await importCode((await compileManaged(managed, { perasc })).js), "managed");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const list = (n: number, f: (i: number) => number | string): string =>
  Array.from({ length: n }, (_, i) => f(i)).join();

/** `f` of filled.peras: rows, structures and numbers, each place its own. */
function places(n: number): number {
  const grid = Array.from({ length: n }, () => [0, 0, 0]);
  let sum = 0;
  let parts = 0;
  for (let i = 0; i < n; i++) {
    (grid[i] ?? [])[i % 3] = i;
    parts += 4 + i + 2;
  }
  for (const row of grid) sum = sum * 5 + row.reduce((acc, v) => acc * 3 + v, 0);
  return sum + parts + 3 * n + n * (n - 1);
}

describe("arrays filled at once, ranges and the index", () => {
  it("fill each place with its own value", async () => {
    await each("filled", (m, mode) => {
      for (const n of [0, 1, 2, 5, 70]) {
        const at = `${mode}, ${String(n)}`;
        expect(String(m.a?.(n)), at).toBe(list(n, () => 7));
        expect(String(m.b?.(n)), at).toBe(list(n, () => n + 1));
        expect(String(m.c?.(n)), at).toBe(list(n, (i) => (i * i) % 97));
        expect(m.d?.(n), at).toBe(list(n, (i) => `k${String(i)}`));
        const words = Array.from({ length: n }, (_, i) => (i === 1 ? "né!" : "né"));
        expect(m.e?.(n), at).toBe(`${words.join("|")}né`);
        if (n < 9) expect(m.f?.(n), at).toBe(places(n));
      }
    });
  });

  it("stop at a length below zero", async () => {
    for (const options of [{ allocator: "debug" }, { allocator: "tlsf" }] as const) {
      const file = join(fixtures, "filled.peras");
      const m = await importCode(moduleCode(await compile(file, { perasc, ...options })));
      expect(() => m.a?.(-1)).toThrow();
    }
  });

  it("count a range as the loop does, its end computed once", async () => {
    await each("ranges", (m, mode) => {
      for (const n of [-2, 0, 1, 9]) {
        let sum = 0;
        for (let i = 0; i < n; i++) sum += (i * i) % 7;
        expect(m.a?.(n), mode).toBe(sum);
      }
      for (const [from, to] of [
        [0, 0],
        [2, 12],
        [5, 1],
      ] as [number, number][]) {
        let sum = 0;
        for (let i = from; i < to; i++)
          if (i !== 3) for (let j = i; j < to + 1 && j <= 9; j++) sum = ((sum * 3) % 1009) + j;
        expect(m.b?.(from, to), mode).toBe(sum);
      }
      for (const xs of [[], [4], [1, 2, 3]]) {
        const twice = [...xs, ...xs];
        expect(m.c?.(xs), mode).toBe(twice.reduce((sum, x, i) => sum + x * i, 3));
      }
      // Each arrow keeps the `i` of its own turn.
      expect(m.d?.(), mode).toBe(1012);
    });
  });

  it("run an arrow only where JavaScript would, and give copies", async () => {
    await each("order", (m, mode) => {
      expect(m.lazy?.([3, 1, 4], []), mode).toBe("false 8 4 4");
      expect(m.lazy?.([], []), mode).toBe("false -4 1 0");
      expect(m.held?.(3), mode).toBe(122);
    });
  });

  it("make functions from an array's elements and from an index", async () => {
    await each("functions", (m, mode) => {
      for (const xs of [[], [4, 7]]) {
        let sum = xs.reduce((acc, v) => acc + Math.trunc(v / 2), 0);
        const add = (v: number): void => {
          sum = sum * 7 + v;
        };
        for (const p of xs) add(10 + p);
        for (const v of [5, 4, 3]) add(v);
        for (const [i, p] of xs.entries()) add(5 + p * i);
        for (const p of xs) add(3 + p);
        expect(m.a?.(xs), mode).toBe(sum % 100003);
      }
    });
  });
});
