//! A chain of `map` and `filter` as the loop one would write (decision 0094).
//!
//! `xs.map((x) => x * 2.0).filter((y) => y > 1.0).reduce((a, z) => a + z, 0.0)`
//! becomes, before either backend sees it:
//!
//! ```text
//! let $1 = 0.0;
//! for (const x of xs) {
//!   const y = x * 2.0;
//!   if (!(y > 1.0)) { continue; }
//!   $1 = $1 + y;
//! }
//! ```
//!
//! The loop is built in its last form, step after step, each step written once
//! and giving its value to the next at most once: nothing has to be found and
//! rewritten afterwards (Kiselyov, Kobayashi and Palladinos, 2024). Which
//! steps one loop can run is [`crate::quiet`]'s to say. `m.keys()`,
//! `m.values()` and `m.entries()` are steps too, whose loop is over `m`.
//!
//! A value is the variable the program names first; another name of it stands
//! for that variable, and a value nothing names is read where it is computed.

use perasc_diag::Span;
use perasc_syntax::ast::{
    ArmBody, AssignOp, Ast, BinaryOp, Block, ExprId, ExprKind, Ident, ItemKind, LambdaBody, Local,
    Pattern, PatternKind, StepOp, Stmt, StmtKind, Symbol, UnaryOp,
};

use crate::quiet::{Does, Step};
use crate::ty::{IntTy, StructId, Ty};
use crate::{Analysis, Bound, NameKind};

const I32: Ty = Ty::Int(IntTy::I32);

/// Rewrites every chain of a module.
pub fn unroll(ast: &mut Ast, analysis: &mut Analysis, managed: bool) {
    Chains {
        ast,
        analysis,
        managed,
        at: Span::new(0, 0),
    }
    .module();
}

/// Where `stmt` first assigns what `is` tells: after the assignment, or from
/// the start of a loop it is in.
fn replaces(stmt: &Stmt, is: &dyn Fn(ExprId) -> bool) -> Option<u32> {
    match &stmt.kind {
        StmtKind::Assign { target, .. } => is(*target).then_some(stmt.span.end),
        StmtKind::Block(block) => block.stmts.iter().find_map(|s| replaces(s, is)),
        StmtKind::If {
            then, otherwise, ..
        } => {
            let first = replaces(then, is);
            first.or_else(|| otherwise.as_ref().and_then(|o| replaces(o, is)))
        }
        StmtKind::While { body, .. }
        | StmtKind::For { body, .. }
        | StmtKind::ForOf { body, .. } => replaces(body, is).map(|_| stmt.span.start),
        _ => None,
    }
}

/// Whether a value is a number or a boolean, always held by its name.
const fn plain(ty: &Ty) -> bool {
    matches!(ty, Ty::Int(_) | Ty::Float(_) | Ty::Bool)
}

/// A variable of the loop: its name, and its index in the bindings.
#[derive(Clone, Copy)]
struct Var(Ident, usize);

/// An element on its way through a chain.
#[derive(Clone, Copy)]
enum Value {
    /// What the loop gives, or a `map`, not named yet.
    Element,
    Body(ExprId),
    /// In a variable, and whether a step made it, rather than lent it.
    Held(Var, bool),
    /// A place, and the copy of it a step writes, `x.name.copy()`.
    Place(ExprId, Option<ExprId>),
    /// What `entries()` gives of an array: where, and what; the pair's type
    /// is that of the call.
    Pair(Var, Var, ExprId),
}

/// What ends a chain, but the array it makes.
#[derive(Clone, Copy, PartialEq, Eq)]
enum End {
    Array,
    Reduce,
    Join,
    Length,
    Find,
    FindIndex,
    Some,
    Every,
}

/// The loop being written: what comes before it, its variable, and its turn.
struct Turn {
    before: Vec<Stmt>,
    stmts: Vec<Stmt>,
    element: Ty,
    first: Option<Var>,
    /// The place of the element among those that come here, once asked.
    place: Option<Var>,
    /// Whether the loop counts it itself: no element left out yet, of an
    /// array walked where it is; then the name it gives it.
    counts: bool,
    counted: Option<Var>,
}

struct Chains<'a> {
    ast: &'a mut Ast,
    analysis: &'a mut Analysis,
    /// In a managed module, a value moves by being read.
    managed: bool,
    /// Where the chain being written is.
    at: Span,
}

