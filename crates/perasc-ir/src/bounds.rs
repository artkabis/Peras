//! **Bounds check elimination.** `for (let i = 0; i < xs.length; i++)`
//! checks `i` against the length of `xs` at every `xs[i]`, though the loop's
//! condition already proves it. The check is a compare and a branch per access;
//! in a loop that does little else, it is what separates WebAssembly from
//! JavaScript, whose engine removes it the same way.
//!
//! A loop is _counted_ when:
//!
//! - its condition is `i < bound`, on an `i32` local `i`;
//! - the statement just before it sets `i` to a constant of zero or more, or
//!   to a local the loop never assigns, as the job of a `parallel for` starts
//!   at its own `start`: then `start >= 0` joins the guard;
//! - its step is exactly `i = i + 1`, and its body never assigns `i`;
//! - `bound` is the same at every turn: a constant, a local the loop never
//!   assigns, or the length of such a buffer.
//!
//! Inside, `0 <= i < bound` holds; the step cannot overflow, since `i + 1` is
//! at most `bound`. A check of `i` against the length of a buffer `c` is then
//! needless when that length is at least `bound`, and stays so through the
//! body. The body must be _quiet_: it changes the length of no buffer (no
//! `push`, truncation, append or release), moves none, assigns none of the
//! buffers it checks, and calls no function, which could do any of that through
//! an `inout` parameter.
//!
//! `len(c) >= bound` is known when `bound` is the length of `c` itself, or when
//! an enclosing loop already proved it. Otherwise the loop is **versioned**:
//! `if (len(c) >= bound && ...) { the loop without checks } else { the loop as
//! written }`. The guard is computed once, before the loop. When it fails, the
//! original loop runs and traps exactly where it did, after the same effects:
//! the results, traps included, are always those of the program as written.
//!
//! What a counted loop proves holds through its whole body, nested loops
//! included, since the body is quiet: an inner loop `j < bound` with the same
//! `bound` needs no guard of its own.
//!
//! Measured in Chromium, alternating builds in one page: the particles kernel
//! of `bench/browser` goes from 24 to 21 ms. Reading each buffer's length and
//! the address of its elements into locals before such a loop was tried as
//! well, and was slower (23 ms): V8 already keeps those loads out of the loop,
//! and the extra locals only cost registers.
//!
//! The pass never moves, adds or removes a release, so unlike the passes of
//! [`crate::opt`] it applies to functions that use the heap.

use crate::{BinOp, BufOp, BufStmt, Const, Expr, ExprKind, FnId, Function, LocalId, Stmt, Ty};

/// What holds in a region: indices within their bound, and buffers at least
/// that long.
#[derive(Clone, Default)]
struct Facts {
    /// `0 <= index < bound`.
    ranges: Vec<(LocalId, Expr)>,
    /// `len(buffer) >= bound`.
    lengths: Vec<(LocalId, Expr)>,
    /// Decision 0049, b2: `index < len(buffer)` proven for an index that is
    /// not a local, by a guard before the loop.
    exprs: Vec<(Expr, LocalId)>,
}

/// What the pass knows of the module and of the function (decision 0049).
struct Cx<'a> {
    /// The functions a quiet body may call, by index: none under b0.
    calls: &'a [bool],
    /// b2: the locals every assignment of which is `e & m`, with `m`.
    masked: Vec<(LocalId, i64)>,
    /// b2 is on.
    indices: bool,
}

impl Facts {
    /// Whether `index < len(buffer)` is already proven.
    fn proves(&self, index: LocalId, buffer: LocalId) -> bool {
        self.ranges.iter().any(|(i, bound)| {
            *i == index && (is_len_of(bound, buffer) || self.long_enough(buffer, bound))
        })
    }

    fn long_enough(&self, buffer: LocalId, bound: &Expr) -> bool {
        self.lengths.iter().any(|(b, e)| *b == buffer && e == bound)
    }
}

