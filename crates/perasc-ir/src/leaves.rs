//! Decision 0064's prototypes: calls to small leaf functions inlined, behind
//! `PERAS_PROTO_INLINE` (`perasc_check::proto_inline`); `n0`, the default,
//! changes nothing. The pass is decision 0051's, taken back from git at
//! `bd7dab1`: `n1` is its `c1`, `n2` its `c2`; `n3` is new.
//!
//! A **leaf** is a function of the module whose body, once its own calls to
//! leaves are inlined, has no loop and no call left, makes, moves and
//! releases no buffer (its locals and results are numbers or booleans, its
//! buffers lent parameters), and writes a lent buffer only by `buf.set`, its
//! checks kept: [`crate::inline::size`] counts its statements and
//! expressions, at most [`BOUND`]. A call to it, inside a loop (`n1`) or
//! anywhere (`n2`, `n3`), is replaced by that body:
//!
//! - each argument is evaluated once, in order, into a local of its own; a
//!   constant, or a local that is no target of the call, takes the place of a
//!   parameter the body never assigns, and a lent buffer the place of its
//!   parameter: evaluated later, they give the same value and do nothing;
//! - each `return` sets the call's targets, and leaves the copy if it is not
//!   its last statement;
//! - a local the body may read before it writes it is set to zero first, as
//!   a call finds it.
//!
//! A call inside an expression is computed before its statement only when
//! everything the statement evaluates before it is simple ([`is_simple`])
//! and the call is always evaluated: not on the right of `&&` or `||`, nor in
//! the condition of a loop. Otherwise it stays a call.
//!
//! Under `n3` ([`inline_leaves_sized`]), the leaves are tried one at a time,
//! the smallest first: each is inlined at every call and, once nothing names
//! it, its body is made a stub (its index kept, so that no other function is
//! renumbered); it is kept only if the module the caller measures is no
//! larger than without it.

use std::collections::HashSet;

use crate::opt::is_simple;
use crate::{BinOp, BufStmt, Expr, ExprKind, FnId, Function, Local, LocalId, Module, Stmt, Ty};

/// The largest leaf, in nodes, as decision 0051 registered it and decision
/// 0064 kept it.
const BOUND: usize = 40;

/// Inlines the calls `n1` and `n2` name, in every function of the module;
/// nothing under `n0` and `n3` (see [`inline_leaves_sized`]).
pub fn inline_leaves(module: &mut Module) {
    let everywhere = match perasc_check::proto_inline().as_str() {
        "n1" => false,
        "n2" => true,
        _ => return,
    };
    let leaves = leaves(&module.functions, Some(BOUND));
    trace(module, &leaves);
    inline_with(module, &leaves, everywhere);
}

/// The leaves found and their sizes, on standard error when
/// `PERAS_PROTO_INLINE_TRACE` is set: read before any measure (finding M003).
fn trace(module: &Module, leaves: &[Option<Leaf>]) {
    if std::env::var_os("PERAS_PROTO_INLINE_TRACE").is_none() {
        return;
    }
    for (f, leaf) in module.functions.iter().zip(leaves) {
        if let Some(l) = leaf {
            eprintln!("leaf {} {}", f.name, crate::inline::size(&l.body));
        }
    }
}

fn inline_with(module: &mut Module, leaves: &[Option<Leaf>], everywhere: bool) {
    for function in &mut module.functions {
        let mut inliner = Inliner {
            leaves,
            locals: &mut function.locals,
            everywhere,
        };
        function.body = inliner.stmts(std::mem::take(&mut function.body), false);
    }
}

