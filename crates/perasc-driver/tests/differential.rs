//! Differential testing: random programs, made from a seed, run four ways that
//! must agree, the interpreter of the IR as written being the oracle:
//! - the IR as written, interpreted;
//! - the IR optimized, interpreted;
//! - WebAssembly built without the IR's optimizations, on the debug allocator;
//! - WebAssembly built with them, on the debug allocator and on TLSF.
//!
//! An optimization that changes what a program computes, or leaves a block
//! alive, makes them disagree, whatever the program it was written for
//! (decision 0016). The programs use maps keyed by strings, splits, characters,
//! options, loops and branches: what the optimizations of decision 0016 touch.

#[path = "fixtures/link.rs"]
mod link;

use perasc_diag::i18n::Localizer;
use perasc_diag::messages::Language;
use perasc_driver::DirectOptions;
use perasc_ir::interp::{self, Value};

/// A small deterministic generator, so that a failure can be replayed.
struct XorShift(u64);

impl XorShift {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0
    }

    fn below(&mut self, n: usize) -> usize {
        usize::try_from(self.next() % u64::try_from(n).unwrap_or(1)).unwrap_or(0)
    }

    fn pick<'a>(&mut self, items: &[&'a str]) -> &'a str {
        items.get(self.below(items.len())).copied().unwrap_or("")
    }
}

/// A key looked up, lent.
fn key(r: &mut XorShift) -> String {
    r.pick(&["\"a\"", "\"b\"", "\"ab\"", "k", "`${i % 3}`"])
        .to_owned()
}

/// The same key, owned, for `set`.
fn owned_key(key: &str) -> String {
    if key == "k" {
        "k.copy()".to_owned()
    } else {
        key.to_owned()
    }
}

fn value(r: &mut XorShift) -> &'static str {
    r.pick(&["i", "acc % 7", "3"])
}

/// One statement of the loop's body, at most `depth` branches deep.
/// Decision 0069: three statements that read a value from a map, lent where
/// nothing changes the map afterwards, and one that changes it while the
/// value is still to be read, and checks it itself: the IR the oracle runs
/// is the lowering's, which a lend kept too long changes alike on both sides
/// (finding M026), so the statement divides by zero, stopping the oracle,
/// when the value read is no longer the one found.
const LENT: [&str; 3] = [
    "const lb = labels.get(i % 7).unwrapOr(\"none\"); acc += lb.length * 3 + labels.get(i % 9).unwrapOr(\"zz\").length;",
    "const gd = goods.get(i % 6).unwrapOr(Pair(\"spare\", 4)); acc += gd.count + gd.name.length; const dl = \"dflt\"; acc += goods.get(i % 8).unwrapOr(Pair(\"dz\", 2)).name.length + goods.get(i % 7).unwrapOr(Pair(dl, i % 3)).count;",
    "const before = labels.get(i % 5).unwrapOr(\"fresh\").length; const lc = labels.get(i % 5).unwrapOr(\"fresh\"); labels.set(i % 5, `l${acc % 7}`); acc += lc.length; if (lc.length != before) { const zero = acc - acc; acc = acc / zero; }",
];

/// Decision 0069: maps filled before the loop, which the statements of
/// [`LENT`] read.
const LENT_MAPS: &str = "  let labels: Map<i32, String> = Map.new();
  let goods: Map<i32, Pair> = Map.new();
  for (let j = 0; j < 5; j++) {
    labels.set(j, `label ${j}`);
    goods.set(j, Pair(`good ${j}`, j));
  }
";

/// Decision 0074: `padStart` alone, with a fill of two
/// characters beyond ASCII and an empty one, in a template, and on an
/// integer's `toString()` in a template, negative, an `i64` among them.
const PADS: [&str; 3] = [
    "acc += k.padStart(i % 9 - 2, \"é·\").length + k.padStart(i % 6, \"\").length * 5; if (k.padStart(5, \"·\").startsWith(\"·\")) { acc += 3; }",
    "const t = `<${k.padStart(i % 7 + 1, \"-=\")}|${s.padStart(acc % 11, \"é\")}>`; acc += t.length + t.indexOf(\"=\") * 3 + t.indexOf(\"é\") * 7;",
    "const pz = `(${(i - 4).toString().padStart(i % 5, \"0\")}|${acc.toString().padStart(acc % 13, \"é\")}|${(i * 7).toI64().toString().padStart(9, \"\")})`; acc += pz.length + pz.indexOf(\"0\") * 3 + pz.indexOf(\"-\") * 5;",
];

/// Decision 0086: a text's bytes, and the text bytes write, whole, broken in
/// the middle of a character or given a byte no character has.
const BYTES: [&str; 6] = [
    "const raw = `${k}é${i}🌊`.toUtf8(); for (const b of raw) { acc += b.toI32() % 7; } acc += raw.length + raw.toText().unwrapOr(\"\").length;",
    "let cut: Array<u8> = []; for (const b of `${s}é${i % 5}`.toUtf8()) { if (cut.length != i % 4) { cut.push(b); } else { cut.push((acc % 256).toU8()); } } acc += cut.toText().unwrapOr(\"none\").length * 3; if (cut.toText().isNone()) { acc += 1; }",
    // Decision 0087: percent-encoding, its bytes summed.
    "for (const b of encodeURIComponent(`${k} é${i}/🌊~'(${s})`).toUtf8()) { acc = acc * 3 % 100003 + b.toI32(); } acc += k.encodeURIComponent().length;",
    // Decision 0088: the index given to an arrow, over numbers and strings.
    "const ws2 = `${k},${s},a${i}`.split(\",\").filter((w, j) => j % 2 == i % 2 || w.length > 3).map((w, j) => w.length * 3 + j); acc += ws2.reduce((a, x) => (a * 7 + x) % 10007, 1) + ws2.findIndex((x, j) => x == j * 4) * 5; if (ws2.some((x, j) => j > 1 && x > 9)) { acc += 2; }",
    "let rows2 = new Array(i % 4 + 1).fill(`${k}-`); const from2 = Array.from({ length: i % 5 }, (_, j) => `${j}${s}`); for (let j = 0; j < rows2.length; j++) { rows2[j] += k; acc += rows2[j].length * (j + 1); } for (let j = i % 3; j < from2.length; j++) { acc += from2[j].length * 7; } const five = new Array(5).fill(acc % 9); acc += five.reduce((a, x) => a * 2 + x, 0) % 1000;",
    // Decision 0089: a queue of numbers and one of strings.
    "let line = [i, acc % 7, 3]; line.unshift(acc % 5); line.push(i * 2); const front = line.shift().unwrapOr(-1); acc += front * 3 + line.shift().unwrapOr(0) + line.length; let said = `${k},${s},b`.split(\",\"); said.unshift(`${i}`); const heard = said.shift().unwrapOr(\"\"); acc += heard.length * 5 + said.shift().unwrapOr(\"none\").length + said.length;",
];

