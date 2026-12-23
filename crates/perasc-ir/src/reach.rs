//! What no call can reach is not shipped (finding F391): a function no
//! exported one leads to, a helper of an imported file above all, keeps its
//! number and loses its body, and a text only such functions use its bytes.
//! The checker has read them all before: an error in one is still an error.

use crate::{BufOp, EnvOp, ExprKind, Module, START, Stmt, Ty, each_expr, each_stmt};

/// Empties every function that neither JavaScript, the start of the module
/// nor another function reached can call. A module without an export, which
/// nothing calls yet, is left as it is.
pub fn drop_unreached(module: &mut Module) {
    let root = |i: &usize| {
        let f = module.functions.get(*i);
        f.is_some_and(|f| f.exported || f.name == START)
    };
    let mut next: Vec<usize> = (0..module.functions.len()).filter(root).collect();
    if next.is_empty() {
        return;
    }
    let mut functions = vec![false; module.functions.len()];
    let mut texts = vec![false; module.data.len()];
    while let Some(i) = next.pop() {
        let (Some(function), Some(seen)) = (module.functions.get(i), functions.get_mut(i)) else {
            continue;
        };
        if std::mem::replace(seen, true) {
            continue;
        }
        let mut reach = |id: u32| next.extend(usize::try_from(id));
        each_expr(&function.body, &mut |e| match &e.kind {
            ExprKind::Call(id, _) | ExprKind::Env(EnvOp::Static(id, _) | EnvOp::New(id, _), _) => {
                reach(id.0);
            }
            ExprKind::Buf(BufOp::Literal(text) | BufOp::Static(text, _), _) => {
                let used = usize::try_from(*text).ok().and_then(|t| texts.get_mut(t));
                if let Some(used) = used {
                    *used = true;
                }
            }
            _ => {}
        });
        each_stmt(&function.body, &mut |s| {
            if let Stmt::CallMany { callee, .. } = s {
                reach(callee.0);
            }
        });
    }
    for (function, _) in module.functions.iter_mut().zip(functions).filter(|f| !f.1) {
        function.job = false;
        function.param_count = 0;
        function.locals.clear();
        function.ret = Ty::Void;
        function.more.clear();
        function.body.clear();
    }
    for (text, _) in module.data.iter_mut().zip(texts).filter(|t| !t.1) {
        text.clear();
    }
}
