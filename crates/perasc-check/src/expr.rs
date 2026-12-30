//! Expressions: literals, names, operators, calls, fields and indexing.
//!
//! Typing is bidirectional: the expected type, when known, flows into the
//! expression, so `let x: f32 = 0.5` types the literal as `f32`. A literal whose
//! type nothing decides is `{integer}` or `{float}` until it meets one, and
//! defaults to `i32` or `f64`. No conversion is ever implicit: mixing `i32` and
//! `f64` is an error whose fix inserts the explicit `.toF64()`.

use perasc_diag::{Diagnostic, Span, codes};
use perasc_syntax::ast::{
    ArmBody, BinaryOp, Block, Convention, ExprId, ExprKind, Ident, Symbol, Type, UnaryOp,
};

use crate::constants;
use crate::errors::{self, Conversion};
use crate::generics::GenericUse;
use crate::scope::{self, Kind};
use crate::ty::{Bound, IntTy, Ty};
use crate::{Checker, builtins};

/// Whether a method changes the array it is called on.
fn changes_array(name: &str) -> bool {
    matches!(
        name,
        "push"
            | "pop"
            | "shift"
            | "unshift"
            | "reverse"
            | "sort"
            | "sortBy"
            | "sortByDescending"
            | "setVec4"
            | "setVec2"
    )
}

