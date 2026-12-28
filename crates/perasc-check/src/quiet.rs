//! The steps of a chain that one loop can run (decision 0094).
//!
//! `xs.map(f).filter(g).reduce(h, 0)` runs `f` on every element, then `g` on
//! every one, then `h`. One loop runs `f`, `g` and `h` on the first element,
//! then on the second. Nothing can tell the two apart when `f` and `g` are
//! _quiet_, they change nothing, cannot stop the program and always end, and
//! when what runs between two elements, `h` or a loop's body, is _seen
//! whole_: it calls nothing unknown and changes nothing the chain reads.

use perasc_diag::Span;
use perasc_syntax::ast::{
    AssignOp, Ast, BinaryOp, Block, Convention, ExprId, ExprKind, FnDecl, ItemKind, LambdaBody,
    Stmt, StmtKind, UnaryOp,
};

use crate::ty::Ty;
use crate::{Analysis, NameKind};

/// What a step of a chain does.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Does {
    /// `map(f)`
    Map,
    /// `filter(f)`
    Filter,
    /// `keys()`
    Keys,
    /// `values()`
    Values,
    /// `entries()`
    Entries,
}

impl Does {
    /// Whether it walks what it is called on, and calls no function.
    #[must_use]
    pub const fn walks(self) -> bool {
        !matches!(self, Self::Map | Self::Filter)
    }
}

/// A step of a chain.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Step {
    /// Its call.
    pub call: ExprId,
    /// What it does.
    pub does: Does,
    /// What it is called on.
    pub on: ExprId,
    /// Its function; itself when it takes none.
    pub f: ExprId,
}

/// What a step may do and still be one with the others.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Fusion {
    /// Nothing is one loop: an array at each step (c0).
    None,
    /// A step that calls no function of the program (c1).
    Alone,
    /// One that calls quiet functions of the program too (c2).
    Calls,
    /// Any step: the ceiling, which changes what a program does (c3).
    Any,
}

impl Fusion {
    /// The option the prototype is built under.
    #[must_use]
    pub fn chosen() -> Self {
        match std::env::var("PERAS_PROTO_CHAIN").as_deref() {
            Ok("c1") => Self::Alone,
            Ok("c2") => Self::Calls,
            Ok("c3") => Self::Any,
            _ => Self::None,
        }
    }
}

/// What reading a step needs: the module, and whether an integer that
/// overflows stops the program, as in a debug build.
#[derive(Clone, Copy)]
struct Reader<'a> {
    ast: &'a Ast,
    analysis: &'a Analysis,
    checked: bool,
    fusion: Fusion,
}

/// A function called at most this deep from a step is read: deeper, and a
/// function that calls itself, are not quiet.
const DEPTH: usize = 4;

impl Analysis {
    /// The value the chain `id` starts from, and its steps, in order, that one
    /// loop can run with what runs between two elements, `last`, a function or
    /// a loop's body; `first`, read once, before them all; `id` itself and no
    /// step when there is none.
    #[must_use]
    pub fn chain(
        &self,
        ast: &Ast,
        id: ExprId,
        (last, first): (Option<Span>, Option<ExprId>),
        (checked, fusion): (bool, Fusion),
    ) -> (ExprId, Vec<Step>) {
        let reader = Reader {
            ast,
            analysis: self,
            checked,
            fusion,
        };
        let any = fusion == Fusion::Any;
        let mut steps = Vec::new();
        let mut at = id;
        while let Some(step) = self.step(ast, at) {
            let quiet = any || (fusion != Fusion::None && reader.function(step.f, 0));
            if !(quiet || step.does.walks()) {
                break;
            }
            at = step.on;
            steps.push(step);
        }
        let walks = steps.iter().all(|step| step.does.walks());
        let fine = any || walks || {
            let read = reader.read_in(ast.expr(id).span);
            last.is_none_or(|last| reader.whole(last, &read))
                && first.is_none_or(|first| {
                    // Read before the source here, after it in the program.
                    reader.quiet(first, 0)
                        && (reader.written(first) || reader.quiet(at, 0))
                        && !reader.gives(ast.expr(first).span, &read)
                })
        };
        if steps.is_empty() || !fine {
            return (id, Vec::new());
        }
        steps.reverse();
        (at, steps)
    }

