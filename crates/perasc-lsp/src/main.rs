//! Option B of decision 0061, a prototype: a language server for any editor,
//! the Language Server Protocol read and written by hand over standard input
//! and output, `perasc serve` asked underneath (its protocol in
//! `docs/en/reference/serve.md`). `perasc` is unchanged.
//!
//! Positions: the server offers `utf-32`, columns in characters, which are
//! Peras's columns less one; lines from 0.

use std::collections::HashMap;
use std::fmt::Write as _;
use std::io::{self, BufRead, BufReader, Write};
use std::process::{Child, ChildStdin, ChildStdout, Command, Stdio};

use serde_json::{Value, json};

/// `perasc serve`, one JSON line a request and an answer.
struct Serve {
    child: Child,
    input: ChildStdin,
    output: BufReader<ChildStdout>,
    next: u64,
}

impl Serve {
    fn start(perasc: &str) -> io::Result<Self> {
        let mut child = Command::new(perasc)
            .arg("serve")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()?;
        let input = child
            .stdin
            .take()
            .ok_or_else(|| io::Error::other("no stdin"))?;
        let output = child
            .stdout
            .take()
            .ok_or_else(|| io::Error::other("no stdout"))?;
        Ok(Self {
            child,
            input,
            output: BufReader::new(output),
            next: 1,
        })
    }

    /// Sends `request` with an id of its own; its answer's `result`.
    fn ask(&mut self, mut request: Value) -> io::Result<Value> {
        let id = self.next;
        self.next += 1;
        request["id"] = json!(id);
        writeln!(self.input, "{request}")?;
        self.input.flush()?;
        let mut line = String::new();
        loop {
            line.clear();
            if self.output.read_line(&mut line)? == 0 {
                return Err(io::Error::other("perasc serve ended"));
            }
            let answer: Value = serde_json::from_str(&line).map_err(io::Error::other)?;
            if answer["id"] == json!(id) {
                return Ok(answer["result"].clone());
            }
        }
    }

    fn query(&mut self, file: &str, kind: &str, at: Option<String>) -> io::Result<Value> {
        let mut request = json!({ "method": "query", "file": file, "kind": kind });
        if let Some(at) = at {
            request["at"] = json!(at);
        }
        self.ask(request)
    }
}

/// The path of a `file:` URI, its `%XX` escapes decoded.
fn path_of(uri: &str) -> String {
    let raw = uri.strip_prefix("file://").unwrap_or(uri).as_bytes();
    let mut bytes = Vec::with_capacity(raw.len());
    let mut i = 0;
    while i < raw.len() {
        let hex = raw
            .get(i + 1..i + 3)
            .and_then(|h| std::str::from_utf8(h).ok())
            .and_then(|h| u8::from_str_radix(h, 16).ok());
        match (raw.get(i), hex) {
            (Some(b'%'), Some(b)) => {
                bytes.push(b);
                i += 3;
            }
            (Some(&b), _) => {
                bytes.push(b);
                i += 1;
            }
            (None, _) => break,
        }
    }
    String::from_utf8_lossy(&bytes).into_owned()
}

/// A `file:` URI of a path, the characters URIs reserve escaped.
fn uri_of(path: &str) -> String {
    let mut out = String::from("file://");
    for b in path.bytes() {
        if b.is_ascii_alphanumeric() || b"/-._~".contains(&b) {
            out.push(char::from(b));
        } else {
            let _ = write!(out, "%{b:02X}");
        }
    }
    out
}

/// Peras's `line:column` of an LSP position.
fn at_of(params: &Value) -> String {
    let p = &params["position"];
    format!(
        "{}:{}",
        p["line"].as_u64().unwrap_or(0) + 1,
        p["character"].as_u64().unwrap_or(0) + 1
    )
}

/// An LSP position of Peras's `line:column`.
fn position(at: &str) -> Value {
    let mut parts = at.split(':').map(|n| n.parse::<u64>().unwrap_or(1));
    let line = parts.next().unwrap_or(1).saturating_sub(1);
    let character = parts.next().unwrap_or(1).saturating_sub(1);
    json!({ "line": line, "character": character })
}

/// An LSP position of a range's end or start as `perasc --json` writes it.
fn point(p: &Value) -> Value {
    json!({
        "line": p["line"].as_u64().unwrap_or(1).saturating_sub(1),
        "character": p["column"].as_u64().unwrap_or(1).saturating_sub(1),
    })
}