/// `==` on options, structures, results and enumerations, their texts and
/// arrays among them, a value with an effect on either side (finding F455).
const EQUAL: [&str; 4] = [
    "const o1 = nums.get(i % 5); if (o1 == nums.get(i % 3)) { acc += 3; } if (o1 != Some(acc % 7)) { acc += 1; } if (nums.get(i % 9) == None) { acc += 2; } if (names.get(i % 4) == names.get(i % 3)) { acc += 7; } if (names.get(i % 5) == Some(k.copy())) { acc += 11; }",
    "if (duo(bumped(i), acc % 5) == duo(i % 3, bumped(acc % 9))) { acc += 5; } if (Pair(\"m\", bumped(i) % 4) == made(i)) { acc += 13; } if (pairs.get(k) != Some(Pair(k.copy(), i % 3))) { acc += 1; }",
    "const seen = kind(i % 7); if (seen == Kind.Zero || seen == kind(acc % 7)) { acc += 3; } if (seen != Kind.Two(`${i % 2}`, [i % 3, 1])) { acc += 1; } let turns = 0; while (kind(turns) != seen) { turns += 1; } acc += turns * 2; if (halved(i) == halved(acc % 6)) { acc += 17; }",
    // An enumeration that holds a text or an array, moved, copied, assigned
    // and kept (finding F457).
    "const kd = kind(i); let bag: Array<Kind> = []; bag.push(kd.copy()); bag.push(kd); let at = Kind.Zero; if (i % 2 == 0) { at = kind(acc % 5); } bag.push(at); let last = bag.pop().unwrapOr(Kind.One(4)); if (acc % 4 == 1) { last = Kind.Two(k.copy(), [i % 3]); } acc += weight(last); for (const kk of bag) { acc += weight(kk) * 2; } let by: Map<i32, Kind> = Map.new(); by.set(i % 3, last); acc += weight(by.get(1).unwrapOr(kind(i + 1)));",
];

