import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compile, compileManaged, moduleCode } from "../src/index.ts";

// Decision 0094: a chain of `map` and `filter` as one loop, `keys()`,
// `values()` and `entries()`, a pair taken apart, and `forEach`, in an owned
// module on both allocators and in a managed one, in debug and for production.
// Chains drawn at random are held against JavaScript's by
// scripts/bench-iterators.mjs --check.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");

const source = `
struct User {
  name: String,
  age: i32,
}

struct Tag {
  name: String,
  parts: Array<String>,
}

struct Node {
  value: i32,
}

export fn keysOf(words: Array<String>): Array<String> {
  let m: Map<String, i32> = Map.new();
  for (const w of words) {
    m.set(w.copy(), w.length);
  }
  return m.keys();
}

export fn totalOf(words: Array<String>): i32 {
  let m: Map<String, i32> = Map.new();
  for (const w of words) {
    m.set(w.copy(), w.length);
  }
  let n = 0;
  for (const v of m.values()) {
    n += v;
  }
  for (const [k, v] of m) {
    n += v * k.length;
  }
  for (const [k, v] of m.entries()) {
    n += v + k.length;
  }
  for (const k of m.keys()) {
    n += k.length;
  }
  m.forEach((v, k) => {
    if (v == 3) {
      return;
    }
    n += v * 100 + k.length;
  });
  m.forEach((v) => { n += v; });
  return n;
}

export fn places(xs: Array<f64>): f64 {
  let n = 0.0;
  for (const [i, x] of xs.entries()) {
    n += x * i.toF64();
  }
  for (const i of xs.keys()) {
    n += xs[i];
  }
  for (const x of xs.values()) {
    n += x;
  }
  xs.forEach((x, i) => {
    if (x > 5.0) {
      return;
    }
    n += x * i.toF64();
  });
  xs.forEach((x) => n += x);
  return n;
}

export fn labels(us: Array<User>): Array<String> {
  return us.entries().map(([i, u]) => i.toString() + ":" + u.name);
}

export fn long(us: Array<User>): Array<i32> {
  return us.entries().filter(([_, u]) => u.name.length > 3).map(([i, _]) => i);
}

export fn pairs(us: Array<User>): i32 {
  const ps = us.map((u) => (u.name.copy(), u.age));
  let n = 0;
  for (const [name, age] of ps) {
    n += name.length * age;
  }
  return n + ps.filter(([_, age]) => age > 20).map(([name]) => name.length).reduce((a, x) => a + x, 0);
}

export fn whole(us: Array<User>): i32 {
  let n = 0;
  for (const e of us.entries()) {
    n += e.0 + e.1.age;
  }
  return n;
}

export fn seconds(us: Array<User>): Array<String> {
  let out: Array<String> = [];
  us.filter((u) => u.age > 20).forEach((u, i) => {
    if (i % 2 == 0) {
      out.push(u.name.copy());
    }
  });
  return out;
}

export fn unique(words: Array<String>): String {
  let s: Set<String> = Set.new();
  for (const w of words) {
    s.add(w.copy());
  }
  let n = 0;
  s.forEach((w) => { n += w.length; });
  return s.values().filter((w) => w.length > 1).map((w) => w + n.toString()).join("|");
}

export fn nested(rows: Array<Array<String>>): Array<Array<String>> {
  return rows.filter((r) => r.length > 0).filter((r) => r[0].length > 1);
}

export fn deep(rows: Array<Array<Array<String>>>): Array<Array<Array<String>>> {
  return rows.filter((r) => r.length > 0).filter((r) => r.length < 3);
}

export fn tagged(names: Array<String>): Array<Tag> {
  return names
    .map((n) => Tag(n.copy(), n.split("a")))
    .filter((t) => t.parts.length > 1);
}

export fn kept(names: Array<String>): Array<Tag> {
  const tags = names.map((n) => Tag(n.copy(), n.split("a")));
  return tags.filter((t) => t.parts.length > 1).filter((t) => t.name.length > 2);
}

export fn shared(ns: Array<i32>): i32 {
  const nodes = ns.map((n) => Rc.new(Node(n)));
  const big = nodes.filter((_n, i) => i > 0).filter((_n, i) => i < 3);
  let total = 0;
  for (const n of big) {
    total += n.value;
  }
  return total * 100 + nodes.length + big.length;
}

export fn holding(names: Array<String>): Array<Option<String>> {
  return names.map((n) => Some(n.toUpperCase())).filter((o) => o.isSome()).filter((o) => o.isSome());
}

export fn lazily(xs: Array<i32>, k: i32): bool {
  return k > 0 && xs.map((x) => x * k).some((x) => x > 6);
}

export fn eitherOf(xs: Array<i32>, k: i32): i32 {
  if (k > 5 || xs.map((x) => x + k).every((x) => x > 0)) {
    return xs.map((x) => x + k).filter((x) => x > 2).length;
  }
  let n = 0;
  while (xs.map((x) => x + n).filter((x) => x > 5).length < 2 && n < 20) {
    n++;
  }
  return n;
}

export fn within(xs: Array<i32>): Array<i32> {
  return xs
    .map((x) => xs.filter((y) => y < x).map((y) => y * 2).reduce((a, y) => a + y, 0))
    .filter((s) => s > xs.map((x) => x + 1).filter((x) => x > 100).length);
}

export fn swapped(xs: Array<String>): Map<String, i32> {
  let m: Map<String, i32> = Map.new();
  for (const [i, x] of xs.entries()) {
    m.set(x.copy(), i);
  }
  let back: Map<String, i32> = Map.new();
  for (const [k, v] of m) {
    back.set(k + "!", v);
  }
  const olds = back.keys();
  for (const k of olds) {
    if (k.length < 3) {
      back.delete(k);
    }
  }
  return back;
}

export fn sorted(xs: Array<String>): String {
  let es = xs.entries();
  es.sortBy(([_, x]) => x);
  return es.map(([i, x]) => x + i.toString()).join(" ");
}

export fn matched(xs: Array<i32>, k: i32): i32 {
  const got = xs.map((x) => x + k).filter((x) => x % 2 == 0).find((x) => x > 3);
  let n = 0;
  match (got) {
    Some(x) => {
      n = xs.map((y) => y + x).filter((y) => y > 5).length;
    },
    None => {
      xs.filter((y) => y > 1).forEach((y) => {
        n += y;
      });
    },
  }
  return n + match (got) {
    Some(x) => xs.map((y) => y + x).filter((y) => y > 5).length,
    None => 1000,
  };
}

fn squares<T: Numeric>(xs: Array<T>, least: T): i32 {
  return xs.map((x) => x * x).filter((x) => x > least).length;
}

export fn generic(xs: Array<i32>, ys: Array<f64>): i32 {
  return squares(xs, 5) * 10 + squares(ys, 5.0);
}

export fn grid(n: i32): Array<Array<i32>> {
  const row = Array.from({ length: n }, (_, i) => i);
  return row.map((x) => row.map((y) => x * y)).filter((r) => r.length > 0);
}

export fn found(us: Array<Tag>): Option<Tag> {
  return us.filter((t) => t.name.length > 1).find((t) => t.parts.length > 1);
}

export fn both(xs: Array<i32>): i32 {
  let n = 0;
  xs.forEach((x, i) => {
    xs.forEach((y) => {
      if (y == x) {
        return;
      }
      n += y * i;
    });
    if (x > 2) {
      return;
    }
    n += 100;
  });
  return n;
}

export fn chosen(m: Map<String, Array<i32>>): i32 {
  let n = 0;
  for (const [k, vs] of m) {
    for (const [i, v] of vs.entries()) {
      n += v * i + k.length;
    }
  }
  return n + m.values().map((vs) => vs.length).reduce((a, x) => a + x, 0) + m.entries().filter(([_, vs]) => vs.length > 1).length;
}

// What runs between two elements changes what the chain reads: an array at
// each step, in the order of the program.
export fn seen(xs: Array<i32>): i32 {
  let stack = [1, 2, 3];
  return xs.map((x) => x * stack.length).filter((x) => stack.pop().isSome() || x > 0).length;
}
`;

