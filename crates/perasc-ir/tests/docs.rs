//! The documentation is true. Every Peras block of the guide and the reference,
//! in English and French, is compiled, and must do what its label says:
//!
//! - `peras build`: checked and compiled to IR, verified;
//! - `peras`: checked, and not compiled yet (only `E0900`);
//! - `peras error E0xxx`: refused with that code;
//! - `peras planned`: refused by the parser or the checker, so that the page is
//!   updated when the feature lands;
//! - `peras file <name>`: compiled as `peras build`, and kept as `./<name>`
//!   for the blocks after it on its page to import;
//! - `peras main`: compiled with the files it imports, into one module, as
//!   `perasc build` does (decision 0022).
//!
//! An `apeiron` block is a managed module, importing `./stats.peras`,
//! `./shapes.peras` or the managed `./notes.apeiron` (decision 0080):
//! `apeiron build` is checked and compiled to JavaScript, `apeiron error
//! E0xxx` refused with that code, `apeiron planned` refused.
//!
//! The method reference also lists exactly the compiler's built-in methods.

use std::fs;
use std::path::{Path, PathBuf};

use perasc_check::builtins;
use perasc_check::ty::{FloatTy, IntTy, Ty};
use perasc_diag::Diagnostic;

fn docs() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../docs")
}

/// Pages whose code blocks are checked: the guide, the reference, the home page.
fn pages() -> Vec<PathBuf> {
    let mut out = Vec::new();
    for lang in ["en", "fr"] {
        out.push(docs().join(lang).join("index.md"));
        for dir in ["guide", "reference"] {
            let mut files: Vec<PathBuf> = fs::read_dir(docs().join(lang).join(dir))
                .into_iter()
                .flatten()
                .flatten()
                .map(|e| e.path())
                .filter(|p| p.extension().is_some_and(|e| e == "md"))
                .collect();
            files.sort();
            out.extend(files);
        }
    }
    out
}

/// The owned module the managed examples import, as `./stats.peras`.
const STATS: &str = "export fn mean(xs: Array<f64>): f64 {\n\
                       return xs.reduce((a, x) => a + x, 0.0) / xs.length.toF64();\n\
                     }\n";

/// The owned module the guide's example of structures across modes imports,
/// as `./shapes.peras` (decision 0021).
const SHAPES: &str = "export struct Size {\n  width: f64;\n  height: f64;\n}\n\
                      export enum Shape {\n  Circle(f64),\n  Box(Size),\n}\n\
                      export fn area(s: Size): f64 {\n  return s.width * s.height;\n}\n";

/// An owned module as a managed one imports it.
/// The managed module the guide's blocks import (decision 0080).
const NOTES: &str = "export struct Note {\n  title: String;\n  done: bool;\n}\n\n\
impl Note {\n  fn label(self): String {\n    if (self.done) {\n      return `[x] ${self.title}`;\n    }\n    return `[ ] ${self.title}`;\n  }\n}\n\n\
export fn note(title: String): Note {\n  return Note(title, false);\n}\n";

/// A managed module, as another managed module imports it.
fn imported_managed(from: &str, source: &str) -> perasc_check::ImportedModule {
    let parsed = perasc_syntax::parse(source);
    let context = perasc_check::Context {
        managed: true,
        imports: Vec::new(),
        path: String::new(),
    };
    let analysis = perasc_check::analyze_with(&parsed.ast, source, &context);
    perasc_check::ImportedModule {
        from: from.to_owned(),
        functions: analysis.diagnostics.is_empty().then_some(analysis.exports),
        types: analysis.exported_types,
        circle: None,
    }
}

fn imported(from: &str, source: &str) -> perasc_check::ImportedModule {
    perasc_check::ImportedModule {
        from: from.to_owned(),
        functions: perasc_check::exports_of(source),
        types: perasc_check::module_exports(source)
            .map(|(_, types)| types)
            .unwrap_or_default(),
        circle: None,
    }
}

