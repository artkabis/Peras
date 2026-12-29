//! The standard methods of arrays that take an arrow function: `map`,
//! `filter`, `reduce`, `find`, `findIndex`, `some` and `every`, and the
//! methods of numbers and arrays that need no function.
//!
//! An arrow function is not a value yet: it is written as an argument of one
//! of these methods, and compiled in place, as the body of a loop. Its
//! parameters lend the elements, as `for…of` does; they are read-only.

use perasc_diag::Span;
use perasc_syntax::ast::{Block, ExprId, ExprKind, LambdaBody};

use crate::scope::Kind;
use crate::ty::{Bound, IntTy, Ty};
use crate::{Checker, errors};

/// The array methods that take an arrow function.
pub const FUNCTION_METHODS: [&str; 9] = [
    "map",
    "filter",
    "reduce",
    "find",
    "findIndex",
    "some",
    "every",
    "sortBy",
    "sortByDescending",
];

/// Whether `sortBy` orders by values of this type: integers, floats and
/// strings.
#[must_use]
pub const fn is_sort_key(ty: &Ty) -> bool {
    matches!(
        ty,
        Ty::Int(_) | Ty::Float(_) | Ty::IntLit | Ty::FloatLit | Ty::String
    )
}

impl Checker<'_> {
    /// A method of `Array<element>` that takes an arrow function, or `None`
    /// when `name` is not one.
    pub(crate) fn array_function_method(
        &mut self,
        element: &Ty,
        name: &str,
        args: &[ExprId],
        span: Span,
    ) -> Option<Ty> {
        if !FUNCTION_METHODS.contains(&name) {
            return None;
        }
        let expected = if name == "reduce" { 2 } else { 1 };
        self.arity(span, name, expected, args.len(), None);
        let Some(&f) = args.first() else {
            return Some(Ty::Error);
        };
        // `(x, i) => …`: the index after the element, as in JavaScript
        // (decision 0088, i1).
        let indexed = [element.clone(), Ty::Int(IntTy::I32)];
        let two = matches!(&self.ast.expr(f).kind,
            ExprKind::Lambda { params, .. } if params.len() == 2);
        let given = if two && !name.starts_with("sortBy") {
            &indexed[..]
        } else {
            &indexed[..1]
        };
        let ty = match name {
            "map" => {
                let value = self.arrow(f, given, None);
                Ty::Array(Box::new(value))
            }
            "filter" => {
                self.arrow(f, given, Some(&Ty::Bool));
                Ty::Array(Box::new(element.clone()))
            }
            "find" => {
                self.arrow(f, given, Some(&Ty::Bool));
                Ty::Option(Box::new(element.clone()))
            }
            "findIndex" => {
                self.arrow(f, given, Some(&Ty::Bool));
                Ty::Int(IntTy::I32)
            }
            "some" | "every" => {
                self.arrow(f, given, Some(&Ty::Bool));
                Ty::Bool
            }
            // `xs.sortBy((o) => o.amount)`: a key per element, a number or a
            // string; the array is sorted in place, stably.
            "sortBy" | "sortByDescending" => {
                let key = self.arrow(f, given, None);
                if !is_sort_key(&key) && key != Ty::Error {
                    let at = match &self.ast.expr(f).kind {
                        ExprKind::Lambda {
                            body: LambdaBody::Expr(body),
                            ..
                        } => self.ast.expr(*body).span,
                        _ => self.ast.expr(f).span,
                    };
                    self.report(errors::sort_key(at, &key));
                }
                // Code generation reads the key's type on the function.
                let key = key.defaulted();
                self.expr_types
                    .insert(f, Ty::Callback(vec![element.clone()], Box::new(key)));
                Ty::Void
            }
            // `reduce((acc, x) => …, start)`: the start gives the type.
            _ => {
                let start = args.get(1).map_or(Ty::Error, |&s| self.infer(s, None));
                let start = self.summed(f, start, element).defaulted();
                if let Some(&s) = args.get(1) {
                    self.coerce(
                        s,
                        &self.expr_types.get(&s).cloned().unwrap_or(Ty::Error),
                        &start,
                    );
                }
                self.arrow(f, &[start.clone(), element.clone()], Some(&start));
                start
            }
        };
        for &extra in args.get(expected..).unwrap_or_default() {
            self.infer(extra, None);
        }
        Some(ty)
    }

    /// The type of the start of a `reduce`: a number written alone, `0`, takes
    /// the type the function gives with it, as any literal takes the type it
    /// is used as (decision 0030, finding F406); the element's when that says
    /// nothing, `(m, x) => Math.max(m, x)`.
    fn summed(&mut self, f: ExprId, start: Ty, element: &Ty) -> Ty {
        if !matches!(start, Ty::IntLit | Ty::FloatLit) {
            return start;
        }
        if *element == Ty::Error {
            return Ty::Error;
        }
        // Read once for its type alone: nothing it reports is kept.
        let reported = self.diagnostics.len();
        let given = match &self.ast.expr(f).kind {
            ExprKind::Lambda { .. } => self.arrow(f, &[start.clone(), element.clone()], None),
            _ => match self.infer(f, None) {
                Ty::Callback(_, given) => *given,
                other => other,
            },
        };
        let clear = self.diagnostics.len() == reported;
        self.diagnostics.truncate(reported);
        if clear && given.is_numeric() {
            given
        } else if element.is_numeric() {
            element.clone()
        } else {
            start
        }
    }

    /// `m.keys()`, `m.values()` and `m.entries()`: what a walk of `m` gives, as
    /// an array, which a loop over it does not make (decision 0094).
    pub(crate) fn walk(&mut self, receiver: &Ty, name: &str) -> Option<Ty> {
        let i32_ty = Ty::Int(IntTy::I32);
        if !matches!(name, "keys" | "values" | "entries") {
            return None;
        }
        // The pair a loop over the map gives, of which these are parts.
        let pair = match receiver {
            Ty::Map(key, value) => vec![(**key).clone(), (**value).clone()],
            Ty::Array(element) => vec![i32_ty.clone(), (**element).clone()],
            _ => Vec::new(),
        };
        let pair = (!pair.is_empty()).then(|| self.tuple_type(pair));
        let given = match (receiver, name) {
            (Ty::Array(element) | Ty::Set(element) | Ty::Map(_, element), "values")
            | (Ty::Set(element) | Ty::Map(element, _), "keys") => (**element).clone(),
            (Ty::Array(_), "keys") => i32_ty,
            (_, "entries") => pair?,
            _ => return None,
        };
        Some(Ty::Array(Box::new(given)))
    }

    /// `new Array(n).fill(value)`, a copy of the value in each place, and
    /// `Array.from({ length: n }, (_, i) => …)`, a value made from the index,
    /// the arrow's first parameter nothing (decision 0088).
    pub(crate) fn array_made(&mut self, at: &crate::methods::CallSite<'_>) -> Option<Ty> {
        let (n, value, from) = self.ast.array_made(at.call)?;
        self.expect(n, &Ty::Int(IntTy::I32));
        let wanted = match at.expected {
            Some(Ty::Array(element)) => Some(&**element),
            _ => None,
        };
        let element = if from {
            let given = [Ty::Void, Ty::Int(IntTy::I32)];
            let taken = match &self.ast.expr(value).kind {
                ExprKind::Lambda { params, .. } => params.len().min(2),
                _ => 2,
            };
            self.arrow(value, &given[..taken], wanted)
        } else if let Some(wanted) = wanted {
            self.expect(value, wanted);
            wanted.clone()
        } else {
            self.infer(value, None).defaulted()
        };
        Some(Ty::Array(Box::new(element)))
    }

    /// Checks an arrow function given parameters of these types, and a value
    /// of type `ret` when one is required; returns the type of its value.
    pub(crate) fn arrow(&mut self, id: ExprId, params: &[Ty], ret: Option<&Ty>) -> Ty {
        let expr = self.ast.expr(id);
        let ExprKind::Lambda {
            params: written,
            ret: ret_written,
            body,
        } = &expr.kind
        else {
            // A function already made: a variable, a parameter, or a function
            // of the module by its name, in both modes (decision 0025). With
            // no value required, its own result is the value (finding F010).
            let actual = self.infer(id, None);
            if let (None, Ty::Callback(given, value)) = (ret, &actual)
                && given.as_slice() == params
            {
                return (**value).clone();
            }
            // With no value required, any result fits: shown as `?`.
            let value = ret.cloned().unwrap_or(Ty::Error);
            let wanted = Ty::Callback(params.to_vec(), Box::new(value.clone()));
            return if self.coerce(id, &actual, &wanted) {
                value
            } else {
                Ty::Error
            };
        };
        if written.len() != params.len() {
            self.report(errors::argument_count(
                expr.span,
                "=>",
                params.len(),
                written.len(),
                None,
            ));
        }
        self.expr_types.insert(id, Ty::Void);
        let value = self.value_arrows.contains(&id);
        self.arrows.push((id, self.scopes.bindings.len(), value));
        self.scopes.push();
        for ((name, annotation), ty) in written.iter().zip(params) {
            // What `Array.from` gives first, nothing: no name to read.
            if *ty == Ty::Void {
                continue;
            }
            let mut ty = ty.clone();
            if let Some(annotation) = annotation {
                let given = self.value_type(annotation);
                if given != ty && given != Ty::Error && ty != Ty::Error {
                    self.report(errors::mismatch(annotation.span, &ty, &given, None));
                }
                // The body is checked with the type written: one mistake, one error.
                ty = given;
            }
            self.declare(name.symbol, Some(name.span), Kind::Pattern, ty);
        }
        // `(x): R => …`: the type written is the one checked.
        let given = ret_written.as_ref().map(|t| (self.value_type(t), t.span));
        let ret = match (ret, given) {
            (Some(ret), Some((given, at))) => {
                if given != *ret && given != Ty::Error && *ret != Ty::Error {
                    self.report(errors::mismatch(at, ret, &given, None));
                }
                Some((given, Some(at)))
            }
            (None, Some((given, at))) => Some((given, Some(at))),
            (ret, None) => ret.map(|r| (r.clone(), None)),
        };
        let value = match body {
            LambdaBody::Expr(body) => match ret {
                Some((ret, _)) => {
                    self.expect(*body, &ret);
                    ret
                }
                None => self.infer(*body, None).defaulted(),
            },
            LambdaBody::Block(block) if self.managed => {
                let (ret, at) = ret.unwrap_or((Ty::Void, None));
                self.arrow_block(block, ret, at)
            }
            LambdaBody::Block(block) => {
                self.report(errors::managed_only(block.span, "arrow-block"));
                Ty::Error
            }
        };
        self.pop_scope();
        self.arrows.pop();
        value
    }

    /// The statements of an arrow function, which give a `ret` by `return`.
    fn arrow_block(&mut self, block: &Block, ret: Ty, ret_span: Option<Span>) -> Ty {
        let outer_ret = self.ret.replace((ret.clone(), ret_span));
        let outer_returned = std::mem::take(&mut self.returned);
        // It runs later, when called: it cannot wait for the function around it.
        let outer_async = std::mem::replace(&mut self.flags.in_async, false);
        self.block(&block.stmts);
        if !matches!(ret, Ty::Void | Ty::Error) && !crate::always_returns(self.ast, &block.stmts) {
            let end = block.span.end;
            let closing = Span::new(end.saturating_sub(1), end);
            let at = ret_span.unwrap_or(block.span);
            self.report(errors::missing_return(closing, "=>", &ret, at));
        }
        self.flags.in_async = outer_async;
        self.returned = outer_returned;
        self.ret = outer_ret;
        ret
    }

    /// An arrow function used as a value, in a managed module: its parameters'
    /// types written, its value's written or inferred.
    pub(crate) fn arrow_value(&mut self, id: ExprId) -> Ty {
        let ExprKind::Lambda { params, ret, body } = &self.ast.expr(id).kind else {
            return Ty::Error;
        };
        let mut types = Vec::with_capacity(params.len());
        for (name, annotation) in params {
            let ty = if let Some(t) = annotation {
                self.value_type(t)
            } else {
                let text = self.name(name.symbol).to_owned();
                self.report(errors::arrow_param_type(name.span, &text));
                Ty::Error
            };
            types.push(ty);
        }
        // With no type written, a block gives nothing and a value its own type.
        let wanted = match (ret, body) {
            (Some(t), _) => Some(self.value_type(t)),
            (None, LambdaBody::Block(_)) => Some(Ty::Void),
            (None, LambdaBody::Expr(_)) => None,
        };
        self.value_arrows.insert(id);
        let value = self.arrow(id, &types, wanted.as_ref());
        // Its type is not known: said once, not again where it is given.
        if types.contains(&Ty::Error) {
            return Ty::Error;
        }
        Ty::Callback(types, Box::new(value))
    }

    /// `min(b)`, `max(b)` and `clamp(lo, hi)` on a number, or on a type
    /// parameter that is `Ord`; `None` for another method.
    pub(crate) fn ordering_method(
        &mut self,
        receiver: &Ty,
        name: &str,
        args: &[ExprId],
        span: Span,
    ) -> Option<Ty> {
        let count = match name {
            "min" | "max" => 1,
            "clamp" => 2,
            _ => return None,
        };
        let ordered = receiver.is_numeric() || self.satisfies_param(receiver, Bound::Ord);
        if !ordered {
            return None;
        }
        let me = receiver.clone().defaulted();
        self.arity(span, name, count, args.len(), None);
        self.check_args(args, &vec![me.clone(); count]);
        Some(me)
    }
}
