//! The interpreter's vectors (decision 0078, prototype): each operation as
//! WebAssembly's SIMD computes it, lane by lane, lane 0 in the low bits.

use super::Value;
use crate::{BinOp, Lanes, VecOp};

/// The lanes of a vector as values of its lane type.
pub fn unpack(lanes: Lanes, v: u128) -> Vec<Value> {
    match lanes {
        Lanes::F32x4 => (0..4)
            .map(|k| Value::F32(f32::from_bits(bits32(v, k))))
            .collect(),
        Lanes::I32x4 => (0..4)
            .map(|k| Value::I32(bits32(v, k).cast_signed()))
            .collect(),
        Lanes::F64x2 => (0..2)
            .map(|k| Value::F64(f64::from_bits(bits64(v, k))))
            .collect(),
    }
}

/// A vector made of values of its lane type, in order.
pub fn pack(lanes: Lanes, values: &[Value]) -> u128 {
    let mut v = 0u128;
    for (k, value) in values.iter().enumerate() {
        let (bits, width) = match (lanes, value) {
            (Lanes::F32x4, Value::F32(x)) => (u128::from(x.to_bits()), 32),
            (Lanes::I32x4, Value::I32(x)) => (u128::from(x.cast_unsigned()), 32),
            (Lanes::F64x2, Value::F64(x)) => (u128::from(x.to_bits()), 64),
            _ => (0, 32),
        };
        v |= bits << (k * width);
    }
    v
}

fn bits32(v: u128, k: usize) -> u32 {
    ((v >> (32 * k)) & 0xffff_ffff) as u32
}

fn bits64(v: u128, k: usize) -> u64 {
    ((v >> (64 * k)) & 0xffff_ffff_ffff_ffff) as u64
}

/// `f64.min`, `f32x4.min` and their kind: NaN if either is, and -0 below +0.
pub(crate) fn fmin<T: Float>(a: T, b: T) -> T {
    if a.nan() || b.nan() {
        T::quiet_nan()
    } else if a.zero() && b.zero() {
        if a.negative() { a } else { b }
    } else if a < b {
        a
    } else {
        b
    }
}

pub(crate) fn fmax<T: Float>(a: T, b: T) -> T {
    if a.nan() || b.nan() {
        T::quiet_nan()
    } else if a.zero() && b.zero() {
        if a.negative() { b } else { a }
    } else if a > b {
        a
    } else {
        b
    }
}

pub(crate) trait Float: Copy + PartialOrd {
    fn nan(self) -> bool;
    fn zero(self) -> bool;
    fn negative(self) -> bool;
    fn quiet_nan() -> Self;
}

impl Float for f32 {
    fn nan(self) -> bool {
        self.is_nan()
    }
    fn zero(self) -> bool {
        self == 0.0
    }
    fn negative(self) -> bool {
        self.is_sign_negative()
    }
    fn quiet_nan() -> Self {
        Self::NAN
    }
}

impl Float for f64 {
    fn nan(self) -> bool {
        self.is_nan()
    }
    fn zero(self) -> bool {
        self == 0.0
    }
    fn negative(self) -> bool {
        self.is_sign_negative()
    }
    fn quiet_nan() -> Self {
        Self::NAN
    }
}

/// A lane converted: `as` truncates, saturates and makes NaN 0, as
/// `i32x4.trunc_sat_f32x4_s` does, and rounds an `i32` to the nearest `f32`,
/// as `f32x4.convert_i32x4_s` does.
#[allow(clippy::cast_possible_truncation, clippy::cast_precision_loss)]
fn convert(x: Value) -> Value {
    match x {
        Value::F32(f) => Value::I32(f as i32),
        Value::I32(i) => Value::F32(i as f32),
        other => other,
    }
}

/// Two lanes compared, as WebAssembly's SIMD compares them: NaN equal to
/// nothing.
fn compare(test: BinOp, x: Value, y: Value) -> bool {
    let order = match (x, y) {
        (Value::F32(a), Value::F32(b)) => a.partial_cmp(&b),
        (Value::I32(a), Value::I32(b)) => Some(a.cmp(&b)),
        _ => None,
    };
    match (test, order) {
        (BinOp::Ne, None) => true,
        (BinOp::Eq, Some(o)) => o.is_eq(),
        (BinOp::Ne, Some(o)) => o.is_ne(),
        (BinOp::Lt, Some(o)) => o.is_lt(),
        (BinOp::Le, Some(o)) => o.is_le(),
        (BinOp::Gt, Some(o)) => o.is_gt(),
        (BinOp::Ge, Some(o)) => o.is_ge(),
        _ => false,
    }
}

/// One lane, negated, its absolute value or its square root, as WebAssembly
/// computes them.
fn lane1(op: VecOp, x: Value) -> Value {
    match (op, x) {
        (VecOp::Neg(_), Value::F32(f)) => Value::F32(-f),
        (VecOp::Neg(_), Value::F64(f)) => Value::F64(-f),
        (VecOp::Neg(_), Value::I32(i)) => Value::I32(i.wrapping_neg()),
        (VecOp::Abs(_), Value::F32(f)) => Value::F32(f.abs()),
        (VecOp::Abs(_), Value::F64(f)) => Value::F64(f.abs()),
        (VecOp::Abs(_), Value::I32(i)) => Value::I32(i.wrapping_abs()),
        (VecOp::Sqrt(_), Value::F32(f)) => Value::F32(f.sqrt()),
        (VecOp::Sqrt(_), Value::F64(f)) => Value::F64(f.sqrt()),
        (_, other) => other,
    }
}

