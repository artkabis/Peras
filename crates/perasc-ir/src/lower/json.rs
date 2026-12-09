//! `T.fromJson(text)` in an owned module, decision 0067's option j1w
//! (prototype, behind `PERAS_PROTO_JSON_OWNED=j1w`): a reader generated for
//! each type, which walks the text once with the runtime's `json_*` scanner
//! and writes each leaf of the value where the layout keeps it, with the
//! messages of the managed module's j1 (decision 0038).

use std::collections::HashMap;

use perasc_check::ty::{FloatTy, IntTy, Ty as CheckTy};

use super::Lowering;
use super::heap::borrowed;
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
                let (lo, hi, what) = match kind {
                    IntTy::I64 => (-SAFE, SAFE, "an integer".to_owned()),
                    IntTy::U64 => return Err("json-u64"),
                    k => {
                        let (lo, hi) = int_range(*k);
                        (lo, hi, format!("an integer from {lo} to {hi}"))
                    }
                };
                let what = self.json_text(g, &what);
                let read = g.scan(
                    RuntimeFn::JsonInt,
                    vec![what, float(lo), float(hi)],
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
            let key = self.json_text(g, name);
            chain = vec![when(
                g.scan(RuntimeFn::JsonKeyIs, vec![key], Ty::Bool),
                arm,
                chain,
            )];
        }
        let an_object = self.json_text(g, "an object");
        let mut each = vec![
            Stmt::Set(which, int(-1, Ty::I32)),
            when(
                not(g.scan(RuntimeFn::JsonKey, Vec::new(), Ty::Bool)),
                vec![Stmt::Break],
                Vec::new(),
            ),
        ];
        each.extend(chain);
        each.push(when(g.failed(), vec![Stmt::Break], Vec::new()));
        each.push(when(g.eat(b','), vec![Stmt::Continue], Vec::new()));
        each.push(when(
            not(g.eat(b'}')),
            vec![g.effect(RuntimeFn::JsonExpected, vec![an_object.clone()])],
            Vec::new(),
        ));
        each.push(Stmt::Break);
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
        each.push(when(g.eat(b','), vec![Stmt::Continue], Vec::new()));
        each.push(when(
            not(g.eat(b']')),
            vec![g.effect(RuntimeFn::JsonExpected, vec![an_array.clone()])],
            Vec::new(),
        ));
        each.push(Stmt::Break);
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
