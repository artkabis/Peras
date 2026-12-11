//! Packages (decision 0073, p1): an `import` of a package by its bare name,
//! `"geometry"` for its entry or `"geometry/shapes.peras"` for another file
//! it exposes. npm is the registry: the package is found as Node finds one,
//! in the `node_modules` of the importing file's folder or of a folder above
//! it, from the file's real path, so that pnpm's links lead each package to
//! the versions it asked for; its `package.json` names what it exposes under
//! `"peras"`, one entry or a map from `"."` and `"./x.peras"` to its files.
//! Installing is the package manager's: `pnpm add geometry`.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Component, Path, PathBuf};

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
        || (Path::new(rest).extension().is_some_and(|e| e == "peras")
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
    let exposed = npm_exposed(&root.join("package.json"));
    let key = if file.is_empty() { "." } else { file };
    let target = exposed.get(key).ok_or_else(|| Failure::NotExposed {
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

/// What a `package.json` exposes under `"peras"`: one entry, or a map from
/// `"."` and `"./x.peras"` to files.
fn npm_exposed(manifest: &Path) -> BTreeMap<String, String> {
    let mut out = BTreeMap::new();
    let Some(json) = fs::read_to_string(manifest)
        .ok()
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
    else {
        return out;
    };
    match json.get("peras") {
        Some(serde_json::Value::String(entry)) => {
            out.insert(".".to_owned(), entry.clone());
        }
        Some(serde_json::Value::Object(map)) => {
            for (k, v) in map {
                if let Some(v) = v.as_str() {
                    let k = k.trim_start_matches("./");
                    let k = if k.is_empty() { "." } else { k };
                    out.insert(k.to_owned(), v.to_owned());
                }
            }
        }
        _ => {}
    }
    out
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
