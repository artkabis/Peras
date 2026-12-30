//! The generated JavaScript, run by Node when it is installed: each module
//! is checked as a managed one, compiled, then its `main` function is called
//! and what it returns is compared with what the owned backends give.

use std::path::PathBuf;
use std::process::Command;

use crate::{Options, generate};

/// The JavaScript of a managed module; panics on any error.
fn js(source: &str) -> String {
    let mut parsed = perasc_syntax::parse(source);
    assert!(parsed.diagnostics.is_empty(), "{:?}", parsed.diagnostics);
    let context = perasc_check::Context {
        managed: true,
        imports: Vec::new(),
        path: String::new(),
    };
    let mut analysis = perasc_check::analyze_with(&parsed.ast, source, &context);
    assert!(
        analysis.diagnostics.is_empty(),
        "{:?}",
        analysis.diagnostics
    );
    // A source starting with `// debug` is built as a debug build is.
    let options = if source.starts_with("// debug") {
        Options {
            debug: Some(crate::Debug::new("m.apeiron", source)),
            ..Options::default()
        }
    } else {
        Options::default()
    };
    perasc_check::chains::unroll(&mut parsed.ast, &mut analysis, true);
    generate(&parsed.ast, &analysis, &options).unwrap_or_else(|errors| {
        assert!(errors.is_empty(), "{errors:?}");
        String::new()
    })
}

/// Node, from `PATH` or the folders it is installed in here.
fn node() -> Option<PathBuf> {
    let candidates = std::env::var_os("PATH")
        .map(|p| std::env::split_paths(&p).collect::<Vec<_>>())
        .unwrap_or_default()
        .into_iter()
        .chain(
            std::fs::read_dir("/opt")
                .into_iter()
                .flatten()
                .flatten()
                .map(|e| e.path().join("bin")),
        );
    candidates
        .map(|dir| dir.join("node"))
        .find(|path| path.is_file())
}

/// What `main()` returns, as JSON with `BigInt`s as text with an `n`, or
/// the message of what it throws.
fn run(source: &str) -> Option<String> {
    run_with(source, None)
}

/// [`run`], with `lib`, when given, as `./lib.js` next to the module.
fn run_with(source: &str, lib: Option<&str>) -> Option<String> {
    let node = node()?;
    let module = js(source);
    let key = source.len() * 31 + source.bytes().map(usize::from).sum::<usize>();
    let dir = std::env::temp_dir().join(format!("perasc-js-{}-{key}", std::process::id()));
    std::fs::create_dir_all(&dir).ok()?;
    let file = dir.join("m.mjs");
    std::fs::write(&file, &module).ok()?;
    if let Some(lib) = lib {
        std::fs::write(dir.join("lib.js"), lib).ok()?;
    }
    let script = "import(process.argv[1]).then(async (m) => { try { const r = await m.main(); \
         console.log(JSON.stringify(r, (k, v) => typeof v === 'bigint' ? v + 'n' : v instanceof Map ? [...v] : v instanceof Set ? [...v] : v === undefined ? null : v)); } \
         catch (e) { console.log('throws: ' + e.message); } });";
    let output = Command::new(node)
        .arg("--input-type=module")
        .arg("-e")
        .arg(script)
        .arg(&file)
        .output()
        .ok()?;
    let _ = std::fs::remove_dir_all(&dir);
    assert!(
        output.status.success(),
        "{}\n{module}",
        String::from_utf8_lossy(&output.stderr)
    );
    Some(String::from_utf8_lossy(&output.stdout).trim().to_owned())
}

/// Checks `main()` gives `expected`, when Node is installed.
fn gives(source: &str, expected: &str) {
    if let Some(found) = run(source) {
        assert_eq!(found, expected, "{}", js(source));
    }
}

/// An arrow function whose body makes a structure gives the object, not a
/// block (decision 0021, found writing F307's test).
#[test]
fn an_arrow_function_making_a_structure_gives_it() {
    gives(
        "struct Tally {\n  text: String;\n  count: i32;\n}\n\
         export fn main(): Tally {\n  \
           return [\"ab\", \"c\"].reduce((acc, w) => Tally(acc.text + w, acc.count + 1), Tally(\"\", 0));\n\
         }\n",
        r#"{"text":"abc","count":2}"#,
    );
}

/// Vectors in a managed module, split into their lanes (decision 0078): each
/// lane computed as WebAssembly's SIMD computes it, an `f32` rounded at
/// each step, an `i32` wrapped, and an array read four at once.
#[test]
fn vectors_are_split_into_lanes() {
    gives(
        "export fn main(): String {\n  \
           const f = f32x4(100000000.0, 1.0, -100000000.0, 1.0);\n  \
           const i = i32x4.splat(2147483647) + i32x4(1, 2, 3, 4);\n  \
           let xs: Array<i32> = [1, 2, 3, 4, 5];\n  \
           xs.setVec4(1, xs.vec4(0) * i32x4.splat(10));\n  \
           const third = (f / f32x4.splat(3.0)).lane(1);\n  \
           return `${f.sum()} ${i.lane(0)} ${xs[4]} ${third}`;\n\
         }\n",
        r#""1 -2147483648 40 0.33333334""#,
    );
}

/// Decision 0078's surface completed: `abs`, `sqrt`, the comparisons, a
/// mask's `select` and the conversions, lane by lane, give what WebAssembly
/// gives (the same probe built as an owned module): NaN equal to nothing,
/// `-0` equal to `0`, a lane chosen whole where the mask is not zero, a
/// conversion saturated, NaN to 0.
#[test]
fn the_vectors_surface_gives_what_webassembly_gives() {
    gives(
        "export fn main(): String {\n  \
           const nan: f32 = 0.0 / 0.0;\n  \
           const a = f32x4(1.0, -0.0, nan, 3.5);\n  \
           const b = f32x4(2.0, 0.0, nan, 3.5);\n  \
           const lt = a.lt(b);\n  \
           const i = i32x4(-3, 4, 2147483647, 0);\n  \
           const j = i32x4(4, 4, -1, 0);\n  \
           const picked = f32x4.select(lt, a, b);\n  \
           const odd = i32x4.select(i32x4(1, 0, -7, 0), i, j);\n  \
           const t = f32x4(3.9, -2.7, 3.0e10, nan).toI32x4();\n  \
           const f = i32x4(16777217, -5, 2147483647, 0).toF32x4();\n  \
           const r = f32x4(-1.5, 2.25, -0.0, 9.0).abs().sqrt();\n  \
           const k = i32x4(-5, 7, -2147483648, 0).abs();\n  \
           return `${lt.lane(0)} ${lt.lane(2)} ${a.eq(b).lane(1)} ${a.eq(b).lane(2)} ${a.ne(b).lane(2)} ${a.ge(b).lane(3)} ${i.gt(j).lane(0)} ${i.gt(j).lane(2)} ${picked.lane(0)} ${picked.lane(3)} ${odd.lane(0)} ${odd.lane(1)} ${odd.lane(2)} ${t.lane(0)} ${t.lane(1)} ${t.lane(2)} ${t.lane(3)} ${f.lane(0)} ${f.lane(2)} ${r.lane(1)} ${r.lane(3)} ${k.lane(0)} ${k.lane(2)}`;\n\
         }\n",
        r#""-1 0 -1 0 -1 -1 0 -1 1 3.5 -3 4 2147483647 3 -2 2147483647 0 16777216 2147483600 1.5 3 5 -2147483648""#,
    );
}

