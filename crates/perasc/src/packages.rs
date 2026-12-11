//! Decision 0073's prototypes, the commands: `perasc add`, `perasc resolve`
//! and, for `p2`, `perasc publish`, reached only with `PERAS_PROTO_PACKAGES`
//! set to `p2` or `p3`. Their messages are in English alone, as a prototype's.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use perasc_driver::packages::{Lock, Locked, Manifest, Scheme, Sha256, hex, tree_hash};

/// Runs `perasc add|resolve|publish`, or `None` when the arguments name none
/// of them under an option that has them.
pub fn run(args: &[String], out: &mut dyn Write, err: &mut dyn Write) -> Option<u8> {
    let scheme = perasc_driver::packages::scheme()?;
    if scheme == Scheme::Npm {
        return None;
    }
    let command = args.first()?.as_str();
    if !matches!(command, "add" | "resolve" | "publish") {
        return None;
    }
    let here = std::env::current_dir().ok()?;
    let result = match command {
        "add" => add(scheme, &here, &args[1..], out),
        "resolve" => resolve(scheme, &here, out),
        _ => publish(scheme, &here, out),
    };
    Some(match result {
        Ok(()) => 0,
        Err(problem) => {
            let _ = writeln!(err, "error: {problem}");
            1
        }
    })
}

/// A version, `major.minor.patch`.
type Version = (u64, u64, u64);

fn version(text: &str) -> Option<Version> {
    let mut parts = text.trim_start_matches('v').split('.');
    let v = (
        parts.next()?.parse().ok()?,
        parts.next()?.parse().ok()?,
        parts.next()?.parse().ok()?,
    );
    parts.next().is_none().then_some(v)
}

/// Whether `v` meets `req`: `^1.2.0` (the same major, or for `0.x` the same
/// minor, and no lower) or `1.2.0` exactly.
fn meets(v: Version, req: &str) -> bool {
    match req.strip_prefix('^') {
        Some(low) => version(low).is_some_and(|low| {
            let same = if low.0 == 0 {
                v.0 == 0 && v.1 == low.1
            } else {
                v.0 == low.0
            };
            same && v >= low
        }),
        None => version(req.trim_start_matches('=')) == Some(v),
    }
}

/// The registry of `p2`: a folder, as decision 0073's bound B-3 asks, with
/// `index/<name>` (one JSON line per version) and `archives/`.
fn registry() -> Result<PathBuf, String> {
    std::env::var_os("PERAS_REGISTRY")
        .map(PathBuf::from)
        .ok_or_else(|| "PERAS_REGISTRY names no registry folder".to_owned())
}

/// One line of the index.
struct Entry {
    version: String,
    cksum: String,
}

fn index(name: &str) -> Result<Vec<Entry>, String> {
    let file = registry()?.join("index").join(name);
    let text =
        fs::read_to_string(&file).map_err(|_| format!("no package `{name}` in the registry"))?;
    text.lines()
        .filter(|l| !l.trim().is_empty())
        .map(|l| {
            let json: serde_json::Value =
                serde_json::from_str(l).map_err(|e| format!("index of `{name}`: {e}"))?;
            let field = |k: &str| {
                json.get(k)
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_owned()
            };
            Ok(Entry {
                version: field("vers"),
                cksum: field("cksum"),
            })
        })
        .collect()
}

/// The highest version of `name` that meets `req`.
fn pick(name: &str, req: &str) -> Result<Entry, String> {
    index(name)?
        .into_iter()
        .filter(|e| version(&e.version).is_some_and(|v| meets(v, req)))
        .max_by_key(|e| version(&e.version))
        .ok_or_else(|| format!("no version of `{name}` meets `{req}`"))
}

