//! Every module keeps the runtime's function types whole (`link.rs` copies
//! the type section as it is), so a signature that only the JSON functions of
//! decision 0067 use would grow every module, JSON or not: `json_int` took
//! two `f64` bounds, a type of its own, and 285 modules grew by 8 bytes. Every
//! type of the runtime must be used by what is left once the JSON functions
//! are pruned away. The same holds for `padStart`'s functions (decision 0074):
//! `fmt_int_pad_append` took `(i32, i64, i32, i32)`, a type of its own, and
//! 340 modules grew by 7 bytes.

use perasc_runtime::{Allocator, prune};
use std::collections::BTreeSet;
use wasmparser::{Parser, Payload, TypeRef};

/// The number of function types of a module, and those its imports and
/// functions use.
fn types(wasm: &[u8]) -> Result<(u32, BTreeSet<u32>), String> {
    let mut count = 0;
    let mut used = BTreeSet::new();
    for payload in Parser::new(0).parse_all(wasm) {
        match payload.map_err(|e| e.to_string())? {
            Payload::TypeSection(section) => count = section.count(),
            Payload::ImportSection(section) => {
                for import in section.into_imports().flatten() {
                    if let TypeRef::Func(ty) = import.ty {
                        used.insert(ty);
                    }
                }
            }
            Payload::FunctionSection(section) => {
                used.extend(section.into_iter().flatten());
            }
            _ => {}
        }
    }
    Ok((count, used))
}

/// The names of the functions a module exports.
fn exports(wasm: &[u8]) -> Vec<String> {
    let mut names = Vec::new();
    for payload in Parser::new(0).parse_all(wasm) {
        if let Ok(Payload::ExportSection(section)) = payload {
            for export in section.into_iter().flatten() {
                if export.kind == wasmparser::ExternalKind::Func {
                    names.push(export.name.to_owned());
                }
            }
        }
    }
    names
}

/// A feature that a program may not use, and its functions by their names.
type Feature = (&'static str, fn(&str) -> bool);

/// The functions of each feature, by their names.
const FEATURES: [Feature; 2] = [
    ("JSON", |n| n.starts_with("json_")),
    ("padStart", |n| n.contains("_pad_")),
];

#[test]
fn a_feature_brings_no_type_of_its_own() -> Result<(), String> {
    for (feature, of) in FEATURES {
        without(feature, of)?;
    }
    Ok(())
}

fn without(feature: &str, of: fn(&str) -> bool) -> Result<(), String> {
    for allocator in [Allocator::Debug, Allocator::Tlsf] {
        for simd in [true, false] {
            let runtime = allocator.runtime(simd);
            let names = exports(runtime);
            assert!(names.iter().any(|n| of(n)), "no {feature} function to test");
            let keep: Vec<&str> = names
                .iter()
                .map(String::as_str)
                .filter(|n| !of(n))
                .collect();
            let without = prune(runtime, &keep)?;
            let (count, used) = types(&without)?;
            let unused: Vec<u32> = (0..count).filter(|t| !used.contains(t)).collect();
            assert!(
                unused.is_empty(),
                "{allocator:?}, simd {simd}: types {unused:?} only the {feature} functions use"
            );
        }
    }
    Ok(())
}