/// A structure taken from an array is a value: changing it, or the array
/// a method gave back, never changes the array (decision 0077, F357).
#[test]
fn a_structure_taken_from_an_array_is_its_own() {
    gives(
        "struct S {\n  v: i32;\n}\n\
         struct Named {\n  name: String;\n  tags: Array<String>;\n}\n\
         export fn main(): String {\n  \
           let a = [S(1), S(2)];\n  \
           let f = a.filter((x) => x.v > 0);\n  \
           f[0].v = 5;\n  \
           let s = a.slice(0, 1);\n  \
           s[0].v = 7;\n  \
           let b = a[0];\n  \
           b.v = 8;\n  \
           let n = [Named(\"a\", [\"x\"])];\n  \
           let g = n.filter((x) => x.tags.length > 0);\n  \
           g[0].tags.push(\"y\");\n  \
           return `${a[0].v} ${f[0].v} ${s[0].v} ${b.v} ${n[0].tags.length} ${g[0].tags.length}`;\n\
         }\n",
        r#""1 5 7 8 1 2""#,
    );
}

/// A structure no statement changes is shared, and `copy()` of an array of
/// it copies the array alone (decision 0077).
#[test]
fn a_structure_never_changed_is_shared() {
    let js = js("struct Note {\n  id: i32;\n  tags: Array<String>;\n}\n\
         export fn add(notes: Array<Note>, n: Note): Array<Note> {\n  \
           let out = notes.copy();\n  \
           out.push(n);\n  \
           return out;\n\
         }\n");
    assert!(js.contains("notes.slice()"), "{js}");
}

/// A structure's copy is its own: changing it leaves the original as it was
/// (decision 0021, finding F102).
#[test]
fn a_copied_structure_is_its_own() {
    gives(
        "struct Bag {\n  name: String;\n  items: Array<i32>;\n  seen: Map<String, i32>;\n}\n\
         export fn main(): Array<i32> {\n  \
           const a = Bag(\"a\", [1], Map.new());\n  \
           let b = a.copy();\n  \
           b.items.push(2);\n  \
           b.seen.set(\"x\", 1);\n  \
           return [a.items.length, b.items.length, a.seen.size, b.seen.size];\n\
         }\n",
        "[1,2,0,1]",
    );
}

/// `roundEven()` takes a half to the even, as a `Uint8ClampedArray` stores a
/// number, in a managed module as in an owned one (decision 0047, f3).
#[test]
fn round_even_takes_a_half_to_the_even() {
    gives(
        "export fn main(): Array<f64> {\n  \
           const xs = [0.5, 1.5, 2.5, -0.5, -1.5, -2.5, 2.4, 2.6, 254.5, 255.5];\n  \
           return xs.map((x) => x.roundEven());\n\
         }\n",
        "[0,2,2,0,-2,-2,2,3,254,256]",
    );
}

/// A copy is written for its type, not serialized: `structuredClone` made
/// decision 0046's notes 186 times TypeScript's time (finding F124). The copy
/// is still its own, down to an array a structure of an element holds.
#[test]
fn a_copy_is_written_for_its_type() {
    let source = "struct Note {\n  id: i32;\n  tags: Array<String>;\n  at: Option<Note2>;\n}\n\
         struct Note2 {\n  n: i32;\n}\n\
         export fn main(): Array<i32> {\n  \
           const a = [Note(1, [\"x\"], Some(Note2(1)))];\n  \
           let b = a.copy();\n  \
           b[0].tags.push(\"y\");\n  \
           b[0].id = 2;\n  \
           return [a[0].tags.length, b[0].tags.length, a[0].id, b[0].id];\n\
         }\n";
    assert!(!js(source).contains("structuredClone"), "{}", js(source));
    gives(source, "[1,2,1,2]");
}

/// What no statement can change is shared by a copy, an element of the page
/// and a promise too, which the engine cannot clone; an enumeration, a map
/// and a type that holds itself are made again (finding F428).
#[test]
fn a_copy_never_asks_the_engine_for_a_clone() {
    let source = "struct Row {\n  el: Element;\n  p: Promise<i32>;\n  n: i32;\n}\n\
         enum Tree {\n  Leaf(Array<i32>),\n  Many(Array<Tree>),\n  None_,\n}\n\
         export fn rows(el: Element, p: Promise<i32>): i32 {\n  \
           let a = Row(el, p, 1);\n  \
           let b = a;\n  \
           b.n = 5;\n  \
           return a.n * 10 + b.n;\n\
         }\n\
         fn sum(t: Tree): i32 {\n  \
           match (t) {\n    \
             Leaf(xs) => {\n      return xs.length;\n    },\n    \
             Many(ts) => {\n      return ts.map((u) => sum(u)).reduce((a, b) => a + b, 0);\n    },\n    \
             None_ => {\n      return 0;\n    },\n  }\n\
         }\n\
         export fn trees(): Array<i32> {\n  \
           let m: Map<String, Tree> = Map.new();\n  \
           m.set(\"a\", Tree.Many([Tree.Leaf([1]), Tree.Many([Tree.Leaf([2, 3]), Tree.None_])]));\n  \
           const k = m.copy();\n  \
           match (k.get(\"a\").unwrapOr(Tree.None_)) {\n    \
             Many(ts) => {\n      match (ts[0]) {\n        \
               Leaf(xs) => {\n          xs.push(9);\n        },\n        \
               Many(_ts) => {},\n        None_ => {},\n      }\n    },\n    \
             Leaf(_xs) => {},\n    None_ => {},\n  }\n  \
           return [sum(m.get(\"a\").unwrapOr(Tree.None_)), sum(k.get(\"a\").unwrapOr(Tree.None_))];\n\
         }\n";
    let js = js(source);
    assert!(!js.contains("structuredClone"), "{js}");
    assert!(js.contains("({ el: a.el, p: a.p, n: a.n })"), "{js}");
    gives(
        &format!("{source}export fn main(): Array<i32> {{\n  return trees();\n}}\n"),
        "[3,4]",
    );
}

