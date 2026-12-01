//! `perasc-mcp` (decision 0057, option m2): the MCP envelope of this crate
//! over a `perasc serve` it starts, its requests sent through a pipe, the
//! compiler unchanged. The `perasc` it runs is `PERASC` when set, else the
//! one beside this binary, else the one on the path.

use std::io::{self, BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, ChildStdout, Command, ExitCode, Stdio};

use perasc_mcp::Backend;
use serde_json::{Value, json};

/// A `perasc serve` and the texts sent to it, so that a file unchanged on
/// disk is not analysed again.
struct Piped {
    child: Child,
    to: ChildStdin,
    from: BufReader<ChildStdout>,
    texts: std::collections::HashMap<String, String>,
    next: u64,
}

impl Backend for Piped {
    fn handle(&mut self, request: &Value) -> Option<Value> {
        if let (Some("open" | "change"), Some(file), Some(text)) = (
            request.get("method").and_then(Value::as_str),
            request.get("file").and_then(Value::as_str),
            request.get("text").and_then(Value::as_str),
        ) {
            self.texts.insert(file.to_owned(), text.to_owned());
        }
        self.next += 1;
        let mut sent = request.clone();
        sent["id"] = json!(self.next);
        writeln!(self.to, "{sent}").ok()?;
        self.to.flush().ok()?;
        let mut line = String::new();
        self.from.read_line(&mut line).ok()?;
        let answer: Value = serde_json::from_str(&line).ok()?;
        answer.get("result").cloned()
    }
    fn held(&self, file: &str) -> Option<String> {
        self.texts.get(file).cloned()
    }
}

fn perasc() -> PathBuf {
    if let Some(p) = std::env::var_os("PERASC") {
        return PathBuf::from(p);
    }
    let beside = std::env::current_exe()
        .ok()
        .and_then(|e| e.parent().map(|d| d.join("perasc")));
    beside
        .filter(|p| p.exists())
        .unwrap_or_else(|| PathBuf::from("perasc"))
}

fn run() -> io::Result<u8> {
    let root = std::fs::canonicalize(".")?;
    let mut child = Command::new(perasc())
        .arg("serve")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()?;
    let (Some(to), Some(from)) = (child.stdin.take(), child.stdout.take()) else {
        return Err(io::Error::other("perasc serve gave no pipes"));
    };
    let mut piped = Piped {
        child,
        to,
        from: BufReader::new(from),
        texts: std::collections::HashMap::new(),
        next: 0,
    };
    let served = perasc_mcp::serve(
        &mut piped,
        env!("CARGO_PKG_VERSION"),
        &root,
        &mut io::stdin().lock(),
        &mut io::stdout().lock(),
    );
    let _ = writeln!(piped.to, "{}", json!({ "method": "exit" }));
    let _ = piped.child.wait();
    served
}

fn main() -> ExitCode {
    match run() {
        Ok(code) => ExitCode::from(code),
        Err(e) => {
            eprintln!("perasc-mcp: {e}");
            ExitCode::from(2)
        }
    }
}