/// `perasc add <name>[@range]…` (`p2`) or `perasc add <url>#<tag>…`
/// (`p3`): writes each dependency into `peras.toml`, then resolves.
fn add(scheme: Scheme, here: &Path, args: &[String], out: &mut dyn Write) -> Result<(), String> {
    if args.is_empty() {
        return Err("perasc add needs a package".to_owned());
    }
    let path = here.join("peras.toml");
    let mut text = fs::read_to_string(&path).unwrap_or_default();
    for spec in args {
        let (name, req) = if scheme == Scheme::Index {
            if let Some((n, r)) = spec.split_once('@') {
                (n.to_owned(), r.to_owned())
            } else {
                let latest = index(spec)?
                    .into_iter()
                    .filter_map(|e| version(&e.version))
                    .max()
                    .ok_or_else(|| format!("no version of `{spec}`"))?;
                (
                    spec.clone(),
                    format!("^{}.{}.{}", latest.0, latest.1, latest.2),
                )
            }
        } else {
            let source = format!("git+{spec}");
            let (dir, _) = fetch_git(&source, &here.join(".peras").join("tmp"))?;
            let manifest = Manifest::read(&dir.join("peras.toml"))
                .ok_or("the repository has no peras.toml")?;
            let _ = fs::remove_dir_all(&dir);
            (manifest.name, source)
        };
        text = with_dependency(&text, &name, &req);
        let _ = writeln!(out, "added {name} = \"{req}\"");
    }
    fs::write(&path, text).map_err(|e| e.to_string())?;
    resolve(scheme, here, out)
}

/// `text` with `name = "req"` under `[dependencies]`, in place of any line
/// for `name`.
fn with_dependency(text: &str, name: &str, req: &str) -> String {
    let line = format!("{name} = \"{req}\"");
    let mut lines: Vec<String> = text.lines().map(str::to_owned).collect();
    let section = lines.iter().position(|l| l.trim() == "[dependencies]");
    let Some(at) = section else {
        if !lines.is_empty() {
            lines.push(String::new());
        }
        lines.push("[dependencies]".to_owned());
        lines.push(line);
        return lines.join("\n") + "\n";
    };
    let end = lines[at + 1..]
        .iter()
        .position(|l| l.trim_start().starts_with('['))
        .map_or(lines.len(), |p| at + 1 + p);
    let existing = lines[at + 1..end]
        .iter()
        .position(|l| l.split('=').next().is_some_and(|k| k.trim() == name));
    if let Some(p) = existing {
        lines[at + 1 + p] = line;
    } else {
        let mut insert = end;
        while insert > at + 1 && lines[insert - 1].trim().is_empty() {
            insert -= 1;
        }
        lines.insert(insert, line);
    }
    lines.join("\n") + "\n"
}

