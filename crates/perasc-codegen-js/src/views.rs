//! Bytes a program only reads (decision 0087): `text.toUtf8()` is then the
//! encoder's own `Uint8Array`, with no copy into an array that could grow.

use perasc_check::ty::Ty;
use perasc_syntax::ast::{ExprId, ExprKind, Local};

use crate::Module;

impl Module<'_> {
    /// Marks `id` when it is `text.toUtf8()`: what holds it only reads it.
    /// Gives the call marked.
    pub(crate) fn view(&mut self, id: ExprId) -> Option<ExprId> {
        match &self.ast.expr(id).kind {
            ExprKind::Paren(inner) => self.view(*inner),
            ExprKind::Call { callee, .. } => {
                if let ExprKind::Field { base, name } = &self.ast.expr(*callee).kind
                    && self.ast.name(name.symbol) == "toUtf8"
                    && self.ty(*base) == Ty::String
                {
                    self.views.insert(id);
                    return Some(id);
                }
                None
            }
            _ => None,
        }
    }

    /// `const bytes = text.toUtf8();` whose every use reads: its length, an
    /// element, a `for … of`, `includes`, `indexOf` or `toText`. A `const`
    /// cannot change; what else could hold the array, a `return`, an
    /// argument, a field, another name, is a use left out here.
    pub(crate) fn view_local(&mut self, local: &Local) {
        let Some(init) = local.init.filter(|_| !local.mutable) else {
            return;
        };
        let at = (local.name.span.start, local.name.span.end);
        let Some(&binding) = self.declared.get(&at) else {
            return;
        };
        let Some(call) = self.view(init) else {
            return;
        };
        let mut uses = self.analysis.names.iter().filter(|&(_, &b)| b == binding);
        if !uses.all(|(&id, _)| self.analysis.walked.contains(&id) || self.reads(id)) {
            self.views.remove(&call);
        }
    }

    /// Whether some expression reads the array `id` names and lets it go.
    fn reads(&self, id: ExprId) -> bool {
        self.ast.exprs.iter().any(|e| match &e.kind {
            ExprKind::Index { base, .. } => *base == id,
            ExprKind::Field { base, name } => {
                *base == id
                    && matches!(
                        self.ast.name(name.symbol),
                        "length" | "includes" | "indexOf" | "toText"
                    )
            }
            _ => false,
        })
    }
}
