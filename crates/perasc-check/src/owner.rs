//! Ownership: moves, `inout` and `sink`, aliasing (spec, "Memory model").
//!
//! It runs after names and types are checked, on the same tree. A value on the
//! heap, an array, a string, or a structure or option holding one, has one
//! owner. Reading it borrows it; it **moves** where it is consumed:
//!
//! - as the value of a `let`, an assignment or a `return`;
//! - as an argument to a `sink` parameter, a structure constructor or `Some`;
//! - as an element of an array literal, or the argument of `push`.
//!
//! A moved variable cannot be used until it is given a new value (`E0204`).
//! What is only borrowed cannot be moved: a parameter that is not `sink`, a
//! field, an element, a module-level value (`E0209`). An `inout` parameter
//! takes `&x`, and only it does (`E0206`); during the call, no other argument
//! may reach the same variable (`E0207`).
//!
//! The analysis follows every path: after an `if`, a value moved on one side
//! is moved; in a loop, a value moved in one turn is moved at the start of the
//! next one, unless the turn gives it a new value or leaves the loop.

use std::collections::{BTreeMap, HashMap, HashSet};

use perasc_diag::Span;
use perasc_syntax::ast::{
    ArmBody, AssignOp, BinaryOp, Convention, ExprId, ExprKind, FnDecl, LambdaBody, Stmt, StmtKind,
    UnaryOp,
};

use crate::methods::Target;
use crate::scope::Kind;
use crate::ty::Ty;
use crate::{Checker, errors};

/// The places moved on a path, with where each was moved: a variable, and
/// the fields on the way to what moved, none for the whole variable
/// (decision 0025).
type Moved = BTreeMap<(usize, Vec<String>), Span>;

/// Forgets what moved of `binding` at `place` or below it: it has a new value.
fn give_back(moved: &mut Moved, binding: usize, place: &[String]) {
    moved.retain(|(b, p), _| !(*b == binding && p.starts_with(place)));
}

/// A path through the code: what it moved, and whether it still goes on.
#[derive(Clone, Default)]
struct Path {
    moved: Moved,
    /// Where each variable last received its value, for the history an
    /// error shows: given here, moved there, used again here.
    given: BTreeMap<usize, Span>,
    /// The path left by `return`, `break` or `continue`.
    gone: bool,
}

/// What reaches the exits of a loop.
#[derive(Default)]
struct Exits {
    breaks: Vec<Moved>,
    continues: Vec<Moved>,
}

/// What one statement reads and passes `inout`: a variable changed by a call
/// cannot also be read elsewhere in the same statement, whose order of
/// evaluation would then decide what it reads.
#[derive(Default)]
struct Uses {
    /// Each place read: its variable, the fields on the way, and where.
    reads: Vec<(usize, Vec<String>, Span)>,
    /// Each place passed `inout`, the call, and the function called. The
    /// call's own arguments are evaluated before it: only reads outside it
    /// depend on the order of evaluation.
    inouts: Vec<(usize, Vec<String>, Span, String)>,
    /// Expressions inside a place already recorded whole.
    inside: perasc_syntax::ast::Marks,
}

/// Whether two places can be the same memory: one contains the other.
fn overlap(a: &[String], b: &[String]) -> bool {
    a.iter().zip(b).all(|(x, y)| x == y)
}

/// How an expression is used.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Use {
    /// Read, or lent for the time of a call.
    Read,
    /// Taken: a heap value moves.
    Consume,
}

pub(crate) struct Owner<'c, 'a> {
    checker: &'c mut Checker<'a>,
    /// The parameter conventions of each function, by its position.
    conventions: Vec<Vec<Convention>>,
    loops: Vec<Exits>,
    /// While a loop is checked a first time, to learn what one turn moves.
    silent: u32,
    /// Spans already reported, so that the second pass over a loop does not
    /// repeat an error.
    reported: HashSet<u32>,
    /// The variables `for…of` loops are going through, with the span of each
    /// loop's array: they cannot change during the loop.
    iterated: Vec<(usize, Vec<String>, Span)>,
    /// One entry per statement being checked, innermost last.
    uses: Vec<Uses>,
    /// The variables a `for…of` gives: each element is lent, not owned.
    lent: HashSet<usize>,
    /// How many arrow functions the expression being checked is inside.
    in_lambda: u32,
    /// Decision 0027's option D, prototyped: the variables holding an arrow
    /// function that lends what it captures, which cannot leave them, and
    /// the variables lent to one, which cannot move.
    lending: HashMap<usize, ExprId>,
    pinned: HashMap<usize, Vec<ExprId>>,
}

impl<'c, 'a> Owner<'c, 'a> {
    pub(crate) fn new(checker: &'c mut Checker<'a>) -> Self {
        // The checker's signatures, which hold the functions a module
        // imports after its own: an imported `sink` takes its argument too
        // (decision 0022).
        let conventions = checker.fns.iter().map(|f| f.conventions.clone()).collect();
        Self {
            checker,
            conventions,
            loops: Vec::new(),
            silent: 0,
            reported: HashSet::new(),
            iterated: Vec::new(),
            uses: Vec::new(),
            lent: HashSet::new(),
            in_lambda: 0,
            lending: HashMap::new(),
            pinned: HashMap::new(),
        }
    }

    pub(crate) fn module(&mut self) {
        let ast = self.checker.ast;
        for (index, decl) in ast.functions().into_iter().enumerate() {
            // Its type parameters: a value of one moves unless it is `Copy`.
            self.checker.generics = self
                .checker
                .fns
                .get(index)
                .map(|f| f.generics.clone())
                .unwrap_or_default();
            self.function(decl);
        }
        self.checker.generics.clear();
    }

    fn function(&mut self, decl: &FnDecl) {
        let mut path = Path::default();
        self.stmts(&decl.body.stmts, &mut path);
    }