fn statement(r: &mut XorShift, depth: u32, out: &mut String, indent: &str) {
    // Decision 0069: the three statements of `LENT`.
    let base = if depth == 0 { 66 } else { 67 };
    // Decision 0074: the three statements of `PADS`.
    // Decision 0045: the two statements that narrow an option through
    // `&&`, `||`, `!` and `else`.
    let choices = base + 3 + PADS.len() + BYTES.len() + EQUAL.len() + 2;
    let k = key(r);
    let v = value(r);
    let line = match r.below(choices) {
        c if c >= base && c < base + 3 => LENT[c - base].to_owned(),
        c if (base + 3..choices - 2).contains(&c) => [&PADS[..], &BYTES, &EQUAL].concat()[c - base - 3].to_owned(),
        c if c == choices - 1 => "const o = nums.get(i % 7); if (o.isSome() && o % 3 == 1) { acc += o; } if (o.isNone() || o > 40) { acc += 1; continue; } acc += o * 2;".to_owned(),
        c if c == choices - 2 => "const o = nums.get(i % 5); if (o.isNone()) { acc += 3; } else { acc += o % 9; } const q = names.get(i % 6); if (!q.isSome()) { acc += 2; continue; } acc += q.length; if (!(o.isNone() || o < 5)) { acc += o; }".to_owned(),
        0 => format!("if (!m.has({k})) {{ m.set({}, {v}); }}", owned_key(&k)),
        1 => format!("acc += m.get({k}).unwrapOr({v});"),
        2 => format!("if (m.has({k})) {{ acc += {v}; }}"),
        3 => format!("m.set({}, {v});", owned_key(&k)),
        4 => format!("if (m.has({k})) {{ m.delete({k}); }}"),
        5 => "k += \"b\";".to_owned(),
        6 => "if (k.length > 4) { k = \"a\"; }".to_owned(),
        7 => "for (const w of \"x,yy,zzz\".split(\",\")) { acc += w.length; }".to_owned(),
        8 => "const parts = s.split(\",\"); acc += parts.length;".to_owned(),
        9 => format!("s += {k}; s += \",\"; if (s.length > 24) {{ s = \"\"; }}"),
        10 => {
            "for (const c of k.split(\"\")) { if (c.toUpperCase() != c) { acc += 1; } }".to_owned()
        }
        11 => format!(
            "if (!m.has({k})) {{ m.set({}, {v}); }} acc += m.get({k}).unwrapOr(0);",
            owned_key(&k)
        ),
        12 => format!("acc += {k}.length; acc += m.size;"),
        13 => format!("names.set(i % 4, {}.copy());", r.pick(&["k", "s"])),
        // A fallback that copies: made only when the key is missing.
        14 => format!(
            "acc += names.get(i % 3).unwrapOr({}.copy()).length;",
            r.pick(&["k", "s"])
        ),
        // A fallback that moves a variable: the variable is released
        // either way.
        15 => "const t = k.copy(); acc += names.get(i % 5).unwrapOr(t).length;".to_owned(),
        16 => "if (names.has(i % 4)) { names.delete(i % 4); }".to_owned(),
        // A value taken out of a map, changed, and put back: one lookup.
        17 => format!(
            "let p = pairs.get({k}).unwrapOr(Pair({}.copy(), 0)); p.count += 1; pairs.set({}, p);",
            r.pick(&["k", "s"]),
            owned_key(&k)
        ),
        18 => format!(
            "let p = pairs.get({k}).unwrapOr(Pair(\"\", i)); p.count += i; if (p.count > 50) {{ pairs.delete({k}); }} else {{ pairs.set({}, p); }}",
            owned_key(&k)
        ),
        19 => "nums.set(i % 7, nums.get(i % 7).unwrapOr(0) + acc % 5);".to_owned(),
        20 => format!("acc += pairs.get({k}).unwrapOr(Pair(\"z\", 1)).count + pairs.size;"),
        // A fallback that is not quiet: it runs first.
        // Decision 0059, step (a): `Pair`'s methods, which the split into
        // two files declares in the library and calls from the root.
        21 => format!("acc += pairs.get({k}).unwrapOr(made(i)).weight() + Pair.named(i).heft(); let h: Holder<i32> = Holder.of([i, i % 3]); h.add(i); let g: Holder<String> = Holder.of([\"a\", \"bbb\"]); acc += h.count() * 5 + g.count(); const hl = h.last(1); const gl = g.last(\"z\"); acc += hl + gl.length * 7; let sp: Holder<Spot> = Holder.of([Spot(i, \"q\")]); sp.add(Spot(i % 7, \"rr\")); const sl = sp.last(Spot(0, \"\")); let hp: Holder<Pair> = Holder.of([made(i)]); const pl = hp.last(made(1)); acc += sl.at * 3 + sl.label.length + sp.count() * 11 + hp.count() + pl.weight();"),
        // The key changed between the lookup and the set: looked up again.
        22 => "let p = pairs.get(k).unwrapOr(Pair(\"q\", 0)); k += \"b\"; p.count += 2; pairs.set(k.copy(), p);".to_owned(),
        // Templates whose integers are written into their string: negative,
        // zero, wide.
        24 => "const t = `${i - 3}:${acc - 99}|${k}`; acc += t.length; if (t.startsWith(\"-\")) { acc += 1; }".to_owned(),
        25 => "const t = `${(i - 5).toI64() * 1000000000000}${true}${i}`; acc += t.length;".to_owned(),
        // A set of `i32` that grows, keys negative among them, kept in its
        // index (decision 0018).
        26 => "ids.add((i * 37) % 1000 - 300); ids.add(i - 2147483647);".to_owned(),
        27 => "if (ids.has(i - 20)) { ids.delete(i - 20); acc += 1; } if (nums.has(i % 5)) { acc += 2; }".to_owned(),
        // Keys of 64 bits that share their low 32 bits: never kept in an
        // index of 32 bits.
        28 => "wide.set(i.toI64() * 4294967296 + 5, i); acc += wide.get((i % 3).toI64() * 4294967296 + 5).unwrapOr(7) + wide.size;".to_owned(),
        // Integers read at and past the bounds of 32 and 64 bits.
        29 => "const w = `${i - 20}`; acc += w.parseI32().unwrapOr(-1) + \"2147483647\".parseI32().unwrapOr(1) % 7 + \"2147483650\".parseI32().unwrapOr(3) + \"-2147483648\".parseI32().unwrapOr(4) % 5; if (\"-9223372036854775809\".parseI64().isSome() || \"9223372036854775807\".parseI64().isNone()) { acc += 11; }".to_owned(),
        // `%` on floats, the runtime's in WebAssembly, Rust's in the oracle.
        30 => "acc += ((i.toF64() * 1.5 - 7.25) % 4.0 * 100.0).toI32() + (i.toF32() % -2.5).toI32();".to_owned(),
        // `==` on arrays of strings and of arrays, deep in the runtime.
        31 => "const a = s.split(\",\"); const b = `${k},${s}`.split(\",\"); if (a == b) { acc += 5; } if (a != \"x,yy\".split(\",\")) { acc += 1; } if ([[i % 3, 1], [2]] == [[1, 1], [2]]) { acc += 3; } if ([[0.0 / 0.0]] == [[0.0 / 0.0]] || [[-0.0]] != [[0.0]]) { acc += 7; }".to_owned(),
        // `reduce` keeping a string or an array: the previous one released
        // at each turn, the accumulator read in the body.
        32 => "const j = `${k},${s},${i}`.split(\",\").reduce((a, w) => a.slice(0, 6) + w + \"|\", k.copy()); const d = [i, acc % 9].reduce((a, x) => a.concat([x, a.length]), [1]); acc += j.length + d.length + d[d.length - 1];".to_owned(),
        // `copy()` of structures: one a loop over a map lends, one read
        // out of it, changed without changing the map.
        33 => format!("for (const e of pairs) {{ let c = e.1.copy(); c.name += \"q\"; acc += c.name.length + c.count; }} let d = pairs.get({k}).unwrapOr(Pair(\"d\", 2)).copy(); d.count += 1; acc += d.count;"),
        // A module variable, which a call changes: a value read before the
        // call is not the value after it (decision 0023).
        // `spun` uses no memory: the optimizations run on its loop.
        34 => "for (let j = 0; j < 3; j++) { const before = tally; acc += bumped(j + i) - before % 50; } if (tally % 2 == 0) { tally += 1; } acc += tally % 7 + spun(i);".to_owned(),
        // The integer types of decision 0024: unsigned division, remainder,
        // shifts and comparisons, each kept in its canonical form.
        35 => "b8 = b8.wrappingMul(31).wrappingAdd(i.toU8()); h16 = h16.wrappingAdd(b8.toU16() << 3); if (b8 > 200) { acc += 1; } acc += (b8 / 3).toI32() + (h16 % 1000).toI32() + (h16 >> 13).toI32();".to_owned(),
        36 => "u = u.wrappingMul(2654435761).wrappingAdd(i.toU32()); if (u > 3000000000) { acc += 2; } acc += (u >> 28).toI32() + (u % 97).toI32(); big = big.wrappingMul(6364136223846793005).wrappingAdd(u.toU64()); if (big > 9223372036854775808) { acc += 3; } acc += (big >> 60).toI32() + (big % 13).toI32() + (big / 3000000000000000000).toI32();".to_owned(),
        // An array of `i16` at its width, sorted by insertion when short, and
        // at 71 elements by the runtime's radix sort.
        37 => "w16 = w16.wrappingSub(1234).wrappingMul(3); s8 = (s8 ^ i.toI8()).wrappingAdd(-100); ws.push(w16); if (ws.length % 9 == 8) { ws.sort(); acc += ws[0].toI32() % 100 + ws[ws.length - 1].toI32() % 100; } if (ws.length > 70) { ws = []; } acc += (w16 / 7).toI32() % 50 + (s8 % 9).toI32(); if (s8 < -50 || w16 >= 1000) { acc += 4; }".to_owned(),
        // A field moved out of a structure made in the turn, on one branch
        // only; the rest of it is still read (decision 0025).
        38 => "let q = Pair(`${k}${i}`, i); if (i % 2 == 0) { const taken = q.name; acc += taken.length; } else { acc += q.name.length * 2; } acc += q.count;".to_owned(),
        // A dispatch through an array of functions, one an arrow function,
        // and a function chosen by a call (decision 0025).
        39 => "const fs: Array<(i32) => i32> = [inc, dbl, (x: i32): i32 => x % 7]; const g = pickFn(i); acc += (fs[i % 3])(acc % 1000) + g(i);".to_owned(),
        // Closures made in a loop over the turn's values, copied, and called
        // through an array of functions and after it (decision 0026).
        40 => "const c = i % 11; const d = acc % 13; let cs: Array<(i32) => i32> = []; for (let t = 0; t < 3; t++) { const e = t * c + d; cs.push((x: i32): i32 => x * 3 + e - c); } const h = cs[i % 3]; for (const q of cs) { acc += q(i) % 97; } acc += h(d) % 89;".to_owned(),
        // Strings captured (decision 0027): one closure only called, which
        // lends what it captures, one escaping into an array, which copies.
        // Two strings each, so that a wrong slot reads the wrong one.
        41 => "const word = `${k}${i % 7}`; const tail = `${s}|${word}|`; const lent = (x: i32): i32 => x + word.length * 3 + tail.length; let held: Array<(i32) => i32> = []; held.push((x: i32): i32 => x * 2 + tail.length * 5 + word.length); acc += lent(i) % 13 + (held[0])(acc % 50) % 17;".to_owned(),
        // Decision 0028: an option narrowed by a test that leaves, a string
        // read then moved and a number; a fallback with an effect, run only
        // when there is no value; a key moved at the call that a later
        // argument reads, into a map and into a constructor.
        42 => "const o = names.get(i % 4); if (o.isNone()) { names.set(i % 4, `n${i}`); acc += 1; continue; } acc += o.length * 3; names.set((i + 1) % 4, o); const q = nums.get(i % 7); if (q.isNone()) { acc += 2; continue; } acc += q % 11;".to_owned(),
        43 => "acc += nums.get(i % 5).unwrapOr(bumped(i)) % 13 + names.get(i % 6).unwrapOr(`f${tally % 7}`).length;".to_owned(),
        44 => "const key = `${k}${i % 3}`; m.set(key, m.get(key).unwrapOr(0) + key.length); const nm = `p${i % 4}`; pairs.set(`p${i % 4}`, Pair(nm, nm.length + i % 3));".to_owned(),
        // Decision 0036: small functions called in loops, one with an
        // argument read twice, a float division and a call to a small
        // function that do not change in the loop, one in a branch.
        45 => "for (let j = 0; j < 4; j++) { const fx = i.toF64() / 3.0; acc += (tri(fx + j.toF64() * 0.25) * 100.0).toI32() + (unit(i * 7919 + j) * 50.0).toI32(); }".to_owned(),
        46 => "for (let j = 0; j < 3; j++) { if (j % 2 == 0) { const q = i.toF64() / 7.0 + tri(i.toF64() * 0.1); acc += (q * 3.0).toI32() % 41 + j; } else { const r = acc.toF64() / 9.0; acc += mixed(i, j) % 23 + (r * 0.5).toI32() % 7; } }".to_owned(),
        // Arguments with an effect, whose order counts; a call on the right
        // of `&&`; a module variable read before a call that changes it.
        47 => "acc += mixed(bumped(i), bumped(i + 1)) % 31 + twice(acc % 100); if (acc % 3 == 0 && mixed(bumped(i), i) > 3) { acc += 1; } acc += tally % 7 + twice(bumped(i));".to_owned(),
        // A small function in the condition of a loop, evaluated at each turn.
        48 => "for (let j = 0; twice(j) < i % 9 + 2; j++) { acc += (unit(j * 31 + i) * 10.0).toI32() + 1; }".to_owned(),
        // Decision 0048: `min`, `max` and `clamp` on integers and floats,
        // NaN and a zero's sign among them, and an `if` that sets a local to
        // one of two values, one branch or two.
        // against another variable too: against a number written, they are an
        // `if`, and a compiler whose `max` was `min` passed (method M120).
        49 => "const lo = i % 9 - 4; const hi = acc % 11; acc += lo.min(hi) + lo.max(hi) + (acc % 50).clamp(lo, lo + 6); const fl = i.toF64() * 0.5 - 3.0; const g = fl.min(-0.0); const h = (0.0 * fl).max(-0.0); if (1.0 / h < 0.0) { acc += 2; } const nn = fl.max(0.0 / 0.0); if (nn != nn) { acc += 5; } acc += (fl.clamp(-1.5, 2.5) * 4.0).toI32() + (g * 2.0).toI32(); const other = lo.toF64() * 0.75; acc += (fl.max(other) * 4.0).toI32() * 3 + (fl.min(other) * 4.0).toI32(); const thin = fl.toF32(); acc += (thin.max(other.toF32()) * 4.0).toI32() * 5 + (thin.min(other.toF32()) * 4.0).toI32();".to_owned(),
        50 => "let pick = i; if (acc % 3 == 1) { pick = acc % 17; } let other = 0; if (i > 5) { other = i * 2; } else { other = acc % 13 - 4; } acc += pick + other; const ff = i.toF64(); let fv = ff * 0.5; if (ff > 3.0) { fv = -0.0; } if (1.0 / fv < 0.0) { acc += 1; } let tiny = fv; if (fv > ff) { tiny = ff; } acc += (tiny * 3.0).toI32();".to_owned(),
        // Decision 0049: counted loops that call small functions, one that
        // writes an element, and index by a mask times a constant and by an
        // invariant base plus the index; the last one with guards that fail,
        // its loop run as written.
        51 => "let grid: Array<i32> = []; for (let j = 0; j < 12; j++) { grid.push(j * 3 + i % 4); } let got = 0; for (let j = 0; j < 6; j++) { const c = (acc + j * 7) & 3; got += grid[c * 3 + 2] + twice(j); } acc += got % 97;".to_owned(),
        52 => "let row: Array<i32> = []; for (let j = 0; j < 20; j++) { row.push(j + i % 3); } const base = (i % 3) * 5; for (let j = 0; j < 5; j++) { poke(&row, j, row[base + j] + mixed(j, acc % 7)); } acc += row[0] + row[4];".to_owned(),
        53 => "let few: Array<i32> = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]; for (let j = 0; j < 6; j++) { const c = (j + i) & 7; if (c < 4) { acc += few[c * 2 + 1] + inc(j); } } const lo = i % 3 - 1; for (let j = 0; j < 4; j++) { if (lo + j >= 0) { acc += few[lo + j]; } } let lanes: Array<i32> = []; for (let j = 0; j < i % 11; j++) { lanes.push(j * 3 - acc % 5); } let other: Array<i32> = []; for (let j = 0; j < i % 9; j++) { other.push(j + 1); } for (let j = 0; j + 3 < lanes.length; j += 4) { if (j + 3 < other.length) { lanes.setVec4(j, lanes.vec4(j) * i32x4.splat(2) + other.vec4(j)); } } for (let j = 0; j + 2 < lanes.length; j += 3) { acc += lanes[j] + lanes[j + 1] * 2 + lanes[j + 2] * 3; } for (let j = 0; j + 3 < lanes.length; j += 4) { if (j + 3 < other.length) { acc += (lanes.vec4(j) + other.vec4(j)).lane(1); } } const vq = i32x4(acc % 7, i % 5 - 2, -2147483, i); const wq = i32x4(3, i % 3, 0, 0 - i); const mq = vq.lt(wq); acc += i32x4.select(mq, vq.abs(), wq).sum() + mq.lane(1) + vq.ge(wq).lane(2); const gq = (vq.toF32x4() * f32x4.splat(0.5)).sqrt(); acc += gq.toI32x4().sum() + gq.ne(gq).lane(3) + f32x4.select(gq.gt(f32x4.splat(1.0)), gq, f32x4.splat(2.0)).toI32x4().lane(0);".to_owned(),
        c @ 54..=63 => put_back_case(c),
        // Decision 0051: calls in a loop to small functions that give
        // several results, return early, divide, read and write a lent
        // buffer and call each other, their arguments with effects whose
        // order counts; and calls out of any loop, in `once`.
        64 => "let cells: Array<i32> = [1, 2, 3, 4, 5, 6]; for (let j = 0; j < 4; j++) { const d = duo(bumped(i + j), bumped(j)); const e = spread(&cells, (d.lo + j) % 6, d.hi - acc % 9); const t = twin(acc % 13, j); acc += e.lo * 2 + e.hi + t.hi - t.lo; } acc += cells[i % 6]; let w = duo(i, acc % 7); for (let j = 0; j < 3; j++) { w = flip(w); acc += w.lo * 3 + w.hi; }".to_owned(),
        65 => "acc += once(i) % 97; const d = duo(i % 4, acc % 11); for (let j = 0; j < 3; j++) { const t = twin(bumped(j), d.hi + j); if (t.lo > d.lo) { acc += t.lo; } else { acc += twin(j, t.hi).hi; } }".to_owned(),
        // The map changed between: looked up again.
        23 => format!(
            "let p = pairs.get({k}).unwrapOr(Pair(\"r\", 0)); pairs.delete(\"a\"); p.count += 3; pairs.set({}, p);",
            owned_key(&k)
        ),
        _ => {
            let mut then = String::new();
            let mut otherwise = String::new();
            let inner = format!("{indent}  ");
            statement(r, depth - 1, &mut then, &inner);
            statement(r, depth - 1, &mut otherwise, &inner);
            format!("if (acc % 2 == 0) {{\n{then}{indent}}} else {{\n{otherwise}{indent}}}")
        }
    };
    out.push_str(indent);
    out.push_str(&line);
    out.push('\n');
}

