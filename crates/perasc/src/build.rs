//! `perasc build`: compiles one `.peras` file to WebAssembly.
//!
//! Two backends: `direct` (the default) encodes the `.wasm` itself and needs no
//! other tool; `rust` generates a Rust crate and builds it with `cargo` and
//! `wasm-bindgen`. Both run every check first and produce nothing on an error.
//!
//! With `--json`, the diagnostics are printed on standard output in the format of
//! `perasc check --json`, also when there are none: this is what the Vite plugin
//! reads to place an error in its overlay.

use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::time::Instant;

use perasc_diag::Message;
use perasc_diag::i18n::Localizer;
use perasc_diag::json::{self, FileReport, Report};
use perasc_diag::render::{RenderOptions, render};
use perasc_diag::source::SourceFile;
use perasc_driver::{
    Checked, DirectOptions, ReadError, ToolError, build_direct_file, build_managed, build_rust,
    crate_name, read_source,
};

use crate::{COMPILER_BUG, ERRORS_FOUND, SUCCESS, USAGE_OR_IO, error_line, to_i64};

/// How the outcome is printed.
#[derive(Debug, Clone, Copy)]
pub struct Style {
    /// ANSI colours in rendered diagnostics.
    pub color: bool,
    /// Diagnostics as JSON on standard output.
    pub json: bool,
    /// `--tests`: the `test` blocks of the file made exported functions, and
    /// their names written next to the module (decision 0040).
    pub tests: bool,
}

/// The code generator to use.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Backend {
    /// Encodes WebAssembly directly.
    Direct,
    /// Generates Rust, then runs `cargo` and `wasm-bindgen`.
    Rust,
}

/// Builds `path` into `out_dir`, printing the outcome.
#[allow(clippy::too_many_arguments)]
pub fn build(
    path: &str,
    backend: Backend,
    options: DirectOptions,
    out_dir: &Path,
    keep_imports: bool,
    localizer: &Localizer,
    style: Style,
    out: &mut dyn Write,
    err: &mut dyn Write,
) -> io::Result<u8> {
    let Style {
        color,
        json,
        tests: test_build,
    } = style;
    let text = match read(path, localizer, style, out, err)? {
        Ok(text) => text,
        Err(code) => return Ok(code),
    };
    let stem = Path::new(path)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("module")
        .to_owned();
    // Decision 0040: with `--tests`, each `test` block a function.
    let file = Path::new(path)
        .file_name()
        .and_then(|f| f.to_str())
        .unwrap_or(path);
    let how = if test_build {
        perasc_syntax::testing::Tests::Build
    } else {
        perasc_syntax::testing::Tests::Keep
    };
    let (text, tests) = perasc_syntax::testing::prepare(&text, file, how);
    if test_build {
        let names: Vec<String> = tests.iter().map(|t| format!("{t:?}")).collect();
        fs::create_dir_all(out_dir)?;
        fs::write(
            out_dir.join(format!("{stem}.tests.json")),
            format!("[{}]", names.join(", ")),
        )?;
    }
    let started = Instant::now();
    let managed =
        perasc_driver::Mode::from_path(Path::new(path)) == Some(perasc_driver::Mode::Managed);
    let result = match backend {
        _ if managed => {
            let how = Managed {
                options,
                keep_imports,
                package: false,
            };
            managed_module(path, &text, &stem, out_dir, how, localizer)
        }
        Backend::Direct => direct(Path::new(path), &text, &stem, out_dir, options, localizer),
        Backend::Rust => {
            let name = crate_name(&stem);
            let crate_dir = out_dir.join(".rust").join(&stem);
            build_rust(&text, &name, &crate_dir, out_dir)
                .map(|()| (out_dir.join(format!("{name}_bg.wasm")), Vec::new()))
        }
    };
    let elapsed = started.elapsed().as_millis();
    match result {
        Ok((wasm, inputs)) => {
            let bytes = fs::metadata(&wasm).map_or(0, |m| m.len());
            let ok = Message::new("cli-build-ok")
                .text("file", path)
                .text("out", wasm.display().to_string())
                .number("bytes", i64::try_from(bytes).unwrap_or(i64::MAX))
                .number("ms", i64::try_from(elapsed).unwrap_or(i64::MAX));
            if json {
                let inputs: Vec<String> = inputs.iter().map(|p| p.display().to_string()).collect();
                print_json(None, path, &text, &inputs, localizer, out)?;
            } else {
                writeln!(out, "{}", localizer.message(&ok))?;
            }
            Ok(SUCCESS)
        }
        Err(ToolError::InFile {
            path: file,
            source,
            checked,
        }) => {
            // An imported file's errors, shown in that file (decision 0022).
            let file = file.display().to_string();
            if json {
                print_json(Some(&checked), &file, &source, &[], localizer, out)?;
            } else {
                report(&checked, &file, &source, localizer, color, err)?;
            }
            Ok(ERRORS_FOUND)
        }
        Err(ToolError::Diagnostics(checked)) => {
            if json {
                print_json(Some(&checked), path, &text, &[], localizer, out)?;
            } else {
                report(&checked, path, &text, localizer, color, err)?;
            }
            Ok(ERRORS_FOUND)
        }
        Err(other) => failure(other, localizer, err),
    }
}

