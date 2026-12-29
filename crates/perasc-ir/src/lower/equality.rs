//! `a == b` on a structure, an option, a result or an enumeration: their
//! scalars one by one, a text or an array by what it holds, and the data of a
//! variant only where both values have it (finding F455).

use perasc_check::ty::Ty as CheckTy;
use perasc_diag::Span;
use perasc_syntax::ast::ExprId;

use super::heap::Mode;
use super::{FnState, Lowering, binary, local_expr, zero};
use crate::{BinOp, BufOp, Const, Expr, ExprKind, LocalId, RuntimeFn, Stmt, Ty, UnOp};

/// What two values must agree on.
#[derive(Default)]
struct Same {
    /// The scalars both always have.
    tests: Vec<Expr>,
    /// The data of each variant, compared where both values are that variant.
    data: Vec<Stmt>,
}

impl Same {
    /// All the tests as one; `None` without any.
    fn all(tests: Vec<Expr>) -> Option<Expr> {
        tests
            .into_iter()
            .reduce(|acc, test| binary(BinOp::And, acc, test))
    }
}

impl Lowering<'_> {
    /// `lhs == rhs`, or `lhs != rhs` when `equal` is false.
    pub(super) fn aggregate_eq(
        &mut self,
        state: &mut FnState,
        (lhs, rhs): (ExprId, ExprId),
        equal: bool,
        span: Span,
    ) -> Expr {
        let Some(ty) = self.check_type(lhs) else {
            return zero(Ty::Bool);
        };
        let mut a = self.value_as(state, lhs, Mode::Borrow);
        let mark = state.pre.len();
        let b = self.value_as(state, rhs, Mode::Borrow);
        state.keep_before(mark, &mut a);
        // Some are read twice, others only where a variant holds: each is
        // evaluated once, here.
        let a: Vec<Expr> = a.into_iter().map(|e| state.spill(e)).collect();
        let b: Vec<Expr> = b.into_iter().map(|e| state.spill(e)).collect();
        let result = state.temp(Ty::Bool);
        let mut same = Same::default();
        if self.same_in(&ty, &a, &b, result, &mut same).is_none() {
            self.unsupported(span, "deep-equality");
            return zero(Ty::Bool);
        }
        let held = Same::all(same.tests).unwrap_or(Expr {
            kind: ExprKind::Const(Const::Bool(true)),
            ty: Ty::Bool,
        });
        let held = if same.data.is_empty() {
            held
        } else {
            state.pre.push(Stmt::Set(result, held));
            state.pre.extend(same.data);
            local_expr(state, result)
        };
        if equal {
            held
        } else {
            Expr {
                kind: ExprKind::Unary(UnOp::Not, Box::new(held)),
                ty: Ty::Bool,
            }
        }
    }

    /// What two values of type `ty`, of scalars `a` and `b`, must agree on;
    /// `None` for what is not compared: a map, a set, a shared value.
    fn same_in(
        &self,
        ty: &CheckTy,
        a: &[Expr],
        b: &[Expr],
        result: LocalId,
        same: &mut Same,
    ) -> Option<()> {
        // The low bits of a shape say a buffer, the others what it holds.
        const HANDLE: u32 = 7;
        let mut tagged = |variants: &[(i64, Vec<&CheckTy>)]| {
            let (tag, other) = (a.first()?, b.first()?);
            same.tests
                .push(binary(BinOp::Eq, tag.clone(), other.clone()));
            let mut at = 1;
            for (value, fields) in variants {
                let mut inner = Same::default();
                for field in fields {
                    let to = at + self.leaves(field).ok()?.len();
                    self.same_in(field, a.get(at..to)?, b.get(at..to)?, result, &mut inner)?;
                    at = to;
                }
                let Some(tests) = Same::all(inner.tests) else {
                    continue;
                };
                let known = Expr {
                    kind: ExprKind::Local(result),
                    ty: Ty::Bool,
                };
                let this = if tag.ty == Ty::Bool {
                    tag.clone()
                } else {
                    let value = Expr {
                        kind: ExprKind::Const(Const::Int(*value)),
                        ty: tag.ty,
                    };
                    binary(BinOp::Eq, tag.clone(), value)
                };
                let mut then = vec![Stmt::Set(result, tests)];
                then.extend(inner.data);
                same.data.push(Stmt::If {
                    cond: binary(BinOp::And, known, this),
                    then,
                    otherwise: Vec::new(),
                });
            }
            Some(())
        };
        match ty {
            CheckTy::Option(inner) => return tagged(&[(1, vec![&**inner])]),
            CheckTy::Result(ok, err) => return tagged(&[(0, vec![&**ok]), (1, vec![&**err])]),
            CheckTy::Enum(id, _) => {
                let (_, variants) = self.analysis.enums.get(id.0)?;
                let variants: Vec<(i64, Vec<&CheckTy>)> = (0..)
                    .zip(variants)
                    .map(|(tag, (_, fields))| (tag, fields.iter().collect()))
                    .collect();
                return tagged(&variants);
            }
            CheckTy::Struct(id, _) => {
                let (_, fields) = self.analysis.structs.get(id.0)?;
                let mut at = 0;
                for (_, field) in fields {
                    let to = at + self.leaves(field).ok()?.len();
                    self.same_in(field, a.get(at..to)?, b.get(at..to)?, result, same)?;
                    at = to;
                }
                return Some(());
            }
            _ => {}
        }
        let shapes = self.shapes(ty)?;
        if shapes.len() != a.len() || a.len() != b.len() {
            return None;
        }
        for ((x, y), shape) in a.iter().zip(b).zip(shapes) {
            let (x, y) = (x.clone(), y.clone());
            same.tests.push(if shape & 0xf == HANDLE {
                let held = Expr {
                    kind: ExprKind::Const(Const::Int(i64::from(shape >> 4))),
                    ty: Ty::I32,
                };
                Expr {
                    kind: ExprKind::Buf(BufOp::Runtime(RuntimeFn::BufEqual), vec![x, y, held]),
                    ty: Ty::Bool,
                }
            } else {
                binary(BinOp::Eq, x, y)
            });
        }
        Some(())
    }
}