/// Decision 0050: a value taken from a map and put back, under the same key
/// or another, with the map read, a loop left, the key changed or the value
/// moved between, and the value read after.
fn put_back_case(c: usize) -> String {
    match c {
        54 => "let l = lists.get(i % 5).unwrapOr([0]); l.push(i); lists.set(i % 5, l);".to_owned(),
        55 => "let l = lists.get(i % 5).unwrapOr([1]); l.push(acc % 9); lists.set(i % 3, l);".to_owned(),
        56 => "let l = lists.get(i % 4).unwrapOr([2]); acc += lists.size + lists.get(i % 2).unwrapOr([5, 6]).length; l.push(2); lists.set(i % 4, l);".to_owned(),
        57 => "let l = lists.get(i % 6).unwrapOr([3]); if (acc % 5 == 1) { continue; } l.push(i); lists.set(i % 6, l);".to_owned(),
        58 => "const key = `${k}${i % 3}`; let t = texts.get(key).unwrapOr(\"t\"); t += \"c\"; if (t.length > 12) { t = \"u\"; } texts.set(key, t);".to_owned(),
        59 => "const key = `x${i % 4}`; let t = texts.get(key).unwrapOr(k.copy()); t += \"d\"; if (t.length > 9) { t = \"\"; } texts.set(key, t.copy()); acc += t.length;".to_owned(),
        60 => "const pk = `p${i % 3}`; let p = pairs.get(pk).unwrapOr(Pair(pk.copy(), 0)); p.count += i; p.name += \"e\"; if (p.name.length > 10) { p.name = \"f\"; } pairs.set(pk, p);".to_owned(),
        61 => "let kk = `q${i % 2}`; let t = texts.get(kk).unwrapOr(\"g\"); kk += \"h\"; t += \"i\"; if (t.length > 8) { t = \"\"; } texts.set(kk, t);".to_owned(),
        62 => "const key = `w${i % 3}`; let t = texts.get(key).unwrapOr(\"j\"); names.set(i % 4, t); texts.set(key, \"k\");".to_owned(),
        63 => "let l = lists.get(i % 3).unwrapOr([4]); for (let j = 0; j < 3; j++) { if (j == acc % 3) { break; } l.push(j); } if (l.length > 20) { l = [7]; } lists.set(i % 3, l);".to_owned(),
        _ => String::new(),
    }
}

