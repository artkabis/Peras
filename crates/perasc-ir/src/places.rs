//! Decision 0056, s3r2: a place of a string checked and its lead byte read
//! once per step. `s.codePointAt(at)` then `s.next(at)` each check that `at`
//! is below the string's length and read the byte there; the second check
//! and the second read are those of the first, as long as nothing can have
//! changed the place, the string or what the first read gave, and are taken
//! out. The suppression of a redundant computation (Morel and Renvoise,
//! 1979) for one kind of computation, conservative where it cannot prove,
//! as `lookups.rs` is for a map's lookups.
//!
//! What keeps a check and a read, of the byte of string `s` at place `at`
//! into local `lead`:
//! - `s`, `at` and `lead` not assigned (finding M047: a string changes in
//!   place by a loan too, so the next point holds as well);
//! - no buffer changed nor released, by any statement: a string's bytes may
//!   be lent from any of them;
//! - no call given `s`, nor any call through a closure, which may hold it;
//! - no loop between: a loop forgets everything, its body too at each turn;
//! - after an `if`, only what both branches keep, a branch that leaves being
//!   no path there.
//!
//! It removes a check and replaces a load by the read of an `i32` local: no
//! buffer is moved, kept or released, so the releases stay what they were.

use crate::{BufOp, BufStmt, Elem, Expr, ExprKind, Function, LocalId, Stmt, Ty};

/// A byte read, with its place checked: of string `text` at place `at`,
/// into `lead`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Known {
    text: u32,
    at: u32,
    lead: LocalId,
}

/// The local an operand names, lent or read.
fn named(e: &Expr) -> Option<u32> {
    match e.kind {
        ExprKind::Borrow(local) | ExprKind::Local(local) => Some(local.0),
        _ => None,
    }
}

/// `CheckIndex(at, Len(text))`: the string and the place, if it is one.
fn check(op: BufStmt, args: &[Expr]) -> Option<(u32, u32)> {
    if op != BufStmt::CheckIndex {
        return None;
    }
    let [at, len] = args else {
        return None;
    };
    let ExprKind::Local(at) = at.kind else {
        return None;
    };
    let ExprKind::Buf(BufOp::Len, of) = &len.kind else {
        return None;
    };
    Some((named(of.first()?)?, at.0))
}

/// `Get(U8)(text, at)`: the string and the place, if `e` is one.
fn byte(e: &Expr) -> Option<(u32, u32)> {
    let ExprKind::Buf(BufOp::Get(Elem::U8), args) = &e.kind else {
        return None;
    };
    let [text, at] = args.as_slice() else {
        return None;
    };
    let ExprKind::Local(at) = at.kind else {
        return None;
    };
    Some((named(text)?, at.0))
}

/// Whether `e` may change a string that `known` names: a call given one of
/// them, any call through a closure, or anything that makes or frees.
fn unsettles(e: &Expr, known: &[Known]) -> bool {
    let gives = |args: &[Expr]| {
        args.iter()
            .any(|a| named(a).is_some_and(|x| known.iter().any(|k| k.text == x)))
    };
    let here = match &e.kind {
        ExprKind::Call(_, args) => gives(args),
        // A function of the runtime given the string may change it, but
        // `str_decode`, which reads it.
        ExprKind::Buf(BufOp::Runtime(f), args) => *f != crate::RuntimeFn::Decode && gives(args),
        ExprKind::CallIndirect(..) | ExprKind::Env(..) | ExprKind::Move(_) => true,
        _ => false,
    };
    here || children(e).into_iter().any(|c| unsettles(c, known))
}

fn children(e: &Expr) -> Vec<&Expr> {
    match &e.kind {
        ExprKind::Unary(_, a)
        | ExprKind::Convert(a)
        | ExprKind::Math(_, a)
        | ExprKind::Alloc(a) => vec![a],
        ExprKind::Binary(_, a, b) => vec![a, b],
        ExprKind::Call(_, args) | ExprKind::Buf(_, args) | ExprKind::Env(_, args) => {
            args.iter().collect()
        }
        ExprKind::CallIndirect(callee, args) => {
            std::iter::once(&**callee).chain(args.iter()).collect()
        }
        ExprKind::Const(_)
        | ExprKind::Local(_)
        | ExprKind::Move(_)
        | ExprKind::Borrow(_)
        | ExprKind::Global(_) => Vec::new(),
    }
}

/// Forgets what local `x` being assigned can change.
fn forget_local(known: &mut Vec<Known>, x: u32) {
    known.retain(|k| k.text != x && k.at != x && k.lead.0 != x);
}

/// Forgets everything `e` may change.
fn forget_by(known: &mut Vec<Known>, e: &Expr) {
    if unsettles(e, known) {
        known.clear();
    }
}

