//! The pages of the errors are true (method M117): the program under a page's
//! "Example" is refused with the page's code, and no other, and the one under
//! its "Fix" builds, in English and in French, through the whole compiler, as
//! `perasc build` runs it.
//!
//! A block is a program of its own, `main.peras` or `main.apeiron`. Where a
//! section needs several files, a block `peras file units.peras` writes one
//! beside its programs, and `peras main shapes.peras` names a program. A
//! section that is neither the example nor the fix says what its blocks do,
//! `peras build` or `peras error E0xxx`.

use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

use perasc_diag::i18n::Localizer;
use perasc_diag::messages::Language;
use perasc_driver::{DirectOptions, ToolError};

/// Codes no longer issued: their example builds, which their page says.
const RETIRED: &[&str] = &["E0211"];

/// Pages whose example no block of Peras can show: characters an editor hides,
/// 128 parentheses.
const SHOWN_AS_TEXT: &[&str] = &["E0007", "E0111"];

/// A page with no program at all: a file of 4 GiB.
const WITHOUT_PROGRAM: &[&str] = &["E0008"];

/// A block of code: the words after its fence, and its text.
struct Block {
    info: Vec<String>,
    code: String,
}

/// A page's sections: their titles, each with its blocks of Peras.
fn sections(page: &str) -> Vec<(String, Vec<Block>)> {
    let mut out: Vec<(String, Vec<Block>)> = vec![(String::new(), Vec::new())];
    let mut open: Option<Block> = None;
    for line in page.lines() {
        if let Some(block) = &mut open {
            if line == "```" {
                if let (Some(block), Some((_, blocks))) = (open.take(), out.last_mut()) {
                    blocks.push(block);
                }
            } else {
                block.code.push_str(line);
                block.code.push('\n');
            }
        } else if let Some(info) = line.strip_prefix("```") {
            open = Some(Block {
                info: info.split_whitespace().map(str::to_owned).collect(),
                code: String::new(),
            });
        } else if let Some(title) = line.strip_prefix("## ") {
            out.push((title.to_owned(), Vec::new()));
        }
    }
    for (_, blocks) in &mut out {
        blocks.retain(|b| {
            matches!(
                b.info.first().map(String::as_str),
                Some("peras" | "apeiron")
            )
        });
    }
    out
}

/// The codes of the errors a program gives, built in `dir`; none when it
/// builds.
fn codes(dir: &Path, name: &str, code: &str) -> Vec<String> {
    let path = dir.join(name);
    let _ = fs::write(&path, code);
    let english = Localizer::new(Language::English);
    let checked = perasc_driver::check_file(&path, code);
    let mut found: Vec<String> = checked
        .diagnostics
        .iter()
        .map(|d| d.code.to_string())
        .collect();
    if found.is_empty() {
        let options = DirectOptions::default();
        let built = if name.ends_with(".apeiron") {
            perasc_driver::build_managed(&path, code, true, false, &english).map(|_| ())
        } else {
            perasc_driver::build_direct_file(&path, code, "out.wasm", options, &english).map(|_| ())
        };
        match built {
            Ok(()) => {}
            Err(ToolError::Diagnostics(checked) | ToolError::InFile { checked, .. }) => {
                found.extend(checked.diagnostics.iter().map(|d| d.code.to_string()));
            }
            Err(other) => found.push(format!("{other:?}")),
        }
    }
    found.dedup();
    found
}

fn docs() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../docs")
}

