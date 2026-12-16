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

/// `f32x4.min` and its kind: NaN if either is, and -0 below +0.
fn fmin<T: Float>(a: T, b: T) -> T {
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

fn fmax<T: Float>(a: T, b: T) -> T {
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

trait Float: Copy + PartialOrd {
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
        (VecOp::Neg(lanes), [Value::V128(v)]) => {
            let out: Vec<Value> = unpack(lanes, *v)
                .into_iter()
                .map(|x| match x {
                    Value::F32(f) => Value::F32(-f),
                    Value::F64(f) => Value::F64(-f),
                    Value::I32(i) => Value::I32(i.wrapping_neg()),
                    other => other,
                })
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
