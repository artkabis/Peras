//! `T.fromJson(text)` in an owned module, decision 0067's option j1w
//! (prototype, behind `PERAS_PROTO_JSON_OWNED=j1w`): a reader generated for
//! each type, which walks the text once with the runtime's `json_*` scanner
//! and writes each leaf of the value where the layout keeps it, with the
//! messages of the managed module's j1 (decision 0038).

use std::collections::HashMap;

use perasc_check::ty::{FloatTy, IntTy, Ty as CheckTy};

use perasc_syntax::ast::ExprId;

use super::heap::{Mode, borrowed};
use super::{FnState, Lowering};
use crate::{
    BinOp, BufOp, BufStmt, Const, Expr, ExprKind, FnId, Function, Local, LocalId, RuntimeFn, Stmt,
    Ty, UnOp,
};

/// The texts of the messages, which the runtime cuts by offset: `expected `
/// at 0, `, found ` at 9, `: ` at 17, `the value` at 19, `the text: not
/// JSON, ` at 28, `nothing` at 48, `...` at 55, `a value` at 58, `unexpected
/// end` at 65, `unexpected text at byte ` at 79, `[` at 103 and `]` at 104.
pub(crate) const PIECES: &str = "expected , found : the valuethe text: not JSON, nothing...a valueunexpected endunexpected text at byte []";

/// Whether decision 0067's prototype is on.
pub(super) fn proto_on() -> bool {
    std::env::var("PERAS_PROTO_JSON_OWNED").is_ok_and(|v| v == "j1w")
}

/// The levers of decision 0067's second round, measured alone and together
/// before one is chosen: `k` (L1) a key's field found by one call,
/// `json_field`; `e` (L3) a member's or an element's end by one call,
/// `json_next`.
fn lever(step: char) -> bool {
    std::env::var("PERAS_PROTO_JSON_LEVERS").is_ok_and(|v| v.contains(step))
}

/// i32 of an index.
fn index(k: usize) -> Expr {
    int(i64::try_from(k).unwrap_or(0), Ty::I32)
}

/// `a == b` on two `i32`.
fn same(a: Expr, b: Expr) -> Expr {
    Expr {
        kind: ExprKind::Binary(BinOp::Eq, Box::new(a), Box::new(b)),
        ty: Ty::Bool,
    }
}

/// The reader being generated: its locals, and what runs before and after.
struct Gen {
    locals: Vec<Local>,
    /// Literals that did not fit below the heap, made at the start.
    pre: Vec<Stmt>,
    /// Their release, at the end.
    post: Vec<Stmt>,
    /// Each literal's expression, by its text.
    texts: HashMap<String, Expr>,
    cursor: LocalId,
}

impl Gen {
    fn local(&mut self, name: &str, ty: Ty) -> LocalId {
        let id = LocalId(u32::try_from(self.locals.len()).unwrap_or(u32::MAX));
        self.locals.push(Local {
            name: name.to_owned(),
            ty,
        });
        id
    }

    fn ty(&self, local: LocalId) -> Ty {
        usize::try_from(local.0)
            .ok()
            .and_then(|i| self.locals.get(i))
            .map_or(Ty::Void, |l| l.ty)
    }

    fn read(&self, local: LocalId) -> Expr {
        Expr {
            kind: ExprKind::Local(local),
            ty: self.ty(local),
        }
    }

    /// A call of the scanner on the cursor.
    fn scan(&self, f: RuntimeFn, mut args: Vec<Expr>, ty: Ty) -> Expr {
        args.insert(0, borrowed(self.cursor));
        Expr {
            kind: ExprKind::Buf(BufOp::Runtime(f), args),
            ty,
        }
    }

    fn effect(&self, f: RuntimeFn, args: Vec<Expr>) -> Stmt {
        Stmt::Expr(self.scan(f, args, Ty::Void))
    }

    fn failed(&self) -> Expr {
        self.scan(RuntimeFn::JsonFailed, Vec::new(), Ty::Bool)
    }

    fn eat(&self, ch: u8) -> Expr {
        self.scan(
            RuntimeFn::JsonEat,
            vec![int(i64::from(ch), Ty::I32)],
            Ty::Bool,
        )
    }
}

fn int(v: i64, ty: Ty) -> Expr {
    Expr {
        kind: ExprKind::Const(Const::Int(v)),
        ty,
    }
}

fn float(v: f64) -> Expr {
    Expr {
        kind: ExprKind::Const(Const::Float(v)),
        ty: Ty::F64,
    }
}

