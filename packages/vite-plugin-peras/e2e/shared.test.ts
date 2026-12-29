import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compile, compileManaged, moduleCode, type PerasOptions } from "../src/index.ts";

// Decision 0032, option r1: shared values, read only, copied on write. A
// `const` read from a place is lent only while nothing may change or move
// that place; each case where lending would be wrong gives another number,
// or a use after release on the debug allocator. Nothing is left alive.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");
const fixture = (file: string): string =>
  fileURLToPath(new URL(`fixtures/shared/${file}`, import.meta.url));
const source = fixture("shared.peras");

type Module = Record<string, (...args: unknown[]) => unknown> & {
  __perasHeap?: { live(): number };
};

let loads = 0;

/** An owned module's program, compiled as a managed one. */
async function managedCode(file: string, options: PerasOptions = {}): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "peras-shared-"));
  try {
    const copy = join(dir, "copy.apeiron");
    // A managed module moves nothing, so it takes no `sink` (E0243).
    await writeFile(copy, (await readFile(file, "utf8")).replaceAll(": sink ", ": "));
    return (await compileManaged(copy, { perasc, ...options })).js;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Imports JavaScript from its text, a new instance each time. */
async function importCode(code: string): Promise<Module> {
  loads += 1;
  const text = `${code}\n// load ${String(loads)}\n`;
  return (await import(
    `data:text/javascript;base64,${Buffer.from(text).toString("base64")}`
  )) as Module;
}

const expected: [string, unknown[], number][] = [
  ["lent", [], 12],
  ["reassigned", [], 31],
  ["index", [], 31],
  ["replaced", [], 3101],
  ["moved", [], 31],
  ["holders", [], 3417],
  ["tree", [100], 5050],
  ["nested", [], 110521],
  ["inner", [], 19],
  ["elements", [], 4371],
  ["elementFields", [], 128],
  ["stepped", [], 112],
];

describe("shared values, read only and copied on write", () => {
  for (const allocator of ["debug", "tlsf"] as const) {
    it(`give each holder its own value, and leave nothing alive, on ${allocator}`, async () => {
      const m = await importCode(moduleCode(await compile(source, { perasc, allocator })));
      for (const [name, args, want] of expected) {
        expect([name, m[name]?.(...args)]).toEqual([name, want]);
      }
      expect(m.__perasHeap?.live()).toBe(0);
    });
  }

  // A managed module gives the same values (decisions 0033 and 0095): each is
  // what it holds, counted where the module writes through one, copied at a
  // write through one of several holders.
  it("give the same values in a managed module", async () => {
    const m = await importCode(await managedCode(source));
    for (const [name, args, want] of expected) {
      expect([name, m[name]?.(...args)]).toEqual([name, want]);
    }
  });
});

// Decision 0095: every value of a program keeps what it was given, whoever
// else holds it. Each number is a program's of `holders.peras`, written by
// hand; before, a managed module gave another for most, silently (F401, F417,
// F423, F425, F428), and an owned one gave another for `lengths` (F415) or did
// not build (F416, F418 to F420, F427).
const kept: Record<string, number> = {
  actsCopied: 573,
  chosen: 51,
  copied: 1534,
  copiedFunction: 152,
  copiedIn: 55171,
  given: 4233,
  lengths: 332,
  lent: 15,
  made: 23,
  madeAgain: 1212,
  madeTwice: 511,
  mapped: 571,
  mappedShared: 43,
  nothing: 3,
  passed: 5151121,
  readOut: 443,
  rows: 123,
  shared: 15,
  sharedField: 1256,
  stored: 453,
  storedBelow: 343,
  swapped: 143,
  tuple: 51,
  unwrapped: 51,
  variant: 3115,
  versions: 162061,
  walked: 1319,
  walkedShared: 37375,
};

describe("a value keeps what it was given, whoever else holds it", () => {
  const holders = fixture("holders.peras");
  const results = (m: Module): Record<string, unknown> =>
    Object.fromEntries(Object.keys(kept).map((name) => [name, m[name]?.()]));

  for (const allocator of ["debug", "tlsf"] as const) {
    it(`in an owned module, on ${allocator}, with nothing left alive`, async () => {
      const m = await importCode(moduleCode(await compile(holders, { perasc, allocator })));
      // The module keeps one array, made before any call.
      const before = m.__perasHeap?.live();
      expect(results(m)).toEqual(kept);
      expect(m.__perasHeap?.live()).toBe(before);
    });

    it(`in a managed module, built with ${allocator}`, async () => {
      expect(results(await importCode(await managedCode(holders, { allocator })))).toEqual(kept);
    });
  }
});

// Finding F401: JavaScript sees a shared value as what it holds. Before, a
// page got the box a managed module kept it in, `{ v, n }`.
describe("a shared value seen by JavaScript", () => {
  for (const allocator of ["debug", "tlsf"] as const) {
    it(`is what it holds, for ${allocator === "debug" ? "debug" : "production"}`, async () => {
      const dir = await mkdtemp(join(tmpdir(), "peras-seen-"));
      try {
        const { js } = await compileManaged(fixture("seen.apeiron"), { perasc, allocator });
        await writeFile(join(dir, "seen.mjs"), js.replace('"./page.js"', '"./page.mjs"'));
        await writeFile(
          join(dir, "page.mjs"),
          `export const seen = [];
export const give = () => Object.freeze({ x: 4 });
export const giveIn = () => ({ p: { x: 6 }, tags: ["a", "b"] });
export const take = (p) => {
  seen.push(p);
  return p.x;
};
`,
        );
        const load = async (file: string): Promise<Module> =>
          (await import(join(dir, file))) as Module;
        const m = await load("seen.mjs");
        const { seen } = await load("page.mjs");
        // Given, taken, inside another value, twice the same.
        expect(m.make?.(3)).toEqual({ x: 3 });
        expect(m.read?.({ x: 3 })).toBe(3);
        expect(m.read?.(Object.freeze({ x: 3 }))).toBe(3);
        expect(m.makeIn?.(3)).toEqual({ p: { x: 3 }, tags: ["a"] });
        expect(m.readIn?.({ p: { x: 3 }, tags: ["a", "b"] })).toBe(32);
        expect(m.many?.(2)).toEqual([{ x: 2 }, { x: 2 }]);
        // Kept by the module and by the page: a write shows in neither other.
        for (const mine of [{ x: 7 }, Object.freeze({ x: 7 })]) {
          m.keep?.(mine);
          const before = m.held?.();
          expect([m.bump?.(), m.bump?.()]).toEqual([8, 9]);
          expect([mine, before, m.held?.()]).toEqual([{ x: 7 }, { x: 7 }, { x: 9 }]);
        }
        const given = { x: 1 };
        const changed = m.changed?.(given) as object;
        expect([given, changed]).toEqual([{ x: 1 }, { x: 101 }]);
        // Its count shows nowhere.
        expect(Reflect.ownKeys(changed)).toEqual(["x"]);
        // A type that holds itself.
        const leaf = { value: 1, left: undefined, right: undefined };
        const tree = { value: 2, left: leaf, right: { value: 3, left: leaf, right: undefined } };
        expect(m.tree?.()).toEqual(tree);
        expect(m.sum?.(tree)).toBe(7);
        expect(m.sum?.({ value: 5, left: { value: 6 } })).toBe(11);
        // Through an `extern`: given frozen, changed, taken twice.
        expect(m.fromPage?.()).toBe(400 + 50 + 62);
        expect(seen).toEqual([{ x: 4 }, { x: 5 }]);
        // As JSON.
        expect(m.written?.(3)).toBe('{"p":{"x":3},"tags":["a"]}');
        expect(m.readBack?.('{"p":{"x":3},"tags":["z"]}')).toBe(34);
        expect(m.readBack?.('{"p":{"y":3},"tags":["z"]}')).toBeLessThan(0);
        expect(m.treeBack?.(m.treeText?.())).toBe(7);
        // Finding F421: a type that holds itself was read six deep, no more.
        const deep = (n: number): unknown =>
          n === 0 ? null : { value: 1, left: deep(n - 1), right: null };
        for (const n of [5, 6, 7, 50]) {
          expect(m.treeBack?.(JSON.stringify({ root: deep(n) }))).toBe(n);
        }
        // A wrong one is named by the path to it, in a debug build.
        const wrong = (): unknown => m.readIn?.({ p: { x: 3.5 }, tags: [] });
        if (allocator === "debug") {
          expect(wrong).toThrow("`q.p.x` is 3.5, which `i32` cannot hold");
        } else {
          expect(wrong).not.toThrow();
        }
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    });
  }
});