    fn report(&mut self, diagnostic: perasc_diag::Diagnostic) {
        if self.silent > 0 {
            return;
        }
        let at = diagnostic.primary_span().map_or(0, |s| s.start);
        if self.reported.insert(at) {
            self.checker.report(diagnostic);
        }
    }

    // --- Statements ----------------------------------------------------------

    fn stmts(&mut self, stmts: &[Stmt], path: &mut Path) {
        for stmt in stmts {
            if path.gone {
                return;
            }
            self.stmt(stmt, path);
        }
    }

    fn stmt(&mut self, stmt: &Stmt, path: &mut Path) {
        let simple = matches!(
            stmt.kind,
            StmtKind::Local(_)
                | StmtKind::Return(_)
                | StmtKind::Expr(_)
                | StmtKind::Assign { .. }
                | StmtKind::Step { .. }
        );
        if simple {
            self.uses.push(Uses::default());
        }
        self.stmt_inner(stmt, path);
        if simple {
            self.check_uses();
        }
    }

    /// An expression on its own: a condition, the array of a `for…of`.
    fn expr_alone(&mut self, id: ExprId, mode: Use, path: &mut Path) {
        self.uses.push(Uses::default());
        self.expr(id, mode, path);
        self.check_uses();
    }

    /// `E0207` for a variable passed `inout` and read elsewhere in the same
    /// statement.
    fn check_uses(&mut self) {
        let Some(uses) = self.uses.pop() else {
            return;
        };
        for (binding, place, arg, callee) in &uses.inouts {
            // Reads inside a call with an `inout` argument happen before it;
            // the call itself checked its arguments against each other.
            let within = |span: &Span| {
                uses.inouts
                    .iter()
                    .any(|(_, _, a, _)| a.start <= span.start && span.end <= a.end)
            };
            let other = uses
                .reads
                .iter()
                .find(|(b, path, span)| b == binding && overlap(place, path) && !within(span));
            if let Some((_, _, read)) = other {
                let name = self.binding_name(*binding);
                self.report(errors::alias(*read, &name, callee, *arg, None));
            }
        }
    }

    /// A declaration: its value given to the variable, which is new, also
    /// at each turn of a loop.
    fn local(&mut self, local: &perasc_syntax::ast::Local, path: &mut Path) {
        if let Some(init) = local.init {
            // A lending arrow function may be kept in a variable,
            // which then only lends it.
            if let ExprKind::Lent(place) = self.checker.ast.expr(init).kind {
                self.expr(place, Use::Read, path);
                if let Some(&binding) = self.checker.declared.get(&local.name.span.start) {
                    self.lent.insert(binding);
                }
            } else if self.is_lending(init) {
                self.expr(init, Use::Read, path);
                if let Some(&binding) = self.checker.declared.get(&local.name.span.start) {
                    self.lending.insert(binding, init);
                }
            } else {
                self.expr(init, Use::Consume, path);
            }
        }
        // A new variable, also at each turn of a loop.
        if let Some(&binding) = self.checker.declared.get(&local.name.span.start) {
            give_back(&mut path.moved, binding, &[]);
            path.given.insert(binding, local.name.span);
        }
    }

    fn stmt_inner(&mut self, stmt: &Stmt, path: &mut Path) {
        match &stmt.kind {
            StmtKind::Local(local) => self.local(local, path),
            StmtKind::Return(value) => {
                if let Some(value) = value {
                    self.expr(*value, Use::Consume, path);
                }
                path.gone = true;
            }
            StmtKind::Expr(e) => self.expr(*e, Use::Read, path),
            StmtKind::Assign { target, op, value } => {
                let consume = if *op == AssignOp::Assign {
                    Use::Consume
                } else {
                    Use::Read
                };
                self.expr(*value, consume, path);
                self.target(*target, *op, path);
            }
            StmtKind::Step { target, .. } => self.expr(*target, Use::Read, path),
            StmtKind::Block(block) => self.stmts(&block.stmts, path),
            StmtKind::If {
                cond,
                then,
                otherwise,
            } => {
                self.expr_alone(*cond, Use::Read, path);
                let mut other = path.clone();
                self.stmt(then, path);
                if let Some(otherwise) = otherwise {
                    self.stmt(otherwise, &mut other);
                }
                merge(path, &other);
            }
            StmtKind::While { cond, body } => self.loop_(Some(*cond), body, None, path),
            StmtKind::For {
                parallel: _,
                init,
                cond,
                update,
                body,
            } => {
                if let Some(init) = init {
                    self.stmt(init, path);
                }
                self.loop_(*cond, body, update.as_deref(), path);
            }
            StmtKind::ForOf {
                name,
                iterable,
                body,
                ..
            } => {
                self.expr_alone(*iterable, Use::Read, path);
                if let Some(&binding) = self.checker.declared.get(&name.span.start) {
                    give_back(&mut path.moved, binding, &[]);
                    self.lent.insert(binding);
                }
                let iterable = self.walked(*iterable);
                let root = self.root(iterable);
                let span = self.checker.ast.expr(iterable).span;
                if let Some(root) = root {
                    let place = self.field_path(iterable);
                    self.iterated.push((root, place, span));
                }
                self.loop_(None, body, None, path);
                if root.is_some() {
                    self.iterated.pop();
                }
            }
            StmtKind::Break | StmtKind::Continue => {
                if let Some(exits) = self.loops.last_mut() {
                    let moved = path.moved.clone();
                    if matches!(stmt.kind, StmtKind::Break) {
                        exits.breaks.push(moved);
                    } else {
                        exits.continues.push(moved);
                    }
                }
                path.gone = true;
            }
            StmtKind::Error => {}
        }
    }

