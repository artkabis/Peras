//! A module with its runtime linked into it (decision 0016): one module,
//! instantiated alone, with only the host's functions as imports, gives what
//! the module beside its runtime gives, and leaves no block alive.

use perasc_diag::i18n::Localizer;
use perasc_diag::messages::Language;
use perasc_ir::{BufStmt, Module, Stmt};
use wasmi::{Caller, Engine, Linker, Store, Val};

const PROGRAM: &str = r#"
export fn words(n: i32): i32 {
  let total = 0;
  for (let i = 0; i < n; i++) {
    const parts = "a,bb,ccc,dddd".split(",");
    for (const p of parts) {
      if (p != "bb") {
        total += p.length;
      }
    }
  }
  return total;
}
"#;

fn build(allocator: perasc_runtime::Allocator) -> Vec<u8> {
    let module = perasc_driver::compile_ir(PROGRAM)
        .unwrap_or_else(|e| unreachable!("does not compile: {e:?}"));
    emit(&module, allocator)
}

fn emit(module: &Module, allocator: perasc_runtime::Allocator) -> Vec<u8> {
    let options = perasc_driver::DirectOptions {
        allocator,
        ..perasc_driver::DirectOptions::default()
    };
    perasc_driver::emit_direct_for(
        module,
        "m.wasm",
        options,
        &Localizer::new(Language::English),
    )
    .wasm
}

/// What a page gives a linked module: the fault that stops it, by its kind,
/// and the text of floats, which these programs do not ask for.
fn host(engine: &Engine) -> Result<Linker<()>, wasmi::errors::LinkerError> {
    let mut linker = Linker::new(engine);
    linker.func_wrap(
        "peras",
        "fault",
        |_: Caller<'_, ()>, kind: i32, _: i32, _: i32, _: i32| {
            Err::<(), _>(wasmi::Error::new(format!("fault {kind}")))
        },
    )?;
    linker.func_wrap(
        "peras",
        "float_text",
        |_: Caller<'_, ()>, _: f64, _: i32, _: i32| 0,
    )?;
    linker.func_wrap(
        "peras",
        "float_parse",
        |_: Caller<'_, ()>, _: i32, _: i32| 0.0,
    )?;
    linker.func_wrap(
        perasc_codegen_wasm::RUNTIME_MODULE,
        "bounds",
        |_: Caller<'_, ()>, _: i32, _: i32| Err::<(), _>(wasmi::Error::new("bounds")),
    )?;
    Ok(linker)
}

/// Calls the function `name` of a new instance of `wasm` with `n`.
fn call(wasm: &[u8], name: &str, n: i32) -> Result<Option<i32>, wasmi::Error> {
    let engine = Engine::default();
    let mut store = Store::new(&engine, ());
    let module = wasmi::Module::new(&engine, wasm)?;
    let instance = host(&engine)?.instantiate_and_start(&mut store, &module)?;
    let func = instance
        .get_func(&store, name)
        .ok_or_else(|| wasmi::Error::new("no such function"))?;
    let mut results = vec![Val::I32(0)];
    func.call(&mut store, &[Val::I32(n)], &mut results)?;
    Ok(results.first().and_then(Val::i32))
}

#[test]
fn a_linked_module_runs_alone() {
    for allocator in [
        perasc_runtime::Allocator::Debug,
        perasc_runtime::Allocator::Tlsf,
    ] {
        let wasm = build(allocator);
        let validated = wasmparser::Validator::new().validate_all(&wasm);
        assert!(validated.is_ok(), "{:?}", validated.err());
        let engine = Engine::default();
        let mut store = Store::new(&engine, ());
        let linker = host(&engine).unwrap_or_else(|e| unreachable!("no host: {e}"));
        let module = wasmi::Module::new(&engine, &wasm[..])
            .unwrap_or_else(|e| unreachable!("not a module: {e}"));
        // Only the host's functions: no runtime instance beside it.
        let names: Vec<String> = module
            .imports()
            .map(|i| format!("{}.{}", i.module(), i.name()))
            .collect();
        assert!(
            names
                .iter()
                .all(|n| n.starts_with("peras.") || n == "peras_rt.bounds"),
            "{names:?}"
        );
        let instance = linker
            .instantiate_and_start(&mut store, &module)
            .unwrap_or_else(|e| unreachable!("does not instantiate: {e}"));
        let call = |store: &mut Store<()>, name: &str, args: &[Val]| {
            let func = instance.get_func(&*store, name)?;
            let mut results = vec![Val::I32(0)];
            func.call(store, args, &mut results).ok()?;
            results.first().and_then(Val::i32)
        };
        assert_eq!(call(&mut store, "words", &[Val::I32(1000)]), Some(8000));
        let live = format!("{}live_count", perasc_runtime::RUNTIME_EXPORT);
        assert_eq!(call(&mut store, &live, &[]), Some(0));
    }
}

