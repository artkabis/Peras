//! Decision 0073's prototypes: an `import` of a package by its bare name,
//! `"geometry"` for its entry or `"geometry/shapes.peras"` for another file
//! it exposes, resolved as `PERAS_PROTO_PACKAGES` says.
//!
//! - `p1`: npm is the registry. The package is found as Node finds one, in
//!   the `node_modules` of the importing file's folder or of a folder above
//!   it, from the file's real path; its `package.json` names what it exposes
//!   under `"peras"`.
//! - `p2` and `p3`: `perasc resolve` writes `peras.lock` beside the project's
//!   `peras.toml` and each package's source under `.peras/packages/`; `p2`
//!   takes them from an index and archives, `p3` from a repository and a tag.
//!   The build reads the lock and the package's `peras.toml`.
//!
//! Without `PERAS_PROTO_PACKAGES`, nothing here is reached: a bare import
//! stays an error, as before the decision.

use std::collections::BTreeMap;
use std::fmt::Write as _;
use std::fs;
use std::path::{Component, Path, PathBuf};

/// The option the prototypes are built for.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Scheme {
    /// `p1`, npm and `node_modules`.
    Npm,
    /// `p2`, Peras's own manifest, index and archives.
    Index,
    /// `p3`, a repository and a tag.
    Git,
}

/// The option `PERAS_PROTO_PACKAGES` names, if any.
#[must_use]
pub fn scheme() -> Option<Scheme> {
    match std::env::var("PERAS_PROTO_PACKAGES").ok()?.as_str() {
        "p1" => Some(Scheme::Npm),
        "p2" => Some(Scheme::Index),
        "p3" => Some(Scheme::Git),
        _ => None,
    }
}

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

/// The file a bare import of the module at `path` names, under the option
/// `PERAS_PROTO_PACKAGES` gives; `None` without it, or when there is none.
#[must_use]
pub fn resolve(path: &Path, spec: &str) -> Option<PathBuf> {
    resolve_with(scheme()?, path, spec).ok()
}

/// Why [`resolve`] finds nothing for a bare import, under the option given.
#[must_use]
pub fn failure(path: &Path, spec: &str) -> Option<Failure> {
    resolve_with(scheme()?, path, spec).err()
}