/// Decision 0051: small functions that give several results, return early,
/// divide, read and write a lent buffer and call each other; `once` calls
/// them out of any loop.
const LEAVES: &str = r"struct Duo {
  lo: i32;
  hi: i32;
}

fn duo(a: i32, b: i32): Duo {
  if (a > b) {
    return Duo(b, a);
  }
  return Duo(a, b + a / (b % 5 + 6));
}

fn spread(xs: inout Array<i32>, k: i32, v: i32): Duo {
  const old = xs[k];
  xs[k] = old + v % 50;
  return Duo(old, xs[k]);
}

fn twin(a: i32, b: i32): Duo {
  const d = duo(a, b);
  return Duo(d.hi - d.lo, inc(d.lo));
}

fn flip(p: Duo): Duo {
  return Duo(p.hi + 1, p.lo);
}

enum Kind {
  Zero,
  One(i32),
  Two(String, Array<i32>),
}

fn kind(i: i32): Kind {
  if (i % 3 == 0) {
    return Kind.Zero;
  }
  if (i % 3 == 1) {
    return Kind.One(i % 2);
  }
  return Kind.Two(`${i % 2}`, [i % 3, 1]);
}

fn weight(k: Kind): i32 {
  return match (k) {
    Kind.Zero => 1,
    Kind.One(n) => n + 3,
    Kind.Two(s, xs) => s.length * 5 + xs.length * 7 + xs[0],
  };
}