/// An error of `perasc check --json` as an LSP diagnostic, the whole kept
/// in `data`.
fn diagnostic(item: &Value) -> Value {
    let labels = item["labels"].as_array().cloned().unwrap_or_default();
    let label = labels
        .iter()
        .find(|l| l["primary"] == json!(true))
        .or_else(|| labels.first())
        .cloned()
        .unwrap_or(Value::Null);
    let mut message = item["message"]["text"].as_str().unwrap_or("").to_owned();
    if let Some(cause) = item["cause"]["text"].as_str() {
        message.push('\n');
        message.push_str(cause);
    }
    if let Some(fix) = item["fix"]["message"]["text"].as_str() {
        message.push_str("\nfix: ");
        message.push_str(fix);
    }
    json!({
        "range": { "start": point(&label["range"]["start"]), "end": point(&label["range"]["end"]) },
        "severity": if item["severity"] == json!("error") { 1 } else { 2 },
        "code": item["code"],
        "source": "perasc",
        "message": message,
        "data": item,
    })
}

/// LSP's kind of a symbol of `perasc serve`.
fn symbol_kind(what: &str) -> u64 {
    match what {
        "function" => 12,
        "structure" => 23,
        "enumeration" => 10,
        _ => 13,
    }
}

/// A symbol of `perasc serve` as LSP's `DocumentSymbol`, on its line.
fn symbol(s: &Value) -> Value {
    let line = s["line"].as_u64().unwrap_or(1).saturating_sub(1);
    let range = json!({
        "start": { "line": line, "character": 0 },
        "end": { "line": line, "character": 0 },
    });
    let what = s["what"].as_str().unwrap_or("");
    json!({
        "name": s["name"],
        "detail": what,
        "kind": symbol_kind(what),
        "range": range,
        "selectionRange": range,
    })
}

struct Server {
    serve: Serve,
    out: io::Stdout,
    texts: HashMap<String, String>,
}

impl Server {
    fn send(&mut self, message: &Value) -> io::Result<()> {
        let body = message.to_string();
        let mut out = self.out.lock();
        write!(out, "Content-Length: {}\r\n\r\n{body}", body.len())?;
        out.flush()
    }

    fn answer(&mut self, id: &Value, result: &Value) -> io::Result<()> {
        self.send(&json!({ "jsonrpc": "2.0", "id": id, "result": result }))
    }

    /// The text of a file changed: given to `perasc serve`, its errors
    /// published.
    fn changed(&mut self, uri: &str, text: String) -> io::Result<()> {
        let file = path_of(uri);
        self.serve
            .ask(json!({ "method": "change", "file": file, "text": text }))?;
        self.texts.insert(uri.to_owned(), text);
        let found = self.serve.query(&file, "diagnostics", None)?;
        let items: Vec<Value> = found["items"]
            .as_array()
            .map(|items| items.iter().map(diagnostic).collect())
            .unwrap_or_default();
        self.send(&json!({
            "jsonrpc": "2.0",
            "method": "textDocument/publishDiagnostics",
            "params": { "uri": uri, "diagnostics": items },
        }))
    }

