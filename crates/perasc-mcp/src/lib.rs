//! The queries of `perasc serve` (decision 0042) for an agent, through the
//! Model Context Protocol (decision 0057): JSON-RPC 2.0, a message a line;
//! the handshake `initialize`, then `tools/list` and `tools/call`. Each tool
//! is one of q2's queries, its answer the value `perasc serve` gives. Written
//! by hand over `serde_json`: no SDK, no other language (the project's rule).
//!
//! The envelope is the same for both options the decision measures, only the
//! [`Backend`] differs: m1 answers in `perasc`'s own process (`perasc serve
//! --mcp`), m2 asks a `perasc serve` it starts (the `perasc-mcp` binary).
//!
//! A path outside the folder the server was started in is refused.

use std::io::{self, BufRead, Write};
use std::path::{Path, PathBuf};

use perasc_diag::codes;
use perasc_diag::messages::Language;
use serde_json::{Value, json};

/// What answers q2's requests (`docs/en/reference/serve.md`).
pub trait Backend {
    /// Answers one request; `None` for `exit`.
    fn handle(&mut self, request: &Value) -> Option<Value>;
    /// The text held for `file`, when it is opened.
    fn held(&self, file: &str) -> Option<String>;
}

/// The versions of the protocol this server speaks, the newest first.
const VERSIONS: [&str; 3] = ["2025-06-18", "2025-03-26", "2024-11-05"];

/// JSON-RPC's codes.
const PARSE_ERROR: i64 = -32700;
const INVALID_REQUEST: i64 = -32600;
const METHOD_NOT_FOUND: i64 = -32601;
const INVALID_PARAMS: i64 = -32602;

/// A tool: its name, what it does, and whether it takes a position.
struct Tool {
    name: &'static str,
    kind: &'static str,
    description: &'static str,
    at: bool,
}

const TOOLS: [Tool; 7] = [
    Tool {
        name: "check",
        kind: "diagnostics",
        description: "The errors of a Peras file, as `perasc check --json` writes them, each with its code, message, ranges, cause and fix.",
        at: false,
    },
    Tool {
        name: "hover",
        kind: "hover",
        description: "What the name at a position is: its kind (local, parameter, function, structure, field…) and its type as Peras writes it.",
        at: true,
    },
    Tool {
        name: "definition",
        kind: "definition",
        description: "Where the name at a position is declared: its file and position, in the file or in the file it is imported from.",
        at: true,
    },
    Tool {
        name: "references",
        kind: "references",
        description: "Every position the declaration at a position is read at, its own included: what renaming it changes.",
        at: true,
    },
    Tool {
        name: "symbols",
        kind: "symbols",
        description: "The functions, structures, enumerations and module variables of a Peras file, with their lines.",
        at: false,
    },
    Tool {
        name: "completion",
        kind: "completion",
        description: "After a `.`, the fields and methods of the value before it; elsewhere, the names in scope.",
        at: true,
    },
    Tool {
        name: "format",
        kind: "format",
        description: "The file as `perasc fmt` prints it, at a width of 100, or refused for a file with a syntax error.",
        at: false,
    },
];

fn tools() -> Value {
    let mut list: Vec<Value> = TOOLS
        .iter()
        .map(|t| {
            let mut properties = json!({
                "file": { "type": "string", "description": "The .peras file, in the folder the server was started in." },
                "text": { "type": "string", "description": "The file's text, when it is not yet saved; read from disk otherwise." },
            });
            let mut required = vec!["file"];
            if t.at {
                properties["at"] = json!({ "type": "string", "pattern": "^[0-9]+:[0-9]+$", "description": "line:column, both from 1, the column in characters." });
                required.push("at");
            }
            json!({
                "name": t.name,
                "description": t.description,
                "inputSchema": { "type": "object", "properties": properties, "required": required, "additionalProperties": false },
            })
        })
        .collect();
    list.push(json!({
        "name": "explain",
        "description": "The page of an error code, its cause and its fix, as `perasc explain` prints it, e.g. E0241.",
        "inputSchema": {
            "type": "object",
            "properties": { "code": { "type": "string", "pattern": "^E[0-9]{4}$" } },
            "required": ["code"],
            "additionalProperties": false,
        },
    }));
    json!({ "tools": list })
}

