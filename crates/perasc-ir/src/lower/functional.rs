//! The methods of arrays that take an arrow function, compiled in place: a
//! loop over the elements whose body is the function's.
//!
//! `map` and `filter` fill new buffers, one per column; `reduce` keeps an
//! accumulator in locals; `find`, `findIndex`, `some` and `every` stop at the
//! first element that decides. The function's parameters lend the elements,
//! as `for…of` does: an element holding buffers is read where it is used.
//!
//! `min`, `max` and `clamp` on numbers are here too: a comparison and a
//! choice, in temporaries.

use perasc_check::ty::Ty as CheckTy;
use perasc_syntax::ast::{ExprId, ExprKind as AstExpr, Ident};

use super::heap::Mode;
use super::{Binding, FnState, Lowering};
use crate::{BinOp, BufOp, BufStmt, Const, Elem, Expr, ExprKind, LocalId, Stmt, Ty, UnOp};

/// What the loop builds, per method.
enum Goal {
    /// `map`: the function's value, pushed into new buffers.
    Map(Vec<(LocalId, Elem)>),
    /// `filter`: the elements kept, pushed into new buffers.
    Filter(Vec<(LocalId, Elem)>),
    /// `filter` on a temporary array: whether each element is kept, pushed
    /// into an array of `bool`; the runtime then keeps them in place
    /// (`arr_keep`), and the temporary becomes the result, with no copy.
    Keep(LocalId),
    /// `reduce`: the accumulator, given the function's value at each turn.
    Reduce(Vec<LocalId>),
    /// `find` and `findIndex`: the index of the first element that matches.
    FindIndex(LocalId),
    /// `some` (true) and `every` (false): the answer, decided by the first
    /// element whose test is `some`.
    Any(LocalId, bool),
    /// `filter` whose result only gives its length: the elements kept,
    /// counted, with no array.
    Count(LocalId),
}