    /// `id` as a step: a `map` or a `filter` of an array by a function one
    /// loop can hold, an arrow that gives a value or a function by its name;
    /// or a walk of an array, a map or a set.
    #[must_use]
    pub fn step(&self, ast: &Ast, id: ExprId) -> Option<Step> {
        let ExprKind::Call { callee, args, .. } = &ast.expr(id).kind else {
            return match ast.expr(id).kind {
                ExprKind::Paren(inner) => self.step(ast, inner),
                _ => None,
            };
        };
        let ExprKind::Field { base, name } = &ast.expr(*callee).kind else {
            return None;
        };
        let does = match (ast.name(name.symbol), args.len()) {
            ("map", 1) => Does::Map,
            ("filter", 1) => Does::Filter,
            ("keys", 0) => Does::Keys,
            ("values", 0) => Does::Values,
            ("entries", 0) => Does::Entries,
            _ => return None,
        };
        let f = args.first().copied().unwrap_or(id);
        let held = match &ast.expr(f).kind {
            ExprKind::Lambda { body, .. } => matches!(body, LambdaBody::Expr(_)),
            kind => does.walks() || matches!(kind, ExprKind::Name(_)),
        };
        let walked = match self.types.get(base) {
            Some(Ty::Array(_)) => true,
            Some(Ty::Map(..) | Ty::Set(_)) => does.walks(),
            _ => false,
        };
        (held && walked).then_some(Step {
            call: id,
            does,
            on: *base,
            f,
        })
    }
}

fn within(inner: Span, outer: Span) -> bool {
    outer.start <= inner.start && inner.end <= outer.end
}