/// Two lanes combined.
fn lane2(op: VecOp, a: Value, b: Value) -> Value {
    match (op, a, b) {
        (VecOp::Bin(_, BinOp::Add), Value::F32(x), Value::F32(y)) => Value::F32(x + y),
        (VecOp::Bin(_, BinOp::Sub), Value::F32(x), Value::F32(y)) => Value::F32(x - y),
        (VecOp::Bin(_, BinOp::Mul), Value::F32(x), Value::F32(y)) => Value::F32(x * y),
        (VecOp::Bin(_, BinOp::Div), Value::F32(x), Value::F32(y)) => Value::F32(x / y),
        (VecOp::Min(_), Value::F32(x), Value::F32(y)) => Value::F32(fmin(x, y)),
        (VecOp::Max(_), Value::F32(x), Value::F32(y)) => Value::F32(fmax(x, y)),
        (VecOp::Bin(_, BinOp::Add), Value::F64(x), Value::F64(y)) => Value::F64(x + y),
        (VecOp::Bin(_, BinOp::Sub), Value::F64(x), Value::F64(y)) => Value::F64(x - y),
        (VecOp::Bin(_, BinOp::Mul), Value::F64(x), Value::F64(y)) => Value::F64(x * y),
        (VecOp::Bin(_, BinOp::Div), Value::F64(x), Value::F64(y)) => Value::F64(x / y),
        (VecOp::Min(_), Value::F64(x), Value::F64(y)) => Value::F64(fmin(x, y)),
        (VecOp::Max(_), Value::F64(x), Value::F64(y)) => Value::F64(fmax(x, y)),
        (VecOp::Bin(_, BinOp::Add), Value::I32(x), Value::I32(y)) => Value::I32(x.wrapping_add(y)),
        (VecOp::Bin(_, BinOp::Sub), Value::I32(x), Value::I32(y)) => Value::I32(x.wrapping_sub(y)),
        (VecOp::Bin(_, BinOp::Mul), Value::I32(x), Value::I32(y)) => Value::I32(x.wrapping_mul(y)),
        (VecOp::Bin(_, BinOp::BitAnd), Value::I32(x), Value::I32(y)) => Value::I32(x & y),
        (VecOp::Bin(_, BinOp::BitOr), Value::I32(x), Value::I32(y)) => Value::I32(x | y),
        (VecOp::Bin(_, BinOp::BitXor), Value::I32(x), Value::I32(y)) => Value::I32(x ^ y),
        (VecOp::Min(_), Value::I32(x), Value::I32(y)) => Value::I32(x.min(y)),
        (VecOp::Max(_), Value::I32(x), Value::I32(y)) => Value::I32(x.max(y)),
        (VecOp::Shift(_, BinOp::Shl), Value::I32(x), Value::I32(n)) => {
            Value::I32(x.wrapping_shl(n.cast_unsigned() & 31))
        }
        (VecOp::Shift(_, BinOp::Shr), Value::I32(x), Value::I32(n)) => {
            Value::I32(x.wrapping_shr(n.cast_unsigned() & 31))
        }
        _ => Value::Void,
    }
}

/// An operation that reads no memory, or `None` when its operands do not
/// fit it.
pub fn compute(op: VecOp, values: &[Value]) -> Option<Value> {
    Some(match (op, values) {
        (VecOp::Splat(lanes), [x]) => {
            let all = vec![*x; lanes.count() as usize];
            Value::V128(pack(lanes, &all))
        }
        (VecOp::Make(lanes), all) => Value::V128(pack(lanes, all)),
        (VecOp::Lane(lanes, k), [Value::V128(v)]) => *unpack(lanes, *v).get(usize::from(k))?,
        (VecOp::Cmp(lanes, test), [Value::V128(a), Value::V128(b)]) => {
            let out: Vec<Value> = unpack(lanes, *a)
                .into_iter()
                .zip(unpack(lanes, *b))
                .map(|(x, y)| Value::I32(if compare(test, x, y) { -1 } else { 0 }))
                .collect();
            Value::V128(pack(Lanes::I32x4, &out))
        }
        (VecOp::Select, [Value::V128(a), Value::V128(b), Value::V128(m)]) => {
            let mut mask = 0u128;
            for (k, lane) in unpack(Lanes::I32x4, *m).into_iter().enumerate() {
                if lane != Value::I32(0) {
                    mask |= 0xFFFF_FFFFu128 << (32 * k);
                }
            }
            Value::V128((a & mask) | (b & !mask))
        }
        (VecOp::Convert(from), [Value::V128(v)]) => {
            let to = if from == Lanes::F32x4 {
                Lanes::I32x4
            } else {
                Lanes::F32x4
            };
            let out: Vec<Value> = unpack(from, *v).into_iter().map(convert).collect();
            Value::V128(pack(to, &out))
        }
        (VecOp::Neg(lanes) | VecOp::Abs(lanes) | VecOp::Sqrt(lanes), [Value::V128(v)]) => {
            let out: Vec<Value> = unpack(lanes, *v)
                .into_iter()
                .map(|x| lane1(op, x))
                .collect();
            Value::V128(pack(lanes, &out))
        }
        (VecOp::Shift(lanes, _), [Value::V128(v), n @ Value::I32(_)]) => {
            let out: Vec<Value> = unpack(lanes, *v)
                .into_iter()
                .map(|x| lane2(op, x, *n))
                .collect();
            Value::V128(pack(lanes, &out))
        }
        (
            VecOp::Bin(lanes, _) | VecOp::Min(lanes) | VecOp::Max(lanes),
            [Value::V128(a), Value::V128(b)],
        ) => {
            let out: Vec<Value> = unpack(lanes, *a)
                .into_iter()
                .zip(unpack(lanes, *b))
                .map(|(x, y)| lane2(op, x, y))
                .collect();
            Value::V128(pack(lanes, &out))
        }
        _ => return None,
    })
}
