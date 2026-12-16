//! Decision 0077, prototyped: where a managed module copies a structure.
//!
//! `PERAS_PROTO_SHARE` picks the option, for `scripts/bench-share.mjs` only:
//! `s0` the module as it was, a structure shared wherever it is read
//! (finding F357); `s1` a structure copied wherever it is taken, read from a
//! place into a new one; `s2` the same copies for the structure types some
//! statement of the module changes in place, and the others shared, `copy()`
//! of an array of them a `slice()`; `s3` a structure marked shared where
//! it is taken, and copied, one level, when a write reaches it marked
//! (`$cowOwn`), its parts then marked in turn.

use std::collections::HashSet;
use std::sync::OnceLock;

use perasc_check::ty::Ty;
use perasc_syntax::ast::{
    ArmBody, Block, Convention, ExprId, ExprKind, ItemKind, LambdaBody, Stmt, StmtKind, UnaryOp,
};

use crate::Module;

/// The option measured.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) enum Share {
    /// The module as it was.
    S0,
    /// Copied where taken.
    S1,
    /// The types never changed in place shared, the others copied where taken.
    S2,
    /// Marked where taken, copied on write.
    S3,
}

/// The option `PERAS_PROTO_SHARE` names, `s0` when it names none.
pub(crate) fn share() -> Share {
    static S: OnceLock<Share> = OnceLock::new();
    *S.get_or_init(|| match std::env::var("PERAS_PROTO_SHARE").as_deref() {
        Ok("s1") => Share::S1,
        Ok("s2") => Share::S2,
        Ok("s3") => Share::S3,
        _ => Share::S0,
    })
}

/// The methods that change their receiver in place.
const CHANGING: &[&str] = &[
    "push",
    "pop",
    "set",
    "delete",
    "clear",
    "insert",
    "add",
    "sort",
    "sortBy",
    "sortByDescending",
    "reverse",
    "splice",
    "shift",
    "unshift",
    "fill",
    "remove",
    "truncate",
    "append",
];

/// The places a statement writes: assigned, stepped.
fn walk_block(block: &Block, out: &mut Vec<ExprId>) {
    for stmt in &block.stmts {
        walk_stmt(stmt, out);
    }
}

fn walk_stmt(stmt: &Stmt, out: &mut Vec<ExprId>) {
    match &stmt.kind {
        StmtKind::Assign { target, .. } | StmtKind::Step { target, .. } => out.push(*target),
        StmtKind::Block(block) => walk_block(block, out),
        StmtKind::If {
            then, otherwise, ..
        } => {
            walk_stmt(then, out);
            if let Some(o) = otherwise {
                walk_stmt(o, out);
            }
        }
        StmtKind::While { body, .. } | StmtKind::ForOf { body, .. } => walk_stmt(body, out),
        StmtKind::For {
            init, update, body, ..
        } => {
            if let Some(i) = init {
                walk_stmt(i, out);
            }
            if let Some(u) = update {
                walk_stmt(u, out);
            }
            walk_stmt(body, out);
        }
        _ => {}
    }
}