fn halved(i: i32): Result<i32, String> {
  if (i % 2 == 0) {
    return Ok(i / 2);
  }
  return Err(`odd ${i % 5}`);
}

fn once(i: i32): i32 {
  const d = duo(i, bumped(i));
  let cells: Array<i32> = [3, 1, 4];
  const s = spread(&cells, i % 3, d.hi);
  return d.lo + s.hi + twin(i, 2).lo + cells[0];
}

";

/// Decision 0059, steps (a) and (b): `Pair`'s methods, and a generic
/// `Holder` with its, declared where `Pair` is, so that the split into two
/// files puts them in the library, the root asking `Holder`'s instances.
const PAIR_IMPL: &str = "export struct Holder<T> {\n  items: Array<T>;\n}\n\nimpl<T> Holder<T> {\n  fn of(items: sink Array<T>): Holder<T> {\n    return Holder(items);\n  }\n\n  fn add(inout self, x: sink T) {\n    self.items.push(x);\n  }\n\n  fn count(self): i32 {\n    return self.items.length;\n  }\n\n  fn last(inout self, d: sink T): T {\n    return self.items.pop().unwrapOr(d);\n  }\n}\n\nimpl Pair {\n  fn weight(self): i32 {\n    return self.count * 2 + self.name.length;\n  }\n\n  fn heft(self): i32 {\n    return self.count + 7;\n  }\n\n  fn named(n: i32): Pair {\n    return Pair(\"w\", n % 5);\n  }\n}\n\n";

/// A structure of the root file, which the split leaves there, as a type
/// argument of the library's `Holder` (decision 0059, step (b), b2).
const SPOT: &str = "struct Spot {\n  at: i32;\n  label: String;\n}\n\n";

fn program(seed: u64) -> String {
    let mut r = XorShift(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1);
    let mut body = String::new();
    for _ in 0..(3 + r.below(6)) {
        // Each statement in its own block: `const` names do not clash.
        let mut one = String::new();
        statement(&mut r, 2, &mut one, "      ");
        body.push_str("    {\n");
        body.push_str(&one);
        body.push_str("    }\n");
    }
    format!(
        "struct Pair {{
  name: String;
  count: i32;
}}

{PAIR_IMPL}fn made(i: i32): Pair {{
  return Pair(\"m\", i % 4);
}}

{SPOT}let tally = 0;

fn bumped(i: i32): i32 {{
  tally += i % 3 + 1;
  return tally % 50;
}}

fn spun(n: i32): i32 {{
  let total = 0;
  for (let j = 0; j < n % 5 + 1; j++) {{
    const before = tally;
    total += bumped(j) - before % 50;
  }}
  return total;
}}

fn inc(x: i32): i32 {{
  return x + 1;
}}

fn dbl(x: i32): i32 {{
  return x * 2 % 1000;
}}

fn tri(x: f64): f64 {{
  return (2.0 * (x - x.floor()) - 1.0).abs();
}}

fn unit(h: i32): f64 {{
  return (h & 16777215).toF64() / 16777216.0;
}}

fn mixed(a: i32, b: i32): i32 {{
  return a * 3 + b / 7 - a % 5;
}}

fn poke(xs: inout Array<i32>, k: i32, v: i32): void {{
  xs[k] = v % 1000;
}}

fn twice(x: i32): i32 {{
  return inc(x) + inc(x * 2);
}}

{LEAVES}fn pickFn(i: i32): (i32) => i32 {{
  if (i % 2 == 0) {{
    return inc;
  }}
  return dbl;
}}

export fn f(n: i32): i32 {{
  let m: Map<String, i32> = Map.new();
  let pairs: Map<String, Pair> = Map.new();
  let nums: Map<i32, i32> = Map.new();
  let ids: Set<i32> = Set.new();
  let wide: Map<i64, i32> = Map.new();
  let names: Map<i32, String> = Map.new();
  let lists: Map<i32, Array<i32>> = Map.new();
  let texts: Map<String, String> = Map.new();
{LENT_MAPS}  let b8: u8 = 7;
  let h16: u16 = 0;
  let u: u32 = 4000000000;
  let big: u64 = 1;
  let s8: i8 = 0;
  let w16: i16 = -3;
  let ws: Array<i16> = [];
  let k = \"a\";
  let s = \"\";
  let acc = 0;
  for (let i = 0; i < n; i++) {{
{body}    acc = acc % 100003;
  }}
  for (const e of pairs) {{
    acc += e.1.count + e.1.name.length + e.0.length;
  }}
  for (const e of nums) {{
    acc += e.0 * e.1;
  }}
  for (const x of ids) {{
    acc = (acc + x % 1000) % 100003;
  }}
  for (const e of lists) {{
    acc = (acc + e.0 + e.1.length * 3 + e.1[e.1.length - 1]) % 100003;
  }}
  for (const e of texts) {{
    acc = (acc + e.0.length + e.1.length * 5) % 100003;
  }}
  acc = (acc + b8.toI32() + h16.toI32() + (u % 1000).toI32() + (big % 1000).toI32() + s8.toI32() + w16.toI32() + ws.length) % 100003;
  return acc + tally % 1000 + m.size * 1000 + names.size * 100 + ids.size + wide.size * 10 + s.length + k.length;
}}
"
    )
}