impl Checker<'_> {
    /// Checks an expression against an expected type, reporting a mismatch.
    pub(crate) fn expect(&mut self, id: ExprId, expected: &Ty) {
        // A callback is written in place, as an arrow function, or, in a
        // managed module, given as a function already made.
        if let Ty::Callback(params, ret) = expected
            && matches!(self.ast.expr(id).kind, ExprKind::Lambda { .. })
        {
            let wanted = (**ret != Ty::Void).then_some(&**ret);
            self.value_arrows.insert(id);
            self.arrow(id, params, wanted);
            // Its type, for code generation (decision 0025).
            self.expr_types.insert(id, expected.clone());
            return;
        }
        let actual = self.infer(id, Some(expected));
        self.coerce(id, &actual, expected);
    }

    /// The type of a value given where one like `hint` is expected, reporting
    /// why it cannot be: `hint`, with what the value says when it does not say
    /// all, `Result<i32, String>` for `Ok(1)` after `Err("no")`.
    pub(crate) fn fit(&mut self, id: ExprId, hint: &Ty) -> Ty {
        self.expect(id, hint);
        if !hint.is_partial() {
            return hint.clone();
        }
        let given = self.expr_types.get(&id);
        given
            .and_then(|given| given.completed(hint))
            .unwrap_or_else(|| hint.clone())
    }

    /// Whether `actual` can be used where `expected` is, reporting why not.
    pub(crate) fn coerce(&mut self, id: ExprId, actual: &Ty, expected: &Ty) -> bool {
        if actual == expected || matches!(actual, Ty::Error) || matches!(expected, Ty::Error) {
            return true;
        }
        let span = self.ast.expr(id).span;
        // Decision 0039: a number is no duration, nor an instant; its unit
        // is written, `Duration.ms(300)`.
        if let Ty::Float(time) = expected
            && time.is_time()
            && !matches!(actual, Ty::Float(f) if f.is_time())
            && matches!(
                actual,
                Ty::IntLit | Ty::FloatLit | Ty::Int(_) | Ty::Float(_)
            )
        {
            let written = self.slice(span).to_owned();
            self.report(errors::time_number(span, time.name(), &written));
            return false;
        }
        match (actual, expected) {
            (Ty::IntLit, Ty::Int(int)) => {
                self.range_check(id, *int);
                self.settle(id, expected);
                true
            }
            // A float literal, and an integer one (decision 0030, option b),
            // takes the float type it is used as, as in Swift and Go.
            (Ty::FloatLit, Ty::Float(_)) | (Ty::IntLit, Ty::Float(_) | Ty::FloatLit) => {
                self.settle(id, expected);
                true
            }
            // A function that cannot be a value: generic, or with a parameter
            // `sink` or `inout` (decision 0025).
            (Ty::Fn(fn_id, _), Ty::Callback(params, ret)) => {
                let fits = self.fns.get(fn_id.0).is_some_and(|sig| {
                    sig.generics.is_empty()
                        && sig.conventions.iter().all(|c| *c == Convention::Let)
                        && sig.params == *params
                        && sig.ret == **ret
                });
                if !fits {
                    self.report(errors::mismatch(span, expected, actual, None));
                }
                fits
            }
            _ => {
                // `None` and `[]` take the type the context expects, `Ok(x)`
                // and `Err(e)` the side they do not say: code generation needs
                // to know what they hold.
                if (actual.is_partial() || expected.is_partial())
                    && let Some(whole) = actual.completed(expected)
                {
                    self.fill_in(id, &whole);
                    return true;
                }
                // Decision 0034, option d1: an integer division where a
                // float is expected is shown, and fixed there.
                if matches!(actual, Ty::Int(_))
                    && matches!(expected, Ty::Float(_))
                    && let Some(division) = self.division_behind(id)
                    && let ExprKind::Binary { lhs, rhs, .. } = self.ast.expr(division).kind
                {
                    let operand = |c: &Self, side: ExprId| {
                        let e = c.ast.expr(side);
                        let wrap =
                            matches!(e.kind, ExprKind::Binary { .. } | ExprKind::Unary { .. });
                        (e.span, wrap)
                    };
                    let method = expected.conversion().unwrap_or("toF64");
                    let (l, r) = (operand(self, lhs), operand(self, rhs));
                    let division = self.ast.expr(division).span;
                    self.report(errors::truncated(
                        span,
                        expected,
                        actual,
                        division,
                        [l, r],
                        method,
                    ));
                    return false;
                }
                let conversion = self.conversion(id, actual, expected);
                self.report(errors::mismatch(span, expected, actual, conversion));
                false
            }
        }
    }

    /// A division of two integers: `id` itself, in parentheses or not.
    pub(crate) fn int_division(&self, id: ExprId) -> Option<ExprId> {
        match &self.ast.expr(id).kind {
            ExprKind::Paren(inner) => self.int_division(*inner),
            ExprKind::Binary {
                op: BinaryOp::Div,
                lhs,
                rhs,
            } => {
                let int = |side: &ExprId| {
                    matches!(self.expr_types.get(side), Some(Ty::Int(_) | Ty::IntLit))
                };
                (int(lhs) && int(rhs)).then_some(id)
            }
            _ => None,
        }
    }

    /// The integer division behind a value: written there, or the one that
    /// initialised the `const` it names (decision 0034, d1).
    fn division_behind(&self, id: ExprId) -> Option<ExprId> {
        if let Some(division) = self.int_division(id) {
            return Some(division);
        }
        let index = self.resolved.get(&id)?;
        self.int_divisions.get(index).copied()
    }

    /// The explicit conversion turning a number of type `from` into `to`.
    fn conversion(&self, id: ExprId, from: &Ty, to: &Ty) -> Option<Conversion> {
        let method = to.conversion()?;
        if !matches!(from, Ty::Int(_) | Ty::Float(_)) {
            return None;
        }
        let expr = self.ast.expr(id);
        let parenthesize = matches!(expr.kind, ExprKind::Binary { .. } | ExprKind::Unary { .. });
        Some(Conversion {
            span: expr.span,
            method,
            parenthesize,
        })
    }

    /// The value of an integer literal, possibly negated and parenthesized.
    fn literal(&self, id: ExprId) -> Option<(u64, bool)> {
        match &self.ast.expr(id).kind {
            ExprKind::Int(value) => Some((*value, false)),
            ExprKind::Paren(inner) | ExprKind::Made(_, inner) => self.literal(*inner),
            ExprKind::Unary {
                op: UnaryOp::Neg,
                operand,
            } => match self.ast.expr(*operand).kind {
                ExprKind::Int(value) => Some((value, true)),
                _ => None,
            },
            _ => None,
        }
    }

    /// `E0212` when an integer literal does not fit the type it takes.
    fn range_check(&mut self, id: ExprId, int: IntTy) {
        let Some((value, negative)) = self.literal(id) else {
            return;
        };
        let fits = if negative {
            value <= int.min_magnitude()
        } else {
            value <= int.max()
        };
        if fits {
            return;
        }
        let span = self.ast.expr(id).span;
        let literal = self.slice(span).to_owned();
        let min = if int.signed() {
            format!("-{}", int.min_magnitude())
        } else {
            "0".to_owned()
        };
        let max = int.max().to_string();
        self.report(errors::out_of_range(
            span,
            &literal,
            &Ty::Int(int),
            &min,
            &max,
        ));
    }

    /// The type of an expression; `expected` guides literals, arrays and `Some`.
    pub(crate) fn infer(&mut self, id: ExprId, expected: Option<&Ty>) -> Ty {
        let ty = self.infer_inner(id, expected);
        self.expr_types.insert(id, ty.clone());
        ty
    }

    /// Records the whole type of a value that did not say all of its own, down to
    /// the values it is made of.
    pub(crate) fn fill_in(&mut self, id: ExprId, ty: &Ty) {
        if self.expr_types.get(&id).is_none_or(|t| !t.is_partial()) {
            return;
        }
        self.expr_types.insert(id, ty.clone());
        let ast = self.ast;
        match (&ast.expr(id).kind, ty) {
            (ExprKind::Paren(inner) | ExprKind::Lent(inner) | ExprKind::Made(_, inner), _) => {
                self.fill_in(*inner, ty);
            }
            (ExprKind::Array(items), Ty::Array(of)) => {
                for &item in items {
                    self.fill_in(item, of);
                }
            }
            (ExprKind::Match { arms, .. }, _) => {
                for arm in arms {
                    if let ArmBody::Expr(value) = arm.body {
                        self.fill_in(value, ty);
                    }
                }
            }
            // `Some(x)`, `Ok(x)`, `Err(e)`.
            (ExprKind::Call { callee, args, .. }, Ty::Option(_) | Ty::Result(..)) => {
                let ExprKind::Name(made) = ast.expr(*callee).kind else {
                    return;
                };
                let of = match (ast.name(made), ty) {
                    ("Some", Ty::Option(of)) => of,
                    ("Ok", Ty::Result(ok, _)) => ok,
                    ("Err", Ty::Result(_, err)) => err,
                    _ => return,
                };
                for &arg in args {
                    self.fill_in(arg, of);
                }
            }
            _ => {}
        }
    }

    /// `E0229` at each value whose type nothing says, `const r = None;`: it
    /// passed for any type at each use (finding F456).
    pub(crate) fn untyped(&mut self) {
        let mut found: Vec<(Span, Ty)> = Vec::new();
        let mut left = None;
        for (id, ty) in self.expr_types.iter().filter(|(_, ty)| ty.is_partial()) {
            let expr = self.ast.expr(*id);
            // Where the type is made, `None`, `[]` or `Ok(x)`, not each value
            // it goes to.
            let made = match &expr.kind {
                ExprKind::Name(symbol) => self.ast.name(*symbol) == "None",
                ExprKind::Array(items) => items.is_empty(),
                ExprKind::Call { .. } => matches!(ty, Ty::Result(..)),
                _ => false,
            };
            if made {
                found.push((expr.span, ty.clone()));
            } else {
                left = Some((expr.span, ty.clone()));
            }
        }
        if found.is_empty() {
            found.extend(left);
        }
        for (span, ty) in found {
            self.report(errors::untyped(span, &ty));
        }
    }

    /// Gives a literal expression the concrete type the context chose for it, down
    /// to the literals it is made of: in `x + (1 + 2)` with `x: i64`, all are `i64`.
    fn settle(&mut self, id: ExprId, ty: &Ty) {
        if !matches!(self.expr_types.get(&id), Some(Ty::IntLit | Ty::FloatLit)) {
            return;
        }
        self.expr_types.insert(id, ty.clone());
        match self.ast.expr(id).kind {
            ExprKind::Paren(inner) | ExprKind::Made(_, inner) => self.settle(inner, ty),
            ExprKind::Unary { op, operand } if op != UnaryOp::Not => self.settle(operand, ty),
            ExprKind::Binary { op, lhs, rhs }
                if !op.is_comparison() && !matches!(op, BinaryOp::And | BinaryOp::Or) =>
            {
                self.settle(lhs, ty);
                self.settle(rhs, ty);
            }
            _ => {}
        }
    }

    /// The names of a pair, then the value that reads them (decision 0094).
    fn paired(&mut self, block: &Block, value: ExprId, expected: Option<&Ty>) -> Ty {
        self.scopes.push();
        self.block(&block.stmts);
        let ty = self.infer(value, expected);
        self.pop_scope();
        ty
    }

    #[allow(clippy::too_many_lines)]
    fn infer_inner(&mut self, id: ExprId, expected: Option<&Ty>) -> Ty {
        let expr = self.ast.expr(id);
        let span = expr.span;
        match &expr.kind {
            ExprKind::Int(_) => Ty::IntLit,
            ExprKind::Float(_) => Ty::FloatLit,
            ExprKind::String(_) => Ty::String,
            ExprKind::Bool(_) => Ty::Bool,
            ExprKind::Array(items) => self.array(items, expected),
            ExprKind::Tuple(items) => self.tuple_expr(items, expected),
            // An arrow function as a value, in both modes (decision 0025); in
            // an owned module, code generation refuses one that captures.
            ExprKind::Lambda { .. } => self.arrow_value(id),
            ExprKind::Name(symbol) => {
                if let Some(index) = self.scopes.lookup(*symbol) {
                    self.resolved.insert(id, index);
                    self.capture(index, span);
                    // Where its option is expected, a narrowed name is the
                    // option whole, `return node;` (finding F114).
                    if let Some(option) = self.narrowed_now.get(&index).cloned()
                        && expected == Some(&option)
                    {
                        self.read_name(*symbol, span);
                        return option;
                    }
                    if self.narrowed_now.contains_key(&index) {
                        self.narrowed.insert(id);
                    }
                } else if let Some(value) = constants::alone(self.name(*symbol)) {
                    // A float literal: the type its place asks for.
                    self.constants.insert(id, value);
                    return Ty::FloatLit;
                }
                self.read_name(*symbol, span)
            }
            ExprKind::Paren(inner) | ExprKind::Lent(inner) => self.infer(*inner, expected),
            ExprKind::Made(block, value) => self.paired(block, *value, expected),
            ExprKind::Unary { op, operand } => self.unary(*op, *operand, span, expected),
            ExprKind::Binary { op, lhs, rhs } => self.binary(*op, *lhs, *rhs, span, expected),
            ExprKind::Call {
                callee,
                types,
                args,
            } => self.call(id, *callee, types, args, span, expected),
            ExprKind::Template { exprs, .. } => {
                // Strings as they are; numbers and booleans as `toString()`
                // writes them.
                for &e in exprs {
                    let ty = self.infer(e, None).defaulted();
                    let fits = matches!(
                        ty,
                        Ty::String | Ty::Bool | Ty::Int(_) | Ty::Float(_) | Ty::Error
                    );
                    if !fits {
                        let span = self.ast.expr(e).span;
                        self.report(errors::template_value(span, &ty));
                    }
                }
                Ty::String
            }
            ExprKind::Field { base, name } => {
                if let Some(ty) = self.named_constant(id, *base, name) {
                    return ty;
                }
                if let Some(ty) = self.enum_variant(*base, name, None, span, expected) {
                    return ty;
                }
                let base_ty = self.infer(*base, None);
                let ty = self.field(&base_ty, name.symbol, name.span);
                // A field narrowed by a test is its value, but where its
                // option is expected (findings F114, F115).
                match self.narrowed_field(id) {
                    Some(inner) if expected != Some(&ty) => {
                        self.narrowed.insert(id);
                        inner
                    }
                    _ => ty,
                }
            }
            ExprKind::Match { scrutinee, arms } => {
                self.match_expr(*scrutinee, arms, span, expected)
            }
            ExprKind::Index { base, index } => {
                let base_ty = self.infer(*base, None);
                self.expect_integer(*index);
                match base_ty {
                    Ty::Array(element) => *element,
                    Ty::Error => Ty::Error,
                    other => {
                        self.refuse(span, "[]", &other);
                        Ty::Error
                    }
                }
            }
            ExprKind::Try(inner) => match self.infer(*inner, None) {
                Ty::Option(value) => {
                    self.check_try(span, &Ty::Option(Box::new(Ty::Error)));
                    *value
                }
                Ty::Result(value, error) => {
                    self.check_try(span, &Ty::Result(Box::new(Ty::Error), error));
                    *value
                }
                Ty::Error => Ty::Error,
                other => {
                    self.refuse(span, "?", &other);
                    Ty::Error
                }
            },
            ExprKind::Error => Ty::Error,
        }
    }

    /// `E0225` unless the function returns what `?` returns early: an option
    /// for an option, a result with the same error for a result.
    fn check_try(&mut self, span: Span, early: &Ty) {
        let ret = self.ret.as_ref().map(|(t, _)| t.clone());
        let fits = match (&ret, early) {
            (Some(Ty::Option(_)), Ty::Option(_)) | (Some(Ty::Error) | None, _) => true,
            (Some(Ty::Result(_, have)), Ty::Result(_, want)) => {
                have == want || **have == Ty::Error || **want == Ty::Error
            }
            _ => false,
        };
        if !fits {
            self.report(errors::try_return(span, early, ret.as_ref()));
        }
    }

    /// An index must be an integer.
    fn expect_integer(&mut self, index: ExprId) {
        let ty = self.infer(index, Some(&Ty::Int(IntTy::I32)));
        if !ty.is_integer() && ty != Ty::Error {
            let span = self.ast.expr(index).span;
            let conversion = self.conversion(index, &ty, &Ty::Int(IntTy::I32));
            self.report(errors::mismatch(
                span,
                &Ty::Int(IntTy::I32),
                &ty,
                conversion,
            ));
        }
    }

    /// A name read as a value: marks it used.
    fn read_name(&mut self, symbol: Symbol, span: Span) -> Ty {
        let Some(index) = self.scopes.lookup(symbol) else {
            let name = self.name(symbol).to_owned();
            if let Some(ty) = self.host_value(&name, span) {
                return ty;
            }
            let name = name.as_str();
            let suggestion = scope::suggest(name, self.scopes.visible_names()).map(str::to_owned);
            // The suggested name was probably meant: count it as read, so that the
            // typo does not also make it "never read".
            if let Some(meant) = suggestion
                .as_deref()
                .and_then(|s| self.scopes.lookup_name(s))
                && let Some(binding) = self.scopes.bindings.get_mut(meant)
            {
                binding.used = true;
            }
            self.report(errors::undefined(span, name, suggestion.as_deref()));
            return Ty::Error;
        };
        let Some(binding) = self.scopes.bindings.get_mut(index) else {
            return Ty::Error;
        };
        binding.used = true;
        match binding.kind {
            // A structure or `Some` alone is not a value: it must be called.
            Kind::Struct(_) | Kind::Some | Kind::Ok | Kind::Err => Ty::Error,
            // A function of the module, not called: a value of a function
            // type (decision 0025); one that cannot be stays `fn name`, which
            // no function type takes.
            Kind::Fn(id) => {
                let ty = binding.ty.clone();
                self.function_value(id).unwrap_or(ty)
            }
            _ => binding.ty.clone(),
        }
    }

    fn array(&mut self, items: &[ExprId], expected: Option<&Ty>) -> Ty {
        let expected_element = match expected {
            Some(Ty::Array(element)) => Some((**element).clone()),
            _ => None,
        };
        let mut element: Option<Ty> = expected_element.clone();
        for (k, &item) in items.iter().enumerate() {
            match element.clone() {
                // Decision 0030, option b: integer literals before a float
                // take its type, `[1, s, 0]`.
                Some(Ty::IntLit) => {
                    let actual = self.infer(item, None);
                    if actual.is_float() {
                        let float = if actual == Ty::FloatLit {
                            Ty::Float(crate::ty::FloatTy::F64)
                        } else {
                            actual.clone()
                        };
                        for &before in &items[..k] {
                            self.settle(before, &float);
                        }
                        self.coerce(item, &actual, &float);
                        element = Some(float);
                    } else {
                        let merged = self.merge(item, &actual, &Ty::IntLit);
                        element = Some(merged);
                    }
                }
                Some(e) => {
                    let actual = self.infer(item, Some(&e));
                    let merged = self.merge(item, &actual, &e);
                    element = Some(merged);
                }
                None => element = Some(self.infer(item, None)),
            }
        }
        let element = element.map_or(Ty::Error, Ty::defaulted);
        // `[None, Some(1)]`: what comes after says what came before.
        for &item in items {
            self.fill_in(item, &element);
        }
        Ty::Array(Box::new(element))
    }

    /// The common type of an element and the array so far.
    fn merge(&mut self, item: ExprId, actual: &Ty, so_far: &Ty) -> Ty {
        match (actual, so_far) {
            (Ty::Int(_) | Ty::Float(_), Ty::IntLit | Ty::FloatLit)
                if actual.is_float() == so_far.is_float() =>
            {
                actual.clone()
            }
            _ => {
                self.coerce(item, actual, so_far);
                actual.completed(so_far).unwrap_or_else(|| so_far.clone())
            }
        }
    }

    fn unary(&mut self, op: UnaryOp, operand: ExprId, span: Span, expected: Option<&Ty>) -> Ty {
        match op {
            UnaryOp::Neg => {
                let ty = self.infer(operand, expected);
                let unsigned = matches!(ty, Ty::Int(int) if !int.signed());
                // A parameter may stand for an unsigned integer: only a
                // `Float` one can be negated.
                let negatable = match &ty {
                    Ty::Param(..) => self.satisfies(&ty, Bound::Float),
                    Ty::Vector(_) => true,
                    _ => ty.is_numeric() && !unsigned,
                };
                if negatable || ty == Ty::Error {
                    ty
                } else {
                    self.invalid_operator(span, "-", &ty, Bound::Float);
                    Ty::Error
                }
            }
            UnaryOp::Not => {
                let ty = self.infer(operand, Some(&Ty::Bool));
                if !matches!(ty, Ty::Bool | Ty::Error) {
                    self.refuse(span, "!", &ty);
                }
                Ty::Bool
            }
            UnaryOp::BitNot => {
                let ty = self.infer(operand, expected);
                if ty.is_integer() || ty == Ty::Error || self.satisfies_param(&ty, Bound::Integer) {
                    ty
                } else {
                    self.invalid_operator(span, "~", &ty, Bound::Integer);
                    Ty::Error
                }
            }
            UnaryOp::Borrow => {
                self.marked.push((operand, span));
                let ty = self.infer(operand, expected);
                if self.computed_written(operand) {
                    return Ty::Error;
                }
                // What is lent changes in place: a collection, and in a
                // managed module a structure too.
                let inside = matches!(ty, Ty::Array(_) | Ty::Map(..) | Ty::Set(_));
                if !(inside || self.managed && matches!(ty, Ty::Struct(..))) {
                    self.given_by_match(operand);
                }
                // In an owned module, with what its arguments own.
                if self.managed {
                    self.change(operand, self.root(operand));
                }
                ty
            }
            // `await p`: the value of a promise, in an `async` function.
            UnaryOp::Await => {
                let wanted = expected.map(|t| Ty::Promise(Box::new(t.clone())));
                let ty = self.infer(operand, wanted.as_ref());
                if !self.managed {
                    self.report(errors::managed_only(span, "await"));
                    return Ty::Error;
                }
                if !self.flags.in_async {
                    self.report(errors::managed_only(span, "await-sync"));
                }
                match ty {
                    Ty::Promise(inner) => *inner,
                    Ty::Error => Ty::Error,
                    other => {
                        let want = Ty::Promise(Box::new(other.clone()));
                        let at = self.ast.expr(operand).span;
                        self.report(errors::mismatch(at, &want, &other, None));
                        Ty::Error
                    }
                }
            }
        }
    }

    fn binary(
        &mut self,
        op: BinaryOp,
        lhs: ExprId,
        rhs: ExprId,
        span: Span,
        expected: Option<&Ty>,
    ) -> Ty {
        if matches!(op, BinaryOp::And | BinaryOp::Or) {
            let mut narrowed = Vec::new();
            for side in [lhs, rhs] {
                let ty = self.infer(side, Some(&Ty::Bool));
                if !matches!(ty, Ty::Bool | Ty::Error) {
                    let side_span = self.ast.expr(side).span;
                    self.refuse(side_span, op.symbol(), &ty);
                }
                // Decision 0045: the right operand with what the left one
                // proves, true for `&&`, false for `||`.
                if side == lhs {
                    let facts = self.operand_facts(lhs, op == BinaryOp::And);
                    narrowed = self.narrow_all(facts);
                }
            }
            self.undo_all(narrowed);
            return Ty::Bool;
        }
        // Operands of a comparison are guided by each other, not by the `bool` result.
        let operand_hint = if op.is_comparison() { None } else { expected };
        let lt = self.infer(lhs, operand_hint);
        let rt = self.infer(rhs, operand_hint.or(Some(&lt)));
        if let Some(ty) = self.time_binary(op, (lhs, &lt), (rhs, &rt), span) {
            return ty;
        }
        if let Some(ty) = self.vector_binary(op, (lhs, &lt), (rhs, &rt), span) {
            return ty;
        }
        // An operand the operator cannot take at all: say so, rather than
        // "mismatched types" against the other operand.
        for (side, ty) in [(lhs, &lt), (rhs, &rt)] {
            if !self.operand_allowed(op, ty) {
                let side_span = self.ast.expr(side).span;
                self.invalid_operator(side_span, op.symbol(), ty, needed_bound(op));
                return if op.is_comparison() {
                    Ty::Bool
                } else {
                    Ty::Error
                };
            }
        }
        let Some(common) = self.unify(lhs, &lt, rhs, &rt) else {
            return Ty::Error;
        };
        let allowed = self.operand_allowed(op, &common);
        if !allowed && common != Ty::Error {
            self.invalid_operator(span, op.symbol(), &common, needed_bound(op));
            return Ty::Error;
        }
        if op == BinaryOp::ShrU {
            return self.unsigned_shift(&common, span);
        }
        if op.is_comparison() { Ty::Bool } else { common }
    }

    /// Decision 0079, u1: what `a >>> b` gives, its result read unsigned as
    /// TypeScript reads it: a `u32` from an `i32` or a `u32`, a `u64` from an
    /// `i64` or a `u64`. The narrower integers are refused.
    fn unsigned_shift(&mut self, common: &Ty, span: Span) -> Ty {
        match common {
            Ty::Error => Ty::Error,
            Ty::IntLit | Ty::Int(IntTy::I32 | IntTy::U32) => Ty::Int(IntTy::U32),
            Ty::Int(IntTy::I64 | IntTy::U64) => Ty::Int(IntTy::U64),
            _ => {
                self.invalid_operator(span, ">>>", common, Bound::Integer);
                Ty::Error
            }
        }
    }

    /// The common type of two operands, or `None` after reporting a mismatch.
    /// Mixed numbers are never converted silently: the fix converts toward the float,
    /// or the wider integer, as in `x.toF64() + y`.
    fn unify(&mut self, lhs: ExprId, lt: &Ty, rhs: ExprId, rt: &Ty) -> Option<Ty> {
        // An operand already reported makes the whole expression an error: nothing
        // computed from it is reported again.
        if matches!(lt, Ty::Error) || matches!(rt, Ty::Error) {
            return Some(Ty::Error);
        }
        if lt == rt {
            return Some(lt.clone());
        }
        match (lt, rt) {
            (Ty::IntLit | Ty::FloatLit, Ty::Int(_) | Ty::Float(_) | Ty::FloatLit) => {
                self.coerce(lhs, lt, rt).then(|| rt.clone())
            }
            (Ty::Int(_) | Ty::Float(_), Ty::IntLit | Ty::FloatLit) => {
                self.coerce(rhs, rt, lt).then(|| lt.clone())
            }
            (Ty::FloatLit, Ty::IntLit) => self.coerce(rhs, rt, lt).then(|| lt.clone()),
            (Ty::Int(a), Ty::Int(b)) => {
                // Convert the narrower one.
                let (narrow, narrow_ty, wide) = if IntTy::max(*a) < IntTy::max(*b) {
                    (lhs, lt, rt)
                } else {
                    (rhs, rt, lt)
                };
                self.coerce(narrow, narrow_ty, wide);
                None
            }
            (Ty::Int(_), Ty::Float(_)) => {
                self.coerce(lhs, lt, rt);
                None
            }
            // A float on the left, or anything else: convert the right operand.
            // `x == None` and `None == x` convert, and are a `bool`: they had
            // no type, and passed for a `String` (finding F456).
            _ => {
                let whole = lt.completed(rt);
                if let Some(whole) = &whole {
                    self.fill_in(lhs, whole);
                }
                self.coerce(rhs, rt, whole.as_ref().unwrap_or(lt));
                whole
            }
        }
    }

    // --- Calls, fields and methods ------------------------------------------

    fn call(
        &mut self,
        id: ExprId,
        callee: ExprId,
        types: &[Type],
        args: &[ExprId],
        span: Span,
        expected: Option<&Ty>,
    ) -> Ty {
        let callee_expr = self.ast.expr(callee);
        match &callee_expr.kind {
            ExprKind::Name(symbol) => {
                if let Some(index) = self.scopes.lookup(*symbol) {
                    self.resolved.insert(callee, index);
                    self.capture(index, callee_expr.span);
                } else {
                    let text = self.name(*symbol).to_owned();
                    if let Some(ty) = self.vector_construct(&text, args, span) {
                        return ty;
                    }
                }
                let written: Vec<Ty> = types.iter().map(|t| self.resolve_type(t)).collect();
                let call = Call {
                    id,
                    name_span: callee_expr.span,
                    span,
                    types: (!types.is_empty()).then_some(written),
                };
                // A variable of a function type is a value the call goes
                // through: its type, for code generation (decision 0025).
                let held = self
                    .scopes
                    .lookup(*symbol)
                    .and_then(|i| self.scopes.bindings.get(i))
                    .filter(|b| matches!(b.ty, Ty::Callback(..)) && !matches!(b.kind, Kind::Fn(_)))
                    .map(|b| b.ty.clone());
                if let Some(ty) = held {
                    self.expr_types.insert(callee, ty);
                    // Taken out of its option by a test: only its value is
                    // called (finding F459).
                    let index = self.scopes.lookup(*symbol);
                    if index.is_some_and(|i| self.narrowed_now.contains_key(&i)) {
                        self.narrowed.insert(callee);
                    }
                }
                self.call_name(*symbol, &call, args, expected)
            }
            ExprKind::Field { base, name } => {
                let site = crate::methods::CallSite {
                    call: id,
                    args,
                    span,
                    expected,
                };
                if let Some(ty) = self.named_call(&site, *base, name, span) {
                    return ty;
                }
                if let Some(ty) = self.static_method(&site, *base, name) {
                    return ty;
                }
                if let Some(ty) = self.enum_variant(*base, name, Some(args), span, expected) {
                    return ty;
                }
                let receiver = self.receiver(*base, name.symbol);
                if let Some(ty) = self.whole_call(id, *base, &receiver, name, args) {
                    return ty;
                }
                if let Some(ty) = self.user_method(&site, *base, &receiver, name) {
                    return ty;
                }
                if let Some(ty) = self
                    .time_method(&site, &receiver, name)
                    .or_else(|| self.json_method(&site, &receiver, name))
                {
                    return ty;
                }
                // `push` and `pop` change the array, `set` and `delete` the map: it must
                // be one that can change.
                let changes = match receiver {
                    Ty::Array(_) => changes_array(self.name(name.symbol)),
                    Ty::Map(..) | Ty::Set(_) => {
                        matches!(self.name(name.symbol), "set" | "add" | "delete" | "clear")
                    }
                    _ => false,
                };
                if let Some(ty) = self.held_function(callee, &receiver, name, args, span) {
                    return ty;
                }
                if changes {
                    self.change(*base, self.root(*base));
                }
                self.method_call(&receiver, name.symbol, name.span, args, span)
            }
            _ => {
                let ty = self.infer(callee, None);
                if let Ty::Callback(params, ret) = &ty {
                    self.arity(span, "=>", params.len(), args.len(), None);
                    self.check_args(args, params);
                    return (**ret).clone();
                }
                self.check_args(args, &[]);
                if ty != Ty::Error {
                    self.refuse(callee_expr.span, "()", &ty);
                }
                Ty::Error
            }
        }
    }

    fn call_name(
        &mut self,
        symbol: Symbol,
        call: &Call,
        args: &[ExprId],
        expected: Option<&Ty>,
    ) -> Ty {
        let (name_span, span) = (call.name_span, call.span);
        if self.scopes.lookup(symbol).is_none() {
            let name = self.name(symbol).to_owned();
            if let Some(ty) = self.host_call(&name, args, span) {
                return ty;
            }
        }
        let Some(index) = self.scopes.lookup(symbol) else {
            self.read_name(symbol, name_span);
            self.check_args(args, &[]);
            return Ty::Error;
        };
        let kind = match self.scopes.bindings.get_mut(index) {
            Some(binding) => {
                binding.used = true;
                binding.kind.clone()
            }
            None => return Ty::Error,
        };
        let name = self.name(symbol);
        match kind {
            Kind::Fn(id) => self.call_fn(id, name, call, args, expected),
            Kind::Struct(id) => {
                let declared = self.scopes.bindings.get(index).and_then(|b| b.span);
                self.construct(id, name, declared, call, args, expected)
            }
            Kind::Some => {
                self.arity(span, name, 1, args.len(), None);
                let inner = match expected {
                    Some(Ty::Option(inner)) if **inner != Ty::Error => Some((**inner).clone()),
                    _ => None,
                };
                let ty = match (args.first(), inner) {
                    (Some(&arg), Some(inner)) => self.fit(arg, &inner),
                    (Some(&arg), None) => self.infer(arg, None).defaulted(),
                    (None, _) => Ty::Error,
                };
                self.check_args(args.get(1..).unwrap_or(&[]), &[]);
                Ty::Option(Box::new(ty))
            }
            Kind::Ok | Kind::Err => {
                self.arity(span, name, 1, args.len(), None);
                let ok = kind == Kind::Ok;
                let (want_ok, want_err) = match expected {
                    Some(Ty::Result(o, e)) => (Some((**o).clone()), Some((**e).clone())),
                    _ => (None, None),
                };
                let side = if ok {
                    want_ok.clone()
                } else {
                    want_err.clone()
                };
                let given = match (args.first(), side.filter(|t| *t != Ty::Error)) {
                    (Some(&arg), Some(side)) => self.fit(arg, &side),
                    (Some(&arg), None) => self.infer(arg, None).defaulted(),
                    (None, _) => Ty::Error,
                };
                self.check_args(args.get(1..).unwrap_or(&[]), &[]);
                if ok {
                    Ty::Result(Box::new(given), Box::new(want_err.unwrap_or(Ty::Error)))
                } else {
                    Ty::Result(Box::new(want_ok.unwrap_or(Ty::Error)), Box::new(given))
                }
            }
            _ => {
                let ty = self
                    .scopes
                    .bindings
                    .get(index)
                    .map_or(Ty::Error, |b| b.ty.clone());
                // A function kept in a variable or a parameter.
                if let Ty::Callback(params, ret) = &ty {
                    let declared = self.scopes.bindings.get(index).and_then(|b| b.span);
                    self.arity(span, name, params.len(), args.len(), declared);
                    self.check_args(args, params);
                    return (**ret).clone();
                }
                self.check_args(args, &[]);
                if ty != Ty::Error {
                    self.refuse(name_span, "()", &ty);
                }
                Ty::Error
            }
        }
    }

    /// A call to a function of the module, generic or not.
    fn call_fn(
        &mut self,
        id: crate::ty::FnId,
        name: &str,
        call: &Call,
        args: &[ExprId],
        expected: Option<&Ty>,
    ) -> Ty {
        let Some(sig) = self.fns.get(id.0) else {
            return Ty::Error;
        };
        let (params, conventions, ret, declared, generics) = (
            sig.params.clone(),
            sig.conventions.clone(),
            sig.ret.clone(),
            Some(sig.name_span),
            sig.generics.clone(),
        );
        self.arity(call.span, name, params.len(), args.len(), declared);
        if !self.type_argument_count(call, name, generics.len()) {
            self.check_args(args, &[]);
            return Ty::Error;
        }
        if generics.is_empty() {
            self.check_args(args, &params);
            self.check_marks(args, &conventions);
            return ret;
        }
        let use_ = GenericUse {
            name,
            span: call.span,
            generics: &generics,
            params: &params,
            ret: &ret,
            receiver: None,
        };
        let (types, ret) = self.infer_generic(&use_, call.types.as_deref(), args, expected);
        self.check_marks(args, &conventions);
        self.calls.insert(call.id, (id, types));
        ret
    }

    /// A structure built from its fields: `Point(1.0, 2.0)`, or `Pair(1, "a")`,
    /// whose type arguments come from the fields.
    fn construct(
        &mut self,
        id: crate::ty::StructId,
        name: &str,
        declared: Option<Span>,
        call: &Call,
        args: &[ExprId],
        expected: Option<&Ty>,
    ) -> Ty {
        let (fields, generics): (Vec<Ty>, _) = self
            .structs
            .get(id.0)
            .map(|s| {
                (
                    s.fields.iter().map(|(_, t)| t.clone()).collect(),
                    s.generics.clone(),
                )
            })
            .unwrap_or_default();
        self.arity(call.span, name, fields.len(), args.len(), declared);
        if !self.type_argument_count(call, name, generics.len()) {
            self.check_args(args, &[]);
            return Ty::Error;
        }
        if generics.is_empty() {
            self.check_args(args, &fields);
            return Ty::Struct(id, name.to_owned());
        }
        let own = Self::identity(&generics);
        let ret = self.struct_instance(id, own);
        let use_ = GenericUse {
            name,
            span: call.span,
            generics: &generics,
            params: &fields,
            ret: &ret,
            receiver: None,
        };
        self.infer_generic(&use_, call.types.as_deref(), args, expected)
            .1
    }

    /// `E0216` when the type arguments written are not as many as the type
    /// parameters; whether they are.
    fn type_argument_count(&mut self, call: &Call, name: &str, expected: usize) -> bool {
        let Some(types) = &call.types else {
            return true;
        };
        if types.len() == expected {
            return true;
        }
        self.report(errors::type_argument_count(
            call.span,
            name,
            expected,
            types.len(),
        ));
        false
    }

    /// `E0214` when the number of arguments is wrong.
    pub(crate) fn arity(
        &mut self,
        span: Span,
        name: &str,
        expected: usize,
        found: usize,
        declared: Option<Span>,
    ) {
        if expected != found {
            self.report(errors::argument_count(
                span, name, expected, found, declared,
            ));
        }
    }

    /// `E0206` on every `&` but those of `inout` arguments, once the module is
    /// checked: a call with another error says nothing of its arguments'.
    pub(crate) fn stray_marks(&mut self) {
        let known = |d: &Diagnostic| d.code == codes::INOUT_MARKER;
        if self.diagnostics.iter().all(known) {
            for (_, span) in std::mem::take(&mut self.marked) {
                self.report(errors::inout_marker(span, false));
            }
        }
    }

    /// `E0206` on an argument of an `inout` parameter written without `&`,
    /// after the arguments, which record theirs.
    pub(crate) fn check_marks(&mut self, args: &[ExprId], conventions: &[Convention]) {
        for (&arg, convention) in args.iter().zip(conventions) {
            if *convention != Convention::Inout {
                continue;
            }
            let mut place = arg;
            let marked = loop {
                match self.ast.expr(place).kind {
                    ExprKind::Paren(inner) => place = inner,
                    ExprKind::Unary {
                        op: UnaryOp::Borrow,
                        operand,
                    } => {
                        let held = self.marked.len();
                        self.marked.retain(|(marked, _)| *marked != operand);
                        break self.marked.len() < held;
                    }
                    _ => break false,
                }
            };
            if !marked {
                self.report(errors::inout_marker(self.ast.expr(arg).span, true));
            }
        }
    }

    /// Checks arguments against parameter types; extra arguments are still checked.
    pub(crate) fn check_args(&mut self, args: &[ExprId], params: &[Ty]) {
        for (i, &arg) in args.iter().enumerate() {
            match params.get(i) {
                Some(ty) => self.expect(arg, ty),
                None => {
                    self.infer(arg, None);
                }
            }
        }
    }

    /// The type of a method's receiver. A narrowed option keeps the methods
    /// of `Option`: `x.unwrapOr(…)` after `if (x.isNone())`, written before
    /// decision 0028, reads the option whole, as TypeScript lets `x ?? y`
    /// stand after `x` is narrowed.
    fn receiver(&mut self, base: ExprId, method: Symbol) -> Ty {
        let index = match self.ast.expr(base).kind {
            ExprKind::Name(symbol) => self.scopes.lookup(symbol),
            _ => None,
        };
        // A field narrowed, read whole by the methods of `Option`.
        let reads_whole = matches!(self.name(method), "isSome" | "isNone" | "unwrapOr");
        if reads_whole && self.narrowed_field(base).is_some() {
            let fields = std::mem::take(&mut self.narrowed_fields);
            let ty = self.infer(base, None);
            self.narrowed_fields = fields;
            return ty;
        }
        let whole = index.and_then(|i| self.narrowed_now.get(&i).cloned().map(|t| (i, t)));
        let Some((index, option)) =
            whole.filter(|_| matches!(self.name(method), "isSome" | "isNone" | "unwrapOr"))
        else {
            return self.infer(base, None);
        };
        let narrowed = self.narrowed_now.remove(&index);
        let value = self
            .scopes
            .bindings
            .get_mut(index)
            .map(|b| std::mem::replace(&mut b.ty, option));
        let ty = self.infer(base, None);
        if let (Some(b), Some(value)) = (self.scopes.bindings.get_mut(index), value) {
            b.ty = value;
        }
        if let Some(narrowed) = narrowed {
            self.narrowed_now.insert(index, narrowed);
        }
        ty
    }

    /// `button.onPress(1)`: a field that holds a function, called as in
    /// TypeScript, `(button.onPress)(1)` (finding F459). Any other field is
    /// no method, said so.
    fn held_function(
        &mut self,
        callee: ExprId,
        receiver: &Ty,
        name: &Ident,
        args: &[ExprId],
        span: Span,
    ) -> Option<Ty> {
        let holder = match receiver {
            Ty::Rc(inner) => &**inner,
            other => other,
        };
        let Ty::Struct(id, _) = holder else {
            return None;
        };
        let text = self.name(name.symbol);
        let fields = &self.structs.get(id.0)?.fields;
        let held = fields.iter().find(|(field, _)| field == text)?.1.clone();
        let Ty::Callback(params, ret) = &held else {
            if text != "copy" {
                self.report(errors::field_called(name.span, holder, text, &held));
                self.check_args(args, &[]);
                return Some(Ty::Error);
            }
            return None;
        };
        self.arity(span, text, params.len(), args.len(), None);
        self.check_args(args, params);
        let ret = (**ret).clone();
        self.expr_types.insert(callee, held);
        Some(ret)
    }

    fn method_call(
        &mut self,
        receiver: &Ty,
        name: Symbol,
        name_span: Span,
        args: &[ExprId],
        span: Span,
    ) -> Ty {
        if *receiver == Ty::Error {
            self.check_args(args, &[]);
            return Ty::Error;
        }
        if let Ty::Host(h) = receiver {
            let text = self.name(name).to_owned();
            return self.host_method(*h, &text, name_span, args, span);
        }
        let text = self.name(name);
        // The copy of a value that holds others: its own strings, arrays, maps
        // and sets, made again (decision 0021, finding F102).
        let held = matches!(
            receiver,
            Ty::Struct(..) | Ty::Enum(..) | Ty::Option(_) | Ty::Result(..)
        );
        if held && text == "copy" {
            self.check_args(args, &[]);
            if let Some(part) = self.uncopied(receiver) {
                self.report(errors::beyond(name_span, receiver, "copy", &part));
                return Ty::Error;
            }
            self.arity(span, "copy", 0, args.len(), None);
            return receiver.clone();
        }
        if let Ty::Array(element) = receiver
            && let Some(ty) = self.array_function_method(element, text, args, span)
        {
            return ty;
        }
        if let Some(ty) = self.ordering_method(receiver, text, args, span) {
            return ty;
        }
        if args.is_empty()
            && let Some(ty) = self.walk(receiver, text)
        {
            return ty;
        }
        // A `Numeric` parameter converts to any number, as numbers do.
        let as_number = if self.satisfies_param(receiver, Bound::Numeric) {
            &Ty::Float(crate::ty::FloatTy::F64)
        } else {
            receiver
        };
        let method = builtins::method(as_number, text)
            .filter(|_| as_number == receiver || builtins::is_conversion(text));
        // A conversion on a parameter that may not be a number.
        if method.is_none() && matches!(receiver, Ty::Param(..)) && builtins::is_conversion(text) {
            let op = format!(".{text}()");
            self.invalid_operator(name_span, &op, receiver, Bound::Numeric);
            self.check_args(args, &[]);
            return Ty::Error;
        }
        let Some(method) = method else {
            self.unknown_member(receiver, text, name_span);
            let reported = self.diagnostics.len();
            self.check_args(args, &[]);
            if self.name(name) == "forEach" {
                // Its function is no value: one mistake, one error.
                self.diagnostics.truncate(reported);
            }
            return Ty::Error;
        };
        if text == "padStart"
            && let [width] = args
        {
            // The width alone, as JavaScript allows: the fill is written.
            let end = self.ast.expr(*width).span.end;
            self.report(errors::pad_fill(span, end));
        } else {
            self.arity(span, text, method.params.len(), args.len(), None);
        }
        self.check_args(args, &method.params);
        method.ret
    }

    /// What keeps a value of this type from being copied with what it holds:
    /// a resource, which has one owner, what JavaScript gave, or a type
    /// parameter; none when `copy()` makes a second value of its own.
    pub(crate) fn uncopied(&self, ty: &Ty) -> Option<Ty> {
        self.held_part(ty, &mut Vec::new(), |part| {
            matches!(
                part,
                Ty::Host(_)
                    | Ty::Opaque(..)
                    | Ty::Promise(_)
                    | Ty::Param(..)
                    | Ty::Void
                    | Ty::Error
            )
        })
    }

    /// The first part of a value of this type that is `refused`, the value
    /// itself included.
    pub(crate) fn held_part(
        &self,
        ty: &Ty,
        seen: &mut Vec<Ty>,
        refused: fn(&Ty) -> bool,
    ) -> Option<Ty> {
        if refused(ty) {
            return Some(ty.clone());
        }
        match ty {
            Ty::Array(t) | Ty::Set(t) | Ty::Option(t) | Ty::Rc(t) => {
                self.held_part(t, seen, refused)
            }
            Ty::Map(k, v) | Ty::Result(k, v) => self
                .held_part(k, seen, refused)
                .or_else(|| self.held_part(v, seen, refused)),
            // A type may hold itself, through an `Rc`.
            Ty::Struct(..) | Ty::Enum(..) if seen.contains(ty) => None,
            Ty::Struct(id, _) => {
                seen.push(ty.clone());
                let fields = &self.structs.get(id.0)?.fields;
                fields
                    .iter()
                    .find_map(|(_, t)| self.held_part(t, seen, refused))
            }
            Ty::Enum(id, _) => {
                seen.push(ty.clone());
                let variants = &self.enums.get(id.0)?.variants;
                variants
                    .iter()
                    .flat_map(|(_, ts)| ts)
                    .find_map(|t| self.held_part(t, seen, refused))
            }
            _ => None,
        }
    }

    fn field(&mut self, base: &Ty, name: Symbol, span: Span) -> Ty {
        let text = self.name(name);
        match base {
            Ty::Error => Ty::Error,
            // A shared value's field, read through it (decision 0032).
            Ty::Rc(inner) => {
                let inner = (**inner).clone();
                self.field(&inner, name, span)
            }
            Ty::Host(h) => {
                let text = text.to_owned();
                self.host_field(*h, &text, span)
            }
            Ty::Struct(id, _) => {
                let field = self
                    .structs
                    .get(id.0)
                    .and_then(|s| s.fields.iter().find(|(n, _)| n == text))
                    .map(|(_, t)| t.clone());
                field.unwrap_or_else(|| {
                    self.unknown_member(base, text, span);
                    Ty::Error
                })
            }
            other => builtins::field(other, text).unwrap_or_else(|| {
                self.unknown_member(other, text, span);
                Ty::Error
            }),
        }
    }

    pub(crate) fn unknown_member(&mut self, ty: &Ty, member: &str, span: Span) {
        // What the parser wrote for `forEach` and `[a, b]` (decision 0094) is
        // said as the program did.
        let written = self.slice(span).to_owned();
        let member = if written == "forEach" {
            "forEach"
        } else {
            member
        };
        if member == "forEach" && matches!(ty, Ty::Array(_) | Ty::Map(..) | Ty::Set(_)) {
            return self.report(errors::each_alone(span));
        }
        if let Ok(part) = member.parse::<usize>()
            && written != member
        {
            // One mistake, one error, however many names the pattern has.
            let d = errors::no_pair(span, ty, part);
            if self
                .diagnostics
                .last()
                .is_none_or(|last| last.message != d.message)
            {
                self.report(d);
            }
            return;
        }
        let names = self.member_names(ty);
        let suggestion =
            scope::suggest(member, names.iter().map(String::as_str)).map(str::to_owned);
        self.report(errors::unknown_member(
            span,
            ty,
            member,
            suggestion.as_deref(),
            &names,
        ));
    }
}