/// [`resolve`] under the option `scheme`.
///
/// # Errors
///
/// Why no file is found.
pub fn resolve_with(scheme: Scheme, path: &Path, spec: &str) -> Result<PathBuf, Failure> {
    let (name, file) = split(spec).ok_or(Failure::BadName)?;
    let missing = || Failure::Missing {
        name: name.to_owned(),
    };
    let here = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let folder = here.parent().unwrap_or_else(|| Path::new(""));
    let (root, exposed) = match scheme {
        Scheme::Npm => {
            let root = folder
                .ancestors()
                .map(|d| d.join("node_modules").join(name))
                .find(|d| d.join("package.json").is_file())
                .ok_or_else(missing)?;
            let root = fs::canonicalize(&root).unwrap_or(root);
            let exposed = npm_exposed(&root.join("package.json"));
            (root, exposed)
        }
        Scheme::Index | Scheme::Git => {
            let project = folder
                .ancestors()
                .find(|d| d.join("peras.lock").is_file())
                .ok_or_else(missing)?;
            let lock = Lock::read(&project.join("peras.lock")).ok_or_else(missing)?;
            let store = project.join(".peras").join("packages");
            // The package the importing file belongs to, or the project.
            let owner = here
                .strip_prefix(&store)
                .ok()
                .and_then(|p| p.components().next())
                .map(|c| c.as_os_str().to_string_lossy().into_owned());
            let deps = match &owner {
                Some(key) => lock.packages.get(key).map(|p| &p.dependencies),
                None => Some(&lock.root),
            }
            .ok_or_else(missing)?;
            let key = deps
                .iter()
                .find(|k| k.split_once('@').is_some_and(|(n, _)| n == name))
                .ok_or_else(missing)?;
            let root = store.join(key);
            let exposed = Manifest::read(&root.join("peras.toml"))
                .map(|m| m.exports)
                .unwrap_or_default();
            (root, exposed)
        }
    };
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

/// A `peras.toml`, in the part of TOML it uses: `[package]` with `name` and
/// `version`, `[dependencies]` and `[exports]`, each `key = "value"`.
#[derive(Default, Debug, Clone)]
pub struct Manifest {
    /// The package's name, empty for a project.
    pub name: String,
    /// Its version, empty for a project.
    pub version: String,
    /// Each dependency and what it asks: a range (`p2`) or a source (`p3`).
    pub dependencies: BTreeMap<String, String>,
    /// `"."` and each other file it exposes, to the file in the package.
    pub exports: BTreeMap<String, String>,
}

impl Manifest {
    /// The manifest at `path`, if it reads.
    #[must_use]
    pub fn read(path: &Path) -> Option<Self> {
        Self::parse(&fs::read_to_string(path).ok()?)
    }

    /// The manifest of `text`; `None` for a line it does not understand.
    #[must_use]
    pub fn parse(text: &str) -> Option<Self> {
        let mut m = Self::default();
        let mut section = String::new();
        for line in text.lines() {
            let line = line.split(" #").next().unwrap_or("").trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            if let Some(s) = line.strip_prefix('[').and_then(|l| l.strip_suffix(']')) {
                s.trim().clone_into(&mut section);
                continue;
            }
            let (k, v) = line.split_once('=')?;
            let k = unquote(k.trim())?;
            let v = unquote(v.trim())?;
            match section.as_str() {
                "package" if k == "name" => m.name = v,
                "package" if k == "version" => m.version = v,
                "package" => {}
                "dependencies" => {
                    m.dependencies.insert(k, v);
                }
                "exports" => {
                    m.exports.insert(k, v);
                }
                _ => return None,
            }
        }
        Some(m)
    }
}

/// `"x"` as `x`, or a bare key as itself.
fn unquote(s: &str) -> Option<String> {
    match s.strip_prefix('"') {
        Some(rest) => rest.strip_suffix('"').map(str::to_owned),
        None => s
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
            .then(|| s.to_owned()),
    }
}

/// One package of a `peras.lock`.
#[derive(Debug, Clone, Default)]
pub struct Locked {
    /// Where it was taken from.
    pub source: String,
    /// `sha256:` and the hash of its files, as [`tree_hash`] gives it.
    pub hash: String,
    /// The packages it imports, each `name@version`.
    pub dependencies: Vec<String>,
}

/// A `peras.lock`: what the project imports, and each package by
/// `name@version`.
#[derive(Debug, Clone, Default)]
pub struct Lock {
    /// The project's own dependencies, each `name@version`.
    pub root: Vec<String>,
    /// Each package installed.
    pub packages: BTreeMap<String, Locked>,
}

impl Lock {
    /// The lock at `path`, if it reads.
    #[must_use]
    pub fn read(path: &Path) -> Option<Self> {
        Self::parse(&fs::read_to_string(path).ok()?)
    }

    /// The lock of `text`: a `root = …` line, then a block per package,
    /// `[name@version]` and its `source`, `hash` and `dependencies`.
    #[must_use]
    pub fn parse(text: &str) -> Option<Self> {
        let mut lock = Self::default();
        let mut current: Option<String> = None;
        for line in text.lines() {
            let line = line.trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            if let Some(key) = line.strip_prefix('[').and_then(|l| l.strip_suffix(']')) {
                let key = unquote(key)?;
                lock.packages.insert(key.clone(), Locked::default());
                current = Some(key);
                continue;
            }
            let (k, v) = line.split_once('=')?;
            let (k, v) = (k.trim(), v.trim());
            let list = || -> Option<Vec<String>> {
                let inner = v.strip_prefix('[')?.strip_suffix(']')?.trim();
                if inner.is_empty() {
                    return Some(Vec::new());
                }
                inner.split(',').map(|s| unquote(s.trim())).collect()
            };
            match (&current, k) {
                (None, "root") => lock.root = list()?,
                (Some(key), "source") => lock.packages.get_mut(key)?.source = unquote(v)?,
                (Some(key), "hash") => lock.packages.get_mut(key)?.hash = unquote(v)?,
                (Some(key), "dependencies") => lock.packages.get_mut(key)?.dependencies = list()?,
                _ => return None,
            }
        }
        Some(lock)
    }

    /// The text of the lock, in the order of its keys.
    #[must_use]
    pub fn write(&self) -> String {
        let list = |v: &[String]| {
            let items: Vec<String> = v.iter().map(|s| format!("\"{s}\"")).collect();
            format!("[{}]", items.join(", "))
        };
        let mut out = String::from("# Written by `perasc resolve`: do not edit.\n");
        let _ = writeln!(out, "root = {}", list(&self.root));
        for (key, p) in &self.packages {
            let _ = write!(
                out,
                "\n[\"{key}\"]\nsource = \"{}\"\nhash = \"{}\"\ndependencies = {}\n",
                p.source,
                p.hash,
                list(&p.dependencies)
            );
        }
        out
    }
}

/// `sha256:` and the hash of the files under `dir`, `.git` aside: each
/// file's path from `dir`, a zero byte, its length, a zero byte and its
/// bytes, in the order of the paths.
///
/// # Errors
///
/// A file that cannot be read.
pub fn tree_hash(dir: &Path) -> std::io::Result<String> {
    let mut files = Vec::new();
    collect(dir, dir, &mut files)?;
    files.sort();
    let mut h = Sha256::new();
    for rel in files {
        let bytes = fs::read(dir.join(&rel))?;
        h.update(rel.as_bytes());
        h.update(&[0]);
        h.update(bytes.len().to_string().as_bytes());
        h.update(&[0]);
        h.update(&bytes);
    }
    Ok(format!("sha256:{}", hex(&h.finish())))
}

fn collect(root: &Path, dir: &Path, out: &mut Vec<String>) -> std::io::Result<()> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let p = entry.path();
        if entry.file_name() == ".git" {
            continue;
        }
        if entry.file_type()?.is_dir() {
            collect(root, &p, out)?;
        } else {
            let rel = p.strip_prefix(root).unwrap_or(&p);
            out.push(rel.to_string_lossy().replace('\\', "/"));
        }
    }
    Ok(())
}