fn boolean(v: bool) -> Expr {
    Expr {
        kind: ExprKind::Const(Const::Bool(v)),
        ty: Ty::Bool,
    }
}

fn not(e: Expr) -> Expr {
    Expr {
        kind: ExprKind::Unary(UnOp::Not, Box::new(e)),
        ty: Ty::Bool,
    }
}

fn when(cond: Expr, then: Vec<Stmt>, otherwise: Vec<Stmt>) -> Stmt {
    Stmt::If {
        cond,
        then,
        otherwise,
    }
}

/// A field of a structure being read: its name, its type, its leaves, and
/// the local that says it was seen, when it is required.
type Field = (String, CheckTy, Vec<LocalId>, Option<LocalId>);

/// The largest integer a `f64` holds exactly, `2^53 - 1`, which bounds an
/// `i64` read from JSON as the managed module's `Number.isSafeInteger` does.
const SAFE: f64 = 9_007_199_254_740_991.0;

impl Lowering<'_> {
    /// `T.fromJson(text)` or `x.toJson()` when the prototype is on: a call of
    /// the reader or the writer of its type; none for another call.
    pub(super) fn json_call(
        &mut self,
        state: &mut FnState,
        id: ExprId,
        base: ExprId,
        args: &[ExprId],
        mode: Mode,
    ) -> Option<Vec<Expr>> {
        let call = self.analysis.json_calls.get(&id).cloned()?;
        if !proto_on() {
            return None;
        }
        let span = self.ast.expr(id).span;
        let (generated, value) = match call {
            perasc_check::JsonCall::From(ty) => {
                let text = *args.first()?;
                (self.json_reader(&ty), text)
            }
            perasc_check::JsonCall::To(ty) => (self.json_writer(&ty), base),
        };
        let function = match generated {
            Ok(function) => function,
            Err(feature) => {
                self.unsupported(span, feature);
                return Some(Vec::new());
            }
        };
        let operands = self.value_as(state, value, Mode::Borrow);
        let values = self.call_results(state, function, operands, &[]);
        Some(Self::fresh(state, values, mode))
    }

    /// The reader of `T.fromJson` for `ty`, generated once per type, or the
    /// feature it does not read yet.
    pub(super) fn json_reader(&mut self, ty: &CheckTy) -> Result<FnId, &'static str> {
        if let Some(&id) = self.json_readers.get(ty) {
            return Ok(id);
        }
        let result = CheckTy::Result(Box::new(ty.clone()), Box::new(CheckTy::String));
        let leaves: Vec<Ty> = self.leaves(&result)?.into_iter().map(|(_, t)| t).collect();
        let mut g = Gen {
            locals: Vec::new(),
            pre: Vec::new(),
            post: Vec::new(),
            texts: HashMap::new(),
            cursor: LocalId(0),
        };
        let text = g.local("text", Ty::Borrowed);
        g.cursor = g.local("cursor", Ty::Owned);
        let value: Vec<LocalId> = self
            .leaves(ty)?
            .into_iter()
            .map(|(path, t)| g.local(&format!("value_{path}"), t))
            .collect();
        let err = g.local("err", Ty::Owned);
        let tag = g.local("tag", Ty::I32);
        let pieces = self.json_text(&mut g, PIECES);
        let mut body = vec![Stmt::Set(
            g.cursor,
            Expr {
                kind: ExprKind::Buf(
                    BufOp::Runtime(RuntimeFn::JsonOpen),
                    vec![g.read(text), pieces],
                ),
                ty: Ty::Owned,
            },
        )];
        body.extend(self.json_read(&mut g, ty, &value)?);
        body.push(g.effect(RuntimeFn::JsonEnd, Vec::new()));
        let error = g.scan(RuntimeFn::JsonError, Vec::new(), Ty::Owned);
        let empty = Expr {
            kind: ExprKind::Buf(BufOp::New(crate::Elem::U8), vec![int(0, Ty::I32)]),
            ty: Ty::Owned,
        };
        body.push(when(
            g.failed(),
            vec![Stmt::Set(tag, int(1, Ty::I32)), Stmt::Set(err, error)],
            vec![Stmt::Set(tag, int(0, Ty::I32)), Stmt::Set(err, empty)],
        ));
        body.push(Stmt::Release(g.cursor));
        let mut out = vec![g.read(tag)];
        for &leaf in value.iter().chain([&err]) {
            out.push(if g.ty(leaf) == Ty::Owned {
                Expr {
                    kind: ExprKind::Move(leaf),
                    ty: Ty::Owned,
                }
            } else {
                g.read(leaf)
            });
        }
        let mut all = std::mem::take(&mut g.pre);
        all.extend(body);
        all.extend(std::mem::take(&mut g.post));
        all.push(Stmt::ReturnMany(out));
        let id = FnId(self.job_base + u32::try_from(self.jobs.len()).unwrap_or(u32::MAX));
        self.jobs.push(Function {
            name: format!("json_from__{}", self.jobs.len()),
            exported: false,
            job: false,
            param_count: 1,
            locals: g.locals,
            ret: leaves.first().copied().unwrap_or(Ty::I32),
            more: leaves.iter().skip(1).copied().collect(),
            shape: None,
            body: all,
        });
        self.results.insert(id, leaves);
        self.json_readers.insert(ty.clone(), id);
        Ok(id)
    }

    /// A literal only read: below the heap while there is room, else made
    /// at the start of the reader and released at its end.
    fn json_text(&mut self, g: &mut Gen, text: &str) -> Expr {
        if let Some(e) = g.texts.get(text) {
            return e.clone();
        }
        let bytes = text.as_bytes().to_vec();
        let index = self
            .data
            .iter()
            .position(|d| *d == bytes)
            .unwrap_or_else(|| {
                self.data.push(bytes);
                self.data.len() - 1
            });
        let segment = u32::try_from(index).unwrap_or(u32::MAX);
        let e = if let Some(at) = self.static_literal(index) {
            Expr {
                kind: ExprKind::Buf(BufOp::Static(segment, at), Vec::new()),
                ty: Ty::Borrowed,
            }
        } else {
            let local = g.local("literal", Ty::Owned);
            g.pre.push(Stmt::Set(
                local,
                Expr {
                    kind: ExprKind::Buf(BufOp::Literal(segment), Vec::new()),
                    ty: Ty::Owned,
                },
            ));
            g.post.push(Stmt::Release(local));
            borrowed(local)
        };
        g.texts.insert(text.to_owned(), e.clone());
        e
    }

    /// The statements that read a value of `ty` at the cursor into
    /// `targets`, its leaves, empty before: they are all set afterwards,
    /// whatever the text, to what was read or to zero.
    fn json_read(
        &mut self,
        g: &mut Gen,
        ty: &CheckTy,
        targets: &[LocalId],
    ) -> Result<Vec<Stmt>, &'static str> {
        let target = targets.first().copied().unwrap_or(LocalId(0));
        Ok(match ty {
            CheckTy::Int(kind) => {
                let what = match kind {
                    IntTy::I64 => "an integer".to_owned(),
                    IntTy::U64 => return Err("json-u64"),
                    k => {
                        let (lo, hi) = int_range(*k);
                        format!("an integer from {lo} to {hi}")
                    }
                };
                let what = self.json_text(g, &what);
                // The range goes as a code, `(i32, i32, i32) -> f64` being a
                // signature the runtime has already: a new one would be kept
                // in every module (`link.rs` keeps the runtime's types whole).
                let read = g.scan(
                    RuntimeFn::JsonInt,
                    vec![what, int(int_code(*kind), Ty::I32)],
                    Ty::F64,
                );
                // A `u32` above `i32`'s range goes through an `i64`.
                let value = if *kind == IntTy::U32 {
                    convert(convert(read, Ty::I64), Ty::I32)
                } else {
                    convert(read, g.ty(target))
                };
                vec![Stmt::Set(target, value)]
            }
            CheckTy::Float(f) => {
                let what = self.json_text(g, "a number");
                let read = g.scan(RuntimeFn::JsonFloat, vec![what], Ty::F64);
                let value = if *f == FloatTy::F32 {
                    convert(read, Ty::F32)
                } else {
                    read
                };
                vec![Stmt::Set(target, value)]
            }
            CheckTy::Bool => {
                let what = self.json_text(g, "true or false");
                vec![Stmt::Set(
                    target,
                    g.scan(RuntimeFn::JsonBool, vec![what], Ty::Bool),
                )]
            }
            CheckTy::String => {
                let what = self.json_text(g, "a string");
                vec![Stmt::Set(
                    target,
                    g.scan(RuntimeFn::JsonStr, vec![what], Ty::Owned),
                )]
            }
            CheckTy::Option(inner) => {
                let some = target;
                let rest = targets.get(1..).unwrap_or_default();
                let mut none = vec![Stmt::Set(some, boolean(false))];
                for (&t, z) in rest.iter().zip(self.zero_value(inner)) {
                    none.push(Stmt::Set(t, z));
                }
                let mut read = vec![Stmt::Set(some, boolean(true))];
                read.extend(self.json_read(g, inner, rest)?);
                vec![when(
                    g.scan(RuntimeFn::JsonNull, Vec::new(), Ty::Bool),
                    none,
                    read,
                )]
            }
            CheckTy::Struct(id, _) => self.json_struct(g, id.0, targets)?,
            CheckTy::Array(inner) => self.json_array(g, ty, inner, targets)?,
            CheckTy::Enum(id, _) => self.json_enum(g, id.0, target)?,
            _ => return Err("json-type"),
        })
    }

    /// A structure: its fields in any order, an unknown key skipped, the
    /// last of a key read twice kept, an option missing `None`.
    /// The key of a member read: by L1, the field it names found at once,
    /// `-2` ending the object; otherwise the key kept for the chain.
    fn json_key(
        &mut self,
        g: &mut Gen,
        fields: &[(String, CheckTy)],
        keyed: Option<(LocalId, LocalId)>,
    ) -> Vec<Stmt> {
        let Some((key, hint)) = keyed else {
            return vec![when(
                not(g.scan(RuntimeFn::JsonKey, Vec::new(), Ty::Bool)),
                vec![Stmt::Break],
                Vec::new(),
            )];
        };
        let mut names = String::new();
        for (name, _) in fields {
            names.push(char::from(u8::try_from(name.len()).unwrap_or(0)));
            names.push_str(name);
        }
        let names = self.json_text(g, &names);
        vec![
            Stmt::Set(
                key,
                g.scan(RuntimeFn::JsonField, vec![names, g.read(hint)], Ty::I32),
            ),
            when(
                same(g.read(key), int(-2, Ty::I32)),
                vec![Stmt::Break],
                Vec::new(),
            ),
        ]
    }

    fn json_struct(
        &mut self,
        g: &mut Gen,
        id: usize,
        targets: &[LocalId],
    ) -> Result<Vec<Stmt>, &'static str> {
        let fields = self
            .analysis
            .structs
            .get(id)
            .map(|(_, f)| f.clone())
            .ok_or("struct")?;
        let mut out = Vec::new();
        // Every leaf starts at zero; a field read releases what it held.
        let mut parts = Vec::new();
        let mut at = 0;
        for (name, field) in &fields {
            let n = self.leaves(field)?.len();
            let mine = targets.get(at..at + n).ok_or("struct")?.to_vec();
            for (&t, z) in mine.iter().zip(self.zero_value(field)) {
                out.push(Stmt::Set(t, z));
            }
            let seen = (!matches!(field, CheckTy::Option(_))).then(|| {
                let s = g.local(&format!("seen_{name}"), Ty::Bool);
                out.push(Stmt::Set(s, boolean(false)));
                s
            });
            parts.push((name.clone(), field.clone(), mine, seen));
            at += n;
        }
        let which = g.local("field", Ty::I32);
        out.push(Stmt::Set(which, int(-1, Ty::I32)));
        // L1: the field of a key found by one call, from the field after
        // the last one read; a name of 128 bytes or more keeps the chain.
        let keyed = (lever('k') && fields.iter().all(|(n, _)| n.len() < 128)).then(|| {
            let key = g.local("key", Ty::I32);
            let hint = g.local("hint", Ty::I32);
            out.push(Stmt::Set(hint, int(0, Ty::I32)));
            (key, hint)
        });
        // The chain of keys, the last first.
        let skip = g.effect(RuntimeFn::JsonSkip, Vec::new());
        let mut chain = vec![skip];
        for (k, (name, field, mine, seen)) in parts.iter().enumerate().rev() {
            let mut arm = vec![Stmt::Set(
                which,
                int(i64::try_from(k).unwrap_or(0), Ty::I32),
            )];
            for &t in mine {
                if g.ty(t) == Ty::Owned {
                    arm.push(Stmt::Release(t));
                }
            }
            arm.extend(self.json_read(g, field, mine)?);
            if let Some(s) = seen {
                arm.push(Stmt::Set(*s, boolean(true)));
            }
            if let Some((_, hint)) = keyed {
                arm.push(Stmt::Set(hint, index(k + 1)));
            }
            let key = self.json_text(g, name);
            let is = if let Some((field, _)) = keyed {
                drop(key);
                same(g.read(field), index(k))
            } else {
                g.scan(RuntimeFn::JsonKeyIs, vec![key], Ty::Bool)
            };
            chain = vec![when(is, arm, chain)];
        }
        let an_object = self.json_text(g, "an object");
        let mut each = vec![Stmt::Set(which, int(-1, Ty::I32))];
        each.extend(self.json_key(g, &fields, keyed));
        each.extend(chain);
        if lever('e') {
            each.extend(next(g, b'}', an_object.clone()));
        } else {
            each.push(when(g.failed(), vec![Stmt::Break], Vec::new()));
            each.push(when(g.eat(b','), vec![Stmt::Continue], Vec::new()));
            each.push(when(
                not(g.eat(b'}')),
                vec![g.effect(RuntimeFn::JsonExpected, vec![an_object.clone()])],
                Vec::new(),
            ));
            each.push(Stmt::Break);
        }
        out.push(when(
            g.eat(b'{'),
            vec![when(
                not(g.eat(b'}')),
                vec![Stmt::Loop {
                    cond: None,
                    body: each,
                    step: Vec::new(),
                }],
                Vec::new(),
            )],
            vec![g.effect(RuntimeFn::JsonExpected, vec![an_object])],
        ));
        out.push(self.json_fields_end(g, &parts, which));
        Ok(out)
    }

    /// After a structure: a field that failed names itself in the path; else
    /// the first field required and not seen is missing.
    fn json_fields_end(&mut self, g: &mut Gen, parts: &[Field], which: LocalId) -> Stmt {
        let mut named = Vec::new();
        for (k, (name, ..)) in parts.iter().enumerate().rev() {
            let key = self.json_text(g, name);
            named = vec![when(
                Expr {
                    kind: ExprKind::Binary(
                        BinOp::Eq,
                        Box::new(g.read(which)),
                        Box::new(int(i64::try_from(k).unwrap_or(0), Ty::I32)),
                    ),
                    ty: Ty::Bool,
                },
                vec![g.effect(RuntimeFn::JsonPathKey, vec![key])],
                named,
            )];
        }
        let mut missing = Vec::new();
        for (name, _, _, seen) in parts.iter().rev() {
            if let Some(s) = seen {
                let key = self.json_text(g, name);
                missing = vec![when(
                    not(g.read(*s)),
                    vec![g.effect(RuntimeFn::JsonMissing, vec![key])],
                    missing,
                )];
            }
        }
        when(g.failed(), named, missing)
    }

    /// An array: one column per leaf of its element, each element read into
    /// temporaries and pushed; an element that fails names its index.
    fn json_array(
        &mut self,
        g: &mut Gen,
        ty: &CheckTy,
        inner: &CheckTy,
        targets: &[LocalId],
    ) -> Result<Vec<Stmt>, &'static str> {
        let columns = self.columns(Some(ty)).ok_or("array-element")?;
        let mut out = Vec::new();
        for (&t, &elem) in targets.iter().zip(&columns) {
            out.push(Stmt::Set(
                t,
                Expr {
                    kind: ExprKind::Buf(BufOp::New(elem), vec![int(0, Ty::I32)]),
                    ty: Ty::Owned,
                },
            ));
        }
        let temps: Vec<LocalId> = self
            .leaves(inner)?
            .into_iter()
            .map(|(path, t)| g.local(&format!("item_{path}"), t))
            .collect();
        let index = g.local("index", Ty::I32);
        out.push(Stmt::Set(index, int(0, Ty::I32)));
        let an_array = self.json_text(g, "an array");
        let mut each = self.json_read(g, inner, &temps)?;
        for ((&column, &elem), &temp) in targets.iter().zip(&columns).zip(&temps) {
            let value = if g.ty(temp) == Ty::Owned {
                Expr {
                    kind: ExprKind::Move(temp),
                    ty: Ty::Owned,
                }
            } else {
                g.read(temp)
            };
            each.push(Stmt::Buf(
                BufStmt::Push(elem),
                vec![borrowed(column), value],
            ));
        }
        each.push(when(
            g.failed(),
            vec![
                g.effect(RuntimeFn::JsonPathIndex, vec![g.read(index)]),
                Stmt::Break,
            ],
            Vec::new(),
        ));
        each.push(Stmt::Set(
            index,
            Expr {
                kind: ExprKind::Binary(
                    BinOp::Add,
                    Box::new(g.read(index)),
                    Box::new(int(1, Ty::I32)),
                ),
                ty: Ty::I32,
            },
        ));
        if lever('e') {
            each.extend(next(g, b']', an_array.clone()));
        } else {
            each.push(when(g.eat(b','), vec![Stmt::Continue], Vec::new()));
            each.push(when(
                not(g.eat(b']')),
                vec![g.effect(RuntimeFn::JsonExpected, vec![an_array.clone()])],
                Vec::new(),
            ));
            each.push(Stmt::Break);
        }
        out.push(when(
            g.eat(b'['),
            vec![when(
                not(g.eat(b']')),
                vec![Stmt::Loop {
                    cond: None,
                    body: each,
                    step: Vec::new(),
                }],
                Vec::new(),
            )],
            vec![g.effect(RuntimeFn::JsonExpected, vec![an_array])],
        ));
        Ok(out)
    }

    /// An enumeration whose variants hold no data: its variant's name.
    fn json_enum(
        &mut self,
        g: &mut Gen,
        id: usize,
        tag: LocalId,
    ) -> Result<Vec<Stmt>, &'static str> {
        let variants = self
            .analysis
            .enums
            .get(id)
            .map(|(_, v)| v.clone())
            .ok_or("enum")?;
        if variants.iter().any(|(_, data)| !data.is_empty()) {
            return Err("json-enum-data");
        }
        let names: Vec<&str> = variants.iter().map(|(n, _)| n.as_str()).collect();
        let what = self.json_text(g, &format!("one of {}", names.join(", ")));
        let wrong = vec![g.effect(RuntimeFn::JsonExpected, vec![what])];
        let mut chain = wrong.clone();
        for (k, name) in names.iter().enumerate().rev() {
            let key = self.json_text(g, name);
            chain = vec![when(
                g.scan(RuntimeFn::JsonKeyIs, vec![key], Ty::Bool),
                vec![
                    Stmt::Set(tag, int(i64::try_from(k).unwrap_or(0), Ty::I32)),
                    g.effect(RuntimeFn::JsonTake, Vec::new()),
                ],
                chain,
            )];
        }
        Ok(vec![
            Stmt::Set(tag, int(0, Ty::I32)),
            when(
                g.scan(RuntimeFn::JsonName, Vec::new(), Ty::Bool),
                chain,
                wrong,
            ),
        ])
    }
}

