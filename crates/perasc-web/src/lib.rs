//! Option w1 of decision 0072, a prototype: the compiler for a page.
//!
//! The page writes the source into memory it asked for with [`alloc`], calls
//! [`compile`], and reads the result where [`compile`] says, laid out as
//! three parts, each its length in four bytes (little-endian) and its bytes:
//! the report `perasc build --json` prints, the module's `.wasm`, and its
//! loader `.js`; the two last are empty when the source has errors. The
//! result is kept until the next call.

use std::cell::RefCell;
use std::path::Path;

use perasc_diag::i18n::Localizer;
use perasc_diag::json::{self, FileReport, Report};
use perasc_diag::messages::Language;
use perasc_diag::source::SourceFile;
use perasc_driver::{Checked, DirectOptions, ToolError, build_direct_file};

/// The path the page's source is given, as `perasc build /src/main.peras`.
const PATH: &str = "/src/main.peras";

thread_local! {
    static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static OUTPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

/// The report of `perasc build --json` for `text`, `checked` its errors.
fn report(
    checked: Option<&Checked>,
    text: &str,
    inputs: &[String],
    localizer: &Localizer,
) -> String {
    let file = SourceFile::new(PATH, text);
    let report = Report {
        version: json::FORMAT_VERSION,
        language: localizer.language().tag(),
        error_count: checked.map_or(0, Checked::error_count),
        inputs: inputs.to_vec(),
        files: vec![FileReport {
            path: PATH.to_owned(),
            diagnostics: checked.map_or_else(Vec::new, |c| {
                c.diagnostics
                    .iter()
                    .map(|d| json::diagnostic(d, &file, localizer))
                    .collect()
            }),
            hidden_count: checked.map_or(0, |c| c.hidden),
        }],
    };
    serde_json::to_string_pretty(&report).unwrap_or_default()
}

/// Compiles `text` as `perasc build /src/main.peras --json` would: the
/// report, the module and its loader, the two last empty on an error.
#[must_use]
pub fn build(text: &str) -> (String, Vec<u8>, String) {
    let localizer = Localizer::new(Language::English);
    match build_direct_file(
        Path::new(PATH),
        text,
        "main.wasm",
        DirectOptions::default(),
        &localizer,
    ) {
        Ok((output, inputs)) => {
            let inputs: Vec<String> = inputs.iter().map(|p| p.display().to_string()).collect();
            (
                report(None, text, &inputs, &localizer),
                output.wasm,
                output.js,
            )
        }
        Err(ToolError::Diagnostics(checked) | ToolError::InFile { checked, .. }) => (
            report(Some(&checked), text, &[], &localizer),
            Vec::new(),
            String::new(),
        ),
        Err(other) => (format!("{other:?}"), Vec::new(), String::new()),
    }
}

/// Room for `len` bytes of source; the address to write them at.
#[allow(unsafe_code)] // An export of the module: its name must stay `alloc`.
#[unsafe(no_mangle)]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    INPUT.with_borrow_mut(|input| {
        input.clear();
        input.resize(len, 0);
        input.as_mut_ptr()
    })
}

/// Compiles the source written at [`alloc`]'s address; the address of the
/// result, whose length [`result_len`] gives.
#[allow(unsafe_code)] // An export of the module: its name must stay `compile`.
#[unsafe(no_mangle)]
pub extern "C" fn compile() -> *const u8 {
    let text = INPUT.with_borrow(|input| String::from_utf8_lossy(input).into_owned());
    let (report, wasm, js) = build(&text);
    OUTPUT.with_borrow_mut(|output| {
        output.clear();
        for part in [report.as_bytes(), &wasm, js.as_bytes()] {
            output.extend_from_slice(&u32::try_from(part.len()).unwrap_or(u32::MAX).to_le_bytes());
            output.extend_from_slice(part);
        }
        output.as_ptr()
    })
}

/// The length of [`compile`]'s result.
#[allow(unsafe_code)] // An export of the module: its name must stay `result_len`.
#[unsafe(no_mangle)]
pub extern "C" fn result_len() -> usize {
    OUTPUT.with_borrow(Vec::len)
}
