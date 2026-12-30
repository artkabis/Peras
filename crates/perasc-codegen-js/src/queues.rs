//! A queue only its function sees (decision 0089, d2): an object whose
//! `shift` moves an index, where an engine moves every element of a long
//! array. It is read and written as the array is, by the same names.

use perasc_syntax::ast::{ExprKind, Local};

use crate::Module;

impl Module<'_> {
    /// Whether every use of `let queue = …;` is `push`, `shift` or `length`,
    /// one `shift` at least: nothing else sees the array.
    pub(crate) fn is_queue(&self, local: &Local) -> bool {
        let at = (local.name.span.start, local.name.span.end);
        let Some(binding) = self.declared.get(&at) else {
            return false;
        };
        // How many uses are left to know.
        let named = self.analysis.names.iter().filter(|(_, b)| *b == binding);
        let (mut left, mut shifts) = (named.count(), false);
        for e in &self.ast.exprs {
            if let ExprKind::Field { base, name } = &e.kind
                && self.analysis.names.get(base) == Some(binding)
            {
                let name = self.ast.name(name.symbol);
                shifts |= name == "shift";
                left -= usize::from(matches!(name, "shift" | "push" | "length"));
            }
        }
        shifts && left == 0
    }
}
