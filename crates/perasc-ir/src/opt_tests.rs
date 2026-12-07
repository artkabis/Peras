//! The optimizer, checked against the unoptimized program on many inputs.

use crate::interp::{Trap, Value, run};
use crate::{FnId, Module, lower, optimize, verify};

fn compile(source: &str) -> Module {
    let parsed = perasc_syntax::parse(source);
    assert_eq!(parsed.diagnostics, [], "syntax errors");
    let analysis = perasc_check::analyze(&parsed.ast, source);
    assert_eq!(analysis.diagnostics, [], "check errors");
    let module = lower(&parsed.ast, &analysis).unwrap_or_else(|e| unreachable!("{e:?}"));
    assert_eq!(verify(&module), Ok(()));
    module
}

fn optimized(module: &Module) -> Module {
    let mut out = module.clone();
    optimize(&mut out);
    assert_eq!(verify(&out), Ok(()), "{out}");
    out
}

/// Only the accumulator recursion elimination, for tests about that pass.
fn tail_only(module: &Module) -> Module {
    let mut out = module.clone();
    for (index, function) in out.functions.iter_mut().enumerate() {
        let id = FnId(u32::try_from(index).unwrap_or(u32::MAX));
        crate::opt::eliminate_tail_recursion(function, id);
    }
    assert_eq!(verify(&out), Ok(()), "{out}");
    out
}

/// Runs both versions on every input: same result, or same trap. The optimized
/// version may succeed where the original runs out of stack (`Depth`).
fn same_results(source: &str, inputs: &[Vec<Value>]) -> (Module, Module) {
    let before = compile(source);
    let after = optimized(&before);
    for args in inputs {
        let expected = run(&before, FnId(0), args);
        let actual = run(&after, FnId(0), args);
        if expected == Err(Trap::Depth) {
            assert_ne!(actual, Err(Trap::Fuel), "{args:?}");
            continue;
        }
        assert!(
            same(&actual, &expected),
            "{args:?}: {actual:?} for {expected:?}\n{after}"
        );
    }
    (before, after)
}

/// Equal results, floats compared bit for bit (`0.0` is not `-0.0`), except that
/// any NaN matches any NaN: WebAssembly does not fix the bits of a NaN either.
fn same(a: &Result<Value, Trap>, b: &Result<Value, Trap>) -> bool {
    match (a, b) {
        (Ok(Value::F64(x)), Ok(Value::F64(y))) => {
            (x.is_nan() && y.is_nan()) || x.to_bits() == y.to_bits()
        }
        (Ok(Value::F32(x)), Ok(Value::F32(y))) => {
            (x.is_nan() && y.is_nan()) || x.to_bits() == y.to_bits()
        }
        _ => a == b,
    }
}

fn i32s(range: std::ops::RangeInclusive<i32>) -> Vec<Vec<Value>> {
    range.map(|n| vec![Value::I32(n)]).collect()
}