#[test]
fn every_example_gives_its_code_and_every_fix_builds() {
    let work = std::env::temp_dir().join(format!("perasc-pages-{}", std::process::id()));
    let mut problems = Vec::new();
    let mut programs = 0;
    for (lang, example, fix) in [("en", "Example", "Fix"), ("fr", "Exemple", "Correction")] {
        let folder = docs().join(lang).join("errors");
        let mut pages: Vec<PathBuf> = fs::read_dir(&folder)
            .into_iter()
            .flatten()
            .flatten()
            .map(|e| e.path())
            .filter(|p| {
                p.file_stem()
                    .is_some_and(|s| s.to_string_lossy().starts_with('E'))
            })
            .collect();
        pages.sort();
        assert!(pages.len() > 80, "{lang}: only {} pages", pages.len());
        let index = fs::read_to_string(folder.join("index.md")).unwrap_or_default();
        for path in pages {
            let page = fs::read_to_string(&path).unwrap_or_default();
            let code = path
                .file_stem()
                .map(|s| s.to_string_lossy().into_owned())
                .unwrap_or_default();
            if !index.contains(&format!("| [{code}]({code}.md)")) {
                problems.push(format!("{lang}/{code}: not in the index"));
            }
            if WITHOUT_PROGRAM.contains(&code.as_str()) {
                continue;
            }
            let retired = RETIRED.contains(&code.as_str());
            let (mut examples, mut fixes) = (0, 0);
            for (title, blocks) in sections(&page) {
                // A folder for each section, with the files its programs import.
                let dir = work.join(format!("{lang}-{code}-{examples}-{fixes}"));
                let _ = fs::create_dir_all(&dir);
                for block in &blocks {
                    if let [_, word, name] = &block.info[..]
                        && word == "file"
                    {
                        let _ = fs::write(dir.join(name), &block.code);
                    }
                }
                for block in &blocks {
                    let words: Vec<&str> = block.info.iter().map(String::as_str).collect();
                    let main = format!("main.{}", words[0]);
                    let name = match words[1..] {
                        ["file", _] => continue,
                        ["main", name] => name,
                        _ => main.as_str(),
                    };
                    programs += 1;
                    let found = codes(&dir, name, &block.code);
                    let wanted: &[&str] = match words[1..] {
                        ["build"] => &[],
                        ["error", wanted] => &[wanted],
                        _ if title.starts_with(example) => {
                            examples += 1;
                            if retired { &[] } else { &[code.as_str()] }
                        }
                        _ if title.starts_with(fix) => {
                            fixes += 1;
                            &[]
                        }
                        _ => {
                            problems.push(format!(
                                "{lang}/{code}: a block under “{title}” says neither `build` nor `error`"
                            ));
                            continue;
                        }
                    };
                    if found != wanted {
                        problems.push(format!(
                            "{lang}/{code}, “{title}”, the block that begins `{}`: gives {found:?}, not {wanted:?}",
                            block.code.lines().next().unwrap_or_default()
                        ));
                    }
                }
            }
            if examples == 0 && !SHOWN_AS_TEXT.contains(&code.as_str()) {
                problems.push(format!("{lang}/{code}: no example"));
            }
            if fixes == 0 && !retired {
                problems.push(format!("{lang}/{code}: no fix"));
            }
        }
    }
    let _ = fs::remove_dir_all(&work);
    assert!(problems.is_empty(), "{}", problems.join("\n"));
    assert!(programs > 300, "only {programs} programs");
}

/// The text of a file of the repository.
fn text_of(path: &str) -> String {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .join(path);
    let text = fs::read_to_string(&path).unwrap_or_default();
    assert!(!text.is_empty(), "{}", path.display());
    text
}

/// The literals in the parentheses that follow each `call` of `source`.
fn literals_given(source: &str, call: &str) -> Vec<String> {
    let mut found = Vec::new();
    for (at, _) in source.match_indices(call) {
        let mut depth = 1;
        let mut end = at + call.len();
        for c in source[end..].chars() {
            depth += match c {
                '(' => 1,
                ')' => -1,
                _ => 0,
            };
            if depth == 0 {
                break;
            }
            end += c.len_utf8();
        }
        let given = source[at + call.len()..end].split('"').skip(1).step_by(2);
        found.extend(given.map(str::to_owned));
    }
    found
}

/// Every limit a back end names has its words in both languages, and every
/// word its limit: JSON's were "this construct" (finding F466).
#[test]
fn every_limit_has_its_words() {
    let crates = [
        "crates/perasc-ir/src/lower.rs",
        "crates/perasc-ir/src/lower/equality.rs",
        "crates/perasc-ir/src/lower/heap.rs",
        "crates/perasc-ir/src/lower/json.rs",
        "crates/perasc-ir/src/lower/maps.rs",
        "crates/perasc-ir/src/lower/shared.rs",
        "crates/perasc-ir/src/lower/values.rs",
        "crates/perasc-ir/src/lower/vectors.rs",
        "crates/perasc-codegen-js/src/expr.rs",
        "crates/perasc-codegen-js/src/lib.rs",
        "crates/perasc-codegen-js/src/methods.rs",
        "crates/perasc-codegen-js/src/stmt.rs",
        "crates/perasc-codegen-js/src/vectors.rs",
    ];
    let sources = crates.map(text_of).concat();
    let mut named = BTreeSet::new();
    for call in ["unsupported(", "not_yet(", "return Err(", "ok_or("] {
        named.extend(literals_given(&sources, call));
    }
    named.retain(|name| !name.is_empty() && !name.contains(' '));
    assert!(named.len() > 20, "{named:?}");
    for language in ["en", "fr"] {
        let messages = text_of(&format!("crates/perasc-diag/messages/{language}.ftl"));
        let words = messages
            .split_once("\ngen-unsupported = ")
            .and_then(|(_, rest)| rest.split_once("\n}"))
            .map_or("", |(words, _)| words);
        let known: BTreeSet<String> = words
            .lines()
            .filter_map(|line| Some(line.trim().strip_prefix('[')?.split_once(']')?.0.to_owned()))
            .collect();
        let unsaid: Vec<_> = named
            .iter()
            .filter(|name| *name != "other" && !known.contains(*name))
            .collect();
        assert_eq!(unsaid, Vec::<&String>::new(), "no words in {language}");
        let unused: Vec<_> = known
            .iter()
            .filter(|name| !sources.contains(&format!("\"{name}\"")))
            .collect();
        assert_eq!(
            unused,
            Vec::<&String>::new(),
            "words for nothing in {language}"
        );
    }
}