/// `n3`: the leaves inlined at every call, one at a time, the smallest first,
/// each kept only if `size` of the module, inlined and stubbed, is no larger
/// than without it. `size` is the caller's: the bytes of the module its
/// backend writes once optimized. Nothing under any other option.
pub fn inline_leaves_sized(module: &mut Module, size: &dyn Fn(&Module) -> usize) {
    if perasc_check::proto_inline() != "n3" {
        return;
    }
    let all = leaves(&module.functions, Some(BOUND));
    trace(module, &all);
    let mut order: Vec<usize> = (0..all.len()).filter(|i| all[*i].is_some()).collect();
    order.sort_by_key(|i| {
        (
            all[*i]
                .as_ref()
                .map_or(usize::MAX, |l| crate::inline::size(&l.body)),
            *i,
        )
    });
    let trial = |kept: &HashSet<usize>| {
        let mut m = module.clone();
        let chosen: Vec<Option<Leaf>> = all
            .iter()
            .enumerate()
            .map(|(i, l)| l.clone().filter(|_| kept.contains(&i)))
            .collect();
        inline_with(&mut m, &chosen, true);
        stub_unnamed(&mut m, kept);
        m
    };
    let mut kept = HashSet::new();
    let mut best = size(module);
    for i in order {
        let mut more = kept.clone();
        more.insert(i);
        let bytes = size(&trial(&more));
        if std::env::var_os("PERAS_PROTO_INLINE_TRACE").is_some() {
            eprintln!("try {} {bytes} against {best}", module.functions[i].name);
        }
        if bytes <= best {
            best = bytes;
            kept = more;
        }
    }
    if !kept.is_empty() {
        *module = trial(&kept);
    }
}

/// The leaves inlined that nothing names any more, neither a call nor a
/// function value, nor the module's exports, given a body of one `return`
/// of zeros: the function stays, so that no index changes, and costs a few
/// bytes.
fn stub_unnamed(module: &mut Module, inlined: &HashSet<usize>) {
    let text = format!("{module:?}");
    for i in inlined {
        let Some(f) = module.functions.get(*i) else {
            continue;
        };
        if f.exported || f.job {
            continue;
        }
        let name = format!("FnId({i})");
        // A leaf names no function in its own body (it calls nothing), so
        // any mention is a use elsewhere.
        let named = text
            .match_indices(&name)
            .any(|(at, _)| !text[at + name.len()..].starts_with(|c: char| c.is_ascii_digit()));
        if named {
            continue;
        }
        let f = &mut module.functions[*i];
        f.body = if f.ret == Ty::Void {
            vec![Stmt::Return(None)]
        } else if f.more.is_empty() {
            vec![Stmt::Return(Some(crate::inline::zero(f.ret)))]
        } else {
            let mut all = vec![crate::inline::zero(f.ret)];
            all.extend(f.more.iter().map(|t| crate::inline::zero(*t)));
            vec![Stmt::ReturnMany(all)]
        };
    }
}

/// A leaf, ready to copy.
#[derive(Clone)]
struct Leaf {
    /// Parameters, then variables: the body's numbering.
    locals: Vec<Local>,
    param_count: usize,
    /// The body, its calls to other leaves already inlined.
    body: Vec<Stmt>,
    /// Whether the body assigns each parameter.
    assigned: Vec<bool>,
    /// The variables the body may read before it writes them.
    reset: Vec<LocalId>,
}

#[derive(Clone)]
enum State {
    Unknown,
    Visiting,
    Done(Option<Leaf>),
}

/// The leaf of each function of the module, by index; `None` for the others.
fn leaves(functions: &[Function], bound: Option<usize>) -> Vec<Option<Leaf>> {
    let mut states = vec![State::Unknown; functions.len()];
    for i in 0..functions.len() {
        leaf(functions, i, bound, &mut states);
    }
    states
        .into_iter()
        .map(|s| match s {
            State::Done(leaf) => leaf,
            _ => None,
        })
        .collect()
}

fn leaf(functions: &[Function], i: usize, bound: Option<usize>, states: &mut [State]) {
    if !matches!(states[i], State::Unknown) {
        return;
    }
    states[i] = State::Visiting;
    let f = &functions[i];
    let mut callees = Vec::new();
    let candidate = !f.job && shape_allowed(f) && body_allowed(&f.body, &mut callees);
    let mut result = None;
    if candidate {
        for callee in &callees {
            if let Some(index) = usize::try_from(callee.0).ok().filter(|c| *c < states.len()) {
                // A call to itself, or to a function calling it, is no leaf.
                leaf(functions, index, bound, states);
            }
        }
        let known: Vec<Option<Leaf>> = states
            .iter()
            .map(|s| match s {
                State::Done(Some(l)) => Some(l.clone()),
                _ => None,
            })
            .collect();
        let mut locals = f.locals.clone();
        let mut inliner = Inliner {
            leaves: &known,
            locals: &mut locals,
            everywhere: true,
        };
        let body = inliner.stmts(f.body.clone(), false);
        let leaf_now = !calls(&body) && bound.is_none_or(|b| crate::inline::size(&body) <= b);
        if leaf_now {
            let param_count = usize::try_from(f.param_count).unwrap_or(usize::MAX);
            let assigned = (0..param_count)
                .map(|p| crate::bounds::assigns(&body, LocalId(index(p))))
                .collect();
            let reset = read_before_written(&body, param_count, locals.len());
            result = Some(Leaf {
                locals,
                param_count,
                body,
                assigned,
                reset,
            });
        }
    }
    states[i] = State::Done(result);
}