/// The length of an array, an element and a text of the runtime's, each read
/// before its block is released.
const READS: &str = r#"
export fn length(n: i32): i32 {
  const xs = [n, n];
  const count = xs.length;
  return count;
}
export fn element(n: i32): i32 {
  const xs = [n, n];
  const first = xs[0];
  return first;
}
export fn text(n: i32): i32 {
  const s = "n" + n.toString();
  const at = s.indexOf("7");
  return at;
}
"#;

/// Finding F331: what a compiler that releases one statement too early would
/// build is stopped at the read, under the debug allocator.
#[test]
fn a_read_of_a_released_block_is_stopped() {
    let mut module = perasc_driver::compile_ir(READS)
        .unwrap_or_else(|e| unreachable!("does not compile: {e:?}"));
    let debug = perasc_runtime::Allocator::Debug;
    let right = emit(&module, debug);
    for f in &mut module.functions {
        let last = f
            .body
            .iter()
            .rposition(|s| matches!(s, Stmt::Buf(BufStmt::Release, _)))
            .unwrap_or_else(|| unreachable!("{} releases nothing", f.name));
        f.body.swap(last - 1, last);
    }
    let early = emit(&module, debug);
    for (name, expected) in [("length", 2), ("element", 7), ("text", 1)] {
        let result = call(&right, name, 7);
        assert!(
            matches!(result, Ok(Some(n)) if n == expected),
            "{name}: {result:?}"
        );
        let stopped = call(&early, name, 7).map_err(|e| e.to_string());
        assert_eq!(stopped, Err("fault 6".to_owned()), "{name}");
    }
}

/// Numbers whose bytes are the poison's are read as any other: in one array
/// and in two read by turns, sorted, folded, in a map and in a closure.
#[test]
fn the_poison_s_bytes_are_a_program_s_too() {
    let source = r"
export fn same(n: i32): i32 {
  let xs: Array<i32> = [];
  for (let i = 0; i < n; i++) {
    xs.push(-572662307);
  }
  const ys = xs.copy();
  let found = 0;
  for (let i = 0; i < n; i++) {
    if (xs[i] == ys[i] && ys[i] == -572662307) {
      found += 1;
    }
  }
  xs.sort();
  for (const x of xs) {
    if (x == -572662307) {
      found += 1;
    }
  }
  if (xs.includes(-572662307) && xs.indexOf(-572662307) == 0 && xs == ys) {
    found += 1;
  }
  let seen: Map<i32, i32> = Map.new();
  for (let i = 0; i < 10; i++) {
    seen.set(i, -572662307);
  }
  seen.set(-572662307, -572662307);
  const copied = seen.copy();
  for (const entry of copied) {
    if (entry.1 == seen.get(entry.0).unwrapOr(0)) {
      found += 1;
    }
  }
  const held = -572662307;
  found += xs.map((x) => x - held).filter((x) => x == 0).length;
  return found;
}
";
    let module = perasc_driver::compile_ir(source)
        .unwrap_or_else(|e| unreachable!("does not compile: {e:?}"));
    let wasm = emit(&module, perasc_runtime::Allocator::Debug);
    let result = call(&wasm, "same", 5000);
    assert!(matches!(result, Ok(Some(15012))), "{result:?}");
}