/// What the interpreter gives for `f(n)`, and whether the heap is empty after.
fn interpret(module: &perasc_ir::Module, n: i32) -> (Option<i32>, bool) {
    let id = module
        .functions
        .iter()
        .position(|f| f.name == "f")
        .and_then(|i| u32::try_from(i).ok())
        .map(perasc_ir::FnId);
    let Some(id) = id else {
        return (None, false);
    };
    match interp::run_with_heap(module, id, &[Value::I32(n)]) {
        Ok((Value::I32(x), heap)) => (Some(x), heap.live.is_empty()),
        _ => (None, false),
    }
}

/// What WebAssembly gives for `f(n)`, built so, and the blocks alive after.
fn run_wasm(
    module: &perasc_ir::Module,
    allocator: perasc_runtime::Allocator,
    n: i32,
) -> (Option<i32>, i32) {
    let options = DirectOptions {
        allocator,
        // A production build wraps, a debug one checks: the programs do not
        // overflow, so both give the same.
        overflow_checks: false,
        link: false,
        ..DirectOptions::default()
    };
    let wasm = perasc_driver::emit_direct_for(
        module,
        "m.wasm",
        options,
        &Localizer::new(Language::English),
    )
    .wasm;
    let runtime = match allocator {
        perasc_runtime::Allocator::Debug => perasc_runtime::DEBUG_ALLOCATOR,
        perasc_runtime::Allocator::Tlsf => perasc_runtime::TLSF_ALLOCATOR,
    };
    let Ok(mut m) = link::instantiate_with(&wasm, runtime) else {
        return (None, -1);
    };
    let mut results = vec![wasmi::Val::I32(0)];
    let value = m
        .module
        .get_func(&m.store, "f")
        .and_then(|f| {
            f.call(&mut m.store, &[wasmi::Val::I32(n)], &mut results)
                .ok()
        })
        .and_then(|()| results.first().and_then(wasmi::Val::i32));
    let mut live = vec![wasmi::Val::I32(-1)];
    let alive = m
        .allocator
        .get_func(&m.store, "live_count")
        .and_then(|f| f.call(&mut m.store, &[], &mut live).ok())
        .and_then(|()| live.first().and_then(wasmi::Val::i32))
        .unwrap_or(-1);
    (value, alive)
}

#[test]
fn optimized_programs_compute_what_they_did_as_written() {
    let seeds = std::env::var("PERAS_DIFFERENTIAL_SEEDS")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(150_u64);
    for seed in 0..seeds {
        let source = program(seed);
        let written = perasc_driver::compile_ir(&source)
            .unwrap_or_else(|e| unreachable!("seed {seed} does not compile: {e:?}\n{source}"));
        let mut optimized = written.clone();
        perasc_ir::optimize(&mut optimized);
        assert!(
            perasc_ir::verify(&optimized).is_ok(),
            "seed {seed}: the optimized IR does not verify\n{source}"
        );
        for n in [0, 1, 7, 40] {
            let (oracle, clean) = interpret(&written, n);
            assert!(
                oracle.is_some() && clean,
                "seed {seed}, n {n}: the oracle failed\n{source}"
            );
            let interpreted = interpret(&optimized, n);
            assert_eq!(
                interpreted,
                (oracle, true),
                "seed {seed}, n {n}: optimized IR\n{source}"
            );
            for (module, allocator, what) in [
                (
                    &written,
                    perasc_runtime::Allocator::Debug,
                    "as written, debug",
                ),
                (
                    &optimized,
                    perasc_runtime::Allocator::Debug,
                    "optimized, debug",
                ),
                (
                    &optimized,
                    perasc_runtime::Allocator::Tlsf,
                    "optimized, TLSF",
                ),
            ] {
                assert_eq!(
                    run_wasm(module, allocator, n),
                    (oracle, 0),
                    "seed {seed}, n {n}: WebAssembly {what}\n{source}"
                );
            }
        }
    }
}

/// The program of `seed` in one file, and split into `main.peras` and
/// `lib.peras` (decision 0022): `lib.peras` exports `Pair` and `made`, and
/// each file has a private `helper` of its own, which the one file names
/// apart.
fn split(seed: u64) -> (String, String, String) {
    let whole = program(seed);
    let header = format!(
        "struct Pair {{\n  name: String;\n  count: i32;\n}}\n\n{PAIR_IMPL}\
         fn made(i: i32): Pair {{\n  return Pair(\"m\", i % 4);\n}}\n\n"
    );
    let end = "+ s.length + k.length;\n";
    assert!(whole.starts_with(&header) && whole.contains(end));
    let main_fn = whole
        .trim_start_matches(&header)
        .replace(end, "+ s.length + k.length + helper(n);\n");
    let one = format!(
        "struct Pair {{\n  name: String;\n  count: i32;\n}}\n\n\
         {PAIR_IMPL}\
         fn helperLib(i: i32): i32 {{\n  return i % 4;\n}}\n\n\
         fn made(i: i32): Pair {{\n  return Pair(\"m\", helperLib(i));\n}}\n\n\
         fn helperMain(n: i32): i32 {{\n  return n * 3;\n}}\n\n{}",
        main_fn.replace("+ helper(n);", "+ helperMain(n);")
    );
    let lib = format!(
        "export struct Pair {{\n  name: String;\n  count: i32;\n}}\n\n{PAIR_IMPL}\
         fn helper(i: i32): i32 {{\n  return i % 4;\n}}\n\n\
         export fn made(i: i32): Pair {{\n  return Pair(\"m\", helper(i));\n}}\n"
    );
    let main = format!(
        "import {{ Pair, Holder, made }} from \"./lib.peras\";\n\n\
         fn helper(n: i32): i32 {{\n  return n * 3;\n}}\n\n{main_fn}"
    );
    (one, main, lib)
}

