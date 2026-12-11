//! Prints the tokens `perasc`'s lexer reads in each file given, one JSON
//! object a file: `{"file": …, "tokens": [[kind, start, end], …]}`, the
//! offsets in bytes. Read by `scripts/bench-vscode.mjs` to check that the
//! editor's grammar colours each token as the lexer reads it (decision 0061,
//! criterion 5). `cargo run --release -p perasc-syntax --example tokens -- <file>…`

use std::fmt::Write as _;
use std::io::Write as _;

use perasc_syntax::lexer::lex;
use perasc_syntax::token::TokenKind;

fn main() {
    let mut out = std::io::stdout().lock();
    for path in std::env::args().skip(1) {
        let Ok(text) = std::fs::read_to_string(&path) else {
            eprintln!("cannot read {path}");
            std::process::exit(1);
        };
        let mut line = String::new();
        let _ = write!(line, "{{\"file\":{path:?},\"tokens\":[");
        let mut first = true;
        for token in lex(&text).tokens {
            if token.kind == TokenKind::Eof {
                continue;
            }
            if !first {
                line.push(',');
            }
            first = false;
            let _ = write!(
                line,
                "[\"{:?}\",{},{}]",
                token.kind, token.span.start, token.span.end
            );
        }
        line.push_str("]}");
        if writeln!(out, "{line}").is_err() {
            std::process::exit(1);
        }
    }
}
