use perasc_diag::messages::{Language, has_message};
use perasc_diag::{Diagnostic, ErrorCode, codes};

/// Parses (asserting no syntax error) and checks a module.
fn diagnostics(source: &str) -> Vec<Diagnostic> {
    let parsed = perasc_syntax::parse(source);
    assert_eq!(parsed.diagnostics, [], "syntax errors in {source}");
    super::check(&parsed.ast, source)
}

fn codes_of(source: &str) -> Vec<ErrorCode> {
    diagnostics(source).iter().map(|d| d.code).collect()
}

/// Wraps statements in a function whose parameters are all read at the end.
fn body(stmts: &str) -> String {
    format!(
        "fn f(a: i32, b: i64, x: f32, y: f64, ok: bool, s: String, xs: Array<f32>): void {{\n{stmts}\nlet _use = [a.toF64(), b.toF64(), x.toF64(), y, xs.length.toF64(), s.length.toF64()]; if (ok) {{}}\n}}\n"
    )
}

fn apply_fix(source: &str, d: &Diagnostic) -> String {
    let mut fixed = source.to_owned();
    let mut edits = d.fix.edits.clone();
    edits.sort_by_key(|e| std::cmp::Reverse(e.span.start));
    for e in edits {
        let start = usize::try_from(e.span.start).unwrap_or(0);
        let end = usize::try_from(e.span.end).unwrap_or(0);
        fixed.replace_range(start..end, &e.replacement);
    }
    fixed
}

const SPEC_DSP: &str = "export struct Buffer {
  samples: Array<f32>;
}

export fn gain(buf: inout Buffer, factor: f32): void {
  for (let i: i32 = 0; i < buf.samples.length; i++) {
    buf.samples[i] = buf.samples[i] * factor;
  }
}

export fn peak(buf: Buffer): Option<f32> {
  if (buf.samples.length == 0) return None;
  let max: f32 = 0.0;
  for (const s of buf.samples) { if (s.abs() > max) max = s.abs(); }
  return Some(max);
}

export fn consume(buf: sink Buffer): i32 {
  return buf.samples.length;
}
";

#[test]
fn the_spec_examples_are_valid() {
    assert_eq!(codes_of(SPEC_DSP), []);
    let fib = "export fn fib(n: i32): i32 {\n  if (n < 2) return n;\n  return fib(n - 1) + fib(n - 2);\n}\n";
    assert_eq!(codes_of(fib), []);
}

#[test]
fn literals_take_the_type_the_context_gives() {
    let ok = body(
        "let i8v: i8 = -128; let u: u8 = 255; let big: u64 = 18446744073709551615;\n\
         let fl: f32 = 0.5; let sum = b + 1; let half = x * 0.5; let n = 3; let g = 2.5;\n\
         let arr: Array<u8> = [1, 2, 255]; let o: Option<i64> = Some(5); let none: Option<f32> = None;\n\
         let _all = [i8v.toF64(), u.toF64(), big.toF64(), fl.toF64(), sum.toF64(), half.toF64(), n.toF64(), g, arr.length.toF64()];\n\
         if (o.isSome() && none.isNone()) {}",
    );
    assert_eq!(codes_of(&ok), []);
}

#[test]
fn every_check_error_has_its_case() {
    for (stmts, code) in [
        ("let _t = totl;", codes::UNDEFINED_NAME),
        ("let a = 1;", codes::DUPLICATE_DECLARATION),
        ("{ let a = 1; let _b = a; }", codes::SHADOWING),
        (
            "{ let z = 1; let z = 2; let _q = z; }",
            codes::DUPLICATE_DECLARATION,
        ),
        ("let unused = 1;", codes::UNUSED),
        (
            "const c = 1; c = 2; let _r = c;",
            codes::ASSIGN_TO_IMMUTABLE,
        ),
        ("a = 2;", codes::ASSIGN_TO_IMMUTABLE),
        ("let _m = a + y;", codes::MISMATCHED_TYPES),
        ("let _v: u8 = 256;", codes::LITERAL_OUT_OF_RANGE),
        ("let _q: i32 = -2147483649;", codes::LITERAL_OUT_OF_RANGE),
        ("let _k: float = 0.5;", codes::UNKNOWN_TYPE),
        ("let _k = xs.size;", codes::UNKNOWN_MEMBER),
        ("let _k: Array = [];", codes::TYPE_ARGUMENT_COUNT),
        ("if (a) {}", codes::CONDITION_NOT_BOOL),
        ("while (s) {}", codes::CONDITION_NOT_BOOL),
        ("let _k = ok + 1;", codes::INVALID_OPERATOR),
        ("let _k = -xs;", codes::INVALID_OPERATOR),
        ("let _k = !a;", codes::INVALID_OPERATOR),
        ("let _k = a[0];", codes::INVALID_OPERATOR),
    ] {
        let source = body(stmts);
        let found = codes_of(&source);
        assert!(
            found.contains(&code),
            "{stmts}: expected {code}, found {found:?}"
        );
        assert!(
            found.iter().all(|c| *c == code),
            "{stmts}: extra errors {found:?}"
        );
    }
}

