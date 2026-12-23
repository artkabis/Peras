//! Decision 0078: vectors written by hand in a managed module. JavaScript
//! has no vectors: each one is split at compile time into its lanes, one
//! JavaScript variable or temporary each, nothing allocated. Every lane is
//! computed as WebAssembly's SIMD computes it: an `f32` rounded at each
//! step (`Math.fround`), an `i32` wrapped, `min` and `max` of floats giving
//! NaN when either lane is and -0 below +0. A vector given to or returned by
//! a function, or held in a field or an element, is left out (E0900).

use perasc_check::ty::{Ty, VecTy};
use perasc_syntax::ast::{AssignOp, BinaryOp, ExprId, ExprKind, Stmt, StmtKind, UnaryOp};

use crate::Module;

impl Module<'_> {
    fn vector_shape(&self, id: ExprId) -> Option<VecTy> {
        match self.ty(id) {
            Ty::Vector(v) => Some(v),
            _ => None,
        }
    }

    /// The JavaScript name of lane `k` of a vector variable.
    pub(crate) fn lane_name(name: &str, k: usize) -> String {
        format!("{name}$v{k}")
    }

    /// A lane's value, made a temporary.
    fn settle_lane(&mut self, js: &str) -> String {
        let t = self.temp();
        self.line(format!("const {t} = {js};"));
        t
    }

    fn zeros(&mut self, shape: VecTy, id: ExprId, what: &'static str) -> Vec<String> {
        let span = self.ast.expr(id).span;
        self.unsupported(span, what);
        vec!["0".to_owned(); shape.lanes() as usize]
    }

    /// The lanes of a vector expression, each a name or a temporary.
    pub(crate) fn lanes(&mut self, id: ExprId) -> Vec<String> {
        let Some(shape) = self.vector_shape(id) else {
            return Vec::new();
        };
        let n = shape.lanes() as usize;
        match self.ast.expr(id).kind.clone() {
            ExprKind::Paren(inner) => self.lanes(inner),
            ExprKind::Name(_) => match self.bound(id) {
                Some((binding, perasc_check::NameKind::Local))
                    if self.vector_locals.contains(&binding) =>
                {
                    let name = self.variable(binding);
                    (0..n).map(|k| Self::lane_name(&name, k)).collect()
                }
                _ => self.zeros(shape, id, "vector"),
            },
            ExprKind::Binary { op, lhs, rhs } => {
                let a = self.lanes(lhs);
                if matches!(op, BinaryOp::Shl | BinaryOp::Shr) {
                    let count = self.expr(rhs);
                    let count = self.settle_lane(&count);
                    let symbol = if op == BinaryOp::Shl { "<<" } else { ">>" };
                    return a
                        .iter()
                        .map(|x| self.settle_lane(&format!("({x} {symbol} {count})")))
                        .collect();
                }
                let b = self.lanes(rhs);
                a.iter()
                    .zip(&b)
                    .map(|(x, y)| {
                        let js = lane_binary(shape, op, x, y);
                        self.settle_lane(&js)
                    })
                    .collect()
            }
            ExprKind::Unary {
                op: UnaryOp::Neg,
                operand,
            } => {
                let a = self.lanes(operand);
                a.iter()
                    .map(|x| {
                        let js = if shape == VecTy::I32x4 {
                            format!("((-{x}) | 0)")
                        } else {
                            format!("(-{x})")
                        };
                        self.settle_lane(&js)
                    })
                    .collect()
            }
            ExprKind::Call { callee, args, .. } => self.vector_call(id, shape, callee, &args),
            _ => self.zeros(shape, id, "vector"),
        }
    }
    /// `f32x4.select(mask, a, b)`: a lane of `a` where the mask's is not
    /// zero, of `b` elsewhere (decision 0078).
    fn lane_select(&mut self, args: &[ExprId], n: usize) -> Vec<String> {
        let [mask, a, b] = args else {
            return vec!["0".to_owned(); n];
        };
        let (m, a, b) = (self.lanes(*mask), self.lanes(*a), self.lanes(*b));
        (0..n)
            .map(|k| {
                let pick = |v: &[String]| v.get(k).cloned().unwrap_or_default();
                let js = format!("({} !== 0 ? {} : {})", pick(&m), pick(&a), pick(&b));
                self.settle_lane(&js)
            })
            .collect()
    }

    /// A method of a vector computed lane by lane (decision 0078): a
    /// comparison, all ones (-1) or zero; a conversion between `f32x4` and
    /// `i32x4`; `abs` and `sqrt`, an `i32`'s absolute value wrapping, an
    /// `f32`'s root rounded to `f32`. `None` for another method.
    fn lane_method(&mut self, base: ExprId, method: &str, args: &[ExprId]) -> Option<Vec<String>> {
        let own = self.vector_shape(base)?;
        let test = match method {
            "eq" => Some("==="),
            "ne" => Some("!=="),
            "lt" => Some("<"),
            "le" => Some("<="),
            "gt" => Some(">"),
            "ge" => Some(">="),
            _ => None,
        };
        if let (Some(test), Some(&other)) = (test, args.first()) {
            let (a, b) = (self.lanes(base), self.lanes(other));
            return Some(
                a.iter()
                    .zip(&b)
                    .map(|(x, y)| self.settle_lane(&format!("({x} {test} {y} ? -1 : 0)")))
                    .collect(),
            );
        }
        let lane = |f: &str, x: &str| -> String {
            match (own, method) {
                (VecTy::I32x4, "abs") => format!("({f}({x}) | 0)"),
                (VecTy::F32x4, "sqrt") => format!("Math.fround({f}({x}))"),
                _ => format!("{f}({x})"),
            }
        };
        let f = match method {
            "toI32x4" => self.helper("$vtrunc"),
            "toF32x4" => "Math.fround",
            "abs" => "Math.abs",
            "sqrt" => "Math.sqrt",
            _ => return None,
        };
        Some(
            self.lanes(base)
                .iter()
                .map(|x| self.settle_lane(&lane(f, x)))
                .collect(),
        )
    }

    fn vector_call(
        &mut self,
        id: ExprId,
        shape: VecTy,
        callee: ExprId,
        args: &[ExprId],
    ) -> Vec<String> {
        let n = shape.lanes() as usize;
        match self.ast.expr(callee).kind.clone() {
            // `f32x4(a, b, c, d)`.
            ExprKind::Name(_) if self.bound(callee).is_none() => args
                .iter()
                .map(|&a| {
                    let js = self.expr(a);
                    self.settle_lane(&js)
                })
                .collect(),
            ExprKind::Field { base, name } => {
                let method = self.ast.name(name.symbol).to_owned();
                // `f32x4.splat(x)`.
                if method == "splat" && self.bound(base).is_none() {
                    let x = args
                        .first()
                        .map_or_else(|| "0".to_owned(), |&a| self.expr(a));
                    let x = self.settle_lane(&x);
                    return vec![x; n];
                }
                if method == "select" && self.bound(base).is_none() {
                    return self.lane_select(args, n);
                }
                if let Some(lanes) = self.lane_method(base, &method, args) {
                    return lanes;
                }
                if let Some(own) = self.vector_shape(base)
                    && matches!(method.as_str(), "min" | "max")
                    && let Some(&other) = args.first()
                {
                    let a = self.lanes(base);
                    let b = self.lanes(other);
                    let helper = match (own, method.as_str()) {
                        (VecTy::I32x4, "min") => "Math.min",
                        (VecTy::I32x4, _) => "Math.max",
                        (_, "min") => self.helper("$vmin"),
                        _ => self.helper("$vmax"),
                    };
                    return a
                        .iter()
                        .zip(&b)
                        .map(|(x, y)| self.settle_lane(&format!("{helper}({x}, {y})")))
                        .collect();
                }
                if matches!(method.as_str(), "vec4" | "vec2")
                    && let Some(&at) = args.first()
                {
                    let (array, index) = self.vector_place(base, at, n);
                    return (0..n)
                        .map(|k| self.settle_lane(&format!("{array}[{index} + {k}]")))
                        .collect();
                }
                self.zeros(shape, id, "vector")
            }
            _ => self.zeros(shape, id, "vector"),
        }
    }

    /// The array and the index of `xs.vec4(i)` or `xs.setVec4(i, v)`, the
    /// first lane and the last checked, in that order, as owned modules do.
    fn vector_place(&mut self, base: ExprId, at: ExprId, n: usize) -> (String, String) {
        let array = self.expr(base);
        let array = self.settle_lane(&array);
        let index = self.expr(at);
        let index = self.settle_lane(&index);
        let bounds = self.helper("$bounds");
        self.line(format!(
            "if ({index} >>> 0 >= {array}.length) {bounds}({index}, {array}.length);"
        ));
        let last = n - 1;
        self.line(format!(
            "if (({index} + {last}) >>> 0 >= {array}.length) {bounds}({index} + {last}, {array}.length);"
        ));
        (array, index)
    }

    /// `v.lane(k)`, `v.sum()`, or `xs.setVec4(i, v)`: what a vector gives
    /// that is not a vector. `None` when the call is none of them.
    pub(crate) fn vector_scalar(
        &mut self,
        id: ExprId,
        base: ExprId,
        method: &str,
        args: &[ExprId],
    ) -> Option<String> {
        if let Some(shape) = self.vector_shape(base) {
            let lanes = self.lanes(base);
            return Some(match method {
                "lane" => {
                    let k = args.first().and_then(|&a| match self.ast.expr(a).kind {
                        ExprKind::Int(k) => usize::try_from(k).ok(),
                        _ => None,
                    });
                    if let Some(lane) = k.and_then(|k| lanes.get(k)) {
                        lane.clone()
                    } else {
                        let span = self.ast.expr(id).span;
                        self.unsupported(span, "method");
                        "0".to_owned()
                    }
                }
                "sum" => {
                    let mut total = lanes.first().cloned().unwrap_or_else(|| "0".to_owned());
                    for lane in lanes.iter().skip(1) {
                        total = lane_binary(shape, BinaryOp::Add, &total, lane);
                    }
                    total
                }
                _ => return None,
            });
        }
        if !matches!(method, "setVec4" | "setVec2") {
            return None;
        }
        let (&at, &value) = (args.first()?, args.get(1)?);
        let n = if method == "setVec4" { 4 } else { 2 };
        let (array, index) = self.vector_place(base, at, n);
        let lanes = self.lanes(value);
        for (k, lane) in lanes.iter().enumerate() {
            self.line(format!("{array}[{index} + {k}] = {lane};"));
        }
        Some("undefined".to_owned())
    }

    /// `let v = …` of a vector: one variable a lane.
    pub(crate) fn vector_local(
        &mut self,
        binding: Option<usize>,
        name: &str,
        init: Option<ExprId>,
        shape: VecTy,
    ) {
        if let Some(binding) = binding {
            self.vector_locals.insert(binding);
        }
        let lanes = match init {
            Some(init) => self.lanes(init),
            None => vec!["0".to_owned(); shape.lanes() as usize],
        };
        let names: Vec<String> = lanes
            .iter()
            .enumerate()
            .map(|(k, lane)| format!("{} = {lane}", Self::lane_name(name, k)))
            .collect();
        self.line(format!("let {};", names.join(", ")));
    }

    /// `v = …` of a vector variable: each lane, computed before any is set.
    pub(crate) fn vector_assign(&mut self, target: ExprId, value: ExprId) -> bool {
        if self.vector_shape(target).is_none() {
            return false;
        }
        let Some((binding, perasc_check::NameKind::Local)) = self
            .bound(target)
            .filter(|(b, _)| self.vector_locals.contains(b))
        else {
            let span = self.ast.expr(target).span;
            self.unsupported(span, "vector");
            return true;
        };
        let name = self.variable(binding);
        let lanes = self.lanes(value);
        for (k, lane) in lanes.iter().enumerate() {
            self.line(format!("{} = {lane};", Self::lane_name(&name, k)));
        }
        true
    }

    /// A statement about a vector variable: its declaration, or an
    /// assignment of it; `false` for any other statement.
    pub(crate) fn vector_stmt(&mut self, stmt: &Stmt) -> bool {
        match &stmt.kind {
            StmtKind::Local(local) => {
                let Some(shape) = local.init.and_then(|init| self.vector_shape(init)) else {
                    return false;
                };
                let binding = self
                    .declared
                    .get(&(local.name.span.start, local.name.span.end))
                    .copied();
                let name = self.declare(local.name.span, self.ast.name(local.name.symbol));
                self.vector_local(binding, &name, local.init, shape);
                true
            }
            StmtKind::Assign { target, op, value } if self.vector_shape(*target).is_some() => {
                if matches!(op, AssignOp::Assign) {
                    self.vector_assign(*target, *value);
                } else {
                    let span = self.ast.expr(*target).span;
                    self.unsupported(span, "vector");
                }
                true
            }
            _ => false,
        }
    }
}

/// One lane of `a op b`, as WebAssembly computes it.
fn lane_binary(shape: VecTy, op: BinaryOp, a: &str, b: &str) -> String {
    let symbol = match op {
        BinaryOp::Add => "+",
        BinaryOp::Sub => "-",
        BinaryOp::Mul => "*",
        BinaryOp::Div => "/",
        BinaryOp::BitAnd => "&",
        BinaryOp::BitOr => "|",
        _ => "^",
    };
    match shape {
        VecTy::F32x4 => format!("Math.fround({a} {symbol} {b})"),
        VecTy::F64x2 => format!("({a} {symbol} {b})"),
        VecTy::I32x4 => match op {
            BinaryOp::Mul => format!("Math.imul({a}, {b})"),
            BinaryOp::Add | BinaryOp::Sub => format!("(({a} {symbol} {b}) | 0)"),
            _ => format!("({a} {symbol} {b})"),
        },
    }
}
