//! Names of JavaScript that Peras does not have, or has under another name:
//! the key of the fix that says what to write instead, in `check-js-global` and
//! `check-js-member` of the messages (finding F451).

use crate::builtins::MATH;
use crate::ty::Ty;

/// A global of JavaScript.
pub fn global(name: &str) -> Option<&'static str> {
    Some(match name {
        "undefined" | "null" => "none",
        "console" => "console",
        "JSON" => "json",
        "Math.random" => "random",
        "String" => "string",
        "Number" | "BigInt" => "number",
        "Boolean" => "boolean",
        "parseInt" | "parseFloat" => "parse",
        "isNaN" | "isFinite" => "nan",
        "Object" => "object",
        "Date" => "date",
        "Error" | "TypeError" | "RangeError" => "error",
        "this" => "self",
        "localStorage" | "sessionStorage" => "storage",
        "performance" => "clock",
        "window"
        | "globalThis"
        | "navigator"
        | "location"
        | "history"
        | "alert"
        | "Promise"
        | "Intl"
        | "RegExp"
        | "URL"
        | "WebSocket"
        | "Worker"
        | "AbortController"
        | "crypto"
        | "process"
        | "require"
        | "requestAnimationFrame"
        | "cancelAnimationFrame"
        | "queueMicrotask"
        | "structuredClone" => "extern",
        _ => return None,
    })
}

/// A member of a type the language provides.
pub fn member(ty: &Ty, name: &str) -> Option<&'static str> {
    Some(match (ty, name) {
        (Ty::String, "charAt" | "at" | "substring" | "substr") => "part",
        (Ty::String, "charCodeAt" | "codePointAt") => "bytes",
        (Ty::String, "concat") => "plus",
        (Ty::String, "padEnd") => "pad-end",
        (Ty::String, "trimStart" | "trimEnd") => "trim",
        (Ty::String, "localeCompare") => "order",
        (Ty::String, "match" | "matchAll" | "search") => "regex",
        (Ty::Array(_), "at") => "index",
        (Ty::Array(_), "fill") => "fill",
        (Ty::Array(_), "splice") => "splice",
        (Ty::Array(_), "flat" | "flatMap") => "flat",
        (Ty::Array(_), "toSorted" | "toReversed") => "copy",
        (Ty::Array(_), "join") => "join",
        (Ty::Array(_), "sort") => "sort",
        (Ty::Option(_), "map" | "unwrap" | "expect" | "value" | "get") => "option",
        (Ty::Map(..) | Ty::Set(_), "length") => "size",
        (Ty::Array(_) | Ty::String, "size") => "length",
        (Ty::Int(_), "sign") => "sign",
        (Ty::Int(_), _) if MATH.contains(&name) => "float",
        (_, "clz32") if ty.is_numeric() => "clz32",
        (_, "imul") if ty.is_numeric() => "imul",
        (_, "fround") if ty.is_numeric() => "fround",
        (_, "toPrecision" | "toLocaleString") if ty.is_numeric() => "format",
        _ => return None,
    })
}
