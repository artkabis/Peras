//! Decision 0078, prototype: vectors written by hand, `f32x4`, `i32x4` and
//! `f64x2`, values held in a register. Their operators, `f32x4.splat(x)` and
//! the constructor `f32x4(a, b, c, d)`; their methods are in
//! [`crate::builtins`].

use perasc_diag::Span;
use perasc_syntax::ast::{BinaryOp, ExprId, ExprKind, Ident};

use crate::Checker;
use crate::methods::CallSite;
use crate::ty::{Bound, IntTy, Ty, VecTy};

/// The shape a name of the language gives a vector, if any.
pub(crate) fn shape_named(text: &str) -> Option<VecTy> {
    VecTy::ALL.into_iter().find(|v| v.name() == text)
}

impl Checker<'_> {
    /// An operator with a vector on either side: what it gives. `+ - *` on
    /// two vectors of one shape, `/` on floats; `& | ^` on two `i32x4`, `<<`
    /// and `>>` on an `i32x4` and an `i32`. Comparisons are left out of the
    /// prototype.
    pub(crate) fn vector_binary(
        &mut self,
        op: BinaryOp,
        (lhs, lt): (ExprId, &Ty),
        (rhs, rt): (ExprId, &Ty),
        span: Span,
    ) -> Option<Ty> {
        let shape = match (lt, rt) {
            (Ty::Vector(v), _) => *v,
            (_, Ty::Vector(_)) => {
                let side = self.ast.expr(lhs).span;
                self.invalid_operator(side, op.symbol(), lt, Bound::Numeric);
                return Some(Ty::Error);
            }
            _ => return None,
        };
        let me = Ty::Vector(shape);
        let allowed = match op {
            BinaryOp::Add | BinaryOp::Sub | BinaryOp::Mul => true,
            BinaryOp::Div => shape.is_float(),
            BinaryOp::BitAnd
            | BinaryOp::BitOr
            | BinaryOp::BitXor
            | BinaryOp::Shl
            | BinaryOp::Shr => shape == VecTy::I32x4,
            _ => false,
        };
        if !allowed {
            self.invalid_operator(span, op.symbol(), &me, Bound::Numeric);
            return Some(Ty::Error);
        }
        let wanted = if matches!(op, BinaryOp::Shl | BinaryOp::Shr) {
            Ty::Int(IntTy::I32)
        } else {
            me.clone()
        };
        if self.coerce(rhs, rt, &wanted) {
            Some(me)
        } else {
            Some(Ty::Error)
        }
    }

    /// `f32x4.splat(x)`: every lane `x`.
    pub(crate) fn vector_static(
        &mut self,
        at: &CallSite<'_>,
        base: ExprId,
        name: &Ident,
    ) -> Option<Ty> {
        let ExprKind::Name(symbol) = self.ast.expr(base).kind else {
            return None;
        };
        if self.scopes.lookup(symbol).is_some() {
            return None;
        }
        let shape = shape_named(self.name(symbol))?;
        let me = Ty::Vector(shape);
        let method = self.name(name.symbol).to_owned();
        // `f32x4.select(mask, a, b)`: each lane of `a` where the `i32x4`
        // mask's is not zero, of `b` elsewhere (decision 0078).
        if method == "select" && shape != VecTy::F64x2 {
            self.arity(at.span, "select", 3, at.args.len(), None);
            self.check_args(at.args, &[Ty::Vector(VecTy::I32x4), me.clone(), me.clone()]);
            return Some(me);
        }
        if method != "splat" {
            self.unknown_member(&me, &method, name.span);
            self.check_args(at.args, &[]);
            return Some(Ty::Error);
        }
        self.arity(at.span, "splat", 1, at.args.len(), None);
        self.check_args(at.args, &[shape.lane()]);
        Some(me)
    }

    /// `f32x4(a, b, c, d)`: the lanes in order.
    pub(crate) fn vector_construct(
        &mut self,
        text: &str,
        args: &[ExprId],
        span: Span,
    ) -> Option<Ty> {
        let shape = shape_named(text)?;
        let lanes = shape.lanes() as usize;
        self.arity(span, text, lanes, args.len(), None);
        let params = vec![shape.lane(); lanes];
        self.check_args(args, &params);
        Some(Ty::Vector(shape))
    }
}