#[test]
fn signature_errors() {
    for (source, code) in [
        (
            "fn f(x: i32, x: i32): i32 { return x; }",
            codes::DUPLICATE_DECLARATION,
        ),
        (
            "fn f(): void {}\nfn f(): void {}",
            codes::DUPLICATE_DECLARATION,
        ),
        ("fn f(unused: i32): void {}", codes::UNUSED),
        (
            "fn g(n: i32): i32 { return n; }\nfn f(): void { let _r = g(1, 2); }",
            codes::ARGUMENT_COUNT,
        ),
        (
            "struct P { x: f64; y: f64; }\nfn f(): void { let _p = P(1.0); }",
            codes::ARGUMENT_COUNT,
        ),
        ("fn f(): i32 { return; }", codes::RETURN_MISMATCH),
        ("fn f(): void { return 1; }", codes::RETURN_MISMATCH),
        (
            "fn f(x: i32): i32 { if (x > 0) return 1; }",
            codes::MISSING_RETURN,
        ),
        ("export fn f() {}\n", codes::MISSING_RETURN_TYPE),
        ("fn f() { return 1; }", codes::MISSING_RETURN_TYPE),
        (
            "fn f(buf: Buffer): void { let _b = buf; }",
            codes::UNKNOWN_TYPE,
        ),
        (
            "struct P { x: f64; }\nfn f(p: P): f64 { return p.y; }",
            codes::UNKNOWN_MEMBER,
        ),
        (
            "fn f(xs: Array<f32>): void { xs[0] = 1.0; }",
            codes::ASSIGN_TO_IMMUTABLE,
        ),
        (
            "fn f(xs: Array<f32>): void { for (const v of xs) { v = 1.0; let _r = v; } }",
            codes::ASSIGN_TO_IMMUTABLE,
        ),
    ] {
        let found = codes_of(source);
        assert_eq!(found, [code], "{source}");
    }
    // `export fn f(): void {}` is fine; only the missing annotation is an error.
    assert_eq!(codes_of("export fn f(): void {}"), []);
}

#[test]
fn infinite_loops_and_complete_if_else_return() {
    for source in [
        "fn f(x: i32): i32 { if (x > 0) { return 1; } else { return 0; } }",
        "fn f(): i32 { for (;;) {} }",
        "fn f(): i32 { while (true) {} }",
    ] {
        assert_eq!(codes_of(source), [], "{source}");
    }
    assert_eq!(
        codes_of("fn f(): i32 { while (true) { break; } }"),
        [codes::MISSING_RETURN]
    );
}

#[test]
fn names_starting_with_an_underscore_may_be_unused() {
    assert_eq!(codes_of("fn f(_x: i32): void { let _y = 1; }"), []);
}

#[test]
fn assigning_is_not_reading() {
    assert_eq!(
        codes_of("fn f(): void { let count = 0; count += 1; count++; }"),
        [codes::UNUSED]
    );
}

#[test]
fn shadowing_the_language_names_is_refused() {
    let found = codes_of("fn f(): void { let Some = 1; let _x = Some; }");
    assert_eq!(found, [codes::SHADOWING]);
}

#[test]
fn one_mistake_gives_one_error() {
    // The undefined name becomes an error type: no mismatch follows.
    assert_eq!(
        codes_of(&body("let _t: f64 = totl * 2.0 + y;")),
        [codes::UNDEFINED_NAME]
    );
    // An unknown type is reported once, not at every use.
    assert_eq!(
        codes_of("fn f(p: Pont): void { let _a = p.x + 1; let _b = p.y; }"),
        [codes::UNKNOWN_TYPE]
    );
}

#[test]
fn the_conversion_fix_follows_the_spec() {
    // `i32 + f64`: the fix converts the integer, as in `x.toF64() + y`.
    let source = "fn f(x: i32, y: f64): f64 { return x + y; }";
    let found = diagnostics(source);
    assert_eq!(found.len(), 1);
    assert_eq!(
        apply_fix(source, &found[0]),
        "fn f(x: i32, y: f64): f64 { return x.toF64() + y; }"
    );
    // A compound expression is parenthesized first.
    let source = "fn f(x: i32, y: f64): f64 { return y * (x + 1); }";
    let found = diagnostics(source);
    assert_eq!(
        apply_fix(source, &found[0]),
        "fn f(x: i32, y: f64): f64 { return y * (x + 1).toF64(); }"
    );
}