/// Whether the statements end by leaving: what follows them is not reached
/// from them.
fn leaves(stmts: &[Stmt]) -> bool {
    matches!(
        stmts.last(),
        Some(Stmt::Return(_) | Stmt::ReturnMany(_) | Stmt::Break | Stmt::Continue | Stmt::Leave(_))
    )
}

/// What both branches of an `if` keep.
fn merge(
    then: &[Stmt],
    after_then: Vec<Known>,
    otherwise: &[Stmt],
    after_otherwise: Vec<Known>,
) -> Vec<Known> {
    if leaves(then) {
        return after_otherwise;
    }
    if leaves(otherwise) {
        return after_then;
    }
    after_then
        .into_iter()
        .filter(|k| after_otherwise.contains(k))
        .collect()
}

/// `x = value`: a byte known read from its holder, then what it changes
/// forgotten, and the byte it reads known.
fn set(x: LocalId, value: Expr, known: &mut Vec<Known>) -> Stmt {
    if let Some((text, at)) = byte(&value)
        && let Some(k) = known.iter().find(|k| k.text == text && k.at == at)
    {
        let lead = k.lead;
        forget_local(known, x.0);
        return Stmt::Set(
            x,
            Expr {
                kind: ExprKind::Local(lead),
                ty: Ty::I32,
            },
        );
    }
    forget_by(known, &value);
    forget_local(known, x.0);
    if let Some((text, at)) = byte(&value)
        && text != x.0
        && at != x.0
    {
        known.push(Known { text, at, lead: x });
    }
    Stmt::Set(x, value)
}

/// The statements rewritten, with what is known after them; `checked` the
/// places checked and nothing changed since, by string and place.
fn block(stmts: Vec<Stmt>, mut known: Vec<Known>, mut checked: Vec<(u32, u32)>) -> Flow {
    let mut out = Vec::with_capacity(stmts.len());
    for stmt in stmts {
        match stmt {
            Stmt::Buf(op, args) => {
                if let Some(place) = check(op, &args) {
                    // The same place of the same string, checked and
                    // nothing changed since: the check is the first one's.
                    if checked.contains(&place) {
                        continue;
                    }
                    checked.push(place);
                    out.push(Stmt::Buf(op, args));
                    continue;
                }
                // A buffer changed or released: any string's bytes may be.
                known.clear();
                checked.clear();
                out.push(Stmt::Buf(op, args));
            }
            Stmt::Set(x, value) => {
                if unsettles(&value, &known) {
                    checked.clear();
                }
                checked.retain(|&(text, at)| text != x.0 && at != x.0);
                out.push(set(x, value, &mut known));
            }
            Stmt::If {
                cond,
                then,
                otherwise,
            } => {
                forget_by(&mut known, &cond);
                if unsettles(&cond, &known) {
                    checked.clear();
                }
                let t = block(then, known.clone(), checked.clone());
                let o = block(otherwise, known.clone(), checked.clone());
                known = merge(&t.stmts, t.known, &o.stmts, o.known);
                checked = if leaves(&t.stmts) {
                    o.checked
                } else if leaves(&o.stmts) {
                    t.checked
                } else {
                    t.checked
                        .into_iter()
                        .filter(|p| o.checked.contains(p))
                        .collect()
                };
                out.push(Stmt::If {
                    cond,
                    then: t.stmts,
                    otherwise: o.stmts,
                });
            }
            Stmt::Loop { cond, body, step } => {
                // Nothing is known in a loop, nor after it.
                let body = block(body, Vec::new(), Vec::new()).stmts;
                let step = block(step, Vec::new(), Vec::new()).stmts;
                known.clear();
                checked.clear();
                out.push(Stmt::Loop { cond, body, step });
            }
            Stmt::Block(body) => {
                let body = block(body, known.clone(), checked.clone()).stmts;
                known.clear();
                checked.clear();
                out.push(Stmt::Block(body));
            }
            Stmt::Expr(e) => {
                if unsettles(&e, &known) {
                    known.clear();
                    checked.clear();
                }
                out.push(Stmt::Expr(e));
            }
            Stmt::SetGlobal(g, e) => {
                if unsettles(&e, &known) {
                    known.clear();
                    checked.clear();
                }
                out.push(Stmt::SetGlobal(g, e));
            }
            other => {
                // A release, a call of many results, a return or a jump:
                // nothing is kept past it.
                known.clear();
                checked.clear();
                out.push(other);
            }
        }
    }
    Flow {
        stmts: out,
        known,
        checked,
    }
}

/// What a block gives: its statements, and what is known after them.
struct Flow {
    stmts: Vec<Stmt>,
    known: Vec<Known>,
    checked: Vec<(u32, u32)>,
}

/// A place checked and its byte read once per step in `function`.
pub fn reuse_places(function: &mut Function) {
    let body = std::mem::take(&mut function.body);
    function.body = block(body, Vec::new(), Vec::new()).stmts;
}