/// What the prototype of decision 0057's profile removes, from
/// `PERAS_PROTO_MCP`: `text`, the answer written once, as text, with no
/// structured content; `stat`, the file read again from disk only when its
/// size or its time of change differ; `both`. Unset, m1 as first measured.
#[derive(Clone, Copy, Default)]
struct Mode {
    text_only: bool,
    stat: bool,
}

impl Mode {
    fn from_env() -> Self {
        match std::env::var("PERAS_PROTO_MCP").as_deref() {
            Ok("text") => Self {
                text_only: true,
                stat: false,
            },
            Ok("stat") => Self {
                text_only: false,
                stat: true,
            },
            Ok("both") => Self {
                text_only: true,
                stat: true,
            },
            _ => Self::default(),
        }
    }
}

/// What the server keeps between calls: its mode, and each file's size and
/// time of change when last read.
#[derive(Default)]
struct State {
    mode: Mode,
    seen: std::collections::HashMap<String, (u64, Option<std::time::SystemTime>)>,
}

/// A tool's answer, as `mode` writes it.
fn written(value: &Value, mode: Mode) -> Value {
    if mode.text_only {
        let text = value
            .as_str()
            .map_or_else(|| value.to_string(), str::to_owned);
        return json!({ "content": [{ "type": "text", "text": text }], "isError": false });
    }
    answer(value)
}

/// A tool's answer: the value as text, and as structured content.
fn answer(value: &Value) -> Value {
    let text = value
        .as_str()
        .map_or_else(|| value.to_string(), str::to_owned);
    json!({
        "content": [{ "type": "text", "text": text }],
        "structuredContent": { "answer": value },
        "isError": false,
    })
}

/// A tool that ran and failed: said to the agent, not a protocol error.
fn failed(message: &str) -> Value {
    json!({ "content": [{ "type": "text", "text": message }], "isError": true })
}

/// `file` resolved in `root`, or `None` when it lies outside it.
fn inside(root: &Path, file: &str) -> Option<PathBuf> {
    let path = root.join(file);
    let resolved = std::fs::canonicalize(&path).ok().or_else(|| {
        let parent = std::fs::canonicalize(path.parent()?).ok()?;
        Some(parent.join(path.file_name()?))
    })?;
    resolved.starts_with(root).then_some(resolved)
}

/// The outcome of a call: a result, or a JSON-RPC error.
type Outcome = Result<Value, (i64, String)>;