/// Sources producing every check error, for the global checks below.
const CORPUS: &[&str] = &[
    "fn f(unused: i32, p: i32): i32 { let t = totl; let v: u8 = 256; let w: f32 = 1; p = 2; if (p) {} return; }",
    "struct P { x: f64; x: f64; }\nexport fn g(xs: Array<f32>, q: P) { let k = xs.size; let z: Array = []; let o = q.x + 1; }",
    "fn h(a: i32, b: f64): i32 { let m = a + b; let n = true + 1; const c = 1; c = 3; let a = 2; if (m > 0) return 1; }",
    "fn k(): void { return 1; }\nfn j(n: i32): i32 { return k(n); }",
];

#[test]
fn every_message_exists_in_english_and_french() {
    for source in CORPUS {
        for d in diagnostics(source) {
            for id in d.message_ids() {
                for language in Language::ALL {
                    assert!(has_message(language, id), "`{id}` missing in {language:?}");
                }
            }
            assert!(codes::info(d.code).is_some(), "{} not registered", d.code);
            assert_eq!(d.labels.iter().filter(|l| l.primary).count(), 1, "{d:?}");
        }
    }
}

#[test]
fn applying_a_fix_removes_its_error() {
    for source in CORPUS {
        for d in diagnostics(source) {
            if d.fix.edits.is_empty() {
                continue;
            }
            let fixed = apply_fix(source, &d);
            let count = |s: &str| {
                let parsed = perasc_syntax::parse(s);
                super::check(&parsed.ast, s)
                    .iter()
                    .filter(|x| x.code == d.code)
                    .count()
            };
            assert!(
                count(&fixed) < count(source),
                "{source:?} -> {fixed:?} still has {}",
                d.code
            );
        }
    }
}

/// A type that contains itself is matched in finite time: the check of
/// exhaustiveness tries every variant only when the rows name them all.
#[test]
fn a_match_on_a_type_that_contains_itself_ends() {
    let list = "enum List {\n  Nil,\n  Cons(i32, List),\n}\n";
    let complete = format!(
        "{list}export fn f(l: List): i32 {{\n  return match (l) {{\n    List.Nil => 0,\n    List.Cons(x, _) => x,\n  }};\n}}\n"
    );
    assert_eq!(codes_of(&complete), []);
    let deep = format!(
        "{list}export fn f(l: List): i32 {{\n  return match (l) {{\n    List.Cons(x, List.Cons(y, _)) => x + y,\n    List.Cons(x, List.Nil) => x,\n    List.Nil => 0,\n  }};\n}}\n"
    );
    assert_eq!(codes_of(&deep), []);
    let wildcard = format!(
        "{list}export fn f(l: List): i32 {{\n  return match (l) {{\n    _ => 1,\n  }};\n}}\n"
    );
    assert_eq!(codes_of(&wildcard), []);
    let missing = format!(
        "{list}export fn f(l: List): i32 {{\n  return match (l) {{\n    List.Nil => 0,\n  }};\n}}\n"
    );
    let found = diagnostics(&missing);
    assert_eq!(
        found.iter().map(|d| d.code).collect::<Vec<_>>(),
        [codes::NON_EXHAUSTIVE_MATCH]
    );
    let deep_missing = format!(
        "{list}export fn f(l: List): i32 {{\n  return match (l) {{\n    List.Cons(x, List.Nil) => x,\n    List.Nil => 0,\n  }};\n}}\n"
    );
    assert_eq!(codes_of(&deep_missing), [codes::NON_EXHAUSTIVE_MATCH]);
}

