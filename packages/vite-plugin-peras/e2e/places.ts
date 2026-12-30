// Every type of value at every place a value can go, as programs of Peras:
// `places.test.ts` compiles and runs them. A type is what it is written, a
// value of it made from `n`, and what reads the value `v` as an `i32`.

/** Declarations the values below need. */
const HEAD = `enum Plain { A, B }
enum Held { Nothing, Text(String), Many(Array<i32>, String) }
struct Point { x: f64; y: f64; }
struct Named { name: String; at: Point; tags: Array<String>; }
struct Deep { held: Held; more: Option<Named>; }
struct Handler { act: (i32) => i32; who: Rc<Named>; name: String; }

fn named(n: i32): Named { return Named(\`n\${n}\`, Point(n.toF64(), 1.0), ["x", \`y\${n}\`]); }
fn counts(n: i32): Map<i32, i32> { let made: Map<i32, i32> = Map.new(); made.set(n, n * 2); return made; }
fn words(n: i32): Map<String, String> { let made: Map<String, String> = Map.new(); made.set("k", \`w\${n}\`); return made; }
fn seen(n: i32): Set<i32> { let made: Set<i32> = Set.new(); made.add(n); return made; }
fn half(n: i32): Result<i32, String> { if (n % 2 == 0) { return Ok(n / 2); } return Err(\`odd \${n}\`); }
fn plain(n: i32): Plain { if (n % 2 == 0) { return Plain.A; } return Plain.B; }
fn held(n: i32): Held {
  if (n % 3 == 0) { return Held.Nothing; }
  if (n % 3 == 1) { return Held.Text(\`h\${n}\`); }
  return Held.Many([n], "m");
}
fn size(h: Held): i32 {
  return match (h) { Held.Nothing => 1, Held.Text(s) => s.length * 2, Held.Many(ys, s) => ys.length * 5 + s.length };
}
fn groups(n: i32): Map<String, Array<i32>> { let made: Map<String, Array<i32>> = Map.new(); made.set("g", [n, n]); return made; }
fn helds(n: i32): Map<i32, Held> { let made: Map<i32, Held> = Map.new(); made.set(n, held(n)); return made; }
fn rcs(n: i32): Map<i32, Rc<Named>> { let made: Map<i32, Rc<Named>> = Map.new(); made.set(n, Rc.new(named(n))); return made; }
fn adder(n: i32): (i32) => i32 { return (x: i32): i32 => x + n; }
export fn helpers(n: i32): i32 {
  return named(n).name.length + counts(n).size + words(n).size + seen(n).size + groups(n).size + helds(n).size + rcs(n).size
    + (adder(n))(1) + size(held(n)) + size(Deep(held(n), None).held) + half(n).unwrapOr(3)
    + match (plain(n)) { Plain.A => 1, Plain.B => 2 }
    + Handler(adder(n), Rc.new(named(n)), "h").name.length;
}
`;