/// Numbers and booleans, but lent buffers as parameters.
fn shape_allowed(f: &Function) -> bool {
    let params = usize::try_from(f.param_count).unwrap_or(usize::MAX);
    let scalar = |t: Ty| !t.is_handle();
    f.results().into_iter().all(scalar)
        && f.locals
            .iter()
            .enumerate()
            .all(|(i, l)| scalar(l.ty) || (i < params && l.ty == Ty::Borrowed))
}

/// No loop, no release, no function value, no buffer made or moved, a lent
/// buffer written only by `buf.set`; the functions it calls, gathered.
fn body_allowed(stmts: &[Stmt], callees: &mut Vec<FnId>) -> bool {
    stmts.iter().all(|stmt| match stmt {
        Stmt::Set(_, e) | Stmt::SetGlobal(_, e) | Stmt::Expr(e) | Stmt::Return(Some(e)) => {
            expr_allowed(e, callees)
        }
        Stmt::ReturnMany(values) => values.iter().all(|e| expr_allowed(e, callees)),
        Stmt::If {
            cond,
            then,
            otherwise,
        } => {
            expr_allowed(cond, callees)
                && body_allowed(then, callees)
                && body_allowed(otherwise, callees)
        }
        Stmt::Block(body) => body_allowed(body, callees),
        Stmt::Leave(_) | Stmt::Return(None) => true,
        Stmt::Buf(BufStmt::Set(_) | BufStmt::CheckIndex | BufStmt::CheckOverflow, args) => {
            args.iter().all(|e| expr_allowed(e, callees))
        }
        Stmt::CallMany { callee, args, .. } => {
            callees.push(*callee);
            args.iter().all(|e| expr_allowed(e, callees))
        }
        Stmt::Loop { .. }
        | Stmt::Break
        | Stmt::Continue
        | Stmt::Release(_)
        | Stmt::Buf(..)
        | Stmt::CallManyIndirect { .. } => false,
    })
}

fn expr_allowed(e: &Expr, callees: &mut Vec<FnId>) -> bool {
    if e.ty == Ty::Owned {
        return false;
    }
    match &e.kind {
        ExprKind::Const(_) | ExprKind::Local(_) | ExprKind::Global(_) => true,
        ExprKind::Unary(_, x) | ExprKind::Convert(x) | ExprKind::Math(_, x) => {
            expr_allowed(x, callees)
        }
        ExprKind::Binary(_, a, b) => expr_allowed(a, callees) && expr_allowed(b, callees),
        ExprKind::Call(callee, args) => {
            callees.push(*callee);
            args.iter().all(|a| expr_allowed(a, callees))
        }
        ExprKind::Buf(_, args) => args.iter().all(|a| expr_allowed(a, callees)),
        ExprKind::Alloc(_)
        | ExprKind::Move(_)
        | ExprKind::Borrow(_)
        | ExprKind::Env(..)
        | ExprKind::CallIndirect(..) => false,
    }
}

/// Whether statements still call a function.
fn calls(stmts: &[Stmt]) -> bool {
    let mut found = false;
    crate::each_stmt(stmts, &mut |s| {
        if matches!(s, Stmt::CallMany { .. } | Stmt::CallManyIndirect { .. }) {
            found = true;
        }
    });
    crate::each_expr(stmts, &mut |e| {
        if matches!(e.kind, ExprKind::Call(..) | ExprKind::CallIndirect(..)) {
            found = true;
        }
    });
    found
}

/// The variables of a body without loop that may be read before written.
fn read_before_written(body: &[Stmt], params: usize, count: usize) -> Vec<LocalId> {
    let mut written = vec![false; count];
    for w in written.iter_mut().take(params) {
        *w = true;
    }
    let mut early = vec![false; count];
    flow(body, &mut written, &mut early, &mut Vec::new());
    (params..count)
        .filter(|i| early[*i])
        .map(|i| LocalId(index(i)))
        .collect()
}