impl Lowering<'_> {
    /// `xs.method((x) => …)`, as scalars; `None` when `method` takes no
    /// function.
    pub(super) fn function_method(
        &mut self,
        state: &mut FnState,
        base: ExprId,
        method: &str,
        args: &[ExprId],
        mode: Mode,
        array: (&[Elem], &[Expr]),
    ) -> Option<Vec<Expr>> {
        let (columns, buffers) = array;
        if !perasc_check::stdlib_methods().contains(&method) {
            return None;
        }
        let &lambda = args.first()?;
        // Statements in an arrow function are refused in an owned module. A
        // function given by its value is called at each turn, the value
        // itself standing for the body (decision 0025).
        let Some((params, body, applied)) = self.function_argument(lambda) else {
            return Some(Vec::new());
        };
        let element = match self.check_type(base) {
            Some(CheckTy::Array(inner)) => *inner,
            _ => return Some(Vec::new()),
        };
        let first = buffers.first()?.clone();
        let n = state.temp(Ty::I32);
        state.pre.push(Stmt::Set(n, length(&first)));
        let n_expr = super::local_expr(state, n);
        // A temporary array, released after the statement: no one else sees
        // it, so `filter` may change it and give it as its result.
        let temporaries = temporaries(state, buffers);
        let counted = method == "filter" && state.counted == Some(base);
        if counted {
            state.counted = None;
        }
        let goal = match &temporaries {
            _ if counted => {
                let count = state.temp(Ty::I32);
                state.pre.push(Stmt::Set(count, int(0)));
                Goal::Count(count)
            }
            Some(_) if method == "filter" => {
                Goal::Keep(state.owned_temp(new_buffer(n_expr.clone(), Elem::Bool)))
            }
            _ => self.goal(state, method, args, body, columns, &n_expr)?,
        };
        let i = state.temp(Ty::I32);
        state.pre.push(Stmt::Set(i, int(0)));
        let i_expr = super::local_expr(state, i);
        let outer_pre = std::mem::take(&mut state.pre);
        let outer_drops = std::mem::take(&mut state.drops);
        let cond = super::binary(BinOp::Lt, i_expr.clone(), n_expr);
        let step = vec![Stmt::Set(
            i,
            super::binary(BinOp::Add, i_expr.clone(), int(1)),
        )];
        let mut turn = Vec::new();
        let element_param = usize::from(method == "reduce");
        let lowered = self.loop_lowered(
            state,
            Some(cond),
            Vec::new(),
            step,
            &mut turn,
            |this, state| {
                let mut out = Vec::new();
                state.open();
                if let Some(ret) = &applied {
                    let given = applied_args(state, &goal, (columns, buffers), &i_expr);
                    this.applied.insert(body, (given, ret.clone()));
                }
                if let (Goal::Reduce(acc), Some((name, _))) = (&goal, params.first()) {
                    bind_locals(state, name, acc);
                }
                if let Some((name, _)) = params.get(element_param) {
                    this.bind_element(state, name, &element, (columns, buffers), &i_expr, &mut out);
                }
                this.turn(state, &goal, body, buffers, &i_expr, &mut out);
                state.end_statement(&mut out);
                state.close(&mut out);
                out
            },
        );
        state.pre = outer_pre;
        state.drops = outer_drops;
        state.pre.extend(lowered);
        self.applied.remove(&body);
        if let (Goal::Map(keys), "sortBy" | "sortByDescending") = (&goal, method) {
            Self::sort_by_keys(state, keys, buffers, method == "sortByDescending");
            return Some(Vec::new());
        }
        let values = match goal {
            Goal::Keep(flags) => {
                let taken = temporaries.unwrap_or_default();
                return Some(Self::kept(state, flags, buffers, taken, mode));
            }
            Goal::Map(result) | Goal::Filter(result) => result
                .into_iter()
                .map(|(local, _)| Expr {
                    kind: ExprKind::Local(local),
                    ty: Ty::Owned,
                })
                .collect(),
            Goal::Reduce(acc) => acc.iter().map(|&a| super::local_expr(state, a)).collect(),
            Goal::Any(answer, _) | Goal::Count(answer) => {
                vec![super::local_expr(state, answer)]
            }
            Goal::FindIndex(index) if method == "findIndex" => {
                vec![super::local_expr(state, index)]
            }
            Goal::FindIndex(index) => Self::found(state, index, columns, buffers),
        };
        Some(Self::fresh(state, values, mode))
    }

    /// The function given to `map` and the others: an arrow function's
    /// parameters and value; or a function given by its value, which stands
    /// for its own body, with the type of its result (decision 0025).
    /// Statements in an arrow function are refused in an owned module: no
    /// values, `Some(empty)`, for one.
    #[allow(clippy::type_complexity)]
    fn function_argument(
        &self,
        lambda: ExprId,
    ) -> Option<(
        Vec<(Ident, Option<perasc_syntax::ast::Type>)>,
        ExprId,
        Option<CheckTy>,
    )> {
        Some(match &self.ast.expr(lambda).kind {
            AstExpr::Lambda {
                params,
                body: perasc_syntax::ast::LambdaBody::Expr(body),
                ..
            } => (params.clone(), *body, None),
            _ => match self.check_type(lambda) {
                Some(CheckTy::Callback(_, ret))
                    if !matches!(self.ast.expr(lambda).kind, AstExpr::Lambda { .. }) =>
                {
                    (Vec::new(), lambda, Some(*ret))
                }
                _ => return None,
            },
        })
    }

    /// `sortBy`, after the loop computed the keys: the runtime gives their
    /// order, and every column of the array is put in it, in place.
    fn sort_by_keys(state: &mut FnState, keys: &[(LocalId, Elem)], buffers: &[Expr], desc: bool) {
        use crate::RuntimeFn as F;
        let Some(&(key, elem)) = keys.first() else {
            return;
        };
        let kind = elem.sort_kind();
        let order = state.owned_temp(Expr {
            kind: ExprKind::Buf(
                BufOp::Runtime(F::ArrSortIndex),
                vec![super::heap::borrowed(key), int(kind), int(i64::from(desc))],
            ),
            ty: Ty::Owned,
        });
        for buffer in buffers {
            state.pre.push(Stmt::Expr(Expr {
                kind: ExprKind::Buf(
                    BufOp::Runtime(F::ArrPermute),
                    vec![buffer.clone(), super::heap::borrowed(order)],
                ),
                ty: Ty::Void,
            }));
        }
        state.drops.push(key);
        state.drops.push(order);
    }

    /// `filter` on temporaries, after the loop gathered its flags: the
    /// runtime keeps the elements in place, and the temporaries are the
    /// result, or a copy of them when they are views leaving the statement.
    fn kept(
        state: &mut FnState,
        flags: LocalId,
        buffers: &[Expr],
        taken: Vec<LocalId>,
        mode: Mode,
    ) -> Vec<Expr> {
        for buffer in buffers {
            state.pre.push(Stmt::Expr(Expr {
                kind: ExprKind::Buf(
                    BufOp::Runtime(crate::RuntimeFn::ArrKeep),
                    vec![buffer.clone(), super::heap::borrowed(flags)],
                ),
                ty: Ty::Void,
            }));
        }
        state.drops.push(flags);
        // Views that leave the statement: the result is a copy, an ordinary
        // array; the views stay temporaries.
        if mode == Mode::Consume && taken.iter().any(|t| state.views.contains_key(t)) {
            let copies = taken
                .into_iter()
                .map(|t| Expr {
                    kind: ExprKind::Buf(BufOp::Clone, vec![super::heap::borrowed(t)]),
                    ty: Ty::Owned,
                })
                .collect();
            return Self::fresh(state, copies, mode);
        }
        // The temporaries are the result now, not released here.
        state.drops.retain(|d| !taken.contains(d));
        let values = taken
            .into_iter()
            .map(|local| Expr {
                kind: ExprKind::Local(local),
                ty: Ty::Owned,
            })
            .collect();
        Self::fresh(state, values, mode)
    }

    /// What the loop of `method` builds, set up before it.
    fn goal(
        &mut self,
        state: &mut FnState,
        method: &str,
        args: &[ExprId],
        body: ExprId,
        columns: &[Elem],
        n_expr: &Expr,
    ) -> Option<Goal> {
        let n_expr = n_expr.clone();
        Some(match method {
            // `sortBy`: the keys, computed as `map` computes its values.
            "map" | "sortBy" | "sortByDescending" => {
                let value_ty = match self.check_type(body) {
                    // A function given by its value: its result (decision 0025).
                    Some(CheckTy::Callback(_, ret)) => *ret,
                    other => other.unwrap_or(CheckTy::Void),
                };
                let result = self.columns(Some(&CheckTy::Array(Box::new(value_ty))))?;
                Goal::Map(
                    result
                        .into_iter()
                        .map(|elem| (state.owned_temp(new_buffer(n_expr.clone(), elem)), elem))
                        .collect(),
                )
            }
            "filter" => Goal::Filter(
                columns
                    .iter()
                    .map(|&elem| (state.owned_temp(new_buffer(int(0), elem)), elem))
                    .collect(),
            ),
            "reduce" => {
                let start = *args.get(1)?;
                let start_ty = self.check_type(start).unwrap_or(CheckTy::Void);
                let leaves = self.leaves(&start_ty).ok()?;
                // A string or an array is owned by the accumulator: the start
                // given to it, copied when it is only lent (decision 0021).
                let values = self.value(state, start);
                let mut locals = Vec::new();
                for ((_, t), value) in leaves.iter().zip(values) {
                    if t.is_handle() {
                        let local = state.owned_temp(owned(value));
                        locals.push(local);
                    } else {
                        let local = state.temp(*t);
                        state.pre.push(Stmt::Set(local, value));
                        locals.push(local);
                    }
                }
                Goal::Reduce(locals)
            }
            "find" | "findIndex" => {
                let index = state.temp(Ty::I32);
                state.pre.push(Stmt::Set(index, int(-1)));
                Goal::FindIndex(index)
            }
            _ => {
                let some = method == "some";
                let answer = state.temp(Ty::Bool);
                state.pre.push(Stmt::Set(answer, boolean(!some)));
                Goal::Any(answer, some)
            }
        })
    }

    /// One turn of the loop: the function's body, and what `goal` does with
    /// its value.
    fn turn(
        &mut self,
        state: &mut FnState,
        goal: &Goal,
        body: ExprId,
        buffers: &[Expr],
        i_expr: &Expr,
        out: &mut Vec<Stmt>,
    ) {
        let this = self;
        match &goal {
            Goal::Map(result) => {
                let values = this.value(state, body);
                state.flush(out);
                for ((local, elem), value) in result.iter().zip(values) {
                    // A string lent by the element, as a key of `sortBy`: a copy.
                    let value = if *elem == Elem::Handle && value.ty == Ty::Borrowed {
                        Expr {
                            kind: ExprKind::Buf(BufOp::Clone, vec![value]),
                            ty: Ty::Owned,
                        }
                    } else {
                        value
                    };
                    out.push(push(*local, *elem, value));
                }
            }
            Goal::Keep(flags) => {
                let keep = this.test(state, body, out);
                out.push(push(*flags, Elem::Bool, keep));
            }
            Goal::Filter(result) => {
                let keep = this.test(state, body, out);
                let then = result
                    .iter()
                    .zip(buffers)
                    .map(|((local, elem), buffer)| {
                        let value = element_at(buffer, i_expr, *elem, true);
                        push(*local, *elem, value)
                    })
                    .collect();
                out.push(Stmt::If {
                    cond: keep,
                    then,
                    otherwise: Vec::new(),
                });
            }
            Goal::Count(count) => {
                let keep = this.test(state, body, out);
                let count_expr = super::local_expr(state, *count);
                out.push(Stmt::If {
                    cond: keep,
                    then: vec![Stmt::Set(
                        *count,
                        super::binary(BinOp::Add, count_expr, int(1)),
                    )],
                    otherwise: Vec::new(),
                });
            }
            Goal::Reduce(acc) => this.reduce_turn(state, acc, body, out),
            Goal::FindIndex(index) => {
                let found = this.test(state, body, out);
                state.end_statement(out);
                let mut then = vec![Stmt::Set(*index, i_expr.clone())];
                Self::leave_loop(state, &mut then);
                out.push(Stmt::If {
                    cond: found,
                    then,
                    otherwise: Vec::new(),
                });
            }
            Goal::Any(answer, some) => {
                let test = this.test(state, body, out);
                // `some` stops at the first true, `every` at the first false.
                let decides = if *some {
                    test
                } else {
                    Expr {
                        kind: ExprKind::Unary(UnOp::Not, Box::new(test)),
                        ty: Ty::Bool,
                    }
                };
                state.end_statement(out);
                let mut then = vec![Stmt::Set(*answer, boolean(*some))];
                Self::leave_loop(state, &mut then);
                out.push(Stmt::If {
                    cond: decides,
                    then,
                    otherwise: Vec::new(),
                });
            }
        }
    }

    /// A turn of `reduce`: the new accumulator computed, then stored.
    fn reduce_turn(
        &mut self,
        state: &mut FnState,
        acc: &[LocalId],
        body: ExprId,
        out: &mut Vec<Stmt>,
    ) {
        let values = self.value(state, body);
        // Each value computed before any is stored: the body may read the
        // accumulator after a field of it changed. A string or an array is
        // the accumulator's own: copied when the body only lends it, the
        // previous one released once every value is computed.
        let temps: Vec<LocalId> = values
            .into_iter()
            .zip(acc)
            .map(|(v, &a)| {
                let v = if state.is_owned(a) { owned(v) } else { v };
                let t = state.temp(v.ty);
                state.pre.push(Stmt::Set(t, v));
                t
            })
            .collect();
        state.flush(out);
        for (&a, t) in acc.iter().zip(temps) {
            if state.is_owned(a) {
                out.push(Stmt::Buf(
                    crate::BufStmt::Release,
                    vec![Expr {
                        kind: ExprKind::Move(a),
                        ty: Ty::Owned,
                    }],
                ));
                let value = super::heap::moved(state, t);
                out.push(Stmt::Set(a, value));
            } else {
                let value = super::local_expr(state, t);
                out.push(Stmt::Set(a, value));
            }
        }
    }

    /// The function's body as a test, its statements flushed into `out`.
    fn test(&mut self, state: &mut FnState, body: ExprId, out: &mut Vec<Stmt>) -> Expr {
        let value = self.expr(state, body);
        let value = state
            .settle(vec![value])
            .pop()
            .unwrap_or_else(|| boolean(false));
        state.flush(out);
        value
    }

    /// A method of strings, or `join` on an array of strings: a function of
    /// the runtime, its operands lent; `None` for another method.
    pub(super) fn text_method(
        &mut self,
        state: &mut FnState,
        receiver: &Expr,
        method: &str,
        args: &[ExprId],
        mode: Mode,
        views: bool,
    ) -> Option<Vec<Expr>> {
        use crate::RuntimeFn as F;
        if method == "padStart" && perasc_check::proto_pad() == "p2" {
            return self.pad_lowered(state, receiver, args, mode);
        }
        let f = match method {
            "split" if views => F::SplitViews,
            "indexOf" | "includes" => F::IndexOf,
            "startsWith" => F::StartsWith,
            "endsWith" => F::EndsWith,
            "slice" => F::Slice,
            "trim" => F::Trim,
            "toUpperCase" => F::Upper,
            "toLowerCase" => F::Lower,
            "repeat" => F::Repeat,
            "padStart" => F::PadStart,
            "replace" => F::Replace,
            "replaceAll" => F::ReplaceAll,
            "split" => F::Split,
            "join" => F::Join,
            _ => return None,
        };
        let mut operands = vec![receiver.clone()];
        for &arg in args {
            let value = if self.is_aggregate(arg) {
                self.value_as(state, arg, Mode::Borrow).into_iter().next()?
            } else {
                self.expr(state, arg)
            };
            operands.push(value);
        }
        if f == F::IndexOf {
            operands.push(int(0));
        }
        let call = Expr {
            kind: ExprKind::Buf(BufOp::Runtime(f), operands),
            ty: f.result(),
        };
        let value = if method == "includes" {
            super::binary(BinOp::Ge, call, int(0))
        } else {
            call
        };
        Some(Self::fresh(state, vec![value], mode))
    }

    /// `s.padStart(width, fill)` under decision 0074's p2: lowered into what
    /// the runtime has, as a user writes it by hand. When something is
    /// missing and `fill` is not empty, `fill.repeat(q)` with `q` the fills
    /// that cover it, cut by `slice` when they cover more (`slice` moves a
    /// cut inside a character back to its start), then `s` appended into a
    /// new string; a copy of `s` otherwise.
    fn pad_lowered(
        &mut self,
        state: &mut FnState,
        receiver: &Expr,
        args: &[ExprId],
        mode: Mode,
    ) -> Option<Vec<Expr>> {
        use crate::RuntimeFn as F;
        let [width, fill] = args else {
            return None;
        };
        let width = self.expr(state, *width);
        let fill = self
            .value_as(state, *fill, Mode::Borrow)
            .into_iter()
            .next()?;
        let len = |e: &Expr| Expr {
            kind: ExprKind::Buf(BufOp::Len, vec![e.clone()]),
            ty: Ty::I32,
        };
        let runtime = |f: F, operands: Vec<Expr>| Expr {
            kind: ExprKind::Buf(BufOp::Runtime(f), operands),
            ty: f.result(),
        };
        // The width read once: compared with the length before the
        // subtraction, which would wrap for a width far below zero.
        let width_local = state.temp(Ty::I32);
        state.pre.push(Stmt::Set(width_local, width));
        let width = super::local_expr(state, width_local);
        let missing = state.temp(Ty::I32);
        state.pre.push(Stmt::Set(
            missing,
            super::binary(BinOp::Sub, width.clone(), len(receiver)),
        ));
        let fill_len = state.temp(Ty::I32);
        state.pre.push(Stmt::Set(fill_len, len(&fill)));
        let (fills, whole, cut, out) = (
            state.temp(Ty::I32),
            state.temp(Ty::Owned),
            state.temp(Ty::Owned),
            state.temp(Ty::Owned),
        );
        let k = super::local_expr(state, missing);
        let n = super::local_expr(state, fill_len);
        let mut uncut = pad_joined(out, whole, receiver);
        uncut.push(state.release(whole));
        let mut sliced = vec![Stmt::Set(
            cut,
            runtime(
                F::Slice,
                vec![super::heap::borrowed(whole), int(0), k.clone()],
            ),
        )];
        sliced.extend(pad_joined(out, cut, receiver));
        sliced.push(state.release(cut));
        sliced.push(state.release(whole));
        let padded = vec![
            // The fills that cover what is missing: (k + n - 1) / n.
            Stmt::Set(
                fills,
                super::binary(
                    BinOp::Div,
                    super::binary(
                        BinOp::Sub,
                        super::binary(BinOp::Add, k.clone(), n.clone()),
                        int(1),
                    ),
                    n.clone(),
                ),
            ),
            Stmt::Set(
                whole,
                runtime(F::Repeat, vec![fill, super::local_expr(state, fills)]),
            ),
            Stmt::If {
                cond: super::binary(
                    BinOp::Ne,
                    super::binary(BinOp::Mul, super::local_expr(state, fills), n.clone()),
                    k.clone(),
                ),
                then: sliced,
                otherwise: uncut,
            },
        ];
        let copy = vec![Stmt::Set(
            out,
            Expr {
                kind: ExprKind::Buf(BufOp::Clone, vec![receiver.clone()]),
                ty: Ty::Owned,
            },
        )];
        state.pre.push(Stmt::If {
            cond: super::binary(BinOp::Gt, width, len(receiver)),
            then: vec![Stmt::If {
                cond: super::binary(BinOp::Gt, n, int(0)),
                then: padded,
                otherwise: copy.clone(),
            }],
            otherwise: copy,
        });
        let out = super::local_expr(state, out);
        Some(Self::fresh(state, vec![out], mode))
    }

    /// `slice`, `concat`, `reverse`, `sort`, `includes` and `indexOf` on an
    /// array, column by column; `None` for another method.
    pub(super) fn column_method(
        &mut self,
        state: &mut FnState,
        method: &str,
        args: &[ExprId],
        mode: Mode,
        array: (&[Elem], &[Expr]),
    ) -> Option<Vec<Expr>> {
        use crate::RuntimeFn as F;
        let (columns, buffers) = array;
        let runtime = |f: F, operands: Vec<Expr>| Expr {
            kind: ExprKind::Buf(BufOp::Runtime(f), operands),
            ty: f.result(),
        };
        match method {
            "slice" => {
                // Each bound once, for every column.
                let bounds: Vec<Expr> = args
                    .iter()
                    .map(|&a| {
                        let value = self.expr(state, a);
                        let t = state.temp(Ty::I32);
                        state.pre.push(Stmt::Set(t, value));
                        super::local_expr(state, t)
                    })
                    .collect();
                let values = buffers
                    .iter()
                    .map(|b| {
                        let mut operands = vec![b.clone()];
                        operands.extend(bounds.iter().cloned());
                        runtime(F::ArrSlice, operands)
                    })
                    .collect();
                Some(Self::fresh(state, values, mode))
            }
            "concat" => {
                let other = self.value_as(state, *args.first()?, Mode::Borrow);
                let values = buffers
                    .iter()
                    .zip(other)
                    .map(|(a, b)| runtime(F::ArrConcat, vec![a.clone(), b]))
                    .collect();
                Some(Self::fresh(state, values, mode))
            }
            "reverse" => {
                for b in buffers {
                    state
                        .pre
                        .push(Stmt::Expr(runtime(F::ArrReverse, vec![b.clone()])));
                }
                Some(Vec::new())
            }
            "sort" => {
                let kind = columns.first()?.sort_kind();
                let buffer = buffers.first()?.clone();
                state
                    .pre
                    .push(Stmt::Expr(runtime(F::ArrSort, vec![buffer, int(kind)])));
                Some(Vec::new())
            }
            "includes" | "indexOf" => {
                let buffer = buffers.first()?.clone();
                let &arg = args.first()?;
                let index = if columns.first() == Some(&Elem::Handle) {
                    let needle = self.value_as(state, arg, Mode::Borrow).into_iter().next()?;
                    runtime(F::ArrIndexOfStr, vec![buffer, needle])
                } else {
                    self.search(state, &buffer, *columns.first()?, arg)
                };
                let value = if method == "includes" {
                    super::binary(BinOp::Ge, index, int(0))
                } else {
                    index
                };
                Some(vec![value])
            }
            _ => None,
        }
    }

    /// The index of the first element of a column of numbers equal to the
    /// value of `arg`, or -1: a loop that stops when it finds it.
    fn search(&mut self, state: &mut FnState, buffer: &Expr, elem: Elem, arg: ExprId) -> Expr {
        let value = self.expr(state, arg);
        let wanted = state.temp(value.ty);
        state.pre.push(Stmt::Set(wanted, value));
        let index = state.temp(Ty::I32);
        state.pre.push(Stmt::Set(index, int(-1)));
        let i = state.temp(Ty::I32);
        state.pre.push(Stmt::Set(i, int(0)));
        let i_expr = super::local_expr(state, i);
        let found = super::binary(
            BinOp::Eq,
            element_at(buffer, &i_expr, elem, false),
            super::local_expr(state, wanted),
        );
        state.pre.push(Stmt::Loop {
            cond: Some(super::binary(BinOp::Lt, i_expr.clone(), length(buffer))),
            body: vec![Stmt::If {
                cond: found,
                then: vec![Stmt::Set(index, i_expr.clone()), Stmt::Break],
                otherwise: Vec::new(),
            }],
            step: vec![Stmt::Set(i, super::binary(BinOp::Add, i_expr, int(1)))],
        });
        super::local_expr(state, index)
    }

    /// The option `find` gives, from the index of the element found, or -1:
    /// whether there is one, then a copy of it, or zeros and empty buffers.
    fn found(state: &mut FnState, index: LocalId, columns: &[Elem], buffers: &[Expr]) -> Vec<Expr> {
        let index = super::local_expr(state, index);
        let some = state.temp(Ty::Bool);
        state.pre.push(Stmt::Set(
            some,
            super::binary(BinOp::Ge, index.clone(), int(0)),
        ));
        let mut out = vec![super::local_expr(state, some)];
        let mut then = Vec::new();
        for (buffer, &elem) in buffers.iter().zip(columns) {
            if elem == Elem::Handle {
                let value = state.owned_temp(new_buffer(int(0), Elem::U8));
                then.push(super::heap::release_stmt(value));
                then.push(Stmt::Set(value, element_at(buffer, &index, elem, true)));
                out.push(Expr {
                    kind: ExprKind::Local(value),
                    ty: Ty::Owned,
                });
            } else {
                let value = state.temp(elem.ty());
                state.pre.push(Stmt::Set(value, super::zero(elem.ty())));
                then.push(Stmt::Set(value, element_at(buffer, &index, elem, false)));
                out.push(super::local_expr(state, value));
            }
        }
        let cond = super::local_expr(state, some);
        state.pre.push(Stmt::If {
            cond,
            then,
            otherwise: Vec::new(),
        });
        out
    }

    /// Gives the function's parameter the element at index `i`: locals for
    /// numbers, read in place for buffers, which are only lent.
    fn bind_element(
        &self,
        state: &mut FnState,
        name: &Ident,
        element: &CheckTy,
        array: (&[Elem], &[Expr]),
        i: &Expr,
        out: &mut Vec<Stmt>,
    ) {
        let (columns, buffers) = array;
        if columns.contains(&Elem::Handle) {
            let values = buffers
                .iter()
                .zip(columns)
                .map(|(buffer, &elem)| element_at(buffer, i, elem, false))
                .collect();
            if let Some(scope) = state.scopes.last_mut() {
                scope.insert(name.symbol, Binding::Lent(values));
            }
            return;
        }
        let text = self.ast.name(name.symbol);
        let locals = if super::values::is_aggregate(element) {
            let leaves = self.leaves(element).unwrap_or_default();
            state.add_struct(name.symbol, text, &leaves)
        } else {
            let ty = columns.first().map_or(Ty::I32, |e| e.ty());
            vec![state.add(name.symbol, text, ty)]
        };
        for ((&x, buffer), &elem) in locals.iter().zip(buffers).zip(columns) {
            out.push(Stmt::Set(x, element_at(buffer, i, elem, false)));
        }
    }

    /// A `break` out of the loop the function's body is in.
    fn leave_loop(state: &mut FnState, out: &mut Vec<Stmt>) {
        Self::break_stmt(state, out);
        state.gone = false;
    }

    /// `a.min(b)`, `a.max(b)`, `a.clamp(lo, hi)`: the value chosen by a
    /// comparison, in a temporary.
    pub(super) fn ordering(
        &mut self,
        state: &mut FnState,
        receiver: Expr,
        method: &str,
        (args, unsigned): (&[ExprId], bool),
    ) -> Option<Expr> {
        // Unsigned integers compare as unsigned (decision 0024).
        let (lt, gt) = if unsigned {
            (BinOp::LtU, BinOp::GtU)
        } else {
            (BinOp::Lt, BinOp::Gt)
        };
        let ops: &[BinOp] = match method {
            // Replaced when the other is smaller, or larger.
            "min" => &[lt],
            "max" => &[gt],
            "clamp" => &[lt, gt],
            _ => return None,
        };
        let result = state.temp(receiver.ty);
        state.pre.push(Stmt::Set(result, receiver));
        for (&op, &arg) in ops.iter().zip(args) {
            let bound = self.expr(state, arg);
            let bound_local = state.temp(bound.ty);
            state.pre.push(Stmt::Set(bound_local, bound));
            let current = super::local_expr(state, result);
            let bound = super::local_expr(state, bound_local);
            // `min`: other < current; clamp: current < lo, then current > hi.
            let cond = if method == "clamp" {
                super::binary(op, current, bound.clone())
            } else {
                super::binary(op, bound.clone(), current)
            };
            state.pre.push(Stmt::If {
                cond,
                then: vec![Stmt::Set(result, bound)],
                otherwise: Vec::new(),
            });
        }
        Some(super::local_expr(state, result))
    }
}

