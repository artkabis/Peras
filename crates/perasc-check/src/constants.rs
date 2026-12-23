//! The constants a program names without declaring them (decisions 0035 and
//! 0085): JavaScript's `Math.PI`, `Infinity` and `Number.EPSILON`, and the
//! limits of an integer type, `i32.MAX`.

use crate::ty::IntTy;

/// The value of a constant named in the program.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Constant {
    /// A number of JavaScript, an `f64`, or, for `Infinity` and `NaN`, the
    /// float its place asks for.
    Float(f64),
    /// The largest value of an integer type.
    Max(IntTy),
    /// The smallest.
    Min(IntTy),
}

/// `Infinity` and `NaN`, written alone.
#[must_use]
pub fn alone(name: &str) -> Option<f64> {
    match name {
        "Infinity" => Some(f64::INFINITY),
        "NaN" => Some(f64::NAN),
        _ => None,
    }
}

/// `owner.name`.
#[must_use]
pub fn member(owner: &str, name: &str) -> Option<Constant> {
    use std::f64::consts as c;
    let value = match (owner, name) {
        ("Math", "PI") => c::PI,
        ("Math", "E") => c::E,
        ("Math", "LN2") => c::LN_2,
        ("Math", "LN10") => c::LN_10,
        ("Math", "LOG2E") => c::LOG2_E,
        ("Math", "LOG10E") => c::LOG10_E,
        ("Math", "SQRT2") => c::SQRT_2,
        ("Math", "SQRT1_2") => c::FRAC_1_SQRT_2,
        ("Number", "EPSILON") => f64::EPSILON,
        ("Number", "MAX_VALUE") => f64::MAX,
        ("Number", "MIN_VALUE") => 5e-324,
        ("Number", "MAX_SAFE_INTEGER") => 9_007_199_254_740_991.0,
        ("Number", "MIN_SAFE_INTEGER") => -9_007_199_254_740_991.0,
        (_, "MAX") => return int(owner).map(Constant::Max),
        (_, "MIN") => return int(owner).map(Constant::Min),
        _ => return None,
    };
    Some(Constant::Float(value))
}

/// The integer type `name` names.
fn int(name: &str) -> Option<IntTy> {
    [
        IntTy::I8,
        IntTy::I16,
        IntTy::I32,
        IntTy::I64,
        IntTy::U8,
        IntTy::U16,
        IntTy::U32,
        IntTy::U64,
    ]
    .into_iter()
    .find(|t| t.name() == name)
}
