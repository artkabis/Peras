//! Assembles a module written in WebAssembly text, for the floors measured
//! by hand (decision 0065's s4): `cargo run --release -p perasc-runtime
//! --example wat2wasm -- <in.wat> <out.wasm>`.

use std::process::ExitCode;

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().collect();
    let (Some(input), Some(output)) = (args.get(1), args.get(2)) else {
        eprintln!("usage: wat2wasm <in.wat> <out.wasm>");
        return ExitCode::from(2);
    };
    let assembled = std::fs::read_to_string(input)
        .map_err(|e| e.to_string())
        .and_then(|text| wat::parse_str(&text).map_err(|e| e.to_string()))
        .and_then(|wasm| std::fs::write(output, wasm).map_err(|e| e.to_string()));
    match assembled {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("{input}: {e}");
            ExitCode::FAILURE
        }
    }
}