    /// What a loop over `id` walks: `m` for `m.keys()` and its kin.
    fn walked(&self, id: ExprId) -> ExprId {
        if let ExprKind::Call { callee, args, .. } = &self.checker.ast.expr(id).kind
            && let ExprKind::Field { base, name } = &self.checker.ast.expr(*callee).kind
            && args.is_empty()
            && matches!(
                self.checker.name(name.symbol),
                "keys" | "values" | "entries"
            )
            && matches!(
                self.checker.expr_types.get(base),
                Some(Ty::Array(_) | Ty::Map(..) | Ty::Set(_))
            )
        {
            return *base;
        }
        id
    }

    /// A loop. A first, silent pass learns what one turn moves; the second
    /// starts from it, so that a value moved in one turn and used in the next
    /// is reported.
    fn loop_(&mut self, cond: Option<ExprId>, body: &Stmt, update: Option<&Stmt>, path: &mut Path) {
        self.silent += 1;
        let mut first = path.clone();
        let back = self.turn(cond, body, update, &mut first);
        self.silent -= 1;
        let mut head = path.clone();
        for moved in back {
            head.moved.extend(moved);
        }
        let mut turn = head.clone();
        self.loops.push(Exits::default());
        if let Some(cond) = cond {
            self.expr_alone(cond, Use::Read, &mut turn);
        }
        // The loop ends at its condition, or forever loops end by `break`.
        let at_cond = turn.moved.clone();
        self.stmt(body, &mut turn);
        if let Some(update) = update
            && !turn.gone
        {
            self.stmt(update, &mut turn);
        }
        let exits = self.loops.pop().unwrap_or_default();
        let mut leaving: Vec<Moved> = exits.breaks;
        if cond.is_some() || leaving.is_empty() {
            leaving.push(at_cond);
        }
        path.moved = leaving.into_iter().flatten().collect();
    }

    /// One turn of a loop, and what reaches its next turn.
    fn turn(
        &mut self,
        cond: Option<ExprId>,
        body: &Stmt,
        update: Option<&Stmt>,
        path: &mut Path,
    ) -> Vec<Moved> {
        self.loops.push(Exits::default());
        if let Some(cond) = cond {
            self.expr_alone(cond, Use::Read, path);
        }
        self.stmt(body, path);
        let exits = self.loops.pop().unwrap_or_default();
        let mut back = exits.continues;
        if !path.gone {
            back.push(path.moved.clone());
        }
        if let Some(update) = update {
            let mut after = Path {
                moved: back
                    .iter()
                    .flatten()
                    .map(|(k, v)| (k.clone(), *v))
                    .collect(),
                given: path.given.clone(),
                gone: false,
            };
            self.stmt(update, &mut after);
            return vec![after.moved];
        }
        back
    }

    /// The target of an assignment. Assigning a whole variable gives it a new
    /// value, moved or not; a compound assignment reads it first.
    fn target(&mut self, target: ExprId, op: AssignOp, path: &mut Path) {
        let expr = self.checker.ast.expr(target);
        match &expr.kind {
            ExprKind::Name(_) if op == AssignOp::Assign => {
                if let Some(&binding) = self.checker.resolved.get(&target) {
                    self.not_iterated(binding, &[], expr.span);
                    give_back(&mut path.moved, binding, &[]);
                    path.given.insert(binding, expr.span);
                }
            }
            ExprKind::Paren(inner) => self.target(*inner, op, path),
            // `row.country = …`: the field gets a value, moved or not, unless
            // what holds it moved (decision 0025).
            ExprKind::Field { .. }
                if op == AssignOp::Assign && self.field_chain(target).is_some() =>
            {
                let Some((root, place)) = self.field_chain(target) else {
                    return;
                };
                let holder = path
                    .moved
                    .iter()
                    .find(|((b, q), _)| *b == root && q.len() < place.len() && place.starts_with(q))
                    .map(|((_, q), at)| (q.clone(), *at));
                if let Some((q, at)) = holder {
                    let name = self.place_name(root, &q);
                    self.report(errors::moved(expr.span, &name, at, None, false));
                    return;
                }
                give_back(&mut path.moved, root, &place);
            }
            _ => {
                let before = self.uses.last().map_or(0, |u| u.reads.len());
                self.expr(target, Use::Read, path);
                // `p.x = f(&p)` writes `p.x` after the call: only a compound
                // assignment reads the target first.
                if op == AssignOp::Assign
                    && let Some(uses) = self.uses.last_mut()
                {
                    uses.reads.truncate(before);
                }
            }
        }
    }

    // --- Expressions ---------------------------------------------------------