/// What is surely written after `stmts`, `early` marking what may be read
/// before; `exits`, what is surely written at each `leave` of each enclosing
/// block, the innermost last. After a `leave`, nothing is reached: every
/// local counts as written there.
fn flow(
    stmts: &[Stmt],
    written: &mut Vec<bool>,
    early: &mut [bool],
    exits: &mut Vec<Option<Vec<bool>>>,
) {
    let read = |e: &Expr, written: &[bool], early: &mut [bool]| {
        let mut one = |x: &Expr| {
            if let ExprKind::Local(l) = x.kind
                && let Ok(i) = usize::try_from(l.0)
                && !written.get(i).copied().unwrap_or(true)
            {
                early[i] = true;
            }
        };
        visit(e, &mut one);
    };
    for stmt in stmts {
        match stmt {
            Stmt::Set(l, e) => {
                read(e, written, early);
                if let Some(w) = usize::try_from(l.0).ok().and_then(|i| written.get_mut(i)) {
                    *w = true;
                }
            }
            Stmt::SetGlobal(_, e) | Stmt::Expr(e) | Stmt::Return(Some(e)) => {
                read(e, written, early);
            }
            Stmt::ReturnMany(values) | Stmt::Buf(_, values) => {
                for e in values {
                    read(e, written, early);
                }
            }
            Stmt::If {
                cond,
                then,
                otherwise,
            } => {
                read(cond, written, early);
                let mut a = written.clone();
                let mut b = written.clone();
                flow(then, &mut a, early, exits);
                flow(otherwise, &mut b, early, exits);
                for (w, (x, y)) in written.iter_mut().zip(a.iter().zip(&b)) {
                    *w = *x && *y;
                }
            }
            Stmt::Block(body) => {
                exits.push(None);
                flow(body, written, early, exits);
                if let Some(Some(exit)) = exits.pop() {
                    for (w, x) in written.iter_mut().zip(&exit) {
                        *w = *w && *x;
                    }
                }
            }
            Stmt::Leave(depth) => {
                let at = usize::try_from(*depth)
                    .ok()
                    .and_then(|d| exits.len().checked_sub(d + 1));
                if let Some(exit) = at.and_then(|i| exits.get_mut(i)) {
                    match exit {
                        Some(e) => e
                            .iter_mut()
                            .zip(written.iter())
                            .for_each(|(e, w)| *e = *e && *w),
                        None => *exit = Some(written.clone()),
                    }
                }
                for w in written.iter_mut() {
                    *w = true;
                }
            }
            // Leaves have no other statement left.
            _ => {}
        }
    }
}

fn visit(e: &Expr, f: &mut impl FnMut(&Expr)) {
    f(e);
    match &e.kind {
        ExprKind::Unary(_, x)
        | ExprKind::Convert(x)
        | ExprKind::Math(_, x)
        | ExprKind::Alloc(x) => visit(x, f),
        ExprKind::Binary(_, a, b) => {
            visit(a, f);
            visit(b, f);
        }
        ExprKind::Call(_, args) | ExprKind::Buf(_, args) | ExprKind::Env(_, args) => {
            for a in args {
                visit(a, f);
            }
        }
        ExprKind::CallIndirect(callee, args) => {
            visit(callee, f);
            for a in args {
                visit(a, f);
            }
        }
        _ => {}
    }
}

struct Inliner<'a> {
    leaves: &'a [Option<Leaf>],
    locals: &'a mut Vec<Local>,
    /// Every call, or only those inside a loop.
    everywhere: bool,
}

/// Where the walk of one statement's expressions is.
struct Walk {
    /// What to run before the statement: the calls computed first.
    before: Vec<Stmt>,
    /// Everything evaluated so far is simple, and what comes is evaluated
    /// whenever the statement is: a call can be computed before it.
    clean: bool,
    /// Calls here may be inlined.
    reach: bool,
    /// The statement is inside a loop.
    in_loop: bool,
}