/// A call by name: the expression, the name, the whole call.
struct Call {
    id: ExprId,
    name_span: Span,
    span: Span,
    /// The type arguments written, when they are.
    types: Option<Vec<Ty>>,
}

/// The constraint a type parameter needs for `op`.
const fn needed_bound(op: BinaryOp) -> Bound {
    match op {
        BinaryOp::Eq | BinaryOp::Ne => Bound::Eq,
        BinaryOp::Lt | BinaryOp::Le | BinaryOp::Gt | BinaryOp::Ge => Bound::Ord,
        BinaryOp::BitAnd
        | BinaryOp::BitOr
        | BinaryOp::BitXor
        | BinaryOp::Shl
        | BinaryOp::Shr
        | BinaryOp::ShrU => Bound::Integer,
        _ => Bound::Numeric,
    }
}

impl Checker<'_> {
    /// Whether one operand of this type can ever be valid for `op`: for a
    /// type parameter, whether its constraints allow it.
    fn operand_allowed(&self, op: BinaryOp, ty: &Ty) -> bool {
        match ty {
            Ty::Param(..) if matches!(op, BinaryOp::And | BinaryOp::Or) => false,
            // `+` joins strings too, but a parameter that is `Numeric` is not one.
            Ty::Param(..) => self.satisfies(ty, needed_bound(op)),
            _ => operand_allowed(op, ty),
        }
    }

    /// `E0221`: an operator its operand does not take.
    #[inline(never)]
    pub(crate) fn refuse(&mut self, span: Span, op: &str, ty: &Ty) {
        self.report(errors::invalid_operator(span, op, ty));
    }

    /// `E0221`, or `E0228` with the constraint to add when the operand is a
    /// type parameter.
    pub(crate) fn invalid_operator(&mut self, span: Span, op: &str, ty: &Ty, bound: Bound) {
        if let Ty::Param(i, name) = ty
            && let Some(param) = self.param_of(*i)
        {
            let d = errors::missing_constraint(
                span,
                op,
                name,
                bound.name(),
                param.insert_at,
                !param.bounds.is_empty(),
            );
            self.report(d);
            return;
        }
        self.refuse(span, op, ty);
    }
}