impl Reader<'_> {
    fn ty(&self, id: ExprId) -> Option<&Ty> {
        self.analysis.types.get(&id)
    }

    /// The variables read in `chain`.
    fn read_in(&self, chain: Span) -> Vec<usize> {
        let names = &self.analysis.names;
        let within = |id: &ExprId| within(self.ast.expr(*id).span, chain);
        let ids = self.ast.ids().filter(within);
        ids.filter_map(|id| names.get(&id).copied()).collect()
    }

    /// Whether the code in `last` changes one of the variables `read`, or
    /// gives it away.
    fn gives(&self, last: Span, read: &[usize]) -> bool {
        let known = self.analysis;
        let mut changes = known.mutations.iter();
        changes.any(|(b, at)| within(*at, last) && read.contains(b))
            || known.moves.iter().any(|id| {
                within(self.ast.expr(*id).span, last)
                    && known.names.get(id).is_some_and(|b| read.contains(b))
            })
    }

    /// Whether the code in `last` is seen whole: it waits for nothing, calls
    /// nothing whose code is unknown, a function value or JavaScript's, and
    /// changes nor gives away a variable the chain reads.
    fn whole(&self, last: Span, read: &[usize]) -> bool {
        !self.gives(last, read)
            && self.ast.ids().all(|id| {
                let expr = self.ast.expr(id);
                !within(expr.span, last) || self.seen(id, &expr.kind)
            })
    }

    fn seen(&self, id: ExprId, kind: &ExprKind) -> bool {
        let ty = self.ty(id);
        if matches!(ty, Some(Ty::Host(_) | Ty::Opaque(..) | Ty::Promise(_))) {
            return false;
        }
        match kind {
            ExprKind::Unary { op, .. } => *op != UnaryOp::Await,
            ExprKind::Name(_) if matches!(self.kind_of(id), Some(NameKind::Fn(_))) => {
                self.callee(id, 0)
            }
            ExprKind::Name(_) => !matches!(ty, Some(Ty::Callback(..))),
            ExprKind::Call { .. } => !self.analysis.method_calls.contains_key(&id),
            _ => true,
        }
    }

    /// Whether a value is written in the program, and reads nothing.
    fn written(&self, id: ExprId) -> bool {
        match &self.ast.expr(id).kind {
            ExprKind::Int(_) | ExprKind::Float(_) | ExprKind::String(_) | ExprKind::Bool(_) => true,
            ExprKind::Array(items) => items.is_empty(),
            ExprKind::Unary { operand, .. } => self.written(*operand),
            _ => false,
        }
    }

    /// Whether the function given to a step is quiet.
    fn function(&self, f: ExprId, depth: usize) -> bool {
        match &self.ast.expr(f).kind {
            ExprKind::Lambda {
                body: LambdaBody::Expr(body),
                ..
            } => self.quiet(*body, depth),
            ExprKind::Name(_) => self.callee(f, depth),
            _ => false,
        }
    }

    fn all(&self, ids: &[ExprId], depth: usize) -> bool {
        ids.iter().all(|&id| self.quiet(id, depth))
    }

    /// Whether an integer, or a type parameter that may be one.
    fn whole_number(&self, id: ExprId) -> bool {
        matches!(self.ty(id), Some(Ty::Int(_) | Ty::IntLit | Ty::Param(..)))
    }

    /// Whether an integer computed here could stop the program.
    fn stops(&self, id: ExprId) -> bool {
        self.checked && self.whole_number(id)
    }

    fn quiet(&self, id: ExprId, depth: usize) -> bool {
        match &self.ast.expr(id).kind {
            ExprKind::Int(_) | ExprKind::Float(_) | ExprKind::String(_) | ExprKind::Bool(_) => true,
            ExprKind::Name(_) => self.still(id),
            ExprKind::Array(items) | ExprKind::Tuple(items) => self.all(items, depth),
            ExprKind::Template { exprs, .. } => self.all(exprs, depth),
            ExprKind::Paren(inner) | ExprKind::Lent(inner) => self.quiet(*inner, depth),
            ExprKind::Unary { op, operand } => {
                *op != UnaryOp::Await
                    && !(*op == UnaryOp::Neg && self.stops(*operand))
                    && self.quiet(*operand, depth)
            }
            ExprKind::Binary { op, lhs, rhs } => {
                let whole = self.whole_number(*lhs);
                let fine = match op {
                    BinaryOp::Add | BinaryOp::Sub | BinaryOp::Mul => !self.stops(*lhs),
                    // By a number written in the program, other than zero.
                    BinaryOp::Div | BinaryOp::Rem => {
                        !whole || matches!(self.ast.expr(*rhs).kind, ExprKind::Int(n) if n != 0)
                    }
                    _ => true,
                };
                fine && self.quiet(*lhs, depth) && self.quiet(*rhs, depth)
            }
            ExprKind::Field { base, .. } => {
                self.analysis.constants.contains_key(&id)
                    || (self.plain(*base) && self.quiet(*base, depth))
            }
            ExprKind::Call { callee, args, .. } => {
                self.call(id, *callee, args, depth)
                    && args.iter().all(|&a| match self.ast.expr(a).kind {
                        ExprKind::Lambda { .. } => self.function(a, depth),
                        _ => self.quiet(a, depth),
                    })
            }
            ExprKind::Lambda { .. }
            | ExprKind::Index { .. }
            | ExprKind::Try(_)
            | ExprKind::Match { .. }
            | ExprKind::Error => false,
            ExprKind::Made(block, value) => {
                let names = block.stmts.iter().all(|stmt| match &stmt.kind {
                    StmtKind::Local(local) => local.init.is_none_or(|i| self.quiet(i, depth)),
                    _ => false,
                });
                names && self.quiet(*value, depth)
            }
        }
    }

    /// Whether a name read gives the same value from one turn to the next: a
    /// local, or a variable of the module that nothing changes.
    fn still(&self, id: ExprId) -> bool {
        let Some(binding) = self.analysis.names.get(&id) else {
            return self.analysis.constants.contains_key(&id);
        };
        match self.analysis.bindings.get(*binding).map(|b| b.kind) {
            Some(NameKind::Local | NameKind::None) => true,
            Some(NameKind::Global) => !self.analysis.mutations.iter().any(|(b, _)| b == binding),
            _ => false,
        }
    }

    /// Whether a value's fields are data, read with nothing run: not an
    /// object of the browser nor a value of JavaScript.
    fn plain(&self, id: ExprId) -> bool {
        matches!(
            self.ty(id),
            Some(Ty::Struct(..) | Ty::Array(_) | Ty::String | Ty::Map(..) | Ty::Set(_))
        )
    }

    /// Whether what a call reaches is quiet; its arguments are read apart.
    fn call(&self, id: ExprId, callee: ExprId, args: &[ExprId], depth: usize) -> bool {
        let known = self.analysis;
        if known.math_calls.contains(&id) {
            return true;
        }
        if known.json_calls.contains_key(&id) || known.time_calls.contains_key(&id) {
            return false;
        }
        match &self.ast.expr(callee).kind {
            ExprKind::Name(_) => match self.kind_of(callee) {
                Some(NameKind::Struct(_) | NameKind::Some | NameKind::Ok | NameKind::Err) => true,
                Some(NameKind::Fn(_)) => self.callee(callee, depth),
                _ => false,
            },
            ExprKind::Field { base, name } => {
                if known.method_calls.contains_key(&id) {
                    return false;
                }
                // `Shape.Circle(r)`: a value made.
                if matches!(self.kind_of(*base), Some(NameKind::Enum(_))) {
                    return true;
                }
                let name = self.ast.name(name.symbol);
                self.ty(*base).is_some_and(|ty| self.method(ty, name, args))
                    && self.quiet(*base, depth)
            }
            _ => false,
        }
    }

    fn kind_of(&self, id: ExprId) -> Option<NameKind> {
        let binding = self.analysis.names.get(&id)?;
        self.analysis.bindings.get(*binding).map(|b| b.kind)
    }

    /// Whether a method of the language changes nothing and never stops.
    fn method(&self, ty: &Ty, name: &str, args: &[ExprId]) -> bool {
        // A count written in the program, no more than any engine takes.
        let small = || {
            matches!(args.first().map(|&a| &self.ast.expr(a).kind),
                Some(ExprKind::Int(n)) if *n <= 100)
        };
        match ty {
            Ty::Int(_) | Ty::IntLit => match name {
                "toFixed" => small(),
                "abs" => !self.checked,
                _ => true,
            },
            Ty::Float(_) | Ty::FloatLit => name != "toFixed" || small(),
            Ty::String => match name {
                "repeat" | "padStart" => small(),
                _ => true,
            },
            Ty::Array(_) => matches!(
                name,
                "includes"
                    | "indexOf"
                    | "slice"
                    | "concat"
                    | "copy"
                    | "join"
                    | "map"
                    | "filter"
                    | "reduce"
                    | "some"
                    | "every"
                    | "find"
                    | "findIndex"
                    | "keys"
                    | "values"
                    | "entries"
            ),
            Ty::Map(..) | Ty::Set(_) => {
                matches!(name, "has" | "get" | "copy" | "keys" | "values" | "entries")
            }
            Ty::Bool | Ty::Option(_) | Ty::Result(..) => true,
            Ty::Struct(..) => name == "copy",
            _ => false,
        }
    }

    /// Whether a function of the program, by its name, is quiet: its body
    /// changes nothing but its own variables, and always ends (c2).
    fn callee(&self, name: ExprId, depth: usize) -> bool {
        if self.fusion != Fusion::Calls || depth >= DEPTH {
            return false;
        }
        let bound = self
            .analysis
            .names
            .get(&name)
            .and_then(|b| self.analysis.bindings.get(*b));
        let Some(decl) = bound
            .filter(|b| matches!(b.kind, NameKind::Fn(_)))
            .and_then(|b| b.span)
            .and_then(|at| {
                self.ast.items.iter().find_map(|item| match &item.kind {
                    ItemKind::Fn(decl) if decl.name.span == at => Some(decl),
                    _ => None,
                })
            })
        else {
            return false;
        };
        !decl.is_async
            && decl
                .params
                .iter()
                .all(|p| p.convention != Convention::Inout)
            && self.block(&decl.body, decl, depth + 1)
    }

    fn block(&self, block: &Block, of: &FnDecl, depth: usize) -> bool {
        block.stmts.iter().all(|s| self.stmt(s, of, depth))
    }

    fn stmt(&self, stmt: &Stmt, of: &FnDecl, depth: usize) -> bool {
        match &stmt.kind {
            StmtKind::Local(local) => local.init.is_none_or(|init| self.quiet(init, depth)),
            StmtKind::Return(value) => value.is_none_or(|value| self.quiet(value, depth)),
            StmtKind::Assign { target, value, op } => {
                self.own(*target, of)
                    && (matches!(op, AssignOp::Assign) || !self.stops(*target))
                    && !matches!(op, AssignOp::Div | AssignOp::Rem)
                    && self.quiet(*value, depth)
            }
            StmtKind::Step { target, .. } => self.own(*target, of) && !self.stops(*target),
            StmtKind::Block(block) => self.block(block, of, depth),
            StmtKind::If {
                cond,
                then,
                otherwise,
            } => {
                self.quiet(*cond, depth)
                    && self.stmt(then, of, depth)
                    && otherwise.as_ref().is_none_or(|o| self.stmt(o, of, depth))
            }
            StmtKind::ForOf {
                parallel: false,
                iterable,
                body,
                ..
            } => self.quiet(*iterable, depth) && self.stmt(body, of, depth),
            StmtKind::Break | StmtKind::Continue => true,
            _ => false,
        }
    }

    /// Whether `target` is a variable the function `of` declares.
    fn own(&self, target: ExprId, of: &FnDecl) -> bool {
        matches!(self.ast.expr(target).kind, ExprKind::Name(_))
            && self
                .analysis
                .names
                .get(&target)
                .and_then(|b| self.analysis.bindings.get(*b))
                .is_some_and(|b| {
                    b.kind == NameKind::Local
                        && b.span.is_some_and(|at| {
                            of.body.span.start <= at.start && at.end <= of.body.span.end
                        })
                })
    }
}
