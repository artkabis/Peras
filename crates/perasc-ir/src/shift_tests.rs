//! Decision 0079, prototype: `>>>` lowered and run in the interpreter, the
//! bits shifted in as zeros, as TypeScript computes them.

use crate::interp::{Value, run_with_heap};
use crate::{FnId, lower, verify};

fn run(source: &str, args: &[Value]) -> Value {
    let parsed = perasc_syntax::parse(source);
    assert_eq!(parsed.diagnostics, [], "syntax errors");
    let analysis = perasc_check::analyze(&parsed.ast, source);
    assert_eq!(analysis.diagnostics, [], "check errors");
    let module = lower(&parsed.ast, &analysis).unwrap_or_else(|e| unreachable!("{e:#?}"));
    assert_eq!(verify(&module), Ok(()), "{module}");
    run_with_heap(&module, FnId(0), args).map_or_else(|t| unreachable!("{t:?}"), |(v, _)| v)
}

#[test]
fn the_bits_come_in_as_zeros() {
    // -1 >>> 28 is 15, where -1 >> 28 is -1; a u32 is held in an i32's bits.
    let source = "export fn f(x: i32): i32 {\n  return (x >>> 28).toI32() * 100 + (x >> 28);\n}\n";
    assert_eq!(run(source, &[Value::I32(-1)]), Value::I32(1500 - 1));
    let wide = "export fn f(x: i64): i64 {\n  return (x >>> 60).toI64();\n}\n";
    assert_eq!(run(wide, &[Value::I64(-1)]), Value::I64(15));
}