/// Whether one operand of this type can ever be valid for `op`.
fn operand_allowed(op: BinaryOp, ty: &Ty) -> bool {
    if matches!(ty, Ty::Error) {
        return true;
    }
    match op {
        BinaryOp::Eq | BinaryOp::Ne => !matches!(ty, Ty::Void | Ty::Fn(..) | Ty::Callback(..)),
        BinaryOp::Add => ty.is_numeric() || *ty == Ty::String,
        BinaryOp::Sub
        | BinaryOp::Mul
        | BinaryOp::Div
        | BinaryOp::Rem
        | BinaryOp::Lt
        | BinaryOp::Le
        | BinaryOp::Gt
        | BinaryOp::Ge => ty.is_numeric(),
        BinaryOp::BitAnd
        | BinaryOp::BitOr
        | BinaryOp::BitXor
        | BinaryOp::Shl
        | BinaryOp::Shr
        | BinaryOp::ShrU => ty.is_integer(),
        BinaryOp::And | BinaryOp::Or => *ty == Ty::Bool,
    }
}

/// Decision 0035, options a2 and b3: `Math` as JavaScript writes it, and
/// rounding an integer.
impl Checker<'_> {
    /// Whether `base` names JavaScript's `Math`, no binding of the program.
    fn is_math(&self, base: ExprId) -> bool {
        matches!(self.ast.expr(base).kind, ExprKind::Name(s)
            if self.name(s) == "Math" && self.scopes.lookup(s).is_none())
    }

    /// `Math.PI`, `Number.EPSILON`: a constant named by its owner
    /// (decisions 0035 and 0085), the owner no binding of the program.
    fn named_constant(
        &mut self,
        id: ExprId,
        base: ExprId,
        name: &perasc_syntax::ast::Ident,
    ) -> Option<Ty> {
        let ExprKind::Name(owner) = self.ast.expr(base).kind else {
            return None;
        };
        if self.scopes.lookup(owner).is_some() {
            return None;
        }
        let constant = constants::member(self.name(owner), self.name(name.symbol))?;
        self.constants.insert(id, constant);
        Some(Ty::Float(crate::ty::FloatTy::F64))
    }

    /// `Number.isNaN` and `Number.isFinite`, JavaScript's tests of a float,
    /// the methods of the same names (decision 0085).
    fn is_number_test(&self, base: ExprId, name: &perasc_syntax::ast::Ident) -> bool {
        matches!(self.ast.expr(base).kind, ExprKind::Name(s)
            if self.name(s) == "Number" && self.scopes.lookup(s).is_none())
            && builtins::FLOAT_TESTS.contains(&self.name(name.symbol))
    }

    /// `Math.f(x, …)`, as JavaScript writes it: the method `f` of `x`
    /// (decision 0035, a2).
    fn math_call(
        &mut self,
        at: &crate::methods::CallSite<'_>,
        base: ExprId,
        name: &perasc_syntax::ast::Ident,
    ) -> Option<Ty> {
        if !self.is_math(base) && !self.is_number_test(base, name) {
            return None;
        }
        let Some((&first, rest)) = at.args.split_first() else {
            // `Math.random()`, or a function given nothing: `Math` is known,
            // what is asked of it is not.
            let owner = self.slice(self.ast.expr(base).span);
            let whole = format!("{owner}.{}", self.name(name.symbol));
            self.report(errors::undefined(name.span, &whole, None));
            return Some(Ty::Error);
        };
        let receiver = self.infer(first, None);
        self.math_calls.insert(at.call);
        if let Some(ty) = self.whole_call(at.call, first, &receiver, name, rest) {
            return Some(ty);
        }
        Some(self.method_call(&receiver, name.symbol, name.span, rest, at.span))
    }

    /// `floor`, `round`, `ceil` or `trunc` on an integer, `call` the whole
    /// call (decision 0035, b3): on an integer division, the error shows
    /// the division and converts its operands, so that the fraction is
    /// rounded; on any other integer, whole already, its fix removes the
    /// call.
    fn whole_call(
        &mut self,
        call: ExprId,
        base: ExprId,
        receiver: &Ty,
        name: &perasc_syntax::ast::Ident,
        args: &[ExprId],
    ) -> Option<Ty> {
        let method = self.name(name.symbol).to_owned();
        let me = receiver.clone().defaulted();
        if !matches!(
            method.as_str(),
            "floor" | "round" | "roundEven" | "ceil" | "trunc"
        ) || !args.is_empty()
            || !matches!(me, Ty::Int(_))
        {
            return None;
        }
        let span = self.ast.expr(call).span;
        let Some(division) = self.int_division(base) else {
            let written = self.slice(self.ast.expr(base).span).to_owned();
            self.report(errors::whole_call(span, &method, &written));
            return Some(me);
        };
        let ExprKind::Binary { lhs, rhs, .. } = self.ast.expr(division).kind else {
            return Some(me);
        };
        let wrap = |c: &Self, id: ExprId| {
            let e = c.ast.expr(id);
            let text = c.slice(e.span);
            if matches!(e.kind, ExprKind::Binary { .. } | ExprKind::Unary { .. }) {
                format!("({text})")
            } else {
                text.to_owned()
            }
        };
        let written = format!(
            "({}.toF64() / {}.toF64()).{method}()",
            wrap(self, lhs),
            wrap(self, rhs)
        );
        let division = self.ast.expr(division).span;
        self.report(errors::rounded_division(span, division, &method, &written));
        Some(Ty::Float(crate::ty::FloatTy::F64))
    }

    /// A call on a name of the language, not of the program: `Math.f(x)`,
    /// `Rc.new(v)`, `Map.new()`, `Group.new()`, `T.fromJson(text)`,
    /// `Duration.seconds(x)`.
    fn named_call(
        &mut self,
        site: &crate::methods::CallSite<'_>,
        base: ExprId,
        name: &perasc_syntax::ast::Ident,
        span: Span,
    ) -> Option<Ty> {
        self.math_call(site, base, name)
            .or_else(|| self.rc_new(site, base, name))
            .or_else(|| self.collection_new(site, base, name))
            .or_else(|| self.group_new(base, name, site.args, span))
            .or_else(|| self.json_static(site, base, name))
            .or_else(|| self.time_static(site, base, name))
            .or_else(|| self.vector_static(site, base, name))
            .or_else(|| self.array_made(site))
    }
}