/// `perasc resolve`: each dependency of `peras.toml`, and theirs, installed
/// under `.peras/packages/` and written into `peras.lock` with the hash of
/// its files; a package the lock holds is kept at its version, and refused
/// when its files hash otherwise.
fn resolve(scheme: Scheme, here: &Path, out: &mut dyn Write) -> Result<(), String> {
    let manifest =
        Manifest::read(&here.join("peras.toml")).ok_or("no peras.toml that reads here")?;
    let old = Lock::read(&here.join("peras.lock")).unwrap_or_default();
    let store = here.join(".peras").join("packages");
    fs::create_dir_all(&store).map_err(|e| e.to_string())?;
    let mut lock = Lock::default();
    let mut queue: Vec<(Option<String>, String, String)> = manifest
        .dependencies
        .iter()
        .map(|(n, r)| (None, n.clone(), r.clone()))
        .collect();
    let mut fetched = 0;
    while let Some((owner, name, req)) = queue.pop() {
        // A version the old lock holds for this package, when it still meets
        // what is asked.
        let held = old.packages.keys().find(|k| {
            k.split_once('@').is_some_and(|(n, v)| {
                n == name
                    && match scheme {
                        Scheme::Index => version(v).is_some_and(|v| meets(v, &req)),
                        _ => old.packages[*k].source == req,
                    }
            })
        });
        let key = match (held, scheme) {
            (Some(k), _) => k.clone(),
            (None, Scheme::Index) => format!("{name}@{}", pick(&name, &req)?.version),
            (None, _) => format!("{name}@{}", tag_version(&req)?),
        };
        match &owner {
            None => lock.root.push(key.clone()),
            Some(o) => {
                if let Some(p) = lock.packages.get_mut(o) {
                    p.dependencies.push(key.clone());
                }
            }
        }
        if lock.packages.contains_key(&key) {
            continue;
        }
        let dest = store.join(&key);
        let expected = old.packages.get(&key).map(|p| p.hash.clone());
        let installed = dest.is_dir()
            && expected
                .as_ref()
                .is_some_and(|h| tree_hash(&dest).ok().as_ref() == Some(h));
        let (source, hash) = if installed {
            (
                old.packages[&key].source.clone(),
                expected.clone().unwrap_or_default(),
            )
        } else {
            let _ = fs::remove_dir_all(&dest);
            let tmp = here.join(".peras").join("tmp");
            let (dir, source) = match scheme {
                Scheme::Index => fetch_archive(&key, &tmp)?,
                _ => fetch_git(&req, &tmp)?,
            };
            let hash = tree_hash(&dir).map_err(|e| e.to_string())?;
            if let Some(expected) = &expected
                && *expected != hash
            {
                let _ = fs::remove_dir_all(&dir);
                return Err(format!(
                    "`{key}` does not match peras.lock: its files hash to {hash}, the lock holds {expected}"
                ));
            }
            fs::rename(&dir, &dest).map_err(|e| e.to_string())?;
            fetched += 1;
            (source, hash)
        };
        let deps = Manifest::read(&dest.join("peras.toml"))
            .map(|m| m.dependencies)
            .unwrap_or_default();
        lock.packages.insert(
            key.clone(),
            Locked {
                source,
                hash,
                dependencies: Vec::new(),
            },
        );
        for (n, r) in deps {
            queue.push((Some(key.clone()), n, r));
        }
    }
    lock.root.sort();
    for p in lock.packages.values_mut() {
        p.dependencies.sort();
    }
    let _ = fs::remove_dir_all(here.join(".peras").join("tmp"));
    fs::write(here.join("peras.lock"), lock.write()).map_err(|e| e.to_string())?;
    let _ = writeln!(out, "{} packages, {fetched} fetched", lock.packages.len());
    Ok(())
}

/// The version a `git+<url>#v1.2.3` source names.
fn tag_version(source: &str) -> Result<String, String> {
    let tag = source
        .rsplit_once('#')
        .map(|(_, t)| t)
        .ok_or_else(|| format!("`{source}` names no tag, as `#v1.0.0`"))?;
    version(tag)
        .map(|v| format!("{}.{}.{}", v.0, v.1, v.2))
        .ok_or_else(|| format!("the tag `{tag}` is not a version"))
}