fn call(backend: &mut dyn Backend, state: &mut State, root: &Path, params: &Value) -> Outcome {
    let name = params
        .get("name")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let args = params
        .get("arguments")
        .cloned()
        .unwrap_or_else(|| json!({}));
    let arg = |k: &str| args.get(k).and_then(Value::as_str);
    if name == "explain" {
        let Some(code) = arg("code") else {
            return Err((INVALID_PARAMS, "explain takes a `code`".to_owned()));
        };
        return Ok(match codes::parse(code) {
            Some(entry) => answer(&Value::String(entry.docs(Language::English).to_owned())),
            None => failed(&format!("no error code {code}")),
        });
    }
    let Some(tool) = TOOLS.iter().find(|t| t.name == name) else {
        return Err((INVALID_PARAMS, format!("no tool named `{name}`")));
    };
    let Some(file) = arg("file") else {
        return Err((INVALID_PARAMS, format!("{name} takes a `file`")));
    };
    let at = arg("at");
    if tool.at
        && !at.is_some_and(|a| {
            a.split_once(':')
                .is_some_and(|(l, c)| l.parse::<u32>().is_ok() && c.parse::<u32>().is_ok())
        })
    {
        return Err((INVALID_PARAMS, format!("{name} takes `at`, line:column")));
    }
    let Some(path) = inside(root, file) else {
        return Ok(failed(&format!(
            "{file} is outside {}, the folder this server was started in",
            root.display()
        )));
    };
    if path.is_dir() {
        return Ok(failed(&format!("{file} is a folder, not a file")));
    }
    let path = path.display().to_string();
    // The text given, or the file on disk when it differs from what is held.
    let meta = std::fs::metadata(&path)
        .ok()
        .map(|m| (m.len(), m.modified().ok()));
    let unchanged = state.mode.stat
        && arg("text").is_none()
        && backend.held(&path).is_some()
        && meta.is_some()
        && state.seen.get(&path) == meta.as_ref();
    let text = match arg("text") {
        Some(t) => Some(t.to_owned()),
        None if unchanged => None,
        None => match std::fs::read_to_string(&path) {
            Ok(t) => Some(t),
            Err(e) => return Ok(failed(&format!("{file}: {e}"))),
        },
    };
    if arg("text").is_none()
        && let Some(m) = meta
    {
        state.seen.insert(path.clone(), m);
    }
    if let Some(text) = text.filter(|t| backend.held(&path).as_deref() != Some(t.as_str())) {
        backend.handle(&json!({ "method": "change", "file": path, "text": text }));
    }
    let mut query = json!({ "method": "query", "file": path, "kind": tool.kind });
    if let Some(at) = at {
        query["at"] = Value::String(at.to_owned());
    }
    Ok(written(
        &backend.handle(&query).unwrap_or(Value::Null),
        state.mode,
    ))
}

fn respond(
    backend: &mut dyn Backend,
    state: &mut State,
    version: &str,
    root: &Path,
    message: &Value,
) -> Option<Value> {
    let id = message.get("id").cloned();
    let method = message.get("method").and_then(Value::as_str);
    let outcome: Outcome = match (method, &id) {
        // A notification has no id and gets no answer.
        (Some(_), None) => return None,
        (None, _) => Err((INVALID_REQUEST, "no method".to_owned())),
        (Some("initialize"), _) => {
            let asked = message
                .pointer("/params/protocolVersion")
                .and_then(Value::as_str)
                .unwrap_or_default();
            let protocol = VERSIONS
                .iter()
                .find(|v| **v == asked)
                .unwrap_or(&VERSIONS[0]);
            Ok(json!({
                "protocolVersion": protocol,
                "capabilities": { "tools": { "listChanged": false } },
                "serverInfo": { "name": "perasc", "version": version },
                "instructions": "Peras's compiler: check a file, ask the type or the declaration of a name, list its symbols, complete after a dot, format it, explain an error code. Positions are line:column from 1.",
            }))
        }
        (Some("ping"), _) => Ok(json!({})),
        (Some("tools/list"), _) => Ok(tools()),
        (Some("tools/call"), _) => call(
            backend,
            state,
            root,
            message.get("params").unwrap_or(&Value::Null),
        ),
        (Some(other), _) => Err((METHOD_NOT_FOUND, format!("no method `{other}`"))),
    };
    let id = id.unwrap_or(Value::Null);
    Some(match outcome {
        Ok(result) => json!({ "jsonrpc": "2.0", "id": id, "result": result }),
        Err((code, message)) => {
            json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } })
        }
    })
}

/// Serves MCP on `input` and `out`, a message a line, until the input ends;
/// `version` is the server's, `root` the folder files must lie in.
///
/// # Errors
///
/// When the input or the output fails.
pub fn serve(
    backend: &mut dyn Backend,
    version: &str,
    root: &Path,
    input: &mut dyn BufRead,
    out: &mut dyn Write,
) -> io::Result<u8> {
    let mut state = State {
        mode: Mode::from_env(),
        ..State::default()
    };
    for line in input.lines() {
        let line = line?;
        if line.trim().is_empty() {
            continue;
        }
        let reply = match serde_json::from_str::<Value>(&line) {
            Ok(message) => respond(backend, &mut state, version, root, &message),
            Err(e) => Some(json!({
                "jsonrpc": "2.0", "id": null,
                "error": { "code": PARSE_ERROR, "message": e.to_string() },
            })),
        };
        if let Some(reply) = reply {
            writeln!(out, "{reply}")?;
            out.flush()?;
        }
    }
    Ok(0)
}