/// L3: the end of a member or an element, one call: on to the next after a
/// `,`, out of the loop otherwise.
fn next(g: &mut Gen, close: u8, what: Expr) -> Vec<Stmt> {
    let step = g.local("next", Ty::I32);
    vec![
        Stmt::Set(
            step,
            g.scan(
                RuntimeFn::JsonNext,
                vec![int(i64::from(close), Ty::I32), what],
                Ty::I32,
            ),
        ),
        when(
            same(g.read(step), int(0, Ty::I32)),
            vec![Stmt::Continue],
            Vec::new(),
        ),
        Stmt::Break,
    ]
}

fn convert(e: Expr, ty: Ty) -> Expr {
    if e.ty == ty {
        return e;
    }
    Expr {
        kind: ExprKind::Convert(Box::new(e)),
        ty,
    }
}

/// The range of an integer type the managed module checks (decision 0038).
const fn int_range(kind: IntTy) -> (f64, f64) {
    match kind {
        IntTy::I8 => (-128.0, 127.0),
        IntTy::I16 => (-32_768.0, 32_767.0),
        IntTy::U8 => (0.0, 255.0),
        IntTy::U16 => (0.0, 65_535.0),
        IntTy::U32 => (0.0, 4_294_967_295.0),
        IntTy::I32 | IntTy::I64 | IntTy::U64 => (-2_147_483_648.0, 2_147_483_647.0),
    }
}