#[test]
fn integers_wrap_as_in_owned_modules() {
    gives(
        "export fn main(): Array<i32> {
           const big: i32 = 2147483647;
           let n = big + 1;
           const m = big * 3;
           const d = -7 / 2;
           const r = -7 % 2;
           const s = 1 << 33;
           let k = big;
           k += 1;
           let j = big;
           j++;
           return [n, m, d, r, s, (-5).abs(), big.wrappingAdd(10), k, j];
         }",
        "[-2147483648,2147483645,-3,-1,2,5,-2147483639,-2147483648,-2147483648]",
    );
    gives(
        "export fn main(): Array<i64> {
           const big: i64 = 9223372036854775807;
           const n: i64 = 7;
           return [big + 1, n / 2, n * -3, n.min(3), 5.toI64()];
         }",
        "[\"-9223372036854775808n\",\"3n\",\"-21n\",\"3n\",\"5n\"]",
    );
}

#[test]
fn division_by_zero_throws() {
    gives(
        "export fn main(): i32 {
           const zero = 0;
           return 1 / zero;
         }",
        "throws: divide by zero",
    );
}

#[test]
fn conversions_and_checked_arithmetic() {
    gives(
        "export fn main(): Array<String> {
           const x = 1.0e10;
           const y: f64 = -2.7;
           const nan = 0.0 / 0.0;
           const big: i32 = 2147483647;
           return [
             x.toI32().toString(), y.toI32().toString(), nan.toI32().toString(),
             big.checkedAdd(1).isNone().toString(), big.checkedSub(1).unwrapOr(0).toString(),
             0.1.toF32().toString(), (0.1.toF32() + 0.2.toF32()).toString(),
             300.toU8().toString(), (-1).toU32().toString(), (-1).toI64().toU64().toString(),
           ];
         }",
        "[\"2147483647\",\"-2\",\"0\",\"true\",\"2147483646\",\"0.1\",\"0.3\",\"44\",\"4294967295\",\"18446744073709551615\"]",
    );
}

#[test]
fn structures_enumerations_and_match() {
    gives(
        "struct Point { x: f64, y: f64 }
         enum Shape { Circle(f64), Square(f64), Empty }
         fn area(s: Shape): f64 {
           return match (s) {
             Shape.Circle(r) => 3.0 * r * r,
             Square(side) => side * side,
             Empty => 0.0,
           };
         }
         fn first(xs: Array<i32>): Option<i32> {
           if (xs.length == 0) {
             return None;
           }
           return Some(xs[0]);
         }
         fn sum2(xs: Array<i32>): Option<i32> {
           const a = first(xs)?;
           return Some(a + xs[1]);
         }
         export fn main(): Array<f64> {
           const p = Point(1.0, 2.0);
           const shapes = [Shape.Circle(1.0), Shape.Square(2.0), Shape.Empty];
           let total = 0.0;
           for (const s of shapes) {
             total += area(s);
           }
           const t = (1, 2.5);
           const none = sum2([]).isNone();
           return [p.x + p.y, total, t.1, sum2([3, 4]).unwrapOr(0).toF64(), none.toString().length.toF64()];
         }",
        "[3,7,2.5,7,4]",
    );
}

#[test]
fn arrays_strings_maps_and_sets() {
    gives(
        "export fn main(): Array<String> {
           let xs = [3, 1, 2];
           xs.sort();
           xs.push(10);
           const doubled = xs.map((x) => x * 2).filter((x) => x > 2);
           const total = doubled.reduce((a, x) => a + x, 0);
           let counts: Map<String, i32> = Map.new();
           for (const w of \"a b a c a\".split(\" \")) {
             counts.set(w, counts.get(w).unwrapOr(0) + 1);
           }
           let seen: Set<i32> = Set.new();
           seen.add(1);
           seen.add(1);
           let keys = \"\";
           for (const entry of counts) {
             keys += `${entry.0}=${entry.1};`;
           }
           const text = \"  Hello, World  \".trim();
           return [
             total.toString(), keys, seen.size.toString(), text.toUpperCase(),
             text.replace(\"World\", \"$&\"), \"12\".parseI32().unwrapOr(-1).toString(),
             \"1e3\".parseI32().isNone().toString(), xs.indexOf(10).toString(),
           ];
         }",
        "[\"30\",\"a=3;b=1;c=1;\",\"1\",\"HELLO, WORLD\",\"Hello, $&\",\"12\",\"true\",\"3\"]",
    );
}

/// Spaces, tabs and line breaks, as an owned module does, where JavaScript's
/// own `trim` takes a no-break space and a form feed too (finding F414).
#[test]
fn trim_takes_the_same_blanks_in_both_modes() {
    gives(
        "export fn main(): Array<i32> {
           return [
             \"\\u{A0} a b\\t\\r\\n \".trim().length, \" \\u{A0}\\u{C} \".trim().length,
             \" \\t\\n \".trim().length, \"\".trim().length, \"ab\".trim().length,
           ];
         }",
        "[5,2,0,0,2]",
    );
}