    fn expr(&mut self, id: ExprId, mode: Use, path: &mut Path) {
        let expr = self.checker.ast.expr(id);
        let span = expr.span;
        self.record_place(id, span);
        match &expr.kind {
            ExprKind::Name(_) => self.name(id, span, mode, path),
            ExprKind::Paren(inner) => self.expr(*inner, mode, path),
            ExprKind::Lent(place) => self.expr(*place, Use::Read, path),
            ExprKind::Made(block, value) => {
                self.stmts(&block.stmts, path);
                self.expr(*value, mode, path);
            }
            ExprKind::Match { scrutinee, arms } => {
                // The value matched is lent to the arms; each arm is a path.
                self.expr(*scrutinee, Use::Read, path);
                let start = path.clone();
                let mut joined = Path {
                    gone: true,
                    ..Path::default()
                };
                for arm in arms {
                    let mut arm_path = start.clone();
                    match &arm.body {
                        ArmBody::Expr(value) => self.expr(*value, mode, &mut arm_path),
                        ArmBody::Block(block) => self.stmts(&block.stmts, &mut arm_path),
                    }
                    merge(&mut joined, &arm_path);
                }
                *path = joined;
            }
            // `Mode.Off`: a variant made here, no field is read.
            ExprKind::Field { base, .. } if self.names_enum(*base) => {}
            ExprKind::Field { .. } if self.field_chain(id).is_some() => {
                if let Some((root, place)) = self.field_chain(id) {
                    self.field(id, (root, &place), span, mode, path);
                }
            }
            ExprKind::Field { base, .. } => {
                self.expr(*base, Use::Read, path);
                if mode == Use::Consume && self.moves(id) {
                    self.cannot_move(id, span, "field");
                }
            }
            ExprKind::Index { base, index } => {
                self.expr(*base, Use::Read, path);
                self.expr(*index, Use::Read, path);
                if mode == Use::Consume && self.moves(id) {
                    self.cannot_move(id, span, "element");
                }
            }
            ExprKind::Unary { operand, .. } | ExprKind::Try(operand) => {
                self.expr(*operand, Use::Read, path);
            }
            // Its values are read, in order, into the new string.
            ExprKind::Template { exprs, .. } => {
                for &e in exprs {
                    self.expr(e, Use::Read, path);
                }
            }
            ExprKind::Binary { op, lhs, rhs } => {
                self.expr(*lhs, Use::Read, path);
                if matches!(op, BinaryOp::And | BinaryOp::Or) {
                    // The right side may not run.
                    let mut maybe = path.clone();
                    self.expr(*rhs, Use::Read, &mut maybe);
                    path.moved.extend(maybe.moved);
                } else {
                    self.expr(*rhs, Use::Read, path);
                }
            }
            // An arrow function is the body of a loop: run twice, so that a
            // value it moves is seen used again on the next turn.
            // Statements in an arrow function are refused in an owned module.
            ExprKind::Lambda { body, .. } => {
                if let LambdaBody::Expr(body) = body {
                    self.in_lambda += 1;
                    self.expr(*body, mode, path);
                    self.expr(*body, mode, path);
                    self.in_lambda -= 1;
                }
                if self.is_lending(id) {
                    if mode == Use::Consume {
                        self.escapes(id);
                    }
                    let captured = self.checker.captures.get(&id).cloned().unwrap_or_default();
                    for (_, b) in captured {
                        self.pinned.entry(b).or_default().push(id);
                    }
                }
            }
            ExprKind::Array(items) | ExprKind::Tuple(items) => {
                for &item in items {
                    self.expr(item, Use::Consume, path);
                }
            }
            ExprKind::Call { callee, args, .. } => self.call(id, *callee, args, span, path),
            ExprKind::Int(_)
            | ExprKind::Float(_)
            | ExprKind::String(_)
            | ExprKind::Bool(_)
            | ExprKind::Error => {}
        }
    }

    /// A variable, read or moved.
    fn name(&mut self, id: ExprId, span: Span, mode: Use, path: &mut Path) {
        let Some(&binding) = self.checker.resolved.get(&id) else {
            return;
        };
        // `None` is a value, made each time it is written (finding F411).
        let known = self.checker.scopes.bindings.get(binding);
        if known.is_some_and(|b| b.kind == Kind::None) {
            return;
        }
        if let Some(uses) = self.uses.last_mut()
            && !uses.inside.contains(&id)
        {
            uses.reads.push((binding, Vec::new(), span));
        }
        // A lending arrow function that leaves its variable, or whose
        // capture moves, copies what it captures (`auto`).
        if mode == Use::Consume
            && let Some(&lambda) = self.lending.get(&binding)
        {
            self.escapes(lambda);
        }
        if mode == Use::Consume && self.moves(id) {
            for lambda in self.pinned.get(&binding).cloned().unwrap_or_default() {
                self.escapes(lambda);
            }
        }
        let part = path
            .moved
            .iter()
            .find(|((b, q), _)| *b == binding && !q.is_empty())
            .map(|((_, q), at)| (q.clone(), *at));
        if let (None, Some((field, moved_at))) = (path.moved.get(&(binding, Vec::new())), part) {
            let name = self.binding_name(binding);
            self.report(errors::moved_part(span, &name, &field.join("."), moved_at));
            return;
        }
        if let Some(&moved_at) = path.moved.get(&(binding, Vec::new())) {
            let name = self.binding_name(binding);
            let copyable = self.copyable(binding);
            let given = path.given.get(&binding).copied().or_else(|| {
                self.checker
                    .scopes
                    .bindings
                    .get(binding)
                    .and_then(|b| b.span)
            });
            self.report(errors::moved(span, &name, moved_at, given, copyable));
            return;
        }
        if mode == Use::Read || !self.moves(id) {
            return;
        }
        let kind = self
            .checker
            .scopes
            .bindings
            .get(binding)
            .map(|b| b.kind.clone());
        match kind {
            Some(Kind::Param {
                convention: convention @ (Convention::Let | Convention::Inout),
                type_start,
            }) => {
                let name = self.binding_name(binding);
                // `sink` fixes a read-only parameter; `inout` belongs to the caller.
                let sink_at = (convention == Convention::Let).then_some(type_start);
                self.report(errors::move_borrowed_parameter(span, &name, sink_at));
            }
            // A constant is written where it is used: each use is a new value.
            Some(Kind::Global { mutable: false, .. }) => {}
            Some(Kind::Global { .. }) => self.cannot_move(id, span, "global"),
            // A name a pattern gives only lends a part of the value matched,
            // and a loop's an element.
            Some(Kind::Pattern) => self.cannot_move(id, span, "binding"),
            _ if self.checker.parts.contains_key(&binding) => {
                self.cannot_move(id, span, "binding");
            }
            _ => {
                self.not_iterated(binding, &[], span);
                path.moved.insert((binding, Vec::new()), span);
                self.checker.moves.insert(id);
            }
        }
    }

