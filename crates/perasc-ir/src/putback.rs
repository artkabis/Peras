//! A value taken from a map and put back (decision 0050, option t1): in
//! `let v = m.get(k).unwrapOr(d); …; m.set(k, w);`, the value the `get` finds
//! is taken rather than copied, and the `set` of the same key, which would
//! have released it, gives the entry it found instead.
//!
//! What is matched, in one list of statements:
//!
//! ```text
//! e = map_find(m, k)
//! c = e >= 0
//! if c { x = buf.clone(map_value_h(m, e, s)) … } else { … }
//! …                                       the map not named, no exit
//! e2 = map_put(m, k) or map_put_at(m, e, k)
//! map_store_h(m, e2, s, …) …              each slot the `if` copied
//! ```
//!
//! becomes
//!
//! ```text
//! if c { x = map_take_h(m, e, s) … } else { … }
//! …
//! if e >= 0 { e2 = e; release k when the `set` took it } else { e2 = map_put… }
//! ```
//!
//! Why the result is the same:
//! - between the `if` and the `set`, nothing names the map: no read sees the
//!   buffer taken, now another's, and the entry `e` stays where it was;
//! - no statement between leaves, so the `set` is reached whenever the take
//!   was, and its stores replace every slot taken before anything reads them;
//! - the `set` of a key found would have released the old slots, which the
//!   take gave away, and the key it was given: the second is released here;
//! - the key is the same expression, of locals not assigned between, and the
//!   `find` already evaluated it, traps included.

use crate::{BufOp, Expr, ExprKind, LocalId, RuntimeFn, Stmt, Ty};

/// Whether decision 0050's t1 is built: `PERAS_PROTO_PUTBACK=t1`, for the
/// measure only while the decision is open.
fn on() -> bool {
    perasc_check::proto_putback() == "t1"
}

/// Takes and puts back every value it can in a function's body.
pub(crate) fn put_back(function: &mut crate::Function) {
    if on() {
        rewrite(&mut function.body);
    }
}

fn rewrite(stmts: &mut [Stmt]) {
    for stmt in stmts.iter_mut() {
        match stmt {
            Stmt::If {
                then, otherwise, ..
            } => {
                rewrite(then);
                rewrite(otherwise);
            }
            Stmt::Loop { body, step, .. } => {
                rewrite(body);
                rewrite(step);
            }
            Stmt::Block(body) => rewrite(body),
            _ => {}
        }
    }
    let mut i = 0;
    while i + 2 < stmts.len() {
        if let Some(plan) = plan(stmts, i) {
            apply(stmts, i, &plan);
        }
        i += 1;
    }
}

/// What one match found.
struct Plan {
    map: LocalId,
    entry: LocalId,
    /// `e >= 0`, as the `if` tests it.
    found: Expr,
    /// The index of the `set`.
    put: usize,
    /// The string key the `set` takes, released when the key was found.
    given: Option<LocalId>,
}

/// The local an operand names, lent, read or moved.
fn named(e: &Expr) -> Option<LocalId> {
    match e.kind {
        ExprKind::Borrow(l) | ExprKind::Local(l) | ExprKind::Move(l) => Some(l),
        _ => None,
    }
}

fn runtime(e: &Expr) -> Option<(RuntimeFn, &[Expr])> {
    match &e.kind {
        ExprKind::Buf(BufOp::Runtime(f), args) => Some((*f, args)),
        _ => None,
    }
}

/// A key the `set` may be proven to share with the `find`: a string held by
/// a local, or an integer computed from locals and constants alone.
fn same_key(found: &Expr, put: &Expr) -> bool {
    match (named(found), named(put)) {
        (Some(a), Some(b)) => a == b,
        _ => found == put && pure(found),
    }
}

fn pure(e: &Expr) -> bool {
    match &e.kind {
        ExprKind::Const(_) | ExprKind::Local(_) => true,
        ExprKind::Convert(x) | ExprKind::Unary(_, x) => pure(x),
        ExprKind::Binary(_, a, b) => pure(a) && pure(b),
        _ => false,
    }
}

fn locals_of(e: &Expr, out: &mut Vec<LocalId>) {
    crate::each_expr(&[Stmt::Expr(e.clone())], &mut |x| {
        if let Some(l) = named(x) {
            out.push(l);
        }
    });
}