/// Decision 0045: an option read as its value where no test proves it there
/// is refused, before decision 0045 and since; where `&&`, `||`, `!`, an
/// `else` or a `while` proves it, accepted since.
#[test]
fn narrowing_through_conditions_is_sound() {
    let wrap = |stmts: &str| {
        format!(
            "fn find(n: i32): Option<i32> {{ if (n > 0) {{ return Some(n); }} return None; }}\n\
             fn f(n: i32, c: bool, io: inout Option<i32>): i32 {{\n\
             const x = find(n); let y = find(n + 1); y = find(n + 2); let t = 0;\n{stmts}\n\
             if (io.isSome() || c) {{ t += 1; }} return t + y.unwrapOr(0);\n}}\n"
        )
    };
    for refused in [
        "if (x.isSome() || c) { t += x; }",
        "if (x.isNone() && c) { return 0; } t += x;",
        "if (x.isSome() && c) { t += 1; } else { t += x; }",
        "if (x.isSome() || x > 3) { t += 1; }",
        "if (x.isNone() || x > 3) { t += x; }",
        "if (!x.isNone() || c) { t += x; }",
        "if (y.isSome() && y > 3) { t += 1; }",
        "if (io.isSome() && io > 3) { t += 1; }",
        "if (!(x.isNone() || c)) { t += 1; } else { t += x; }",
        "while (x.isSome() || c) { t += x; break; }",
        "if (x.isSome() || c) { t += 1; } else { return 0; } t += x;",
    ] {
        let codes = codes_of(&wrap(refused));
        assert!(!codes.is_empty(), "accepted, and must not be: {refused}");
    }
    for accepted in [
        "if (x.isSome() && x > 3) { t += x; }",
        "if (x.isNone() || x > 3) { return 0; } t += x;",
        "if (c && x.isSome()) { t += x; }",
        "if (x.isSome()) { t += x; } else { t += 1; }",
        "if (x.isNone()) { t += 1; } else { t += x; }",
        "if (!x.isSome()) { return 0; } t += x;",
        "if (!(x.isSome() && c)) { return 0; } t += x;",
        "if (x.isNone() || c) { t += 1; } else { t += x; }",
        "while (x.isSome() && t < 5) { t += x; }",
    ] {
        let codes = codes_of(&wrap(accepted));
        assert_eq!(codes, [], "{accepted}");
    }
}

/// A variant takes its data as a constructor does: a parameter that only
/// borrows its value cannot be moved into one (decision 0046, A4, where the
/// release verifier refused what the checker let through).
#[test]
fn a_variant_takes_its_data() {
    let lent = "enum R { A(i32), B(String), }\n\
                fn f(s: String): R { return R.B(s); }\n\
                export fn run(): i32 { match (f(\"x\")) { R.A(n) => { return n; } R.B(t) => { return t.length; } } }\n";
    assert_eq!(codes_of(lent), [codes::MOVE_OUT_OF_BORROW]);
    let wrapped = "enum R { A(i32), B(String), }\n\
                   fn f(s: String): Option<R> { return Some(R.B(s)); }\n\
                   export fn run(): i32 { if (f(\"x\").isSome()) { return 1; } return 0; }\n";
    assert_eq!(codes_of(wrapped), [codes::MOVE_OUT_OF_BORROW]);
    let copied = "enum R { A(i32), B(String), }\n\
                  fn f(s: String): R { return R.B(s.copy()); }\n\
                  export fn run(): i32 { match (f(\"x\")) { R.A(n) => { return n; } R.B(t) => { return t.length; } } }\n";
    assert_eq!(codes_of(copied), []);
}

/// A constant read from an element is a copy: E0205's fix must not offer
/// `let`, which builds a program that changes the copy and leaves the element
/// as it was; it says to write to the element (decision 0046, A3, F122).
#[test]
fn a_copy_of_an_element_is_not_offered_let() {
    let source = "struct P { x: f64; }\n\
                  export fn f(): f64 { let ps = [P(1.0)]; const p = ps[0]; p.x = 2.0; return ps[0].x; }\n";
    let found = diagnostics(source);
    let copy = found.iter().find(|d| d.code == codes::ASSIGN_TO_IMMUTABLE);
    assert!(copy.is_some(), "no E0205: {found:?}");
    let Some(d) = copy else { return };
    assert!(
        d.fix.edits.is_empty(),
        "an edit is offered: {:?}",
        d.fix.edits
    );
    assert_eq!(d.fix.message.id, "check-immutable-fix-copy");
    // A constant of its own keeps the fix `let`.
    let own = diagnostics("export fn f(): i32 { const n = 1; n = 2; return n; }\n");
    let constant = own.iter().find(|d| d.code == codes::ASSIGN_TO_IMMUTABLE);
    assert!(constant.is_some(), "no E0205: {own:?}");
    let Some(d) = constant else { return };
    assert_eq!(d.fix.message.id, "check-immutable-fix-const");
}