    /// A field read or moved, `row.country` (decision 0025): refused when it,
    /// what holds it or a part of it moved. It moves out of a structure the
    /// function owns; anything else only lends its fields (`E0209`).
    fn field(
        &mut self,
        id: ExprId,
        (root, place): (usize, &[String]),
        span: Span,
        mode: Use,
        path: &mut Path,
    ) {
        let hit = path
            .moved
            .iter()
            .find(|((b, q), _)| *b == root && (place.starts_with(q) || q.starts_with(place)))
            .map(|((_, q), at)| (q.clone(), *at));
        if let Some((q, at)) = hit {
            // The whole variable moved: reported on its name, as any use of
            // it is, with its fix.
            if q.is_empty()
                && let Some(name_id) = self.chain_root(id)
            {
                let name_span = self.checker.ast.expr(name_id).span;
                self.name(name_id, name_span, Use::Read, path);
                return;
            }
            if place.starts_with(&q) {
                // This field, or what holds it, moved.
                let name = self.place_name(root, &q);
                let given = if q.is_empty() {
                    path.given.get(&root).copied()
                } else {
                    None
                };
                let copyable = matches!(
                    self.checker.expr_types.get(&id),
                    Some(Ty::Array(_) | Ty::String)
                );
                self.report(errors::moved(span, &name, at, given, copyable));
            } else {
                // A part of it moved.
                let name = self.place_name(root, place);
                let rest = q.get(place.len()..).unwrap_or_default().join(".");
                self.report(errors::moved_part(span, &name, &rest, at));
            }
            return;
        }
        if mode == Use::Consume && self.moves(id) {
            if self.owns(root) && self.in_lambda == 0 {
                path.moved.insert((root, place.to_vec()), span);
                self.checker.moves.insert(id);
            } else {
                self.cannot_move(id, span, "field");
            }
        }
    }

    /// A field of a variable, `row.place.city`, through fields only: the
    /// variable and the fields on the way.
    fn field_chain(&self, id: ExprId) -> Option<(usize, Vec<String>)> {
        match &self.checker.ast.expr(id).kind {
            ExprKind::Name(_) => {
                let binding = *self.checker.resolved.get(&id)?;
                let kind = &self.checker.scopes.bindings.get(binding)?.kind;
                matches!(
                    kind,
                    Kind::Local { .. } | Kind::Param { .. } | Kind::Global { .. } | Kind::Pattern
                )
                .then(|| (binding, Vec::new()))
            }
            ExprKind::Paren(inner) => self.field_chain(*inner),
            ExprKind::Field { base, name } => {
                let (root, mut place) = self.field_chain(*base)?;
                place.push(self.checker.name(name.symbol).to_owned());
                Some((root, place))
            }
            _ => None,
        }
    }

    /// The name a chain of fields starts from: `row` in `row.place.city`.
    fn chain_root(&self, mut id: ExprId) -> Option<ExprId> {
        loop {
            match &self.checker.ast.expr(id).kind {
                ExprKind::Name(_) => return Some(id),
                ExprKind::Field { base, .. } => id = *base,
                ExprKind::Paren(inner) => id = *inner,
                _ => return None,
            }
        }
    }

    /// A lending arrow function that escapes, or whose capture moves: the
    /// option found by measuring (`auto`, decision 0027) copies what it
    /// captures instead.
    ///
    /// So does an arrow function it captures, kept in a variable, which would
    /// otherwise go with it and still only lend its own captures (finding
    /// F458).
    fn escapes(&mut self, lambda: ExprId) {
        if !self.checker.escaping.insert(lambda) {
            return;
        }
        let captured = self.checker.captures.get(&lambda).cloned();
        for (_, binding) in captured.unwrap_or_default() {
            if let Some(&inner) = self.lending.get(&binding) {
                self.escapes(inner);
            }
        }
    }

    /// Decision 0028's option 1b: an argument that moves a variable a later
    /// argument of the same call reads moves at the call, once the others
    /// are evaluated. Lent to the same call as a whole, it stays refused.
    fn late_moves(&self, items: &[(ExprId, Use)]) -> Vec<ExprId> {
        let mut late = Vec::new();
        for (k, &(e, mode)) in items.iter().enumerate() {
            let Some(binding) = self.bare_name(e) else {
                continue;
            };
            if mode != Use::Consume || !self.moves(e) {
                continue;
            }
            let later = &items[k + 1..];
            let aliased = later
                .iter()
                .any(|&(o, _)| self.bare_name(o) == Some(binding));
            let read = later.iter().any(|&(o, _)| self.reads_binding(o, binding));
            if read && !aliased {
                late.push(e);
            }
        }
        late
    }

    /// The arguments of a call walked in order, those of [`Self::late_moves`]
    /// last (1b).
    fn ordered_arguments(&mut self, items: &[(ExprId, Use)], path: &mut Path) {
        let late = self.late_moves(items);
        for &(e, mode) in items {
            if !late.contains(&e) {
                self.expr(e, mode, path);
            }
        }
        for &e in &late {
            self.expr(e, Use::Consume, path);
        }
    }

    /// The variable an expression is, written alone.
    fn bare_name(&self, e: ExprId) -> Option<usize> {
        match &self.checker.ast.expr(e).kind {
            ExprKind::Name(_) => self.checker.resolved.get(&e).copied(),
            ExprKind::Paren(inner) => self.bare_name(*inner),
            _ => None,
        }
    }

    /// Whether an expression reads a variable anywhere inside it.
    fn reads_binding(&self, e: ExprId, binding: usize) -> bool {
        let outer = self.checker.ast.expr(e).span;
        self.checker.resolved.iter().any(|(&id, &b)| {
            let span = self.checker.ast.expr(id).span;
            b == binding && span.start >= outer.start && span.end <= outer.end
        })
    }

    /// An arrow function used as a value that lends what it captures on the
    /// heap (decision 0027, `auto`): what moves, and what is held once more, a
    /// shared value or a function. Without these, one that outlived them read
    /// them once released (finding F458).
    fn is_lending(&self, id: ExprId) -> bool {
        self.checker.value_arrows.contains(&id)
            && self.checker.captures.get(&id).is_some_and(|c| {
                c.iter().any(|(_, b)| {
                    self.checker
                        .scopes
                        .bindings
                        .get(*b)
                        .is_some_and(|b| self.checker.is_on_heap(&b.ty))
                })
            })
    }

