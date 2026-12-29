// Programs drawn over values that several names hold: structures, tuples of
// them, options, maps, variants, arrays of arrays, functions, trees of shared
// values; each written, copied, given to a function that changes it, kept by
// the module, then all of it shown as one text. An owned module and a managed
// one must give the same (decision 0095), and so must the managed one cut in
// two files. scripts/bench-shared-seen.mjs builds and compares them.
import { draws } from "./stats.mjs";

/** The types and the functions the programs share; what another file gives,
 * when a program is cut in two. */
export const HEAD = `struct S {
  v: i32;
}

struct Box {
  s: S;
  n: i32;
}

struct Mesh {
  tris: Array<i32>;
  n: i32;
  s: S;
}

struct Deep {
  inner: Rc<Mesh>;
  n: i32;
}

enum Kind {
  One(S),
  Two(Box, i32),
  Empty,
}

struct Node {
  value: i32;
  left: Option<Rc<Node>>;
  right: Option<Rc<Node>>;
}

struct Names {
  list: Array<i32>;
  n: i32;
}

let stay = [S(1), S(2)];

let stayBox = Box(S(1), 1);

fn reset(): void {
  stay[0] = S(1);
  stay[1] = S(2);
  stayBox = Box(S(1), 1);
}

fn touch(k: i32): i32 {
  stay[0].v += k;
  stayBox.s.v += k;
  return stay[0].v;
}

fn keep(s: S): void {
  stay[0] = s;
}

fn give(): S {
  return stay[0];
}

fn keepBox(b: Box): void {
  stayBox = b;
}

fn giveBox(): Box {
  return stayBox;
}

fn both(a: inout S, b: S): i32 {
  a.v += 5;
  return a.v * 10 + b.v;
}

fn boxy(b: inout Box, s: S): i32 {
  b.s.v += 5;
  b.n += 1;
  return b.s.v * 10 + s.v;
}

fn boxes(b: inout Box, c: Box): i32 {
  b.s.v += 5;
  b.s = S(b.s.v + c.s.v);
  return b.s.v * 10 + c.s.v + c.n;
}

fn shares(d: inout Deep, r: Rc<Mesh>): i32 {
  d.n += 1;
  return d.n * 10 + r.n;
}

fn long(m: inout Mesh, s: S): i32 {
  m.tris.push(s.v);
  m.s.v += 1;
  return m.s.v * 10 + s.v;
}

fn wide(n: inout Names, k: i32): void {
  n.list.push(k);
  n.n += 1;
}

fn bump(s: inout S): void {
  s.v += 1;
}

fn grow(b: inout Box, s: S): void {
  b.s = s;
  b.s.v += 1;
  b.n += 1;
}

impl S {
  fn up(inout self, k: i32): i32 {
    self.v += k;
    return self.v;
  }

  fn take(inout self, o: S): i32 {
    self.v += 9;
    return self.v * 10 + o.v;
  }

  fn give(self, o: inout S): i32 {
    o.v += 9;
    return self.v * 10 + o.v;
  }

  fn pair(self): Box {
    return Box(self, self.v);
  }

  fn plus(self, k: i32): S {
    return S(self.v + k);
  }
}

impl Box {
  fn up(inout self): void {
    self.s.v += 1;
    self.n += 1;
  }

  fn eat(inout self, s: S): i32 {
    self.s.v += 3;
    return self.s.v * 10 + s.v;
  }

  fn inner(self): S {
    return self.s;
  }
}

fn same(s: S): S {
  return s;
}

fn kept(b: Box): Box {
  let c = b;
  c.s.v += 100;
  return c;
}

fn sameR(r: Rc<Mesh>): Rc<Mesh> {
  return r;
}

fn wider(r: Rc<Mesh>): Rc<Mesh> {
  let w = r;
  w.tris.push(7);
  w.n += 1;
  return w;
}

fn inside(d: Deep): Rc<Mesh> {
  return d.inner;
}

fn moved(d: Deep): Deep {
  let e = d;
  e.n += 10;
  e.inner.n += 10;
  return e;
}

fn mesh(k: i32): Rc<Mesh> {
  return Rc.new(Mesh([k, k + 1], k, S(k)));
}

fn put(t: Option<Rc<Node>>, k: i32): Option<Rc<Node>> {
  match (t) {
    Some(n) => {
      let m = n;
      if (k < n.value) {
        m.left = put(n.left, k);
      } else {
        m.right = put(n.right, k);
      }
      return Some(m);
    },
    None => {
      return Some(Rc.new(Node(k, None, None)));
    },
  }
}

fn more(t: Option<Rc<Node>>, k: i32): Option<Rc<Node>> {
  match (t) {
    Some(n) => {
      let m = n;
      m.value += k;
      m.left = more(m.left, k);
      return Some(m);
    },
    None => {
      return None;
    },
  }
}

fn textS(s: S): String {
  return s.v.toString();
}

fn textB(b: Box): String {
  return b.s.v.toString() + "/" + b.n.toString();
}

fn textN(n: Names): String {
  return n.list.map((x) => x.toString()).join(" ") + "/" + n.n.toString();
}

fn textR(r: Rc<Mesh>): String {
  let t = r.n.toString() + "/" + r.s.v.toString() + "[";
  for (const x of r.tris) {
    t = t + x.toString() + " ";
  }
  return t + "]";
}

fn textD(d: Deep): String {
  return textR(d.inner) + "/" + d.n.toString();
}

fn textT(t: Option<Rc<Node>>): String {
  match (t) {
    Some(n) => {
      return "(" + textT(n.left) + n.value.toString() + textT(n.right) + ")";
    },
    None => {
      return ".";
    },
  }
}

fn textK(k: Kind): String {
  match (k) {
    One(s) => {
      return "one" + s.v.toString();
    },
    Two(b, n) => {
      return "two" + textB(b) + n.toString();
    },
    Empty => {
      return "empty";
    },
  }
}
`;