/// A buffer to be kept: the value itself when it is owned, a copy when it is
/// lent.
fn owned(value: Expr) -> Expr {
    if value.ty == Ty::Borrowed {
        Expr {
            kind: ExprKind::Buf(BufOp::Clone, vec![value]),
            ty: Ty::Owned,
        }
    } else {
        value
    }
}

/// Names the accumulator of `reduce`.
fn bind_locals(state: &mut FnState, name: &Ident, locals: &[LocalId]) {
    let binding = match locals {
        // A string or an array is bound as values are, one owned local.
        [one] if !state.is_owned(*one) => Binding::Scalar(*one),
        many => Binding::Struct(many.to_vec()),
    };
    if let Some(scope) = state.scopes.last_mut() {
        scope.insert(name.symbol, binding);
    }
}

/// The element of a column at `i`; a buffer copied when `owned` is asked.
/// The arguments of a function given by its value to `map` and the others
/// (decision 0025): the accumulator, then the element, lent.
fn applied_args(state: &FnState, goal: &Goal, array: (&[Elem], &[Expr]), i: &Expr) -> Vec<Expr> {
    let (columns, buffers) = array;
    let mut given = Vec::new();
    if let Goal::Reduce(acc) = goal {
        for &a in acc {
            given.push(if state.is_owned(a) {
                super::heap::borrowed(a)
            } else {
                super::local_expr(state, a)
            });
        }
    }
    for (buffer, &elem) in buffers.iter().zip(columns) {
        given.push(element_at(buffer, i, elem, false));
    }
    given
}

