//! `xs.map((x, i) => …)` and the others whose arrow takes the index (decision
//! 0088, i1): the loop itself, before the statement, where an engine would
//! call a function at each element.

use perasc_check::ty::Ty;
use perasc_syntax::ast::{ExprId, ExprKind, LambdaBody};

use crate::Module;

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
        let (out, n) = (self.temp(), self.temp());
        self.line(format!("let {out} = {start};"));
        self.line(format!("const {n} = {xs}.length;"));
        let x = self.declare(x.span, self.ast.name(x.symbol));
        let i = self.declare(i.span, self.ast.name(i.symbol));
        self.line(format!("for (let {i} = 0; {i} < {n}; {i}++) {{"));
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
}