/// `p3`: the repository and tag `source` names, cloned without its history
/// into a new folder under `tmp`, `.git` removed.
fn fetch_git(source: &str, tmp: &Path) -> Result<(PathBuf, String), String> {
    let spec = source
        .strip_prefix("git+")
        .ok_or_else(|| format!("`{source}` is not a `git+<url>#<tag>` source"))?;
    let (url, tag) = spec
        .rsplit_once('#')
        .ok_or_else(|| format!("`{source}` names no tag"))?;
    fs::create_dir_all(tmp).map_err(|e| e.to_string())?;
    let dir = tmp.join(format!("clone-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    let status = std::process::Command::new("git")
        .args(["clone", "-q", "--depth", "1", "--branch", tag, "-c"])
        .arg("advice.detachedHead=false")
        .arg(url)
        .arg(&dir)
        .status()
        .map_err(|e| format!("git: {e}"))?;
    if !status.success() {
        return Err(format!("git could not fetch `{tag}` of {url}"));
    }
    fs::remove_dir_all(dir.join(".git")).map_err(|e| e.to_string())?;
    Ok((dir, source.to_owned()))
}

/// `p2`: the archive of `key` from the registry, its hash checked against
/// the index, extracted into a new folder under `tmp`.
fn fetch_archive(key: &str, tmp: &Path) -> Result<(PathBuf, String), String> {
    let (name, vers) = key.split_once('@').ok_or("a package key is name@version")?;
    let entry = index(name)?
        .into_iter()
        .find(|e| e.version == vers)
        .ok_or_else(|| format!("no version {vers} of `{name}` in the registry"))?;
    let reg = registry()?;
    let bytes = fs::read(reg.join("archives").join(format!("{name}-{vers}.tar")))
        .map_err(|e| format!("archive of `{key}`: {e}"))?;
    let mut h = Sha256::new();
    h.update(&bytes);
    let got = format!("sha256:{}", hex(&h.finish()));
    if got != entry.cksum {
        return Err(format!(
            "the archive of `{key}` does not match the index: it hashes to {got}, the index holds {}",
            entry.cksum
        ));
    }
    fs::create_dir_all(tmp).map_err(|e| e.to_string())?;
    let dir = tmp.join(format!("archive-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    untar(&bytes, &dir)?;
    Ok((dir, format!("index+{}", reg.display())))
}

/// The files of an uncompressed ustar archive, written under `dir`; a name
/// that leaves `dir` is refused.
fn untar(bytes: &[u8], dir: &Path) -> Result<(), String> {
    let mut at = 0;
    while at + 512 <= bytes.len() {
        let header = &bytes[at..at + 512];
        if header.iter().all(|&b| b == 0) {
            break;
        }
        let field = |from: usize, len: usize| {
            let f = &header[from..from + len];
            let end = f.iter().position(|&b| b == 0).unwrap_or(len);
            String::from_utf8_lossy(&f[..end]).trim().to_owned()
        };
        let name = field(0, 100);
        let size = usize::from_str_radix(&field(124, 12), 8).map_err(|e| e.to_string())?;
        let kind = header[156];
        let path = Path::new(&name);
        if !path
            .components()
            .all(|c| matches!(c, std::path::Component::Normal(_)))
        {
            return Err(format!("the archive names a file outside it: {name}"));
        }
        at += 512;
        let end = at + size;
        if end > bytes.len() {
            return Err("the archive is cut short".to_owned());
        }
        if kind == b'0' || kind == 0 {
            let target = dir.join(path);
            if let Some(parent) = target.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            fs::write(&target, &bytes[at..end]).map_err(|e| e.to_string())?;
        }
        at = end.div_ceil(512) * 512;
    }
    Ok(())
}

/// The files of `dir`, `.git`, `.peras` and `dist` aside, as an
/// uncompressed ustar archive, sorted and dated 0 so that the same files
/// give the same bytes.
fn tar(dir: &Path) -> Result<Vec<u8>, String> {
    let mut files = Vec::new();
    walk(dir, dir, &mut files).map_err(|e| e.to_string())?;
    files.sort();
    let mut out = Vec::new();
    for rel in files {
        let data = fs::read(dir.join(&rel)).map_err(|e| e.to_string())?;
        if rel.len() > 99 {
            return Err(format!("a path of over 99 bytes: {rel}"));
        }
        let mut h = [0u8; 512];
        h[..rel.len()].copy_from_slice(rel.as_bytes());
        h[100..108].copy_from_slice(b"0000644\0");
        h[108..116].copy_from_slice(b"0000000\0");
        h[116..124].copy_from_slice(b"0000000\0");
        h[124..136].copy_from_slice(format!("{:011o}\0", data.len()).as_bytes());
        h[136..148].copy_from_slice(b"00000000000\0");
        h[148..156].copy_from_slice(b"        ");
        h[156] = b'0';
        h[257..263].copy_from_slice(b"ustar\0");
        h[263..265].copy_from_slice(b"00");
        let sum: u32 = h.iter().map(|&b| u32::from(b)).sum();
        h[148..156].copy_from_slice(format!("{sum:06o}\0 ").as_bytes());
        out.extend_from_slice(&h);
        out.extend_from_slice(&data);
        out.resize(out.len().div_ceil(512) * 512, 0);
    }
    out.resize(out.len() + 1024, 0);
    Ok(out)
}

fn walk(root: &Path, dir: &Path, out: &mut Vec<String>) -> std::io::Result<()> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let name = entry.file_name();
        if matches!(name.to_str(), Some(".git" | ".peras" | "dist")) {
            continue;
        }
        let p = entry.path();
        if entry.file_type()?.is_dir() {
            walk(root, &p, out)?;
        } else {
            let rel = p.strip_prefix(root).unwrap_or(&p);
            out.push(rel.to_string_lossy().replace('\\', "/"));
        }
    }
    Ok(())
}

/// `perasc publish` (`p2`): the package of this folder archived into the
/// registry and its line added to the index; a version already there is
/// refused, as a published version never changes.
fn publish(scheme: Scheme, here: &Path, out: &mut dyn Write) -> Result<(), String> {
    if scheme != Scheme::Index {
        return Err("perasc publish is p2's: under p3, tag the repository and push".to_owned());
    }
    let m = Manifest::read(&here.join("peras.toml")).ok_or("no peras.toml that reads here")?;
    if m.name.is_empty() || version(&m.version).is_none() {
        return Err("peras.toml names no package and version".to_owned());
    }
    let reg = registry()?;
    let index_file = reg.join("index").join(&m.name);
    if index(&m.name).is_ok_and(|v| v.iter().any(|e| e.version == m.version)) {
        return Err(format!("{}@{} is already published", m.name, m.version));
    }
    let bytes = tar(here)?;
    let mut h = Sha256::new();
    h.update(&bytes);
    let cksum = format!("sha256:{}", hex(&h.finish()));
    fs::create_dir_all(reg.join("archives")).map_err(|e| e.to_string())?;
    fs::create_dir_all(reg.join("index")).map_err(|e| e.to_string())?;
    fs::write(
        reg.join("archives")
            .join(format!("{}-{}.tar", m.name, m.version)),
        &bytes,
    )
    .map_err(|e| e.to_string())?;
    let line = serde_json::json!({
        "name": m.name, "vers": m.version, "deps": m.dependencies, "cksum": cksum,
    });
    let mut text = fs::read_to_string(&index_file).unwrap_or_default();
    text.push_str(&line.to_string());
    text.push('\n');
    fs::write(&index_file, text).map_err(|e| e.to_string())?;
    let _ = writeln!(
        out,
        "published {}@{} ({} bytes)",
        m.name,
        m.version,
        bytes.len()
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_range_meets_the_versions_it_should() {
        assert!(meets((2, 1, 0), "^2.0.0"));
        assert!(!meets((3, 0, 0), "^2.0.0"));
        assert!(!meets((1, 9, 0), "^2.0.0"));
        assert!(meets((0, 2, 5), "^0.2.1"));
        assert!(!meets((0, 3, 0), "^0.2.1"));
        assert!(meets((1, 0, 0), "1.0.0"));
    }

    #[test]
    fn a_dependency_is_written_into_its_section() {
        let t = "[package]\nname = \"app\"\n\n[dependencies]\na = \"^1.0.0\"\n\n[exports]\n";
        let t = with_dependency(t, "b", "^2.0.0");
        assert!(t.contains("a = \"^1.0.0\"\nb = \"^2.0.0\"\n\n[exports]"));
        let t = with_dependency(&t, "a", "^1.1.0");
        assert!(t.contains("a = \"^1.1.0\""));
        assert_eq!(
            with_dependency("", "a", "1.0.0"),
            "[dependencies]\na = \"1.0.0\"\n"
        );
    }

    #[test]
    fn an_archive_reads_back_and_cannot_leave_its_folder() -> Result<(), String> {
        let root = std::env::temp_dir().join(format!("perasc-tar-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(root.join("a/src")).map_err(|e| e.to_string())?;
        fs::write(
            root.join("a/src/x.peras"),
            "export fn f(): i32 { return 1; }",
        )
        .map_err(|e| e.to_string())?;
        fs::write(root.join("a/peras.toml"), "[package]\n").map_err(|e| e.to_string())?;
        let bytes = tar(&root.join("a"))?;
        assert_eq!(bytes, tar(&root.join("a"))?);
        untar(&bytes, &root.join("b"))?;
        assert_eq!(
            tree_hash(&root.join("a")).map_err(|e| e.to_string())?,
            tree_hash(&root.join("b")).map_err(|e| e.to_string())?
        );
        let mut evil = bytes.clone();
        evil[..14].copy_from_slice(b"../escape.txt\0");
        assert!(untar(&evil, &root.join("c")).is_err());
        let _ = fs::remove_dir_all(&root);
        Ok(())
    }
}
