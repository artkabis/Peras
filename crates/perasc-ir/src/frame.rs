//! Decision 0081, prototype: the `@frame` rule. A function marked `@frame`
//! may make no block of the heap nor grow one, itself or through what it
//! calls: the memory a frame is drawn into then never grows while it is
//! drawn, and no view of it goes stale.

use perasc_diag::{Diagnostic, Fix, Label, Message, Span, codes};

use crate::{BufOp, BufStmt, EnvOp, Expr, ExprKind, Function, Stmt, Ty};

/// Whether each function allocates, and how: `Some(None)` when it makes a
/// block of the heap, grows one or calls a function value itself,
/// `Some(Some(g))` when it calls `g`, which allocates; `None` when it does
/// not.
#[must_use]
pub fn allocating(functions: &[Function]) -> Vec<Option<Option<usize>>> {
    let (mut out, calls): (Vec<Option<Option<usize>>>, Vec<Vec<usize>>) = functions
        .iter()
        .map(|f| {
            let (found, calls) = scan(&f.body);
            (found.then_some(None), calls)
        })
        .unzip();
    // To a fixed point: a caller of an allocating function allocates.
    loop {
        let mut changed = false;
        for (i, called) in calls.iter().enumerate() {
            if out.get(i).is_some_and(Option::is_none)
                && let Some(&g) = called
                    .iter()
                    .find(|&&c| out.get(c).is_none_or(Option::is_some))
            {
                if let Some(slot) = out.get_mut(i) {
                    *slot = Some(Some(g));
                }
                changed = true;
            }
        }
        if !changed {
            return out;
        }
    }
}

/// Whether an expression makes a block of the heap.
fn makes(e: &Expr) -> bool {
    match &e.kind {
        ExprKind::Alloc(_)
        | ExprKind::CallIndirect(..)
        | ExprKind::Buf(BufOp::New(_) | BufOp::Literal(_) | BufOp::Clone, _)
        | ExprKind::Env(EnvOp::New(..) | EnvOp::Shared(_), _) => true,
        ExprKind::Buf(BufOp::Runtime(_), _) => e.ty == Ty::Owned,
        _ => false,
    }
}

/// Whether a body allocates itself, and the functions it calls: one walk.
fn scan(stmts: &[Stmt]) -> (bool, Vec<usize>) {
    let mut found = false;
    let mut calls = Vec::new();
    walk(stmts, &mut |stmt| match stmt {
        Stmt::Buf(BufStmt::Push(_) | BufStmt::Append(_), _) | Stmt::CallManyIndirect { .. } => {
            found = true;
        }
        Stmt::CallMany { callee, .. } => calls.push(callee.0 as usize),
        _ => {}
    });
    crate::each_expr(stmts, &mut |e| {
        if let ExprKind::Call(f, _) = &e.kind {
            calls.push(f.0 as usize);
        }
        found |= makes(e);
    });
    (found, calls)
}

/// Every statement, nested ones included.
fn walk(stmts: &[Stmt], visit: &mut impl FnMut(&Stmt)) {
    for stmt in stmts {
        visit(stmt);
        match stmt {
            Stmt::If {
                then, otherwise, ..
            } => {
                walk(then, visit);
                walk(otherwise, visit);
            }
            Stmt::Loop { body, step, .. } => {
                walk(body, visit);
                walk(step, visit);
            }
            Stmt::Block(body) => walk(body, visit),
            _ => {}
        }
    }
}

/// `E0252`: the `@frame` function `name`, which allocates, itself or
/// `through` a function it calls.
#[must_use]
pub fn refused(span: Span, name: &str, through: Option<&str>) -> Diagnostic {
    Diagnostic {
        code: codes::FRAME_ALLOCATES,
        message: match through {
            Some(g) => Message::new("gen-frame-allocates-through")
                .text("name", name)
                .text("through", g),
            None => Message::new("gen-frame-allocates").text("name", name),
        },
        labels: vec![Label {
            span,
            message: Message::new("gen-frame-allocates-label"),
            primary: true,
        }],
        cause: Message::new("gen-frame-allocates-why"),
        fix: Fix {
            message: Message::new("gen-frame-allocates-fix"),
            edits: Vec::new(),
        },
    }
}