/// The code of an integer type `json_int` takes, its range read from
/// [`int_range`] (`SAFE` for an `i64`): 0 `i32`, 1 `i8`, 2 `i16`, 3 `u8`,
/// 4 `u16`, 5 `u32`, 6 `i64`.
const fn int_code(kind: IntTy) -> i64 {
    match kind {
        IntTy::I8 => 1,
        IntTy::I16 => 2,
        IntTy::U8 => 3,
        IntTy::U16 => 4,
        IntTy::U32 => 5,
        IntTy::I64 => 6,
        IntTy::I32 | IntTy::U64 => 0,
    }
}

/// The range of `json_int`'s code, as the runtime reads it.
pub(crate) const fn code_range(code: i32) -> (f64, f64) {
    match code {
        1 => int_range(IntTy::I8),
        2 => int_range(IntTy::I16),
        3 => int_range(IntTy::U8),
        4 => int_range(IntTy::U16),
        5 => int_range(IntTy::U32),
        6 => (-SAFE, SAFE),
        _ => int_range(IntTy::I32),
    }
}

/// What [`Lowering::json_write`] appends to the text being written.
fn append(g: &Gen, text: Expr) -> Stmt {
    Stmt::Buf(
        BufStmt::Append(crate::Elem::U8),
        vec![borrowed(g.cursor), text],
    )
}