/// Removes the bounds checks that counted loops prove, versioning a loop when
/// the proof needs a guard; a quiet body may call the functions `calls`
/// marks (decision 0049, see [`quiet_calls`]).
pub fn eliminate_bounds_checks_with(function: &mut Function, calls: &[bool]) {
    let option = perasc_check::proto_bounds();
    let indices = matches!(option.as_str(), "b2" | "b3" | "b4");
    let cx = Cx {
        calls,
        masked: if indices {
            masked(function)
        } else {
            Vec::new()
        },
        indices,
    };
    let body = std::mem::take(&mut function.body);
    function.body = block(body, &Facts::default(), &cx);
}

/// Decision 0049: the functions a quiet body may call. Under b1 and b4,
/// those that change nothing (decision 0031's `pure_functions`); under b1l
/// and b3, those that change no length: with every function they call,
/// they grow, truncate, append to, release and move no buffer, make none,
/// write no module variable and call no function value, though they may
/// write an element. None under b0 and b2.
#[must_use]
pub fn quiet_calls(functions: &[Function]) -> Vec<bool> {
    match perasc_check::proto_bounds().as_str() {
        "b1" | "b4" => crate::lower::parallel::pure_functions(functions),
        "b1l" | "b3" => keep_lengths(functions),
        _ => vec![false; functions.len()],
    }
}

fn keep_lengths(functions: &[Function]) -> Vec<bool> {
    let mut callees: Vec<Vec<usize>> = Vec::with_capacity(functions.len());
    let mut keeps: Vec<bool> = Vec::with_capacity(functions.len());
    for f in functions {
        let mut calls = Vec::new();
        let mut alone = true;
        visit(&f.body, &mut |stmt| match stmt {
            Stmt::Buf(BufStmt::Set(_) | BufStmt::CheckIndex | BufStmt::CheckOverflow, _) => {}
            Stmt::Buf(..)
            | Stmt::Release(_)
            | Stmt::SetGlobal(..)
            | Stmt::CallManyIndirect { .. } => alone = false,
            Stmt::CallMany { callee, .. } => calls.push(callee.0 as usize),
            _ => {}
        });
        crate::each_expr(&f.body, &mut |e| match &e.kind {
            ExprKind::Call(id, _) => calls.push(id.0 as usize),
            ExprKind::CallIndirect(..)
            | ExprKind::Move(_)
            | ExprKind::Alloc(_)
            | ExprKind::Env(..) => alone = false,
            _ => {}
        });
        callees.push(calls);
        keeps.push(alone);
    }
    loop {
        let mut changed = false;
        for (i, calls) in callees.iter().enumerate() {
            if keeps[i]
                && calls
                    .iter()
                    .any(|&c| !keeps.get(c).copied().unwrap_or(false))
            {
                keeps[i] = false;
                changed = true;
            }
        }
        if !changed {
            return keeps;
        }
    }
}

/// Calls `f` on every statement of `stmts`, nested ones included.
fn visit(stmts: &[Stmt], f: &mut impl FnMut(&Stmt)) {
    for stmt in stmts {
        f(stmt);
        match stmt {
            Stmt::If {
                then, otherwise, ..
            } => {
                visit(then, f);
                visit(otherwise, f);
            }
            Stmt::Loop { body, step, .. } => {
                visit(body, f);
                visit(step, f);
            }
            Stmt::Block(body) => visit(body, f),
            _ => {}
        }
    }
}

/// b2: the `i32` locals, parameters apart, that every assignment sets to
/// `e & m` with `m` a constant of zero or more: always within `0..=m`, a
/// local starting at zero.
fn masked(function: &Function) -> Vec<(LocalId, i64)> {
    let params: Vec<LocalId> = (0..function.param_count).map(LocalId).collect();
    let mut seen: Vec<(LocalId, Option<i64>)> = Vec::new();
    let mut note = |l: LocalId, m: Option<i64>| match seen.iter_mut().find(|(x, _)| *x == l) {
        Some((_, old)) => *old = old.zip(m).map(|(a, b)| a.max(b)),
        None => seen.push((l, m)),
    };
    visit(&function.body, &mut |stmt| match stmt {
        Stmt::Set(l, e) => note(*l, mask_of(e)),
        Stmt::CallMany { targets, .. } | Stmt::CallManyIndirect { targets, .. } => {
            for t in targets {
                note(*t, None);
            }
        }
        _ => {}
    });
    seen.into_iter()
        .filter(|(l, _)| !params.contains(l))
        .filter_map(|(l, m)| m.map(|m| (l, m)))
        .collect()
}

