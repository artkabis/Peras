//! Names JavaScript keeps for itself, which the code generated for either
//! mode declares under another (finding F400).

/// The words a JavaScript module reserves, and the globals the generated code
/// reads, each between two spaces: a declaration of the first would not parse,
/// and one of the second would hide the global from that code. One text: a list
/// of texts weighs a pointer, a length and a relocation more for each.
const KEPT: &str = " AbortController addEventListener arguments Array ArrayBuffer async atob \
    Atomics await BigInt BigInt64Array BigUint64Array Blob break case catch \
    class clearInterval clearTimeout console const continue DataView \
    debugger default delete dispatchEvent do document else enum Error eval \
    export extends false fetch FinalizationRegistry finally Float32Array \
    Float64Array for function globalThis if implements import in Infinity \
    instanceof Int16Array Int32Array Int8Array interface JSON let \
    localStorage Map Math MessageEvent NaN new null Number Object package \
    performance private Promise protected public RangeError \
    removeEventListener return Set setInterval setTimeout SharedArrayBuffer \
    static String structuredClone super switch Symbol TextDecoder \
    TextEncoder this throw true try TypeError typeof Uint16Array Uint32Array \
    Uint8Array undefined URL var void WebAssembly while with Worker \
    WorkerGlobalScope yield ";

/// The words JavaScript reserves, in a module as in every one of its files,
/// that Peras does not use: none names a variable, a function or a type, so
/// that a later version may give one a meaning (decision 0096).
const RESERVED: &str = "case catch debugger default delete do extends finally function \
    implements in instanceof new null package private protected public static super switch \
    this throw try typeof var void with yield";

/// Whether JavaScript reserves `name`, and Peras does not use it.
#[must_use]
pub fn reserved(name: &str) -> bool {
    RESERVED.split(' ').any(|word| word == name)
}

/// The JavaScript name of what Peras names `name`: `name$` where JavaScript
/// keeps it, which is no name in Peras.
#[must_use]
pub fn safe(name: &str) -> String {
    let end = if KEPT.contains(&[" ", name, " "].concat()) {
        "$"
    } else {
        ""
    };
    [name, end].concat()
}

/// How a declaration named by [`safe`] is exported as `name`: what goes before
/// it, and what follows it.
#[must_use]
pub fn exported(name: &str) -> (&'static str, String) {
    let declared = safe(name);
    if declared == name {
        ("export ", String::new())
    } else {
        ("", ["export { ", &declared, " as ", name, " };\n"].concat())
    }
}
