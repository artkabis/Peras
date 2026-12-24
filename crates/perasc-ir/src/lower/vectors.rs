//! Decision 0078, prototype: vectors written by hand lowered to the IR's
//! [`VecOp`]s. `v.sum()` is the lanes read one by one and added in order;
//! `xs.vec4(i)` and `xs.setVec4(i, v)` check `i` and `i + 3` against the
//! length, then read or write the four elements at once.

use perasc_check::ty::{Ty as CheckTy, VecTy};
use perasc_diag::Span;
use perasc_syntax::ast::{BinaryOp, ExprId, ExprKind as AstExpr, UnaryOp};

use super::heap::Mode;
use super::{FnState, Lowering};
use crate::{BinOp, BufOp, BufStmt, Const, Expr, ExprKind, Lanes, Ty, VecOp};

const fn lanes(v: VecTy) -> Lanes {
    match v {
        VecTy::F32x4 => Lanes::F32x4,
        VecTy::I32x4 => Lanes::I32x4,
        VecTy::F64x2 => Lanes::F64x2,
    }
}

fn vector(op: VecOp, args: Vec<Expr>, ty: Ty) -> Expr {
    Expr {
        kind: ExprKind::Vector(op, args),
        ty,
    }
}

fn int(value: i64) -> Expr {
    Expr {
        kind: ExprKind::Const(Const::Int(value)),
        ty: Ty::I32,
    }
}