    /// Whether the function owns the value of a variable: a local, not the
    /// element a `for…of` lends, or a `sink` parameter.
    fn owns(&self, binding: usize) -> bool {
        if self.lent.contains(&binding) {
            return false;
        }
        matches!(
            self.checker.scopes.bindings.get(binding).map(|b| &b.kind),
            Some(
                Kind::Local { .. }
                    | Kind::Param {
                        convention: Convention::Sink,
                        ..
                    }
            )
        )
    }

    /// `row.country`, as a message names it.
    fn place_name(&self, root: usize, place: &[String]) -> String {
        let mut name = self.binding_name(root);
        for field in place {
            name.push('.');
            name.push_str(field);
        }
        name
    }

    /// `E0207` when a variable that a `for…of` goes through changes size or
    /// is replaced; changing its elements is allowed. `place` is the field
    /// changed, `[]` the whole variable: a loop over `p.a` and a change of
    /// `p.b` do not meet (finding F126), a change of `p` or of `p.a` does.
    fn not_iterated(&mut self, binding: usize, place: &[String], span: Span) {
        let meets = |looped: &[String]| looped.starts_with(place) || place.starts_with(looped);
        if let Some(&(_, _, loop_span)) = self
            .iterated
            .iter()
            .find(|(b, looped, _)| *b == binding && meets(looped))
        {
            let name = self.binding_name(binding);
            self.report(errors::changed_while_iterated(span, &name, loop_span));
        }
    }

    /// A call to a method: `self` is an argument, written before the dot.
    fn method_call(
        &mut self,
        target: Target,
        (base, text): (ExprId, &str),
        args: &[ExprId],
        span: Span,
        path: &mut Path,
    ) {
        let (conventions, receiver) = match target {
            Target::Fn { id, receiver } => (
                self.conventions.get(id.0).cloned().unwrap_or_default(),
                receiver,
            ),
            Target::Interface {
                interface, method, ..
            } => {
                let conventions = self
                    .checker
                    .interfaces
                    .get(interface)
                    .and_then(|i| i.methods.iter().find(|m| m.name == method))
                    .map(|m| m.conventions.clone())
                    .unwrap_or_default();
                (conventions, true)
            }
        };
        let mut all = Vec::with_capacity(args.len() + 1);
        if receiver {
            all.push(base);
        }
        all.extend_from_slice(args);
        self.arguments(text, &all, &conventions, span, path);
    }

    /// Whether an expression is the name of an enumeration, `R` in `R.B(x)`.
    fn names_enum(&self, base: ExprId) -> bool {
        matches!(self.checker.ast.expr(base).kind, ExprKind::Name(_))
            && self
                .checker
                .resolved
                .get(&base)
                .and_then(|&i| self.checker.scopes.bindings.get(i))
                .is_some_and(|b| matches!(b.kind, Kind::Enum(_)))
    }

    fn call(&mut self, id: ExprId, callee: ExprId, args: &[ExprId], span: Span, path: &mut Path) {
        let callee_expr = self.checker.ast.expr(callee);
        if let ExprKind::Field { base, name } = &callee_expr.kind
            && let Some(target) = self.checker.method_calls.get(&id).cloned()
        {
            let text = self.checker.name(name.symbol).to_owned();
            self.method_call(target, (*base, &text), args, span, path);
            return;
        }
        match &callee_expr.kind {
            ExprKind::Name(symbol) => {
                let kind = self
                    .checker
                    .resolved
                    .get(&callee)
                    .and_then(|&i| self.checker.scopes.bindings.get(i))
                    .map(|b| b.kind.clone());
                match kind {
                    Some(Kind::Fn(id)) => {
                        let conventions = self.conventions.get(id.0).cloned().unwrap_or_default();
                        let name = self.checker.name(*symbol).to_owned();
                        self.arguments(&name, args, &conventions, span, path);
                    }
                    // A function value lends its arguments: a function type
                    // has no `sink` parameter (decision 0025).
                    Some(Kind::Local { .. } | Kind::Param { .. } | Kind::Global { .. }) => {
                        self.expr(callee, Use::Read, path);
                        for &arg in args {
                            self.expr(arg, Use::Read, path);
                        }
                    }
                    // A constructor and `Some` take their arguments, at the
                    // call (decision 0028).
                    _ => {
                        let items: Vec<(ExprId, Use)> =
                            args.iter().map(|&a| (a, Use::Consume)).collect();
                        self.ordered_arguments(&items, path);
                    }
                }
            }
            // `Enum.Variant(args)` and `Rc.new(value)` take their data, as a
            // constructor does; `Enum.fromJson(text)` reads its text, as a
            // structure's does (finding F446).
            ExprKind::Field { base, name }
                if self.names_enum(*base) && !self.checker.json_calls.contains_key(&id)
                    || self.checker.name(name.symbol) == "new"
                        && matches!(self.checker.expr_types.get(&id), Some(Ty::Rc(_))) =>
            {
                let items: Vec<(ExprId, Use)> = args.iter().map(|&a| (a, Use::Consume)).collect();
                self.ordered_arguments(&items, path);
            }
            ExprKind::Field { base, name } => {
                self.expr(*base, Use::Read, path);
                let method = self.checker.name(name.symbol);
                if matches!(
                    method,
                    "push"
                        | "pop"
                        | "shift"
                        | "unshift"
                        | "reverse"
                        | "sort"
                        | "sortBy"
                        | "sortByDescending"
                        | "set"
                        | "add"
                        | "delete"
                        | "clear"
                ) && let Some(root) = self.root(*base)
                {
                    let span = self.checker.ast.expr(*base).span;
                    let place = self.field_path(*base);
                    self.not_iterated(root, &place, span);
                }
                // `set` and `add` take a map's or a set's key; `get`, `has` and
                // `delete` only lend theirs.
                let consume = matches!(
                    method,
                    "push" | "unshift" | "map" | "reduce" | "set" | "add"
                );
                // The array cannot change while a function goes through it.
                let lambdas = args
                    .iter()
                    .any(|&a| matches!(self.checker.ast.expr(a).kind, ExprKind::Lambda { .. }));
                let root = self.root(*base).filter(|_| lambdas);
                if let Some(root) = root {
                    let span = self.checker.ast.expr(*base).span;
                    let place = self.field_path(*base);
                    self.iterated.push((root, place, span));
                }
                let mode = if consume { Use::Consume } else { Use::Read };
                if let ("reduce", &[f, start]) = (method, args) {
                    // The sum has its start before its function runs, which
                    // cannot read what was given away (finding F412).
                    self.expr(start, mode, path);
                    self.expr(f, mode, path);
                } else {
                    let items: Vec<(ExprId, Use)> = args.iter().map(|&a| (a, mode)).collect();
                    self.ordered_arguments(&items, path);
                }
                if root.is_some() {
                    self.iterated.pop();
                }
            }
            _ => {
                self.expr(callee, Use::Read, path);
                for &arg in args {
                    self.expr(arg, Use::Read, path);
                }
            }
        }
    }

