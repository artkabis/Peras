//! What a developer coming from TypeScript writes and Peras does not have.
//!
//! Each form is recognized whole, named by one error, `E0106`, that says what
//! Peras writes instead, with the program rewritten where that can be done,
//! and read to its end: one form gives one error, and what follows it is still
//! checked (finding F451). None of them is a program Peras accepts.

use perasc_diag::{Edit, Span};

use super::expr::PREFIX;
use super::{Parser, errors};
use crate::ast::{ExprId, ExprKind, Ident, LambdaBody, Local, Type, TypeKind};
use crate::token::TokenKind;

/// Binding power of `x as T`, that of a comparison.
const AS: u8 = 13;
/// Binding power of `a ** b`, tighter than a product.
const POWER: u8 = 20;

/// Whether a value begins with this token, where none can follow another.
const fn begins_value(kind: TokenKind) -> bool {
    matches!(
        kind,
        TokenKind::Ident
            | TokenKind::Int
            | TokenKind::Float
            | TokenKind::String
            | TokenKind::TemplateHead
            | TokenKind::True
            | TokenKind::False
            | TokenKind::Match
            | TokenKind::Bang
            | TokenKind::LBrace
    )
}

const fn opens(kind: TokenKind) -> bool {
    matches!(
        kind,
        TokenKind::LParen | TokenKind::LBracket | TokenKind::LBrace
    )
}

const fn closes(kind: TokenKind) -> bool {
    matches!(
        kind,
        TokenKind::RParen | TokenKind::RBracket | TokenKind::RBrace
    )
}

/// How far ahead a form is looked for: no further, on a text made to be slow.
const AHEAD: usize = 500;

/// The longest text rewritten for the reader: a chain of forms, `x as A as B`,
/// would copy a longer one at each of them.
const REWRITTEN: u32 = 2_000;

/// Pairs of `[]` one type is read with; more is no array of anyone's.
const PAIRS: usize = 8;

fn replaced(span: Span, text: impl Into<String>) -> Vec<Edit> {
    vec![Edit {
        span,
        replacement: text.into(),
    }]
}