fn mask_of(e: &Expr) -> Option<i64> {
    if e.ty != Ty::I32 {
        return None;
    }
    match &e.kind {
        ExprKind::Binary(BinOp::BitAnd, a, b) => match (&a.kind, &b.kind) {
            (_, ExprKind::Const(Const::Int(m))) | (ExprKind::Const(Const::Int(m)), _)
                if *m >= 0 =>
            {
                Some(*m)
            }
            _ => None,
        },
        _ => None,
    }
}

/// b2: the largest value of an index made of a masked local, times and plus
/// constants of zero or more; none when it could be negative or overflow.
fn largest(e: &Expr, cx: &Cx<'_>) -> Option<i64> {
    let at_most = |v: i64| (v <= i64::from(i32::MAX)).then_some(v);
    match &e.kind {
        ExprKind::Local(l) => cx.masked.iter().find(|(m, _)| m == l).map(|(_, v)| *v),
        ExprKind::Binary(BinOp::Mul, a, b) => match (&a.kind, &b.kind) {
            (_, ExprKind::Const(Const::Int(k))) if *k >= 0 => at_most(largest(a, cx)? * k),
            (ExprKind::Const(Const::Int(k)), _) if *k >= 0 => at_most(largest(b, cx)? * k),
            _ => None,
        },
        ExprKind::Binary(BinOp::Add, a, b) => match (&a.kind, &b.kind) {
            (_, ExprKind::Const(Const::Int(k))) if *k >= 0 => at_most(largest(a, cx)? + k),
            (ExprKind::Const(Const::Int(k)), _) if *k >= 0 => at_most(largest(b, cx)? + k),
            _ => None,
        },
        _ => None,
    }
}

/// b2: `base` when `e` is `base + index` or `index + base`, `base` a local.
fn base_of(sum: &Expr, index: LocalId) -> Option<LocalId> {
    match &sum.kind {
        ExprKind::Binary(BinOp::Add, lhs, rhs) => match (&lhs.kind, &rhs.kind) {
            (ExprKind::Local(base), ExprKind::Local(other))
                if *other == index && *base != index =>
            {
                Some(*base)
            }
            (ExprKind::Local(other), ExprKind::Local(base))
                if *other == index && *base != index =>
            {
                Some(*base)
            }
            _ => None,
        },
        _ => None,
    }
}

/// b2: the checks in `stmts` whose index is not a local and that a guard
/// before the loop can prove, with that guard.
fn bounded_checks(
    stmts: &[Stmt],
    index: LocalId,
    bound: &Expr,
    cx: &Cx<'_>,
) -> Vec<(Expr, LocalId, Expr)> {
    let mut out: Vec<(Expr, LocalId, Expr)> = Vec::new();
    visit(stmts, &mut |stmt| {
        if let Stmt::Buf(BufStmt::CheckIndex, args) = stmt
            && let [i, len] = args.as_slice()
            && !matches!(i.kind, ExprKind::Local(_))
            && let Some(buffer) = len_of(len)
            && !out.iter().any(|(e, b, _)| e == i && *b == buffer)
        {
            let int = |v: i64| Expr {
                kind: ExprKind::Const(Const::Int(v)),
                ty: Ty::I32,
            };
            let local = |l: LocalId| Expr {
                kind: ExprKind::Local(l),
                ty: Ty::I32,
            };
            let guard = if let Some(top) = largest(i, cx) {
                // 0 <= i <= top: len(buffer) > top.
                Some(binary(BinOp::Gt, len.clone(), int(top), Ty::Bool))
            } else if let Some(base) = base_of(i, index)
                && !assigns(stmts, base)
            {
                // base >= 0, bound >= 0, bound <= len, base <= len - bound:
                // base + i < len, and nothing overflows.
                let all = [
                    binary(BinOp::Ge, local(base), int(0), Ty::Bool),
                    binary(BinOp::Ge, bound.clone(), int(0), Ty::Bool),
                    binary(BinOp::Le, bound.clone(), len.clone(), Ty::Bool),
                    binary(
                        BinOp::Le,
                        local(base),
                        binary(BinOp::Sub, len.clone(), bound.clone(), Ty::I32),
                        Ty::Bool,
                    ),
                ];
                all.into_iter()
                    .reduce(|a, b| binary(BinOp::And, a, b, Ty::Bool))
            } else {
                None
            };
            if let Some(g) = guard {
                out.push((i.clone(), buffer, g));
            }
        }
    });
    out
}