    /// The arguments of a call to a function of the module.
    fn arguments(
        &mut self,
        callee: &str,
        args: &[ExprId],
        conventions: &[Convention],
        call: Span,
        path: &mut Path,
    ) {
        // The variable each argument reaches, and whether it is passed `inout`.
        let mut roots: Vec<(usize, Vec<String>, Span, bool)> = Vec::new();
        let modes: Vec<(ExprId, Use)> = args
            .iter()
            .enumerate()
            .map(|(i, &arg)| {
                let sink = conventions.get(i).copied() == Some(Convention::Sink);
                (
                    self.unmark(arg),
                    if sink { Use::Consume } else { Use::Read },
                )
            })
            .collect();
        let late = self.late_moves(&modes);
        let mut deferred = Vec::new();
        for (i, &arg) in args.iter().enumerate() {
            let convention = conventions.get(i).copied().unwrap_or(Convention::Let);
            let inner = self.unmark(arg);
            if convention == Convention::Inout {
                let root = self.root(inner);
                self.checker.change(inner, root);
                if let Some(root) = root {
                    let span = self.checker.ast.expr(inner).span;
                    let changed = self.field_path(inner);
                    self.not_iterated(root, &changed, span);
                    let place = self.place_path(inner).map(|(_, p)| p).unwrap_or_default();
                    if let Some(uses) = self.uses.last_mut() {
                        uses.inouts.push((root, place, call, callee.to_owned()));
                    }
                }
            }
            let mode = if convention == Convention::Sink {
                Use::Consume
            } else {
                Use::Read
            };
            if late.contains(&inner) {
                deferred.push(inner);
                continue;
            }
            self.expr(inner, mode, path);
            // A number or a boolean is copied: it cannot alias.
            let shared = convention == Convention::Inout || self.moves(inner);
            if shared && let Some((root, place)) = self.place_path(inner) {
                let span = self.checker.ast.expr(inner).span;
                roots.push((root, place, span, convention == Convention::Inout));
            }
        }
        for &e in &deferred {
            self.expr(e, Use::Consume, path);
        }
        // Each argument that reaches the place of an earlier one, when either is
        // `inout`, is reported once. Different fields of one structure do not
        // overlap.
        for (j, (root, place, span, inout)) in roots.iter().enumerate() {
            let (root, span, inout) = (*root, *span, *inout);
            let earlier = roots.iter().take(j).find(|(r, other, _, other_inout)| {
                *r == root && (inout || *other_inout) && overlap(place, other)
            });
            if let Some(&(_, _, other_span, other_inout)) = earlier {
                let name = self.binding_name(root);
                // A copy of the argument that is only read removes the alias.
                let copy_at = if !self.copyable(root) {
                    None
                } else if !inout {
                    Some(span.end)
                } else if !other_inout {
                    Some(other_span.end)
                } else {
                    None
                };
                self.report(errors::alias(span, &name, callee, other_span, copy_at));
            }
        }
    }

    /// The argument without its `&`.
    fn unmark(&self, arg: ExprId) -> ExprId {
        match self.checker.ast.expr(arg).kind {
            ExprKind::Unary {
                op: UnaryOp::Borrow,
                operand,
            } => operand,
            ExprKind::Paren(inner) => self.unmark(inner),
            _ => arg,
        }
    }

    /// A field or an element read: recorded whole, `b.samples`, so that it
    /// does not conflict with `&b.peak` the way the whole of `b` would.
    fn record_place(&mut self, id: ExprId, span: Span) {
        let (ExprKind::Field { base, .. } | ExprKind::Index { base, .. }) =
            self.checker.ast.expr(id).kind
        else {
            return;
        };
        let outer = self.uses.last().is_some_and(|u| !u.inside.contains(&id));
        let found = if outer { self.place_path(id) } else { None };
        let Some(uses) = self.uses.last_mut() else {
            return;
        };
        if let Some((root, place)) = found {
            uses.reads.push((root, place, span));
        }
        // The base is part of this place, unless it was not recorded.
        if outer || uses.inside.contains(&id) {
            let mut base = base;
            loop {
                uses.inside.insert(base);
                match &self.checker.ast.expr(base).kind {
                    ExprKind::Field { base: next, .. } | ExprKind::Index { base: next, .. } => {
                        base = *next;
                    }
                    ExprKind::Paren(inner) => base = *inner,
                    _ => break,
                }
            }
        }
    }