/// Whether `stmts` name `local` anywhere, or release it.
fn names(stmts: &[Stmt], local: LocalId) -> bool {
    let mut seen = crate::bounds::assigns(stmts, local);
    crate::each_expr(stmts, &mut |x| seen |= named(x) == Some(local));
    seen || releases(stmts, local)
}

fn releases(stmts: &[Stmt], local: LocalId) -> bool {
    stmts.iter().any(|s| match s {
        Stmt::Release(l) => *l == local,
        Stmt::If {
            then, otherwise, ..
        } => releases(then, local) || releases(otherwise, local),
        Stmt::Loop { body, step, .. } => releases(body, local) || releases(step, local),
        Stmt::Block(body) => releases(body, local),
        _ => false,
    })
}

/// Whether a statement of `stmts`, at any depth, leaves or jumps.
fn exits(stmts: &[Stmt]) -> bool {
    stmts.iter().any(|s| match s {
        Stmt::Leave(_) | Stmt::Break | Stmt::Continue | Stmt::Return(_) | Stmt::ReturnMany(_) => {
            true
        }
        Stmt::If {
            then, otherwise, ..
        } => exits(then) || exits(otherwise),
        Stmt::Loop { body, step, .. } => exits(body) || exits(step),
        Stmt::Block(body) => exits(body),
        _ => false,
    })
}

/// The copy of a buffer slot of entry `entry` of `map`, if `e` is one.
fn copied_slot(e: &Expr, map: LocalId, entry: LocalId) -> Option<i64> {
    let ExprKind::Buf(BufOp::Clone, args) = &e.kind else {
        return None;
    };
    let (RuntimeFn::MapValueH, [m, at, slot]) = runtime(args.first()?)? else {
        return None;
    };
    let ExprKind::Const(crate::Const::Int(slot)) = slot.kind else {
        return None;
    };
    (named(m) == Some(map) && matches!(at.kind, ExprKind::Local(l) if l == entry)).then_some(slot)
}

/// Whether `e` reads only scalars of entry `entry` of `map`, converted.
fn reads_scalar(e: &Expr, map: LocalId, entry: LocalId) -> bool {
    match &e.kind {
        ExprKind::Convert(x) => reads_scalar(x, map, entry),
        ExprKind::Buf(BufOp::Runtime(RuntimeFn::MapValue | RuntimeFn::MapValueF), args) => {
            matches!(args.as_slice(), [m, at, slot]
                if named(m) == Some(map)
                    && matches!(at.kind, ExprKind::Local(l) if l == entry)
                    && matches!(slot.kind, ExprKind::Const(_)))
        }
        _ => false,
    }
}

/// The key of a `set` into `map`, and the string key it takes, if `put` is
/// one: by key, or given entry `entry`.
fn set_of(put: &Expr, map: LocalId, entry: LocalId) -> Option<(&Expr, Option<LocalId>)> {
    let (f, args) = runtime(put)?;
    match (f, args) {
        (RuntimeFn::MapPutI | RuntimeFn::MapPutSLent, [m, k]) if named(m) == Some(map) => {
            Some((k, None))
        }
        (RuntimeFn::MapPutS, [m, k]) if named(m) == Some(map) => Some((k, named(k))),
        (RuntimeFn::MapPutAtI | RuntimeFn::MapPutAtSLent, [m, at, k])
            if named(m) == Some(map) && named(at) == Some(entry) =>
        {
            Some((k, None))
        }
        (RuntimeFn::MapPutAtS, [m, at, k]) if named(m) == Some(map) && named(at) == Some(entry) => {
            Some((k, named(k)))
        }
        _ => None,
    }
}

/// The buffer slots stored into entry `entry` of `map` by the stores that
/// begin `stmts`.
fn stored_slots(stmts: &[Stmt], map: LocalId, entry: LocalId) -> Vec<i64> {
    let mut stored = Vec::new();
    for s in stmts {
        let Stmt::Expr(store) = s else { break };
        let Some((f @ (RuntimeFn::MapStoreH | RuntimeFn::MapStore | RuntimeFn::MapStoreF), a)) =
            runtime(store)
        else {
            break;
        };
        let [m, at, slot, _] = a else { break };
        if named(m) != Some(map) || named(at) != Some(entry) {
            break;
        }
        if let (RuntimeFn::MapStoreH, ExprKind::Const(crate::Const::Int(n))) = (f, &slot.kind) {
            stored.push(*n);
        }
    }
    stored
}