    /// Answers one message; `false` once the client says `exit`.
    fn handle(&mut self, message: &Value) -> io::Result<bool> {
        let id = &message["id"];
        let params = &message["params"];
        let uri = params["textDocument"]["uri"]
            .as_str()
            .unwrap_or("")
            .to_owned();
        let file = path_of(&uri);
        match message["method"].as_str().unwrap_or("") {
            "initialize" => self.answer(
                id,
                &json!({
                    "capabilities": {
                        "positionEncoding": "utf-32",
                        "textDocumentSync": 1,
                        "hoverProvider": true,
                        "definitionProvider": true,
                        "referencesProvider": true,
                        "documentSymbolProvider": true,
                        "completionProvider": { "triggerCharacters": ["."] },
                        "documentFormattingProvider": true,
                    },
                    "serverInfo": { "name": "perasc-lsp" },
                }),
            )?,
            "textDocument/didOpen" => {
                let text = params["textDocument"]["text"]
                    .as_str()
                    .unwrap_or("")
                    .to_owned();
                self.changed(&uri, text)?;
            }
            "textDocument/didChange" => {
                let text = params["contentChanges"]
                    .as_array()
                    .and_then(|c| c.last())
                    .and_then(|c| c["text"].as_str())
                    .unwrap_or("")
                    .to_owned();
                self.changed(&uri, text)?;
            }
            "textDocument/didClose" => {
                self.texts.remove(&uri);
                self.serve.ask(json!({ "method": "close", "file": file }))?;
            }
            "shutdown" => self.answer(id, &Value::Null)?,
            "exit" => return Ok(false),
            method => match self.query(method, params, &uri, &file)? {
                Some(result) => self.answer(id, &result)?,
                None if !id.is_null() => self.send(&json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "error": { "code": -32601, "message": "method not found" },
                }))?,
                None => {}
            },
        }
        Ok(true)
    }

    /// The answer to a request about a file, `None` for a method not known.
    fn query(
        &mut self,
        method: &str,
        params: &Value,
        uri: &str,
        file: &str,
    ) -> io::Result<Option<Value>> {
        let result = match method {
            "textDocument/hover" => {
                let found = self.serve.query(file, "hover", Some(at_of(params)))?;
                if found.is_null() {
                    Value::Null
                } else {
                    let value = format!(
                        "```peras\n{}\n```\n\n{} `{}`",
                        found["type"].as_str().unwrap_or(""),
                        found["what"].as_str().unwrap_or(""),
                        found["name"].as_str().unwrap_or("")
                    );
                    json!({ "contents": { "kind": "markdown", "value": value }, "data": found })
                }
            }
            "textDocument/definition" => {
                let found = self.serve.query(file, "definition", Some(at_of(params)))?;
                if found.is_null() {
                    Value::Null
                } else {
                    let start = position(found["at"].as_str().unwrap_or("1:1"));
                    json!({
                        "uri": uri_of(found["file"].as_str().unwrap_or(file)),
                        "range": { "start": start, "end": start },
                    })
                }
            }
            "textDocument/references" => {
                let found = self.serve.query(file, "references", Some(at_of(params)))?;
                let all = found["at"].as_array().cloned().unwrap_or_default();
                Value::Array(
                    all.iter()
                        .map(|a| {
                            let start = position(a.as_str().unwrap_or("1:1"));
                            json!({ "uri": uri, "range": { "start": start, "end": start } })
                        })
                        .collect(),
                )
            }
            "textDocument/documentSymbol" => {
                let found = self.serve.query(file, "symbols", None)?;
                let all = found["symbols"].as_array().cloned().unwrap_or_default();
                Value::Array(all.iter().map(symbol).collect())
            }
            "textDocument/completion" => {
                let found = self.serve.query(file, "completion", Some(at_of(params)))?;
                let all = found["names"].as_array().cloned().unwrap_or_default();
                Value::Array(all.iter().map(|n| json!({ "label": n })).collect())
            }
            "textDocument/formatting" => {
                let found = self.serve.query(file, "format", None)?;
                let lines = self.texts.get(uri).map_or(0, |t| t.lines().count() + 1);
                match found["text"].as_str() {
                    Some(text) if found["unchanged"] != json!(true) => json!([{
                        "range": {
                            "start": { "line": 0, "character": 0 },
                            "end": { "line": lines, "character": 0 },
                        },
                        "newText": text,
                    }]),
                    _ => json!([]),
                }
            }
            _ => return Ok(None),
        };
        Ok(Some(result))
    }
}
/// One message of the client, or `None` at the end of its input.
fn read_message(input: &mut impl BufRead) -> io::Result<Option<Value>> {
    let mut length = None;
    loop {
        let mut line = String::new();
        if input.read_line(&mut line)? == 0 {
            return Ok(None);
        }
        let line = line.trim_end();
        if line.is_empty() {
            break;
        }
        if let Some((name, value)) = line.split_once(':')
            && name.eq_ignore_ascii_case("content-length")
        {
            length = value.trim().parse::<usize>().ok();
        }
    }
    let mut body = vec![0; length.unwrap_or(0)];
    input.read_exact(&mut body)?;
    Ok(Some(
        serde_json::from_slice(&body).map_err(io::Error::other)?,
    ))
}

fn main() -> io::Result<()> {
    let args: Vec<String> = std::env::args().collect();
    let perasc = args
        .iter()
        .position(|a| a == "--perasc")
        .and_then(|i| args.get(i + 1))
        .map_or("perasc", String::as_str);
    let mut server = Server {
        serve: Serve::start(perasc)?,
        out: io::stdout(),
        texts: HashMap::new(),
    };
    let mut input = BufReader::new(io::stdin());
    while let Some(message) = read_message(&mut input)? {
        if !server.handle(&message)? {
            break;
        }
    }
    let _ = server.serve.ask(json!({ "method": "exit" }));
    let _ = server.serve.child.kill();
    Ok(())
}