/** What stays with the programs: a function crosses no file. */
export const OWN = `struct Fun {
  f: (i32) => i32;
  n: i32;
}

let store = [S(1), S(2)];

fn applied(f: Fun, x: i32): i32 {
  const g = f.f;
  return g(x);
}

fn late(s: S): i32 {
  store[0].v += 4;
  return s.v * 100 + store[0].v;
}
`;

/** The function that shows each. */
const SHOW = { S: "textS", Box: "textB", Rc: "textR", Deep: "textD" };
/** @typedef {keyof typeof SHOW} Held What a name holds. */
/** @typedef {string | (() => string)} Choice */

/** The body of one program, a function that gives a text.
 * @param {number} seed
 * @returns {string} */
export function drawn(seed) {
  const next = draws(seed + 1);
  /** @param {readonly Choice[]} of */
  const pick = (of) => {
    const one = of[Math.floor(next() * of.length)] ?? "";
    return typeof one === "function" ? one() : one;
  };
  const k = () => String(Math.floor(next() * 90) + 1);
  const i = () => pick(["0", "1"]);
  let last = 9;
  /** @param {string} of */
  const fresh = (of) => {
    last += 1;
    return `${of}${String(last)}`;
  };
  const HELD = /** @type {const} */ (["S", "Box", "Rc", "Deep", "Rc", "Deep"]);
  const held = () => HELD[Math.floor(next() * HELD.length)] ?? "S";
  /** The variables of each type, and its constants. @type {Record<Held, string[]>} */
  const names = { S: ["s0", "s1"], Box: ["b0", "b1"], Rc: ["r0", "r1"], Deep: ["d0", "d1"] };
  /** @type {Record<Held, string[]>} */
  const consts = { S: [], Box: [], Rc: [], Deep: [] };
  let deep = 0;
  /** A value: a new one below three levels. @param {string} least @param {readonly Choice[]} of */
  const value = (least, of) => {
    if (deep > 2) return least;
    deep += 1;
    const one = pick(of);
    deep -= 1;
    return one;
  };
  /** A place a shared value is held in. */
  const place = () =>
    pick([
      () => pick(names.Rc),
      () => `${pick(names.Deep)}.inner`,
      () => `rs[${i()}]`,
      () => `ds[${i()}].inner`,
    ]);
  /** @type {Record<Held, () => string>} */
  const make = {
    S: () =>
      value(`S(${k()})`, [
        () => `S(${k()})`,
        () => pick(names.S),
        () => pick(names.S),
        () => `${pick(names.Box)}.s`,
        () => `xs[${i()}]`,
        () => `bs[${i()}].s`,
        () => `o0.unwrapOr(${make.S()})`,
        () => `m.get(${pick(['"a"', '"b"', '"z"'])}).unwrapOr(${make.S()})`,
        () => `same(${make.S()})`,
        () => pick([...names.S, ...consts.S]),
        () => `${place()}.s`,
      ]),
    Box: () =>
      value(`Box(S(${k()}), ${k()})`, [
        () => `Box(${make.S()}, ${k()})`,
        () => pick([...names.Box, ...consts.Box]),
        () => `bs[${i()}]`,
        () => `kept(${make.Box()})`,
      ]),
    Rc: () =>
      value(`mesh(${k()})`, [
        () => `mesh(${k()})`,
        () => `Rc.new(Mesh([${k()}], ${k()}, ${make.S()}))`,
        place,
        place,
        () => `sameR(${make.Rc()})`,
        () => `wider(${make.Rc()})`,
        () => `inside(${make.Deep()})`,
        () => `q0.unwrapOr(${make.Rc()})`,
        () => pick([...names.Rc, ...consts.Rc]),
      ]),
    Deep: () =>
      value(`Deep(mesh(${k()}), ${k()})`, [
        () => `Deep(${make.Rc()}, ${k()})`,
        () => pick([...names.Deep, ...consts.Deep]),
        () => `ds[${i()}]`,
        () => `moved(${make.Deep()})`,
      ]),
  };
  /** A change of what a place holds. @type {Record<Held, (p: string) => string>} */
  const poke = {
    S: (p) => `${p}.v ${pick(["=", "+="])} ${k()};`,
    Box: (p) => pick([`${p}.n = ${k()};`, `${p}.s.v += ${k()};`, () => `${p}.s = ${make.S()};`]),
    Rc: (p) =>
      pick([
        `${p}.n += ${k()};`,
        `${p}.tris.push(${k()});`,
        `${p}.tris[0] = ${k()};`,
        `${p}.s.v = ${k()};`,
        () => `${p}.s = ${make.S()};`,
        `${p}.tris[0] += 1;`,
      ]),
    Deep: (p) =>
      pick([
        `${p}.n += ${k()};`,
        `${p}.inner.n = ${k()};`,
        `${p}.inner.tris.push(${k()});`,
        () => `${p}.inner = ${make.Rc()};`,
      ]),
  };
  const say = (/** @type {string} */ of) => `out = out + ${of} + ";";`;
  /** A copy of what `from` gives, changed, both shown. @param {string} n @param {string} from @param {Held} of @param {string} show */
  const apart = (n, from, of, show) =>
    `let ${n} = ${from};\n  ${poke[of](n)}\n  ${say(`${show}(${n}) + ${show}(${from})`)}`;
  /** One call given a place to change, and a value that may be the same. */
  const called = () => {
    const [s, b, d, l] = [pick(names.S), pick(names.Box), pick(names.Deep), fresh("l")];
    return pick([
      () => `n0 += both(&${s}, ${pick([s, make.S])});`,
      () => `n0 += both(&${b}.s, ${pick([`${b}.s`, make.S])});`,
      () => `n0 += boxy(&${b}, ${pick([`${b}.s`, make.S])});`,
      () => `n0 += boxes(&${b}, ${pick([b, make.Box])});`,
      () => `n0 += ${s}.take(${pick([s, make.S])});`,
      () => `n0 += ${s}.give(&${s});`,
      () => `n0 += ${b}.eat(${pick([`${b}.s`, make.S])});`,
      () => `n0 += ${b}.s.take(${pick([`${b}.s`, make.S])});`,
      () => `n0 += shares(&${d}, ${pick([`${d}.inner`, make.Rc])});`,
      () =>
        `let ${l} = Mesh([1], 2, ${make.S()});\n  n0 += long(&${l}, ${pick([`${l}.s`, make.S])});\n  const ${l}r = Rc.new(${l});\n  ${apart(`${l}q`, `${l}r`, "Rc", "textR")}`,
    ]);
  };
  /** What the module keeps, given and taken. */
  const stays = () => {
    const [s, b] = [pick(names.S), pick(names.Box)];
    return pick([
      () => `keep(${make.S()});`,
      () => `keepBox(${make.Box()});`,
      () => `keep(${s});\n  ${poke.S(s)}\n  ${say(`textS(give()) + textS(${s})`)}`,
      () => `${s} = give();\n  ${poke.S(s)}\n  ${say(`textS(give()) + textS(${s})`)}`,
      () => `keepBox(${b});\n  ${b}.up();\n  ${say(`textB(giveBox()) + textB(${b})`)}`,
      () => `${b} = giveBox();\n  n0 += touch(${k()});\n  ${say(`textB(giveBox()) + textB(${b})`)}`,
      () => `n0 += touch(${k()});`,
      () => `store[${i()}] = ${make.S()};`,
      () => `${s} = store[${i()}];`,
      () => `n0 += late(store[${i()}]);`,
      () => {
        const e = fresh("e");
        return `for (const ${e} of store) {\n    store[1].v += 2;\n    ${say(`textS(${e})`)}\n  }`;
      },
    ]);
  };
  /** What a `match`, a loop or a function kept gives. */
  const given = () => {
    const z = fresh("z");
    const body = (/** @type {Held} */ of, /** @type {string} */ show) =>
      apart(`${z}t`, z, of, show);
    return pick([
      () =>
        `match (k0) {\n    One(${z}) => {\n      ${body("S", "textS")}\n    },\n    Two(${z}, _${z}k) => {\n      b1 = ${z};\n      ${body("Box", "textB")}\n    },\n    Empty => {},\n  }`,
      () =>
        `match (o0) {\n    Some(${z}) => {\n      s1 = ${z};\n      ${body("S", "textS")}\n    },\n    None => {},\n  }`,
      () =>
        `match (q0) {\n    Some(${z}) => {\n      r1 = ${z};\n      ${body("Rc", "textR")}\n    },\n    None => {},\n  }`,
      () =>
        `const ${z}: Result<S, i32> = ${pick([() => `Ok(${make.S()})`, () => `Err(${k()})`])};\n  ${poke.S(pick(names.S))}\n  match (${z}) {\n    Ok(${z}s) => {\n      ${apart(`${z}t`, `${z}s`, "S", "textS")}\n    },\n    Err(${z}e) => {\n      n0 += ${z}e;\n    },\n  }`,
      () =>
        `const ${z} = match (n0 % 3) {\n    0 => ${pick(names.S)},\n    1 => xs[0],\n    _ => ${make.S()},\n  };\n  xs[0].v += 1;\n  ${poke.S(names.S[0] ?? "s0")}\n  ${say(`textS(${z})`)}`,
      () =>
        `for (const ${z} of ${pick(["xs", "ys"])}) {\n    ${pick(["xs[0].v += 1;", `s0 = ${z};`])}\n    ${body("S", "textS")}\n  }`,
      () =>
        `for (const ${z} of ${pick(["rs", "us"])}) {\n    ${pick(["rs[0].n += 1;", `r0 = ${z};`])}\n    ${body("Rc", "textR")}\n  }`,
      () =>
        `for (const [${z}k, ${z}] of m) {\n    s0 = ${z};\n    s0.v += 1;\n    out = out + ${z}k;\n    ${body("S", "textS")}\n  }`,
      () =>
        `const ${z}c = ${make.S()};\n  const ${z} = (k: i32): i32 => ${z}c.v + k;\n  ${poke.S(pick(names.S))}\n  xs[1].v += 1;\n  n0 += ${z}(${k()});`,
      () =>
        `let ${z} = f0;\n  ${z}.n += ${k()};\n  ${say(`applied(${z}, ${z}.n).toString() + "," + applied(f0, f0.n).toString()`)}`,
      () => `const ${z}k = n0 + ${k()};\n  f0 = Fun((x) => x + ${z}k, 1);`,
    ]);
  };
  /** What an array gives, changed after. */
  const arrays = () => {
    const h = fresh("h");
    const then = (/** @type {string} */ xs, /** @type {string} */ what) =>
      `\n  if (${xs}.length > 0) {\n    ${what}\n  }`;
    return pick([
      () =>
        pick([
          "ys = xs.copy();",
          "ys = xs.filter((s) => s.v > 20);",
          "ys = xs.slice(0, 1);",
          "ys = xs.map((s) => s);",
          "ys = bs.map((b) => b.s);",
          "ys = xs.concat(ys);",
        ]) + then("ys", poke.S("ys[0]")),
      () =>
        pick([
          "us = rs.copy();",
          "us = rs.filter((r) => r.n > 20);",
          "us = rs.slice(0, 1);",
          "us = ds.map((d) => d.inner);",
          "us = rs.concat(us);",
          "us = rs.map((r) => r);",
        ]) + then("us", poke.Rc("us[0]")),
      () =>
        pick([
          "hs = gs.copy();",
          "hs = gs.filter((g) => g.length > 0);",
          "hs = gs.slice(0, 1);",
          "hs = gs.concat(hs);",
          "hs = gs.map((g) => g.copy());",
        ]) + then("hs", `hs[0].push(${k()});`),
      () => `gs[${i()}].push(${k()});`,
      () => `gs.push([${k()}]);`,
      () => `xs[${i()}] = ${make.S()};`,
      () => `xs.push(${make.S()});`,
      () => `bs[${i()}] = ${make.Box()};`,
      () => `bs.push(${make.Box()});`,
      () => `rs[${i()}] = ${make.Rc()};`,
      () => `rs.push(${make.Rc()});`,
      () => `ds[${i()}] = ${make.Deep()};`,
      () => poke.S(`xs[${i()}]`),
      () => poke.Box(`bs[${i()}]`),
      () => poke.Rc(`rs[${i()}]`),
      () => poke.Deep(`ds[${i()}]`),
      () => `wide(&nm, ${k()});`,
      () => `let ${h} = nm.copy();\n  ${h}.list.push(${k()});\n  ${say(`textN(${h}) + textN(nm)`)}`,
      () => `const ${h} = nm.copy();\n  nm.list[0] = ${k()};\n  ${say(`textN(${h}) + textN(nm)`)}`,
      () =>
        `let ${h} = ${place()}.tris.copy();\n  ${h}.push(${k()});\n  ${say(`${h}.length.toString()`)}`,
    ]);
  };
  /** Versions of a tree, each sharing what it did not change. */
  const trees = () => {
    const z = fresh("z");
    return pick([
      `t0 = put(t0, ${k()});`,
      `t1 = put(t0, ${k()});`,
      `t0 = more(t0, ${k()});`,
      `t1 = more(t1, ${k()});`,
      "t1 = t0;",
      "t0 = t1;",
      // One structure, never changed but through the values made of it.
      `const ${z} = Node(${k()}, t0, None);\n  let ${z}a = Rc.new(${z});\n  const ${z}b = Rc.new(${z});\n  ${z}a.value += ${k()};\n  ${z}a.right = t1;\n  ${say(`textT(Some(${z}a)) + textT(Some(${z}b)) + ${z}.value.toString()`)}`,
      `match (t0) {\n    Some(${z}) => {\n      let ${z}t = ${z};\n      ${z}t.left = ${z}.right;\n      ${z}t.value = ${k()};\n      t1 = Some(${z}t);\n      ${say(`textT(Some(${z}))`)}\n    },\n    None => {},\n  }`,
    ]);
  };
  /** @param {number} depth @returns {string} */
  const stmt = (depth) => {
    const of = held();
    const n = fresh("t");
    return pick([
      () => `${pick(names[of])} = ${make[of]()};`,
      () => poke[of](pick(names[of])),
      () => poke[of](pick(names[of])),
      // At the top, a name more to draw from; below, shown there.
      () => {
        const line = `let ${n} = ${make[of]()};\n  ${poke[of](n)}`;
        if (depth > 0) return `${line}\n  ${say(`${SHOW[of]}(${n})`)}`;
        names[of].push(n);
        return line;
      },
      () => {
        const line = `const ${n} = ${make[of]()};`;
        if (depth > 0) return `${line}\n  ${say(`${SHOW[of]}(${n})`)}`;
        consts[of].push(n);
        return line;
      },
      () => `m.set(${pick(['"a"', '"b"'])}, ${make.S()});`,
      () => `o0 = ${pick([() => `Some(${make.S()})`, "None", 'm.get("a")'])};`,
      () => `q0 = ${pick([() => `Some(${make.Rc()})`, "None"])};`,
      () =>
        `k0 = ${pick([() => `Kind.One(${make.S()})`, () => `Kind.Two(${make.Box()}, ${k()})`, "Kind.Empty"])};`,
      () => `bump(&${pick([...names.S, `${pick(names.Box)}.s`])});`,
      () => {
        const b = pick(names.Box);
        const s = make.S();
        return `grow(&${b}, ${s.includes(b) ? `S(${k()})` : s});`;
      },
      () => `n0 += ${pick(names.S)}.up(${k()});`,
      () =>
        `${pick(names.S)} = ${pick([`${pick(names.S)}.plus(${k()})`, `${pick(names.Box)}.inner()`])};`,
      () => `${pick(names.Box)} = ${pick(names.S)}.pair();`,
      called,
      called,
      stays,
      stays,
      given,
      given,
      given,
      arrays,
      arrays,
      arrays,
      trees,
      () =>
        depth > 0
          ? "n0 += 1;"
          : `if (${pick(names.S)}.v % 2 == 0) {\n    ${stmt(1)}\n  } else {\n    ${stmt(1)}\n  }`,
      () =>
        depth > 0
          ? "n0 += 2;"
          : `for (let ${n} = 0; ${n} < 2; ${n}++) {\n    ${stmt(1)}\n    ${stmt(1)}\n  }`,
    ]);
  };
  const lines = Array.from({ length: 6 + Math.floor(next() * 14) }, () => stmt(0));
  /** Each name and constant shown. @param {Held} of */
  const all = (of) => [...names[of], ...consts[of]].map((n) => `${SHOW[of]}(${n})`);
  const shown = /** @type {const} */ (["S", "Box", "Rc", "Deep"]).flatMap(all);
  const rows = (/** @type {string} */ xs) =>
    `${xs}.map((g) => g.map((x) => x.toString()).join(" ")).join(",")`;
  return `  let out = "";
  let n0 = 0;
  let s0 = S(1);
  let s1 = S(2);
  let b0 = Box(S(3), 1);
  let b1 = Box(S(4), 2);
  let xs = [S(5), S(6)];
  let ys: Array<S> = [];
  let bs = [Box(S(7), 3), Box(S(8), 4)];
  let o0: Option<S> = Some(S(9));
  let m: Map<String, S> = Map.new();
  m.set("a", S(10));
  let k0 = Kind.One(S(11));
  store[0] = S(1);
  store[1] = S(2);
  reset();
  let f0 = Fun((x) => x * 2, 3);
  let nm = Names([1, 2], 2);
  let gs = [[1], [2, 3]];
  let hs: Array<Array<i32>> = [];
  let r0 = mesh(20);
  let r1 = mesh(30);
  let d0 = Deep(mesh(40), 5);
  let d1 = Deep(r0, 6);
  let rs = [mesh(50), r1];
  let us: Array<Rc<Mesh>> = [];
  let ds = [Deep(r0, 7), Deep(mesh(60), 8)];
  let q0: Option<Rc<Mesh>> = Some(mesh(70));
  let t0: Option<Rc<Node>> = put(put(None, 50), 20);
  let t1: Option<Rc<Node>> = None;
  ${lines.join("\n  ")}
  out = out + "|" + n0.toString() + "|" + ${shown.join(' + "," + ')};
  out = out + "|" + xs.map((s) => textS(s)).join(",") + "|" + ys.map((s) => textS(s)).join(",");
  out = out + "|" + bs.map((b) => textB(b)).join(",") + "|" + textK(k0) + "|" + textS(o0.unwrapOr(S(-1)));
  out = out + "|" + textS(m.get("a").unwrapOr(S(-1))) + textS(m.get("b").unwrapOr(S(-1)));
  out = out + "|" + textS(give()) + textB(giveBox()) + "|" + store.map((s) => textS(s)).join(",");
  out = out + "|" + applied(f0, f0.n).toString() + "|" + textN(nm) + "|" + ${rows("gs")} + "|" + ${rows("hs")};
  out = out + "|" + rs.map((r) => textR(r)).join(",") + "|" + us.map((r) => textR(r)).join(",");
  out = out + "|" + ds.map((d) => textD(d)).join(",") + "|" + textR(q0.unwrapOr(mesh(-1)));
  return out + "|" + textT(t0) + textT(t1);`;
}