/// A managed module's errors: syntax, checks, then JavaScript generation.
fn compile_managed(source: &str) -> Vec<Diagnostic> {
    let parsed = perasc_syntax::parse(source);
    if !parsed.diagnostics.is_empty() {
        return parsed.diagnostics;
    }
    let context = perasc_check::Context {
        managed: true,
        imports: vec![
            imported("./stats.peras", STATS),
            imported("./shapes.peras", SHAPES),
            imported_managed("./notes.apeiron", NOTES),
        ],
        path: String::new(),
    };
    let analysis = perasc_check::analyze_with(&parsed.ast, source, &context);
    if !analysis.diagnostics.is_empty() {
        return analysis.diagnostics;
    }
    let options = perasc_codegen_js::Options::default();
    perasc_codegen_js::generate(&parsed.ast, &analysis, &options)
        .err()
        .unwrap_or_default()
}

/// The `apeiron` blocks of a page: their label and their code.
fn managed_blocks(page: &str) -> Vec<(String, String)> {
    let mut out = Vec::new();
    for block in page.split("```apeiron").skip(1) {
        let Some((info, body)) = block.split_once('\n') else {
            continue;
        };
        let Some((code, _)) = body.split_once("\n```") else {
            continue;
        };
        out.push((info.trim().to_owned(), code.to_owned()));
    }
    out
}

#[test]
fn every_managed_block_does_what_its_label_says() {
    let mut problems = Vec::new();
    let mut counted = 0;
    for path in pages() {
        let page = fs::read_to_string(&path).unwrap_or_default();
        let name = path
            .strip_prefix(docs())
            .unwrap_or(&path)
            .display()
            .to_string();
        for (info, code) in managed_blocks(&page) {
            counted += 1;
            let found = codes(&compile_managed(&code));
            let first = code
                .lines()
                .find(|l| !l.trim().is_empty())
                .unwrap_or("")
                .trim();
            let at = format!("{name}, block starting `{first}`");
            match info.split_whitespace().collect::<Vec<_>>().as_slice() {
                ["build"] => {
                    if !found.is_empty() {
                        problems.push(format!("{at}: does not compile: {found:?}"));
                    }
                }
                ["error", code] => {
                    if !found.iter().any(|c| c == code) {
                        problems.push(format!("{at}: expected {code}, got {found:?}"));
                    }
                }
                ["planned"] => {
                    if found.is_empty() {
                        problems.push(format!("{at}: is accepted now: update the page"));
                    }
                }
                _ => problems.push(format!("{at}: unknown label `apeiron {info}`")),
            }
        }
    }
    assert!(problems.is_empty(), "{}", problems.join("\n"));
    assert!(counted >= 10, "only {counted} managed blocks checked");
}

/// The Peras blocks of a page: their label and their code.
fn blocks(page: &str) -> Vec<(String, String)> {
    let mut out = Vec::new();
    let mut rest = page;
    while let Some(start) = rest.find("```peras") {
        let after = &rest[start + 3..];
        let Some((info, body)) = after.split_once('\n') else {
            break;
        };
        let Some((code, tail)) = body.split_once("\n```") else {
            break;
        };
        out.push((info.trim().to_owned(), code.to_owned()));
        rest = tail;
    }
    out
}

/// The errors of each stage: syntax and checks, then lowering.
fn compile(source: &str) -> (Vec<Diagnostic>, Vec<Diagnostic>) {
    let mut parsed = perasc_syntax::parse(source);
    if !parsed.diagnostics.is_empty() {
        return (parsed.diagnostics, Vec::new());
    }
    let mut analysis = perasc_check::analyze(&parsed.ast, source);
    if !analysis.diagnostics.is_empty() {
        return (analysis.diagnostics, Vec::new());
    }
    perasc_check::chains::unroll(&mut parsed.ast, &mut analysis, false);
    // Overflow checked, as `perasc build` lowers by default (finding F333).
    match perasc_ir::lower_with(&parsed.ast, &analysis, true) {
        Ok(module) => {
            assert_eq!(perasc_ir::verify(&module), Ok(()), "{module}");
            (Vec::new(), Vec::new())
        }
        Err(errors) => (Vec::new(), errors),
    }
}

