//! Packages (decision 0073, p1): an `import` of a package by its bare name,
//! `"geometry"` for its entry or `"geometry/shapes.peras"` for another file
//! it exposes. npm is the registry: the package is found as Node finds one,
//! in the `node_modules` of the importing file's folder or of a folder above
//! it, from the file's real path, so that pnpm's links lead each package to
//! the versions it asked for; its `package.json` names what it exposes under
//! `"peras"`, one entry or a map from `"."` and `"./x.peras"` to its files.
//! Installing is the package manager's: `pnpm add geometry`.
//!
//! A managed module (decision 0091) takes the half written for it, under
//! `"apeiron"` beside `"peras"`, and the owned one when there is no other.
//! The name is replaced by the path of its file before the module is checked
//! ([`link`]), so that nothing after it knows of packages.

use std::fs;
use std::path::{Component, Path, PathBuf};

use perasc_syntax::ast::{Ast, ItemKind};

use crate::Mode;

/// Why a bare import names no file.
#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Failure {
    /// No package of that name is installed for the importing file.
    Missing {
        /// The package's name.
        name: String,
    },
    /// The package is there, and exposes no such file.
    NotExposed {
        /// The package's name.
        name: String,
        /// The file asked of it.
        file: String,
    },
    /// The name is not one a package can have.
    BadName,
}

/// A bare import split into its package's name and the file asked of it,
/// `""` for the entry.
fn split(spec: &str) -> Option<(&str, &str)> {
    let (name, rest) = match spec.find('/') {
        Some(at) => (&spec[..at], &spec[at + 1..]),
        None => (spec, ""),
    };
    let named = !name.is_empty()
        && name
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-' || b == b'_');
    let inside = rest.is_empty()
        || (Mode::from_path(Path::new(rest)).is_some()
            && Path::new(rest)
                .components()
                .all(|c| matches!(c, Component::Normal(_))));
    (named && inside).then_some((name, rest))
}

/// The file a bare import of the module at `path` names, if there is one.
#[must_use]
pub fn resolve(path: &Path, spec: &str) -> Option<PathBuf> {
    resolve_why(path, spec).ok()
}

/// Why [`resolve`] finds nothing for a bare import.
#[must_use]
pub fn failure(path: &Path, spec: &str) -> Option<Failure> {
    // A path, `"./page.apeiron"`, is no package: its own checks answer it.
    if spec.starts_with('.') || spec.starts_with('/') {
        return None;
    }
    resolve_why(path, spec).err()
}

/// [`resolve`], or why it finds nothing.
///
/// # Errors
///
/// Why no file is found.
pub fn resolve_why(path: &Path, spec: &str) -> Result<PathBuf, Failure> {
    let (name, file) = split(spec).ok_or(Failure::BadName)?;
    let missing = || Failure::Missing {
        name: name.to_owned(),
    };
    let here = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let folder = here.parent().unwrap_or_else(|| Path::new(""));
    let root = folder
        .ancestors()
        .map(|d| d.join("node_modules").join(name))
        .find(|d| d.join("package.json").is_file())
        .ok_or_else(missing)?;
    let root = fs::canonicalize(&root).unwrap_or(root);
    let manifest: Option<serde_json::Value> = fs::read_to_string(root.join("package.json"))
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok());
    let exposed = |field: &str| exposed(manifest.as_ref()?.get(field)?, file);
    let half = if Mode::from_path(path) == Some(Mode::Managed) {
        exposed("apeiron")
    } else {
        None
    };
    let target = half.or_else(|| exposed("peras"));
    let target = target.ok_or_else(|| Failure::NotExposed {
        name: name.to_owned(),
        file: file.to_owned(),
    })?;
    let target = target.trim_start_matches("./");
    let inside = Path::new(target)
        .components()
        .all(|c| matches!(c, Component::Normal(_)));
    if !inside {
        return Err(Failure::NotExposed {
            name: name.to_owned(),
            file: file.to_owned(),
        });
    }
    Ok(root.join(target))
}

/// Replaces each package a managed module at `path` imports by the path of its
/// file, `"./../node_modules/geometry/src/index.peras"`, which `./..` tells
/// from one a program may write. One not found keeps its name.
pub fn link(path: &Path, ast: &mut Ast) {
    for item in &mut ast.items {
        let ItemKind::Import(decl) = &mut item.kind else {
            continue;
        };
        if decl.from.starts_with("./../") {
            decl.from.replace_range(..2, "");
        } else if !decl.from.starts_with(['.', '/'])
            && let Some(file) = resolve(path, &decl.from)
        {
            decl.from = relative(path, &file);
        }
    }
}

/// `file`, as the module at `path` writes it.
fn relative(path: &Path, file: &Path) -> String {
    let text = |p: &Path| {
        let real = fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf());
        real.to_string_lossy().replace('\\', "/")
    };
    let (here, file) = (text(path), text(file));
    let same = |(a, b): &(u8, u8)| a == b;
    let shared = here.bytes().zip(file.bytes()).take_while(same).count();
    // The last folder both are in ends at a `/` they share.
    let shared = here[..here.floor_char_boundary(shared)]
        .rfind('/')
        .map_or(0, |at| at + 1);
    let up = "../".repeat(here[shared..].matches('/').count());
    format!("./{up}{}", &file[shared..])
}

/// The file a field of a `package.json` gives for `file`, `""` for the entry:
/// the field is the entry itself, or a map from `"."` and `"./x.peras"`.
fn exposed<'a>(field: &'a serde_json::Value, file: &str) -> Option<&'a str> {
    match field {
        serde_json::Value::String(entry) if file.is_empty() => Some(entry),
        serde_json::Value::Object(map) => map
            .iter()
            .find(|(k, _)| {
                let k = k.trim_start_matches("./");
                k == file || (k == "." && file.is_empty())
            })
            .and_then(|(_, v)| v.as_str()),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_bare_import_is_split_into_its_package_and_file() {
        assert_eq!(split("geometry"), Some(("geometry", "")));
        assert_eq!(
            split("geometry/shapes.peras"),
            Some(("geometry", "shapes.peras"))
        );
        assert_eq!(split("geometry/../x.peras"), None);
        assert_eq!(split("Geometry"), None);
        assert_eq!(split("geometry/x.js"), None);
    }
}