interface User {
  name: string;
  age: number;
}
interface Tag {
  name: string;
  parts: string[];
}
interface Module {
  keysOf(words: string[]): string[];
  totalOf(words: string[]): number;
  places(xs: number[]): number;
  labels(us: User[]): string[];
  long(us: User[]): number[];
  pairs(us: User[]): number;
  whole(us: User[]): number;
  seconds(us: User[]): string[];
  unique(words: string[]): string;
  nested(rows: string[][]): string[][];
  deep(rows: string[][][]): string[][][];
  tagged(names: string[]): Tag[];
  kept(names: string[]): Tag[];
  shared(ns: number[]): number;
  holding(names: string[]): (string | undefined)[];
  lazily(xs: number[], k: number): boolean;
  eitherOf(xs: number[], k: number): number;
  within(xs: number[]): number[];
  swapped(xs: string[]): Map<string, number>;
  sorted(xs: string[]): string;
  matched(xs: number[], k: number): number;
  generic(xs: number[], ys: number[]): number;
  grid(n: number): number[][];
  found(us: Tag[]): Tag | undefined;
  both(xs: number[]): number;
  chosen(m: Map<string, number[]>): number;
  seen(xs: number[]): number;
  __perasHeap?: { live(): number };
}

const users = [
  { name: "Ann", age: 30 },
  { name: "Zoe", age: 19 },
  { name: "Bob", age: 44 },
  { name: "Zachary", age: 25 },
  { name: "Evelyn", age: 21 },
];
const words = ["a", "bee", "sea", "deep", "bee", "e"];