fn element_at(buffer: &Expr, i: &Expr, elem: Elem, owned: bool) -> Expr {
    let value = Expr {
        kind: ExprKind::Buf(BufOp::Get(elem), vec![buffer.clone(), i.clone()]),
        ty: elem.ty(),
    };
    if owned && elem == Elem::Handle {
        Expr {
            kind: ExprKind::Buf(BufOp::Clone, vec![value]),
            ty: Ty::Owned,
        }
    } else {
        value
    }
}

/// The locals of `buffers`, when every one is an owned temporary of the
/// statement, released at its end.
fn temporaries(state: &FnState, buffers: &[Expr]) -> Option<Vec<LocalId>> {
    buffers
        .iter()
        .map(|b| match b.kind {
            ExprKind::Borrow(local) if state.drops.contains(&local) => Some(local),
            _ => None,
        })
        .collect()
}

fn push(buffer: LocalId, elem: Elem, value: Expr) -> Stmt {
    Stmt::Buf(
        BufStmt::Push(elem),
        vec![super::heap::borrowed(buffer), value],
    )
}

fn length(buffer: &Expr) -> Expr {
    Expr {
        kind: ExprKind::Buf(BufOp::Len, vec![buffer.clone()]),
        ty: Ty::I32,
    }
}

fn new_buffer(capacity: Expr, elem: Elem) -> Expr {
    Expr {
        kind: ExprKind::Buf(BufOp::New(elem), vec![capacity]),
        ty: Ty::Owned,
    }
}

