import { execFile } from "node:child_process";
import { copyFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Finding F326 (decision 0093): in a debug build, a value JavaScript gives
// that its type cannot hold is refused, its path named, in both modes; a
// production build takes it as a typed array does.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");
const source = fileURLToPath(new URL("fixtures/given/given.peras", import.meta.url));

type Given = Record<string, (...args: unknown[]) => unknown>;

let folder = "";
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "peras-given-"));
});
afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
});

/** The module built in a mode, for debug or for production. */
async function load(mode: "peras" | "apeiron", allocator: "debug" | "tlsf"): Promise<Given> {
  const out = join(folder, `${mode}-${allocator}`);
  const file = join(folder, `given.${mode}`);
  await copyFile(source, file);
  await promisify(execFile)(perasc, ["build", file, "--out", out, "--allocator", allocator]);
  return (await import(pathToFileURL(join(out, "given.js")).href)) as Given;
}

const row = { name: "a", count: 2, ratio: 0.5, cells: [1, 255] };
/** Calls every type takes, and what each gives. */
const right: [name: string, args: unknown[], result: unknown][] = [
  ["id", [-2147483648], -2147483648],
  ["small", [-128, 255, -32768, 65535, 4294967295], 4294967295],
  ["wide", [-(2n ** 63n), 2n ** 64n - 1n], -(2n ** 63n)],
  ["half", [Number.POSITIVE_INFINITY], Number.POSITIVE_INFINITY],
  ["half", [Number.NaN], Number.NaN],
  ["not", [false], true],
  ["size", ["abc"], 3],
  ["count", [row], 2],
  ["counts", [[row, { ...row, cells: [] }]], 4],
  ["sum", [[1, -2, 3]], 2],
  ["either", [undefined], -1],
  ["either", [7], 7],
  ["second", [[1, 2]], 2],
  ["area", [{ kind: "Rect", values: [2, 3] }], 6],
  ["area", [{ kind: "Empty", values: [] }], 0],
  ["known", [new Map([["a", 1]]), new Set([255])], 2],
  ["depth", [[1, 2], 3], 2],
];
/** Values no type of theirs holds: the error's kind, then what it names. */
const wrong: [name: string, args: unknown[], kind: "RangeError" | "TypeError", says: string][] = [
  ["id", [3e9], "RangeError", "`x` is 3000000000, which `i32` cannot hold"],
  ["id", [1.5], "RangeError", "`x` is 1.5, which `i32` cannot hold"],
  ["id", [Number.NaN], "RangeError", "`x` is NaN, which `i32` cannot hold"],
  ["id", [], "TypeError", "`x` is undefined, which `i32` cannot hold"],
  ["id", ["7"], "TypeError", '`x` is "7", which `i32` cannot hold'],
  ["small", [128, 0, 0, 0, 0], "RangeError", "`a` is 128, which `i8` cannot hold"],
  ["small", [0, 256, 0, 0, 0], "RangeError", "`b` is 256, which `u8` cannot hold"],
  ["small", [0, 0, 32768, 0, 0], "RangeError", "`c` is 32768, which `i16` cannot hold"],
  ["small", [0, 0, 0, 65536, 0], "RangeError", "`d` is 65536, which `u16` cannot hold"],
  ["small", [0, 0, 0, 0, -1], "RangeError", "`e` is -1, which `u32` cannot hold"],
  ["wide", [2n ** 63n, 0n], "RangeError", "`a` is 9223372036854775808n, which `i64` cannot hold"],
  ["wide", [0n, -1n], "RangeError", "`b` is -1n, which `u64` cannot hold"],
  ["half", [undefined], "TypeError", "`x` is undefined, which `f64` cannot hold"],
  ["not", ["no"], "TypeError", '`on` is "no", which `bool` cannot hold'],
  ["size", [null], "TypeError", "`text` is null, which `string` cannot hold"],
  ["count", [{ ...row, count: 3e9 }], "RangeError", "`row.count` is 3000000000, which"],
  ["count", [{ name: "a" }], "TypeError", "`row.count` is undefined, which `i32` cannot hold"],
  ["count", [null], "TypeError", "`row` is null, which `struct` cannot hold"],
  ["counts", [[row, { ...row, count: 0.1 }]], "RangeError", "`rows[1].count` is 0.1, which"],
  ["counts", [[{ ...row, cells: [1, 256] }]], "RangeError", "`rows[0].cells[1]` is 256, which"],
  ["sum", [[1, 2 ** 31]], "RangeError", "`xs[1]` is 2147483648, which `i32` cannot hold"],
  ["either", [null], "TypeError", "`x` is null, which `i32` cannot hold"],
  ["second", [[1]], "TypeError", "`pair[1]` is undefined, which `i32` cannot hold"],
  ["area", [{ kind: "Circle", values: [1.5] }], "RangeError", "`shape.values[0]` is 1.5, which"],
  ["known", [new Map([["b", 0.5]]), new Set()], "RangeError", '`ages.get("b")` is 0.5, which'],
  ["known", [new Map(), new Set([7, 300])], "RangeError", "`ids.has(300)` is 300, which `u8`"],
];

