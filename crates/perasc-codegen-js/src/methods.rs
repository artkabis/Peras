//! The language's methods on its built-in types, as the owned backends
//! compute them.

use std::fmt::Write as _;

use perasc_check::builtins::MATH;
use perasc_check::ty::{FloatTy, IntTy, Ty};
use perasc_syntax::ast::{BinaryOp, ExprId};

use crate::{Module, Named, is_big, range, round, wrap};

/// Whether copying a collection of these needs a deep copy: its elements
/// are objects, arrays or collections of their own.
pub(crate) fn shallow(element: &Ty) -> bool {
    matches!(element, Ty::Int(_) | Ty::Float(_) | Ty::Bool | Ty::String)
}

/// A name that can be read twice without evaluating anything again.
fn plain(value: &str) -> bool {
    !value.is_empty()
        && value
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '$')
}

impl Module<'_> {
    /// A copy of `value`, written for its type (finding F124): each array, map
    /// and set made again, each structure and variant as a new object, a
    /// shared value held once more (decision 0095). What no statement can tell
    /// from its copy is shared, a number, a function, an element of the page,
    /// a structure nothing changes (decision 0077), but the array, the map or
    /// the set a copy is asked of.
    pub(crate) fn copy_of(&self, ty: &Ty, value: &str, depth: usize) -> String {
        if self.unseen(ty) && (depth > 0 || !ty.is_collection()) {
            return value.to_owned();
        }
        if self.analysis.holds_itself(ty) {
            let at = Self::named(&self.copies, ty, &|| self.written(ty, "x", 0));
            return format!("$cp{at}({value})");
        }
        self.written(ty, value, depth)
    }

    fn written(&self, ty: &Ty, value: &str, depth: usize) -> String {
        let v = format!("$c{depth}");
        // `value` read once: bound to `v` unless it is a name already.
        let bind = |body: &dyn Fn(&str) -> String| {
            if plain(value) {
                body(value)
            } else {
                format!("(({v}) => {})({value})", body(&v))
            }
        };
        let inner = |t: &Ty, x: &str| self.copy_of(t, x, depth + 1);
        match ty {
            // `$hold` gives back an `undefined`.
            Ty::Rc(_) => format!("$hold({value})"),
            Ty::Option(t) if matches!(**t, Ty::Rc(_)) => inner(t, value),
            Ty::Option(t) => bind(&|x| format!("{x} === undefined ? {x} : {}", inner(t, x))),
            Ty::Array(t) if self.unseen(t) => format!("{value}.slice()"),
            Ty::Array(t) => format!("{value}.map(({v}) => {})", inner(t, &v)),
            Ty::Set(_) => format!("new Set({value})"),
            Ty::Map(_, t) if self.unseen(t) => format!("new Map({value})"),
            Ty::Map(_, t) => format!(
                "new Map(Array.from({value}, ([$k, {v}]) => [$k, {}]))",
                inner(t, &v)
            ),
            Ty::Struct(..) => bind(&|x| self.copied(ty, x, depth)),
            Ty::Enum(id, _) => {
                let variants = self.analysis.enums.get(id.0).map_or(&[][..], |(_, v)| v);
                let variants = variants.iter().map(|(n, t)| (n.as_str(), &t[..]));
                bind(&|x| self.variants_copied(variants.clone(), x, depth))
            }
            Ty::Result(ok, err) => {
                let variants = [
                    ("Ok", std::slice::from_ref(&**ok)),
                    ("Err", std::slice::from_ref(&**err)),
                ];
                bind(&|x| self.variants_copied(variants.into_iter(), x, depth))
            }
            _ => value.to_owned(),
        }
    }

    /// The enumeration's value named `x`, made again where its variant holds
    /// what a statement changes.
    fn variants_copied<'t>(
        &self,
        variants: impl Iterator<Item = (&'t str, &'t [Ty])>,
        x: &str,
        depth: usize,
    ) -> String {
        let mut out = String::new();
        for (name, types) in variants {
            if types.iter().all(|t| self.unseen(t)) {
                continue;
            }
            let copies = types
                .iter()
                .enumerate()
                .map(|(i, t)| self.copy_of(t, &format!("{x}.values[{i}]"), depth + 1));
            let copies = copies.collect::<Vec<_>>().join(", ");
            let _ = write!(
                out,
                "{x}.kind === \"{name}\" ? {{ kind: \"{name}\", values: [{copies}] }} : "
            );
        }
        out + x
    }

    /// The place in `table` of what `ty`, a type that holds itself, is
    /// written as once: named before `make` writes it, which can name it.
    pub(crate) fn named(table: &Named, ty: &Ty, make: &dyn Fn() -> String) -> usize {
        let known = table.borrow().iter().position(|(t, _)| t == ty);
        known.unwrap_or_else(|| {
            let at = table.borrow().len();
            table.borrow_mut().push((ty.clone(), String::new()));
            let text = make();
            table.borrow_mut()[at].1 = text;
            at
        })
    }

    /// The copies of the types that hold themselves.
    pub(crate) fn named_copies(&self) -> String {
        let mut out = String::new();
        for (at, (_, copy)) in self.copies.borrow().iter().enumerate() {
            let _ = writeln!(out, "const $cp{at} = (x) => {copy};");
        }
        out
    }

    /// A new object of a structure's type, or a new array of a tuple's, each
    /// field of the one named `x` copied.
    pub(crate) fn copied(&self, ty: &Ty, x: &str, depth: usize) -> String {
        let tuple = self.is_tuple(ty);
        let fields = self.fields_copied(ty, x, depth);
        let fields = fields.into_iter().map(
            |(n, copy)| {
                if tuple { copy } else { format!("{n}: {copy}") }
            },
        );
        let fields = fields.collect::<Vec<_>>().join(", ");
        if tuple {
            format!("[{fields}]")
        } else {
            format!("({{ {fields} }})")
        }
    }

    /// Each field of the structure named `x`, copied, beside its name.
    pub(crate) fn fields_copied(&self, ty: &Ty, x: &str, depth: usize) -> Vec<(String, String)> {
        let fields = match ty {
            Ty::Struct(id, _) => self.analysis.structs.get(id.0),
            _ => None,
        };
        let fields = fields.map_or(&[][..], |(_, f)| f);
        let tuple = self.is_tuple(ty);
        fields
            .iter()
            .map(|(n, t)| {
                let read = if tuple {
                    format!("{x}[{n}]")
                } else {
                    format!("{x}.{n}")
                };
                (n.clone(), self.copy_of(t, &read, depth + 1))
            })
            .collect()
    }

    /// A built-in method or member: `xs.push(x)`, `s.trim()`, `n.toF64()`.
    pub(crate) fn builtin(
        &mut self,
        id: ExprId,
        base: ExprId,
        name: &str,
        args: &[ExprId],
    ) -> String {
        if let Some(js) = self.indexed(base, name, args) {
            return js;
        }
        let receiver = self.ty(base);
        let result = self.ty(id);
        let mut all = Vec::with_capacity(args.len() + 1);
        all.push(base);
        all.extend_from_slice(args);
        let values = self.exprs(&all);
        let values = self.pushed(&receiver, name, &all, values);
        let me = values[0].clone();
        let rest = &values[1..];
        let arg = |i: usize| {
            rest.get(i)
                .cloned()
                .unwrap_or_else(|| "undefined".to_owned())
        };
        let out = match &receiver {
            Ty::Int(int) => self.int_method(*int, name, &me, rest, &result, base),
            Ty::Float(float) => self.float_method(*float, name, &me, rest, &result, base),
            Ty::Bool => Some(format!("String({me})")),
            Ty::Array(_) if name == "sortBy" || name == "sortByDescending" => {
                let key = match args.first().map(|&f| self.ty(f)) {
                    Some(Ty::Callback(_, key)) => *key,
                    _ => Ty::Error,
                };
                // Only the sort the key needs: numbers by their bits, `i64`
                // as `bigint`s, strings by their code points.
                let helper = self.helper(match key {
                    Ty::Int(IntTy::I64 | IntTy::U64) => "$sortBig",
                    Ty::String => "$sortStr",
                    _ => "$sortNum",
                });
                let desc = name == "sortByDescending";
                Some(format!("{helper}({me}, {}, {desc})", arg(0)))
            }
            Ty::Array(element) => self.array_method(element, name, &me, rest),
            // The copy of a value that holds others: plain data, its arrays,
            // maps and sets made again (decision 0021, finding F102).
            Ty::Struct(..)
            | Ty::Enum(..)
            | Ty::Option(_)
            | Ty::Result(..)
            | Ty::Map(..)
            | Ty::Set(_)
                if name == "copy" =>
            {
                Some(self.copy_of(&receiver, &me, 0))
            }
            // Decision 0087: bytes only read are the encoder's own.
            Ty::String if self.views.contains(&id) => {
                Some(format!("{}({me})", self.helper("$bytes")))
            }
            Ty::String => self.string_method(name, &me, rest),
            Ty::Map(..) => match name {
                "set" => Some(format!("{me}.set({}, {})", arg(0), arg(1))),
                "get" | "has" | "delete" => Some(format!("{me}.{name}({})", arg(0))),
                // Left where a loop walks them (decision 0094).
                "keys" | "values" => Some(format!("{me}.{name}()")),
                "clear" => Some(format!("{me}.clear()")),
                _ => None,
            },
            Ty::Set(_) => match name {
                "add" | "has" | "delete" => Some(format!("{me}.{name}({})", arg(0))),
                "clear" => Some(format!("{me}.clear()")),
                _ => None,
            },
            Ty::Option(_) => match name {
                "isSome" => Some(format!("({me} !== undefined)")),
                "isNone" => Some(format!("({me} === undefined)")),
                // Decision 0028's 3b, `??`'s order: the fallback only when
                // there is no value.
                "unwrapOr" => {
                    let me = self.spill(me);
                    Some(format!("({me} !== undefined ? {me} : {})", arg(0)))
                }
                _ => None,
            },
            Ty::Result(..) => match name {
                "isOk" => Some(format!("({me}.kind === \"Ok\")")),
                "isErr" => Some(format!("({me}.kind === \"Err\")")),
                "unwrapOr" => {
                    let me = self.spill(me);
                    Some(format!(
                        "({me}.kind === \"Ok\" ? {me}.values[0] : {})",
                        arg(0)
                    ))
                }
                _ => None,
            },
            _ => None,
        };
        out.unwrap_or_else(|| {
            let span = self.ast.expr(id).span;
            self.unsupported(span, "method");
            "undefined".to_owned()
        })
    }

    fn int_method(
        &mut self,
        int: IntTy,
        name: &str,
        me: &str,
        rest: &[String],
        result: &Ty,
        base: ExprId,
    ) -> Option<String> {
        let arg = |i: usize| rest.get(i).cloned().unwrap_or_default();
        let big = is_big(int);
        let ty = Ty::Int(int);
        Some(match name {
            "toString" => self.text_of(base, me),
            // JavaScript's own: no helper, and the same text as in an owned module.
            "toFixed" => format!("({me}).toFixed({})", arg(0)),
            "abs" if big => {
                let me = self.spill(me.to_owned());
                wrap(int, &format!("{me} < 0n ? -{me} : {me}"))
            }
            "abs" => wrap(int, &format!("Math.abs({me})")),
            "min" | "max" if big => {
                let helper = self.helper(if name == "min" { "$min" } else { "$max" });
                format!("{helper}({me}, {})", arg(0))
            }
            "min" | "max" => format!("Math.{name}({me}, {})", arg(0)),
            "clamp" if big => {
                let (min, max) = (self.helper("$min"), self.helper("$max"));
                format!("{min}({max}({me}, {}), {})", arg(0), arg(1))
            }
            "clamp" => format!("Math.min(Math.max({me}, {}), {})", arg(0), arg(1)),
            "wrappingAdd" | "wrappingSub" | "wrappingMul" => {
                let op = match name {
                    "wrappingAdd" => BinaryOp::Add,
                    "wrappingSub" => BinaryOp::Sub,
                    _ => BinaryOp::Mul,
                };
                let outer = std::mem::replace(&mut self.current.wrapping, true);
                let text = self.operation(op, &ty, me, &arg(0));
                self.current.wrapping = outer;
                text
            }
            "checkedAdd" | "checkedSub" | "checkedMul" => {
                let symbol = match name {
                    "checkedAdd" => "+",
                    "checkedSub" => "-",
                    _ => "*",
                };
                let exact = format!("{me} {symbol} {}", arg(0));
                if big {
                    let helper = self.helper("$checked64");
                    format!("{helper}({exact}, {})", int == IntTy::I64)
                } else {
                    let (lo, hi) = if int == IntTy::I32 {
                        (-2_147_483_648, 2_147_483_647)
                    } else {
                        range(int)
                    };
                    let helper = self.helper("$checked");
                    format!("{helper}({exact}, {lo}, {hi})")
                }
            }
            _ => return self.conversion(&ty, name, me, result),
        })
    }

    fn float_method(
        &mut self,
        float: FloatTy,
        name: &str,
        me: &str,
        rest: &[String],
        result: &Ty,
        base: ExprId,
    ) -> Option<String> {
        let arg = |i: usize| rest.get(i).cloned().unwrap_or_default();
        let ty = Ty::Float(float);
        Some(match name {
            "toString" => self.text_of(base, me),
            // JavaScript's own: no helper, and the same text as in an owned module.
            "toFixed" => format!("({me}).toFixed({})", arg(0)),
            "abs" => round(&ty, format!("Math.abs({me})")),
            _ if MATH.contains(&name) => round(&ty, format!("Math.{name}({me})")),
            "pow" | "atan2" | "min" | "max" => round(&ty, format!("Math.{name}({me}, {})", arg(0))),
            // The root of the sum of the squares, as an owned module computes
            // it: JavaScript's own scales its operands first, for another last
            // digit and ten times the time (finding F445).
            "hypot" => {
                let helper = self.helper(if float == FloatTy::F32 {
                    "$hypot32"
                } else {
                    "$hypot"
                });
                format!("{helper}({me}, {})", arg(0))
            }
            "clamp" => format!("Math.min(Math.max({me}, {}), {})", arg(0), arg(1)),
            "isNaN" | "isFinite" => format!("Number.{name}({me})"),
            // A half to the even, as a `Uint8ClampedArray` stores it
            // (decision 0047, f3).
            "roundEven" => round(&ty, format!("{}({me})", self.helper("$roundEven"))),
            _ => return self.conversion(&ty, name, me, result),
        })
    }

    /// `toI32()` and the other conversions: between integers, the low bits;
    /// from a float, rounded toward zero and saturated, NaN to 0.
    fn conversion(&mut self, from: &Ty, name: &str, me: &str, to: &Ty) -> Option<String> {
        if !name.starts_with("to") {
            return None;
        }
        Some(match (from, to) {
            (Ty::Int(a), Ty::Int(b)) => match (is_big(*a), is_big(*b)) {
                (false, false) | (true, true) => wrap(*b, me),
                (false, true) => wrap(*b, &format!("BigInt({me})")),
                (true, false) => wrap(*b, &format!("Number(BigInt.asIntN(32, {me}))")),
            },
            (Ty::Int(a), Ty::Float(_)) => {
                let number = if is_big(*a) {
                    format!("Number({me})")
                } else {
                    me.to_owned()
                };
                round(to, number)
            }
            (Ty::Float(_), Ty::Int(b)) => {
                if is_big(*b) {
                    let helper = self.helper("$saturate64");
                    format!("{helper}({me}, {})", *b == IntTy::I64)
                } else {
                    let (lo, hi) = if *b == IntTy::I32 {
                        (-2_147_483_648, 2_147_483_647)
                    } else {
                        range(*b)
                    };
                    let helper = self.helper("$saturate");
                    format!("{helper}({me}, {lo}, {hi})")
                }
            }
            (Ty::Float(_), Ty::Float(_)) => round(to, me.to_owned()),
            _ => return None,
        })
    }

    fn array_method(
        &mut self,
        element: &Ty,
        name: &str,
        me: &str,
        rest: &[String],
    ) -> Option<String> {
        let arg = |i: usize| rest.get(i).cloned().unwrap_or_default();
        Some(match name {
            "push" | "unshift" => format!("{me}.{name}({})", arg(0)),
            "pop" | "shift" => format!("{me}.{name}()"),
            "copy" if shallow(element) => format!("{me}.slice()"),
            "copy" => self.copy_of(&Ty::Array(Box::new(element.clone())), me, 0),
            // Decision 0077: the elements an array gives back are taken.
            "slice" => self.taken_elements(element, format!("{me}.slice({}, {})", arg(0), arg(1))),
            "concat" => self.taken_elements(element, format!("{me}.concat({})", arg(0))),
            "join" => format!("{me}.join({})", arg(0)),
            "reverse" => format!("{me}.reverse()"),
            "toText" => format!("{}({me})", self.helper("$text")),
            "sort" => {
                let typed = match element {
                    Ty::Int(IntTy::I64) => "BigInt64Array",
                    Ty::Int(IntTy::U64) => "BigUint64Array",
                    Ty::Int(IntTy::I8) => "Int8Array",
                    Ty::Int(IntTy::I16) => "Int16Array",
                    Ty::Int(IntTy::U8) => "Uint8Array",
                    Ty::Int(IntTy::U16) => "Uint16Array",
                    Ty::Int(IntTy::U32) => "Uint32Array",
                    Ty::Int(_) => "Int32Array",
                    _ => "Float64Array",
                };
                let helper = self.helper("$sort");
                format!("{helper}({me}, {typed})")
            }
            "includes" => format!("{me}.includes({})", arg(0)),
            "indexOf" => format!("{me}.indexOf({})", arg(0)),
            "filter" => self.taken_elements(element, format!("{me}.filter({})", arg(0))),
            "find" if self.copies(element) => {
                let found = format!("{me}.find({})", arg(0));
                self.copy_of(&Ty::Option(Box::new(element.clone())), &found, 1)
            }
            "map" | "find" | "findIndex" | "some" | "every" => {
                format!("{me}.{name}({})", arg(0))
            }
            "reduce" => format!("{me}.reduce({}, {})", arg(0), arg(1)),
            _ => return None,
        })
    }

    fn string_method(&mut self, name: &str, me: &str, rest: &[String]) -> Option<String> {
        let arg = |i: usize| rest.get(i).cloned().unwrap_or_default();
        Some(match name {
            "copy" => me.to_owned(),
            "indexOf" | "includes" | "startsWith" | "endsWith" => {
                format!("{me}.{name}({})", arg(0))
            }
            "slice" => format!("{me}.slice({}, {})", arg(0), arg(1)),
            // Decision 0074: JavaScript's own, its width in
            // UTF-16 units, as `length` counts in a managed module.
            "padStart" => format!("{me}.padStart({}, {})", arg(0), arg(1)),
            "trim" | "toUpperCase" | "toLowerCase" | "split" | "parseI32" | "parseI64"
            | "parseF64" | "repeat" | "toUtf8" | "encodeURIComponent" => {
                let helper = self.helper(match name {
                    "trim" => "$trim",
                    "toUpperCase" => "$upper",
                    "toLowerCase" => "$lower",
                    "split" => "$split",
                    "parseI32" => "$parseI32",
                    "parseI64" => "$parseI64",
                    "parseF64" => "$parseF64",
                    "toUtf8" => "$utf8",
                    "encodeURIComponent" => "$encodeUri",
                    _ => "$repeat",
                });
                let args: Vec<String> = std::iter::once(me.to_owned())
                    .chain(rest.iter().cloned())
                    .collect();
                format!("{helper}({})", args.join(", "))
            }
            "replace" | "replaceAll" => {
                // A function gives the text as it is: `$&` and the others
                // mean nothing in it. Each value is computed once, in order.
                let written = arg(0);
                let literal = written.len() > 2 && written.ends_with('"');
                if name == "replaceAll" && !(literal && written.starts_with('"')) {
                    // It may be empty: found between characters then, where
                    // JavaScript finds it inside one (finding F444).
                    let helper = self.helper("$replaceAll");
                    return Some(format!("{helper}({me}, {written}, {})", arg(1)));
                }
                let me = self.spill(me.to_owned());
                let from = self.spill(written);
                let to = self.spill(arg(1));
                format!("{me}.{name}({from}, () => {to})")
            }
            _ => return None,
        })
    }
}
