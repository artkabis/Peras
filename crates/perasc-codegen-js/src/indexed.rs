//! `xs.map((x, i) => …)` and the others whose arrow takes the index (decision
//! 0088, i1): the loop itself, before the statement, where an engine would
//! call a function at each element. And the arrays filled at once.

use perasc_check::ty::Ty;
use perasc_syntax::ast::{ExprId, ExprKind, LambdaBody};

use crate::Module;
use crate::expr::settled;
use crate::methods::shallow;

impl Module<'_> {
    /// The call written as a loop, its result in a temporary; `None` when the
    /// arrow takes no index or holds statements.
    pub(crate) fn indexed(&mut self, base: ExprId, name: &str, args: &[ExprId]) -> Option<String> {
        let Ty::Array(element) = self.ty(base) else {
            return None;
        };
        let ExprKind::Lambda {
            params,
            body: LambdaBody::Expr(body),
            ..
        } = &self.ast.expr(*args.first()?).kind
        else {
            return None;
        };
        let [(x, _), (i, _)] = &params[..] else {
            return None;
        };
        let start = match name {
            "map" | "filter" => "[]",
            "find" => "undefined",
            "findIndex" => "-1",
            "some" => "false",
            "every" => "true",
            _ => return None,
        };
        let xs = self.expr(base);
        let xs = self.repeatable(xs);
        let out = self.temp();
        self.line(format!("let {out} = {start};"));
        // `| 0` keeps the index an integer to an engine: with `i++`, a loop
        // that keeps it takes a quarter more time. The length read at each turn is how an engine knows `xs[i]` to be
        // there; read once when a call could change it.
        let mut n = format!("{xs}.length");
        if !self.calls_nothing(*body) {
            n = self.spill(n);
        }
        let x = self.declare(x.span, self.ast.name(x.symbol));
        let i = self.declare(i.span, self.ast.name(i.symbol));
        self.line(format!(
            "for (let {i} = 0; {i} < {n}; {i} = ({i} + 1) | 0) {{"
        ));
        self.current.depth += 1;
        self.line(format!("const {x} = {xs}[{i}];"));
        let outer = std::mem::replace(&mut self.current.in_lambda, true);
        let value = self.taken(*body);
        self.current.in_lambda = outer;
        let line = match name {
            "map" => format!("{out}.push({value});"),
            "filter" => format!("if ({value}) {out}.push({x});"),
            "every" => format!("if (!{value}) {{ {out} = false; break; }}"),
            _ => {
                let found = match name {
                    "find" => &x,
                    "findIndex" => &i,
                    _ => "true",
                };
                format!("if ({value}) {{ {out} = {found}; break; }}")
            }
        };
        self.line(line);
        self.current.depth -= 1;
        self.line("}");
        Some(match name {
            "filter" => self.taken_elements(&element, out),
            "find" if self.copies(&element) => self.copy_of(&Ty::Option(element), &out, 1),
            _ => out,
        })
    }

    /// `new Array(n).fill(value)` and `Array.from({ length: n }, f)`.
    pub(crate) fn array_made(&mut self, id: ExprId) -> Option<String> {
        let (n, value, from) = self.ast.array_made(id)?;
        let Ty::Array(element) = self.ty(id) else {
            return None;
        };
        let values = self.exprs(&[n, value]);
        let [n, value] = &values[..] else {
            return None;
        };
        if from {
            return Some(format!("{}({n}, {value})", self.helper("$make")));
        }
        if !shallow(&element) {
            let value = self.spill(value.clone());
            let copy = self.copy_of(&element, &value, 0);
            return Some(format!("{}({n}, () => {copy})", self.helper("$make")));
        }
        // A few places, written out: no loop, no growth.
        Some(match n.parse::<usize>() {
            Ok(n) if n <= 16 && settled(value) => format!("[{}]", vec![&**value; n].join(", ")),
            _ => format!("{}({n}, {value})", self.helper("$fill")),
        })
    }
}