describe.each(["peras", "apeiron"] as const)("a value JavaScript gives a .%s module", (mode) => {
  it("is taken in a debug build where its type can hold it", async () => {
    const m = await load(mode, "debug");
    for (const [name, args, result] of right) {
      expect(m[name]?.(...args), `${name}(${String(args)})`).toEqual(result);
    }
  });

  it("is refused in a debug build where its type cannot, its path named", async () => {
    const m = await load(mode, "debug");
    for (const [name, args, kind, says] of wrong) {
      let error: unknown;
      try {
        m[name]?.(...args);
      } catch (e) {
        error = e;
      }
      expect(error, says).toMatchObject({ name: kind });
      expect((error as Error).message).toContain(says);
    }
  });

  it("is taken in a production build as before", async () => {
    const m = await load(mode, "tlsf");
    for (const [name, args, result] of right) {
      expect(m[name]?.(...args), `${name}(${String(args)})`).toEqual(result);
    }
    if (mode === "peras") {
      // As a typed array of the type stores it (decision 0024).
      expect([m.id?.(3e9), m.id?.(1.5), m.id?.()]).toEqual([-1294967296, 1, 0]);
      expect(m.count?.({ ...row, count: 3e9 })).toBe(-1294967296);
      expect(m.sum?.([1, 2 ** 31])).toBe(-2147483647);
    }
  });
});

it("leaves a typed array as it is, which already holds numbers of one width", async () => {
  const m = await load("peras", "debug");
  expect(m.sum?.(new Uint32Array([4294967295, 3]))).toBe(2);
  expect(m.sum?.(new Float64Array([1.5, 2]))).toBe(3);
});

it("is looked at once, not again where one managed module calls another", async () => {
  await writeFile(
    join(folder, "list.apeiron"),
    "export fn at(xs: Array<i32>, i: i32): i32 {\n  return xs[i];\n}\n",
  );
  const main = join(folder, "main.apeiron");
  await writeFile(
    main,
    'import { at } from "./list.apeiron";\n\nexport fn sum(xs: Array<i32>): i32 {\n  let total = 0;\n  for (let i = 0; i < xs.length; i++) {\n    total += at(xs, i);\n  }\n  return total;\n}\n',
  );
  const out = join(folder, "two");
  await promisify(execFile)(perasc, ["build", main, "--out", out]);
  const { sum } = (await import(pathToFileURL(join(out, "main.js")).href)) as Given;
  const { at } = (await import(pathToFileURL(join(out, "list.js")).href)) as Given;
  const looked = vi.spyOn(Array.prototype, "some");
  const total = sum?.([1, 2, 3, 4]);
  const times = looked.mock.calls.length;
  looked.mockRestore();
  expect([total, times]).toEqual([10, 1]);
  expect(() => at?.([1.5], 0)).toThrow("`xs[0]` is 1.5, which `i32` cannot hold");
});