#[test]
fn fib_keeps_one_call_and_loops_on_the_other() {
    let source = "export fn fib(n: i32): i32 {\n  if (n < 2) return n;\n  return fib(n - 1) + fib(n - 2);\n}\n";
    let (before, after) = same_results(source, &i32s(-3..=24));
    insta::assert_snapshot!(tail_only(&before).to_string(), @r"
    export fn fib(%0 n: i32) -> i32
      local %1 acc: i32
      %1 = 0:i32
      loop while forever
        if (i32.< %0 2:i32)
          return (i32.+ %1 %0)
        %1 = (i32.+ %1 (call #0 (i32.- %0 1:i32)))
        %0 = (i32.- %0 2:i32)
        continue
    ");
    assert_eq!(
        run(&after, FnId(0), &[Value::I32(24)]),
        Ok(Value::I32(46_368))
    );
}

#[test]
fn accumulating_sums_and_products_become_loops() {
    let sum =
        "export fn sum(n: i64): i64 {\n  if (n <= 0) return 0;\n  return n + sum(n - 1);\n}\n";
    let inputs: Vec<Vec<Value>> = [0, 1, 2, 10, 1000, 4000, 1_000_000]
        .iter()
        .map(|&n| vec![Value::I64(n)])
        .collect();
    let (before, after) = same_results(sum, &inputs);
    // The original runs out of stack on a million; the loop does not.
    assert_eq!(
        run(&before, FnId(0), &[Value::I64(1_000_000)]),
        Err(Trap::Depth)
    );
    assert_eq!(
        run(&after, FnId(0), &[Value::I64(1_000_000)]),
        Ok(Value::I64(500_000_500_000))
    );

    let fact =
        "export fn fact(n: i32): i32 {\n  if (n <= 1) return 1;\n  return n * fact(n - 1);\n}\n";
    same_results(fact, &i32s(-2..=40));

    // The call on the left, with a simple right operand.
    let count =
        "export fn count(n: i32): i32 {\n  if (n == 0) return 0;\n  return count(n - 1) + 1;\n}\n";
    let mut inputs = i32s(0..=50);
    inputs.extend([500, 3000].map(|n| vec![Value::I32(n)]));
    let (_, after) = same_results(count, &inputs);
    assert!(after.to_string().contains("continue"), "{after}");
}

#[test]
fn tail_calls_swap_their_arguments_safely() {
    let gcd = "export fn gcd(a: i32, b: i32): i32 {\n  if (b == 0) return a;\n  return gcd(b, a % b);\n}\n";
    let mut inputs = Vec::new();
    for a in [0, 1, 12, 18, 35, 1071, -48, i32::MAX, i32::MIN] {
        for b in [0, 1, 6, 462, -18, 7, i32::MAX] {
            inputs.push(vec![Value::I32(a), Value::I32(b)]);
        }
    }
    let (_, after) = same_results(gcd, &inputs);
    let text = after.to_string();
    assert!(
        !text.contains("acc"),
        "a plain tail call needs no accumulator:\n{text}"
    );
    // `a % b` reads `a` after `a` would get `b`: only `a` needs a temporary.
    assert!(text.contains("next0") && !text.contains("next1"), "{text}");
}

#[test]
fn what_could_change_a_result_is_left_alone() {
    for source in [
        // Float addition is not associative.
        "export fn f(x: f64): f64 {\n  if (x <= 0.0) return 0.0;\n  return x + f(x - 1.0);\n}\n",
        // A `continue` inside a loop would target that loop.
        "export fn f(n: i32): i32 {\n  while (n > 10) { return f(n - 1); }\n  return n;\n}\n",
        // Two different accumulating operators.
        "export fn f(n: i32): i32 {\n  if (n < 2) return 1;\n  if (n % 2 == 0) return 2 + f(n - 1);\n  return 3 * f(n - 1);\n}\n",
        // Evaluating `g(n)` before the call would change the order of calls.
        "export fn f(n: i32): i32 {\n  if (n < 1) return 0;\n  return f(n - 1) + g(n);\n}\nfn g(n: i32): i32 { return 10 / n; }\n",
        // A division in the right operand could trap earlier.
        "export fn f(n: i32): i32 {\n  if (n < 1) return 0;\n  return f(n - 1) + 100 / n;\n}\n",
    ] {
        let before = compile(source);
        assert_eq!(tail_only(&before), before, "{source}");
    }
}

#[test]
fn fib_is_unrolled_three_levels_with_one_real_call() {
    let source = "export fn fib(n: i32): i32 {\n  if (n < 2) return n;\n  return fib(n - 1) + fib(n - 2);\n}\n";
    let (_, after) = same_results(source, &i32s(-3..=27));
    let text = after.to_string();
    assert_eq!(text.matches("call #0").count(), 1, "{text}");
    assert_eq!(text.matches("block").count(), 3, "{text}");
    assert!(text.contains("acc_3") && !text.contains("acc_4"), "{text}");
    // Every loop was rotated: the exit test is the loop condition.
    assert_eq!(text.matches("loop while (bool.not").count(), 4, "{text}");
}

#[test]
fn unrolling_keeps_every_result() {
    let floats: Vec<Vec<Value>> = [-1.0, 0.0, 0.5, 3.0, 40.25, 300.0]
        .iter()
        .map(|&x| vec![Value::F64(x)])
        .collect();
    // Float addition: the copies keep the order of operations.
    same_results(
        "export fn f(x: f64): f64 {\n  if (x <= 0.0) return 0.0;\n  return x + f(x - 1.0);\n}\n",
        &floats,
    );
    // A return inside a loop leaves the copy from inside that loop.
    same_results(
        "export fn f(n: i32): i32 {\n  while (n > 10) { return f(n - 1); }\n  return n;\n}\n",
        &i32s(-5..=60),
    );
    // Two operators: the copies are made, the loop is not.
    same_results(
        "export fn f(n: i32): i32 {\n  if (n < 2) return 1;\n  if (n % 2 == 0) return 2 + f(n - 1);\n  return 3 * f(n - 1);\n}\n",
        &i32s(-2..=40),
    );
    // A variable the copy reads before writing, which must start at zero again.
    same_results(
        "export fn f(n: i32): i32 {\n  let s: i32 = 0;\n  let i: i32 = 0;\n  while (i < n) { s += i; i += 1; }\n  if (n < 1) return s;\n  return s + f(n - 1);\n}\n",
        &i32s(-2..=30),
    );
}

#[test]
fn calls_that_cannot_move_are_not_unrolled() {
    for source in [
        // Evaluating `g(n)` after the copy would change the order of calls.
        "export fn f(n: i32): i32 {\n  if (n < 1) return 0;\n  return f(n - 1) + g(n);\n}\nfn g(n: i32): i32 { return 10 / n; }\n",
        // A division in the other operand could trap in a different place.
        "export fn f(n: i32): i32 {\n  if (n < 1) return 0;\n  return f(n - 1) + 100 / n;\n}\n",
        // `&&` makes the call conditional.
        "export fn f(n: i32): bool {\n  if (n < 1) return true;\n  return n > 3 && f(n - 1);\n}\n",
    ] {
        let before = compile(source);
        assert_eq!(optimized(&before), before, "{source}");
    }
}

#[test]
fn the_verifier_rejects_ill_typed_ir() {
    let mut module = compile("export fn f(x: i32): i32 { return x; }");
    if let Some(function) = module.functions.first_mut()
        && let Some(local) = function.locals.first_mut()
    {
        local.ty = crate::Ty::F64;
    }
    let problems = verify(&module).err().unwrap_or_default();
    assert!(
        problems.iter().any(|p| p.contains("%0 read as i32")),
        "{problems:?}"
    );
}

/// `f(n)`: `if (n < 1) return x; x = x + 1; return x + f(n - 1)`, where `x` is
/// read before any assignment, as zero. Lowering never writes this; the passes
/// must still keep its result.
#[test]
fn variables_read_before_assignment_start_at_zero_again() {
    use crate::{BinOp, Const, Expr, ExprKind, Function, Local, LocalId, Stmt, Ty};
    let get = |l: u32| Expr {
        kind: ExprKind::Local(LocalId(l)),
        ty: Ty::I32,
    };
    let int = |v: i64| Expr {
        kind: ExprKind::Const(Const::Int(v)),
        ty: Ty::I32,
    };
    let bin = |op: BinOp, a: Expr, b: Expr, ty: Ty| Expr {
        kind: ExprKind::Binary(op, Box::new(a), Box::new(b)),
        ty,
    };
    let call = Expr {
        kind: ExprKind::Call(FnId(0), vec![bin(BinOp::Sub, get(0), int(1), Ty::I32)]),
        ty: Ty::I32,
    };
    let function = Function {
        name: "f".to_owned(),
        exported: true,
        job: false,
        param_count: 1,
        locals: vec![
            Local {
                name: "n".to_owned(),
                ty: Ty::I32,
            },
            Local {
                name: "x".to_owned(),
                ty: Ty::I32,
            },
        ],
        ret: Ty::I32,
        more: Vec::new(),
        shape: None,
        body: vec![
            Stmt::If {
                cond: bin(BinOp::Lt, get(0), int(1), Ty::Bool),
                then: vec![Stmt::Return(Some(get(1)))],
                otherwise: Vec::new(),
            },
            Stmt::Set(LocalId(1), bin(BinOp::Add, get(1), int(1), Ty::I32)),
            Stmt::Return(Some(bin(BinOp::Add, get(1), call, Ty::I32))),
        ],
    };
    // `if (n < 1) return x; x = x + 1; i = 0; while (i < 2) { y = y + f(n - 1); i = i + 1; }
    // return y + x`: the copy runs twice in the same call, and must find `x` and `y`
    // at zero both times.
    let mut twice = function.clone();
    for name in ["y", "i"] {
        twice.locals.push(Local {
            name: name.to_owned(),
            ty: Ty::I32,
        });
    }
    let call = twice.body.pop().and_then(|last| match last {
        Stmt::Return(Some(Expr {
            kind: ExprKind::Binary(_, _, call),
            ..
        })) => Some(*call),
        _ => None,
    });
    twice.body.extend([
        Stmt::Set(LocalId(3), int(0)),
        Stmt::Loop {
            cond: Some(bin(BinOp::Lt, get(3), int(2), Ty::Bool)),
            body: vec![
                Stmt::Set(
                    LocalId(2),
                    bin(BinOp::Add, get(2), call.unwrap_or_else(|| int(0)), Ty::I32),
                ),
                Stmt::Set(LocalId(3), bin(BinOp::Add, get(3), int(1), Ty::I32)),
            ],
            step: Vec::new(),
        },
        Stmt::Return(Some(bin(BinOp::Add, get(2), get(1), Ty::I32))),
    ]);
    for (function, inputs) in [(function, -2..=40), (twice, -2..=12)] {
        let before = Module {
            globals: Vec::new(),
            functions: vec![function],
            data: Vec::new(),
        };
        assert_eq!(verify(&before), Ok(()));
        assert_ne!(optimized(&before), before, "nothing to check");
        for after in [tail_only(&before), optimized(&before)] {
            for n in inputs.clone() {
                let args = [Value::I32(n)];
                assert_eq!(
                    run(&after, FnId(0), &args),
                    run(&before, FnId(0), &args),
                    "{after}"
                );
            }
        }
    }
}

#[test]
fn integer_sign_flips_become_branchless_abs() {
    let edges = [i32::MIN, i32::MIN + 1, -7, -1, 0, 1, 7, i32::MAX];
    for cond in ["x < 0", "x <= 0", "0 > x", "0 >= x"] {
        let source = format!(
            "export fn f(x: i32): i32 {{\n  let y = x;\n  if ({}) y = -y;\n  return y;\n}}\n",
            cond.replace('x', "y")
        );
        let inputs: Vec<Vec<Value>> = edges.iter().map(|&n| vec![Value::I32(n)]).collect();
        let (_, after) = same_results(&source, &inputs);
        let text = after.to_string();
        assert!(
            text.contains("(i32.abs %1)") && !text.contains("if"),
            "{text}"
        );
    }
    let wide = "export fn f(x: i64): i64 {\n  let y = x;\n  if (y < 0) y = -y;\n  return y;\n}\n";
    let inputs: Vec<Vec<Value>> = [i64::MIN, -3, 0, 5, i64::MAX]
        .iter()
        .map(|&n| vec![Value::I64(n)])
        .collect();
    let (_, after) = same_results(wide, &inputs);
    assert!(after.to_string().contains("(i64.abs %1)"), "{after}");
}

#[test]
fn other_sign_tests_keep_their_branch() {
    for source in [
        // `-0.0` and NaN: `abs` would change them.
        "export fn f(x: f64): f64 {\n  let y = x;\n  if (y < 0.0) y = -y;\n  return y;\n}\n",
        // Another variable, another comparison, an `else`, a second statement.
        "export fn f(x: i32, z: i32): i32 {\n  let y = x;\n  if (z < 0) y = -y;\n  return y;\n}\n",
        "export fn f(x: i32): i32 {\n  let y = x;\n  if (y < 1) y = -y;\n  return y;\n}\n",
        "export fn f(x: i32): i32 {\n  let y = x;\n  if (y < 0) y = -y; else y = 1;\n  return y;\n}\n",
        "export fn f(x: i32): i32 {\n  let y = x;\n  if (y < 0) { y = -y; y = y + 1; }\n  return y;\n}\n",
    ] {
        let before = compile(source);
        assert_eq!(optimized(&before), before, "{source}");
    }
}

#[test]
fn doubling_becomes_an_exact_addition() {
    let source =
        "export fn f(x: f64, y: f32): f64 {\n  return 2.0 * x + (y * 2.0).toF64() * x;\n}\n";
    let mut inputs = Vec::new();
    for x in [
        0.0,
        -0.0,
        1.5,
        -3.25,
        f64::MAX,
        f64::MIN_POSITIVE,
        f64::INFINITY,
        f64::NAN,
    ] {
        for y in [0.0_f32, -0.0, 0.1, f32::MAX, f32::NEG_INFINITY, f32::NAN] {
            inputs.push(vec![Value::F64(x), Value::F32(y)]);
        }
    }
    let (_, after) = same_results(source, &inputs);
    let text = after.to_string();
    assert!(
        text.contains("(f64.+ %0 %0)") && text.contains("(f32.+ %1 %1)") && !text.contains("2.0"),
        "{text}"
    );
    // Integers, and a doubled expression rather than a variable, keep their product.
    for source in [
        "export fn f(x: i32): i32 {\n  return 2 * x;\n}\n",
        "export fn f(x: f64): f64 {\n  return 2.0 * (x + 1.0);\n}\n",
        "export fn f(x: f64): f64 {\n  return 3.0 * x;\n}\n",
    ] {
        let before = compile(source);
        assert_eq!(optimized(&before), before, "{source}");
    }
}

#[test]
fn invariant_values_leave_their_loop() {
    // `cy` depends on `py` only: it leaves the loop over `px`, not the one over `py`.
    let source = "export fn f(n: i32, scale: f64): f64 {\n  let total = 0.0;\n  for (let py = 0; py < n; py++) {\n    for (let px = 0; px < n; px++) {\n      const cy = py.toF64() * scale - 1.5;\n      total += cy + px.toF64();\n    }\n  }\n  return total;\n}\n";
    let inputs: Vec<Vec<Value>> = [(-1, 0.5), (0, 0.5), (1, 2.0), (7, 0.25), (30, -1.0)]
        .iter()
        .map(|&(n, s)| vec![Value::I32(n), Value::F64(s)])
        .collect();
    let (_, after) = same_results(source, &inputs);
    let text = after.to_string();
    let hoisted = text
        .find("(f64.- (f64.* (f64.from_i32")
        .unwrap_or(usize::MAX);
    let inner = text
        .match_indices("loop while")
        .nth(1)
        .map_or(0, |(i, _)| i);
    assert!(hoisted < inner, "{text}");
}

#[test]
fn values_that_could_change_stay_in_their_loop() {
    for source in [
        // It reads `i`, which the loop changes.
        "export fn f(n: i32): i32 {\n  let s = 0;\n  for (let i = 0; i < n; i++) { const k = i * 2; s += k; }\n  return s;\n}\n",
        // A division could trap even when the loop does not run.
        "export fn f(n: i32, d: i32): i32 {\n  let s = 0;\n  for (let i = 0; i < n; i++) { const k = 100 / d; s += k; }\n  return s;\n}\n",
        // A call could trap or loop forever.
        "export fn f(n: i32): i32 {\n  let s = 0;\n  for (let i = 0; i < n; i++) { const k = g(n); s += k; }\n  return s;\n}\nfn g(n: i32): i32 { return n; }\n",
        // Assigned twice in the loop.
        "export fn f(n: i32): i32 {\n  let s = 0;\n  let k = 0;\n  for (let i = 0; i < n; i++) { k = n + 1; s += k; k = 0; }\n  return s;\n}\n",
        // Read before its assignment in the body: the first turn sees the old value.
        "export fn f(n: i32): i32 {\n  let s = 0;\n  let k = 5;\n  for (let i = 0; i < n; i++) { s += k; k = n + 1; }\n  return s;\n}\n",
        // Read after the loop: a loop that does not run must leave it alone.
        "export fn f(n: i32): i32 {\n  let k = 5;\n  for (let i = 0; i < n; i++) { k = n + 1; }\n  return k;\n}\n",
    ] {
        let before = compile(source);
        let after = optimized(&before);
        // Decision 0064's n1 and n2 inline `g`, as they should: the shape is
        // the reference's only without them.
        if source.contains("fn g") && matches!(perasc_check::proto_inline().as_str(), "n1" | "n2") {
            assert!(!after.to_string().contains("call #"), "{after}");
            continue;
        }
        assert_eq!(after, before, "{source}\n{after}");
    }
}

/// Every pair of `(n, m)` in the ranges, as `i32` arguments.
fn pairs(ns: std::ops::RangeInclusive<i32>, ms: std::ops::RangeInclusive<i32>) -> Vec<Vec<Value>> {
    ns.flat_map(|n| ms.clone().map(move |m| vec![Value::I32(n), Value::I32(m)]))
        .collect()
}

fn checks(module: &Module) -> usize {
    module.to_string().matches("check_index").count()
}

#[test]
fn a_counted_loop_needs_no_check_on_the_array_it_counts() {
    let source = "export fn f(n: i32, m: i32): i32 {\n  let xs: Array<i32> = [];\n  for (let k = 0; k < n; k++) xs.push(k * m);\n  let total = 0;\n  for (let i = 0; i < xs.length; i++) {\n    if (xs[i] > 4) continue;\n    xs[i] = xs[i] + total;\n    total += xs[i];\n  }\n  return total;\n}\n";
    let (before, after) = same_results(source, &pairs(0..=6, -2..=3));
    assert_eq!(checks(&before), 4, "{before}");
    assert_eq!(checks(&after), 0, "{after}");
}

#[test]
fn another_array_is_guarded_once_and_the_loop_as_written_traps_the_same() {
    // `ys` may be shorter than `xs`: the original loop runs then, and traps at
    // the same index after the same writes.
    let source = "export fn f(n: i32, m: i32): i32 {\n  let xs: Array<i32> = [];\n  for (let k = 0; k < n; k++) xs.push(k);\n  let ys: Array<i32> = [];\n  for (let k = 0; k < m; k++) ys.push(k * 2);\n  let total = 0;\n  for (let i = 0; i < xs.length; i++) {\n    ys[i] = ys[i] + xs[i];\n    total = total * 3 + ys[i];\n  }\n  return total;\n}\n";
    let (_, after) = same_results(source, &pairs(0..=6, 0..=6));
    let text = after.to_string();
    assert!(text.contains("if (i32.>= (buf.len (borrow %"), "{text}");
}

#[test]
fn a_bound_that_is_not_a_length_is_guarded_and_nested_loops_inherit_the_proof() {
    let source = "export fn f(n: i32, m: i32): i32 {\n  let xs: Array<i32> = [];\n  for (let k = 0; k < m; k++) xs.push(k + 1);\n  let total = 0;\n  for (let i = 0; i < n; i++) {\n    for (let j = 0; j < n; j++) {\n      total += xs[i] * xs[j];\n    }\n    xs[i] = total % 7;\n  }\n  return total;\n}\n";
    let (_, after) = same_results(source, &pairs(-1..=5, 0..=5));
    let text = after.to_string();
    // One guard, on the outer loop; the inner loop of its fast copy needs none.
    assert_eq!(text.matches("if (i32.>=").count(), 1, "{text}");
}

/// A loop that starts at a local, as the job of a `parallel for` starts at
/// its `start`: the guard proves it at least zero too, and the loop as
/// written traps the same below zero.
#[test]
fn a_start_that_is_a_local_joins_the_guard() {
    let source = "export fn f(n: i32, m: i32): i32 {\n  let xs: Array<i32> = [];\n  for (let k = 0; k < 5; k++) xs.push(k + 1);\n  let total = 0;\n  const from = n - 2;\n  for (let i = from; i < m; i++) {\n    total = total * 3 + xs[i];\n  }\n  return total;\n}\n";
    let (before, after) = same_results(source, &pairs(0..=5, 0..=7));
    let text = after.to_string();
    assert!(text.contains("if (bool.&& (i32.>= %"), "{text}");
    assert!(
        checks(&after) >= checks(&before),
        "the loop as written keeps its checks"
    );
}

#[test]
fn loops_that_change_a_length_assign_the_index_or_call_keep_their_checks() {
    for source in [
        // `push` in the body: the length changes.
        "export fn f(n: i32, m: i32): i32 {\n  let xs: Array<i32> = [];\n  for (let k = 0; k < m; k++) xs.push(k);\n  let total = 0;\n  for (let i = 0; i < n; i++) {\n    total += xs[i];\n    xs.push(i);\n  }\n  return total;\n}\n",
        // The index moves in the body (by `n`, at least 0: a loop that ends).
        "export fn f(n: i32, m: i32): i32 {\n  let xs: Array<i32> = [];\n  for (let k = 0; k < m; k++) xs.push(k);\n  let total = 0;\n  for (let i = 0; i < xs.length; i++) {\n    total += xs[i];\n    i += n;\n  }\n  return total;\n}\n",
        // A start below zero.
        "export fn f(n: i32, m: i32): i32 {\n  let xs: Array<i32> = [];\n  for (let k = 0; k < m; k++) xs.push(k);\n  let total = 0;\n  for (let i = -1; i < xs.length; i++) {\n    total += xs[i] + n;\n  }\n  return total;\n}\n",
        // A call, which could take the array `inout` and shorten it.
        "fn g(xs: inout Array<i32>): void {\n  xs.pop();\n}\nexport fn f(n: i32, m: i32): i32 {\n  let xs: Array<i32> = [];\n  for (let k = 0; k < m; k++) xs.push(k);\n  let total = 0;\n  for (let i = 0; i < n; i++) {\n    total += xs[i];\n    g(&xs);\n  }\n  return total;\n}\n",
    ] {
        let (before, after) = same_results(source, &pairs(0..=5, 0..=6));
        assert_eq!(checks(&after), checks(&before), "{after}");
        // Not versioned either: a fast copy beside the loop as written would
        // keep the count of checks and lose them (decision 0049, M027).
        let loops = |m: &Module| m.to_string().matches("loop while").count();
        assert_eq!(loops(&after), loops(&before), "{after}");
    }
}

/// Decisions 0051 and 0064: calls in a loop to small functions that give several
/// results, write a lent buffer, return early, trap and take arguments with
/// effects whose order counts. Every result and every trap is the program's
/// as written, under every option; under one that inlines, the loop's calls
/// are gone.
#[test]
fn leaves_inlined_keep_every_result_and_every_trap() {
    let source = "export fn f(n: i32, m: i32): i32 {\n  let xs: Array<i32> = [0, 0, 0, 0, 0];\n  let acc = 0;\n  for (let i = 0; i < n; i++) {\n    const p = pair(bump(i), bump(m - i));\n    put(&xs, (p.a + p.b + i) % 7, p.a - p.b);\n    acc += twice(i, m) + p.a * 3 + p.b + xs[i % 5];\n  }\n  return acc + tally;\n}\nstruct P {\n  a: i32;\n  b: i32;\n}\nlet tally = 0;\nfn bump(k: i32): i32 {\n  tally = tally * 3 + k;\n  return tally % 101;\n}\nfn pair(x: i32, y: i32): P {\n  if (x > y) {\n    return P(y, x);\n  }\n  return P(x, y - x / (y - 7));\n}\nfn put(xs: inout Array<i32>, k: i32, v: i32): void {\n  xs[k] = v;\n}\nfn twice(x: i32, y: i32): i32 {\n  return x * 2 + y;\n}\n";
    let (before, after) = same_results(source, &pairs(0..=6, -3..=12));
    let traps = pairs(0..=6, -3..=12)
        .iter()
        .filter(|args| run(&before, FnId(0), args).is_err())
        .count();
    assert!(traps > 0, "some inputs trap, by an index and by a division");
    let calls_in_f = |m: &Module| {
        let text = m.to_string();
        let f = text.split("fn bump").next().unwrap_or("").to_owned();
        f.matches("call #").count()
    };
    assert_eq!(calls_in_f(&before), 5, "{before}");
    // `optimize` alone: n3 runs where the driver measures the module.
    let expected = match perasc_check::proto_inline().as_str() {
        "n1" | "n2" => 0,
        _ => 5,
    };
    assert_eq!(calls_in_f(&after), expected, "{after}");
}

/// Decisions 0051 and 0064: a variable a leaf reads before it writes it reads zero at
/// each call, and so in each copy. No source makes one (lowering assigns a
/// variable where it is declared): the assignment is taken out of the IR.
#[test]
fn a_leaf_copied_in_a_loop_reads_its_variables_as_zero_again() {
    let source = "export fn f(n: i32, m: i32): i32 {\n  let acc = 0;\n  for (let i = 0; i < n; i++) {\n    acc = acc * 7 + g(i % 2 == m % 2);\n  }\n  return acc;\n}\nfn g(c: bool): i32 {\n  let v = 0;\n  if (c) {\n    v = 5;\n  }\n  return v + 1;\n}\n";
    let mut before = compile(source);
    let g = &mut before.functions[1];
    assert!(
        matches!(g.body.first(), Some(crate::Stmt::Set(..))),
        "{before}"
    );
    g.body.remove(0);
    assert_eq!(verify(&before), Ok(()));
    let after = optimized(&before);
    for args in pairs(0..=6, 0..=3) {
        let expected = run(&before, FnId(0), &args);
        assert_eq!(run(&after, FnId(0), &args), expected, "{args:?}\n{after}");
    }
}

/// `t1, t2 = call …; x = t1; y = t2` made `x, y = call …`, in every loop.
fn merge(stmts: &mut Vec<crate::Stmt>) -> usize {
    use crate::{ExprKind, Stmt};
    let mut merged = 0;
    let mut i = 0;
    while i < stmts.len() {
        if let Stmt::Loop { body, .. } = &mut stmts[i] {
            merged += merge(body);
        }
        let copies = match (stmts.get(i), stmts.get(i + 1), stmts.get(i + 2)) {
            (
                Some(Stmt::CallMany { targets, .. }),
                Some(Stmt::Set(first, one)),
                Some(Stmt::Set(second, two)),
            ) if matches!((&one.kind, &two.kind), (ExprKind::Local(t1), ExprKind::Local(t2))
                if targets.as_slice() == [*t1, *t2]) =>
            {
                Some((*first, *second))
            }
            _ => None,
        };
        if let Some((first, second)) = copies {
            if let Some(Stmt::CallMany { targets, .. }) = stmts.get_mut(i) {
                *targets = vec![first, second];
            }
            stmts.drain(i + 1..i + 3);
            merged += 1;
        }
        i += 1;
    }
    merged
}

/// Decisions 0051 and 0064: a call whose targets are its own arguments, crossed, as
/// `a, b = flip(a, b)`. Lowering writes such a call into temporaries, then
/// copies them: the copies are taken out of the IR, and a target must not
/// take a parameter's place in the copy of the leaf.
#[test]
fn a_leaf_whose_targets_are_its_arguments_reads_them_before_it_writes_them() {
    let source = "export fn f(n: i32, m: i32): i32 {\n  let w = Duo(n, m);\n  let acc = 0;\n  for (let j = 0; j < 3; j++) {\n    w = flip(w);\n    acc = acc * 5 + w.lo * 3 + w.hi;\n  }\n  return acc;\n}\nstruct Duo {\n  lo: i32;\n  hi: i32;\n}\nfn flip(p: Duo): Duo {\n  return Duo(p.hi + 1, p.lo);\n}\n";
    let mut before = compile(source);
    assert_eq!(merge(&mut before.functions[0].body), 1, "{before}");
    assert_eq!(verify(&before), Ok(()));
    let after = optimized(&before);
    for args in pairs(-2..=4, -3..=3) {
        let expected = run(&before, FnId(0), &args);
        assert_eq!(run(&after, FnId(0), &args), expected, "{args:?}\n{after}");
    }
}

/// Decision 0064's n3: every leaf kept when the module never grows, none when
/// each trial grows it; every result and every trap the program's either way,
/// and a leaf nothing names any more made a stub.
#[test]
fn leaves_kept_by_size_keep_every_result_and_every_trap() {
    let source = "export fn f(n: i32, m: i32): i32 {\n  let acc = 0;\n  for (let i = 0; i < n; i++) {\n    acc += twice(i, m) + half(acc, i - 3);\n  }\n  return acc + twice(m, n);\n}\nfn twice(x: i32, y: i32): i32 {\n  return x * 2 + y;\n}\nfn half(x: i32, d: i32): i32 {\n  return x / d;\n}\n";
    let before = compile(source);
    let n3 = perasc_check::proto_inline() == "n3";
    let inputs = pairs(0..=6, -3..=4);
    assert!(
        inputs
            .iter()
            .any(|args| run(&before, FnId(0), args).is_err()),
        "some inputs trap, by a division"
    );
    let calls = |m: &Module| {
        let text = m.to_string();
        let f = text.split("fn twice").next().unwrap_or("").to_owned();
        f.matches("call #").count()
    };
    // A size that never grows: every leaf kept.
    let mut all = before.clone();
    crate::leaves::inline_leaves_sized(&mut all, &|_| 0);
    assert_eq!(verify(&all), Ok(()));
    assert_eq!(calls(&all), if n3 { 0 } else { 3 }, "{all}");
    if n3 {
        let stub = &all.functions[1].body;
        assert!(
            matches!(stub.as_slice(), [crate::Stmt::Return(Some(_))]),
            "{all}"
        );
    }
    // A size that grows at each trial: none kept.
    let count = std::cell::Cell::new(0_usize);
    let mut none = before.clone();
    crate::leaves::inline_leaves_sized(&mut none, &|_| {
        count.set(count.get() + 1);
        count.get()
    });
    assert_eq!(none, before);
    for module in [&all, &none] {
        let after = optimized(module);
        for args in &inputs {
            let expected = run(&before, FnId(0), args);
            assert_eq!(run(&after, FnId(0), args), expected, "{args:?}\n{after}");
        }
    }
}