    /// A place as its variable and the fields on the way; an element counts as
    /// all of its array.
    fn place_path(&self, id: ExprId) -> Option<(usize, Vec<String>)> {
        match &self.checker.ast.expr(id).kind {
            ExprKind::Name(_) => self.checker.resolved.get(&id).map(|&b| (b, Vec::new())),
            ExprKind::Paren(inner) => self.place_path(*inner),
            ExprKind::Field { base, name } => {
                let (root, mut path) = self.place_path(*base)?;
                path.push(self.checker.name(name.symbol).to_owned());
                Some((root, path))
            }
            ExprKind::Index { base, .. } => self.place_path(*base),
            _ => None,
        }
    }

    /// The field names an access goes through, its indices passed over,
    /// `["a", "b"]` for `p.a[i].b`: a loop over it, or a change of it, meets
    /// another when one path begins the other, as conservative as the
    /// variable was for a place under an index.
    fn field_path(&self, id: ExprId) -> Vec<String> {
        match &self.checker.ast.expr(id).kind {
            ExprKind::Paren(inner) => self.field_path(*inner),
            ExprKind::Field { base, name } => {
                let mut path = self.field_path(*base);
                path.push(self.checker.name(name.symbol).to_owned());
                path
            }
            // Past an index, the access reaches an element of what the
            // index reads: the whole of it, for a loop or a change.
            ExprKind::Index { base, .. } => self.field_path(*base),
            _ => Vec::new(),
        }
    }

    /// The variable an access starts from: `buf` in `buf.samples[0]`.
    fn root(&self, mut id: ExprId) -> Option<usize> {
        loop {
            match &self.checker.ast.expr(id).kind {
                ExprKind::Name(_) => return self.checker.resolved.get(&id).copied(),
                ExprKind::Field { base, .. } | ExprKind::Index { base, .. } => id = *base,
                ExprKind::Paren(inner) => id = *inner,
                _ => return None,
            }
        }
    }

    // --- Helpers -------------------------------------------------------------

    /// Whether the value of an expression moves when it is consumed.
    fn moves(&self, id: ExprId) -> bool {
        self.checker
            .expr_types
            .get(&id)
            .is_some_and(|ty| self.checker.is_move_type(ty))
    }

    fn cannot_move(&mut self, id: ExprId, span: Span, what: &'static str) {
        let ty = self.checker.expr_types.get(&id);
        let copyable = ty.is_some_and(|ty| self.checker.uncopied(ty).is_none());
        // The parser writes a pair's name where both it and what it is read
        // from stand; a field a program writes comes after its structure.
        let ast = self.checker.ast;
        let named = matches!(&ast.expr(id).kind, ExprKind::Field { base, .. }
            if ast.expr(*base).span == span);
        let what = if named { "binding" } else { what };
        self.report(errors::move_out(span, what, copyable, named));
    }

    fn binding_name(&self, binding: usize) -> String {
        self.checker
            .scopes
            .bindings
            .get(binding)
            .map(|b| b.name.clone())
            .unwrap_or_default()
    }

    /// Whether `.copy()` gives a copy of the binding's value.
    fn copyable(&self, binding: usize) -> bool {
        self.checker
            .scopes
            .bindings
            .get(binding)
            .is_some_and(|b| self.checker.uncopied(&b.ty).is_none())
    }
}

/// Where two paths meet: what either moved is moved.
fn merge(path: &mut Path, other: &Path) {
    match (path.gone, other.gone) {
        (true, false) => *path = other.clone(),
        (false, false) => path
            .moved
            .extend(other.moved.iter().map(|(k, v)| (k.clone(), *v))),
        // A path that left does not reach what follows.
        (_, true) => {}
    }
}

impl Checker<'_> {
    /// Whether a value of this type owns memory, so that it moves: a text, an
    /// array, a map or a set, itself or in what it holds. A shared value and a
    /// function are held once more instead. The one rule for the ownership of
    /// a value and for the constraint `Copy`, which had one each: an
    /// enumeration was missing from the first, maps from the other (finding
    /// F457).
    pub(crate) fn is_move_type(&self, ty: &Ty) -> bool {
        self.holds_memory(ty, false)
    }

    /// Whether a value of this type holds memory at all: what moves, a shared
    /// value or a function.
    pub(crate) fn is_on_heap(&self, ty: &Ty) -> bool {
        self.holds_memory(ty, true)
    }

    fn holds_memory(&self, ty: &Ty, counted: bool) -> bool {
        let mut left = vec![ty];
        // A type that holds itself is met once.
        let mut seen: Vec<&Ty> = Vec::new();
        while let Some(ty) = left.pop() {
            match ty {
                Ty::Array(_) | Ty::String | Ty::Map(..) | Ty::Set(_) => return true,
                Ty::Rc(_) | Ty::Callback(..) if counted => return true,
                // Any type, unless its constraints say it is copied.
                Ty::Param(i, _) => {
                    let param = self.param_of(*i);
                    if param.is_none_or(|p| !p.meets(crate::ty::Bound::Copy)) {
                        return true;
                    }
                }
                Ty::Option(inner) => left.push(inner),
                Ty::Result(ok, err) => left.extend([&**ok, &**err]),
                Ty::Struct(..) | Ty::Enum(..) if seen.contains(&ty) => {}
                Ty::Struct(id, _) => {
                    seen.push(ty);
                    let fields = self.structs.get(id.0).map_or(&[][..], |s| &s.fields);
                    left.extend(fields.iter().map(|(_, t)| t));
                }
                Ty::Enum(id, _) => {
                    seen.push(ty);
                    let variants = self.enums.get(id.0).map_or(&[][..], |e| &e.variants);
                    left.extend(variants.iter().flat_map(|(_, types)| types));
                }
                _ => {}
            }
        }
        false
    }
}