export const TYPES: readonly (readonly [type: string, value: string, read: string])[] = [
  ["i32", "n + 1", "v"],
  ["i64", "n.toI64()", "v.toI32()"],
  ["u8", "(n % 200).toU8()", "v.toI32()"],
  ["f64", "n.toF64() * 0.5", "(v * 2.0).toI32()"],
  ["bool", "n > 1", "match (v) { true => 1, false => 0 }"],
  ["String", "`t${n}`", "v.length"],
  ["Array<i32>", "[n, 2, 3]", "v.length + v[0]"],
  ["Array<String>", '[`a${n}`, "b"]', "v.length + v[0].length"],
  ["Array<Point>", "[Point(n.toF64(), 1.0)]", "v[0].x.toI32()"],
  ["Array<Named>", "[named(n)]", "v[0].name.length"],
  ["Array<Array<String>>", "[[`a${n}`]]", "v[0][0].length"],
  ["Array<Held>", "[held(n), Held.Text(`z${n}`)]", "v.length + size(v[1])"],
  [
    "Array<Option<String>>",
    "[Some(`q${n}`), None]",
    "v.length + match (v[0]) { Some(got) => got.length, None => 0 }",
  ],
  ["Array<(i32) => i32>", "[adder(n), adder(1)]", "(v[0])(3) + (v[1])(4)"],
  ["Array<Rc<Named>>", "[Rc.new(named(n))]", "v[0].name.length"],
  ["Map<i32, i32>", "counts(n)", "v.size + v.get(1).unwrapOr(7)"],
  ["Map<String, String>", "words(n)", 'v.size + v.get("k").unwrapOr("").length'],
  ["Map<String, Array<i32>>", "groups(n)", 'v.size + v.get("g").unwrapOr([]).length'],
  ["Map<i32, Held>", "helds(n)", "v.size + size(v.get(2).unwrapOr(Held.Nothing))"],
  [
    "Map<i32, Rc<Named>>",
    "rcs(n)",
    "v.size + match (v.get(2)) { Some(got) => got.name.length, None => 0 }",
  ],
  ["Set<i32>", "seen(n)", "v.size"],
  ["Option<i32>", "Some(n)", "v.unwrapOr(9)"],
  ["Option<String>", "Some(`o${n}`)", 'v.unwrapOr("").length'],
  ["Option<Named>", "Some(named(n))", "match (v) { Some(got) => got.name.length, None => 0 }"],
  [
    "Option<Array<String>>",
    'Some([`c${n}`, "d"])',
    "match (v) { Some(got) => got.length + got[0].length, None => 0 }",
  ],
  ["Option<Held>", "Some(held(n))", "match (v) { Some(got) => size(got), None => 0 }"],
  [
    "Option<Rc<Named>>",
    "Some(Rc.new(named(n)))",
    "match (v) { Some(got) => got.name.length, None => 0 }",
  ],
  ["Result<i32, String>", "half(n)", "match (v) { Ok(got) => got, Err(why) => why.length }"],
  ["Plain", "plain(n)", "match (v) { Plain.A => 1, Plain.B => 2 }"],
  ["Held", "held(n)", "size(v)"],
  ["Point", "Point(n.toF64(), 2.0)", "(v.x + v.y).toI32()"],
  ["Named", "named(n)", "v.name.length + v.tags.length"],
  ["Deep", "Deep(held(n), Some(named(n)))", "size(v.held) + v.more.isSome().toString().length"],
  [
    "Handler",
    "Handler(adder(n), Rc.new(named(n)), `h${n}`)",
    "v.act(1) + v.who.name.length + v.name.length",
  ],
  ["(i32, String)", "(n, `p${n}`)", "v.0 + v.1.length"],
  ["(Held, Rc<Named>, i32)", "(held(n), Rc.new(named(n)), n)", "size(v.0) + v.1.name.length + v.2"],
  ["Rc<Named>", "Rc.new(named(n))", "v.name.length"],
  ["Rc<String>", "Rc.new(`r${n}`)", "v.length"],
  ["Rc<Array<String>>", "Rc.new([`e${n}`])", "v.length"],
  ["(i32) => i32", "adder(n)", "v(2)"],
];

/** The program of a place: declarations beside it, `#` made its own, and its body. */
type Place = (type: string, value: string, read: (name: string) => string) => [string, string];

const box = (T: string): string => `struct Box# { v: ${T}; k: i32; }\n`;