/// Prints why a build stopped other than on errors in the source, and
/// returns the exit code.
fn failure(error: ToolError, localizer: &Localizer, err: &mut dyn Write) -> io::Result<u8> {
    match error {
        ToolError::Io(e) => {
            let message = Message::new("cli-write-error").text("reason", e.to_string());
            writeln!(err, "{}", error_line(localizer, &message))?;
            Ok(USAGE_OR_IO)
        }
        ToolError::VectorsWithoutSimd => {
            writeln!(
                err,
                "{}",
                error_line(localizer, &Message::new("cli-vectors-simd-off"))
            )?;
            Ok(USAGE_OR_IO)
        }
        ToolError::Missing(tool) => {
            writeln!(
                err,
                "{}",
                error_line(
                    localizer,
                    &Message::new("cli-tool-missing").text("tool", tool)
                )
            )?;
            Ok(USAGE_OR_IO)
        }
        ToolError::Internal(problems) => {
            writeln!(
                err,
                "{}",
                error_line(localizer, &Message::new("cli-internal-error"))
            )?;
            for problem in problems {
                writeln!(err, "  {problem}")?;
            }
            Ok(COMPILER_BUG)
        }
        ToolError::Failed { tool, output } => {
            writeln!(
                err,
                "{}",
                error_line(
                    localizer,
                    &Message::new("cli-tool-failed").text("tool", tool)
                )
            )?;
            writeln!(err, "{output}")?;
            Ok(COMPILER_BUG)
        }
        // Handled by the caller.
        ToolError::Diagnostics(_) | ToolError::InFile { .. } => Ok(ERRORS_FOUND),
    }
}

/// Reads the source, or prints why it cannot and returns the exit code.
fn read(
    path: &str,
    localizer: &Localizer,
    Style { color, json, .. }: Style,
    out: &mut dyn Write,
    err: &mut dyn Write,
) -> io::Result<Result<String, u8>> {
    Ok(match read_source(Path::new(path)) {
        Ok(text) => Ok(text),
        Err(problem) => {
            let message = match problem {
                ReadError::NotASource => Message::new("cli-not-a-source"),
                ReadError::NotFound => Message::new("cli-not-found"),
                ReadError::NotUtf8 => Message::new("cli-not-utf8"),
                ReadError::TooLarge(len) => {
                    let checked = Checked {
                        diagnostics: vec![perasc_driver::source_too_large(len)],
                        hidden: 0,
                    };
                    if json {
                        print_json(Some(&checked), path, "", &[], localizer, out)?;
                    } else {
                        report(&checked, path, "", localizer, color, err)?;
                    }
                    return Ok(Err(ERRORS_FOUND));
                }
                ReadError::Io(e) => Message::new("cli-read-error").text("reason", e.to_string()),
            };
            writeln!(
                err,
                "{}",
                error_line(localizer, &message.text("path", path))
            )?;
            Err(USAGE_OR_IO)
        }
    })
}

/// How a managed module is built.
#[derive(Debug, Clone, Copy)]
struct Managed {
    /// How the owned modules it imports are built.
    options: DirectOptions,
    /// Its imports of `.peras` files are kept for a bundler, and those files
    /// are not built.
    keep_imports: bool,
    /// It is a package's: the JavaScript files it calls are copied with it.
    package: bool,
}

