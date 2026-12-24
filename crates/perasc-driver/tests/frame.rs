//! Decision 0081, P2: the `@frame` rule on a probe of every way to allocate,
//! directly and through a call, and of what allocates nothing.

use perasc_diag::i18n::Localizer;
use perasc_diag::messages::Language;
use perasc_driver::{DirectOptions, ToolError, build_direct};

/// The codes of a source's refusal, or none when it builds, built whole.
fn codes(source: &str) -> Vec<String> {
    let localizer = Localizer::new(Language::English);
    match build_direct(source, "m.wasm", DirectOptions::default(), &localizer) {
        Ok(_) => Vec::new(),
        Err(ToolError::Diagnostics(checked)) => checked
            .diagnostics
            .iter()
            .map(|d| d.code.to_string())
            .collect(),
        Err(other) => vec![format!("{other:?}")],
    }
}

/// A `@frame` function with this body, after these items.
fn frame(items: &str, body: &str) -> String {
    format!("{items}\n\n@frame\nexport fn draw(xs: inout Array<f32>, k: f32): f32 {{\n{body}\n}}\n")
}

const ALLOCATES: &[(&str, &str, &str)] = &[
    (
        "an array literal",
        "",
        "  let a: Array<f32> = [k];\n  return a[0];",
    ),
    ("push", "", "  xs.push(k);\n  return k;"),
    (
        "a template string",
        "",
        "  const s = `${k}`;\n  return s.length.toF32() + xs[0];",
    ),
    (
        "copy",
        "",
        "  const c = xs.copy();\n  return c.length.toF32() + k;",
    ),
    (
        "slice",
        "",
        "  const c = xs.slice(0, 1);\n  return c.length.toF32() + k;",
    ),
    (
        "map",
        "",
        "  const m = xs.map((x) => x * k);\n  return m.length.toF32();",
    ),
    (
        "a Map",
        "",
        "  let m: Map<i32, f32> = Map.new();\n  m.set(1, k);\n  return k;",
    ),
    (
        "a function value made",
        "fn apply(f: (f32) => f32, x: f32): f32 {\n  return f(x);\n}",
        "  return apply((x: f32): f32 => x + k, k);",
    ),
    (
        "a function value called",
        "fn twice(x: f32): f32 {\n  return x * 2.0;\n}\n\nfn apply(f: (f32) => f32, x: f32): f32 {\n  return f(x);\n}",
        "  return apply(twice, k);",
    ),
    (
        "Rc.new",
        "struct P {\n  v: f32;\n}",
        "  const r = Rc.new(P(k));\n  return r.v;",
    ),
    (
        "a structure holding an array",
        "struct H {\n  items: Array<f32>;\n}",
        "  const h = H([k]);\n  return h.items[0];",
    ),
    (
        "toJson",
        "struct P {\n  v: f32;\n}",
        "  const t = P(k).toJson();\n  return t.length.toF32();",
    ),
    (
        "a call that grows",
        "fn grow(xs: inout Array<f32>): void {\n  xs.push(1.0);\n}",
        "  grow(&xs);\n  return k;",
    ),
];

const ALLOCATES_NOTHING: &[(&str, &str, &str)] = &[
    (
        "inout writes",
        "",
        "  for (let i = 0; i < xs.length; i++) {\n    xs[i] = xs[i] * k;\n  }\n  return k;",
    ),
    (
        "scalars",
        "",
        "  const a = k * 2.0 + 1.0;\n  return Math.sqrt(a);",
    ),
    (
        "vectors",
        "",
        "  let i = 0;\n  while (i + 3 < xs.length) {\n    xs.setVec4(i, xs.vec4(i) * f32x4.splat(k));\n    i += 4;\n  }\n  return k;",
    ),
    (
        "a vector's sum",
        "",
        "  let acc = f32x4.splat(0.0);\n  let i = 0;\n  while (i + 3 < xs.length) {\n    acc = acc + xs.vec4(i);\n    i += 4;\n  }\n  return acc.sum() + k;",
    ),
    (
        "a call that allocates nothing",
        "fn scale(xs: inout Array<f32>, k: f32): void {\n  for (let i = 0; i < xs.length; i++) {\n    xs[i] = xs[i] * k;\n  }\n}",
        "  scale(&xs, k);\n  return k;",
    ),
    (
        "a length and an index",
        "",
        "  if (xs.length > 0) {\n    return xs[0] + xs.length.toF32();\n  }\n  return k;",
    ),
    (
        "a structure of numbers",
        "struct V {\n  x: f32;\n  y: f32;\n}",
        "  const v = V(k, k * 2.0);\n  return v.x + v.y;",
    ),
];

#[test]
fn every_way_to_allocate_is_refused_in_a_frame() {
    for (what, items, body) in ALLOCATES {
        let found = codes(&frame(items, body));
        assert_eq!(
            found,
            ["E0252"],
            "{what}: {found:?}\n{}",
            frame(items, body)
        );
    }
}

#[test]
fn a_frame_that_allocates_nothing_builds() {
    for (what, items, body) in ALLOCATES_NOTHING {
        let found = codes(&frame(items, body));
        assert!(
            found.is_empty(),
            "{what}: {found:?}\n{}",
            frame(items, body)
        );
    }
}

/// F366: an attribute the compiler does not know, or one before what is not
/// a function, is refused rather than ignored.
#[test]
fn an_unknown_or_misplaced_attribute_is_refused() {
    let misspelt = "@fram\nexport fn f(xs: inout Array<f32>): void {\n  xs[0] = 1.0;\n}\n";
    assert_eq!(codes(misspelt), ["E0104"]);
    let misplaced =
        "@frame\nstruct S {\n  v: i32;\n}\n\nexport fn f(): i32 {\n  return S(1).v;\n}\n";
    assert_eq!(codes(misplaced), ["E0104"]);
}

/// F367: a managed module's memory is the garbage collector's, where
/// `@frame` proves nothing; it is refused there, never ignored.
#[test]
fn a_frame_in_a_managed_module_is_refused() {
    let source = "@frame\nexport fn draw(xs: Array<f64>): f64 {\n  const a: Array<f64> = [1.0, 2.0];\n  return a[0] + xs[0];\n}\n";
    let localizer = Localizer::new(Language::English);
    let found = match perasc_driver::build_managed(
        std::path::Path::new("m.apeiron"),
        source,
        false,
        false,
        &localizer,
    ) {
        Ok(_) => Vec::new(),
        Err(ToolError::Diagnostics(checked)) => checked
            .diagnostics
            .iter()
            .map(|d| d.code.to_string())
            .collect(),
        Err(other) => vec![format!("{other:?}")],
    };
    assert_eq!(found, ["E0243"]);
}