#[cfg(test)]
mod tests {
    use super::{Backend, serve};
    use serde_json::{Value, json};

    /// Answers every query with the request it was given.
    #[derive(Default)]
    struct Echo {
        texts: std::collections::HashMap<String, String>,
    }

    impl Backend for Echo {
        fn handle(&mut self, request: &Value) -> Option<Value> {
            if let (Some(f), Some(t)) = (
                request.get("file").and_then(Value::as_str),
                request.get("text").and_then(Value::as_str),
            ) {
                self.texts.insert(f.to_owned(), t.to_owned());
            }
            Some(request.clone())
        }
        fn held(&self, file: &str) -> Option<String> {
            self.texts.get(file).cloned()
        }
    }

    fn exchange(lines: &[Value]) -> Vec<Value> {
        let root = std::fs::canonicalize(".").unwrap_or_default();
        let input = lines.iter().fold(String::new(), |mut all, l| {
            all.push_str(&l.to_string());
            all.push('\n');
            all
        });
        let mut out = Vec::new();
        let served = serve(
            &mut Echo::default(),
            "0.0.1",
            &root,
            &mut input.as_bytes(),
            &mut out,
        );
        assert!(served.is_ok());
        String::from_utf8_lossy(&out)
            .lines()
            .filter_map(|l| serde_json::from_str(l).ok())
            .collect()
    }

