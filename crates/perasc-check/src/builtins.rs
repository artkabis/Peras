//! Fields and methods the language provides on its built-in types.
//!
//! Numbers convert explicitly (`x.toF64()`), as the spec requires, and expose
//! checked and wrapping arithmetic; arrays and strings have a `length`, maps
//! and sets a `size`.

use crate::ty::{FloatTy, IntTy, Ty, VecTy};

/// A method: parameter types and return type.
pub struct Method {
    /// Parameter types, after the receiver.
    pub params: Vec<Ty>,
    /// The result type.
    pub ret: Ty,
}

const CONVERSIONS: [(&str, Ty); 10] = [
    ("toI8", Ty::Int(IntTy::I8)),
    ("toI16", Ty::Int(IntTy::I16)),
    ("toI32", Ty::Int(IntTy::I32)),
    ("toI64", Ty::Int(IntTy::I64)),
    ("toU8", Ty::Int(IntTy::U8)),
    ("toU16", Ty::Int(IntTy::U16)),
    ("toU32", Ty::Int(IntTy::U32)),
    ("toU64", Ty::Int(IntTy::U64)),
    ("toF32", Ty::Float(FloatTy::F32)),
    ("toF64", Ty::Float(FloatTy::F64)),
];

/// The methods of a float that are functions of JavaScript's `Math` of one
/// number, under the same name.
pub const MATH: [&str; 25] = [
    "sqrt", "floor", "ceil", "round", "trunc", "sign", "cbrt", "sin", "cos", "tan", "asin", "acos",
    "atan", "sinh", "cosh", "tanh", "asinh", "acosh", "atanh", "exp", "expm1", "log", "log1p",
    "log2", "log10",
];
/// The methods of floats with a second operand of the same type.
/// The tests of a float (decision 0085).
pub const FLOAT_TESTS: [&str; 2] = ["isNaN", "isFinite"];

const FLOAT_BINARY: [&str; 3] = ["pow", "atan2", "hypot"];
const WRAPPING: [&str; 3] = ["wrappingAdd", "wrappingSub", "wrappingMul"];
const CHECKED: [&str; 3] = ["checkedAdd", "checkedSub", "checkedMul"];

/// The type of a field, for the built-in types that have fields.
#[must_use]
pub fn field(receiver: &Ty, name: &str) -> Option<Ty> {
    match (receiver, name) {
        (Ty::Array(_) | Ty::String, "length") | (Ty::Map(..) | Ty::Set(_), "size") => {
            Some(Ty::Int(IntTy::I32))
        }
        _ => None,
    }
}

/// Whether a method converts a number to another type, as `toF64`.
#[must_use]
pub fn is_conversion(name: &str) -> bool {
    CONVERSIONS.iter().any(|(n, _)| *n == name)
}

/// `x.isNaN()` or `x.isFinite()` of a float (decision 0085).
fn float_test(me: &Ty, name: &str) -> Option<Method> {
    (me.is_float() && FLOAT_TESTS.contains(&name)).then(|| Method {
        params: Vec::new(),
        ret: Ty::Bool,
    })
}

/// A method of a built-in type.
#[must_use]
pub fn method(receiver: &Ty, name: &str) -> Option<Method> {
    let me = receiver.clone().defaulted();
    let simple = |ret: Ty| {
        Some(Method {
            params: Vec::new(),
            ret,
        })
    };
    if let Some(m) = vector_method(&me, name).or_else(|| float_test(&me, name)) {
        return Some(m);
    }
    match &me {
        Ty::Int(_) | Ty::Float(_) => {
            if let Some((_, target)) = CONVERSIONS.iter().find(|(n, _)| *n == name) {
                return simple(target.clone());
            }
            if name == "abs" || me.is_float() && (name == "roundEven" || MATH.contains(&name)) {
                return simple(me);
            }
            if me.is_float() && FLOAT_BINARY.contains(&name) {
                return Some(Method {
                    params: vec![me.clone()],
                    ret: me,
                });
            }
            if me.is_integer() && WRAPPING.contains(&name) {
                return Some(Method {
                    params: vec![me.clone()],
                    ret: me,
                });
            }
            if name == "toString" {
                return simple(Ty::String);
            }
            // `x.toFixed(2)`: as JavaScript writes a `number`; an `i64` is a
            // `bigint` there, which has none.
            if name == "toFixed" && !matches!(me, Ty::Int(IntTy::I64 | IntTy::U64)) {
                return Some(Method {
                    params: vec![Ty::Int(IntTy::I32)],
                    ret: Ty::String,
                });
            }
            if me.is_integer() && CHECKED.contains(&name) {
                return Some(Method {
                    params: vec![me.clone()],
                    ret: Ty::Option(Box::new(me)),
                });
            }
            None
        }
        Ty::Array(element) => match name {
            "push" | "unshift" => Some(Method {
                params: vec![(**element).clone()],
                ret: Ty::Void,
            }),
            "pop" | "shift" => simple(Ty::Option(element.clone())),
            "copy" => simple(me.clone()),
            // The text these bytes write, `None` when they are not UTF-8.
            "toText" if **element == Ty::Int(IntTy::U8) => simple(Ty::Option(Box::new(Ty::String))),
            // The strings of an array, joined.
            "join" if **element == Ty::String => Some(Method {
                params: vec![Ty::String],
                ret: Ty::String,
            }),
            // `part`, decision 0031's option p2: the part of a turn of
            // `parallel for`, a view the code generation checks.
            "slice" | "part" => Some(Method {
                params: vec![Ty::Int(IntTy::I32), Ty::Int(IntTy::I32)],
                ret: me.clone(),
            }),
            "concat" => Some(Method {
                params: vec![me.clone()],
                ret: me.clone(),
            }),
            "reverse" => simple(Ty::Void),
            "sort" if sortable(element) => simple(Ty::Void),
            "includes" if searchable(element) => Some(Method {
                params: vec![(**element).clone()],
                ret: Ty::Bool,
            }),
            "indexOf" if searchable(element) => Some(Method {
                params: vec![(**element).clone()],
                ret: Ty::Int(IntTy::I32),
            }),
            _ => None,
        },
        Ty::Bool if name == "toString" => simple(Ty::String),
        Ty::String => string_method(name),
        Ty::Map(..) | Ty::Set(_) => collection_method(&me, name),
        Ty::Result(ok, _) => match name {
            "isOk" | "isErr" => simple(Ty::Bool),
            "unwrapOr" => Some(Method {
                params: vec![(**ok).clone()],
                ret: (**ok).clone(),
            }),
            _ => None,
        },
        Ty::Option(inner) => match name {
            "isSome" | "isNone" => simple(Ty::Bool),
            "unwrapOr" => Some(Method {
                params: vec![(**inner).clone()],
                ret: (**inner).clone(),
            }),
            _ => None,
        },
        _ => None,
    }
}