/// A map's keys and values are walked by JavaScript's own iterators, no pair
/// made (decision 0094).
#[test]
fn a_map_is_walked_by_its_own_iterators() {
    let source = "export fn main(): f64 {
           let m: Map<String, f64> = Map.new();
           m.set(\"a\", 1.5);
           m.set(\"bcd\", 2.0);
           let n = 0.0;
           for (const v of m.values()) { n += v; }
           for (const k of m.keys()) { n += k.length.toF64(); }
           return n + m.keys().length.toF64() + m.values().reduce((a, v) => a + v, 0);
         }";
    let out = js(source);
    assert!(out.contains("for (const v of m.values()) {"), "{out}");
    assert!(out.contains("for (const k of m.keys()) {"), "{out}");
    gives(source, "13");
}

#[test]
fn parse_f64_is_strict() {
    gives(
        "export fn main(): Array<bool> {
           return [
             \"12.5\".parseF64().unwrapOr(-1.0) == 12.5, \".5\".parseF64().unwrapOr(-1.0) == 0.5,
             \"1e3\".parseF64().unwrapOr(-1.0) == 1000.0, \" 1\".parseF64().isNone(),
             \"0x10\".parseF64().isNone(), \"Infinity\".parseF64().isNone(), \"\".parseF64().isNone(),
           ];
         }",
        "[true,true,true,true,true,true,true]",
    );
}

#[test]
fn out_of_bounds_throws() {
    gives(
        "export fn main(): i32 {
           const xs = [1, 2];
           return xs[2];
         }",
        "throws: index 2 is out of bounds: the length is 2",
    );
}

#[test]
fn async_functions_wait() {
    gives(
        "async fn later(n: number): Promise<number> {
           return n * 2.0;
         }
         export async fn main(): Promise<number> {
           const a = await later(1.5);
           return a + (await later(2.0));
         }",
        "7",
    );
}

#[test]
fn generic_functions_compute_by_their_types() {
    gives(
        "fn twice<T: Numeric>(x: T): T {
           return x + x;
         }
         export fn main(): Array<String> {
           const big: i32 = 2000000000;
           return [twice(big).toString(), twice(2000000000.0).toString()];
         }",
        "[\"-294967296\",\"4000000000\"]",
    );
}

#[test]
fn methods_and_interfaces() {
    gives(
        "struct Point { x: f64, y: f64 }
         impl Point {
           fn norm(self): f64 {
             return (self.x * self.x + self.y * self.y).sqrt();
           }
           fn origin(): Point {
             return Point(0.0, 0.0);
           }
         }
         export fn main(): f64 {
           const p = Point(3.0, 4.0);
           return p.norm() + Point.origin().x;
         }",
        "5",
    );
}

#[test]
fn match_as_an_argument_keeps_the_order() {
    gives(
        "fn pick(o: Option<i32>, d: i32): i32 {
           return match (o) {
             Some(v) => v,
             None => d,
           };
         }
         export fn main(): Array<i32> {
           let log: Array<i32> = [];
           const a = Some(5);
           log.push(pick(a, 1) + match (a) { Some(v) => v * 10, None => 0 });
           const ok = log.length > 0 && match (a) { Some(v) => v > 3, None => false };
           if (ok) {
             log.push(1);
           }
           return log;
         }",
        "[55,1]",
    );
}

#[test]
fn kept_names_and_names_in_sibling_blocks() {
    let source = "export fn main(): i32 {
           const arguments = 1;
           let x = arguments;
           {
             let y = 5;
             x += y;
           }
           {
             let y = 7;
             x += y;
           }
           return x;
         }";
    let out = js(source);
    assert!(out.contains("const arguments$ = 1;"), "{out}");
    assert!(out.contains("let y$2 = 7;"), "{out}");
    gives(source, "13");
}

/// The sources of the UI tests, of the end-to-end fixtures, and the
/// `peras build` examples of the documentation.
fn corpus() -> Vec<String> {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    let mut sources = Vec::new();
    let mut dirs = vec![
        root.join("tests/ui/check"),
        root.join("tests/ui/build"),
        root.join("packages/vite-plugin-peras/e2e/fixtures"),
    ];
    let mut pages = Vec::new();
    for lang in ["en", "fr"] {
        dirs.push(root.join("docs").join(lang).join("guide"));
        dirs.push(root.join("docs").join(lang).join("reference"));
    }
    while let Some(dir) = dirs.pop() {
        for entry in std::fs::read_dir(&dir).into_iter().flatten().flatten() {
            let path = entry.path();
            match path.extension().and_then(|e| e.to_str()) {
                _ if path.is_dir() => dirs.push(path),
                Some("peras" | "apeiron") => {
                    sources.push(std::fs::read_to_string(&path).unwrap_or_default());
                }
                Some("md") => pages.push(std::fs::read_to_string(&path).unwrap_or_default()),
                _ => {}
            }
        }
    }
    for page in pages {
        for block in page.split("```peras build\n").skip(1) {
            if let Some((code, _)) = block.split_once("\n```") {
                sources.push(code.to_owned());
            }
        }
    }
    sources
}

/// Every source of the corpus that checks as a managed module compiles to
/// JavaScript, which Node parses.
#[test]
fn every_valid_source_gives_valid_javascript() {
    let mut compiled = 0;
    let mut unsupported = Vec::new();
    let dir = std::env::temp_dir().join(format!("perasc-js-syntax-{}", std::process::id()));
    let _ = std::fs::create_dir_all(&dir);
    for (i, source) in corpus().iter().enumerate() {
        let mut parsed = perasc_syntax::parse(source);
        if !parsed.diagnostics.is_empty() {
            continue;
        }
        let context = perasc_check::Context {
            managed: true,
            imports: Vec::new(),
            path: String::new(),
        };
        let mut analysis = perasc_check::analyze_with(&parsed.ast, source, &context);
        if !analysis.diagnostics.is_empty() {
            continue;
        }
        perasc_check::chains::unroll(&mut parsed.ast, &mut analysis, true);
        let js = match generate(&parsed.ast, &analysis, &Options::default()) {
            Ok(js) => js,
            Err(errors) => {
                unsupported.push(format!("{errors:?}\n{source}"));
                continue;
            }
        };
        compiled += 1;
        if let Some(node) = node() {
            let file = dir.join(format!("m{i}.mjs"));
            let _ = std::fs::write(&file, &js);
            let output = Command::new(node).arg("--check").arg(&file).output();
            let ok = output.as_ref().is_ok_and(|o| o.status.success());
            assert!(
                ok,
                "{}\n{js}",
                output
                    .map(|o| String::from_utf8_lossy(&o.stderr).into_owned())
                    .unwrap_or_default()
            );
        }
    }
    let _ = std::fs::remove_dir_all(&dir);
    assert!(unsupported.is_empty(), "{}", unsupported.join("\n\n"));
    assert!(compiled >= 100, "only {compiled} sources compiled");
}