#[test]
fn programs_split_in_two_files_compute_what_one_file_computes() {
    let seeds = std::env::var("PERAS_DIFFERENTIAL_SEEDS")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(150_u64);
    let dir = std::env::temp_dir().join(format!("perasc-split-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap_or_else(|e| unreachable!("{e}"));
    for seed in 0..seeds {
        let (one, main, lib) = split(seed);
        let whole = perasc_driver::compile_ir(&one)
            .unwrap_or_else(|e| unreachable!("seed {seed}: one file: {e:?}\n{one}"));
        std::fs::write(dir.join("lib.peras"), &lib).unwrap_or_else(|e| unreachable!("{e}"));
        let root = dir.join("main.peras");
        std::fs::write(&root, &main).unwrap_or_else(|e| unreachable!("{e}"));
        let (mut parts, _) = perasc_driver::compile_graph_ir(&root, &main, true)
            .unwrap_or_else(|e| unreachable!("seed {seed}: two files: {e:?}\n{main}"));
        for n in [0, 1, 7, 40] {
            let (oracle, clean) = interpret(&whole, n);
            assert!(oracle.is_some() && clean, "seed {seed}, n {n}: one file");
            assert_eq!(
                interpret(&parts, n),
                (oracle, true),
                "seed {seed}, n {n}: two files\n{main}"
            );
        }
        perasc_ir::optimize(&mut parts);
        assert_eq!(
            run_wasm(&parts, perasc_runtime::Allocator::Tlsf, 7),
            (interpret(&whole, 7).0, 0),
            "seed {seed}: two files, optimized, TLSF\n{main}"
        );
    }
    let _ = std::fs::remove_dir_all(&dir);
}

/// The kinds of IR an IR holds: each statement, expression and operator by
/// its variant's name, counted.
fn kinds(module: &perasc_ir::Module, out: &mut std::collections::BTreeMap<String, u64>) {
    fn name(debug: &str) -> String {
        let end = debug.find(['(', ' ', '{']).unwrap_or(debug.len());
        debug.get(..end).unwrap_or("").to_owned()
    }
    /// Numbers in an operator, a size or an index, read as one kind.
    fn shape(debug: &str) -> String {
        let mut out = String::with_capacity(debug.len());
        let mut in_number = false;
        for c in debug.chars() {
            if c.is_ascii_digit() {
                if !in_number {
                    out.push('n');
                }
                in_number = true;
            } else {
                in_number = false;
                out.push(c);
            }
        }
        out
    }
    fn stmts(list: &[perasc_ir::Stmt], out: &mut std::collections::BTreeMap<String, u64>) {
        use perasc_ir::Stmt;
        for stmt in list {
            let key = match stmt {
                Stmt::Buf(op, _) => format!("stmt Buf {}", shape(&format!("{op:?}"))),
                other => format!("stmt {}", name(&format!("{other:?}"))),
            };
            *out.entry(key).or_default() += 1;
            match stmt {
                Stmt::If {
                    then, otherwise, ..
                } => {
                    stmts(then, out);
                    stmts(otherwise, out);
                }
                Stmt::Loop { body, step, .. } => {
                    stmts(body, out);
                    stmts(step, out);
                }
                Stmt::Block(body) => stmts(body, out),
                _ => {}
            }
        }
    }
    for f in &module.functions {
        stmts(&f.body, out);
        perasc_ir::each_expr(&f.body, &mut |e| {
            use perasc_ir::ExprKind;
            let key = match &e.kind {
                ExprKind::Binary(op, ..) => format!("expr Binary {op:?}"),
                ExprKind::Unary(op, _) => format!("expr Unary {op:?}"),
                ExprKind::Math(op, _) => format!("expr Math {op:?}"),
                ExprKind::Buf(op, _) => format!("expr Buf {}", shape(&format!("{op:?}"))),
                ExprKind::Env(op, _) => format!("expr Env {}", name(&format!("{op:?}"))),
                other => format!("expr {}", name(&format!("{other:?}"))),
            };
            *out.entry(key).or_default() += 1;
        });
    }
}

/// Decision 0055's measure of the generator's reach: the kinds of IR the
/// programs of `PERAS_DIFFERENTIAL_SEEDS` seeds hold, as written and
/// optimized, against those every module of the repository holds; written
/// as JSON to `PERAS_REACH_OUT`. Run on demand, not by the suite.
#[test]
#[ignore = "a measure, run on demand: decision 0055"]
fn generator_reach() {
    let seeds = std::env::var("PERAS_DIFFERENTIAL_SEEDS")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(2000_u64);
    let mut generated = std::collections::BTreeMap::new();
    for seed in 0..seeds {
        let source = program(seed);
        let written = perasc_driver::compile_ir(&source)
            .unwrap_or_else(|e| unreachable!("seed {seed}: {e:?}"));
        let mut optimized = written.clone();
        perasc_ir::optimize(&mut optimized);
        kinds(&written, &mut generated);
        kinds(&optimized, &mut generated);
    }
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    let listed = std::process::Command::new("git")
        .args(["ls-files", "bench/**/*.peras", "examples/**/*.peras"])
        .current_dir(&root)
        .output()
        .unwrap_or_else(|e| unreachable!("{e}"));
    let mut repository = std::collections::BTreeMap::new();
    let mut modules = 0_u64;
    for file in String::from_utf8_lossy(&listed.stdout).lines() {
        let path = root.join(file);
        let Ok(source) = std::fs::read_to_string(&path) else {
            continue;
        };
        if let Ok((written, _)) = perasc_driver::compile_graph_ir(&path, &source, true) {
            modules += 1;
            let mut optimized = written.clone();
            perasc_ir::optimize(&mut optimized);
            kinds(&written, &mut repository);
            kinds(&optimized, &mut repository);
        }
    }
    let missed: Vec<&String> = repository
        .keys()
        .filter(|k| !generated.contains_key(*k))
        .collect();
    let only_generated: Vec<&String> = generated
        .keys()
        .filter(|k| !repository.contains_key(*k))
        .collect();
    let quote = |items: &[&String]| {
        items
            .iter()
            .map(|k| format!("\"{k}\""))
            .collect::<Vec<_>>()
            .join(", ")
    };
    let counts = |m: &std::collections::BTreeMap<String, u64>| {
        m.iter()
            .map(|(k, v)| format!("\"{k}\": {v}"))
            .collect::<Vec<_>>()
            .join(", ")
    };
    let json = format!(
        "{{\"seeds\": {seeds}, \"modules\": {modules}, \"kinds_in_repository\": {}, \"kinds_generated\": {}, \"repository_kinds_reached\": {}, \"missed\": [{}], \"only_generated\": [{}], \"generated\": {{{}}}, \"repository\": {{{}}}}}\n",
        repository.len(),
        generated.len(),
        repository.len() - missed.len(),
        quote(&missed),
        quote(&only_generated),
        counts(&generated),
        counts(&repository),
    );
    if let Ok(out) = std::env::var("PERAS_REACH_OUT") {
        std::fs::write(out, json).unwrap_or_else(|e| unreachable!("{e}"));
    }
}