/// A method of `Map` or `Set`.
fn collection_method(me: &Ty, name: &str) -> Option<Method> {
    let (params, ret) = match me {
        Ty::Map(key, value) => match name {
            "set" => (vec![(**key).clone(), (**value).clone()], Ty::Void),
            "get" => (vec![(**key).clone()], Ty::Option(value.clone())),
            "has" | "delete" => (vec![(**key).clone()], Ty::Bool),
            "clear" => (Vec::new(), Ty::Void),
            "copy" => (Vec::new(), me.clone()),
            _ => return None,
        },
        Ty::Set(element) => match name {
            "add" => (vec![(**element).clone()], Ty::Void),
            "has" | "delete" => (vec![(**element).clone()], Ty::Bool),
            "clear" => (Vec::new(), Ty::Void),
            "copy" => (Vec::new(), me.clone()),
            _ => return None,
        },
        _ => return None,
    };
    Some(Method { params, ret })
}

/// Whether `sort()` orders elements of this type: integers and floats.
const fn sortable(element: &Ty) -> bool {
    matches!(
        element,
        Ty::Int(_) | Ty::Float(_) | Ty::IntLit | Ty::FloatLit
    )
}

/// Whether `includes` and `indexOf` find elements of this type: numbers,
/// booleans and strings.
fn searchable(element: &Ty) -> bool {
    sortable(element) || matches!(element, Ty::Bool | Ty::String)
}

/// The methods of strings beyond `copy`.
const STRING_METHODS: [&str; 18] = [
    "indexOf",
    "includes",
    "startsWith",
    "endsWith",
    "slice",
    "trim",
    "toUpperCase",
    "toLowerCase",
    "encodeURIComponent",
    "repeat",
    "padStart",
    "replace",
    "replaceAll",
    "split",
    "parseI32",
    "parseI64",
    "parseF64",
    "toUtf8",
];

/// A method of `String`.
fn string_method(name: &str) -> Option<Method> {
    let int = Ty::Int(IntTy::I32);
    let (params, ret) = match name {
        "copy" | "trim" | "toUpperCase" | "toLowerCase" | "encodeURIComponent" => {
            (Vec::new(), Ty::String)
        }
        "toUtf8" => (Vec::new(), Ty::Array(Box::new(Ty::Int(IntTy::U8)))),
        "indexOf" => (vec![Ty::String], int),
        "includes" | "startsWith" | "endsWith" => (vec![Ty::String], Ty::Bool),
        "slice" => (vec![int.clone(), int], Ty::String),
        "repeat" => (vec![int], Ty::String),
        // Decision 0074: `fill` is required, E0214 says why.
        "padStart" => (vec![int.clone(), Ty::String], Ty::String),
        "replace" | "replaceAll" => (vec![Ty::String, Ty::String], Ty::String),
        "split" => (vec![Ty::String], Ty::Array(Box::new(Ty::String))),
        "parseI32" => (Vec::new(), Ty::Option(Box::new(int))),
        "parseI64" => (Vec::new(), Ty::Option(Box::new(Ty::Int(IntTy::I64)))),
        "parseF64" => (Vec::new(), Ty::Option(Box::new(Ty::Float(FloatTy::F64)))),
        _ => return None,
    };
    Some(Method { params, ret })
}

