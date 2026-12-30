use super::{MAX_DEPTH, parse};
use crate::ast::{ExprId, ItemKind, StmtKind};
use perasc_diag::messages::{Language, has_message};
use perasc_diag::{Diagnostic, ErrorCode, codes};

/// Parses `let _ = <expr>;` inside a function and dumps the expression.
fn expr(source: &str) -> String {
    let parsed = parse(&format!("fn f(): void {{ let v = {source}; }}"));
    assert_eq!(parsed.diagnostics, [], "{source}");
    let Some(item) = parsed.ast.items.first() else {
        unreachable!("no item")
    };
    let ItemKind::Fn(f) = &item.kind else {
        unreachable!("not a fn")
    };
    let Some(StmtKind::Local(local)) = f.body.stmts.first().map(|s| &s.kind) else {
        unreachable!("not a local")
    };
    let init: ExprId = local.init.unwrap_or_else(|| unreachable!("no init"));
    parsed.ast.sexpr(init)
}

fn codes_of(source: &str) -> Vec<ErrorCode> {
    parse(source).diagnostics.iter().map(|d| d.code).collect()
}

fn in_fn(body: &str) -> String {
    format!("fn f(): void {{\n{body}\n}}\n")
}

/// Applies a diagnostic's edits, last first.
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

#[test]
fn precedence_follows_javascript() {
    assert_eq!(expr("1 + 2 * 3"), "(+ 1 (* 2 3))");
    assert_eq!(expr("a - b - c"), "(- (- a b) c)");
    assert_eq!(expr("a || b && c"), "(|| a (&& b c))");
    assert_eq!(expr("a | b ^ c & d"), "(| a (^ b (& c d)))");
    assert_eq!(expr("1 << 2 + 3"), "(<< 1 (+ 2 3))");
    assert_eq!(expr("a >> 1 < b"), "(< (>> a 1) b)");
    assert_eq!(expr("a + b == c * d"), "(== (+ a b) (* c d))");
    assert_eq!(expr("x % 2 != 0 && ok"), "(&& (!= (% x 2) 0) ok)");
}

/// Decision 0079: `>>>` is one operator, of `>>`'s precedence;
/// `>>>=` and the other bitwise assignments are named, not "a value".
#[test]
fn the_unsigned_shift_and_bitwise_assignments() {
    assert_eq!(expr("a >>> 1 < b"), "(< (>>> a 1) b)");
    assert_eq!(expr("a ^ a >>> 15"), "(^ a (>>> a 15))");
    assert_eq!(expr("a >> b >= c"), "(>= (>> a b) c)");
    for op in [">>>=", ">>=", "<<=", "&=", "|=", "^="] {
        let source = in_fn(&format!("  let x = 1;\n  x {op} 2;"));
        let parsed = parse(&source);
        assert_eq!(
            parsed
                .diagnostics
                .iter()
                .map(|d| d.code)
                .collect::<Vec<_>>(),
            [codes::UNEXPECTED_TOKEN],
            "{op}"
        );
        assert_eq!(
            parsed.diagnostics[0].message.id, "parse-compound-bitwise",
            "{op}"
        );
    }
}

#[test]
fn prefix_and_postfix_operators() {
    assert_eq!(expr("-a.b(c)[0]?"), "(neg (? (index (call (. a b) c) 0)))");
    assert_eq!(expr("!!done"), "(! (! done))");
    assert_eq!(expr("~mask & 0xFF"), "(& (~ mask) 255)");
    assert_eq!(expr("gain(&buf, 0.8,)"), "(call gain (& buf) 0.8)");
    assert_eq!(expr("(a + b) * c"), "(* (paren (+ a b)) c)");
}