impl Chains<'_> {
    fn module(&mut self) {
        self.ast.interner.intern("[]");
        // The loops over a chain first: its steps run in the loop itself.
        let mut items = std::mem::take(&mut self.ast.items);
        for item in &mut items {
            match &mut item.kind {
                ItemKind::Fn(decl) => self.block(&mut decl.body),
                ItemKind::Impl(decl) => {
                    for method in &mut decl.methods {
                        self.block(&mut method.body);
                    }
                }
                _ => {}
            }
        }
        self.ast.items = items;
        for id in self.ast.ids() {
            let blocks = matches!(
                &self.ast.expr(id).kind,
                ExprKind::Lambda {
                    body: LambdaBody::Block(_),
                    ..
                } | ExprKind::Match { .. }
            );
            if !blocks {
                continue;
            }
            let mut kind = self.ast.take(id);
            match &mut kind {
                ExprKind::Lambda {
                    body: LambdaBody::Block(block),
                    ..
                } => self.block(block),
                ExprKind::Match { scrutinee, arms } => {
                    let place = self.path(*scrutinee).filter(|_| !self.managed);
                    for arm in arms {
                        if let ArmBody::Block(block) = &mut arm.body {
                            self.block(block);
                            if let Some(place) = &place {
                                self.keeps(place, &arm.pattern, block);
                            }
                        }
                    }
                }
                _ => {}
            }
            self.ast.set(id, kind);
        }
        // An expression comes after its parts: from the last back, a chain is
        // met whole, before the steps it takes.
        for id in self.ast.ids().rev() {
            self.expression(id);
        }
    }

    fn block(&mut self, block: &mut Block) {
        for stmt in &mut block.stmts {
            self.stmt(stmt);
        }
    }

    #[inline(never)]
    fn stmt(&mut self, stmt: &mut Stmt) {
        match &mut stmt.kind {
            StmtKind::Block(block) => self.block(block),
            StmtKind::If {
                then, otherwise, ..
            } => {
                self.stmt(then);
                if let Some(otherwise) = otherwise {
                    self.stmt(otherwise);
                }
            }
            StmtKind::While { body, .. } | StmtKind::For { body, .. } => self.stmt(body),
            StmtKind::ForOf {
                parallel: false,
                mutable: false,
                name,
                iterable,
                body,
                ..
            } => {
                self.stmt(body);
                let (source, steps) = self.chain(*iterable, Some(body.span), None);
                let kept = !self.managed && self.outlives(source, name.span, body);
                if !kept && matches!(&steps[..], [] | [_] if steps.iter().all(|s| self.own_walk(s)))
                {
                    return;
                }
                self.at = stmt.span;
                let (source, steps) = self.over(source, &steps);
                let mut turn = self.turn(source);
                let mut value = Value::Element;
                if kept {
                    let first = self.lent(&mut value, &mut turn);
                    value = Value::Body(self.own(first));
                }
                for step in steps {
                    self.step(step, &mut value, &mut turn);
                }
                self.named(*name, &mut value, &mut turn);
                let given = self.write(StmtKind::Continue);
                turn.stmts.push(std::mem::replace(&mut **body, given));
                *stmt = self.looped(source, turn);
            }
            _ => {}
        }
    }

    // --- The names that keep what they were given ---------------------------

    /// Whether the element a loop over `source` gives is read, by the name at
    /// `name` or those of a pair, once `body` may have replaced it, `xs[0] =
    /// "b"`: an owned module reads it where it is, and the name keeps the
    /// value it was given, as in JavaScript (finding F409). One that holds a
    /// shared value or a function is copied freely: it keeps what a change of
    /// the element's own fields would show too (finding F419).
    fn outlives(&self, source: ExprId, name: Span, body: &Stmt) -> bool {
        let Ty::Array(element) = self.ty(source) else {
            return false;
        };
        let Some((root, mut place)) = self.path(source).filter(|_| !plain(&element)) else {
            return false;
        };
        let mut counted = |t: &Ty| matches!(t, Ty::Rc(_) | Ty::Callback(..)).then_some(true);
        if !self.analysis.is_moved(&element) && self.analysis.holds(&element, &mut counted) {
            let all = body.span;
            let mut changes = self.analysis.mutations.iter();
            return changes.any(|&(b, s)| b == root && s.start >= all.start && s.end <= all.end);
        }
        // An element of this very array: neither one of another field, nor a
        // field of the element, which the name shares.
        place.extend(self.ast.interner_symbol("[]"));
        let element = |target: ExprId| {
            matches!(self.ast.expr(target).kind, ExprKind::Index { .. })
                && self
                    .path(target)
                    .is_some_and(|(r, path)| r == root && place.starts_with(&path))
        };
        let mut names = vec![name];
        if let StmtKind::Block(block) = &body.kind {
            names.extend(block.stmts.iter().map_while(|stmt| match &stmt.kind {
                StmtKind::Local(local) => local.init.and_then(|init| {
                    let lent = matches!(self.ast.expr(init).kind, ExprKind::Lent(_));
                    lent.then_some(local.name.span)
                }),
                _ => None,
            }));
        }
        replaces(body, &element)
            .is_some_and(|after| names.iter().any(|n| self.read_after(*n, after, body.span)))
    }

    /// The same for the names an arm gives, once it replaces what the `match`
    /// is on, `o = None;`: each takes a copy at its start (finding F410).
    fn keeps(&mut self, place: &(usize, Vec<Symbol>), pattern: &Pattern, block: &mut Block) {
        match &pattern.kind {
            PatternKind::Name(name) => {
                let whole = |target: ExprId| {
                    let target = self.path(target);
                    target.is_some_and(|(r, p)| r == place.0 && place.1.starts_with(&p))
                };
                let mut stmts = block.stmts.iter();
                let Some(after) = stmts.find_map(|s| replaces(s, &whole)) else {
                    return;
                };
                let mut known = self.analysis.bindings.iter();
                let Some(binding) = known.position(|b| b.span == Some(name.span)) else {
                    return;
                };
                if !plain(&self.analysis.bindings[binding].ty)
                    && self.read_after(name.span, after, block.span)
                {
                    self.at = block.span;
                    let given = self.read(Var(*name, binding));
                    let copy = self.own(given);
                    block.stmts.insert(0, self.declares(false, *name, copy));
                }
            }
            PatternKind::Variant { fields, .. } => {
                for field in fields {
                    self.keeps(place, field, block);
                }
            }
            _ => {}
        }
    }

    /// Whether the name declared at `name` is read from `after` on, in `all`.
    fn read_after(&self, name: Span, after: u32, all: Span) -> bool {
        self.analysis.names.iter().any(|(id, binding)| {
            let at = self.ast.expr(*id).span;
            at.start >= after
                && at.end <= all.end
                && self.analysis.bindings[*binding].span == Some(name)
        })
    }

    /// The variable a place starts from, and the fields on the way, an
    /// element's as one no program can write.
    fn path(&self, id: ExprId) -> Option<(usize, Vec<Symbol>)> {
        let (base, step) = match &self.ast.expr(id).kind {
            ExprKind::Name(_) => {
                let root = *self.analysis.names.get(&id)?;
                return Some((root, Vec::new()));
            }
            ExprKind::Paren(base) => return self.path(*base),
            ExprKind::Field { base, name } => (*base, Some(name.symbol)),
            ExprKind::Index { base, .. } => (*base, self.ast.interner_symbol("[]")),
            _ => return None,
        };
        let (root, mut path) = self.path(base)?;
        path.extend(step);
        Some((root, path))
    }

    fn chain(&self, id: ExprId, last: Option<Span>, first: Option<ExprId>) -> (ExprId, Vec<Step>) {
        self.analysis.chain(self.ast, id, (last, first))
    }

    /// Whether a step is a map's `keys()` or `values()` in a managed module,
    /// which walks them by JavaScript's own iterator: the map's would make
    /// each pair, three times as long.
    fn own_walk(&self, step: &Step) -> bool {
        self.managed
            && matches!(step.does, Does::Keys | Does::Values)
            && matches!(self.ty(step.on), Ty::Map(..))
    }

    /// What the loop is over, and the steps it takes.
    fn over<'s>(&mut self, source: ExprId, steps: &'s [Step]) -> (ExprId, &'s [Step]) {
        let Some(walk) = steps.first().filter(|step| self.own_walk(step)) else {
            return (source, steps);
        };
        // Its values one after the other, not an array of them.
        let given = match self.ty(walk.call) {
            Ty::Array(given) => Ty::Set(given),
            other => other,
        };
        let walked = self.ast.take(walk.call);
        (self.expr(walked, given), &steps[1..])
    }

    /// `xs.map(f).reduce(g, s)` and the others: the loop, then what it leaves.
    #[inline(never)]
    fn expression(&mut self, id: ExprId) {
        let last_step = self.analysis.step(self.ast, id);
        // Walked as it is.
        if last_step.is_some_and(|s| self.own_walk(&s)) && self.analysis.walked.contains(&id) {
            return;
        }
        let (callee, args, call) = match &self.ast.expr(id).kind {
            ExprKind::Call { callee, args, .. } => (*callee, args.clone(), true),
            _ => (id, Vec::new(), false),
        };
        let ExprKind::Field { base, name } = self.ast.expr(callee).kind else {
            return;
        };
        let end = match (self.ast.name(name.symbol), call) {
            _ if last_step.is_some() => End::Array,
            ("length", false) => End::Length,
            ("reduce", true) => End::Reduce,
            ("join", true) => End::Join,
            ("find", true) => End::Find,
            ("findIndex", true) => End::FindIndex,
            ("some", true) => End::Some,
            ("every", true) => End::Every,
            _ => return,
        };
        let arg = args.first().copied();
        let (f, first) = match end {
            End::Join => (None, arg),
            _ => (arg, args.get(1).copied()),
        };
        let last = f.map(|f| self.ast.expr(f).span);
        let (source, mut steps) = self.chain(base, last, first);
        let ty = self.ty(id);
        let walks = last_step.is_some_and(|s| s.does.walks());
        // `map` changes no length, and an owned module counts what a `filter`
        // alone keeps already (decision 0004).
        let alone = !self.managed
            && matches!(
                steps[..],
                [Step {
                    does: Does::Filter,
                    ..
                }]
            );
        let counted = end == End::Length && (alone || steps.iter().all(|s| s.does == Does::Map));
        if (steps.is_empty() && !walks) || counted {
            return;
        }
        steps.extend(last_step);
        self.at = self.ast.expr(id).span;
        let made = self.made(end, (id, ty), (f, first), (source, &steps));
        self.ast.set(id, made);
    }

    /// The loop, and the variable it leaves.
    fn made(
        &mut self,
        end: End,
        (id, ty): (ExprId, Ty),
        (f, first): (Option<ExprId>, Option<ExprId>),
        (source, steps): (ExprId, &[Step]),
    ) -> ExprKind {
        let (source, steps) = self.over(source, steps);
        let mut turn = self.turn(source);
        let mut value = Value::Element;
        for step in steps {
            self.step(step, &mut value, &mut turn);
        }
        let start = match end {
            End::Array => ExprKind::Array(Vec::new()),
            End::Length => ExprKind::Int(0),
            End::Some | End::Every => ExprKind::Bool(end == End::Every),
            End::FindIndex => {
                let operand = self.expr(ExprKind::Int(1), I32);
                let op = UnaryOp::Neg;
                ExprKind::Unary { op, operand }
            }
            End::Find => self.word("None"),
            End::Join => ExprKind::String(String::new()),
            End::Reduce => ExprKind::Paren(first.unwrap_or(id)),
        };
        let start = self.expr(start, ty.clone());
        self.meant(start, NameKind::None);
        let left = self.starts(start, &mut turn);
        match end {
            End::Length => self.counts(left, &mut turn),
            End::Array => {
                let taken = self.taken(value, &mut turn);
                let push = self.push(left, taken);
                turn.stmts.push(push);
            }
            End::Reduce => {
                let next = self.folded(f.unwrap_or(id), left, &mut value, &mut turn);
                let next = self.own(next);
                let next = self.assigns(left, AssignOp::Assign, next);
                turn.stmts.push(next);
            }
            End::Join => {
                self.apart_by(first.unwrap_or(id), left, &mut turn);
                let element = self.lent(&mut value, &mut turn);
                let element = self.assigns(left, AssignOp::Add, element);
                turn.stmts.push(element);
            }
            End::Find | End::FindIndex | End::Some | End::Every => {
                let place = (end == End::FindIndex).then(|| self.place(&mut turn));
                let test = self.given(f.unwrap_or(id), &mut value, &mut turn);
                self.passes(test, end != End::Every, &mut turn);
                let found = match (place, end) {
                    (Some(at), _) => self.read(at),
                    (_, End::Find) => {
                        let some = self.word("Some");
                        let callee = self.expr(some, Ty::Void);
                        self.meant(callee, NameKind::Some);
                        let args = vec![self.taken(value, &mut turn)];
                        self.calls(callee, args, ty)
                    }
                    _ => self.expr(ExprKind::Bool(end == End::Some), ty),
                };
                let found = self.assigns(left, AssignOp::Assign, found);
                let stop = self.write(StmtKind::Break);
                turn.stmts.extend([found, stop]);
            }
        }
        let span = self.at;
        let block = match self.looped(source, turn).kind {
            StmtKind::Block(block) => block,
            kind => Block {
                stmts: vec![Stmt { kind, span }],
                span,
            },
        };
        ExprKind::Made(Box::new(block), self.moved(left))
    }

    /// What `join` puts between two elements, `if (place > 0) { text +=
    /// separator; }`.
    fn apart_by(&mut self, separator: ExprId, text: Var, turn: &mut Turn) {
        if matches!(&self.ast.expr(separator).kind, ExprKind::String(s) if s.is_empty()) {
            return;
        }
        let separator = self.once(separator, turn);
        let place = self.place(turn);
        let (lhs, rhs) = (self.read(place), self.expr(ExprKind::Int(0), I32));
        let op = BinaryOp::Gt;
        let later = self.expr(ExprKind::Binary { op, lhs, rhs }, Ty::Bool);
        let apart = self.assigns(text, AssignOp::Add, separator);
        self.when(later, apart, turn);
    }

    // --- The loop -----------------------------------------------------------

    fn turn(&self, source: ExprId) -> Turn {
        let element = match self.ty(source) {
            Ty::Array(element) | Ty::Set(element) => *element,
            Ty::Map(key, value) => self.pair(&key, &value),
            other => other,
        };
        Turn {
            before: Vec::new(),
            stmts: Vec::new(),
            element,
            first: None,
            place: None,
            counts: matches!(self.ty(source), Ty::Array(_)) && self.is_place(source),
            counted: None,
        }
    }

    /// The type of a pair, which the checker made with the walk's.
    fn pair(&self, first: &Ty, second: &Ty) -> Ty {
        let mut known = self.analysis.structs.iter();
        let is = |fields: &[(String, Ty)]| matches!(fields, [(a, x), (b, y)] if a == "0" && b == "1" && x == first && y == second);
        let id = known.position(|(_, fields)| is(fields)).unwrap_or(0);
        let name = self.analysis.structs.get(id).map(|s| s.0.clone());
        Ty::Struct(StructId(id), name.unwrap_or_default())
    }

    /// One step: what it does to the value.
    fn step(&mut self, step: &Step, value: &mut Value, turn: &mut Turn) {
        // Taken: no longer a chain of its own.
        self.ast.take(step.call);
        let of_map = matches!(self.ty(step.on), Ty::Map(..));
        *value = match step.does {
            Does::Filter => {
                let test = self.given(step.f, value, turn);
                self.passes(test, true, turn);
                return;
            }
            Does::Map => {
                let body = self.given(step.f, value, turn);
                match self.copied(body) {
                    Some(place) => Value::Place(place, Some(body)),
                    None => Value::Body(body),
                }
            }
            Does::Keys | Does::Values if of_map => {
                let part = if step.does == Does::Keys { "0" } else { "1" };
                let given = match self.ty(step.call) {
                    Ty::Array(given) => *given,
                    other => other,
                };
                let base = self.lent(value, turn);
                let symbol = self.ast.interner.intern(part);
                let span = self.at;
                let name = Ident { symbol, span };
                Value::Place(self.expr(ExprKind::Field { base, name }, given), None)
            }
            Does::Keys if matches!(self.ty(step.on), Ty::Array(_)) => {
                Value::Held(self.place(turn), true)
            }
            Does::Entries if !of_map => {
                let place = self.place(turn);
                Value::Pair(place, self.hold(value, None, turn), step.call)
            }
            _ => return,
        };
    }

    /// The body of a function of the chain, its names given to the element and
    /// its place; a function by its name, called.
    fn given(&mut self, f: ExprId, value: &mut Value, turn: &mut Turn) -> ExprId {
        let Some((names, body)) = self.arrow(f) else {
            let ty = self.gives(f);
            let element = self.lent(value, turn);
            return self.calls(f, vec![element], ty);
        };
        if let Some(name) = names.get(1) {
            let place = self.place(turn);
            self.named(*name, &mut Value::Held(place, false), turn);
        }
        if let Some(name) = names.first() {
            self.named(*name, value, turn);
        }
        body
    }

    /// The body of the function of `reduce`.
    fn folded(&mut self, f: ExprId, sum: Var, value: &mut Value, turn: &mut Turn) -> ExprId {
        let Some((names, body)) = self.arrow(f) else {
            let ty = self.gives(f);
            let args = vec![self.read(sum), self.lent(value, turn)];
            return self.calls(f, args, ty);
        };
        if let [sum_name, name] = names[..] {
            self.named(sum_name, &mut Value::Held(sum, false), turn);
            self.named(name, value, turn);
        }
        body
    }

    /// An arrow's names and its value; nothing for a function by its name.
    fn arrow(&self, f: ExprId) -> Option<(Vec<Ident>, ExprId)> {
        match &self.ast.expr(f).kind {
            ExprKind::Lambda {
                params,
                body: LambdaBody::Expr(body),
                ..
            } => Some((params.iter().map(|(name, _)| *name).collect(), *body)),
            _ => None,
        }
    }

    /// What a function by its name gives.
    fn gives(&self, f: ExprId) -> Ty {
        match self.ty(f) {
            Ty::Callback(_, ret) => *ret,
            other => other,
        }
    }

    /// `if (!test) { continue; }`, or `if (test)` when `not` what passes.
    fn passes(&mut self, test: ExprId, what: bool, turn: &mut Turn) {
        let (op, operand) = (UnaryOp::Not, test);
        let cond = if what {
            self.expr(ExprKind::Unary { op, operand }, Ty::Bool)
        } else {
            test
        };
        let next = self.write(StmtKind::Continue);
        self.when(cond, next, turn);
        turn.place = None;
        turn.counts = false;
    }

    /// The place `x.name` of `x.name.copy()`.
    fn copied(&self, id: ExprId) -> Option<ExprId> {
        let ExprKind::Call { callee, args, .. } = &self.ast.expr(id).kind else {
            return None;
        };
        let ExprKind::Field { base, name } = &self.ast.expr(*callee).kind else {
            return None;
        };
        let copies = args.is_empty() && self.ast.name(name.symbol) == "copy";
        (copies && self.is_place(*base)).then_some(*base)
    }

    /// Whether an expression is a variable, or a field of one.
    fn is_place(&self, id: ExprId) -> bool {
        match &self.ast.expr(id).kind {
            ExprKind::Name(_) => self.analysis.names.contains_key(&id),
            ExprKind::Paren(base) | ExprKind::Field { base, .. } => self.is_place(*base),
            _ => false,
        }
    }

    /// The place of the element here.
    fn place(&mut self, turn: &mut Turn) -> Var {
        if let Some(place) = turn.place {
            return place;
        }
        if turn.counts {
            let place = self.variable(I32);
            turn.place = Some(place);
            turn.counted = Some(place);
            return place;
        }
        let zero = self.expr(ExprKind::Int(0), I32);
        let count = self.starts(zero, turn);
        let now = self.read(count);
        let place = self.variable(I32);
        turn.stmts.push(self.declares(false, place.0, now));
        self.counts(count, turn);
        turn.place = Some(place);
        place
    }

    /// `count++;`
    fn counts(&mut self, count: Var, turn: &mut Turn) {
        let target = self.read(count);
        self.changes(count);
        let op = StepOp::Increment;
        turn.stmts.push(self.write(StmtKind::Step { target, op }));
    }

    /// A value under a name of the program: its variable, when it has none
    /// yet; another name of it otherwise, read where it is.
    fn named(&mut self, name: Ident, value: &mut Value, turn: &mut Turn) {
        let mut known = self.analysis.bindings.iter();
        let Some(binding) = known.position(|b| b.span == Some(name.span)) else {
            return;
        };
        let name = Var(name, binding);
        match *value {
            Value::Element | Value::Body(_) => {
                self.hold(value, Some(name), turn);
            }
            Value::Pair(place, element, _) => {
                if self.apart(binding, place, element) {
                    let element = self.read(element);
                    let items = vec![self.read(place), self.own(element)];
                    let ty = self.analysis.bindings[binding].ty.clone();
                    let pair = self.expr(ExprKind::Tuple(items), ty);
                    turn.stmts.push(self.declares(false, name.0, pair));
                }
            }
            Value::Held(..) | Value::Place(..) => {
                let lent = self.lent(value, turn);
                let ty = self.ty(lent);
                let lent = self.expr(ExprKind::Lent(lent), ty);
                turn.stmts.push(self.declares(false, name.0, lent));
                // Read under that name from then on: a later function may
                // give the name the place starts from to another value.
                if let Value::Place(..) = *value {
                    *value = Value::Held(name, false);
                }
            }
        }
    }

    /// Reads each `pair.0` and `pair.1` where it is; whether anything else
    /// reads the pair, which must then be made.
    fn apart(&mut self, pair: usize, place: Var, element: Var) -> bool {
        let names = &self.analysis.names;
        let mut left = names.iter().filter(|(_, b)| **b == pair).count();
        for id in self.ast.ids() {
            if let ExprKind::Field { base, name } = self.ast.expr(id).kind
                && self.analysis.names.get(&base) == Some(&pair)
            {
                let first = self.ast.name(name.symbol) == "0";
                let part = self.read(if first { place } else { element });
                self.ast.set(id, ExprKind::Paren(part));
                left -= 1;
            }
        }
        left > 0
    }

    /// The variable of a value, given one, under this name, when it has none.
    fn hold(&mut self, value: &mut Value, name: Option<Var>, turn: &mut Turn) -> Var {
        let (init, ty, made) = match *value {
            Value::Held(var, _) => return var,
            Value::Pair(_, element, _) => return element,
            Value::Element => (None, turn.element.clone(), false),
            Value::Body(body) => (Some(self.own(body)), self.ty(body), true),
            Value::Place(place, _) => {
                let ty = self.ty(place);
                (
                    Some(self.expr(ExprKind::Lent(place), ty.clone())),
                    ty,
                    false,
                )
            }
        };
        let var = name.unwrap_or_else(|| self.variable(ty));
        match init {
            Some(init) => turn.stmts.push(self.declares(false, var.0, init)),
            None => turn.first = Some(var),
        }
        *value = Value::Held(var, made);
        var
    }

    // --- What it is written with --------------------------------------------

    fn ty(&self, id: ExprId) -> Ty {
        self.analysis.types.get(&id).cloned().unwrap_or(Ty::Void)
    }

    #[inline(never)]
    fn expr(&mut self, kind: ExprKind, ty: Ty) -> ExprId {
        let id = self.ast.alloc(kind, self.at);
        self.analysis.types.insert(id, ty);
        id
    }

    #[inline(never)]
    fn write(&self, kind: StmtKind) -> Stmt {
        Stmt {
            kind,
            span: self.at,
        }
    }

    fn braces(&self, stmts: Vec<Stmt>) -> Stmt {
        let span = self.at;
        self.write(StmtKind::Block(Block { stmts, span }))
    }

    /// A variable no program can name.
    fn variable(&mut self, ty: Ty) -> Var {
        let binding = self.analysis.bindings.len();
        let name = format!("${binding}");
        let symbol = self.ast.interner.intern(&name);
        // Past any place of the source.
        let at = u32::MAX - 2 * u32::try_from(binding).unwrap_or(0);
        let span = Span::new(at - 1, at);
        self.bound(name, Some(span), NameKind::Local, ty);
        Var(Ident { symbol, span }, binding)
    }

    fn bound(&mut self, name: String, span: Option<Span>, kind: NameKind, ty: Ty) {
        self.analysis.bindings.push(Bound {
            name,
            span,
            kind,
            ty,
        });
    }

    #[inline(never)]
    fn read(&mut self, Var(name, binding): Var) -> ExprId {
        let ty = self.analysis.bindings[binding].ty.clone();
        let id = self.expr(ExprKind::Name(name.symbol), ty);
        self.analysis.names.insert(id, binding);
        id
    }

    /// The value of a variable, given away.
    fn moved(&mut self, var: Var) -> ExprId {
        let id = self.read(var);
        if self.managed {
            let ty = self.ty(id);
            return self.expr(ExprKind::Lent(id), ty);
        }
        self.analysis.moves.insert(id);
        id
    }

    /// An element, read where it is.
    fn lent(&mut self, value: &mut Value, turn: &mut Turn) -> ExprId {
        if let Value::Place(place, _) = *value {
            return place;
        }
        let var = self.hold(value, None, turn);
        self.read(var)
    }

    /// An element, for something to keep: the one a step made, or a copy.
    fn taken(&mut self, mut value: Value, turn: &mut Turn) -> ExprId {
        match value {
            Value::Held(var, true) => self.moved(var),
            Value::Body(body) => self.own(body),
            Value::Place(_, Some(copy)) => copy,
            Value::Pair(place, element, call) => {
                let ty = match self.ty(call) {
                    Ty::Array(pair) => *pair,
                    other => other,
                };
                let element = self.read(element);
                let items = vec![self.read(place), self.own(element)];
                self.expr(ExprKind::Tuple(items), ty)
            }
            _ => {
                let lent = self.lent(&mut value, turn);
                self.own(lent)
            }
        }
    }

    /// A value of its own: a copy, when it is a place that keeps it.
    fn own(&mut self, id: ExprId) -> ExprId {
        if !self.is_place(id) {
            return id;
        }
        let span = self.at;
        let stmts = Vec::new();
        let ty = self.ty(id);
        self.expr(ExprKind::Made(Box::new(Block { stmts, span }), id), ty)
    }

    /// A value read at each turn, computed before the loop unless it is
    /// written in the program or a variable.
    fn once(&mut self, id: ExprId, turn: &mut Turn) -> ExprId {
        if matches!(self.ast.expr(id).kind, ExprKind::String(_)) || self.is_place(id) {
            return id;
        }
        let var = self.starts(id, turn);
        self.read(var)
    }

    /// `None` or `Some`, as a program names them.
    fn word(&mut self, name: &str) -> ExprKind {
        ExprKind::Name(self.ast.interner.intern(name))
    }

    /// What such a name is, when `id` is one.
    fn meant(&mut self, id: ExprId, kind: NameKind) {
        if let ExprKind::Name(name) = self.ast.expr(id).kind {
            let binding = self.analysis.bindings.len();
            let name = self.ast.name(name).to_owned();
            self.bound(name, None, kind, Ty::Void);
            self.analysis.names.insert(id, binding);
        }
    }

    fn calls(&mut self, callee: ExprId, args: Vec<ExprId>, ty: Ty) -> ExprId {
        let types = Vec::new();
        self.expr(
            ExprKind::Call {
                callee,
                types,
                args,
            },
            ty,
        )
    }

    /// `var.push(value)`.
    fn push(&mut self, var: Var, value: ExprId) -> Stmt {
        let base = self.read(var);
        self.changes(var);
        let name = Ident {
            symbol: self.ast.interner.intern("push"),
            span: self.at,
        };
        let callee = self.expr(ExprKind::Field { base, name }, Ty::Void);
        let call = self.calls(callee, vec![value], Ty::Void);
        self.write(StmtKind::Expr(call))
    }

    fn changes(&mut self, var: Var) {
        self.analysis.mutations.push((var.1, self.at));
    }

    fn declares(&self, mutable: bool, name: Ident, init: ExprId) -> Stmt {
        self.write(StmtKind::Local(Local {
            mutable,
            keyword: self.at,
            name,
            ty: None,
            init: Some(init),
        }))
    }

    /// `let var = init;`, before the loop.
    fn starts(&mut self, init: ExprId, turn: &mut Turn) -> Var {
        let var = self.variable(self.ty(init));
        turn.before.push(self.declares(true, var.0, init));
        var
    }

    fn assigns(&mut self, var: Var, op: AssignOp, value: ExprId) -> Stmt {
        let target = self.read(var);
        self.changes(var);
        self.write(StmtKind::Assign { target, op, value })
    }

    /// `if (cond) { then }`
    fn when(&self, cond: ExprId, then: Stmt, turn: &mut Turn) {
        let then = Box::new(self.braces(vec![then]));
        let otherwise = None;
        turn.stmts.push(self.write(StmtKind::If {
            cond,
            then,
            otherwise,
        }));
    }

    /// `before; for (const first of source) { turn }`
    fn looped(&mut self, source: ExprId, mut turn: Turn) -> Stmt {
        self.analysis.walked.insert(source);
        let first = match turn.first {
            Some(first) => first,
            None => self.variable(turn.element),
        };
        let mut body = Box::new(self.braces(turn.stmts));
        // Its place is after the source's: a text walked part by part is one
        // the body does not name (decision 0014).
        body.span = Span::new(self.ast.expr(source).span.end, self.at.end);
        let looped = self.write(StmtKind::ForOf {
            parallel: false,
            mutable: false,
            // No program wrote it: the managed generator may count.
            keyword: Span::new(0, 0),
            name: first.0,
            ty: None,
            iterable: source,
            place: turn.counted.map(|place| place.0),
            body,
        });
        if turn.before.is_empty() {
            return looped;
        }
        turn.before.push(looped);
        self.braces(turn.before)
    }
}
