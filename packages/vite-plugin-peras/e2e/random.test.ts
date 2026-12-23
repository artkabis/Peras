import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compile, moduleCode } from "../src/index.ts";

// Decision 0085: `random-peras`, imported by its name, gives the numbers of
// sfc32, on both allocators, and a `@frame` function may draw from it.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");

const program = `import { Random } from "random-peras";

export fn draws(seed: i32, n: i32): Array<f64> {
  let r = Random.new(seed);
  let out: Array<f64> = [];
  for (let i = 0; i < n; i++) {
    out.push(r.next());
  }
  return out;
}

export fn below(seed: i32, n: i32, most: i32): Array<i32> {
  let r = Random.new(seed);
  let out: Array<i32> = [];
  for (let i = 0; i < n; i++) {
    out.push(r.below(most));
  }
  return out;
}

@frame
export fn fill(xs: inout Array<f64>, seed: i32): void {
  let r = Random.new(seed);
  for (let i = 0; i < xs.length; i++) {
    xs[i] = r.next();
  }
}
`;

/** sfc32, as its author gives it, fifteen draws thrown away. */
function sfc32(seed: number): () => number {
  let [a, b, c, counter] = [0, seed | 0, 0, 1];
  const next = (): number => {
    const t = (((a + b) | 0) + counter) | 0;
    counter = (counter + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (((c << 21) | (c >>> 11)) + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < 15; i++) next();
  return next;
}

interface Module {
  draws(seed: number, n: number): number[];
  below(seed: number, n: number, most: number): number[];
}

describe("random-peras", () => {
  for (const allocator of ["debug", "tlsf"] as const) {
    it(`gives sfc32's numbers for a seed, on ${allocator}`, async () => {
      const dir = await mkdtemp(join(tmpdir(), "peras-random-"));
      try {
        await cp(
          join(root, "packages", "random-peras"),
          join(dir, "node_modules", "random-peras"),
          { recursive: true },
        );
        const file = join(dir, "program.peras");
        await writeFile(file, program);
        const code = `${moduleCode(await compile(file, { perasc, allocator }))}\n// ${allocator}\n`;
        const m = (await import(
          `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`
        )) as Module;
        for (const seed of [0, 1, 42, -2147483648, -1]) {
          const next = sfc32(seed);
          expect(m.draws(seed, 1000)).toEqual(Array.from({ length: 1000 }, next));
        }
        const dice = m.below(7, 6000, 6);
        expect([...new Set(dice)].sort()).toEqual([0, 1, 2, 3, 4, 5]);
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    });
  }
});
