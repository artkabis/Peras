//! Decision 0077: where a managed module copies a structure, so that a
//! structure behaves as a value, as in an owned module (finding F357).
//!
//! An analysis over the module marks each structure type some statement
//! changes in place: a field assigned or stepped, a place given `&`, a
//! changing method called on a place reached through one. A value of a
//! marked type, or of one holding it, is copied where it is taken from a
//! place another name still reaches (a variable bound to an element or a
//! field, what `push`, a literal, a constructor or `Some` keeps, what
//! `filter`, `slice`, `concat` and `find` give back, a return, an
//! assignment). A type no statement marks cannot be told apart from its
//! copy: it is shared, and `copy()` of an array of it is a `slice()`.
//!
//! The analysis covers one module. Across files (decision 0080), the module
//! that imports copies, at each call of the other's functions, the arguments
//! and the result of a type it changes: the other, which may share that
//! type, never keeps a value this one changes, nor gives it one it keeps.

use std::collections::HashSet;

use perasc_check::ty::Ty;
use perasc_syntax::ast::{
    ArmBody, Block, ExprId, ExprKind, ItemKind, LambdaBody, Stmt, StmtKind, UnaryOp,
};

use crate::Module;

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

    /// Whether a value of this type, taken, must be copied: it holds a
    /// structure some statement changes in place.
    pub(crate) fn copies(&self, ty: &Ty) -> bool {
        self.holds(ty, 0)
    }

    fn holds(&self, ty: &Ty, depth: usize) -> bool {
        if depth > 8 {
            return true;
        }
        match ty {
            Ty::Array(t) | Ty::Option(t) | Ty::Set(t) => self.holds(t, depth + 1),
            Ty::Map(k, v) => self.holds(k, depth + 1) || self.holds(v, depth + 1),
            Ty::Struct(id, _) => {
                self.changed_structs().contains(&id.0)
                    || self.analysis.structs.get(id.0).is_some_and(|(_, fields)| {
                        fields.iter().any(|(_, t)| self.holds(t, depth + 1))
                    })
            }
            _ => false,
        }
    }

    /// A structure no statement changes, nor any it holds: shared by
    /// `copy()` as by a read.
    pub(crate) fn shares(&self, ty: &Ty) -> bool {
        matches!(ty, Ty::Struct(..)) && !self.holds(ty, 0)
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

    /// `e` given a new home: copied when it reads a structure that can be
    /// changed from a place another name still reaches.
    pub(crate) fn take_value(&self, e: ExprId, value: String) -> String {
        if !self.reads_place(e) {
            return value;
        }
        let ty = self.ty(e);
        if self.copies(&ty) {
            self.copy_of(&ty, &value, 0)
        } else {
            value
        }
    }

    /// The arguments of a call of another managed module's function: those
    /// of a type this module changes taken, so that the other module, which
    /// may share it, never keeps a value this one changes (decision 0080).
    pub(crate) fn seam_arguments(
        &self,
        f: perasc_check::ty::FnId,
        args: &[ExprId],
        values: Vec<String>,
    ) -> Vec<String> {
        if !self.analysis.javascript_fns.contains(&f) {
            return values;
        }
        args.iter()
            .zip(values)
            .map(|(&a, v)| self.take_value(a, v))
            .collect()
    }

    /// What another managed module's function gives back, copied when this
    /// module changes its type: the other may still reach it (decision 0080).
    pub(crate) fn seam_result(
        &self,
        f: perasc_check::ty::FnId,
        call: ExprId,
        js: String,
    ) -> String {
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
        if !self.copies(element) {
            return array;
        }
        format!("{array}.map(($e) => {})", self.copy_of(element, "$e", 1))
    }

    /// What `push` keeps is taken.
    pub(crate) fn pushed(
        &self,
        receiver: &Ty,
        name: &str,
        all: &[ExprId],
        values: Vec<String>,
    ) -> Vec<String> {
        if !matches!(name, "push" | "unshift") || !matches!(receiver, Ty::Array(_)) {
            return values;
        }
        values
            .into_iter()
            .enumerate()
            .map(|(i, v)| if i > 0 { self.take_value(all[i], v) } else { v })
            .collect()
    }
}
