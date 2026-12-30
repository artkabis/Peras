//! Types as the checker sees them.

use std::fmt;

/// Integer types.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum IntTy {
    /// `i8`
    I8,
    /// `i16`
    I16,
    /// `i32`, the default for an integer literal.
    I32,
    /// `i64`
    I64,
    /// `u8`
    U8,
    /// `u16`
    U16,
    /// `u32`
    U32,
    /// `u64`
    U64,
}

impl IntTy {
    /// Every integer type, for name lookup.
    pub const ALL: [Self; 8] = [
        Self::I8,
        Self::I16,
        Self::I32,
        Self::I64,
        Self::U8,
        Self::U16,
        Self::U32,
        Self::U64,
    ];

    /// Its name in source.
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::I8 => "i8",
            Self::I16 => "i16",
            Self::I32 => "i32",
            Self::I64 => "i64",
            Self::U8 => "u8",
            Self::U16 => "u16",
            Self::U32 => "u32",
            Self::U64 => "u64",
        }
    }

    /// Whether it can hold negative values.
    #[must_use]
    pub const fn signed(self) -> bool {
        matches!(self, Self::I8 | Self::I16 | Self::I32 | Self::I64)
    }

    /// The largest value, as an unsigned 64-bit number.
    #[must_use]
    pub const fn max(self) -> u64 {
        match self {
            Self::I8 => 127,
            Self::I16 => 32_767,
            Self::I32 => 2_147_483_647,
            Self::I64 => 9_223_372_036_854_775_807,
            Self::U8 => 255,
            Self::U16 => 65_535,
            Self::U32 => 4_294_967_295,
            Self::U64 => u64::MAX,
        }
    }

    /// The magnitude of the smallest value: `-min`, or 0 when unsigned.
    #[must_use]
    pub const fn min_magnitude(self) -> u64 {
        if self.signed() { self.max() + 1 } else { 0 }
    }

    /// The conversion method to this type, e.g. `toI64`.
    #[must_use]
    pub const fn conversion(self) -> &'static str {
        match self {
            Self::I8 => "toI8",
            Self::I16 => "toI16",
            Self::I32 => "toI32",
            Self::I64 => "toI64",
            Self::U8 => "toU8",
            Self::U16 => "toU16",
            Self::U32 => "toU32",
            Self::U64 => "toU64",
        }
    }
}

/// Floating-point types.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum FloatTy {
    /// `f32`
    F32,
    /// `f64`, the default for a float literal.
    F64,
    /// `Duration`, milliseconds underneath (decision 0039).
    Duration,
    /// `Instant`, milliseconds since the page started underneath (decision
    /// 0039).
    Instant,
}

impl FloatTy {
    /// Its name in source.
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::F32 => "f32",
            Self::F64 => "f64",
            Self::Duration => "Duration",
            Self::Instant => "Instant",
        }
    }

    /// `Duration` or `Instant`, a number with a meaning (decision 0039).
    #[must_use]
    pub const fn is_time(self) -> bool {
        matches!(self, Self::Duration | Self::Instant)
    }

    /// The conversion method to this type.
    #[must_use]
    pub const fn conversion(self) -> &'static str {
        match self {
            Self::F32 => "toF32",
            Self::F64 | Self::Duration | Self::Instant => "toF64",
        }
    }
}

/// Index of a structure in the checker's table.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct StructId(pub usize);

/// Index of an enumeration in [`crate::Analysis::enums`].
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct EnumId(pub usize);

/// Index of a function in the checker's table.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct FnId(pub usize);

/// A type.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub enum Ty {
    /// A sized integer.
    Int(IntTy),
    /// A float.
    Float(FloatTy),
    /// An integer literal whose type the context has not fixed yet.
    IntLit,
    /// A float literal whose type the context has not fixed yet.
    FloatLit,
    /// `bool`
    Bool,
    /// `String`
    String,
    /// `void`: no value.
    Void,
    /// `Array<T>`
    Array(Box<Ty>),
    /// `Map<K, V>`, in insertion order ([decision 0005]).
    ///
    /// [decision 0005]: https://github.com/artkabis/Peras/blob/main/docs/en/decisions/0005-maps-and-sets.md
    Map(Box<Ty>, Box<Ty>),
    /// `Set<T>`, in insertion order.
    Set(Box<Ty>),
    /// `Promise<T>`: what an `async` function of a managed module gives.
    Promise(Box<Ty>),
    /// `Option<T>`
    Option(Box<Ty>),
    /// `Result<T, E>`: `Ok(T)` or `Err(E)`.
    Result(Box<Ty>, Box<Ty>),
    /// `Rc<T>`: a value shared by a count of its holders (decision 0032,
    /// prototype).
    Rc(Box<Ty>),
    /// A structure, with its name for messages.
    Struct(StructId, String),
    /// An enumeration, with its name for messages.
    Enum(EnumId, String),
    /// A function used as a value, with its name for messages.
    Fn(FnId, String),
    /// A type of the browser, in a managed module: `Element`, `Listener`…
    Host(crate::browser::Host),
    /// `type Chart;` of an `extern` block: a value JavaScript makes, which
    /// Peras only passes; its index among them, and its name.
    Opaque(u32, String),
    /// `(Event) => void`: a function JavaScript calls back, the type of a
    /// parameter of an `extern` function.
    Callback(Vec<Ty>, Box<Ty>),
    /// A type parameter of the function, structure or enumeration being
    /// checked: its index among them, and its name.
    Param(u32, String),
    /// A vector of four `f32` or `i32`, or two `f64`, held in a register,
    /// never on the heap (decision 0078, prototype).
    Vector(VecTy),
    /// A type already reported as wrong: compatible with everything, so one
    /// mistake gives one error.
    Error,
}