#[test]
fn literals() {
    assert_eq!(expr("0xFF_FF"), "65535");
    assert_eq!(expr("18446744073709551615"), "18446744073709551615");
    assert_eq!(expr("2.5e-3"), "0.0025");
    assert_eq!(expr(r#""a\tb""#), r#""a\tb""#);
    assert_eq!(expr("true || false"), "(|| true false)");
}

#[test]
fn declarations_statements_and_types() {
    let source = "@frame\nexport async fn draw(fb: inout Framebuffer<Rgba8>, t: f32, out: sink Array<Option<f32>>): void {\n  let x: i32 = 1;\n  const y = x;\n  x += y;\n  x++;\n  p.q[0] = 2;\n  run();\n  ;\n  return;\n}\nconst LIMIT: i32 = 4;\n";
    let parsed = parse(source);
    assert_eq!(parsed.diagnostics, []);
    insta::assert_snapshot!(parsed.ast.dump(), @r"
    (fn draw @frame export async (params (fb inout Framebuffer<Rgba8>) (t f32) (out sink Array<Option<f32>>)) -> void
      (let x: i32 1)
      (const y x)
      (+= x y)
      (++ x)
      (= (index (. p q) 0) 2)
      (call run)
      (return)
    )
    (const LIMIT: i32 4)
    ");
}

#[test]
fn every_parser_error_has_its_case() {
    for (body, code) in [
        ("let v = ;", codes::EXPECTED_EXPRESSION),
        ("let a = 1\nlet b = 2;", codes::MISSING_SEMICOLON),
        ("let match = 1;", codes::EXPECTED_NAME),
        ("let n = max(a, b;", codes::UNCLOSED_DELIMITER),
        ("let n = max(a b);", codes::UNEXPECTED_TOKEN),
        ("let x: = 1;", codes::EXPECTED_TYPE),
        ("var y = 2;", codes::REMOVED_KEYWORD),
        ("let n = 99999999999999999999;", codes::NUMBER_TOO_LARGE),
        ("let ok = 0 < x < 10;", codes::CHAINED_COMPARISON),
        ("let z = flags & 1 == 0;", codes::AMBIGUOUS_PRECEDENCE),
        ("const k;", codes::CONST_WITHOUT_VALUE),
        ("let q = (a = b);", codes::ASSIGNMENT_IN_EXPRESSION),
        ("f() = 1;", codes::INVALID_ASSIGNMENT_TARGET),
        ("if x > 0 { run(); }", codes::CONDITION_WITHOUT_PARENTHESES),
        (
            "while busy { wait(); }",
            codes::CONDITION_WITHOUT_PARENTHESES,
        ),
        ("for (const k in xs) {}", codes::FOR_IN),
        ("break;", codes::JUMP_OUTSIDE_LOOP),
        ("if (ok) { continue; }", codes::JUMP_OUTSIDE_LOOP),
        ("if (ok);\n{ run(); }", codes::EMPTY_BODY),
        ("for (;;);", codes::EMPTY_BODY),
    ] {
        assert_eq!(codes_of(&in_fn(body)), [code], "{body}");
    }
    assert_eq!(codes_of("log(1);"), [codes::EXPECTED_ITEM]);
    assert_eq!(codes_of("struct P { x?: f32; }"), [codes::OPTIONAL_MARKER]);
    assert_eq!(codes_of("fn f(x?: f32): void {}"), [codes::OPTIONAL_MARKER]);
    assert_eq!(codes_of("function f(): void {}"), [codes::REMOVED_KEYWORD]);
}

#[test]
fn one_error_per_mistake_and_parsing_goes_on() {
    let source = in_fn("let a = ;\nlet b = 1 +;\nlet c = (;\nlet d = 4;");
    assert_eq!(
        codes_of(&source),
        [
            codes::EXPECTED_EXPRESSION,
            codes::EXPECTED_EXPRESSION,
            codes::EXPECTED_EXPRESSION
        ]
    );
    // The declaration after the errors is still parsed.
    let parsed = parse(&source);
    assert!(
        parsed.ast.dump().contains("(let d 4)"),
        "{}",
        parsed.ast.dump()
    );
}

#[test]
fn lexer_errors_are_not_reported_twice() {
    assert_eq!(
        codes_of(&in_fn("let x = 1 # 2;")),
        [codes::INVALID_CHARACTER]
    );
    assert_eq!(codes_of(&in_fn("let x = 10px;")), [codes::MALFORMED_NUMBER]);
    assert_eq!(
        codes_of(&in_fn("let x = a === b;")),
        [codes::STRICT_EQUALITY]
    );
    assert_eq!(codes_of("# fn f(): void {}"), [codes::INVALID_CHARACTER]);
    // An unterminated string swallows the `;` or `)` after it: one error, not two.
    assert_eq!(
        codes_of(&in_fn("let s = \"abc;\nlet t = 1;")),
        [codes::UNTERMINATED_STRING]
    );
    assert_eq!(
        codes_of(&in_fn("log(\"abc);\nlet t = 1;")),
        [codes::UNTERMINATED_STRING]
    );
}

/// A keyword names a field, as in JavaScript, and is laid out as a name
/// (finding F461).
#[test]
fn a_field_named_by_a_keyword_is_read_and_formatted() {
    let source = "\
struct Event {
  type: String;
  match: bool;
  for: Array<i32>;
}

fn f(e: Event): i32 {
  if (e.match) {
    return e.type.length;
  }
  return e.for.length;
}
";
    assert_eq!(codes_of(source), []);
    assert_eq!(crate::format::format(source).as_deref(), Ok(source));
}

/// A letter outside ASCII is one mistake, at that letter: the rest of its name
/// and what follows it are none (finding F453).
#[test]
fn a_name_with_an_accent_is_one_error() {
    for code in [
        "const café = 2;",
        "const prénom: String = \"Ada\";",
        "let forêt2 = 1;",
        "let total = prix × réduction;",
        "réduire(a, b);",
        "for (let élan = 0; élan < 3; élan++) {}",
    ] {
        let found = codes_of(&in_fn(code));
        assert!(
            !found.is_empty() && found.iter().all(|c| *c == codes::INVALID_CHARACTER),
            "{code}: {found:?}"
        );
    }
    assert_eq!(
        codes_of("struct Élève { âge: i32; }\nfn été(à: i32): i32 { return à; }"),
        [codes::INVALID_CHARACTER; 7]
    );
}

#[test]
fn a_bad_declaration_does_not_swallow_the_next_one() {
    let source = "fn (): void {}\nfn ok(): i32 { return 1; }\n";
    let parsed = parse(source);
    assert_eq!(
        parsed
            .diagnostics
            .iter()
            .map(|d| d.code)
            .collect::<Vec<_>>(),
        [codes::EXPECTED_NAME]
    );
    assert!(
        parsed.ast.dump().contains("(fn ok"),
        "{}",
        parsed.ast.dump()
    );
}

#[test]
fn an_unclosed_body_is_reported_at_the_end_of_the_file() {
    let source = "fn f(): void {\n  let x = 1;\n";
    let parsed = parse(source);
    assert_eq!(parsed.diagnostics.len(), 1);
    let d = &parsed.diagnostics[0];
    assert_eq!(d.code, codes::UNCLOSED_DELIMITER);
    assert_eq!(apply_fix(source, d), "fn f(): void {\n  let x = 1;\n}\n");
}

#[test]
fn nesting_is_bounded_even_on_a_small_stack() {
    let deep = format!(
        "fn f(): void {{ let x = {}1{}; let y = {}1; let t: {}i32{}; }}",
        "(".repeat(100_000),
        ")".repeat(100_000),
        "- ".repeat(50_000),
        "Array<".repeat(10_000),
        ">".repeat(10_000)
    );
    // 1 MiB is half the default test-thread stack: the depth limit, not luck, keeps it safe.
    let handle = std::thread::Builder::new()
        .stack_size(1 << 20)
        .spawn(move || codes_of(&deep));
    let result = handle.ok().and_then(|h| h.join().ok());
    assert_eq!(
        result,
        Some(vec![
            codes::NESTING_TOO_DEEP,
            codes::NESTING_TOO_DEEP,
            codes::NESTING_TOO_DEEP
        ])
    );
    let at_limit = format!(
        "fn f(): void {{ let x = {}1{}; }}",
        "(".repeat(MAX_DEPTH - 3),
        ")".repeat(MAX_DEPTH - 3)
    );
    assert_eq!(codes_of(&at_limit), []);
}

/// Sources exercising every parser error, for the checks below.
const CORPUS: &[&str] = &[
    "fn f(): void {\nlet v = ;\nlet a = 1\nlet b = 2;\nlet match = 1;\n}",
    "fn f(): void { let n = max(a, b; }",
    "fn f(): void { let n = max(a b); let x: = 1; }",
    "function f(): void { var y = 2; }",
    "fn f(): void { let n = 99999999999999999999; let m = 1e999; }",
    "fn f(): void { let ok = 0 < x < 10; let z = flags & 1 == 0; let w = a == b < c; }",
    "fn f(): void { let z = a | b != c; }",
    "fn f(): void { const k; let q = (a = b); let r = (a += b); f() = 1; 2++; }",
    "log(1);\nfn f(): void {",
    "struct U { a?: f32; }\nfn f(): void { if x { } for (const k in xs) {} break; if (a); for (;;);\n}",
];

#[test]
fn every_message_exists_in_english_and_french() {
    for source in CORPUS {
        for d in parse(source).diagnostics {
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
        for d in parse(source).diagnostics {
            if d.fix.edits.is_empty() {
                continue;
            }
            let fixed = apply_fix(source, &d);
            let count = |s: &str| {
                parse(s)
                    .diagnostics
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

#[test]
fn random_token_soup_never_panics_and_stays_in_bounds() {
    const PIECES: &[&str] = &[
        "fn", "let", "const", "return", "var", "function", "export", "@", "x", "f", "1", "2.5",
        "\"s\"", "(", ")", "{", "}", "[", "]", "<", ">", ",", ";", ":", ".", "?", "=", "==", "+",
        "-", "*", "&", "|", "!", "++", "+=", "i32", "\n", " ", "#", "0x", "===",
    ];
    let mut state: u64 = 0x2545_F491_4F6C_DD1D;
    for _ in 0..3_000 {
        let mut source = String::new();
        let len = usize::try_from(state % 40).unwrap_or(0);
        for _ in 0..len {
            state ^= state << 13;
            state ^= state >> 7;
            state ^= state << 17;
            let pick = usize::try_from(state % PIECES.len() as u64).unwrap_or(0);
            source.push_str(PIECES[pick]);
            source.push(' ');
        }
        let parsed = parse(&source);
        for d in &parsed.diagnostics {
            for label in &d.labels {
                assert!(usize::try_from(label.span.end).unwrap_or(usize::MAX) <= source.len());
            }
        }
        for e in &parsed.ast.exprs {
            assert!(e.span.start <= e.span.end, "{source:?}");
        }
    }
}

#[test]
fn control_flow() {
    let source = in_fn(
        "if (a) b(); else if (c) { d(); } else e();\nwhile (x < 10) x++;\nfor (let i: i32 = 0; i < n; i += 1) { if (i == 3) continue; if (i == 7) break; }\nfor (;;) {}\nfor (const s of xs) total += s;\nfor (let p: Array<f32> of rows) {}\n{ let inner = [1, 2.5, [x],]; }",
    );
    let parsed = parse(&source);
    assert_eq!(parsed.diagnostics, []);
    insta::assert_snapshot!(parsed.ast.dump(), @r"
    (fn f (params) -> void
      (if-else a
        (call b)
        (if-else c
          (block
            (call d)
          )
          (call e)
        )
      )
      (while (< x 10)
        (++ x)
      )
      (for (let i: i32 0) (< i n) (+= i 1)
        (block
          (if (== i 3)
            (continue)
          )
          (if (== i 7)
            (break)
          )
        )
      )
      (for _ _ _
        (block
        )
      )
      (for-of (const s) xs
        (+= total s)
      )
      (for-of (let p: Array<f32>) rows
        (block
        )
      )
      (block
        (let inner [1 2.5 [x]])
      )
    )
    ");
}

#[test]
fn a_dangling_else_belongs_to_the_nearest_if() {
    let parsed = parse(&in_fn("if (a) if (b) x(); else y();"));
    assert_eq!(parsed.diagnostics, []);
    assert!(
        parsed.ast.dump().contains("(if a\n    (if-else b"),
        "{}",
        parsed.ast.dump()
    );
}

#[test]
fn structs() {
    let parsed = parse(
        "export struct Buffer {\n  samples: Array<f32>;\n  rate: i32,\n  tag: String\n}\nstruct Empty {}\n",
    );
    assert_eq!(parsed.diagnostics, []);
    insta::assert_snapshot!(parsed.ast.dump(), @r"
    (struct Buffer export (samples Array<f32>) (rate i32) (tag String))
    (struct Empty)
    ");
}

#[test]
fn the_empty_body_fix_attaches_what_follows() {
    let source = in_fn("if (ok);\n{ run(); }");
    let parsed = parse(&source);
    let fixed = apply_fix(&source, &parsed.diagnostics[0]);
    let reparsed = parse(&fixed);
    assert_eq!(reparsed.diagnostics, []);
    assert!(
        reparsed.ast.dump().contains("(if ok\n    (block"),
        "{}",
        reparsed.ast.dump()
    );
}

#[test]
fn statement_nesting_is_bounded_too() {
    let deep = format!(
        "fn f(): void {{ {}{} if (x) {} {}; }}",
        "{".repeat(50_000),
        "}".repeat(50_000),
        "if (x) ".repeat(50_000),
        "y()"
    );
    let handle = std::thread::Builder::new()
        .stack_size(1 << 20)
        .spawn(move || codes_of(&deep));
    let result = handle.ok().and_then(|h| h.join().ok());
    assert_eq!(
        result,
        Some(vec![codes::NESTING_TOO_DEEP, codes::NESTING_TOO_DEEP])
    );
}

/// The forms of TypeScript the parser names are read as deep as the others,
/// and no further ahead: neither the stack nor the time follows a text made to
/// be slow.
#[test]
fn foreign_forms_are_bounded_too() {
    let n = 20_000;
    let times = |text: &str| text.repeat(n);
    let bodies = [
        format!("let x = {}b{};", times("a ? "), times(" : c")),
        format!("let x = {}b;", times("a ?? ")),
        format!("let x = {}b;", times("a ? b : ")),
        format!("let x = {}C();", times("new ")),
        format!("let x = a{};", times(" as i32")),
        format!("let x = a{};", times(" ** 2")),
        format!("let x = a{};", times("!")),
        format!("let x = {}a;", times("...")),
        format!("let x = {}a;", times("...[")),
        format!("let x = {}a;", times("typeof ")),
        format!("let x = {}a;", times("++")),
        format!("let x: i32{} = a;", times("[]")),
        format!("let x: {}i32 = a;", times("readonly ")),
        format!("let x: i32{} = a;", times(" | i32")),
        times("function("),
        times("function(;"),
        times("switch(;"),
        times("let x = function(;"),
        times("async("),
        times("throw new "),
    ];
    for body in &bodies {
        let code = in_fn(body);
        let read = std::thread::Builder::new()
            .stack_size(1 << 20)
            .spawn(move || codes_of(&code).len());
        let errors = read.ok().and_then(|h| h.join().ok());
        assert!(
            errors.is_some_and(|e| e > 0),
            "{}…: {errors:?}",
            &body[..30]
        );
    }
    for items in [
        times("interface A "),
        times("export default "),
        times("import * "),
    ] {
        assert!(!codes_of(&items).is_empty(), "{}…", &items[..20]);
    }
}

#[test]
fn a_pair_is_taken_apart_where_it_is() {
    let parsed = parse(&in_fn(
        "for (const [k, v] of m) f(k, v);\nfor (const [, v] of m) { g(v); }\nxs.map(([a, b], i) => a + b * i);",
    ));
    assert_eq!(parsed.diagnostics, []);
    insta::assert_snapshot!(parsed.ast.dump());
}

#[test]
fn for_each_is_the_loop_it_is() {
    let parsed = parse(&in_fn(
        "xs.forEach((x) => { if (x) { return; } f(x); });\nm.forEach((v, k) => n += v);\nxs.forEach(print);\nconst y = xs.forEach(f);",
    ));
    assert_eq!(parsed.diagnostics, []);
    insta::assert_snapshot!(parsed.ast.dump());
}

#[test]
fn a_method_named_for_each_is_called() {
    let parsed = parse(
        "impl Bag { fn forEach(self, f: (i32) => i32): i32 { return f(1); } }\nfn use_it(b: Bag): void { b.forEach((x) => x); }\n",
    );
    assert_eq!(parsed.diagnostics, []);
    assert!(
        !parsed.ast.dump().contains("for-of"),
        "{}",
        parsed.ast.dump()
    );
}