impl Parser<'_> {
    /// Names a form Peras does not have, at `span`; `edits` rewrite it.
    pub(super) fn foreign(&mut self, span: Span, form: &'static str, edits: Vec<Edit>) {
        self.soft_error(errors::foreign(span, form, edits));
    }

    /// What writes `whole` as Peras does, unless it is too long to be read.
    fn rewritten(&self, whole: Span, text: impl FnOnce(&Self) -> String) -> Vec<Edit> {
        if whole.end.saturating_sub(whole.start) > REWRITTEN {
            return Vec::new();
        }
        replaced(whole, text(self))
    }

    /// Past the bracket here, what it holds and the one that closes it.
    fn skip_group(&mut self) {
        let mut depth = 0usize;
        while !self.at_eof() {
            let kind = self.bump().kind;
            if opens(kind) {
                depth += 1;
            } else if closes(kind) {
                depth = depth.saturating_sub(1);
            }
            if depth == 0 {
                return;
            }
        }
    }

    /// The token that follows the group that opens at the `n`th from here, or
    /// the end of the file when it is too far.
    fn after_group(&self, n: usize) -> TokenKind {
        let mut depth = 0usize;
        for n in n..n + AHEAD {
            let kind = self.nth(n).kind;
            if opens(kind) {
                depth += 1;
            } else if closes(kind) {
                depth = depth.saturating_sub(1);
            }
            if depth == 0 {
                return self.nth(n + 1).kind;
            }
        }
        TokenKind::Eof
    }

    /// An operand as it is written, in parentheses where a method needs them.
    fn operand(&self, id: ExprId) -> String {
        let expr = self.ast.expr(id);
        let text = self.slice(expr.span);
        match expr.kind {
            ExprKind::Binary { .. } | ExprKind::Unary { .. } | ExprKind::Lambda { .. } => {
                format!("({text})")
            }
            _ => text.to_owned(),
        }
    }

    // --- Values -------------------------------------------------------------

    /// Whether the `?` here is TypeScript's, `a ? b : c` or `a ?? b`, and not
    /// the one that passes an error on: no value follows that one, nor a `:`
    /// before its expression ends.
    pub(super) fn conditional_ahead(&self) -> bool {
        if self.nth(1).kind == TokenKind::Question {
            let spaced = self.peek().span.start > self.prev_end();
            let next = self.nth(2).kind;
            return begins_value(next)
                || spaced
                    && matches!(
                        next,
                        TokenKind::LParen | TokenKind::LBracket | TokenKind::Minus
                    );
        }
        let mut depth = 0usize;
        for n in 1..AHEAD {
            let kind = self.nth(n).kind;
            if opens(kind) {
                depth += 1;
            } else if closes(kind) && depth > 0 {
                depth -= 1;
            } else if depth == 0 {
                match kind {
                    TokenKind::Colon => return true,
                    TokenKind::Semicolon
                    | TokenKind::Comma
                    | TokenKind::Let
                    | TokenKind::Const
                    | TokenKind::Return
                    | TokenKind::TemplateMiddle
                    | TokenKind::TemplateTail
                    | TokenKind::Eof => return false,
                    _ if closes(kind) => return false,
                    _ => {}
                }
            } else if kind == TokenKind::Eof {
                return false;
            }
        }
        false
    }

    /// `a ? b : c` or `a ?? b`, at its `?`, after `value`.
    pub(super) fn conditional(&mut self, value: ExprId) -> ExprId {
        let start = self.ast.expr(value).span.start;
        // `a ? b : c ? d : e` is read one inside the other.
        if !self.enter() {
            return self.error_expr(self.since(start));
        }
        let at = self.bump().span.start;
        let nullish = self.eat(TokenKind::Question).is_some();
        let mark = self.since(at);
        let first = self.expr();
        let second = (!nullish).then(|| {
            self.expect(TokenKind::Colon, ":");
            self.expr()
        });
        self.leave();
        let whole = self.since(start);
        let edits = self.rewritten(whole, |this| {
            let of = |id| this.slice(this.ast.expr(id).span);
            let Some(second) = second else {
                return format!("{}.unwrapOr({})", this.operand(value), of(first));
            };
            let condition = match this.ast.expr(value).kind {
                ExprKind::Paren(inner) => inner,
                _ => value,
            };
            format!(
                "match ({}) {{ true => {}, false => {} }}",
                of(condition),
                of(first),
                of(second)
            )
        });
        let form = if nullish { "nullish" } else { "conditional" };
        self.foreign(mark, form, edits);
        self.error_expr(whole)
    }

    /// What follows `value` and Peras does not write: `x!`, `x as T`, `a ** b`;
    /// `None` when it is none of them, or binds less tightly than `min`.
    pub(super) fn foreign_operator(&mut self, value: ExprId, min: u8) -> Option<ExprId> {
        let token = self.peek();
        let next = self.nth(1);
        let start = self.ast.expr(value).span.start;
        match token.kind {
            TokenKind::Bang if token.span.start == self.prev_end() => {
                self.bump();
                self.foreign(token.span, "not-null", Vec::new());
                Some(value)
            }
            TokenKind::Star if next.kind == TokenKind::Star && POWER >= min => {
                self.bump();
                self.bump();
                let mark = self.since(token.span.start);
                let power = self.expr_bp(POWER);
                let whole = self.since(start);
                let edits = self.rewritten(whole, |this| {
                    let of = |id| this.slice(this.ast.expr(id).span);
                    format!("Math.pow({}, {})", of(value), of(power))
                });
                self.foreign(mark, "power", edits);
                Some(self.error_expr(whole))
            }
            TokenKind::Ident
                if AS >= min
                    && self.at_word("as")
                    && matches!(
                        next.kind,
                        TokenKind::Ident
                            | TokenKind::Const
                            | TokenKind::String
                            | TokenKind::LParen
                            | TokenKind::LBrace
                    ) =>
            {
                self.bump();
                let method = conversion(self.text(next));
                if self.eat(TokenKind::Const).is_none() {
                    self.ty();
                }
                let whole = self.since(start);
                let edits = method.map_or_else(Vec::new, |method| {
                    self.rewritten(whole, |this| format!("{}.{method}()", this.operand(value)))
                });
                self.foreign(token.span, "as", edits);
                Some(self.error_expr(whole))
            }
            _ => None,
        }
    }

    /// A value Peras does not write, at its first token: an object, `...xs`,
    /// `++i`, `new C()`, `typeof x`, a regular expression…
    pub(super) fn foreign_value(&mut self) -> Option<ExprId> {
        let token = self.peek();
        let next = self.nth(1);
        let start = token.span.start;
        let mut edits = Vec::new();
        let form = match token.kind {
            // `{ length: n }` is read by `Array.from` (decision 0088).
            TokenKind::LBrace
                if self.text(next) != "length" || self.nth(2).kind != TokenKind::Colon =>
            {
                self.skip_group();
                "object"
            }
            TokenKind::Dot if next.kind == TokenKind::Dot => {
                while self.eat(TokenKind::Dot).is_some() {}
                self.expr();
                "spread"
            }
            TokenKind::PlusPlus | TokenKind::MinusMinus => {
                self.bump();
                let operand = self.expr_bp(PREFIX);
                edits = self.rewritten(self.since(start), |this| {
                    let of = this.slice(this.ast.expr(operand).span);
                    format!("{of}{}", this.text(token))
                });
                "step"
            }
            TokenKind::Async if matches!(next.kind, TokenKind::LParen | TokenKind::Ident) => {
                self.bump();
                self.expr();
                "async-arrow"
            }
            // Its text is no list of tokens: what is left of it is skipped.
            TokenKind::Slash => {
                self.foreign(token.span, "regex", edits);
                self.recovering = true;
                return Some(self.error_expr(token.span));
            }
            TokenKind::Ident => match self.text(token) {
                "new" if next.kind == TokenKind::Ident && self.text(next) != "Array" => {
                    self.bump();
                    let name = self.text(next);
                    // `new new C()` is read one inside the other.
                    if self.enter() {
                        let made = self.prefix();
                        self.postfix(made);
                        self.leave();
                    }
                    let whole = self.since(start);
                    if matches!(name, "Map" | "Set") && self.slice(whole).ends_with("()") {
                        edits = replaced(whole, format!("{name}.new()"));
                    }
                    "new"
                }
                "typeof" if next.kind == TokenKind::Ident => {
                    self.bump();
                    self.expr_bp(PREFIX);
                    "typeof"
                }
                "delete" if next.kind == TokenKind::Ident => {
                    self.bump();
                    self.expr_bp(PREFIX);
                    "delete"
                }
                "function"
                    if next.kind == TokenKind::LParen
                        && matches!(self.after_group(1), TokenKind::LBrace | TokenKind::Colon) =>
                {
                    self.bump();
                    self.skip_group();
                    if self.eat(TokenKind::Colon).is_some() {
                        self.ty();
                    }
                    if self.at(TokenKind::LBrace) {
                        self.skip_group();
                    }
                    "function"
                }
                _ => return None,
            },
            _ => return None,
        };
        self.foreign(token.span, form, edits);
        let whole = self.since(start);
        Some(self.error_expr(whole))
    }

    // --- Statements ---------------------------------------------------------

    /// A statement Peras does not have, read to its end: `try`, `throw`,
    /// `switch`, `do`, a class.
    pub(super) fn foreign_stmt(&mut self) -> bool {
        let token = self.peek();
        let next = self.nth(1).kind;
        let form = match (token.kind, self.text(token)) {
            (TokenKind::Class, _) => {
                while !matches!(
                    self.peek().kind,
                    TokenKind::LBrace | TokenKind::Semicolon | TokenKind::Eof
                ) {
                    self.bump();
                }
                self.skip_group();
                "class"
            }
            (TokenKind::Ident, "try") if next == TokenKind::LBrace => {
                self.bump();
                self.skip_group();
                while self.at_word("catch") || self.at_word("finally") {
                    self.bump();
                    if self.at(TokenKind::LParen) {
                        self.skip_group();
                    }
                    if self.at(TokenKind::LBrace) {
                        self.skip_group();
                    }
                }
                "try"
            }
            (TokenKind::Ident, "throw") if begins_value(next) => {
                self.bump();
                // `throw new Error("…")`: one form, not two.
                if self.at_word("new") {
                    self.bump();
                }
                self.expr();
                self.eat(TokenKind::Semicolon);
                "throw"
            }
            (TokenKind::Ident, "switch")
                if next == TokenKind::LParen && self.after_group(1) == TokenKind::LBrace =>
            {
                self.bump();
                self.skip_group();
                self.skip_group();
                "switch"
            }
            (TokenKind::Ident, "do") if next == TokenKind::LBrace => {
                self.bump();
                self.skip_group();
                if self.eat(TokenKind::While).is_some() && self.at(TokenKind::LParen) {
                    self.skip_group();
                }
                self.eat(TokenKind::Semicolon);
                "do"
            }
            _ => return false,
        };
        self.foreign(token.span, form, Vec::new());
        true
    }

    /// `const [a, b] = pair;` or `const { x, y } = point;`, after its keyword.
    pub(super) fn foreign_names(&mut self) -> bool {
        let token = self.peek();
        let form = match token.kind {
            TokenKind::LBracket => "pair",
            TokenKind::LBrace => "fields",
            _ => return false,
        };
        self.skip_group();
        if self.eat(TokenKind::Colon).is_some() {
            self.ty();
        }
        if self.eat(TokenKind::Eq).is_some() {
            self.expr();
        }
        self.foreign(token.span, form, Vec::new());
        true
    }

    // --- Types --------------------------------------------------------------

    /// A type, with what TypeScript writes and Peras does not: `T[]`, `A | B`,
    /// `{ x: number }`, `"light"`, `readonly T`.
    pub(super) fn ty(&mut self) -> Type {
        let token = self.peek();
        let start = token.span.start;
        let mut ty = match token.kind {
            TokenKind::LBrace if self.names_field(1) => {
                self.skip_group();
                self.foreign(token.span, "object-type", Vec::new());
                self.error_type(start)
            }
            TokenKind::String => {
                self.bump();
                while self.eat(TokenKind::Pipe).is_some() {
                    if self.eat(TokenKind::String).is_none() {
                        self.plain_ty();
                    }
                }
                self.foreign(self.since(start), "literal-type", Vec::new());
                return self.error_type(start);
            }
            TokenKind::Ident
                if self.nth(1).kind == TokenKind::Ident && self.at_word("readonly") =>
            {
                self.bump();
                let word = Span::new(start, self.peek().span.start);
                self.foreign(token.span, "readonly", replaced(word, ""));
                self.plain_ty()
            }
            _ => self.plain_ty(),
        };
        if self.recovering {
            return ty;
        }
        if self.at(TokenKind::LBracket) && self.nth(1).kind == TokenKind::RBracket {
            // After `readonly`, already named.
            let of = ty.span;
            let mut pairs = 0;
            while self.at(TokenKind::LBracket) && self.nth(1).kind == TokenKind::RBracket {
                self.bump();
                self.bump();
                pairs += 1;
                if pairs > PAIRS {
                    continue;
                }
                let name = Ident {
                    symbol: self.ast.interner.intern("Array"),
                    span: ty.span,
                };
                ty = Type {
                    kind: TypeKind::Named {
                        name,
                        args: vec![ty],
                    },
                    span: self.since(of.start),
                };
            }
            let whole = self.since(of.start);
            let edits = self.rewritten(whole, |this| {
                let (open, close) = ("Array<".repeat(pairs), ">".repeat(pairs));
                format!("{open}{}{close}", this.slice(of))
            });
            self.foreign(whole, "array-type", edits);
        }
        if self.at(TokenKind::Pipe) {
            let mut kinds = vec![ty.span];
            while self.eat(TokenKind::Pipe).is_some() {
                kinds.push(self.plain_ty().span);
            }
            let whole = self.since(start);
            let none = |s: &&Span| !matches!(self.slice(**s), "undefined" | "null");
            let kept: Vec<Span> = kinds.iter().filter(none).copied().collect();
            let edits = match kept[..] {
                [only] => replaced(whole, format!("Option<{}>", self.slice(only))),
                _ => Vec::new(),
            };
            self.foreign(whole, "union", edits);
        }
        ty
    }

    fn error_type(&self, start: u32) -> Type {
        Type {
            kind: TypeKind::Error,
            span: self.since(start),
        }
    }

    /// Whether the `n`th token from here names a field, `x:` or `x?:`.
    fn names_field(&self, n: usize) -> bool {
        let name = self.nth(n).kind;
        (name == TokenKind::Ident || name.is_keyword())
            && matches!(self.nth(n + 1).kind, TokenKind::Colon | TokenKind::Question)
    }

    /// The name of a parameter in a function type, `(x: i32) => i32`, which
    /// Peras does not write: what removes it.
    pub(super) fn type_parameter_name(&mut self, names: &mut Vec<Edit>) {
        if self.at(TokenKind::Ident) && self.names_field(0) {
            let start = self.bump().span.start;
            self.eat(TokenKind::Question);
            self.eat(TokenKind::Colon);
            let name = Span::new(start, self.peek().span.start);
            names.extend(replaced(name, ""));
        }
    }

    /// The names [`Self::type_parameter_name`] found, in one error.
    pub(super) fn type_parameter_names(&mut self, names: Vec<Edit>) {
        if let Some(first) = names.first() {
            let end = names.last().map_or(first.span.end, |n| n.span.end);
            let span = Span::new(first.span.start, end);
            self.foreign(span, "function-type", names);
        }
    }

    // --- Declarations -------------------------------------------------------

    /// A declaration Peras does not have, read to its end.
    pub(super) fn foreign_item(&mut self) -> bool {
        let exported = self.at(TokenKind::Export);
        let token = self.nth(usize::from(exported));
        let next = self.nth(usize::from(exported) + 1);
        let form = match token.kind {
            TokenKind::Class => {
                self.eat(TokenKind::Export);
                return self.foreign_stmt();
            }
            TokenKind::Ident if exported && self.text(token) == "default" => {
                self.bump();
                self.bump();
                // A function is read as any other; `export default f;` names
                // one declared elsewhere.
                let declared = matches!(next.kind, TokenKind::Fn | TokenKind::Async)
                    || self.at_word("function");
                let word = Span::new(token.span.start, next.span.start);
                let edits = if declared {
                    replaced(word, "")
                } else {
                    Vec::new()
                };
                self.foreign(token.span, "export-default", edits);
                if !declared {
                    self.recover_statement();
                }
                return !declared;
            }
            TokenKind::LBrace | TokenKind::Star if exported => "export-list",
            TokenKind::Import if matches!(next.kind, TokenKind::Star | TokenKind::Ident) => {
                "import-whole"
            }
            _ => return false,
        };
        self.bump();
        self.recover_statement();
        self.foreign(token.span, form, Vec::new());
        true
    }

    /// `import type { T }`: a type is imported as a function is.
    pub(super) fn foreign_import(&mut self) {
        if self.at(TokenKind::Type) {
            let word = self.bump().span;
            let gap = Span::new(word.start, self.peek().span.start);
            self.foreign(word, "import-type", replaced(gap, ""));
        }
    }

    /// `import { a as b }`, after `a`.
    pub(super) fn foreign_rename(&mut self) {
        if self.at_word("as") {
            let from = self.prev_end();
            let word = self.bump().span;
            self.eat(TokenKind::Ident);
            let renamed = self.since(from);
            self.foreign(word, "import-as", replaced(renamed, ""));
        }
    }

    /// `interface P { x: number }`: a structure, under the word `interface`.
    pub(super) fn foreign_interface(&mut self) -> bool {
        let opens = (1..AHEAD).find(|&n| {
            matches!(
                self.nth(n).kind,
                TokenKind::LBrace | TokenKind::Semicolon | TokenKind::Eof
            )
        });
        let fields =
            opens.is_some_and(|n| self.nth(n).kind == TokenKind::LBrace && self.names_field(n + 1));
        if fields {
            let word = self.peek().span;
            self.foreign(word, "interface-fields", replaced(word, "struct"));
        }
        fields
    }

    /// `Red = 1` in an enumeration, after the name: what removes the value.
    pub(super) fn foreign_variant(&mut self, values: &mut Vec<Edit>) {
        if self.at(TokenKind::Eq) {
            let from = self.prev_end();
            self.bump();
            self.expr();
            values.extend(replaced(self.since(from), ""));
        }
    }

    /// The values [`Self::foreign_variant`] found, in one error.
    pub(super) fn foreign_variants(&mut self, values: Vec<Edit>) {
        if let Some(first) = values.first() {
            self.foreign(first.span, "enum-value", values);
        }
    }

    /// `x: i32 = 1`, after the type of a parameter.
    pub(super) fn foreign_default(&mut self) {
        if self.at(TokenKind::Eq) {
            let start = self.bump().span.start;
            self.expr();
            self.foreign(self.since(start), "default-parameter", Vec::new());
        }
    }

    /// `<T extends Ord>`, after the name of a type parameter: whether a
    /// constraint follows, as after `T:`.
    pub(super) fn foreign_extends(&mut self) -> bool {
        let extends = self.at_word("extends");
        if extends {
            let from = self.prev_end();
            let word = self.bump().span;
            self.foreign(word, "extends", replaced(Span::new(from, word.end), ":"));
        }
        extends
    }

    /// `const twice = (x: i32): i32 => x * 2;` outside any function: declared
    /// with `fn` in Peras.
    pub(super) fn foreign_function(&mut self, local: &Local, start: u32) -> bool {
        let Some(init) = local.init else { return false };
        let ExprKind::Lambda { params, ret, body } = &self.ast.expr(init).kind else {
            return false;
        };
        let arrow = self.ast.expr(init).span;
        let written = self.slice(arrow);
        let whole = Span::new(local.keyword.start, self.since(start).end);
        // Written out where its types are.
        let typed = ret.is_some() && params.iter().all(|(_, ty)| ty.is_some());
        let head = written.find("=>").map(|at| written[..at].trim_end());
        let edits = match (head.filter(|_| typed), body) {
            (Some(head), LambdaBody::Expr(value)) => {
                let name = self.ast.name(local.name.symbol);
                let value = self.slice(self.ast.expr(*value).span);
                replaced(whole, format!("fn {name}{head} {{ return {value}; }}"))
            }
            (Some(head), LambdaBody::Block(block)) => {
                let name = self.ast.name(local.name.symbol);
                let body = self.slice(block.span);
                replaced(whole, format!("fn {name}{head} {body}"))
            }
            _ => Vec::new(),
        };
        self.foreign(local.keyword, "arrow-item", edits);
        true
    }
}

/// The method that converts a number to the type `name`, `toF64` for `f64`.
fn conversion(name: &str) -> Option<String> {
    let known = matches!(
        name,
        "i8" | "i16" | "i32" | "i64" | "u8" | "u16" | "u32" | "u64" | "f32" | "f64"
    );
    known.then(|| format!("to{}{}", name[..1].to_uppercase(), &name[1..]))
}