impl Module<'_> {
    /// The structure types some statement of the module changes in place:
    /// every structure on the way to a place assigned, stepped, given `&` or
    /// changed by a method, and, for `&`, every structure the place holds.
    pub(crate) fn changed_structs(&self) -> &HashSet<usize> {
        self.changed.get_or_init(|| {
            let mut targets = Vec::new();
            let mut deep = Vec::new();
            for item in &self.ast.items {
                match &item.kind {
                    ItemKind::Fn(f) => walk_block(&f.body, &mut targets),
                    ItemKind::Impl(i) => {
                        for m in &i.methods {
                            walk_block(&m.body, &mut targets);
                        }
                    }
                    _ => {}
                }
            }
            for e in &self.ast.exprs {
                match &e.kind {
                    ExprKind::Lambda {
                        body: LambdaBody::Block(b),
                        ..
                    } => walk_block(b, &mut targets),
                    ExprKind::Match { arms, .. } => {
                        for a in arms {
                            if let ArmBody::Block(b) = &a.body {
                                walk_block(b, &mut targets);
                            }
                        }
                    }
                    ExprKind::Unary {
                        op: UnaryOp::Borrow,
                        operand,
                    } => deep.push(*operand),
                    ExprKind::Call { callee, .. } => {
                        if let ExprKind::Field { base, name } = &self.ast.expr(*callee).kind
                            && CHANGING.contains(&self.ast.name(name.symbol))
                        {
                            targets.push(*base);
                        }
                    }
                    _ => {}
                }
            }
            let mut out = HashSet::new();
            for t in targets {
                self.mark_bases(t, &mut out);
            }
            for t in deep {
                self.mark_bases(t, &mut out);
                self.mark_all(&self.ty(t), &mut out, 0);
            }
            out
        })
    }

    /// The structures on the way to a place: each base read to reach it.
    fn mark_bases(&self, place: ExprId, out: &mut HashSet<usize>) {
        let mut cur = place;
        loop {
            cur = match &self.ast.expr(cur).kind {
                ExprKind::Field { base, .. } | ExprKind::Index { base, .. } => {
                    if let Ty::Struct(id, _) = self.ty(*base) {
                        out.insert(id.0);
                    }
                    *base
                }
                ExprKind::Paren(inner) => *inner,
                _ => return,
            };
        }
    }

    /// Every structure a type holds.
    fn mark_all(&self, ty: &Ty, out: &mut HashSet<usize>, depth: usize) {
        if depth > 8 {
            return;
        }
        match ty {
            Ty::Array(t) | Ty::Option(t) | Ty::Set(t) => self.mark_all(t, out, depth + 1),
            Ty::Map(k, v) => {
                self.mark_all(k, out, depth + 1);
                self.mark_all(v, out, depth + 1);
            }
            Ty::Struct(id, _) => {
                if out.insert(id.0)
                    && let Some((_, fields)) = self.analysis.structs.get(id.0)
                {
                    for (_, t) in fields {
                        self.mark_all(t, out, depth + 1);
                    }
                }
            }
            _ => {}
        }
    }

    /// Whether a value of this type, taken, must be copied under the option:
    /// it holds a structure (s1), or a structure changed in place (s2).
    pub(crate) fn copies(&self, ty: &Ty) -> bool {
        match share() {
            Share::S0 => false,
            Share::S1 | Share::S3 => self.holds(ty, false, 0),
            Share::S2 => self.holds(ty, true, 0),
        }
    }

    fn holds(&self, ty: &Ty, changed_only: bool, depth: usize) -> bool {
        if depth > 8 {
            return true;
        }
        match ty {
            Ty::Array(t) | Ty::Option(t) | Ty::Set(t) => self.holds(t, changed_only, depth + 1),
            Ty::Map(k, v) => {
                self.holds(k, changed_only, depth + 1) || self.holds(v, changed_only, depth + 1)
            }
            Ty::Struct(id, _) => {
                (!changed_only || self.changed_structs().contains(&id.0))
                    || self.analysis.structs.get(id.0).is_some_and(|(_, fields)| {
                        fields
                            .iter()
                            .any(|(_, t)| self.holds(t, changed_only, depth + 1))
                    })
            }
            _ => false,
        }
    }

    /// Under s2, a structure no statement changes, nor any it holds: shared
    /// by `copy()` as by a read.
    pub(crate) fn shares(&self, ty: &Ty) -> bool {
        share() == Share::S2 && matches!(ty, Ty::Struct(..)) && !self.holds(ty, true, 0)
    }

    /// Whether `e` reads a structure from a place another name still reaches:
    /// a field, an element, or a variable whose value is copied, not moved.
    fn reads_place(&self, e: ExprId) -> bool {
        match &self.ast.expr(e).kind {
            ExprKind::Field { .. } | ExprKind::Index { .. } => true,
            ExprKind::Name(_) => self.heap_free(&self.ty(e), 0),
            ExprKind::Paren(inner) => self.reads_place(*inner),
            _ => false,
        }
    }

    /// A type with nothing on the heap: copied, not moved, by a `let`.
    fn heap_free(&self, ty: &Ty, depth: usize) -> bool {
        if depth > 8 {
            return false;
        }
        match ty {
            Ty::Int(_) | Ty::Float(_) | Ty::Bool => true,
            Ty::Option(t) => self.heap_free(t, depth + 1),
            Ty::Struct(id, _) => self.analysis.structs.get(id.0).is_some_and(|(_, fields)| {
                fields.iter().all(|(_, t)| self.heap_free(t, depth + 1))
            }),
            _ => false,
        }
    }

    /// `e` given a new home: copied under the option when it reads a
    /// structure from a place another name still reaches.
    pub(crate) fn take_value(&self, e: ExprId, value: String) -> String {
        if share() == Share::S0 || !self.reads_place(e) {
            return value;
        }
        let ty = self.ty(e);
        if share() == Share::S3 && self.copies(&ty) {
            format!("$cowMark({value})")
        } else if self.copies(&ty) {
            self.copy_of(&ty, &value, 0)
        } else {
            value
        }
    }

    /// The value of `e`, given a new home.
    pub(crate) fn taken(&mut self, e: ExprId) -> String {
        let value = self.expr(e);
        self.take_value(e, value)
    }

    /// The elements of an array a method gives back, shared with its
    /// receiver's, copied under the option.
    pub(crate) fn taken_elements(&self, element: &Ty, array: String) -> String {
        if share() == Share::S0 || !self.copies(element) {
            return array;
        }
        if share() == Share::S3 {
            return format!("$cowMarks({array})");
        }
        format!("{array}.map(($e) => {})", self.copy_of(element, "$e", 1))
    }

    /// Decision 0077: what `push` keeps is taken.
    pub(crate) fn pushed(
        &self,
        receiver: &Ty,
        name: &str,
        all: &[ExprId],
        values: Vec<String>,
    ) -> Vec<String> {
        if name != "push" || !matches!(receiver, Ty::Array(_)) {
            return values;
        }
        values
            .into_iter()
            .enumerate()
            .map(|(i, v)| if i > 0 { self.take_value(all[i], v) } else { v })
            .collect()
    }

    /// Under s3, before a write that reaches the place `e` names: each
    /// structure on the way to it, and it, its holder's own.
    pub(crate) fn cow_own(&mut self, e: ExprId) {
        if share() != Share::S3 {
            return;
        }
        match &self.ast.expr(e).kind {
            ExprKind::Paren(inner) => {
                let inner = *inner;
                self.cow_own(inner);
                return;
            }
            ExprKind::Field { base, .. } => {
                let base = *base;
                if matches!(self.ty(base), Ty::Rc(_)) {
                    return;
                }
                self.cow_own(base);
            }
            ExprKind::Index { base, .. } => {
                let base = *base;
                if !matches!(self.ty(base), Ty::Array(_)) {
                    return;
                }
                self.cow_own(base);
            }
            ExprKind::Name(_) => {
                // An `inout` parameter is its caller's place, made its own
                // before the call: never bound again here.
                if let Some((binding, _)) = self.bound(e)
                    && self.inout_binding(binding)
                {
                    return;
                }
            }
            _ => return,
        }
        if !matches!(
            self.ty(e),
            Ty::Struct(..) | Ty::Array(_) | Ty::Map(..) | Ty::Set(_)
        ) {
            return;
        }
        let place = self.place(e);
        let current = self.read(&place);
        let write = self.write(&place, &format!("$cowOwn({current})"));
        self.line(format!("{write};"));
    }

    /// Whether a binding is an `inout` parameter, `self` included.
    fn inout_binding(&self, binding: usize) -> bool {
        let Some(span) = self.analysis.bindings.get(binding).and_then(|b| b.span) else {
            return false;
        };
        self.ast.functions().iter().any(|f| {
            f.params.iter().any(|p| {
                p.convention == Convention::Inout
                    && p.name.span.start == span.start
                    && p.name.span.end == span.end
            })
        })
    }

    /// Under s3, before a call that changes its receiver in place.
    pub(crate) fn cow_receiver(&mut self, base: ExprId, name: &str) {
        if share() == Share::S3 && CHANGING.contains(&name) {
            self.cow_own(base);
        }
    }

    /// Under s3, before a method of the module: its receiver made its own
    /// when the method takes `inout self`, or when it is not known.
    pub(crate) fn cow_method(&mut self, base: ExprId, function: Option<usize>) {
        if share() != Share::S3 {
            return;
        }
        let inout = function.is_none_or(|f| {
            self.ast.functions().get(f).is_none_or(|d| {
                d.params
                    .first()
                    .is_some_and(|p| p.is_self && p.convention == Convention::Inout)
            })
        });
        if inout {
            self.cow_own(base);
        }
    }
}
