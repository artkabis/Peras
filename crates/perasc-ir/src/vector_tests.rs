//! Decision 0078, prototype: vectors written by hand, lowered and run in the
//! interpreter, each result the one the same lanes give one by one.

use crate::interp::{Trap, Value, run_with_heap};
use crate::{FnId, Module, lower, verify};

fn compile(source: &str) -> Module {
    let parsed = perasc_syntax::parse(source);
    assert_eq!(parsed.diagnostics, [], "syntax errors");
    let analysis = perasc_check::analyze(&parsed.ast, source);
    assert_eq!(analysis.diagnostics, [], "check errors");
    let module = lower(&parsed.ast, &analysis).unwrap_or_else(|e| unreachable!("{e:#?}"));
    assert_eq!(verify(&module), Ok(()), "{module}");
    module
}

fn run(source: &str, args: &[Value]) -> Result<Value, Trap> {
    let module = compile(source);
    run_with_heap(&module, FnId(0), args).map(|(v, _)| v)
}

#[test]
fn lanes_are_computed_one_by_one() {
    let source = "export fn f(k: i32): i32 {\n  \
        const v = (i32x4(1, -2, 3, -4) * i32x4.splat(k) + i32x4(10, 20, 30, 40)) >> 1;\n  \
        const m = v.max(i32x4.splat(0)).min(i32x4.splat(14));\n  \
        return m.lane(0) * 1000 + m.lane(1) * 100 + m.lane(2) + (-m).lane(3);\n}\n";
    // k = 3: (13, 14, 39, 28) >> 1 = (6, 7, 19, 14), clamped (6, 7, 14, 14).
    assert_eq!(
        run(source, &[Value::I32(3)]),
        Ok(Value::I32(6000 + 700 + 14 - 14))
    );
}

#[test]
fn a_sum_adds_the_lanes_in_order() {
    // In f32, ((1e8 + 1) + -1e8) + 1 is 1, where (1e8 + -1e8) + (1 + 1) is 2.
    let source = "export fn f(): f32 {\n  \
        const v = f32x4(100000000.0, 1.0, -100000000.0, 1.0);\n  \
        return v.sum();\n}\n";
    assert_eq!(run(source, &[]), Ok(Value::F32(1.0)));
}

#[test]
fn an_array_is_read_and_written_four_at_once() {
    let source = "export fn f(n: i32): i32 {\n  \
        let xs: Array<i32> = [];\n  \
        for (let i = 0; i < n; i++) {\n    xs.push(i);\n  }\n  \
        xs.setVec4(2, xs.vec4(0) + xs.vec4(4));\n  \
        return xs[2] * 1000 + xs[3] * 100 + xs[4] * 10 + xs[5];\n}\n";
    // (0+4, 1+5, 2+6, 3+7) at 2..5.
    assert_eq!(
        run(source, &[Value::I32(8)]),
        Ok(Value::I32(4000 + 600 + 80 + 10))
    );
}

#[test]
fn a_read_past_the_end_stops_as_an_element_does() {
    let source = "export fn f(n: i32): f64 {\n  \
        let xs: Array<f64> = [];\n  \
        for (let i = 0; i < n; i++) {\n    xs.push(1.5);\n  }\n  \
        return xs.vec2(n - 1).lane(0);\n}\n";
    assert_eq!(run(source, &[Value::I32(4)]), Err(Trap::Bounds));
    assert_eq!(run(source, &[Value::I32(1)]), Err(Trap::Bounds));
}
