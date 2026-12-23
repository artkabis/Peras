import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compile, compileManaged, moduleCode } from "../src/index.ts";

// Decision 0089: `shift` and `unshift` give what JavaScript's give, among the
// other operations that change an array, drawn from a seed, on both allocators
// and managed.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");
const file = fileURLToPath(new URL("fixtures/queue/ops.peras", import.meta.url));

const kinds = ["ints", "bytes", "shorts", "floats", "longs", "words", "jobs"] as const;
type Kind = (typeof kinds)[number];
type Module = Record<Kind, (ops: number[]) => string> & { __perasHeap?: { live(): number } };

/** What an element shows, from the number it was made of. */
const reads: Record<Kind, (v: number) => number> = {
  ints: (v) => v,
  bytes: (v) => v & 255,
  shorts: (v) => v % 30000,
  floats: (v) => v,
  longs: (v) => v,
  words: (v) => `w${String(v)}-`.length,
  jobs: (v) => v + `j${String(v)}`.length,
};

/** The program of the fixture, in JavaScript, each element by its number. */
function reference(ops: number[], read: (v: number) => number): string {
  let q: number[] = [];
  let sum = 0;
  for (let k = 0; k + 1 < ops.length; k += 2) {
    const op = ops[k] ?? 0;
    const v = ops[k + 1] ?? 0;
    if (op < 4) q.push(v);
    else if (op < 7) {
      const x = q.shift();
      sum = x === undefined ? sum + 1 : (sum * 31 + read(x)) % 1000003;
    } else if (op === 7) q.unshift(v);
    else if (op === 8) {
      const x = q.pop();
      if (x !== undefined) sum = (sum * 37 + read(x)) % 1000003;
    } else if (op === 9 && q.length > 0) q[v % q.length] = v;
    else if (op === 10) {
      const other = q.slice();
      other.shift();
      other.push(v);
      sum += other.length;
      q = other;
    } else if (op === 11) q = q.slice(1).concat(q.slice(0, 1));
    else q.reverse();
  }
  return [sum, ...q.map(read)].join();
}

/** Draws of a seed, `below` left out. */
function draws(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return Math.floor((state / 0x80000000) * below);
  };
}

/** The program of long.peras, in JavaScript, by an index that advances. */
function long(waiting: number, served: number): string {
  const queue = Array.from({ length: waiting }, (_, i) => i);
  let head = 0;
  let sum = 0;
  const take = (): void => {
    sum = (sum * 3 + (queue[head++] ?? -1)) % 65521;
  };
  for (let i = 0; i < served; i++) {
    queue.push(i * 2);
    if (i % 3 === 0) queue.push(i);
    take();
  }
  const rest = Math.min(7, queue.length - head);
  while (head < queue.length) take();
  return `${String(sum)} ${String(rest)} 5 true 0`;
}

/** Its other function. */
function turned(waiting: number, served: number): string {
  let sum = 0;
  for (let i = 0; i < served; i++) sum = (sum * 3 + (i % 251)) % 65521;
  return `${String(sum)} ${String(waiting)} ${String((waiting + served - 1) % 251)} ${String(served % 251)}`;
}

let loads = 0;

/** Imports JavaScript from its text, a new instance each time. */
async function importCode<T = Module>(code: string): Promise<T> {
  loads += 1;
  const text = `${code}\n// load ${String(loads)}`;
  return (await import(
    /* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(text).toString("base64")}`
  )) as T;
}

/** 2,500 programs of up to 60 operations, 100,000 in all or more. */
function check(m: Module, mode: string): void {
  const draw = draws(89);
  for (let program = 0; program < 2500; program++) {
    // Some push more than they take, some take more, some hold a long queue.
    const pushes = program % 3 === 0 ? 4 : 13;
    const ops = Array.from({ length: program % 50 === 0 ? 600 : 10 + draw(50) }, () => [
      draw(pushes) < 4 ? draw(4) : draw(13),
      draw(20000),
    ]).flat();
    const kind = kinds[program % kinds.length] ?? "ints";
    expect(m[kind](ops), `${mode}, ${kind}, program ${String(program)}`).toBe(
      reference(ops, reads[kind]),
    );
  }
}

describe("a queue", () => {
  for (const allocator of ["debug", "tlsf"] as const) {
    it(`gives what JavaScript's gives in an owned module, on ${allocator}`, async () => {
      const m = await importCode(moduleCode(await compile(file, { perasc, allocator })));
      check(m, allocator);
      expect(m.__perasHeap?.live()).toBe(0);
    });
  }

  it("gives what JavaScript's gives in a managed module", async () => {
    const dir = await mkdtemp(join(tmpdir(), "peras-queue-"));
    try {
      const copy = join(dir, "ops.apeiron");
      await copyFile(file, copy);
      check(await importCode((await compileManaged(copy, { perasc })).js), "managed");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("holds a long line as a short one, from both ends", async () => {
    interface Long {
      long(waiting: number, served: number): string;
      turned(waiting: number, served: number): string;
    }
    const source = fileURLToPath(new URL("fixtures/queue/long.peras", import.meta.url));
    const dir = await mkdtemp(join(tmpdir(), "peras-queue-"));
    try {
      const copy = join(dir, "long.apeiron");
      await copyFile(source, copy);
      const codes = [
        moduleCode(await compile(source, { perasc, allocator: "debug" })),
        moduleCode(await compile(source, { perasc, allocator: "tlsf" })),
        (await compileManaged(copy, { perasc })).js,
      ];
      for (const code of codes) {
        const m = await importCode<Long>(code);
        for (const [waiting, served] of [
          [0, 10],
          [100, 5000],
          [90000, 150000],
        ] as [number, number][])
          expect(m.long(waiting, served)).toBe(long(waiting, served));
        for (const [waiting, served] of [
          [1, 1000],
          [70000, 3000],
        ] as [number, number][])
          expect(m.turned(waiting, served)).toBe(turned(waiting, served));
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