/// The shapes of a vector (decision 0078, prototype): 128 bits, as
/// WebAssembly's `v128`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum VecTy {
    /// `f32x4`
    F32x4,
    /// `i32x4`
    I32x4,
    /// `f64x2`
    F64x2,
}

impl VecTy {
    /// Every shape.
    pub const ALL: [Self; 3] = [Self::F32x4, Self::I32x4, Self::F64x2];

    /// Its name in source.
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::F32x4 => "f32x4",
            Self::I32x4 => "i32x4",
            Self::F64x2 => "f64x2",
        }
    }

    /// The type of one lane.
    #[must_use]
    pub const fn lane(self) -> Ty {
        match self {
            Self::F32x4 => Ty::Float(FloatTy::F32),
            Self::I32x4 => Ty::Int(IntTy::I32),
            Self::F64x2 => Ty::Float(FloatTy::F64),
        }
    }

    /// How many lanes it has.
    #[must_use]
    pub const fn lanes(self) -> u32 {
        match self {
            Self::F32x4 | Self::I32x4 => 4,
            Self::F64x2 => 2,
        }
    }

    /// Whether its lanes are floats.
    #[must_use]
    pub const fn is_float(self) -> bool {
        matches!(self, Self::F32x4 | Self::F64x2)
    }
}

impl Ty {
    /// Whether a value of this type holds elements of its own: an array, a
    /// map or a set.
    #[must_use]
    pub const fn is_collection(&self) -> bool {
        matches!(self, Self::Array(_) | Self::Map(..) | Self::Set(_))
    }

    /// Integers, floats and their literals.
    #[must_use]
    pub const fn is_numeric(&self) -> bool {
        matches!(
            self,
            Self::Int(_) | Self::Float(_) | Self::IntLit | Self::FloatLit
        )
    }

    /// Integers and integer literals.
    #[must_use]
    pub const fn is_integer(&self) -> bool {
        matches!(self, Self::Int(_) | Self::IntLit)
    }

    /// Floats and float literals.
    #[must_use]
    pub const fn is_float(&self) -> bool {
        matches!(self, Self::Float(_) | Self::FloatLit)
    }

    /// The concrete type a literal takes when nothing else decides: `i32`, `f64`.
    #[must_use]
    pub fn defaulted(self) -> Self {
        match self {
            Self::IntLit => Self::Int(IntTy::I32),
            Self::FloatLit => Self::Float(FloatTy::F64),
            other => other,
        }
    }

    /// Whether something of it is not known: the type of `None`, `[]` or
    /// `Ok(x)`, until what they are given to says the rest.
    #[must_use]
    pub fn is_partial(&self) -> bool {
        match self {
            Self::Error => true,
            Self::Array(t) | Self::Option(t) | Self::Set(t) | Self::Rc(t) => t.is_partial(),
            Self::Map(a, b) | Self::Result(a, b) => a.is_partial() || b.is_partial(),
            _ => false,
        }
    }

    /// The type of two values that share one, each saying what the other
    /// leaves unsaid: `Result<i32, String>` for `Ok(1)` and `Err("no")`.
    /// `None` when they share none.
    #[must_use]
    pub fn completed(&self, other: &Self) -> Option<Self> {
        let both = |a: &Self, b: &Self| a.completed(b).map(Box::new);
        Some(match (self, other) {
            (Self::Error, whole) | (whole, Self::Error) => whole.clone(),
            (Self::Array(a), Self::Array(b)) => Self::Array(both(a, b)?),
            (Self::Option(a), Self::Option(b)) => Self::Option(both(a, b)?),
            (Self::Set(a), Self::Set(b)) => Self::Set(both(a, b)?),
            (Self::Rc(a), Self::Rc(b)) => Self::Rc(both(a, b)?),
            (Self::Map(a, x), Self::Map(b, y)) => Self::Map(both(a, b)?, both(x, y)?),
            (Self::Result(a, x), Self::Result(b, y)) => Self::Result(both(a, b)?, both(x, y)?),
            _ => (self == other).then(|| self.clone())?,
        })
    }