fn block(stmts: Vec<Stmt>, facts: &Facts, cx: &Cx<'_>) -> Vec<Stmt> {
    let mut out: Vec<Stmt> = Vec::with_capacity(stmts.len());
    for stmt in stmts {
        match stmt {
            Stmt::Buf(BufStmt::CheckIndex, args) => {
                if let [index, len] = args.as_slice()
                    && let (ExprKind::Local(index), Some(buffer)) = (&index.kind, len_of(len))
                    && facts.proves(*index, buffer)
                {
                    continue;
                }
                if let [index, len] = args.as_slice()
                    && let Some(buffer) = len_of(len)
                    && facts.exprs.iter().any(|(e, b)| e == index && *b == buffer)
                {
                    continue;
                }
                out.push(Stmt::Buf(BufStmt::CheckIndex, args));
            }
            Stmt::Loop { cond, body, step } => {
                let start = out.last().and_then(start_of);
                out.push(counted_loop(cond, body, step, start, facts, cx));
            }
            Stmt::If {
                cond,
                then,
                otherwise,
            } => out.push(Stmt::If {
                cond,
                then: block(then, facts, cx),
                otherwise: block(otherwise, facts, cx),
            }),
            Stmt::Block(body) => out.push(Stmt::Block(block(body, facts, cx))),
            other => out.push(other),
        }
    }
    out
}

/// A loop, without the checks it proves; inside an `if` when it needs a guard.
fn counted_loop(
    cond: Option<Expr>,
    body: Vec<Stmt>,
    step: Vec<Stmt>,
    start: Option<(LocalId, Option<LocalId>)>,
    facts: &Facts,
    cx: &Cx<'_>,
) -> Stmt {
    // A start that is a local must be at least zero, and stay as it is.
    let from = start.and_then(|(_, from)| from);
    let start = start
        .filter(|_| from.is_none_or(|f| !assigns(&body, f)))
        .map(|(index, _)| index);
    let Some((index, bound)) = counted(cond.as_ref(), &body, &step, start) else {
        // Not counted: what encloses it still holds inside.
        return Stmt::Loop {
            cond,
            body: block(body, facts, cx),
            step,
        };
    };
    // The buffers `index` is checked against, anywhere in the body, with the
    // expression of their length.
    let mut checked: Vec<(LocalId, Expr)> = Vec::new();
    checks_of(&body, index, &mut checked);
    let buffers: Vec<LocalId> = checked.iter().map(|(c, _)| *c).collect();
    // b2: the checks of other indices a guard proves, on buffers kept as
    // they are, as the loop's own.
    let bounded = if cx.indices {
        bounded_checks(&body, index, &bound, cx)
    } else {
        Vec::new()
    };
    let mut held = buffers.clone();
    held.extend(bounded.iter().map(|(_, b, _)| *b));
    if !quiet(&body, index, &bound, &held, cx) {
        return Stmt::Loop {
            cond,
            body: block(body, facts, cx),
            step,
        };
    }
    let guards: Vec<&Expr> = checked
        .iter()
        .filter(|(c, _)| !is_len_of(&bound, *c) && !facts.long_enough(*c, &bound))
        .map(|(_, len)| len)
        .collect();
    let mut inner = facts.clone();
    inner.ranges.push((index, bound.clone()));
    inner
        .lengths
        .extend(buffers.iter().map(|&c| (c, bound.clone())));
    inner
        .exprs
        .extend(bounded.iter().map(|(e, b, _)| (e.clone(), *b)));
    let fast = Stmt::Loop {
        cond: cond.clone(),
        body: block(body.clone(), &inner, cx),
        step: step.clone(),
    };
    let zero = Expr {
        kind: ExprKind::Const(Const::Int(0)),
        ty: Ty::I32,
    };
    let Some(guard) = from
        .map(|f| {
            let start = Expr {
                kind: ExprKind::Local(f),
                ty: Ty::I32,
            };
            binary(BinOp::Ge, start, zero, Ty::Bool)
        })
        .into_iter()
        .chain(
            guards
                .iter()
                .map(|len| binary(BinOp::Ge, (*len).clone(), bound.clone(), Ty::Bool)),
        )
        .chain(bounded.iter().map(|(_, _, g)| g.clone()))
        .reduce(|a, b| binary(BinOp::And, a, b, Ty::Bool))
    else {
        return fast;
    };
    Stmt::If {
        cond: guard,
        then: vec![fast],
        otherwise: vec![Stmt::Loop { cond, body, step }],
    }
}