let loads = 0;

/** Imports JavaScript from its text, a new instance each time. */
async function importCode(code: string): Promise<Module> {
  loads += 1;
  const base64 = Buffer.from(code).toString("base64");
  return (await import(
    `data:text/javascript;base64,${base64}#iterators-${String(loads)}`
  )) as Module;
}

function check(m: Module): void {
  const before = m.__perasHeap?.live();
  // Walks, pairs and forEach.
  expect(m.keysOf(words)).toEqual(["a", "bee", "sea", "deep", "e"]);
  expect(m.totalOf(words)).toBe(702);
  expect(m.places([0, 1, 2, 3, 9])).toBe(109);
  expect(m.labels(users)).toEqual(["0:Ann", "1:Zoe", "2:Bob", "3:Zachary", "4:Evelyn"]);
  expect([...m.long(users)]).toEqual([3, 4]);
  expect(m.pairs(users)).toBe(599);
  expect(m.whole(users)).toBe(149);
  expect(m.seconds(users)).toEqual(["Ann", "Zachary"]);
  expect(m.unique(words)).toBe("bee12|sea12|deep12");
  expect(m.both([1, 2, 3, 4])).toBe(240);
  expect(
    m.chosen(
      new Map([
        ["a", [1, 2, 3]],
        ["bc", [4]],
      ]),
    ),
  ).toBe(18);
  expect(m.sorted(["pear", "apple", "fig"])).toBe("apple1 fig2 pear0");
  expect([...m.swapped(["a", "bee", "c", "dd"])]).toEqual([
    ["bee!", 1],
    ["dd!", 3],
  ]);
  // Chains that keep arrays, structures, shared values and options.
  expect(m.nested([["a"], [], ["bc", "d"], ["ef"]])).toEqual([["bc", "d"], ["ef"]]);
  expect(m.deep([[["a", "b"], []], [], [["c"], ["d"], ["e"]], [["f"]]])).toEqual([
    [["a", "b"], []],
    [["f"]],
  ]);
  const banana = { name: "banana", parts: ["b", "n", "n", ""] };
  expect(m.tagged(["banana", "x", "ca"])).toEqual([banana, { name: "ca", parts: ["c", ""] }]);
  expect(m.kept(["banana", "x", "ca"])).toEqual([banana]);
  expect(m.shared([3, 4, 5, 6, 7])).toBe(1508);
  expect(m.holding(["a", "b"])).toEqual(["A", "B"]);
  expect(m.found([{ name: "a", parts: ["x", "y"] }, banana])).toEqual(banana);
  // Chains inside conditions, matches, other chains and generic functions.
  expect(m.lazily([1, 2, 3], 0)).toBe(false);
  expect(m.lazily([1, 2, 3], 3)).toBe(true);
  expect([9, 1, -5].map((k) => m.eitherOf([1, 2, 3], k))).toEqual([3, 2, 4]);
  expect([...m.within([5, 1, 4, 2])]).toEqual([14, 6, 2]);
  expect(m.matched([1, 2, 3, 4], 1)).toBe(6);
  expect(m.matched([1, 2], -10)).toBe(1002);
  expect(m.generic([1, 2, 3, 4], [1, 2.5, 3])).toBe(22);
  expect(m.grid(3).map((r) => [...r])).toEqual([
    [0, 0, 0],
    [0, 1, 2],
    [0, 2, 4],
  ]);
  expect(m.seen([5, 6, 7, 8])).toBe(4);
  expect(m.__perasHeap?.live()).toBe(before);
}

describe("chains, walks, pairs and forEach (decision 0094)", () => {
  it("gives what JavaScript gives, in both modes and on both allocators", async () => {
    const dir = await mkdtemp(join(tmpdir(), "peras-iterators-"));
    try {
      const file = join(dir, "iterators.peras");
      const managed = join(dir, "iterators.apeiron");
      await writeFile(file, source);
      await writeFile(managed, source);
      for (const allocator of ["debug", "tlsf"] as const) {
        check(await importCode(moduleCode(await compile(file, { perasc, allocator }))));
        check(await importCode((await compileManaged(managed, { perasc, allocator })).js));
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