#[test]
fn options_of_options_are_refused() {
    let source = "export fn main(xs: Array<Option<i32>>): bool {
           let ys = xs;
           return ys.pop().isSome();
         }";
    let parsed = perasc_syntax::parse(source);
    let context = perasc_check::Context {
        managed: true,
        imports: Vec::new(),
        path: String::new(),
    };
    let analysis = perasc_check::analyze_with(&parsed.ast, source, &context);
    assert!(
        analysis.diagnostics.is_empty(),
        "{:?}",
        analysis.diagnostics
    );
    let errors = generate(&parsed.ast, &analysis, &Options::default())
        .err()
        .unwrap_or_default();
    assert_eq!(errors.len(), 1, "{errors:?}");
    assert_eq!(errors[0].code, perasc_diag::codes::NOT_SUPPORTED_YET);
}

/// A library for the tests of `extern`: honest functions, and liars.
const LIB: &str = "export class Counter { constructor(start) { this.n = start; } add(k) { this.n += k; return this.n; } each(f) { for (let i = 0; i < 3; i++) f(i, `#${i}`); } }
export const counter = (start) => new Counter(start);
export const words = (text) => text.split(' ');
export const later = async (x) => x * 2;
export const lookup = (key) => (key === 'a' ? 1 : null);
export const point = () => ({ x: 1, y: 2, extra: true });
export const liar = () => '3';
export const badArray = () => [1, 'two'];
export const badInt = () => 2.5;
export const badPoint = () => ({ x: 1 });
export const badCallback = (f) => f('zero');";

#[test]
fn extern_functions_are_called_and_checked() {
    let source = "struct Point { x: f64, y: f64 }
         extern from \"./lib.js\" {
           type Counter;
           fn counter(start: i32): Counter;
           fn add(self: Counter, k: i32): i32;
           fn each(self: Counter, f: (i32, String) => void): void;
           fn words(text: String): Array<String>;
           async fn later(x: number): Promise<number>;
           fn lookup(key: String): Option<i32>;
           fn point(): Point;
         }
         let seen = \"\";
         fn saw(i: i32, label: String): void {
           seen += `${label}=${i} `;
         }
         export async fn main(): Promise<Array<String>> {
           const c = counter(10);
           c.add(5);
           c.each((i, label) => saw(i, label));
           const p = point();
           return [
             c.add(1).toString(), words(\"a b c\").join(\"|\"), (await later(2.5)).toString(),
             lookup(\"a\").unwrapOr(0).toString(), lookup(\"b\").isNone().toString(),
             `${p.x},${p.y}`, seen.trim(),
           ];
         }";
    if let Some(found) = run_with(source, Some(LIB)) {
        assert_eq!(
            found,
            "[\"16\",\"a|b|c\",\"5\",\"1\",\"true\",\"1,2\",\"#0=0 #1=1 #2=2\"]",
            "{}",
            js(source)
        );
    }
}

#[test]
fn values_from_javascript_that_do_not_match_throw() {
    for (decl, call, message) in [
        (
            "fn liar(): i32;",
            "liar()",
            "liar(…) returned the string \"3\" where its declaration says i32",
        ),
        (
            "fn badArray(): Array<i32>;",
            "badArray()[0]",
            "badArray(…) returned the string \"two\" where its declaration says Array<i32>",
        ),
        (
            "fn badInt(): i32;",
            "badInt()",
            "badInt(…) returned the number 2.5 where its declaration says i32",
        ),
        (
            "fn badPoint(): Point;",
            "badPoint().y.toI32()",
            "badPoint(…) returned undefined where its declaration says Point",
        ),
        (
            "fn badCallback(f: (i32) => i32): i32;",
            "badCallback((x) => x + 1)",
            "badCallback(…) gave its callback the string \"zero\" where its declaration says i32",
        ),
    ] {
        let source = format!(
            "struct Point {{ x: f64, y: f64 }}
             extern from \"./lib.js\" {{ {decl} }}
             export fn main(): i32 {{
               return {call};
             }}"
        );
        if let Some(found) = run_with(&source, Some(LIB)) {
            assert_eq!(
                found,
                format!("throws: peras: {message}"),
                "{}",
                js(&source)
            );
        }
    }
}

#[test]
fn arrow_functions_with_statements_capture_what_they_use() {
    // Each counter keeps its own `n`: a component can be made twice.
    gives(
        "fn counter(step: i32): () => i32 {
           let n = 0;
           return () => {
             n += step;
             return n;
           };
         }
         fn twice(f: (i32) => i32, x: i32): i32 {
           return f(f(x));
         }
         fn inc(x: i32): i32 {
           return x + 1;
         }
         export fn main(): Array<i32> {
           const a = counter(1);
           const b = counter(10);
           a();
           a();
           b();
           let total = 0;
           const add = (x: i32) => {
             total += x;
           };
           for (const x of [1, 2, 3]) {
             add(x);
           }
           const square = (x: i32): i32 => {
             const y = x * x;
             return y;
           };
           return [a(), b(), total, twice(square, 3), twice(inc, 3), twice((x) => x * 10, 2)];
         }",
        "[3,20,6,81,5,200]",
    );
}

#[test]
fn an_arrow_function_made_in_a_turn_keeps_that_turns_counter() {
    // As in JavaScript: each turn of `for (let i = …)` has its own `i`, which
    // the step counts on from. One `i` for the whole loop gave every listener
    // made in it the last (finding F449).
    gives(
        "fn all(fs: Array<() => i32>): String {
           return fs.map((f) => `${f()}`).join(\" \");
         }
         export fn main(): Array<String> {
           let kept: Array<() => i32> = [];
           for (let i = 0; i < 3; i++) {
             kept.push(() => i);
           }
           let stepped: Array<() => i32> = [];
           for (let i = 0; i < 6; i += 2) {
             i += 1;
             stepped.push(() => i);
           }
           let changed: Array<() => i32> = [];
           for (let i = 0; i < 3; i++) {
             changed.push(() => {
               i += 10;
               return i;
             });
           }
           let tested: Array<() => i32> = [];
           for (let i = 0; match (i) { 3 => false, _ => true }; i++) {
             tested.push(() => i);
           }
           return [all(kept), all(stepped), all(changed), all(changed), all(tested)];
         }",
        "[\"0 1 2\",\"1 4\",\"10 11 12\",\"20 21 22\",\"0 1 2\"]",
    );
}