/// A block that imports `./<name>` files of its page, compiled with them into
/// one module (decision 0022): its errors, or those of a file it names.
fn compile_main(source: &str, files: &std::collections::HashMap<String, String>) -> Vec<String> {
    let mut parsed = perasc_syntax::parse(source);
    if !parsed.diagnostics.is_empty() {
        return codes(&parsed.diagnostics);
    }
    let mut libs = Vec::new();
    for item in &parsed.ast.items {
        let perasc_syntax::ast::ItemKind::Import(decl) = &item.kind else {
            continue;
        };
        let Some(text) = decl.from.strip_prefix("./").and_then(|n| files.get(n)) else {
            return vec![format!("no file `{}` on the page", decl.from)];
        };
        let mut lib = perasc_syntax::parse(text);
        let mut analysis = perasc_check::analyze(&lib.ast, text);
        if !lib.diagnostics.is_empty() || !analysis.diagnostics.is_empty() {
            return vec![format!("`{}` does not compile", decl.from)];
        }
        perasc_check::chains::unroll(&mut lib.ast, &mut analysis, false);
        libs.push((decl.from.clone(), lib.ast, analysis));
    }
    let context = perasc_check::Context {
        managed: false,
        imports: libs
            .iter()
            .map(|(from, _, analysis)| perasc_check::ImportedModule {
                from: from.clone(),
                functions: Some(analysis.exports.clone()),
                types: analysis.exported_types.clone(),
                circle: None,
            })
            .collect(),
        path: String::new(),
    };
    let mut analysis = perasc_check::analyze_with(&parsed.ast, source, &context);
    if !analysis.diagnostics.is_empty() {
        return codes(&analysis.diagnostics);
    }
    perasc_check::chains::unroll(&mut parsed.ast, &mut analysis, false);
    let mut units: Vec<perasc_ir::Unit<'_>> = libs
        .iter()
        .map(|(_, ast, analysis)| perasc_ir::Unit {
            ast,
            analysis,
            imports: std::collections::HashMap::new(),
        })
        .collect();
    units.push(perasc_ir::Unit {
        ast: &parsed.ast,
        analysis: &analysis,
        imports: libs
            .iter()
            .enumerate()
            .map(|(i, (from, _, _))| (from.clone(), i))
            .collect(),
    });
    match perasc_ir::lower_units(&units, false) {
        Ok(module) => {
            assert_eq!(perasc_ir::verify(&module), Ok(()), "{module}");
            Vec::new()
        }
        Err(errors) => errors.iter().flat_map(|(_, d)| codes(d)).collect(),
    }
}

fn codes(errors: &[Diagnostic]) -> Vec<String> {
    errors.iter().map(|d| d.code.to_string()).collect()
}

#[test]
fn every_code_block_does_what_its_label_says() {
    let mut problems = Vec::new();
    let mut counted = 0;
    for path in pages() {
        let page = fs::read_to_string(&path).unwrap_or_default();
        let name = path
            .strip_prefix(docs())
            .unwrap_or(&path)
            .display()
            .to_string();
        let mut files = std::collections::HashMap::new();
        for (info, code) in blocks(&page) {
            counted += 1;
            let words: Vec<&str> = info.split_whitespace().collect();
            let (check, lower) = compile(&code);
            let first = code
                .lines()
                .find(|l| !l.trim().is_empty())
                .unwrap_or("")
                .trim();
            let at = format!("{name}, block starting `{first}`");
            match words.as_slice() {
                ["peras", "file", name] => {
                    if !check.is_empty() || !lower.is_empty() {
                        problems.push(format!("{at}: does not compile alone"));
                    }
                    files.insert((*name).to_owned(), code.clone());
                }
                ["peras", "main"] => {
                    let found = compile_main(&code, &files);
                    if !found.is_empty() {
                        problems.push(format!("{at}: does not compile: {found:?}"));
                    }
                }
                ["peras", "build"] => {
                    if !check.is_empty() || !lower.is_empty() {
                        problems.push(format!(
                            "{at}: does not compile: {:?}",
                            codes(&check)
                                .into_iter()
                                .chain(codes(&lower))
                                .collect::<Vec<_>>()
                        ));
                    }
                }
                ["peras"] => {
                    if !check.is_empty() {
                        problems.push(format!("{at}: refused: {:?}", codes(&check)));
                    } else if lower.is_empty() {
                        problems.push(format!("{at}: compiles: label it `peras build`"));
                    } else if codes(&lower).iter().any(|c| c != "E0900") {
                        problems.push(format!("{at}: lowering fails: {:?}", codes(&lower)));
                    }
                }
                ["peras", "error", code] => {
                    let all: Vec<String> = codes(&check).into_iter().chain(codes(&lower)).collect();
                    if !all.iter().any(|c| c == code) {
                        problems.push(format!("{at}: expected {code}, got {all:?}"));
                    }
                }
                ["peras", "planned"] => {
                    if check.is_empty() {
                        problems.push(format!(
                            "{at}: is accepted now: the feature landed, update the page"
                        ));
                    }
                }
                _ => problems.push(format!("{at}: unknown label `{info}`")),
            }
        }
    }
    assert!(problems.is_empty(), "{}", problems.join("\n"));
    assert!(counted >= 60, "only {counted} blocks checked");
}

