import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compile, compileManaged, moduleCode } from "../src/index.ts";

// Decision 0088, i1: the arrow of `map` and the others may take the index, as
// JavaScript's does, in an owned module on both allocators and in a managed
// one.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");

const source = `
export fn numbers(xs: Array<i32>): Array<i32> {
  const third = xs.filter((x, i) => i % 3 == 0 && x != 5);
  const marked = xs.map((x, i) => \`\${i}:\${x}\`).map((w, k) => w.length + k);
  const nested = xs.map((x, i) => xs.filter((y, j) => j < i && y < x).length);
  let out = xs.map((x, i) => x * 10 + i).concat(third).concat(marked).concat(nested);
  out.push(xs.findIndex((x, i) => x == i));
  out.push(xs.find((x, i) => x < i).unwrapOr(-1));
  if (xs.some((x, i) => x == i * 2 && i > 0)) out.push(1);
  if (xs.every((x, i) => x + i < 100)) out.push(2);
  return out;
}
export fn words(text: String): String {
  return text.split(",").filter((w, i) => i % 2 == 1 || w == "a").join("|");
}
`;

interface Module {
  numbers(xs: number[]): number[];
  words(text: string): string;
  __perasHeap?: { live(): number };
}

/** The same in JavaScript. */
function numbers(xs: number[]): number[] {
  const third = xs.filter((x, i) => i % 3 === 0 && x !== 5);
  const lengths = xs.map((x, i) => `${String(i)}:${String(x)}`).map((w, k) => w.length + k);
  const nested = xs.map((x, i) => xs.filter((y, j) => j < i && y < x).length);
  const out = xs.map((x, i) => x * 10 + i).concat(third, lengths, nested);
  out.push(xs.findIndex((x, i) => x === i));
  out.push(xs.find((x, i) => x < i) ?? -1);
  if (xs.some((x, i) => x === i * 2 && i > 0)) out.push(1);
  if (xs.every((x, i) => x + i < 100)) out.push(2);
  return out;
}

let loads = 0;

/** Imports JavaScript from its text, a new instance each time. */
async function importCode(code: string): Promise<Module> {
  loads += 1;
  const text = `${code}\n// load ${String(loads)}`;
  return (await import(
    /* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(text).toString("base64")}`
  )) as Module;
}

function check(m: Module): void {
  for (const xs of [[], [5], [3, 1, 4, 1, 5, 9, 2, 6], [0, 2, 4], [90, 91, 92, 2]])
    expect([...m.numbers(xs)], xs.join()).toEqual(numbers(xs));
  const text = "b,a,a,c,,d";
  const kept = text.split(",").filter((w, i) => i % 2 === 1 || w === "a");
  expect(m.words(text)).toBe(kept.join("|"));
  if (m.__perasHeap) expect(m.__perasHeap.live()).toBe(0);
}

describe("the index given to an arrow", () => {
  it("is JavaScript's in every mode", async () => {
    const dir = await mkdtemp(join(tmpdir(), "peras-index-"));
    try {
      const file = join(dir, "m.peras");
      const managed = join(dir, "m.apeiron");
      await writeFile(file, source);
      await writeFile(managed, source);
      for (const allocator of ["debug", "tlsf"] as const)
        check(await importCode(moduleCode(await compile(file, { perasc, allocator }))));
      check(await importCode((await compileManaged(managed, { perasc })).js));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
