//! What checks is typed: in a program without an error, every expression has a
//! type, whole. `x == None` had none, which `let text: String = x == None`
//! took for a `String` (finding F456).

use std::path::{Path, PathBuf};

use perasc_check::ty::Ty;

/// Whether the checker left something of this type unsaid.
fn unknown(ty: &Ty) -> bool {
    match ty {
        Ty::Error => true,
        Ty::Array(t) | Ty::Option(t) | Ty::Set(t) | Ty::Rc(t) => unknown(t),
        Ty::Map(a, b) | Ty::Result(a, b) => unknown(a) || unknown(b),
        Ty::Callback(params, ret) => params.iter().any(unknown) || unknown(ret),
        _ => false,
    }
}

/// The files of `dir` whose name ends in one of `ends`, dependencies aside.
fn files(dir: &Path, ends: &[&str], out: &mut Vec<PathBuf>) {
    let mut entries: Vec<PathBuf> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .collect();
    entries.sort();
    for path in entries {
        let name = path.file_name().unwrap_or_default().to_string_lossy();
        if path.is_dir() {
            if !matches!(&*name, "target" | "node_modules" | "dist" | ".git") {
                files(&path, ends, out);
            }
        } else if ends.iter().any(|end| name.ends_with(end)) {
            out.push(path);
        }
    }
}

/// The programs of a page: the text of each block, named as a file of its mode.
fn blocks(page: &str) -> Vec<(&'static str, String)> {
    let mut out = Vec::new();
    let mut open: Option<(&str, String)> = None;
    for line in page.lines() {
        if let Some((name, text)) = &mut open {
            if line == "```" {
                out.push((*name, std::mem::take(text)));
                open = None;
            } else {
                text.push_str(line);
                text.push('\n');
            }
        } else if let Some(info) = line.strip_prefix("```") {
            open = match info.split_whitespace().next() {
                Some("peras") => Some(("page.peras", String::new())),
                Some("apeiron") => Some(("page.apeiron", String::new())),
                _ => None,
            };
        }
    }
    out
}

#[test]
fn every_expression_of_a_program_that_checks_has_a_type() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    let mut programs = Vec::new();
    let mut found = Vec::new();
    files(&root, &[".peras", ".apeiron"], &mut found);
    for path in found {
        let source = std::fs::read_to_string(&path).unwrap_or_default();
        programs.push((path, source));
    }
    let mut pages = Vec::new();
    files(&root.join("docs/en"), &[".md"], &mut pages);
    for page in pages {
        let text = std::fs::read_to_string(&page).unwrap_or_default();
        for (name, source) in blocks(&text) {
            programs.push((page.with_extension("").join(name), source));
        }
    }
    let (checked, untyped) = untyped(&root, programs);
    assert!(
        untyped.is_empty(),
        "{} in {checked} programs:\n{}",
        untyped.len(),
        untyped.join("\n")
    );
    assert!(checked > 500, "only {checked} programs check");
}

/// Every pair of values, compared, joined, chosen between or held together: an
/// error, or a type.
#[test]
fn every_pair_of_values_has_an_error_or_a_type() {
    let head = "struct P {\n  x: i32;\n}\nenum E {\n  A,\n  B(i32),\n}\n\
                export fn yes(): bool {\n  return true;\n}\n\
                export fn ints(): Array<i32> {\n  return [1];\n}\n\
                export fn one(): Option<i32> {\n  return Some(1);\n}\n\
                fn read(): Result<i32, String> {\n  return Ok(1);\n}\n\
                fn table(): Map<String, i32> {\n  return Map.new();\n}\n";
    let values = [
        "1",
        "1.5",
        "yes()",
        "\"a\"",
        "None",
        "Some(1)",
        "Some(None)",
        "one()",
        "[]",
        "[1]",
        "[None]",
        "[[]]",
        "ints()",
        "Ok(1)",
        "Err(\"e\")",
        "read()",
        "P(1)",
        "E.A",
        "E.B(2)",
        "table()",
        "Map.new()",
        "(1, \"a\")",
        "(None, [])",
    ];
    let mut programs = Vec::new();
    for a in values {
        for b in values {
            for made in [
                format!("{a} == {b}"),
                format!("{a} < {b}"),
                format!("{a} + {b}"),
                format!("yes() && {a} != {b}"),
                format!("match (yes()) {{ true => {a}, false => {b} }}"),
                format!("[{a}, {b}]"),
                format!("({a}, {b})"),
                format!("Some({a}) == Some({b})"),
            ] {
                let source = format!(
                    "{head}fn made(): bool {{\n  const r = {made};\n  return r == r;\n}}\n\
                     export fn f(): bool {{\n  return made();\n}}\n"
                );
                for mode in ["peras", "apeiron"] {
                    programs.push((PathBuf::from(format!("{made}.{mode}")), source.clone()));
                }
            }
        }
    }
    let (checked, untyped) = untyped(Path::new(""), programs);
    assert!(
        untyped.is_empty(),
        "{} in {checked} programs:\n{}",
        untyped.len(),
        untyped.join("\n")
    );
    assert!(checked > 500, "only {checked} programs check");
}

/// How many of the programs check, and their expressions without a type.
fn untyped(root: &Path, programs: Vec<(PathBuf, String)>) -> (usize, Vec<String>) {
    let mut checked = 0;
    let mut untyped = Vec::new();
    for (path, source) in programs {
        let parsed = perasc_syntax::parse(&source);
        if !parsed.diagnostics.is_empty() {
            continue;
        }
        let context = perasc_driver::analysis_context(&path, &parsed.ast);
        let analysis = perasc_check::analyze_with(&parsed.ast, &source, &context);
        if !analysis.diagnostics.is_empty() {
            continue;
        }
        checked += 1;
        for (id, ty) in analysis.types.iter().filter(|(_, ty)| unknown(ty)) {
            let span = parsed.ast.expr(*id).span;
            let from = usize::try_from(span.start).unwrap_or(0);
            let to = usize::try_from(span.end).unwrap_or(0);
            untyped.push(format!(
                "{}: `{}`: {ty}",
                path.strip_prefix(root).unwrap_or(&path).display(),
                source.get(from..to).unwrap_or_default()
            ));
        }
    }
    untyped.sort();
    (checked, untyped)
}