fn plan(stmts: &[Stmt], i: usize) -> Option<Plan> {
    let Stmt::Set(entry, find) = &stmts[i] else {
        return None;
    };
    let (RuntimeFn::MapFindI | RuntimeFn::MapFindS, [m, key]) = runtime(find)? else {
        return None;
    };
    let map = named(m)?;
    let Stmt::Set(c, found) = stmts.get(i + 1)? else {
        return None;
    };
    let ExprKind::Binary(_, at, zero) = &found.kind else {
        return None;
    };
    if !matches!(at.kind, ExprKind::Local(l) if l == *entry)
        || !matches!(zero.kind, ExprKind::Const(crate::Const::Int(0)))
    {
        return None;
    }
    let Stmt::If { cond, then, .. } = stmts.get(i + 2)? else {
        return None;
    };
    if !matches!(cond.kind, ExprKind::Local(l) if l == *c) {
        return None;
    }
    // The branch where the key is found reads the entry, nothing else.
    let mut taken = Vec::new();
    for s in then {
        let Stmt::Set(_, value) = s else {
            return None;
        };
        if let Some(slot) = copied_slot(value, map, *entry) {
            taken.push(slot);
        } else if !reads_scalar(value, map, *entry) {
            return None;
        }
    }
    if taken.is_empty() {
        return None;
    }
    let mut key_locals = Vec::new();
    locals_of(key, &mut key_locals);
    for j in i + 3..stmts.len() {
        let between = &stmts[i + 3..j];
        if let Stmt::Set(e2, put) = &stmts[j]
            && let Some((key2, given)) = set_of(put, map, *entry)
        {
            let whole = &stmts[i + 1..j];
            let kept = same_key(key, key2)
                && !exits(between)
                && !crate::bounds::assigns(whole, *entry)
                // A string's buffer changes in place, `k += "b"`, through a
                // loan: its local is not named at all; a number only by an
                // assignment.
                && key_locals.iter().all(|l| {
                    if named(key).is_some() {
                        !names(whole, *l)
                    } else {
                        !crate::bounds::assigns(whole, *l)
                    }
                })
                && (given.is_none() || matches!(key2.kind, ExprKind::Move(_)));
            if !kept {
                return None;
            }
            // Every slot taken is stored again, right after the `set`.
            let mut stored = stored_slots(&stmts[j + 1..], map, *e2);
            taken.sort_unstable();
            stored.sort_unstable();
            if taken != stored {
                return None;
            }
            return Some(Plan {
                map,
                entry: *entry,
                found: found.clone(),
                put: j,
                given,
            });
        }
        if names(std::slice::from_ref(&stmts[j]), map) {
            return None;
        }
    }
    None
}

fn apply(stmts: &mut [Stmt], i: usize, plan: &Plan) {
    if let Some(Stmt::If { then, .. }) = stmts.get_mut(i + 2) {
        for s in then.iter_mut() {
            if let Stmt::Set(_, value) = s
                && copied_slot(value, plan.map, plan.entry).is_some()
                && let ExprKind::Buf(_, args) = &mut value.kind
                && let Some(read) = args.pop()
                && let ExprKind::Buf(_, operands) = read.kind
            {
                *value = Expr {
                    kind: ExprKind::Buf(BufOp::Runtime(RuntimeFn::MapTakeH), operands),
                    ty: Ty::Owned,
                };
            }
        }
    }
    let Some(slot) = stmts.get_mut(plan.put) else {
        return;
    };
    let Stmt::Set(e2, _) = slot else {
        return;
    };
    let e2 = *e2;
    let original = std::mem::replace(slot, Stmt::Break);
    let mut kept = vec![Stmt::Set(
        e2,
        Expr {
            kind: ExprKind::Local(plan.entry),
            ty: Ty::I32,
        },
    )];
    if let Some(key) = plan.given {
        kept.push(Stmt::Release(key));
    }
    *slot = Stmt::If {
        cond: plan.found.clone(),
        then: kept,
        otherwise: vec![original],
    };
}