impl Lowering<'_> {
    /// The writer of `x.toJson()` for `ty`, generated once per type: its
    /// parameters are the value's leaves, its buffers lent; it gives a new
    /// string, as the managed module's `JSON.stringify` writes it.
    pub(super) fn json_writer(&mut self, ty: &CheckTy) -> Result<FnId, &'static str> {
        if let Some(&id) = self.json_writers.get(ty) {
            return Ok(id);
        }
        let mut g = Gen {
            locals: Vec::new(),
            pre: Vec::new(),
            post: Vec::new(),
            texts: HashMap::new(),
            cursor: LocalId(0),
        };
        let params: Vec<Expr> = self
            .leaves(ty)?
            .into_iter()
            .map(|(path, t)| {
                let t = if t == Ty::Owned { Ty::Borrowed } else { t };
                let local = g.local(&format!("value_{path}"), t);
                g.read(local)
            })
            .collect();
        let param_count = u32::try_from(params.len()).unwrap_or(u32::MAX);
        g.cursor = g.local("out", Ty::Owned);
        let mut body = vec![Stmt::Set(
            g.cursor,
            Expr {
                kind: ExprKind::Buf(BufOp::New(crate::Elem::U8), vec![int(64, Ty::I32)]),
                ty: Ty::Owned,
            },
        )];
        body.extend(self.json_write(&mut g, ty, &params)?);
        let mut all = std::mem::take(&mut g.pre);
        all.extend(body);
        all.extend(std::mem::take(&mut g.post));
        all.push(Stmt::Return(Some(Expr {
            kind: ExprKind::Move(g.cursor),
            ty: Ty::Owned,
        })));
        let id = FnId(self.job_base + u32::try_from(self.jobs.len()).unwrap_or(u32::MAX));
        self.jobs.push(Function {
            name: format!("json_to__{}", self.jobs.len()),
            exported: false,
            job: false,
            param_count,
            locals: g.locals,
            ret: Ty::Owned,
            more: Vec::new(),
            shape: None,
            body: all,
        });
        self.results.insert(id, vec![Ty::Owned]);
        self.json_writers.insert(ty.clone(), id);
        Ok(id)
    }

    /// The statements that append the value of `ty` whose leaves are
    /// `values` to the text being written.
    fn json_write(
        &mut self,
        g: &mut Gen,
        ty: &CheckTy,
        values: &[Expr],
    ) -> Result<Vec<Stmt>, &'static str> {
        let value = values.first().cloned().unwrap_or_else(|| int(0, Ty::I32));
        Ok(match ty {
            // An `i64` as JavaScript's `Number` of it, an `f32` as JavaScript
            // holds it: each as an `f64`.
            CheckTy::Int(IntTy::I64) | CheckTy::Float(_) => {
                self.json_number(g, convert(value, Ty::F64))
            }
            CheckTy::Int(IntTy::U64) => return Err("json-u64"),
            CheckTy::Int(kind) => {
                let wide = if *kind == IntTy::U32 {
                    Expr {
                        kind: ExprKind::Unary(UnOp::ConvertU, Box::new(value)),
                        ty: Ty::I64,
                    }
                } else {
                    convert(value, Ty::I64)
                };
                vec![Stmt::Expr(g.scan(
                    RuntimeFn::FmtIntAppend,
                    vec![wide],
                    Ty::Void,
                ))]
            }
            CheckTy::Bool => {
                let yes = self.json_text(g, "true");
                let no = self.json_text(g, "false");
                vec![when(value, vec![append(g, yes)], vec![append(g, no)])]
            }
            CheckTy::String => vec![Stmt::Expr(g.scan(
                RuntimeFn::JsonQuote,
                vec![value],
                Ty::Void,
            ))],
            CheckTy::Option(inner) => {
                let null = self.json_text(g, "null");
                let some = self.json_write(g, inner, values.get(1..).unwrap_or_default())?;
                vec![when(value, some, vec![append(g, null)])]
            }
            CheckTy::Struct(id, _) => {
                let fields = self
                    .analysis
                    .structs
                    .get(id.0)
                    .map(|(_, f)| f.clone())
                    .ok_or("struct")?;
                let mut out = Vec::new();
                let mut at = 0;
                for (i, (name, field)) in fields.iter().enumerate() {
                    let n = self.leaves(field)?.len();
                    let open = if i == 0 { "{" } else { "," };
                    let key = self.json_text(g, &format!("{open}\"{name}\":"));
                    out.push(append(g, key));
                    out.extend(self.json_write(
                        g,
                        field,
                        values.get(at..at + n).ok_or("struct")?,
                    )?);
                    at += n;
                }
                let close = self.json_text(g, if fields.is_empty() { "{}" } else { "}" });
                out.push(append(g, close));
                out
            }
            CheckTy::Array(inner) => self.json_write_array(g, ty, inner, values)?,
            CheckTy::Enum(id, _) => {
                let variants = self
                    .analysis
                    .enums
                    .get(id.0)
                    .map(|(_, v)| v.clone())
                    .ok_or("enum")?;
                if variants.iter().any(|(_, data)| !data.is_empty()) {
                    return Err("json-enum-data");
                }
                let mut chain = Vec::new();
                for (k, (name, _)) in variants.iter().enumerate().rev() {
                    let text = self.json_text(g, &format!("\"{name}\""));
                    chain = vec![when(
                        Expr {
                            kind: ExprKind::Binary(
                                BinOp::Eq,
                                Box::new(value.clone()),
                                Box::new(int(i64::try_from(k).unwrap_or(0), Ty::I32)),
                            ),
                            ty: Ty::Bool,
                        },
                        vec![append(g, text)],
                        chain,
                    )];
                }
                chain
            }
            _ => return Err("json-type"),
        })
    }

    /// A number as `JSON.stringify` writes it: as JavaScript's `String`, by
    /// the host, and `null` when it is not finite.
    fn json_number(&mut self, g: &mut Gen, value: Expr) -> Vec<Stmt> {
        let x = g.local("number", Ty::F64);
        let text = g.local("digits", Ty::Owned);
        let null = self.json_text(g, "null");
        let finite = Expr {
            kind: ExprKind::Binary(
                BinOp::Eq,
                Box::new(Expr {
                    kind: ExprKind::Binary(BinOp::Sub, Box::new(g.read(x)), Box::new(g.read(x))),
                    ty: Ty::F64,
                }),
                Box::new(float(0.0)),
            ),
            ty: Ty::Bool,
        };
        vec![
            Stmt::Set(x, value),
            when(
                finite,
                vec![
                    Stmt::Set(
                        text,
                        Expr {
                            kind: ExprKind::Buf(
                                BufOp::Runtime(RuntimeFn::FmtFloat),
                                vec![g.read(x), int(0, Ty::I32)],
                            ),
                            ty: Ty::Owned,
                        },
                    ),
                    append(g, borrowed(text)),
                    Stmt::Release(text),
                ],
                vec![append(g, null)],
            ),
        ]
    }

    /// An array: `[`, each element read from its columns, `]`.
    fn json_write_array(
        &mut self,
        g: &mut Gen,
        ty: &CheckTy,
        inner: &CheckTy,
        columns: &[Expr],
    ) -> Result<Vec<Stmt>, &'static str> {
        let elems = self.columns(Some(ty)).ok_or("array-element")?;
        let first = columns.first().cloned().ok_or("array-element")?;
        let i = g.local("index", Ty::I32);
        let n = g.local("count", Ty::I32);
        let comma = self.json_text(g, ",");
        let open = self.json_text(g, "[");
        let close = self.json_text(g, "]");
        let items: Vec<Expr> = columns
            .iter()
            .zip(&elems)
            .map(|(column, &elem)| Expr {
                kind: ExprKind::Buf(BufOp::Get(elem), vec![column.clone(), g.read(i)]),
                ty: elem.ty(),
            })
            .collect();
        let mut each = vec![when(
            Expr {
                kind: ExprKind::Binary(BinOp::Gt, Box::new(g.read(i)), Box::new(int(0, Ty::I32))),
                ty: Ty::Bool,
            },
            vec![append(g, comma)],
            Vec::new(),
        )];
        each.extend(self.json_write(g, inner, &items)?);
        Ok(vec![
            append(g, open),
            Stmt::Set(i, int(0, Ty::I32)),
            Stmt::Set(
                n,
                Expr {
                    kind: ExprKind::Buf(BufOp::Len, vec![first]),
                    ty: Ty::I32,
                },
            ),
            Stmt::Loop {
                cond: Some(Expr {
                    kind: ExprKind::Binary(BinOp::Lt, Box::new(g.read(i)), Box::new(g.read(n))),
                    ty: Ty::Bool,
                }),
                body: each,
                step: vec![Stmt::Set(
                    i,
                    Expr {
                        kind: ExprKind::Binary(
                            BinOp::Add,
                            Box::new(g.read(i)),
                            Box::new(int(1, Ty::I32)),
                        ),
                        ty: Ty::I32,
                    },
                )],
            },
            append(g, close),
        ])
    }
}