/// The browser reference lists every type, member and global the compiler
/// knows, and nothing else.
#[test]
fn the_browser_reference_lists_exactly_the_browser_api() {
    use perasc_check::browser::{GLOBALS, Host, members};
    for lang in ["en", "fr"] {
        let page =
            fs::read_to_string(docs().join(lang).join("reference/browser.md")).unwrap_or_default();
        let mut known: Vec<String> = GLOBALS.iter().map(|g| (*g).to_owned()).collect();
        for host in Host::ALL {
            assert!(
                page.contains(&format!("`{}`", host.name())),
                "{lang}/reference/browser.md does not document `{}`",
                host.name()
            );
            known.push(host.name().to_owned());
            for (name, _) in members(host) {
                known.push(name.to_owned());
                assert!(
                    page.contains(&format!("`{name}`")) || page.contains(&format!("`{name}(")),
                    "{lang}/reference/browser.md does not document `{name}` of `{}`",
                    host.name()
                );
            }
            if host.has_events() {
                known.push("on".to_owned());
            }
        }
        // `Instant.now()`, the clock of decision 0039, is listed with the globals.
        known.extend([
            "Group.new".to_owned(),
            "Instant.now".to_owned(),
            "new".to_owned(),
        ]);
        // Every name written in the first cell of a table is known.
        for line in page
            .lines()
            .filter(|l| l.starts_with('|') && !l.starts_with("| -"))
        {
            let first_cell = line.split('|').nth(1).unwrap_or("");
            for part in first_cell.split('`').skip(1).step_by(2) {
                let name = part.split(['(', ' ']).next().unwrap_or("");
                assert!(
                    known.iter().any(|k| k == name)
                        || ["Member", "Global", "Membre", "Globale"].contains(&name),
                    "{lang}/reference/browser.md documents `{name}`, which the compiler does not know"
                );
            }
        }
    }
}

#[test]
fn the_method_reference_lists_exactly_the_built_in_methods() {
    let receivers = [
        Ty::Int(IntTy::I32),
        Ty::Float(FloatTy::F64),
        Ty::Bool,
        Ty::Array(Box::new(Ty::Int(IntTy::I32))),
        Ty::String,
        Ty::Option(Box::new(Ty::Int(IntTy::I32))),
        Ty::Result(Box::new(Ty::Int(IntTy::I32)), Box::new(Ty::String)),
        Ty::Map(Box::new(Ty::String), Box::new(Ty::Int(IntTy::I32))),
        Ty::Set(Box::new(Ty::Int(IntTy::I32))),
        Ty::Array(Box::new(Ty::Int(IntTy::U8))),
    ];
    let known: Vec<&str> = receivers.iter().flat_map(builtins::members).collect();
    for lang in ["en", "fr"] {
        let page =
            fs::read_to_string(docs().join(lang).join("reference/methods.md")).unwrap_or_default();
        for name in &known {
            assert!(
                page.contains(&format!("`{name}(")) || page.contains(&format!("`{name}`")),
                "{lang}/reference/methods.md does not document `{name}`"
            );
        }
        // Every `name(` written in a table is a method the compiler knows.
        for line in page.lines().filter(|l| l.starts_with('|')) {
            let first_cell = line.split('|').nth(1).unwrap_or("");
            for part in first_cell.split('`').skip(1).step_by(2) {
                let Some((name, _)) = part.split_once('(') else {
                    continue;
                };
                // The constructors, called on the type.
                if matches!(name, "Map.new" | "Set.new") {
                    continue;
                }
                assert!(
                    known.contains(&name),
                    "{lang}/reference/methods.md documents `{name}`, which the compiler does not know"
                );
            }
        }
    }
}
