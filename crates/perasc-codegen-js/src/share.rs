//! Decision 0077: where a managed module copies a structure, so that a
//! structure behaves as a value, as in an owned module (finding F357).
//!
//! The checker marks each structure type some statement changes in place: a
//! field assigned or stepped, a place given `&`, a changing method called on a
//! place reached through one; and each one changed so through a shared value
//! that holds it (decision 0095). A value of a marked type, or of one holding
//! it, is copied where it is taken, a shared value being held once more,
//! unless nothing else reaches it: it was just made, or it moved. A type no
//! statement marks cannot be told apart from its copy: it is shared, and
//! `copy()` of an array of it is a `slice()`.
//!
//! Across files (decision 0080), what a module imported changes is marked
//! here too: this one may share what it gives it. The other knows nothing of
//! what this one changes: at each call of the other's functions, the
//! arguments and the result of a marked type are taken, so that the other
//! never keeps a value this one changes, nor gives it one it keeps.

use perasc_check::ty::{FnId, Ty};
use perasc_diag::Span;
use perasc_syntax::ast::{ExprId, ExprKind, Stmt};

use crate::{Module, NameKind};

impl Module<'_> {
    /// Whether the elements a loop names are each copied: its body changes
    /// one, by their array or by the name, or calls what may. One that moves
    /// is lent, and shows the change, as in an owned module.
    pub(crate) fn loop_copies(&self, items: ExprId, mutable: bool, body: &Stmt) -> Option<Ty> {
        let element = match self.ty(items) {
            Ty::Array(t) if self.copies(&t) && !self.analysis.is_moved(&t) => *t,
            _ => return None,
        };
        let (root, kind) = self.root(items)?;
        let mut calls = self.ast.exprs.iter();
        let changed = mutable
            || self.changes(root, body.span)
            || kind == NameKind::Global
                && calls
                    .any(|e| matches!(e.kind, ExprKind::Call { .. }) && within(e.span, body.span));
        changed.then_some(element)
    }

    /// Whether the variable `root` changes in place within `span`.
    fn changes(&self, root: usize, span: Span) -> bool {
        let mut changes = self.analysis.mutations.iter();
        changes.any(|&(b, s)| b == root && within(s, span))
    }

    /// The variable a place starts from.
    fn root(&self, e: ExprId) -> Option<(usize, NameKind)> {
        match &self.ast.expr(e).kind {
            ExprKind::Paren(base) | ExprKind::Field { base, .. } | ExprKind::Index { base, .. } => {
                self.root(*base)
            }
            ExprKind::Name(_) => self.bound(e),
            _ => None,
        }
    }

    /// What a function is lent in the call at `span`, or a `match` reads: a
    /// structure the module keeps, or that the call changes too, is given by
    /// its value, as an owned module gives its numbers.
    pub(crate) fn lent(&self, e: ExprId, value: String, span: Span) -> String {
        let shown = |(root, kind)| kind == NameKind::Global || self.changes(root, span);
        if self.is_part(e, &shown) && !self.analysis.is_moved(&self.ty(e)) {
            self.take_value(e, value)
        } else {
            value
        }
    }

    /// Whether the value of `e` is a part of a variable that is `wanted`, or
    /// may be: what `get`, `find` and `unwrapOr` give stands where it is.
    fn is_part(&self, e: ExprId, wanted: &dyn Fn((usize, NameKind)) -> bool) -> bool {
        match &self.ast.expr(e).kind {
            ExprKind::Paren(base) | ExprKind::Field { base, .. } | ExprKind::Index { base, .. } => {
                self.is_part(*base, wanted)
            }
            ExprKind::Name(_) => self.bound(e).is_some_and(wanted),
            ExprKind::Call { callee, args, .. } => match &self.ast.expr(*callee).kind {
                ExprKind::Field { base, name }
                    if matches!(self.ast.name(name.symbol), "get" | "find" | "unwrapOr") =>
                {
                    self.is_part(*base, wanted) || args.iter().any(|&a| self.is_part(a, wanted))
                }
                _ => false,
            },
            _ => false,
        }
    }

    /// Whether a value of this type, taken, must be copied: it holds a
    /// structure some statement changes in place, or a shared value some
    /// statement writes through. An array, a map or a set is shared, as in
    /// JavaScript, and so is an enumeration, whose data a `match` takes.
    pub(crate) fn copies(&self, ty: &Ty) -> bool {
        self.analysis.holds(ty, &mut |held| match held {
            Ty::Rc(_) => Some(self.analysis.is_changed(held)),
            Ty::Struct(..) => self.analysis.is_changed(held).then_some(true),
            Ty::Enum(..) | Ty::Result(..) => Some(false),
            _ => None,
        })
    }

    /// Whether no statement can tell a value of this type from its copy:
    /// nothing it holds is changed in place, so that `copy()` shares it.
    pub(crate) fn unseen(&self, ty: &Ty) -> bool {
        !self.analysis.holds(ty, &mut |held| match held {
            Ty::Rc(_) => Some(self.analysis.is_changed(held)),
            _ => self.analysis.is_changed(held).then_some(true),
        })
    }

    /// Whether nothing else reaches the value of `e`: one it makes, or a
    /// variable that moves. A function and an arrow give back what they took.
    fn fresh(&self, e: ExprId) -> bool {
        match &self.ast.expr(e).kind {
            ExprKind::Paren(inner) | ExprKind::Try(inner) => self.fresh(*inner),
            ExprKind::Name(_) => {
                self.analysis.is_moved(&self.ty(e))
                    || matches!(self.bound(e), Some((_, NameKind::None)))
            }
            ExprKind::Index { .. } | ExprKind::Lent(_) => false,
            // `Shape.Empty`, or a field: of a value just made, its own.
            ExprKind::Field { base, .. } => match &self.ast.expr(*base).kind {
                ExprKind::Name(_) => matches!(self.bound(*base), Some((_, NameKind::Enum(_)))),
                _ => !matches!(self.ty(*base), Ty::Rc(_)) && self.fresh(*base),
            },
            ExprKind::Call { callee, args, .. } => match &self.ast.expr(*callee).kind {
                ExprKind::Field { base, name } => match self.ast.name(name.symbol) {
                    "get" => !matches!(self.ty(*base), Ty::Map(..)),
                    "unwrapOr" => self.fresh(*base) && args.iter().all(|&a| self.fresh(a)),
                    _ => true,
                },
                _ => true,
            },
            _ => true,
        }
    }

    /// Whether `e` reads what some statement can change out of a shared value,
    /// whose other holders keep it.
    fn lends(&self, e: ExprId, ty: &Ty) -> bool {
        self.analysis.in_shared(self.ast, e) && !self.unseen(ty)
    }

    /// `e` given a new home: copied when what holds it can be changed there,
    /// or here, and something else still reaches it.
    pub(crate) fn take_value(&self, e: ExprId, value: String) -> String {
        let ty = self.ty(e);
        if self.copies(&ty) && !self.fresh(e) || self.lends(e, &ty) {
            self.copy_of(&ty, &value, 0)
        } else {
            value
        }
    }

    /// `Rc.new(e)`, the value of `e`; under option c of decision 0095, until
    /// it lands, its copy where something else reaches it.
    pub(crate) fn shared_of(&mut self, rc: ExprId, e: ExprId) -> String {
        let value = self.taken(e);
        let changed = self.copied_shared && self.analysis.is_changed(&self.ty(rc));
        if changed && !self.fresh(e) {
            self.made_again(&self.ty(e), &value, 0)
        } else {
            value
        }
    }

    /// Each of `ids` given a new home, in order.
    pub(crate) fn all_taken(&mut self, ids: &[ExprId]) -> Vec<String> {
        let values = self.exprs(ids);
        let values = ids.iter().zip(values);
        values.map(|(&e, v)| self.take_value(e, v)).collect()
    }

    /// `const x = e;`: nothing is changed by the name `x`, so that what a
    /// shared value owns is only read where it is.
    pub(crate) fn read_only(&mut self, e: ExprId) -> String {
        let value = self.expr(e);
        let ty = self.ty(e);
        if self.analysis.is_moved(&ty) && self.lends(e, &ty) {
            value
        } else {
            self.take_value(e, value)
        }
    }

    /// The arguments of `call`, which reaches `f`. Those given to another
    /// managed module's function, of a type this module changes, are taken, so
    /// that the other module, which may share it, never keeps a value this one
    /// changes (decision 0080). What the function changes is given as it is.
    pub(crate) fn seam_arguments(
        &self,
        call: ExprId,
        f: FnId,
        args: &[ExprId],
        values: Vec<String>,
    ) -> Vec<String> {
        let span = self.ast.expr(call).span;
        let other = self.analysis.javascript_fns.contains(&f);
        let given = |(&a, v)| {
            let at = self.ast.expr(a).span;
            if self.analysis.mutations.iter().any(|&(_, s)| s == at) {
                v
            } else if other {
                self.take_value(a, v)
            } else {
                self.lent(a, v, span)
            }
        };
        args.iter().zip(values).map(given).collect()
    }

    /// What another managed module's function gives back, copied when this
    /// module changes its type: the other may still reach it (decision 0080).
    pub(crate) fn seam_result(&self, f: FnId, call: ExprId, js: String) -> String {
        let ty = self.ty(call);
        if self.analysis.javascript_fns.contains(&f) && self.copies(&ty) {
            self.copy_of(&ty, &js, 0)
        } else {
            js
        }
    }

    /// The value of `e`, given a new home.
    pub(crate) fn taken(&mut self, e: ExprId) -> String {
        let value = self.expr(e);
        self.take_value(e, value)
    }

    /// The elements of an array a method gives back, shared with its
    /// receiver's, copied when they can be changed.
    pub(crate) fn taken_elements(&self, element: &Ty, array: String) -> String {
        let rows = element.is_collection() && self.analysis.changes_rows();
        if !rows && !self.copies(element) {
            return array;
        }
        format!("{array}.map(($e) => {})", self.copy_of(element, "$e", 1))
    }

    /// What an array, a map or a set keeps is taken.
    pub(crate) fn pushed(
        &self,
        receiver: &Ty,
        name: &str,
        all: &[ExprId],
        values: Vec<String>,
    ) -> Vec<String> {
        let keeps = match receiver {
            Ty::Array(_) => matches!(name, "push" | "unshift"),
            Ty::Map(..) | Ty::Set(_) => matches!(name, "set" | "add"),
            _ => false,
        };
        if !keeps {
            return values;
        }
        values
            .into_iter()
            .enumerate()
            .map(|(i, v)| if i > 0 { self.take_value(all[i], v) } else { v })
            .collect()
    }
}

/// Whether `inner` is a part of `outer`.
const fn within(inner: Span, outer: Span) -> bool {
    inner.start >= outer.start && inner.end <= outer.end
}