/// What walks an array or a map, and a set but for its entries (decision
/// 0094); `forEach` is read by the parser.
const WALKS: [&str; 4] = ["keys", "values", "forEach", "entries"];

/// Every member name of a built-in type, for suggestions.
#[must_use]
pub fn members(receiver: &Ty) -> Vec<&'static str> {
    let me = receiver.clone().defaulted();
    let mut names = Vec::new();
    match &me {
        Ty::Int(_) | Ty::Float(_) => {
            names.extend(CONVERSIONS.iter().map(|(n, _)| *n));
            names.extend(["abs", "min", "max", "clamp"]);
            if me.is_float() {
                names.extend(MATH);
                names.push("roundEven");
                names.extend(FLOAT_BINARY);
                names.extend(FLOAT_TESTS);
            } else {
                names.extend(WRAPPING);
                names.extend(CHECKED);
            }
            names.push("toString");
            if !matches!(receiver, Ty::Int(IntTy::I64 | IntTy::U64)) {
                names.push("toFixed");
            }
        }
        Ty::Array(element) => {
            names.extend([
                "length", "push", "pop", "shift", "unshift", "copy", "slice", "concat", "reverse",
            ]);
            if **element == Ty::Int(IntTy::U8) {
                names.push("toText");
            }
            if **element == Ty::String {
                names.push("join");
            }
            if sortable(element) {
                names.push("sort");
            }
            if searchable(element) {
                names.extend(["includes", "indexOf"]);
            }
            // A turn's part of `parallel for` (decision 0031).
            names.push("part");
            names.extend(crate::stdlib::FUNCTION_METHODS);
            names.extend(WALKS);
        }
        Ty::String => {
            names.extend(["length", "copy"]);
            names.extend(STRING_METHODS);
        }
        Ty::Bool => names.push("toString"),
        Ty::Map(..) => {
            names.extend(["size", "set", "get", "has", "delete", "clear", "copy"]);
            names.extend(WALKS);
        }
        Ty::Set(_) => {
            names.extend(["size", "add", "has", "delete", "clear", "copy"]);
            names.extend(&WALKS[..3]);
        }
        Ty::Option(_) => names.extend(["isSome", "isNone", "unwrapOr", "copy"]),
        Ty::Result(..) => names.extend(["isOk", "isErr", "unwrapOr", "copy"]),
        Ty::Host(h) => {
            names.extend(crate::browser::members(*h).into_iter().map(|(n, _)| n));
            if h.has_events() {
                names.push("on");
            }
        }
        _ => {}
    }
    names
}

/// Decision 0078, prototype: the methods of a vector, and those that read
/// and write one in an array of its lanes' type.
fn vector_method(me: &Ty, name: &str) -> Option<Method> {
    let method = |params: Vec<Ty>, ret: Ty| Some(Method { params, ret });
    match me {
        Ty::Vector(v) => {
            let v = Ty::Vector(*v);
            let lane = match &v {
                Ty::Vector(shape) => shape.lane(),
                _ => return None,
            };
            match name {
                "lane" => method(vec![Ty::Int(IntTy::I32)], lane),
                "min" | "max" => method(vec![v.clone()], v),
                "sum" => method(Vec::new(), lane),
                "abs" => method(Vec::new(), v),
                // Decision 0078: a lane-by-lane comparison gives an `i32x4`
                // mask; not of an `f64x2`, whose mask WebAssembly gives in
                // 64-bit lanes.
                "eq" | "ne" | "lt" | "le" | "gt" | "ge" if lane != Ty::Float(FloatTy::F64) => {
                    method(vec![v.clone()], Ty::Vector(VecTy::I32x4))
                }
                "toI32x4" if lane == Ty::Float(FloatTy::F32) => {
                    method(Vec::new(), Ty::Vector(VecTy::I32x4))
                }
                "toF32x4" if lane == Ty::Int(IntTy::I32) => {
                    method(Vec::new(), Ty::Vector(VecTy::F32x4))
                }
                // Decision 0078: a square root of floats.
                "sqrt" if lane != Ty::Int(IntTy::I32) => method(Vec::new(), v),
                _ => None,
            }
        }
        Ty::Array(element) => {
            let shape = match **element {
                Ty::Float(FloatTy::F32) => VecTy::F32x4,
                Ty::Int(IntTy::I32) => VecTy::I32x4,
                Ty::Float(FloatTy::F64) => VecTy::F64x2,
                _ => return None,
            };
            let (read, write) = if shape.lanes() == 4 {
                ("vec4", "setVec4")
            } else {
                ("vec2", "setVec2")
            };
            if name == read {
                method(vec![Ty::Int(IntTy::I32)], Ty::Vector(shape))
            } else if name == write {
                method(vec![Ty::Int(IntTy::I32), Ty::Vector(shape)], Ty::Void)
            } else {
                None
            }
        }
        _ => None,
    }
}