/// `bytes` in lowercase hexadecimal.
#[must_use]
pub fn hex(bytes: &[u8]) -> String {
    bytes.iter().fold(String::new(), |mut s, b| {
        let _ = write!(s, "{b:02x}");
        s
    })
}

/// SHA-256 (FIPS 180-4), written here so that no crate is added for it.
pub struct Sha256 {
    state: [u32; 8],
    block: Vec<u8>,
    length: u64,
}

const K: [u32; 64] = [
    0x428a_2f98,
    0x7137_4491,
    0xb5c0_fbcf,
    0xe9b5_dba5,
    0x3956_c25b,
    0x59f1_11f1,
    0x923f_82a4,
    0xab1c_5ed5,
    0xd807_aa98,
    0x1283_5b01,
    0x2431_85be,
    0x550c_7dc3,
    0x72be_5d74,
    0x80de_b1fe,
    0x9bdc_06a7,
    0xc19b_f174,
    0xe49b_69c1,
    0xefbe_4786,
    0x0fc1_9dc6,
    0x240c_a1cc,
    0x2de9_2c6f,
    0x4a74_84aa,
    0x5cb0_a9dc,
    0x76f9_88da,
    0x983e_5152,
    0xa831_c66d,
    0xb003_27c8,
    0xbf59_7fc7,
    0xc6e0_0bf3,
    0xd5a7_9147,
    0x06ca_6351,
    0x1429_2967,
    0x27b7_0a85,
    0x2e1b_2138,
    0x4d2c_6dfc,
    0x5338_0d13,
    0x650a_7354,
    0x766a_0abb,
    0x81c2_c92e,
    0x9272_2c85,
    0xa2bf_e8a1,
    0xa81a_664b,
    0xc24b_8b70,
    0xc76c_51a3,
    0xd192_e819,
    0xd699_0624,
    0xf40e_3585,
    0x106a_a070,
    0x19a4_c116,
    0x1e37_6c08,
    0x2748_774c,
    0x34b0_bcb5,
    0x391c_0cb3,
    0x4ed8_aa4a,
    0x5b9c_ca4f,
    0x682e_6ff3,
    0x748f_82ee,
    0x78a5_636f,
    0x84c8_7814,
    0x8cc7_0208,
    0x90be_fffa,
    0xa450_6ceb,
    0xbef9_a3f7,
    0xc671_78f2,
];

