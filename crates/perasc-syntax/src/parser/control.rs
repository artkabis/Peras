//! Control flow: blocks, `if`, `while`, `for`, `for…of`, `break` and `continue`.
//!
//! As in TypeScript, a body is a block or a single statement, and conditions are
//! written in parentheses. Peras refuses what hides bugs: a condition without
//! parentheses is reported with the fix (`E0115`), `for…in` becomes `for…of`
//! (`E0116`), and a `;` right after `if (…)` or a loop header, which silently
//! empties the body, is an error (`E0119`).

use perasc_diag::Span;

use super::{NameOf, Parser, errors};
use crate::ast::{Block, ExprId, ExprKind, Ident, LambdaBody, Local, Stmt, StmtKind, Type};
use crate::token::TokenKind;

impl Parser<'_> {
    /// `{ … }` as a statement.
    pub(super) fn block_stmt(&mut self) -> StmtKind {
        self.block().map_or(StmtKind::Error, StmtKind::Block)
    }

    /// The body of an `if`, `else` or loop: a block or one statement.
    fn body(&mut self, keyword: &'static str) -> Stmt {
        let start = self.peek().span.start;
        if let Some(semicolon) = self.eat(TokenKind::Semicolon) {
            // A block right after was meant as the body (`if (c);\n{ … }`): removing the
            // `;` attaches it. Otherwise the `;` is more likely a deliberate empty body,
            // as in `while (waiting());`, which `{}` keeps while making it explicit.
            let block_follows = self.at(TokenKind::LBrace);
            let replacement = if block_follows { "" } else { " {}" };
            self.soft_error(errors::empty_body(semicolon.span, keyword, replacement));
            return Stmt {
                kind: StmtKind::Block(crate::ast::Block {
                    stmts: Vec::new(),
                    span: semicolon.span,
                }),
                span: semicolon.span,
            };
        }
        self.stmt().unwrap_or(Stmt {
            kind: StmtKind::Error,
            span: Span::new(start, start),
        })
    }

    /// `( condition )` after `if` or `while`; without parentheses, reported and parsed anyway.
    fn condition(&mut self, keyword: &'static str) -> ExprId {
        if let Some(open) = self.eat(TokenKind::LParen) {
            let cond = self.expr();
            if !self.recovering {
                self.expect_close(open, TokenKind::RParen, ")");
            }
            return cond;
        }
        let cond = self.expr();
        if !self.recovering {
            let span = self.ast.expr(cond).span;
            self.soft_error(errors::condition_without_parentheses(span, keyword));
        }
        cond
    }

    /// `if (cond) then [else otherwise]`. A dangling `else` belongs to the nearest `if`.
    pub(super) fn if_stmt(&mut self) -> StmtKind {
        self.bump();
        let cond = self.condition("if");
        let then = Box::new(self.body("if"));
        let otherwise = self
            .eat(TokenKind::Else)
            .map(|_| Box::new(self.body("else")));
        StmtKind::If {
            cond,
            then,
            otherwise,
        }
    }

    /// `while (cond) body`
    pub(super) fn while_stmt(&mut self) -> StmtKind {
        self.bump();
        let cond = self.condition("while");
        let body = Box::new(self.loop_body("while"));
        StmtKind::While { cond, body }
    }

    /// A loop body, inside which `break` and `continue` are allowed.
    fn loop_body(&mut self, keyword: &'static str) -> Stmt {
        self.loop_depth += 1;
        let body = self.body(keyword);
        self.loop_depth -= 1;
        body
    }

    /// `for (init; cond; update) body` or `for (const x of xs) body`.
    pub(super) fn for_stmt(&mut self) -> StmtKind {
        self.bump();
        let Some(open) = self.expect(TokenKind::LParen, "(") else {
            self.recover_statement();
            return StmtKind::Error;
        };

        let declares = matches!(self.peek().kind, TokenKind::Let | TokenKind::Const)
            || (self.at_word("var") && self.nth(1).kind == TokenKind::Ident);
        if declares && self.nth(1).kind == TokenKind::LBracket {
            return self.for_of(open);
        }
        if declares && matches!(self.nth(2).kind, TokenKind::Ident | TokenKind::Colon) {
            let after_name = if self.nth(2).kind == TokenKind::Colon {
                None
            } else {
                Some(self.text(self.nth(2)))
            };
            if matches!(after_name, Some("of" | "in")) {
                return self.for_of(open);
            }
            if after_name.is_none() && self.colon_type_then_of() {
                return self.for_of(open);
            }
        }

        let init = if self.at(TokenKind::Semicolon) {
            None
        } else if declares {
            if self.at_word("var") {
                let token = self.peek();
                self.soft_error(errors::removed_keyword(token.span, "var", "let"));
            }
            let start = self.peek().span.start;
            let local = self.local();
            local.map(|local| {
                Box::new(Stmt {
                    kind: StmtKind::Local(local),
                    span: self.since(start),
                })
            })
        } else {
            Some(Box::new(self.simple_stmt_boxed()))
        };
        if self.recovering || self.expect(TokenKind::Semicolon, ";").is_none() {
            self.recover_statement();
            return StmtKind::Error;
        }
        let cond = (!self.at(TokenKind::Semicolon)).then(|| self.expr());
        if self.recovering || self.expect(TokenKind::Semicolon, ";").is_none() {
            self.recover_statement();
            return StmtKind::Error;
        }
        let update = (!self.at(TokenKind::RParen)).then(|| Box::new(self.simple_stmt_boxed()));
        if self.recovering || !self.expect_close(open, TokenKind::RParen, ")") {
            self.recover_statement();
            return StmtKind::Error;
        }
        let body = Box::new(self.loop_body("for"));
        StmtKind::For {
            parallel: false,
            init,
            cond,
            update,
            body,
        }
    }

    /// Whether `let x: Type of` follows: scans the annotation without consuming it.
    fn colon_type_then_of(&self) -> bool {
        let mut n = 3; // keyword, name, `:`
        let mut depth = 0usize;
        loop {
            let token = self.nth(n);
            match token.kind {
                TokenKind::Lt => depth += 1,
                TokenKind::Gt => depth = depth.saturating_sub(1),
                TokenKind::Ident if depth == 0 && n > 3 => {
                    return matches!(self.text(token), "of" | "in");
                }
                TokenKind::Ident | TokenKind::Comma => {}
                _ => return false,
            }
            n += 1;
        }
    }

    /// `for (const x[: T] of iterable) body`, with `in` reported and read as `of`.
    fn for_of(&mut self, open: crate::token::Token) -> StmtKind {
        let keyword = self.peek();
        if self.at_word("var") {
            self.soft_error(errors::removed_keyword(keyword.span, "var", "let"));
        }
        self.bump();
        let mutable = keyword.kind != TokenKind::Const;
        let named = if self.at(TokenKind::LBracket) {
            self.pair(keyword.span, mutable)
        } else {
            let name = self.ident(NameOf::Variable);
            name.map(|name| (name, Vec::new()))
        };
        let Some((name, parts)) = named else {
            self.recover_statement();
            return StmtKind::Error;
        };
        let ty = self.eat(TokenKind::Colon).map(|_| self.ty());
        let word = self.bump(); // `of` or `in`, checked by the caller.
        if self.text(word) == "in" {
            self.soft_error(errors::for_in(word.span));
        } else if self.text(word) != "of" {
            self.unexpected(word, errors::expected_token("of"));
            self.recover_statement();
            return StmtKind::Error;
        }
        let iterable = self.expr();
        if self.recovering || !self.expect_close(open, TokenKind::RParen, ")") {
            self.recover_statement();
            return StmtKind::Error;
        }
        let body = self.loop_body("for");
        let span = body.span;
        let body = match body.kind {
            StmtKind::Block(block) => StmtKind::Block(with_parts(parts, block)),
            kind if parts.is_empty() => kind,
            kind => {
                let stmts = vec![Stmt { kind, span }];
                StmtKind::Block(with_parts(parts, Block { stmts, span }))
            }
        };
        let body = Box::new(Stmt { kind: body, span });
        StmtKind::ForOf {
            parallel: false,
            mutable,
            keyword: keyword.span,
            name,
            ty,
            iterable,
            place: None,
            body,
        }
    }

    /// `[k, v]`: a name no program can write for the whole, and each name for
    /// its part, read where it is, or a variable of its own after `let`
    /// (decision 0094).
    pub(super) fn pair(&mut self, keyword: Span, mutable: bool) -> Option<(Ident, Vec<Stmt>)> {
        let open = self.bump(); // `[`
        let whole = self.hidden(open.span);
        let mut parts = Vec::new();
        for at in 0..u32::MAX {
            if matches!(self.peek().kind, TokenKind::RBracket | TokenKind::Eof) {
                break;
            }
            if !self.at(TokenKind::Comma) {
                let name = self.ident(NameOf::Variable)?;
                parts.push(self.part(whole, at, (name, None), (keyword, mutable)));
            }
            if self.eat(TokenKind::Comma).is_none() {
                break;
            }
        }
        self.expect_close(open, TokenKind::RBracket, "]")
            .then_some((whole, parts))
    }

    /// A name no program can write, for what is at `span`.
    fn hidden(&mut self, span: Span) -> Ident {
        let symbol = self.ast.interner.intern(&format!("of${}", span.start));
        Ident { symbol, span }
    }

    /// `const name = whole.at;`, read where it is, or `let name`, a variable.
    fn part(
        &mut self,
        whole: Ident,
        at: u32,
        (name, ty): (Ident, Option<Type>),
        (keyword, mutable): (Span, bool),
    ) -> Stmt {
        let span = name.span;
        let base = self.alloc(ExprKind::Name(whole.symbol), span);
        let symbol = self.ast.interner.intern(&at.to_string());
        let field = Ident { symbol, span };
        let place = self.alloc(ExprKind::Field { base, name: field }, span);
        let init = if mutable {
            Some(place)
        } else {
            Some(self.alloc(ExprKind::Lent(place), span))
        };
        let kind = StmtKind::Local(Local {
            mutable,
            keyword,
            name,
            ty,
            init,
        });
        Stmt { kind, span }
    }

    /// `xs.forEach((x) => { … })`, the loop it is, over `xs.values()`, or over
    /// `xs.entries()` when the function takes the place or the key too, and
    /// `xs.forEach(f)` one that calls `f` (decision 0094). Any other
    /// expression as it is.
    pub(super) fn each_loop(&mut self, id: ExprId) -> StmtKind {
        let as_is = StmtKind::Expr(id);
        let ExprKind::Call { callee, args, .. } = &self.ast.expr(id).kind else {
            return as_is;
        };
        let (ExprKind::Field { base, name }, &[f]) = (&self.ast.expr(*callee).kind, &args[..])
        else {
            return as_is;
        };
        let (base, name) = (*base, *name);
        let name_span = name.span;
        if !self.eaches || self.ast.name(name.symbol) != "forEach" {
            return as_is;
        }
        let span = self.ast.expr(f).span;
        // No `const` is written: an empty place, before the function.
        let keyword = Span::new(span.start, span.start);
        let (mut params, mut block) = match self.ast.take(f) {
            ExprKind::Lambda {
                params,
                body: LambdaBody::Block(block),
                ..
            } if params.len() <= 2 => (params, block),
            kind => {
                let takes_more = matches!(kind, ExprKind::Lambda { .. });
                self.ast.set(f, kind);
                if takes_more {
                    return as_is;
                }
                let one = self.hidden(span);
                let given = self.alloc(ExprKind::Name(one.symbol), span);
                let call = ExprKind::Call {
                    callee: f,
                    types: Vec::new(),
                    args: vec![given],
                };
                let kind = StmtKind::Expr(self.alloc(call, span));
                let stmts = vec![Stmt { kind, span }];
                (vec![(one, None)], Block { stmts, span })
            }
        };
        let second = (params.len() == 2).then(|| params.pop()).flatten();
        let first = params.pop().unwrap_or_else(|| (self.hidden(span), None));
        let ((name, ty), walks) = if let Some(second) = second {
            let whole = self.hidden(span);
            let parts = vec![
                self.part(whole, 1, first, (keyword, false)),
                self.part(whole, 0, second, (keyword, false)),
            ];
            block = with_parts(parts, block);
            ((whole, None), "entries")
        } else {
            (first, "values")
        };
        let symbol = self.ast.interner.intern(walks);
        let method = Ident {
            symbol,
            span: name_span,
        };
        let at = self.ast.expr(base).span.to(name_span);
        let callee = self.alloc(ExprKind::Field { base, name: method }, at);
        let call = ExprKind::Call {
            callee,
            types: Vec::new(),
            args: Vec::new(),
        };
        let span = block.span;
        StmtKind::ForOf {
            parallel: false,
            mutable: false,
            keyword,
            name,
            ty,
            iterable: self.alloc(call, at),
            place: None,
            body: Box::new(Stmt {
                kind: StmtKind::Block(block),
                span,
            }),
        }
    }

    /// `return;` in a function given to `forEach`: the next element; its value
    /// is computed, and dropped.
    pub(super) fn next_element(&mut self, value: Option<ExprId>, start: u32) -> StmtKind {
        let span = self.since(start);
        if self.loop_depth > 0 {
            self.soft_error(errors::return_in_each(span));
        }
        let next = StmtKind::Continue;
        let Some(value) = value else { return next };
        let stmts = [StmtKind::Expr(value), next];
        StmtKind::Block(Block {
            stmts: stmts.map(|kind| Stmt { kind, span }).into(),
            span,
        })
    }

    /// `break;` or `continue;`, only inside a loop.
    pub(super) fn jump_stmt(&mut self) -> StmtKind {
        let token = self.bump();
        if self.loop_depth == 0 {
            let keyword = self.text(token).to_owned();
            self.soft_error(errors::jump_outside_loop(token.span, &keyword));
        }
        self.expect_semicolon();
        if token.kind == TokenKind::Break {
            StmtKind::Break
        } else {
            StmtKind::Continue
        }
    }

    /// An assignment, increment or expression without its `;`, as a statement.
    fn simple_stmt_boxed(&mut self) -> Stmt {
        let start = self.peek().span.start;
        let kind = self.simple_stmt();
        Stmt {
            kind,
            span: self.since(start),
        }
    }
}

/// A body with the names of a pair before it.
pub(super) fn with_parts(mut parts: Vec<Stmt>, mut body: Block) -> Block {
    parts.append(&mut body.stmts);
    body.stmts = parts;
    body
}