    /// The method converting a number to this type, if it is numeric.
    #[must_use]
    pub fn conversion(&self) -> Option<&'static str> {
        match self {
            Self::Int(i) => Some(i.conversion()),
            Self::Float(f) if f.is_time() => None,
            Self::Float(f) => Some(f.conversion()),
            _ => None,
        }
    }
}

impl fmt::Display for Ty {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Int(i) => f.write_str(i.name()),
            Self::Float(x) => f.write_str(x.name()),
            Self::IntLit => f.write_str("{integer}"),
            Self::FloatLit => f.write_str("{float}"),
            Self::Bool => f.write_str("bool"),
            Self::String => f.write_str("String"),
            Self::Void => f.write_str("void"),
            Self::Array(t) => write!(f, "Array<{t}>"),
            Self::Map(k, v) => write!(f, "Map<{k}, {v}>"),
            Self::Set(t) => write!(f, "Set<{t}>"),
            Self::Promise(t) => write!(f, "Promise<{t}>"),
            Self::Option(t) => write!(f, "Option<{t}>"),
            Self::Result(t, e) => write!(f, "Result<{t}, {e}>"),
            Self::Rc(t) => write!(f, "Rc<{t}>"),
            Self::Struct(_, name)
            | Self::Enum(_, name)
            | Self::Param(_, name)
            | Self::Opaque(_, name) => f.write_str(name),
            Self::Fn(_, name) => write!(f, "fn {name}"),
            Self::Host(h) => f.write_str(h.name()),
            Self::Vector(v) => f.write_str(v.name()),
            Self::Callback(params, ret) => {
                let params: Vec<String> = params.iter().map(ToString::to_string).collect();
                write!(f, "({}) => {ret}", params.join(", "))
            }
            Self::Error => f.write_str("?"),
        }
    }
}

/// A constraint on a type parameter: what its types can do.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Bound {
    /// `==` and `!=`.
    Eq,
    /// `<`, `<=`, `>`, `>=`, and `==`.
    Ord,
    /// Arithmetic, comparisons and conversions: integers and floats.
    Numeric,
    /// What numbers do, and bitwise operators: integers only.
    Integer,
    /// What numbers do, and negation: floats only.
    Float,
    /// Copied instead of moved: no heap value inside.
    Copy,
}

impl Bound {
    /// Every constraint, for name lookup and suggestions.
    pub const ALL: [Self; 6] = [
        Self::Eq,
        Self::Ord,
        Self::Numeric,
        Self::Integer,
        Self::Float,
        Self::Copy,
    ];

    /// Its name in source.
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Eq => "Eq",
            Self::Ord => "Ord",
            Self::Numeric => "Numeric",
            Self::Integer => "Integer",
            Self::Float => "Float",
            Self::Copy => "Copy",
        }
    }

    /// The constraint of this name.
    #[must_use]
    pub fn named(name: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|b| b.name() == name)
    }

    /// Whether a type meeting this constraint meets `other` too: a number is
    /// ordered, an ordered type can be compared for equality.
    #[must_use]
    pub const fn implies(self, other: Self) -> bool {
        match self {
            Self::Eq => matches!(other, Self::Eq),
            Self::Copy => matches!(other, Self::Copy),
            // Only numbers are ordered, and they are copied.
            Self::Ord => matches!(other, Self::Ord | Self::Eq | Self::Copy),
            Self::Numeric => matches!(other, Self::Numeric | Self::Ord | Self::Eq | Self::Copy),
            Self::Integer => matches!(
                other,
                Self::Integer | Self::Numeric | Self::Ord | Self::Eq | Self::Copy
            ),
            Self::Float => matches!(
                other,
                Self::Float | Self::Numeric | Self::Ord | Self::Eq | Self::Copy
            ),
        }
    }
}

/// The order of the instances an importing module asks (`Portable`), the
/// order of their names as their `Debug` text gave it before (F231): the
/// modules built stay the same.
impl Ord for IntTy {
    fn cmp(&self, other: &Self) -> std::cmp::Ordering {
        let rank = |t: Self| match t {
            Self::I16 => 0,
            Self::I32 => 1,
            Self::I64 => 2,
            Self::I8 => 3,
            Self::U16 => 4,
            Self::U32 => 5,
            Self::U64 => 6,
            Self::U8 => 7,
        };
        rank(*self).cmp(&rank(*other))
    }
}

impl PartialOrd for IntTy {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(other))
    }
}

/// As [`IntTy`]'s order: `Duration`, `F32`, `F64`, `Instant`.
impl Ord for FloatTy {
    fn cmp(&self, other: &Self) -> std::cmp::Ordering {
        let rank = |t: Self| match t {
            Self::Duration => 0,
            Self::F32 => 1,
            Self::F64 => 2,
            Self::Instant => 3,
        };
        rank(*self).cmp(&rank(*other))
    }
}

impl PartialOrd for FloatTy {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(other))
    }
}