/// The instances an importing module asks are sorted by their types in the
/// order their `Debug` text gave (F231): every variant, integer and float
/// type, sorted both ways, in the same order.
#[test]
fn portable_types_sort_as_their_debug_text() {
    use crate::Portable as P;
    use crate::ty::{FloatTy, IntTy};
    let s = |name: &str| name.to_owned();
    let mut types: Vec<P> = IntTy::ALL.iter().map(|&t| P::Int(t)).collect();
    types.extend(
        [
            FloatTy::F32,
            FloatTy::F64,
            FloatTy::Duration,
            FloatTy::Instant,
        ]
        .map(P::Float),
    );
    types.extend([
        P::Bool,
        P::String,
        P::Void,
        P::Array(Box::new(P::Bool)),
        P::Option(Box::new(P::Int(IntTy::I8))),
        P::Set(Box::new(P::String)),
        P::Map(Box::new(P::String), Box::new(P::Bool)),
        P::Result(Box::new(P::Bool), Box::new(P::String)),
        P::Struct(
            s("a.peras"),
            s("Point"),
            Some(vec![(s("x"), P::Int(IntTy::I32))]),
        ),
        P::Struct(s("a.peras"), s("Mark"), None),
        P::Enum(s("a.peras"), s("Mark"), Some(vec![(s("Empty"), vec![])])),
    ]);
    let mut by_order = types.clone();
    by_order.sort();
    let mut by_text = types;
    by_text.sort_by_key(|t| format!("{t:?}"));
    assert_eq!(by_order, by_text);
}

/// Decision 0091: `perasc build` writes a package's file under
/// `peras_modules/`, never out of the output folder, one package's import of
/// another inside its own.
#[test]
fn a_package_is_placed_in_the_output_folder() {
    for (from, wanted) in [
        ("./lib/a.apeiron", "./lib/a.apeiron"),
        ("./node_modules/a/b.peras", "./peras_modules/a/b.peras"),
        (
            "./../../node_modules/.pnpm/a@1.0.0/node_modules/a/src/b.apeiron",
            "./peras_modules/a/src/b.apeiron",
        ),
        (
            "./../../packages/a/b.peras",
            "./peras_modules/packages/a/b.peras",
        ),
        (
            "./../node_modules/a/src/./../../c/d.apeiron",
            "./peras_modules/a/src/peras_modules/c/d.apeiron",
        ),
    ] {
        assert_eq!(crate::placed(from), wanted, "{from}");
    }
}

/// `Shape.fromJson(text)` reads its text, an enumeration's as a structure's: it
/// was refused as if the text moved (finding F446); and a structure of JSON
/// holds a `type` (finding F461).
#[test]
fn json_is_read_from_a_text_that_stays() {
    let source = "\
enum Shape { Dot, Line(i32) }
struct Event { type: String; at: f64; }
export fn shape(text: String): bool {
  return Shape.fromJson(text).isOk() && text.length > 0;
}
export fn event(text: String): i32 {
  return match (Event.fromJson(text)) { Ok(e) => e.type.length, Err(why) => why.length } + text.length;
}
";
    assert_eq!(codes_of(source), []);
}

/// The French messages say "vous", as the documentation does (finding F463):
/// no "tu", and no correction that opens with the imperative of one person.
#[test]
fn french_messages_say_vous() {
    /// The imperatives the corrections use, as said to one person.
    const FAMILIAR: &str = "ajoute annote appelle applique calcule change choisis compare \
        construis contrains convertis copie déclare découpe défais déplace divise donne double \
        écris enlève enveloppe exporte fais ferme garde importe installe limite lis marque mets \
        nomme passe place relie remplace renomme renvoie retire supprime termine traite utilise \
        vérifie";
    let french = include_str!("../../perasc-diag/messages/fr.ftl");
    let mut familiar = Vec::new();
    let mut correction = false;
    for line in french.lines().filter(|line| !line.starts_with('#')) {
        if let Some((key, _)) = line.split_once(" = ") {
            correction = key.contains("-fix");
        }
        // What is between backquotes is code.
        let text = line.split('`').step_by(2).collect::<Vec<_>>().join(" ");
        let text = text.to_lowercase();
        let one_person = text
            .split(|c: char| !c.is_alphabetic())
            .any(|word| matches!(word, "tu" | "te" | "ton" | "ta" | "tes" | "toi"));
        // A correction's first word, after its key or its variant.
        let first = text
            .split_once(" = ")
            .map_or(text.as_str(), |(_, rest)| rest);
        let first = first.split_once("] ").map_or(first, |(_, rest)| rest);
        let first = first.split(|c: char| !c.is_alphabetic()).next();
        let ordered = first.is_some_and(|word| FAMILIAR.split_whitespace().any(|one| one == word));
        if one_person || correction && ordered {
            familiar.push(line);
        }
    }
    assert_eq!(familiar, Vec::<&str>::new());
}