    #[test]
    fn the_handshake_answers_the_version_asked_or_the_newest() {
        let out = exchange(&[
            json!({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-03-26"}}),
            json!({"jsonrpc": "2.0", "method": "notifications/initialized"}),
            json!({"jsonrpc": "2.0", "id": 2, "method": "initialize", "params": {"protocolVersion": "1999-01-01"}}),
            json!({"jsonrpc": "2.0", "id": 3, "method": "ping"}),
        ]);
        // The notification gets no answer.
        assert_eq!(out.len(), 3);
        assert_eq!(out[0]["result"]["protocolVersion"], "2025-03-26");
        assert_eq!(out[1]["result"]["protocolVersion"], "2025-06-18");
        assert_eq!(out[2], json!({"jsonrpc": "2.0", "id": 3, "result": {}}));
    }

    #[test]
    fn every_tool_is_listed_with_its_schema() {
        let out = exchange(&[json!({"jsonrpc": "2.0", "id": 1, "method": "tools/list"})]);
        let tools = out[0]["result"]["tools"]
            .as_array()
            .cloned()
            .unwrap_or_default();
        let names: Vec<&str> = tools.iter().filter_map(|t| t["name"].as_str()).collect();
        assert_eq!(
            names,
            [
                "check",
                "hover",
                "definition",
                "references",
                "symbols",
                "completion",
                "format",
                "explain"
            ]
        );
        for t in &tools {
            assert_eq!(t["inputSchema"]["type"], "object");
        }
    }

    #[test]
    fn errors_carry_json_rpc_codes() {
        let out = exchange(&[
            json!({"jsonrpc": "2.0", "id": 1, "method": "nothing"}),
            json!({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "nothing"}}),
            json!({"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "hover", "arguments": {"file": "a.peras"}}}),
            json!({"jsonrpc": "2.0", "id": 4}),
        ]);
        let codes: Vec<i64> = out
            .iter()
            .filter_map(|o| o["error"]["code"].as_i64())
            .collect();
        assert_eq!(codes, [-32601, -32602, -32602, -32600]);
    }

    #[test]
    fn a_line_that_is_not_json_is_a_parse_error() {
        let root = std::fs::canonicalize(".").unwrap_or_default();
        let mut out = Vec::new();
        let served = serve(
            &mut Echo::default(),
            "0",
            &root,
            &mut "{oops\n".as_bytes(),
            &mut out,
        );
        assert!(served.is_ok());
        let answer: Value = serde_json::from_slice(&out).unwrap_or_default();
        assert_eq!(answer["error"]["code"], -32700);
        assert_eq!(answer["id"], Value::Null);
    }

    #[test]
    fn a_path_outside_the_folder_is_refused_and_a_query_inside_answers() {
        let out = exchange(&[
            json!({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "check", "arguments": {"file": "/etc/hostname"}}}),
            json!({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "check", "arguments": {"file": "../../etc/hostname", "text": ""}}}),
            json!({"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "hover", "arguments": {"file": "new.peras", "text": "fn f() {}", "at": "1:4"}}}),
        ]);
        assert_eq!(out[0]["result"]["isError"], true);
        assert_eq!(out[1]["result"]["isError"], true);
        assert_eq!(out[2]["result"]["isError"], false);
        let asked = &out[2]["result"]["structuredContent"]["answer"];
        assert_eq!(asked["kind"], "hover");
        assert_eq!(asked["at"], "1:4");
    }

    /// Counts the texts it is given, as a `perasc serve` would analyse them.
    #[derive(Default)]
    struct Counting {
        texts: std::collections::HashMap<String, String>,
        changes: usize,
    }

    impl Backend for Counting {
        fn handle(&mut self, request: &Value) -> Option<Value> {
            if request["method"] == "change" {
                self.changes += 1;
                if let (Some(f), Some(t)) = (request["file"].as_str(), request["text"].as_str()) {
                    self.texts.insert(f.to_owned(), t.to_owned());
                }
            }
            Some(json!({ "ok": true }))
        }
        fn held(&self, file: &str) -> Option<String> {
            self.texts.get(file).cloned()
        }
    }

    /// The changes a backend sees over three calls, the file rewritten
    /// between the second and the third with the same size and time of
    /// change: what `stat` takes as unchanged, and reading compares.
    fn changes_seen(stat: bool) -> usize {
        let dir = std::env::temp_dir().join(format!("perasc-mcp-{}-{stat}", std::process::id()));
        let _ = std::fs::create_dir_all(&dir);
        let root = std::fs::canonicalize(&dir).unwrap_or_default();
        let file = root.join("a.peras");
        let _ = std::fs::write(&file, "fn a() {}");
        let when = std::fs::metadata(&file).and_then(|m| m.modified()).ok();
        let params = json!({ "name": "symbols", "arguments": { "file": "a.peras" } });
        let mut state = super::State {
            mode: super::Mode {
                text_only: false,
                stat,
            },
            ..super::State::default()
        };
        let mut b = Counting::default();
        let _ = super::call(&mut b, &mut state, &root, &params);
        let _ = super::call(&mut b, &mut state, &root, &params);
        let _ = std::fs::write(&file, "fn b() {}");
        if let (Some(t), Ok(f)) = (when, std::fs::File::options().write(true).open(&file)) {
            let _ = f.set_modified(t);
        }
        let _ = super::call(&mut b, &mut state, &root, &params);
        let _ = std::fs::remove_dir_all(&dir);
        b.changes
    }

    #[test]
    fn stat_trusts_the_size_and_the_time_reading_compares_the_text() {
        assert_eq!(changes_seen(true), 1);
        assert_eq!(changes_seen(false), 2);
    }

    #[test]
    fn text_writes_the_answer_once() {
        let once = super::written(
            &json!({ "a": 1 }),
            super::Mode {
                text_only: true,
                stat: false,
            },
        );
        assert_eq!(once["content"][0]["text"], "{\"a\":1}");
        assert!(once.get("structuredContent").is_none());
        let twice = super::written(&json!({ "a": 1 }), super::Mode::default());
        assert_eq!(twice["structuredContent"]["answer"]["a"], 1);
    }
}