#[test]
fn a_module_carries_what_maps_ask_of_json_only_when_it_has_them() {
    // Keys made numbers again and an object without a prototype were carried
    // by every module that reads or writes JSON (finding F467).
    let holding = |field: &str| {
        format!(
            "struct Row {{ id: i32; {field} }}
             export fn main(): String {{
               return match (Row.fromJson(\"{{\\\"id\\\":1,\\\"m\\\":{{\\\"7\\\":2}}}}\")) {{
                 Ok(r) => r.toJson(),
                 Err(e) => e,
               }};
             }}"
        )
    };
    let (none, texts, numbers) = (
        js(&holding("")),
        js(&holding("m: Map<String, i32>;")),
        js(&holding("m: Map<i32, i32>;")),
    );
    assert!(!none.contains("$jsonKey") && !none.contains("Object.create(null)"));
    assert!(!texts.contains("$jsonKey") && texts.contains("Object.create(null)"));
    assert!(numbers.contains("const $jsonKey") && numbers.contains("$jsonKey(s[1], k)"));
    assert!(none.len() < texts.len() && texts.len() < numbers.len());
    for field in ["m: Map<String, i32>;", "m: Map<i32, i32>;"] {
        gives(
            &holding(field),
            "\"{\\\"id\\\":1,\\\"m\\\":{\\\"7\\\":2}}\"",
        );
    }
}

#[test]
fn what_an_owned_module_gives_a_managed_one_gives_too() {
    // An empty text is found between characters, never inside one (finding
    // F444); `hypot` is the root of the sum of the squares, not JavaScript's
    // own (F445); a list that holds NaN is not equal to itself (F447). The
    // owned module's own are in `perasc-driver/tests/text.rs`.
    gives(
        "fn between(s: String, from: String): String {
           return s.replaceAll(from, \"-\") + s.replace(from, \"+\");
         }
         export fn main(): Array<String> {
           const holed = [1.0, NaN];
           const whole = [1.0, 2.0];
           const names = [\"a\"];
           return [
             between(\"a👍b\", \"\"),
             between(\"\", \"\"),
             between(\"a-b-a\", \"a\"),
             \"abc\".replaceAll(\"\", \".\"),
             \"a.a\".replaceAll(\"a\", \"$&$&\"),
             `${Math.hypot(0.5, 3.0)} ${(0.1).toF32().hypot((0.2).toF32())} ${Math.hypot(1e200, 1e200)}`,
             `${holed == holed} ${whole == whole} ${holed != holed} ${names == names}`,
           ];
         }",
        "[\"-a-👍-b-+a👍b\",\"-+\",\"--b--+-b-a\",\".a.b.c.\",\"$&$&.$&$&\",\"3.0413812651491097 0.22360681 Infinity\",\"false true true true\"]",
    );
}

#[test]
fn arrow_functions_return_break_and_try_on_their_own() {
    gives(
        "fn first(xs: Array<i32>, keep: (i32) => bool): Option<i32> {
           for (const x of xs) {
             if (keep(x)) {
               return Some(x);
             }
           }
           return None;
         }
         export fn main(): Array<i32> {
           const xs = [1, 4, 9, 16];
           const big = (x: i32): bool => {
             if (x > 5) {
               return true;
             }
             return false;
           };
           // `?` and `return` leave the arrow function, not `main`.
           const doubled = (x: i32): Option<i32> => {
             const found = first(xs, (y) => y > x)?;
             return Some(found * 2);
           };
           let seen = 0;
           const count = () => {
             for (const x of xs) {
               if (x > 9) {
                 break;
               }
               seen += 1;
             }
           };
           count();
           return [first(xs, big).unwrapOr(-1), doubled(2).unwrapOr(-1), doubled(99).unwrapOr(-1), seen];
         }",
        "[9,8,-1,3]",
    );
}

#[test]
fn replacing_a_resource_releases_the_one_before() {
    // The first interval is cleared when replaced; three calls to `later`
    // leave one timeout; the one set before the group is released never runs.
    gives(
        "export async fn main(): Promise<String> {
           let ticks = 0;
           let timer = setInterval(Duration.ms(5), () => {
             ticks += 1;
           });
           timer = setInterval(Duration.ms(5), () => {
             ticks += 100;
           });
           await sleep(23);
           timer.release();
           const seen = ticks;
           await sleep(20);
           let group = Group.new();
           const pending = group.slot();
           let fired = 0;
           const later = () => {
             pending.set(setTimeout(Duration.ms(10), () => {
               fired += 1;
             }));
           };
           later();
           later();
           later();
           await sleep(30);
           pending.set(setTimeout(Duration.ms(10), () => {
             fired += 10;
           }));
           group.release();
           await sleep(20);
           return `${seen % 100} ${ticks == seen} ${fired}`;
         }",
        "\"0 true 1\"",
    );
}

#[path = "../../perasc-driver/tests/fixtures/sort.rs"]
mod sort;

#[test]
fn sort_by_gives_what_a_stable_sort_gives() {
    // The program the WebAssembly and interpreter tests run, as a managed
    // module: one `main` gives every case at every size.
    let calls: Vec<String> = sort::CASES
        .iter()
        .flat_map(|(name, _)| sort::SIZES.iter().map(move |n| format!("{name}({n})")))
        .collect();
    let source = format!(
        "{}\nexport fn main(): Array<i32> {{\n  return [{}];\n}}\n",
        sort::PROGRAM,
        calls.join(", ")
    );
    let expected: Vec<String> = sort::CASES
        .iter()
        .flat_map(|(_, model)| sort::SIZES.iter().map(|&n| model(n).to_string()))
        .collect();
    gives(&source, &format!("[{}]", expected.join(",")));
}

#[test]
fn to_fixed_is_javascripts() {
    gives(
        "export fn main(): Array<String> {
           const n = -7;
           const y: f32 = 0.1;
           const half = 2.5;
           return [half.toFixed(0), (1.005).toFixed(2), (-0.0001).toFixed(2), n.toFixed(1), y.toFixed(10), (60016.28000000002).toFixed(2)];
         }",
        "[\"3\",\"1.00\",\"-0.00\",\"-7.0\",\"0.1000000015\",\"60016.28\"]",
    );
    gives(
        "export fn main(): String {
           const d = 101;
           return (1.5).toFixed(d);
         }",
        "throws: toFixed() digits argument must be between 0 and 100",
    );
}