impl Lowering<'_> {
    fn shape_of(&self, id: ExprId) -> Option<VecTy> {
        match self.check_type(id)? {
            CheckTy::Vector(v) => Some(v),
            _ => None,
        }
    }

    /// An expression a function value gives, or one of the vectors' own;
    /// `None` otherwise.
    pub(super) fn applied_or_vector(&mut self, state: &mut FnState, id: ExprId) -> Option<Expr> {
        if self.applied.contains_key(&id) {
            return Some(self.applied_expr(state, id));
        }
        self.vector_expr(state, id)
    }

    /// The expression, when it is one of the vectors' own; `None` otherwise.
    pub(super) fn vector_expr(&mut self, state: &mut FnState, id: ExprId) -> Option<Expr> {
        let ast = self.ast.expr(id);
        let span = ast.span;
        match &ast.kind {
            AstExpr::Binary { op, lhs, rhs } => {
                let shape = lanes(self.shape_of(*lhs)?);
                let op = match op {
                    BinaryOp::Add => BinOp::Add,
                    BinaryOp::Sub => BinOp::Sub,
                    BinaryOp::Mul => BinOp::Mul,
                    BinaryOp::Div => BinOp::Div,
                    BinaryOp::BitAnd => BinOp::BitAnd,
                    BinaryOp::BitOr => BinOp::BitOr,
                    BinaryOp::BitXor => BinOp::BitXor,
                    BinaryOp::Shl => BinOp::Shl,
                    BinaryOp::Shr => BinOp::Shr,
                    _ => return Some(self.vector_unsupported(span)),
                };
                let a = self.expr(state, *lhs);
                let b = self.expr(state, *rhs);
                let op = if matches!(op, BinOp::Shl | BinOp::Shr) {
                    VecOp::Shift(shape, op)
                } else {
                    VecOp::Bin(shape, op)
                };
                Some(vector(op, vec![a, b], Ty::V128))
            }
            AstExpr::Unary {
                op: UnaryOp::Neg,
                operand,
            } => {
                let shape = lanes(self.shape_of(*operand)?);
                let a = self.expr(state, *operand);
                Some(vector(VecOp::Neg(shape), vec![a], Ty::V128))
            }
            AstExpr::Call { callee, args, .. } => {
                let (callee, args) = (*callee, args.clone());
                self.vector_call(state, id, callee, &args, span)
            }
            _ => None,
        }
    }

    fn vector_unsupported(&mut self, span: Span) -> Expr {
        self.unsupported(span, "method");
        crate::inline::zero(Ty::V128)
    }

    fn vector_call(
        &mut self,
        state: &mut FnState,
        id: ExprId,
        callee: ExprId,
        args: &[ExprId],
        span: Span,
    ) -> Option<Expr> {
        match &self.ast.expr(callee).kind {
            // `f32x4(a, b, c, d)`.
            AstExpr::Name(_) => {
                let shape = lanes(self.shape_of(id)?);
                let values: Vec<Expr> = args.iter().map(|&a| self.expr(state, a)).collect();
                Some(vector(VecOp::Make(shape), values, Ty::V128))
            }
            AstExpr::Field { base, name } => {
                let (base, method) = (*base, self.ast.name(name.symbol).to_owned());
                // `f32x4.splat(x)`: the call's type is the vector, its base
                // a type's name.
                if method == "splat" && self.check_type(base).is_none() {
                    let shape = lanes(self.shape_of(id)?);
                    let x = self.expr(state, *args.first()?);
                    return Some(vector(VecOp::Splat(shape), vec![x], Ty::V128));
                }
                // `f32x4.select(mask, a, b)`: `[a, b, mask]`, as
                // `v128.bitselect` takes them.
                if method == "select" && self.check_type(base).is_none() {
                    let [mask, a, b] = args else {
                        return Some(self.vector_unsupported(span));
                    };
                    let (mask, a, b) = (
                        self.expr(state, *mask),
                        self.expr(state, *a),
                        self.expr(state, *b),
                    );
                    return Some(vector(VecOp::Select, vec![a, b, mask], Ty::V128));
                }
                if let Some(shape) = self.shape_of(base) {
                    return Some(self.vector_method(
                        state,
                        base,
                        lanes(shape),
                        &method,
                        args,
                        span,
                    ));
                }
                let CheckTy::Array(element) = self.check_type(base)? else {
                    return None;
                };
                let shape = match *element {
                    CheckTy::Float(perasc_check::ty::FloatTy::F32) => Lanes::F32x4,
                    CheckTy::Int(perasc_check::ty::IntTy::I32) => Lanes::I32x4,
                    CheckTy::Float(perasc_check::ty::FloatTy::F64) => Lanes::F64x2,
                    _ => return None,
                };
                match method.as_str() {
                    "vec4" | "vec2" => self.vector_access(state, base, shape, args, false, span),
                    "setVec4" | "setVec2" => {
                        self.vector_access(state, base, shape, args, true, span)
                    }
                    _ => None,
                }
            }
            _ => None,
        }
    }

    fn vector_method(
        &mut self,
        state: &mut FnState,
        base: ExprId,
        shape: Lanes,
        method: &str,
        args: &[ExprId],
        span: Span,
    ) -> Expr {
        match method {
            "lane" => {
                let k = args.first().and_then(|&a| match self.ast.expr(a).kind {
                    AstExpr::Int(k) => u8::try_from(k)
                        .ok()
                        .filter(|k| u32::from(*k) < shape.count()),
                    _ => None,
                });
                let Some(k) = k else {
                    // A lane chosen at run time is left out of the prototype.
                    self.unsupported(span, "method");
                    return crate::inline::zero(shape.lane());
                };
                let v = self.expr(state, base);
                vector(VecOp::Lane(shape, k), vec![v], shape.lane())
            }
            "eq" | "ne" | "lt" | "le" | "gt" | "ge" => {
                let v = self.expr(state, base);
                let Some(&other) = args.first() else {
                    return self.vector_unsupported(span);
                };
                let w = self.expr(state, other);
                let test = match method {
                    "eq" => BinOp::Eq,
                    "ne" => BinOp::Ne,
                    "lt" => BinOp::Lt,
                    "le" => BinOp::Le,
                    "gt" => BinOp::Gt,
                    _ => BinOp::Ge,
                };
                vector(VecOp::Cmp(shape, test), vec![v, w], Ty::V128)
            }
            "toI32x4" | "toF32x4" => {
                let v = self.expr(state, base);
                vector(VecOp::Convert(shape), vec![v], Ty::V128)
            }
            "abs" | "sqrt" => {
                let v = self.expr(state, base);
                let op = if method == "abs" {
                    VecOp::Abs(shape)
                } else {
                    VecOp::Sqrt(shape)
                };
                vector(op, vec![v], Ty::V128)
            }
            "min" | "max" => {
                let v = self.expr(state, base);
                let Some(&other) = args.first() else {
                    return self.vector_unsupported(span);
                };
                let w = self.expr(state, other);
                let op = if method == "min" {
                    VecOp::Min(shape)
                } else {
                    VecOp::Max(shape)
                };
                vector(op, vec![v, w], Ty::V128)
            }
            // The lanes in order: ((0 + 1) + 2) + 3.
            "sum" => {
                let v = self.expr(state, base);
                let v = state.spill(v);
                let lane = |k: u8| vector(VecOp::Lane(shape, k), vec![v.clone()], shape.lane());
                let mut total = lane(0);
                for k in 1..u8::try_from(shape.count()).unwrap_or(4) {
                    total = Expr {
                        kind: ExprKind::Binary(BinOp::Add, Box::new(total), Box::new(lane(k))),
                        ty: shape.lane(),
                    };
                }
                total
            }
            _ => self.vector_unsupported(span),
        }
    }

    /// `xs.vec4(i)`, or `xs.setVec4(i, v)` when `store`: the index and its
    /// last lane checked against the length, then one access.
    fn vector_access(
        &mut self,
        state: &mut FnState,
        base: ExprId,
        shape: Lanes,
        args: &[ExprId],
        store: bool,
        span: Span,
    ) -> Option<Expr> {
        let buffers = self.value_as(state, base, Mode::Borrow);
        let [buffer] = buffers.as_slice() else {
            self.unsupported(span, "method");
            return Some(crate::inline::zero(if store { Ty::Void } else { Ty::V128 }));
        };
        let buffer = buffer.clone();
        let index = self.expr(state, *args.first()?);
        let index = state.spill(index);
        let last = Expr {
            kind: ExprKind::Binary(
                BinOp::Add,
                Box::new(index.clone()),
                Box::new(int(i64::from(shape.count()) - 1)),
            ),
            ty: Ty::I32,
        };
        let length = Expr {
            kind: ExprKind::Buf(BufOp::Len, vec![buffer.clone()]),
            ty: Ty::I32,
        };
        state.pre.push(crate::Stmt::Buf(
            BufStmt::CheckIndex,
            vec![index.clone(), length.clone()],
        ));
        state
            .pre
            .push(crate::Stmt::Buf(BufStmt::CheckIndex, vec![last, length]));
        if store {
            let value = self.expr(state, *args.get(1)?);
            Some(vector(
                VecOp::Store(shape),
                vec![buffer, index, value],
                Ty::Void,
            ))
        } else {
            Some(vector(VecOp::Load(shape), vec![buffer, index], Ty::V128))
        }
    }
}
