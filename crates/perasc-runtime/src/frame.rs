//! Decision 0081, prototype f4: the `@frame` rule proved on the WebAssembly.
//! Once a module is built, its call graph is walked from each `@frame`
//! function, through the runtime it imports: one that can reach a
//! `memory.grow`, or calls a function it cannot see (`call_indirect`), is
//! refused. The runtime's `alloc` reaches its `memory.grow`; a function that
//! reaches none of them leaves the memory as it found it.

use wasmparser::ExternalKind;

use crate::PruneError;
use crate::prune::{Shape, shape};

/// Whether each function of `shape`, imported ones first, can grow the
/// memory, an import doing so when `imported` says it does.
fn growing(shape: &Shape, imported: impl Fn(&str) -> bool) -> Vec<bool> {
    let mut out: Vec<bool> = shape.imports.iter().map(|name| imported(name)).collect();
    out.extend(&shape.grows);
    let base = shape.imports.len();
    loop {
        let mut changed = false;
        for (i, calls) in shape.callees.iter().enumerate() {
            if !out[base + i]
                && calls
                    .iter()
                    .any(|&c| out.get(c as usize).copied().unwrap_or(true))
            {
                out[base + i] = true;
                changed = true;
            }
        }
        if !changed {
            return out;
        }
    }
}

/// Which of the functions `from` of `module`, by index among its own
/// functions, can grow the memory, themselves or through what they call, the
/// runtime `runtime` they import included. An import the runtime does not
/// export is JavaScript's `Math`, which leaves the memory alone.
///
/// # Errors
///
/// When either module cannot be read.
pub fn frame_grows(module: &[u8], runtime: &[u8], from: &[u32]) -> Result<Vec<bool>, PruneError> {
    let runtime = shape(runtime)?;
    let in_runtime = growing(&runtime, |_| false);
    let grows = |name: &str| {
        runtime.exports.iter().any(|(n, kind, i)| {
            n == name
                && *kind == ExternalKind::Func
                && in_runtime.get(*i as usize).copied().unwrap_or(true)
        })
    };
    let module = shape(module)?;
    let all = growing(&module, grows);
    let base = module.imports.len();
    Ok(from
        .iter()
        .map(|&i| all.get(base + i as usize).copied().unwrap_or(true))
        .collect())
}