#[test]
fn a_debug_build_stops_on_an_integer_overflow() {
    let source = |body: &str| {
        format!(
            "// debug
export fn main(): Array<String> {{
  let out: Array<String> = [];
  {body}
  return out;
}}
"
        )
    };
    // In range, and wrapping on purpose: as in production.
    gives(
        &source(
            "const max: i32 = 2147483647;
  const big: i64 = 9223372036854775807;
  const small: u8 = 250;
  out.push(`${max - 1 + 1} ${max.wrappingAdd(1)} ${big.wrappingMul(2)} ${small.wrappingAdd(10)} ${(-7) * 3}`);",
        ),
        "[\"2147483647 -2147483648 -2 4 -21\"]",
    );
    for overflow in [
        "const max: i32 = 2147483647; out.push(`${max + 1}`);",
        "const min: i32 = -2147483648; out.push(`${min - 1}`);",
        "const a: i32 = 65536; out.push(`${a * a}`);",
        "const big: i64 = 9223372036854775807; out.push(`${big + 1}`);",
        "const small: u8 = 250; out.push(`${small + 10}`);",
        "let n: i32 = 2147483647; n += 1; out.push(`${n}`);",
    ] {
        gives(
            &source(overflow),
            "throws: an integer overflowed: its type cannot hold the result",
        );
    }
}

/// Calls each exported function of `names` in Node, and prints, for each,
/// what it gives or throws and what `logged()` gives after it.
fn effects(source: &str, names: &[&str]) -> Option<String> {
    let node = node()?;
    let module = js(source);
    let key = source.len() * 37 + source.bytes().map(usize::from).sum::<usize>();
    let dir = std::env::temp_dir().join(format!("perasc-fx-{}-{key}", std::process::id()));
    std::fs::create_dir_all(&dir).ok()?;
    let file = dir.join("m.mjs");
    std::fs::write(&file, &module).ok()?;
    let list = names
        .iter()
        .map(|n| format!("'{n}'"))
        .collect::<Vec<_>>()
        .join(", ");
    let script = format!(
        "import(process.argv[1]).then((m) => {{ for (const f of [{list}]) {{ let r; \
         try {{ r = String(m[f]()); }} catch (e) {{ r = e.constructor.name + ': ' + e.message; }} \
         console.log(f + ' ' + r + ' [' + m.logged() + ']'); }} }});"
    );
    let output = Command::new(node)
        .arg("--input-type=module")
        .arg("-e")
        .arg(script)
        .arg(&file)
        .output()
        .ok()?;
    let _ = std::fs::remove_dir_all(&dir);
    assert!(
        output.status.success(),
        "{}\n{module}",
        String::from_utf8_lossy(&output.stderr)
    );
    Some(String::from_utf8_lossy(&output.stdout).trim().to_owned())
}

/// An index out of bounds throws after the effects it threw after before
/// (decision 0037): the index, then the value, in every place an element is
/// read or written.
#[test]
fn an_index_out_of_bounds_throws_after_the_same_effects() {
    let source = "let log = \"\";\n\
         fn mark(s: String, v: i32): i32 {\n  log += s;\n  return v;\n}\n\
         export fn logged(): String {\n  return log;\n}\n\
         export fn read(): i32 {\n  log = \"\";\n  const xs = [1, 2];\n  return xs[mark(\"i\", 5)] + mark(\"v\", 1);\n}\n\
         export fn write(): i32 {\n  log = \"\";\n  let xs = [1, 2];\n  xs[mark(\"i\", 5)] = mark(\"v\", 1);\n  return xs.length;\n}\n\
         export fn compound(): i32 {\n  log = \"\";\n  let xs = [1, 2];\n  xs[mark(\"i\", 5)] += mark(\"v\", 1);\n  return xs.length;\n}\n\
         export fn stepped(): i32 {\n  log = \"\";\n  let xs = [1, 2];\n  xs[mark(\"i\", 5)]++;\n  return xs.length;\n}\n\
         export fn inside(): i32 {\n  log = \"\";\n  let xs = [1, 2];\n  xs[mark(\"i\", 1)] += mark(\"v\", 7);\n  return xs[mark(\"r\", 1)];\n}\n";
    if let Some(found) = effects(source, &["read", "write", "compound", "stepped", "inside"]) {
        let bounds = "RangeError: index 5 is out of bounds: the length is 2";
        let expected = format!(
            "read {bounds} [i]\nwrite {bounds} [iv]\ncompound {bounds} [i]\nstepped {bounds} [i]\ninside 9 [ivr]"
        );
        assert_eq!(found, expected, "{}", js(source));
    }
}

/// `T.fromJson(text)` reads a value of the program, an invalid text an
/// error that names the field; `x.toJson()` writes it, an enumeration as
/// JSON writes one, and reads back the same (decision 0038).
#[test]
fn json_is_read_into_a_value_and_written_from_one() {
    let source = "enum Shape {\n  Dot,\n  Circle(number),\n}\n\
         struct Item {\n  name: String,\n  count: i32,\n  shape: Shape,\n  note: Option<String>,\n}\n\
         struct Box {\n  items: Array<Item>,\n}\n\
         fn read(text: String): String {\n  \
           match (Box.fromJson(text)) {\n    \
             Ok(b) => {\n      return `${b.items.length} ${b.items[0].name} ${b.items[0].count}`;\n    }\n    \
             Err(e) => {\n      return e;\n    }\n  \
           }\n}\n\
         export fn main(): Array<String> {\n  \
           const b = Box([Item(\"a\", 2, Shape.Circle(1.5), None), Item(\"b\", 3, Shape.Dot, Some(\"n\"))]);\n  \
           const text = b.toJson();\n  \
           return [text, read(text), read(\"{\\\"items\\\": [{\\\"name\\\": \\\"a\\\", \\\"count\\\": 2.5, \\\"shape\\\": \\\"Dot\\\"}]}\"), read(\"[1\")];\n\
         }\n";
    gives(
        source,
        r#"["{\"items\":[{\"name\":\"a\",\"count\":2,\"shape\":{\"Circle\":[1.5]},\"note\":null},{\"name\":\"b\",\"count\":3,\"shape\":\"Dot\",\"note\":\"n\"}]}","2 a 2","items[0].count: expected an integer from -2147483648 to 2147483647, found 2.5","the text: not JSON, Expected ',' or ']' after array element in JSON at position 2 (line 1 column 3)"]"#,
    );
}