/// A managed module: writes `<stem>.js` and `<stem>.d.ts`, and builds each
/// owned module it imports with the direct backend, at the same relative
/// path, so that its imports of `./x.peras` find `./x.js`.
fn managed_module(
    path: &str,
    text: &str,
    stem: &str,
    out_dir: &Path,
    Managed {
        options,
        keep_imports,
        package,
    }: Managed,
    localizer: &Localizer,
) -> Result<(PathBuf, Vec<PathBuf>), ToolError> {
    let debug = options.allocator == perasc_driver::Allocator::Debug;
    let output = build_managed(Path::new(path), text, !keep_imports, debug, localizer)?;
    let built = if keep_imports {
        &[][..]
    } else {
        &output.imports[..]
    };
    let mut inputs = Vec::new();
    for (from, file) in built {
        let target = out_dir.join(perasc_check::placed(from));
        let dir = target.parent().unwrap_or(out_dir).to_path_buf();
        let stem = target
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("module")
            .to_owned();
        let source = read_source(file).map_err(|_| {
            ToolError::Io(io::Error::new(
                io::ErrorKind::NotFound,
                file.display().to_string(),
            ))
        })?;
        let (_, files) = direct(file, &source, &stem, &dir, options, localizer)?;
        inputs.extend(files);
    }
    fs::create_dir_all(out_dir).map_err(ToolError::Io)?;
    let js = out_dir.join(format!("{stem}.js"));
    fs::write(&js, &output.js).map_err(ToolError::Io)?;
    fs::write(out_dir.join(format!("{stem}.d.ts")), &output.dts).map_err(ToolError::Io)?;
    inputs.push(PathBuf::from(path));
    if package {
        let folder = Path::new(path).parent().unwrap_or_else(|| Path::new(""));
        for file in output.externs.iter().filter(|f| f.starts_with("./")) {
            let text = fs::read_to_string(folder.join(file)).map_err(ToolError::Io)?;
            fs::write(out_dir.join(file), text).map_err(ToolError::Io)?;
        }
    }
    // Each managed module it imports, at the same relative path (decision 0080).
    if !keep_imports {
        for (from, file) in &output.managed_imports {
            let target = out_dir.join(perasc_check::placed(from));
            let dir = target.parent().unwrap_or(out_dir).to_path_buf();
            let stem = target
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("module");
            let text = read_source(file).map_err(|_| {
                ToolError::Io(io::Error::new(
                    io::ErrorKind::NotFound,
                    file.display().to_string(),
                ))
            })?;
            let name = file.display().to_string();
            let managed = Managed {
                options,
                keep_imports,
                package: package || target.to_string_lossy().contains("peras_modules"),
            };
            let (_, more) = managed_module(&name, &text, stem, &dir, managed, localizer)?;
            inputs.extend(more);
        }
    }
    Ok((js, inputs))
}

/// The direct backend: writes `<stem>.wasm`, `<stem>.js` and `<stem>.d.ts`,
/// the module of `path` and of the files it imports; their paths.
fn direct(
    path: &Path,
    text: &str,
    stem: &str,
    out_dir: &Path,
    options: DirectOptions,
    localizer: &Localizer,
) -> Result<(PathBuf, Vec<PathBuf>), ToolError> {
    let wasm_file = format!("{stem}.wasm");
    let (output, inputs) = build_direct_file(path, text, &wasm_file, options, localizer)?;
    fs::create_dir_all(out_dir).map_err(ToolError::Io)?;
    let wasm = out_dir.join(&wasm_file);
    fs::write(&wasm, &output.wasm).map_err(ToolError::Io)?;
    fs::write(out_dir.join(format!("{stem}.js")), &output.js).map_err(ToolError::Io)?;
    fs::write(out_dir.join(format!("{stem}.d.ts")), &output.dts).map_err(ToolError::Io)?;
    Ok((wasm, inputs))
}

fn report(
    checked: &Checked,
    path: &str,
    text: &str,
    localizer: &Localizer,
    color: bool,
    err: &mut dyn Write,
) -> io::Result<()> {
    let file = SourceFile::new(path, text);
    for d in &checked.diagnostics {
        writeln!(
            err,
            "{}",
            render(d, &file, localizer, RenderOptions { color })
        )?;
    }
    let summary =
        Message::new("cli-summary-errors").number("errors", to_i64(checked.error_count()));
    writeln!(err, "{}", localizer.message(&summary))
}

/// The report of `perasc check --json`, for one file; `None` when it compiled.
fn print_json(
    checked: Option<&Checked>,
    path: &str,
    text: &str,
    inputs: &[String],
    localizer: &Localizer,
    out: &mut dyn Write,
) -> io::Result<()> {
    let file = SourceFile::new(path, text);
    let report = Report {
        version: json::FORMAT_VERSION,
        language: localizer.language().tag(),
        error_count: checked.map_or(0, Checked::error_count),
        inputs: inputs.to_vec(),
        files: vec![FileReport {
            path: path.to_owned(),
            diagnostics: checked.map_or_else(Vec::new, |c| {
                c.diagnostics
                    .iter()
                    .map(|d| json::diagnostic(d, &file, localizer))
                    .collect()
            }),
            hidden_count: checked.map_or(0, |c| c.hidden),
        }],
    };
    let text = serde_json::to_string_pretty(&report).map_err(io::Error::other)?;
    writeln!(out, "{text}")
}