/// `(i, bound)` when the loop is counted (see the module's documentation).
fn counted(
    cond: Option<&Expr>,
    body: &[Stmt],
    step: &[Stmt],
    start: Option<LocalId>,
) -> Option<(LocalId, Expr)> {
    let ExprKind::Binary(BinOp::Lt, lhs, bound) = &cond?.kind else {
        return None;
    };
    let ExprKind::Local(index) = lhs.kind else {
        return None;
    };
    if lhs.ty != Ty::I32 || start != Some(index) {
        return None;
    }
    let [Stmt::Set(target, next)] = step else {
        return None;
    };
    let increments = matches!(
        &next.kind,
        ExprKind::Binary(BinOp::Add, a, b)
            if a.kind == ExprKind::Local(index) && b.kind == ExprKind::Const(Const::Int(1))
    );
    let invariant = match &bound.kind {
        ExprKind::Const(Const::Int(_)) => true,
        ExprKind::Local(l) => !assigns(body, *l),
        _ => len_of(bound).is_some_and(|b| !assigns(body, b)),
    };
    (*target == index && increments && invariant && !assigns(body, index))
        .then(|| (index, (**bound).clone()))
}

/// The local `stmt` sets to a constant of zero or more, or to another local,
/// which a guard must then prove at least zero.
fn start_of(stmt: &Stmt) -> Option<(LocalId, Option<LocalId>)> {
    match stmt {
        Stmt::Set(
            local,
            Expr {
                kind: ExprKind::Const(Const::Int(k)),
                ty: Ty::I32,
            },
        ) if *k >= 0 => Some((*local, None)),
        Stmt::Set(
            local,
            Expr {
                kind: ExprKind::Local(from),
                ty: Ty::I32,
            },
        ) if local != from => Some((*local, Some(*from))),
        _ => None,
    }
}

/// The buffers `index` is checked against in `stmts`, each once, with the
/// expression of their length.
fn checks_of(stmts: &[Stmt], index: LocalId, out: &mut Vec<(LocalId, Expr)>) {
    for stmt in stmts {
        match stmt {
            Stmt::Buf(BufStmt::CheckIndex, args) => {
                if let [i, len] = args.as_slice()
                    && i.kind == ExprKind::Local(index)
                    && let Some(buffer) = len_of(len)
                    && !out.iter().any(|(b, _)| *b == buffer)
                {
                    out.push((buffer, len.clone()));
                }
            }
            Stmt::If {
                then, otherwise, ..
            } => {
                checks_of(then, index, out);
                checks_of(otherwise, index, out);
            }
            Stmt::Loop { body, step, .. } => {
                checks_of(body, index, out);
                checks_of(step, index, out);
            }
            Stmt::Block(body) => checks_of(body, index, out),
            _ => {}
        }
    }
}

/// Whether the body keeps every length, the bound and the checked buffers as
/// they are (see the module's documentation).
fn quiet(stmts: &[Stmt], index: LocalId, bound: &Expr, checked: &[LocalId], cx: &Cx<'_>) -> bool {
    let mut held = vec![index];
    held.extend_from_slice(checked);
    match &bound.kind {
        ExprKind::Local(l) => held.push(*l),
        _ => held.extend(len_of(bound)),
    }
    stmts.iter().all(|s| quiet_stmt(s, &held, cx.calls))
}