/// Decision 0074's p2: the pad, then `s`, appended into `out`, a new string
/// of their size.
fn pad_joined(out: LocalId, pad: LocalId, receiver: &Expr) -> Vec<Stmt> {
    let len = |e: &Expr| Expr {
        kind: ExprKind::Buf(BufOp::Len, vec![e.clone()]),
        ty: Ty::I32,
    };
    let pad = super::heap::borrowed(pad);
    vec![
        Stmt::Set(
            out,
            Expr {
                kind: ExprKind::Buf(
                    BufOp::New(Elem::U8),
                    vec![super::binary(BinOp::Add, len(&pad), len(receiver))],
                ),
                ty: Ty::Owned,
            },
        ),
        Stmt::Buf(
            BufStmt::Append(Elem::U8),
            vec![super::heap::borrowed(out), pad],
        ),
        Stmt::Buf(
            BufStmt::Append(Elem::U8),
            vec![super::heap::borrowed(out), receiver.clone()],
        ),
    ]
}

fn int(value: i64) -> Expr {
    Expr {
        kind: ExprKind::Const(Const::Int(value)),
        ty: Ty::I32,
    }
}

fn boolean(value: bool) -> Expr {
    Expr {
        kind: ExprKind::Const(Const::Bool(value)),
        ty: Ty::Bool,
    }
}