impl Inliner<'_> {
    fn leaf(&self, callee: FnId) -> Option<&Leaf> {
        self.leaves
            .get(usize::try_from(callee.0).ok()?)
            .and_then(Option::as_ref)
    }

    /// A statement that is a call to a leaf, copied; any other given back.
    fn whole_call(&mut self, stmt: Stmt, reach: bool, in_loop: bool) -> Result<Vec<Stmt>, Stmt> {
        match stmt {
            Stmt::CallMany {
                targets,
                callee,
                args,
            } if reach && self.leaf(callee).is_some() => self
                .copy(callee, args, &targets, in_loop)
                .map_err(|args| Stmt::CallMany {
                    targets,
                    callee,
                    args,
                }),
            // A call whose result is dropped, or that has none.
            Stmt::Expr(Expr {
                kind: ExprKind::Call(callee, args),
                ty,
            }) if reach && self.leaf(callee).is_some() => {
                let kept = self.locals.len();
                let targets = if ty == Ty::Void {
                    Vec::new()
                } else {
                    vec![self.fresh("drop", ty)]
                };
                self.copy(callee, args, &targets, in_loop).map_err(|args| {
                    self.locals.truncate(kept);
                    Stmt::Expr(Expr {
                        kind: ExprKind::Call(callee, args),
                        ty,
                    })
                })
            }
            other => Err(other),
        }
    }

    fn stmts(&mut self, stmts: Vec<Stmt>, in_loop: bool) -> Vec<Stmt> {
        let reach = in_loop || self.everywhere;
        let mut out = Vec::with_capacity(stmts.len());
        for stmt in stmts {
            let mut walk = Walk {
                before: Vec::new(),
                clean: true,
                reach,
                in_loop,
            };
            let stmt = match self.whole_call(stmt, reach, in_loop) {
                Ok(copy) => {
                    out.extend(copy);
                    continue;
                }
                Err(stmt) => stmt,
            };
            let stmt = match stmt {
                Stmt::Set(l, e) => Stmt::Set(l, self.expr(e, &mut walk)),
                Stmt::SetGlobal(g, e) => Stmt::SetGlobal(g, self.expr(e, &mut walk)),
                Stmt::Expr(e) => Stmt::Expr(self.expr(e, &mut walk)),
                Stmt::Return(Some(e)) => Stmt::Return(Some(self.expr(e, &mut walk))),
                Stmt::ReturnMany(values) => Stmt::ReturnMany(self.all(values, &mut walk)),
                Stmt::CallMany {
                    targets,
                    callee,
                    args,
                } => Stmt::CallMany {
                    targets,
                    callee,
                    args: self.all(args, &mut walk),
                },
                Stmt::CallManyIndirect {
                    targets,
                    callee,
                    args,
                } => {
                    let callee = self.expr(callee, &mut walk);
                    Stmt::CallManyIndirect {
                        targets,
                        callee,
                        args: self.all(args, &mut walk),
                    }
                }
                Stmt::Buf(op, args) => Stmt::Buf(op, self.all(args, &mut walk)),
                Stmt::If {
                    cond,
                    then,
                    otherwise,
                } => Stmt::If {
                    cond: self.expr(cond, &mut walk),
                    then: self.stmts(then, in_loop),
                    otherwise: self.stmts(otherwise, in_loop),
                },
                Stmt::Loop { cond, body, step } => {
                    // The condition is evaluated at every turn: nothing before it.
                    walk.clean = false;
                    walk.in_loop = true;
                    walk.reach = true;
                    Stmt::Loop {
                        cond: cond.map(|c| self.expr(c, &mut walk)),
                        body: self.stmts(body, true),
                        step: self.stmts(step, true),
                    }
                }
                Stmt::Block(body) => Stmt::Block(self.stmts(body, in_loop)),
                other => other,
            };
            out.append(&mut walk.before);
            out.push(stmt);
        }
        out
    }

    fn all(&mut self, values: Vec<Expr>, walk: &mut Walk) -> Vec<Expr> {
        values.into_iter().map(|e| self.expr(e, walk)).collect()
    }

    /// Walks `e` in the order it is evaluated, computing first the calls it can.
    fn expr(&mut self, e: Expr, walk: &mut Walk) -> Expr {
        let ty = e.ty;
        let kind = match e.kind {
            ExprKind::Unary(op, x) => ExprKind::Unary(op, Box::new(self.expr(*x, walk))),
            ExprKind::Convert(x) => ExprKind::Convert(Box::new(self.expr(*x, walk))),
            ExprKind::Math(op, x) => ExprKind::Math(op, Box::new(self.expr(*x, walk))),
            ExprKind::Binary(op @ (BinOp::And | BinOp::Or), a, b) => {
                let a = self.expr(*a, walk);
                // The right side is not always evaluated.
                let clean = walk.clean;
                walk.clean = false;
                let b = self.expr(*b, walk);
                walk.clean = clean && is_simple(&b);
                ExprKind::Binary(op, Box::new(a), Box::new(b))
            }
            ExprKind::Binary(op, a, b) => {
                let a = self.expr(*a, walk);
                let b = self.expr(*b, walk);
                ExprKind::Binary(op, Box::new(a), Box::new(b))
            }
            ExprKind::Call(callee, args) => {
                if walk.reach && walk.clean && ty != Ty::Void && self.leaf(callee).is_some() {
                    let kept = self.locals.len();
                    let target = self.fresh("call", ty);
                    match self.copy(callee, args, &[target], walk.in_loop) {
                        Ok(copy) => {
                            walk.before.extend(copy);
                            return Expr {
                                kind: ExprKind::Local(target),
                                ty,
                            };
                        }
                        Err(args) => {
                            self.locals.truncate(kept);
                            ExprKind::Call(callee, self.all(args, walk))
                        }
                    }
                } else {
                    ExprKind::Call(callee, self.all(args, walk))
                }
            }
            ExprKind::CallIndirect(callee, args) => {
                let callee = self.expr(*callee, walk);
                ExprKind::CallIndirect(Box::new(callee), self.all(args, walk))
            }
            ExprKind::Alloc(x) => ExprKind::Alloc(Box::new(self.expr(*x, walk))),
            ExprKind::Buf(op, args) => ExprKind::Buf(op, self.all(args, walk)),
            ExprKind::Env(op, args) => ExprKind::Env(op, self.all(args, walk)),
            kind @ (ExprKind::Const(_)
            | ExprKind::Local(_)
            | ExprKind::Move(_)
            | ExprKind::Borrow(_)
            | ExprKind::Global(_)) => kind,
        };
        let e = Expr { kind, ty };
        if !is_simple(&e) && !matches!(e.kind, ExprKind::Binary(BinOp::And | BinOp::Or, ..)) {
            walk.clean = false;
        }
        e
    }

    fn fresh(&mut self, name: &str, ty: Ty) -> LocalId {
        let id = LocalId(index(self.locals.len()));
        self.locals.push(Local {
            name: name.to_owned(),
            ty,
        });
        id
    }

    /// The copy of a leaf's body for one call, its results into `targets`;
    /// the arguments back when a lent buffer is not a local.
    fn copy(
        &mut self,
        callee: FnId,
        args: Vec<Expr>,
        targets: &[LocalId],
        in_loop: bool,
    ) -> Result<Vec<Stmt>, Vec<Expr>> {
        let Some(leaf) = self.leaf(callee).cloned() else {
            return Err(args);
        };
        let lent = |a: &Expr| {
            a.ty == Ty::Borrowed && matches!(a.kind, ExprKind::Local(_) | ExprKind::Borrow(_))
        };
        let borrowed_ok = args
            .iter()
            .zip(&leaf.locals)
            .all(|(a, p)| p.ty != Ty::Borrowed || lent(a));
        if !borrowed_ok || args.len() != leaf.param_count {
            return Err(args);
        }
        let mut map: Vec<Expr> = Vec::with_capacity(leaf.locals.len());
        let mut sets = Vec::new();
        for (i, arg) in args.into_iter().enumerate() {
            let param = &leaf.locals[i];
            let direct = param.ty == Ty::Borrowed
                || (!leaf.assigned[i]
                    && match &arg.kind {
                        ExprKind::Const(_) => true,
                        ExprKind::Local(l) => !targets.contains(l),
                        _ => false,
                    });
            if direct {
                map.push(arg);
            } else {
                let local = self.fresh(&param.name, param.ty);
                sets.push(Stmt::Set(local, arg));
                map.push(Expr {
                    kind: ExprKind::Local(local),
                    ty: param.ty,
                });
            }
        }
        for local in leaf.locals.iter().skip(leaf.param_count) {
            let id = self.fresh(&local.name, local.ty);
            map.push(Expr {
                kind: ExprKind::Local(id),
                ty: local.ty,
            });
        }
        // The arguments may call leaves too: computed first, in order.
        let mut out = self.stmts(sets, in_loop);
        for l in &leaf.reset {
            if let Some(Expr {
                kind: ExprKind::Local(id),
                ty,
            }) = map.get(usize::try_from(l.0).unwrap_or(usize::MAX))
            {
                out.push(Stmt::Set(*id, crate::inline::zero(*ty)));
            }
        }
        let mut wraps = false;
        let last = leaf.body.len().saturating_sub(1);
        let mut body = Vec::with_capacity(leaf.body.len());
        for (i, stmt) in leaf.body.iter().enumerate() {
            rename(stmt, &map, targets, 0, i == last, &mut wraps, &mut body);
        }
        if wraps {
            out.push(Stmt::Block(body));
        } else {
            out.extend(body);
        }
        Ok(out)
    }
}

