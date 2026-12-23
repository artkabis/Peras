import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compile, compileManaged, moduleCode } from "../src/index.ts";

// Decision 0085: each constant is JavaScript's, bit for bit, and each limit
// its integer type's, in an owned module on both allocators and in a managed
// one.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");
const source = fileURLToPath(new URL("fixtures/constants/constants.peras", import.meta.url));

type Module = Record<string, (...args: unknown[]) => unknown> & {
  __perasHeap?: { live(): number };
};

let loads = 0;

/** Imports JavaScript from its text, a new instance each time. */
async function importCode(code: string): Promise<Module> {
  loads += 1;
  const text = `${code}\n// load ${String(loads)}\n`;
  return (await import(
    `data:text/javascript;base64,${Buffer.from(text).toString("base64")}`
  )) as Module;
}

const named: [string, unknown][] = [
  ["infinite", Infinity],
  ["notANumber", NaN],
  ["Math_PI", Math.PI],
  ["Math_E", Math.E],
  ["Math_LN2", Math.LN2],
  ["Math_LN10", Math.LN10],
  ["Math_LOG2E", Math.LOG2E],
  ["Math_LOG10E", Math.LOG10E],
  ["Math_SQRT2", Math.SQRT2],
  ["Math_SQRT1_2", Math.SQRT1_2],
  ["Number_EPSILON", Number.EPSILON],
  ["Number_MAX_VALUE", Number.MAX_VALUE],
  ["Number_MIN_VALUE", Number.MIN_VALUE],
  ["Number_MAX_SAFE_INTEGER", Number.MAX_SAFE_INTEGER],
  ["Number_MIN_SAFE_INTEGER", Number.MIN_SAFE_INTEGER],
  ["i8_MAX", 127],
  ["i8_MIN", -128],
  ["i16_MAX", 32767],
  ["i16_MIN", -32768],
  ["i32_MAX", 2147483647],
  ["i32_MIN", -2147483648],
  ["i64_MAX", 9223372036854775807n],
  ["i64_MIN", -9223372036854775808n],
  ["u8_MAX", 255],
  ["u8_MIN", 0],
  ["u16_MAX", 65535],
  ["u16_MIN", 0],
  ["u32_MAX", 4294967295],
  ["u32_MIN", 0],
  ["u64_MAX", 18446744073709551615n],
  ["u64_MIN", 0n],
  ["tau", 2 * Math.PI],
  ["top", 2147483647],
];

function check(m: Module): void {
  for (const [name, value] of named) {
    expect(m[name]?.(), name).toBe(value);
  }
  expect(m.largest?.([-3, -1, -2])).toBe(-1);
  expect(m.largest?.([])).toBe(-Infinity);
  for (const x of [NaN, Infinity, -Infinity, 0, -0, 1.5, Number.MAX_VALUE, Number.MIN_VALUE]) {
    expect(m.nan64?.(x), String(x)).toBe(Number.isNaN(x));
    expect(m.finite64?.(x), String(x)).toBe(Number.isFinite(x));
  }
  for (const x of [NaN, Infinity, -Infinity, 0, -0, 1.5]) {
    expect(m.nan32?.(x), String(x)).toBe(Number.isNaN(x));
    expect(m.finite32?.(x), String(x)).toBe(Number.isFinite(x));
  }
  expect(m.nanOfPop?.([1, 2, NaN])).toBe(2);
  expect(m.nanOfPop?.([1, 2])).toBe(-1);
  expect(m.own?.(1)).toBe(4);
}

describe("constants named without being declared", () => {
  for (const allocator of ["debug", "tlsf"] as const) {
    it(`are JavaScript's in an owned module, on ${allocator}`, async () => {
      const m = await importCode(moduleCode(await compile(source, { perasc, allocator })));
      check(m);
      expect(m.__perasHeap?.live()).toBe(0);
    });
  }

  it("are JavaScript's in a managed module", async () => {
    const dir = await mkdtemp(join(tmpdir(), "peras-constants-"));
    try {
      const copy = join(dir, "constants.apeiron");
      await writeFile(copy, await readFile(source, "utf8"));
      check(await importCode((await compileManaged(copy, { perasc })).js));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("are refused when they do not exist", async () => {
    const dir = await mkdtemp(join(tmpdir(), "peras-constants-"));
    try {
      for (const name of ["Number.MAX_INT", "i32.MAXIMUM", "Math.TAU", "f64.MAX"]) {
        const file = join(dir, "wrong.peras");
        await writeFile(file, `export fn f(): f64 {\n  return ${name};\n}\n`);
        await expect(compile(file, { perasc }), name).rejects.toThrow("E0200");
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
