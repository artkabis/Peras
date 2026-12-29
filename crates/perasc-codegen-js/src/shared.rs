//! Shared values in a managed module (decisions 0033 and 0095): `Rc<T>` read
//! only and copied on write, as an owned module's are (decision 0032). The
//! value itself is what its holders share, and what a page sees. Where the
//! module writes through one, it is counted, by a private field put on it when
//! a second holder takes it; a write through a holder of a value others hold
//! gives that holder a copy. Nothing is ever taken off a count but by a write,
//! so a count can only be too high: a copy may be made that was not needed,
//! never one that was missed.

use perasc_check::ty::Ty;
use perasc_syntax::ast::ExprId;

use crate::Module;

impl Module<'_> {
    /// The type of a place read through: of a shared value, what it holds.
    pub(crate) fn held(&self, id: ExprId) -> Ty {
        match self.ty(id) {
            Ty::Rc(held) => *held,
            ty => ty,
        }
    }

    /// Before a write through the shared value `id` names: its holder's own,
    /// put back where it is held.
    pub(crate) fn own(&mut self, id: ExprId) {
        let Ty::Rc(held) = self.ty(id) else {
            return;
        };
        if self.copied_shared {
            return;
        }
        let place = self.place(id);
        let current = self.read(&place);
        let copy = if self.is_tuple(&held) {
            self.copied(&held, "x", 0)
        } else {
            // Field by field: V8 writes a number of an object made so in a
            // loop six times faster than one of a literal's.
            let mut copies = String::from("{ const c = {}; ");
            for (name, copy) in self.fields_copied(&held, "x", 0) {
                copies.extend(["c.", &name, " = ", &copy, "; "]);
            }
            copies + "return c; }"
        };
        let own = self.helper("$own");
        let write = self.write(&place, &format!("{own}({current}, (x) => {copy})"));
        self.line(format!("{write};"));
    }
}