fn quiet_stmt(stmt: &Stmt, held: &[LocalId], calls: &[bool]) -> bool {
    let quiet_expr = |e: &Expr| quiet_expr(e, calls);
    let all = |stmts: &[Stmt]| stmts.iter().all(|s| quiet_stmt(s, held, calls));
    match stmt {
        Stmt::Set(local, value) => !held.contains(local) && quiet_expr(value),
        Stmt::Expr(e) => quiet_expr(e),
        Stmt::If {
            cond,
            then,
            otherwise,
        } => quiet_expr(cond) && all(then) && all(otherwise),
        Stmt::Loop { cond, body, step } => {
            cond.as_ref().is_none_or(quiet_expr) && all(body) && all(step)
        }
        Stmt::Block(body) => all(body),
        Stmt::Leave(_) | Stmt::Break | Stmt::Continue => true,
        Stmt::Return(value) => value.as_ref().is_none_or(quiet_expr),
        Stmt::ReturnMany(values) => values.iter().all(quiet_expr),
        Stmt::Buf(op, args) => {
            matches!(
                op,
                BufStmt::Set(_) | BufStmt::CheckIndex | BufStmt::CheckOverflow
            ) && args.iter().all(quiet_expr)
        }
        // Decision 0049: a call to a function that keeps lengths, its
        // results set in locals the loop does not hold.
        Stmt::CallMany {
            targets,
            callee,
            args,
        } => {
            allowed(*callee, calls)
                && !targets.iter().any(|t| held.contains(t))
                && args.iter().all(quiet_expr)
        }
        // A module variable written may be a bound: kept as written.
        Stmt::Release(_) | Stmt::CallManyIndirect { .. } | Stmt::SetGlobal(..) => false,
    }
}

fn allowed(callee: FnId, calls: &[bool]) -> bool {
    calls.get(callee.0 as usize).copied().unwrap_or(false)
}

/// Whether evaluating `e` moves nothing and calls nothing but what `calls`
/// allows (decision 0049).
fn quiet_expr(e: &Expr, calls: &[bool]) -> bool {
    let quiet_expr = |e: &Expr| quiet_expr(e, calls);
    match &e.kind {
        ExprKind::Call(id, args) if allowed(*id, calls) => args.iter().all(quiet_expr),
        ExprKind::Const(_) | ExprKind::Local(_) | ExprKind::Borrow(_) | ExprKind::Global(_) => true,
        ExprKind::Call(..) | ExprKind::CallIndirect(..) | ExprKind::Move(_) => false,
        ExprKind::Unary(_, x)
        | ExprKind::Convert(x)
        | ExprKind::Math(_, x)
        | ExprKind::Alloc(x) => quiet_expr(x),
        ExprKind::Binary(_, a, b) => quiet_expr(a) && quiet_expr(b),
        ExprKind::Buf(_, args) | ExprKind::Env(_, args) => args.iter().all(quiet_expr),
    }
}

/// Whether `stmts` assign `local` anywhere.
pub(crate) fn assigns(stmts: &[Stmt], local: LocalId) -> bool {
    stmts.iter().any(|stmt| match stmt {
        Stmt::Set(l, _) => *l == local,
        Stmt::CallMany { targets, .. } | Stmt::CallManyIndirect { targets, .. } => {
            targets.contains(&local)
        }
        Stmt::If {
            then, otherwise, ..
        } => assigns(then, local) || assigns(otherwise, local),
        Stmt::Loop { body, step, .. } => assigns(body, local) || assigns(step, local),
        Stmt::Block(body) => assigns(body, local),
        _ => false,
    })
}

/// The buffer `e` is the length of: `buf.len b`, lent or borrowed.
fn len_of(e: &Expr) -> Option<LocalId> {
    match &e.kind {
        ExprKind::Buf(BufOp::Len, args) => match args.as_slice() {
            [
                Expr {
                    kind: ExprKind::Local(b) | ExprKind::Borrow(b),
                    ..
                },
            ] => Some(*b),
            _ => None,
        },
        _ => None,
    }
}

fn is_len_of(e: &Expr, buffer: LocalId) -> bool {
    len_of(e) == Some(buffer)
}

fn binary(op: BinOp, a: Expr, b: Expr, ty: Ty) -> Expr {
    Expr {
        kind: ExprKind::Binary(op, Box::new(a), Box::new(b)),
        ty,
    }
}