/// A statement of a leaf, its locals renamed by `map`, a `return` setting
/// the targets, leaving the copy (`depth` blocks deep) unless it is its last.
fn rename(
    stmt: &Stmt,
    map: &[Expr],
    targets: &[LocalId],
    depth: u32,
    last: bool,
    left: &mut bool,
    out: &mut Vec<Stmt>,
) {
    let local = |l: &LocalId| match map.get(usize::try_from(l.0).unwrap_or(usize::MAX)) {
        Some(Expr {
            kind: ExprKind::Local(id),
            ..
        }) => *id,
        _ => *l,
    };
    let block = |stmts: &[Stmt], depth: u32, left: &mut bool| {
        let mut out = Vec::with_capacity(stmts.len());
        for s in stmts {
            rename(s, map, targets, depth, false, left, &mut out);
        }
        out
    };
    let mut leave = |out: &mut Vec<Stmt>| {
        if !last {
            *left = true;
            out.push(Stmt::Leave(depth));
        }
    };
    match stmt {
        Stmt::Set(l, e) => out.push(Stmt::Set(local(l), subst(e, map))),
        Stmt::SetGlobal(g, e) => out.push(Stmt::SetGlobal(*g, subst(e, map))),
        Stmt::Expr(e) => out.push(Stmt::Expr(subst(e, map))),
        Stmt::Buf(op, args) => {
            out.push(Stmt::Buf(*op, args.iter().map(|a| subst(a, map)).collect()));
        }
        Stmt::If {
            cond,
            then,
            otherwise,
        } => {
            // A `return` in a branch leaves the copy.
            let then = block(then, depth, left);
            let otherwise = block(otherwise, depth, left);
            out.push(Stmt::If {
                cond: subst(cond, map),
                then,
                otherwise,
            });
        }
        Stmt::Block(body) => out.push(Stmt::Block(block(body, depth + 1, left))),
        Stmt::Leave(d) => out.push(Stmt::Leave(*d)),
        Stmt::Return(value) => {
            if let (Some(value), Some(t)) = (value, targets.first()) {
                out.push(Stmt::Set(*t, subst(value, map)));
            }
            leave(out);
        }
        Stmt::ReturnMany(values) => {
            for (t, v) in targets.iter().zip(values) {
                out.push(Stmt::Set(*t, subst(v, map)));
            }
            leave(out);
        }
        // A leaf has no loop, call or release left.
        other => out.push(other.clone()),
    }
}

/// An expression of a leaf, its locals replaced by `map`.
fn subst(e: &Expr, map: &[Expr]) -> Expr {
    let kind = match &e.kind {
        ExprKind::Local(l) => {
            return map
                .get(usize::try_from(l.0).unwrap_or(usize::MAX))
                .cloned()
                .unwrap_or_else(|| e.clone());
        }
        ExprKind::Unary(op, x) => ExprKind::Unary(*op, Box::new(subst(x, map))),
        ExprKind::Convert(x) => ExprKind::Convert(Box::new(subst(x, map))),
        ExprKind::Math(op, x) => ExprKind::Math(*op, Box::new(subst(x, map))),
        ExprKind::Binary(op, a, b) => {
            ExprKind::Binary(*op, Box::new(subst(a, map)), Box::new(subst(b, map)))
        }
        ExprKind::Buf(op, args) => ExprKind::Buf(*op, args.iter().map(|a| subst(a, map)).collect()),
        other => other.clone(),
    };
    Expr { kind, ty: e.ty }
}

fn index(i: usize) -> u32 {
    u32::try_from(i).unwrap_or(u32::MAX)
}