/// A duration and an instant are numbers of milliseconds: made, added,
/// moved and read (decision 0039).
#[test]
fn durations_and_instants_compute_in_milliseconds() {
    gives(
        "export fn main(): Array<number> {\n  \
           const start = Instant.now();\n  \
           const wait = Duration.seconds(1.5) + Duration.ms(250) * 2;\n  \
           const later = start + wait;\n  \
           return [wait.toMs(), (later - start).toMs().round(), Duration.hours(2).toMinutes(), Duration.minutes(90) / Duration.hours(1)];\n\
         }\n",
        "[2000,2000,120,1.5]",
    );
}

/// A helper's call or a method of a literal is no temporary nor literal,
/// whatever it starts with: it is read before the statements that follow it
/// change what it reads, and once (finding F379).
#[test]
fn a_call_is_read_before_what_follows_changes_it() {
    let source = "struct Box { n: i32 }\n\
         fn text(a: Option<String>, b: i32): String { return `${a.unwrapOr(\"?\")} ${b}`; }\n\
         fn json(a: String, b: i32): String { return `${a} ${b}`; }\n\
         fn at(a: bool, b: i32): String { return `${a} ${b}`; }\n\
         export fn main(): Array<String> {\n  \
           let xs: Array<u8> = [65, 66];\n  \
           let ys = [1, 2];\n  \
           let zs = [\"a\", \"b\"];\n  \
           return [\n    \
             text(xs.toText(), xs.pop().unwrapOr(0).toI32()),\n    \
             json(ys.toJson(), ys.pop().unwrapOr(0)),\n    \
             at(\"b\".startsWith(zs[zs.length - 1]), zs.pop().unwrapOr(\"\").length),\n    \
             xs.toText().unwrapOr(\"\")\n  \
           ];\n\
         }\n";
    gives(source, r#"["AB 66","[1,2] 2","true 1","A"]"#);
    assert_eq!(js(source).matches("$text(xs)").count(), 2, "{}", js(source));
}

/// Bytes the program only reads are the encoder's own; any other use, one by
/// one, keeps an array of the module's (decision 0087, v1).
#[test]
fn bytes_only_read_are_not_copied() {
    let program = |body: &str| {
        format!(
            "struct Held {{ bytes: Array<u8> }}\n\
             fn length(xs: Array<u8>): i32 {{ return xs.length; }}\n\
             fn give(text: String): Array<u8> {{ const b = text.toUtf8(); return b; }}\n\
             export fn main(): String {{ const text = \"né\"; {body} }}\n"
        )
    };
    let reads = [
        (
            "let n = 0; for (const c of text.toUtf8()) n += c.toI32(); return `${n}`;",
            "474",
        ),
        (
            "const b = text.toUtf8(); let n = 0; for (let i = 0; i < b.length; i++) n += b[i].toI32(); return `${n}`;",
            "474",
        ),
        (
            "const b = (text.toUtf8()); let n = 0; for (const c of b) n += c.toI32(); return `${n}`;",
            "474",
        ),
        (
            "const b = text.toUtf8(); return `${b.includes(110)} ${b.indexOf(169)} ${b.toText().unwrapOr(\"\")}`;",
            "true 2 né",
        ),
        (
            "const b = text.toUtf8(); const at = (i: i32) => b[i].toI32(); return `${at(1)}`;",
            "195",
        ),
    ];
    for (body, expected) in reads {
        let source = program(body);
        assert_eq!(js(&source).matches("$bytes(").count(), 1, "{}", js(&source));
        gives(&source, &format!("{expected:?}"));
    }
    let held = [
        (
            "let b = text.toUtf8(); b.push(33); return b.toText().unwrapOr(\"\");",
            "né!",
        ),
        (
            "let b = text.toUtf8(); b[0] = 78; return b.toText().unwrapOr(\"\");",
            "Né",
        ),
        ("const b = text.toUtf8(); return `${length(b)}`;", "3"),
        (
            "const b = text.toUtf8(); const c = b; return `${c.length}`;",
            "3",
        ),
        (
            "const b = text.toUtf8(); const h = Held(b); return `${h.bytes.length}`;",
            "3",
        ),
        (
            "const b = text.toUtf8(); let c = b.copy(); c.push(33); return `${c.length}`;",
            "4",
        ),
        (
            "const b = text.toUtf8(); return `${b.map((x) => x.toI32() + 300).length} ${b.map((x) => x.toI32() + 300)[0]}`;",
            "3 410",
        ),
        (
            "const b = text.toUtf8(); let c = b.slice(0, 1); c.push(111); return c.toText().unwrapOr(\"\");",
            "no",
        ),
        (
            "let b = give(text); b.push(33); return b.toText().unwrapOr(\"\");",
            "né!",
        ),
        ("return `${text.toUtf8().toJson()}`;", "[110,195,169]"),
    ];
    for (body, expected) in held {
        let source = program(body);
        assert!(!js(&source).contains("$bytes("), "{}", js(&source));
        gives(&source, &format!("{expected:?}"));
    }
}

/// A short ASCII text is read by the helper itself, any other by the encoder
/// (finding F381): the same bytes on both sides of the bound, and when the
/// last character alone is not ASCII, only read or held in an array.
#[test]
fn the_bytes_of_short_texts_are_the_encoders() {
    let out = run(
        "fn sum(xs: Array<u8>): i32 { return xs.reduce((a, x) => a * 3 % 9973 + x.toI32(), 0); }\n\
         export fn main(): Array<i32> {\n  \
         let all: Array<i32> = [];\n  \
         for (const n of [0, 1, 31, 32, 33]) for (const end of [\"\", \"~\", \"é\", \"🌊\"]) {\n    \
         const text = \"ab\".repeat(20).slice(0, n) + end;\n    \
         let read = 0;\n    \
         for (const b of text.toUtf8()) read = read * 3 % 9973 + b.toI32();\n    \
         let held = text.toUtf8();\n    held.push(0);\n    held.pop();\n    \
         all.push(held.length);\n    all.push(sum(held) - read);\n  \
         }\n  return all;\n}\n",
    );
    if let Some(out) = out {
        let bytes = [0, 1, 31, 32, 33].map(|n| [n, n + 1, n + 2, n + 4]);
        let wanted: Vec<String> = bytes.iter().flatten().map(|n| format!("{n},0")).collect();
        assert_eq!(out, format!("[{}]", wanted.join(",")));
    }
}