export const PLACES: Record<string, Place> = {
  local: (_, V, R) => ["", `const v = ${V}; return ${R("v")};`],
  annotated: (T, V, R) => ["", `const v: ${T} = ${V}; return ${R("v")};`],
  returned: (T, V, R) => [
    `fn made#(n: i32): ${T} { const v = ${V}; return v; }`,
    `const v = made#(n); return ${R("v")};`,
  ],
  "returned as made": (T, V, R) => [
    `fn made#(n: i32): ${T} { return ${V}; }`,
    `return ${R("made#(n)")};`,
  ],
  assigned: (T, V, R) => [
    "",
    `let v: ${T} = ${V}; const w: ${T} = ${V}; if (n > 2) { v = w; } return ${R("v")};`,
  ],
  "assigned in a loop": (T, V, R) => [
    "",
    `let v: ${T} = ${V}; let s = 0; for (let i = 0; i < 3; i++) { s += ${R("v")}; v = ${V}; } return s;`,
  ],
  moved: (_, V, R) => ["", `const a = ${V}; const v = a; return ${R("v")};`],
  lent: (T, V, R) => [
    `fn read#(v: ${T}): i32 { return ${R("v")}; }`,
    `const a = ${V}; return read#(a) + read#(a) * 10;`,
  ],
  sunk: (T, V, R) => [
    `fn take#(v: sink ${T}): i32 { return ${R("v")}; }`,
    `const a = ${V}; return take#(a);`,
  ],
  "sunk and returned": (T, V, R) => [
    `fn back#(v: sink ${T}): ${T} { return v; }`,
    `const v = back#(${V}); return ${R("v")};`,
  ],
  "a field moved out": (T, V, R) => [
    box(T),
    `const b = Box#(${V}, n); const v = b.v; return ${R("v")} + b.k;`,
  ],
  "a field read": (T, V, R) => [box(T), `const b = Box#(${V}, n); return ${R("b.v")} + b.k;`],
  "a field set": (T, V, R) => [
    box(T),
    `let b = Box#(${V}, n); b.v = ${V}; b.k += 1; return ${R("b.v")} + b.k;`,
  ],
  pushed: (T, V, R) => [
    "",
    `let xs: Array<${T}> = []; const a = ${V}; xs.push(a); xs.push(${V}); let s = xs.length; for (const v of xs) { s += ${R("v")}; } return s;`,
  ],
  "pushed in a loop": (T, V, R) => [
    "",
    `let xs: Array<${T}> = []; for (let i = 0; i < 3; i++) { const v = ${V}; if (i != 1) { xs.push(v); } } return xs.length + ${R("xs[0]")};`,
  ],
  "an array written": (_, V, R) => [
    "",
    `const xs = [${V}, ${V}]; let s = xs.length; for (const v of xs) { s += ${R("v")}; } return s;`,
  ],
  "an element": (_, V, R) => ["", `const xs = [${V}, ${V}]; return ${R("xs[1]")};`],
  "an element set": (_, V, R) => ["", `let xs = [${V}, ${V}]; xs[0] = ${V}; return ${R("xs[0]")};`],
  "a field of an element set": (T, V, R) => [
    box(T),
    `let xs = [Box#(${V}, n), Box#(${V}, 2)]; xs[1].v = ${V}; xs[0].k += 1; return ${R("xs[1].v")} + xs[0].k;`,
  ],
  popped: (_, V, R) => [
    "",
    `let xs = [${V}, ${V}]; const o = xs.pop(); return match (o) { Some(v) => ${R("v")}, None => 0 } + xs.length;`,
  ],
  "a queue": (_, V, R) => [
    "",
    `let xs = [${V}]; xs.unshift(${V}); const v = xs.shift().unwrapOr(${V}); return ${R("v")} + xs.length;`,
  ],
  "a map's value": (T, V, R) => [
    "",
    `let m: Map<i32, ${T}> = Map.new(); const v = ${V}; m.set(n, v); m.set(n + 1, ${V}); let s = m.size; for (const e of m) { s += ${R("e.1")}; } return s;`,
  ],
  "taken from a map": (T, V, R) => [
    "",
    `let m: Map<String, ${T}> = Map.new(); m.set("k", ${V}); return match (m.get("k")) { Some(v) => ${R("v")}, None => 0 };`,
  ],
  "a map's fallback": (T, V, R) => [
    "",
    `let m: Map<String, ${T}> = Map.new(); m.set("k", ${V}); const v = m.get("z").unwrapOr(${V}); return ${R("v")};`,
  ],
  "an option": (T, V, R) => [
    "",
    `const o: Option<${T}> = Some(${V}); return match (o) { Some(v) => ${R("v")}, None => 0 };`,
  ],
  "an option's fallback": (T, V, R) => [
    "",
    `const o: Option<${T}> = match (n > 1) { true => Some(${V}), false => None }; const v = o.unwrapOr(${V}); return ${R("v")};`,
  ],
  narrowed: (T, V, R) => [
    `fn find#(n: i32): Option<${T}> { if (n > 1) { return Some(${V}); } return None; }`,
    `const v = find#(n); if (v.isNone()) { return -1; } return ${R("v")};`,
  ],
  "passed on by `?`": (T, V, R) => [
    `fn find#(n: i32): Option<${T}> { if (n > 1) { return Some(${V}); } return None; }\nfn all#(n: i32): Option<i32> { const v = find#(n)?; return Some(${R("v")}); }`,
    `return all#(n).unwrapOr(-1);`,
  ],
  "a result": (T, V, R) => [
    `fn find#(n: i32): Result<${T}, String> { if (n > 1) { return Ok(${V}); } return Err("low"); }\nfn all#(n: i32): Result<i32, String> { const v = find#(n)?; return Ok(${R("v")}); }`,
    `return match (all#(n)) { Ok(x) => x, Err(e) => e.length } + match (find#(n)) { Ok(v) => ${R("v")}, Err(e) => e.length };`,
  ],
  "an error": (T, V, R) => [
    `fn find#(n: i32): Result<i32, ${T}> { if (n > 1) { return Ok(n); } return Err(${V}); }`,
    `return match (find#(n)) { Ok(x) => x, Err(v) => ${R("v")} };`,
  ],
  // Read back, it is what it was: `n`, whatever the type.
  "written as JSON": (T, V, R) => [
    `struct Sent# { v: ${T}; n: i32; }`,
    `const v = ${V}; const was = ${R("v")}; return match (Sent#.fromJson(Sent#(v, n).toJson())) { Ok(b) => ${R("b.v")} - was + b.n, Err(e) => 0 - e.length };`,
  ],
  "a variant's data": (T, V, R) => [
    `enum Any# { Nothing, One(${T}), Two(i32, ${T}) }\nfn make#(n: i32): Any# { if (n == 0) { return Any#.Nothing; } if (n == 1) { return Any#.One(${V}); } return Any#.Two(n, ${V}); }`,
    `const a = make#(n); const b = a; return match (b) { Any#.Nothing => 0, Any#.One(v) => ${R("v")}, Any#.Two(k, v) => k + ${R("v")} };`,
  ],
  "a tuple": (_, V, R) => ["", `const p = (n, ${V}); return p.0 + ${R("p.1")};`],
  "a match's value": (_, V, R) => [
    "",
    `const v = match (n > 1) { true => ${V}, false => ${V} }; return ${R("v")};`,
  ],
  "a match's names": (_, V, R) => [
    "",
    `const a = ${V}; const b = ${V}; const v = match (n > 1) { true => a, false => b }; return ${R("v")};`,
  ],
  copied: (_, V, R) => [
    "",
    `const a = ${V}; const v = a.copy(); return ${R("v")} + ${R("a")} * 10;`,
  ],
  compared: (_, V, R) => [
    "",
    `const a = ${V}; const b = ${V}; let s = 0; if (a == b) { s += 1; } if (a != b) { s += 10; } return s + ${R("a")};`,
  ],
  captured: (_, V, R) => [
    "",
    `const v = ${V}; const f = (k: i32): i32 => k + ${R("v")}; return f(1) + f(2);`,
  ],
  "captured and returned": (_, V, R) => [
    `fn maker#(n: i32): (i32) => i32 { const v = ${V}; return (k: i32): i32 => k + ${R("v")}; }`,
    `const f = maker#(n); return f(1) + f(2);`,
  ],
  "captured twice": (_, V, R) => [
    `fn pair#(n: i32): Array<(i32) => i32> { const v = ${V}; return [(k: i32): i32 => k + ${R("v")}, (k: i32): i32 => k * 2 + ${R("v")}]; }`,
    `const fs = pair#(n); return (fs[0])(1) + (fs[1])(2);`,
  ],
  "captured by what is captured": (_, V, R) => [
    `fn outer#(n: i32): (i32) => i32 { const v = ${V}; const g = (k: i32): i32 => k + ${R("v")}; return (j: i32): i32 => g(j) * 2; }`,
    `const f = outer#(n); return f(1) + f(3);`,
  ],
  mapped: (_, V, R) => [
    "",
    `const xs = [n, n + 1].map((m) => ${V.replaceAll(/\bn\b/g, "m")}); let s = 0; for (const v of xs) { s += ${R("v")}; } return s;`,
  ],
  reduced: (_, V, R) => [
    "",
    `const xs = [${V}, ${V}]; return xs.reduce((s, v) => s + ${R("v")}, 0);`,
  ],
  filtered: (_, V, R) => [
    "",
    `const xs = [${V}, ${V}].filter((v) => ${R("v")} > 0); return xs.length;`,
  ],
  found: (_, V, R) => [
    "",
    `const xs = [${V}, ${V}]; const o = xs.find((v) => ${R("v")} > 0); return match (o) { Some(v) => ${R("v")}, None => -1 };`,
  ],
  sorted: (_, V, R) => [
    "",
    `let xs = [${V}, ${V}]; xs.sortBy((v) => ${R("v")}); return ${R("xs[0]")};`,
  ],
  "reversed and cut": (_, V, R) => [
    "",
    `let xs = [${V}, ${V}]; xs.reverse(); const ys = xs.slice(0, 1); return ys.length + ${R("ys[0]")};`,
  ],
  joined: (_, V, R) => [
    "",
    `const xs = [${V}]; const ys = xs.concat([${V}]); return ys.length + ${R("ys[1]")};`,
  ],
  generic: (_, V, R) => [
    `fn same#<A>(a: sink A): A { return a; }\nstruct Cell#<A> { v: A; n: i32; }\nfn cell#<A>(a: sink A, n: i32): Cell#<A> { return Cell#(a, n); }`,
    `const v = same#(${V}); const c = cell#(${V}, n); return ${R("v")} + ${R("c.v")} + c.n;`,
  ],
  "pushed through `inout`": (T, V, R) => [
    `fn grow#(xs: inout Array<${T}>, n: i32): void { xs.push(${V}); }`,
    `let xs: Array<${T}> = []; grow#(&xs, n); grow#(&xs, n + 1); return xs.length + ${R("xs[1]")};`,
  ],
  "a field set through `inout`": (T, V, R) => [
    `${box(T)}fn change#(b: inout Box#, n: i32): void { b.v = ${V}; b.k += n; }`,
    `let b = Box#(${V}, n); change#(&b, n + 1); return ${R("b.v")} + b.k;`,
  ],
  "a method": (T, V, R) => [
    `${box(T)}impl Box# { fn read(self): i32 { return ${R("self.v")} + self.k; } fn made(n: i32): Box# { return Box#(${V}, n); } }`,
    `const b = Box#.made(n); return b.read();`,
  ],
  "a structure in an array": (T, V, R) => [
    `${box(T)}fn boxes#(n: i32): Array<Box#> { let out: Array<Box#> = []; const v = ${V}; out.push(Box#(v, n)); out.push(Box#(${V}, 1)); return out; }`,
    `let s = 0; for (const b of boxes#(n)) { s += ${R("b.v")} + b.k; } return s;`,
  ],
  "a return in a loop": (_, V, R) => [
    `fn go#(n: i32): i32 { const v = ${V}; for (let i = 0; i < 4; i++) { const w = ${V}; if (i == n) { return ${R("w")}; } if (i > 5) { continue; } } return ${R("v")}; }`,
    `return go#(n);`,
  ],
  shared: (_, V, R) => [
    "",
    `const a = Rc.new((${V}, n)); const b = a; let s = b.1; s += ${R("a.0")}; return s + ${R("b.0")};`,
  ],
  "given to JavaScript": (T, V, R) => [
    `export fn give#(n: i32): ${T} { const v = ${V}; return v; }\nexport fn take#(v: ${T}): i32 { return ${R("v")}; }`,
    `return n;`,
  ],
};

/** The name of a place's function in a module. */
export const named = (place: string): string => `at_${place.replaceAll(/[^a-z]+/g, "_")}`;

/** A module with one type at the places given, a function for each. */
export function program(type: string, places: readonly string[]): string {
  const [T, value, read] = TYPES.find(([name]) => name === type) ?? ["", "", ""];
  const reads = (name: string): string => {
    const text = read.replaceAll(/\bv\b/g, name);
    return text.startsWith("match") ? text : `(${text})`;
  };
  const parts = places.map((place) => {
    const [beside, body] = PLACES[place]?.(T, value, reads) ?? ["", ""];
    const own = `_${named(place)}`;
    return `${beside}\nexport fn ${named(place)}(n: i32): i32 { ${body} }\n`.replaceAll("#", own);
  });
  return HEAD + parts.join("\n");
}