impl Default for Sha256 {
    fn default() -> Self {
        Self::new()
    }
}

impl Sha256 {
    /// A hash of nothing yet.
    #[must_use]
    pub fn new() -> Self {
        Self {
            state: [
                0x6a09_e667,
                0xbb67_ae85,
                0x3c6e_f372,
                0xa54f_f53a,
                0x510e_527f,
                0x9b05_688c,
                0x1f83_d9ab,
                0x5be0_cd19,
            ],
            block: Vec::with_capacity(64),
            length: 0,
        }
    }

    /// Hashes `data` after what came before.
    pub fn update(&mut self, mut data: &[u8]) {
        self.length += data.len() as u64;
        while !data.is_empty() {
            let take = (64 - self.block.len()).min(data.len());
            self.block.extend_from_slice(&data[..take]);
            data = &data[take..];
            if self.block.len() == 64 {
                let block = std::mem::take(&mut self.block);
                self.compress(&block);
                self.block = block;
                self.block.clear();
            }
        }
    }

    /// The 32 bytes of the hash.
    #[must_use]
    pub fn finish(mut self) -> [u8; 32] {
        let bits = self.length.wrapping_mul(8);
        let mut tail = vec![0x80u8];
        let pad = (119 - (self.length % 64) as usize) % 64;
        tail.resize(1 + pad, 0);
        tail.extend_from_slice(&bits.to_be_bytes());
        let length = self.length;
        self.update(&tail);
        self.length = length;
        let mut out = [0u8; 32];
        for (i, word) in self.state.iter().enumerate() {
            out[i * 4..i * 4 + 4].copy_from_slice(&word.to_be_bytes());
        }
        out
    }

    #[allow(clippy::many_single_char_names)]
    fn compress(&mut self, block: &[u8]) {
        let mut w = [0u32; 64];
        for (i, chunk) in block.as_chunks::<4>().0.iter().enumerate() {
            w[i] = u32::from_be_bytes(*chunk);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }
        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = self.state;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ (!e & g);
            let t1 = h
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let t2 = s0.wrapping_add(maj);
            h = g;
            g = f;
            f = e;
            e = d.wrapping_add(t1);
            d = c;
            c = b;
            b = a;
            a = t1.wrapping_add(t2);
        }
        for (s, v) in self.state.iter_mut().zip([a, b, c, d, e, f, g, h]) {
            *s = s.wrapping_add(v);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sha(data: &[u8]) -> String {
        let mut h = Sha256::new();
        h.update(data);
        hex(&h.finish())
    }

    #[test]
    fn sha256_matches_the_standard_vectors() {
        assert_eq!(
            sha(b""),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        assert_eq!(
            sha(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        assert_eq!(
            sha(b"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"),
            "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
        );
        let million = vec![b'a'; 1_000_000];
        assert_eq!(
            sha(&million),
            "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0"
        );
    }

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

    #[test]
    fn a_manifest_and_a_lock_read_back() -> Result<(), &'static str> {
        let m = Manifest::parse(
            "[package]\nname = \"scene\"\nversion = \"2.0.0\"\n\n[dependencies]\ngeometry = \"^2.0.0\"\n\n[exports]\n\".\" = \"src/index.peras\"\n",
        )
        .ok_or("the manifest does not read")?;
        assert_eq!(m.name, "scene");
        assert_eq!(m.dependencies["geometry"], "^2.0.0");
        assert_eq!(m.exports["."], "src/index.peras");
        let mut lock = Lock::default();
        lock.root.push("scene@2.0.0".into());
        lock.packages.insert(
            "scene@2.0.0".into(),
            Locked {
                source: "index".into(),
                hash: "sha256:00".into(),
                dependencies: vec!["geometry@2.0.0".into()],
            },
        );
        let back = Lock::parse(&lock.write()).ok_or("the lock does not read")?;
        assert_eq!(back.root, lock.root);
        assert_eq!(
            back.packages["scene@2.0.0"].dependencies,
            ["geometry@2.0.0"]
        );
        Ok(())
    }
}
