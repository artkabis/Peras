//! Decision 0082, P1: module variables holding arrays, made by the module's
//! start function before any call, kept between calls, read, written, grown,
//! lent `inout`, used by a `@frame` function; beside its runtime and with it
//! linked in; and the refusals.

#[path = "fixtures/link.rs"]
mod link;

use perasc_diag::i18n::Localizer;
use perasc_diag::messages::Language;
use perasc_driver::{Allocator, DirectOptions, ToolError, build_direct};
use wasmi::{Caller, Engine, Linker, Store, Val};

const PROBE: &str = r"
struct P {
  x: f32;
  y: i32;
}

let fs: Array<f32> = [];
let is: Array<i32> = [1, 2, 3];
let bs: Array<u8> = [];
let ps: Array<P> = [];
let count = 0;

fn fill(xs: inout Array<f32>, v: f32): void {
  for (let i = 0; i < xs.length; i++) {
    xs[i] = v;
  }
}

export fn grow(n: i32): i32 {
  for (let i = 0; i < n; i++) {
    fs.push(i.toF32());
  }
  count += 1;
  return fs.length;
}

export fn sum(): f64 {
  let t = 0.0;
  for (const v of fs) {
    t += v.toF64();
  }
  return t;
}

export fn literal(): i32 {
  return is[0] + is[1] + is[2] + is.length;
}

export fn shrink(): i32 {
  if (is.length > 0) {
    is.pop();
  }
  return is.length;
}

export fn bytes(n: i32): i32 {
  for (let i = 0; i < n; i++) {
    bs.push((i + 250).toU8());
  }
  let t = 0;
  for (let i = 0; i < bs.length; i++) {
    t += bs[i].toI32();
  }
  return t;
}

export fn points(n: i32): i32 {
  ps.push(P(1.5, n));
  return ps.length * 100 + ps[ps.length - 1].y;
}

export fn lend(v: f32): f64 {
  fill(&fs, v);
  return fs[0].toF64();
}

@frame
export fn frame(k: f32): f32 {
  if (fs.length > 0) {
    fs[0] = k;
    return fs[0];
  }
  return -1.0;
}

export fn scenario(): f64 {
  const a = grow(4) + grow(2);
  const b = sum();
  const c = literal() + shrink() + bytes(10) + bytes(1) + points(7) + points(9);
  const d = lend(2.5) + sum() + frame(9.0).toF64();
  return a.toF64() + b + c.toF64() + d + count.toF64();
}
";

/// What `scenario` gives: `grow` 4 and 6, `sum` 0+1+2+3+0+1 = 7, `literal`
/// 9, `shrink` 2, `bytes` 1521 then 1771, `points` 107 then 209, `lend` 2.5,
/// `sum` 15, `frame` 9, `count` 2.
const SCENARIO: f64 =
    10.0 + 7.0 + 9.0 + 2.0 + 1521.0 + 1771.0 + 107.0 + 209.0 + 2.5 + 15.0 + 9.0 + 2.0;

fn build(link: bool) -> Vec<u8> {
    build_direct(
        PROBE,
        "m.wasm",
        DirectOptions {
            allocator: Allocator::Debug,
            link,
            ..DirectOptions::default()
        },
        &Localizer::new(Language::English),
    )
    .unwrap_or_else(|e| unreachable!("{e:?}"))
    .wasm
}

fn f64_of(v: &Val) -> f64 {
    match v {
        Val::F64(x) => f64::from(*x),
        Val::F32(x) => f64::from(f32::from(*x)),
        Val::I32(x) => f64::from(*x),
        _ => f64::NAN,
    }
}

/// Calls `name(args)` on an instance, its result as a number.
fn call<T>(store: &mut Store<T>, instance: wasmi::Instance, name: &str, args: &[Val]) -> f64 {
    let func = instance
        .get_func(&*store, name)
        .unwrap_or_else(|| unreachable!("no {name}"));
    let mut results = [Val::I32(0)];
    func.call(store, args, &mut results)
        .unwrap_or_else(|e| unreachable!("{name}: {e}"));
    f64_of(&results[0])
}

#[test]
fn arrays_in_module_variables_are_kept_between_calls() {
    let wasm = build(false);
    let mut linked = link::instantiate_with(&wasm, perasc_runtime::DEBUG_ALLOCATOR)
        .unwrap_or_else(|e| unreachable!("{e}"));
    let module = linked.module;
    let store = &mut linked.store;
    let calls: [(&str, Vec<Val>, f64); 11] = [
        ("grow", vec![Val::I32(4)], 4.0),
        ("grow", vec![Val::I32(2)], 6.0),
        ("sum", vec![], 7.0),
        ("literal", vec![], 9.0),
        ("shrink", vec![], 2.0),
        ("bytes", vec![Val::I32(10)], 1521.0),
        ("bytes", vec![Val::I32(1)], 1771.0),
        ("points", vec![Val::I32(7)], 107.0),
        ("points", vec![Val::I32(9)], 209.0),
        ("lend", vec![Val::F32(2.5f32.into())], 2.5),
        ("frame", vec![Val::F32(9.0f32.into())], 9.0),
    ];
    for (name, args, want) in calls {
        let got = call(store, module, name, &args);
        assert!((got - want).abs() < 1e-9, "{name}: {got}, not {want}");
    }
    // 9, written by `frame`, and five times 2.5, written by `lend`.
    assert!((call(store, module, "sum", &[]) - 21.5).abs() < 1e-9);
    // A `@frame` function leaves the blocks alive as they were.
    let live = |store: &mut Store<link::Reported>| {
        linked
            .allocator
            .get_typed_func::<(), i32>(&*store, "live_count")
            .and_then(|f| f.call(store, ()))
            .unwrap_or(-1)
    };
    let before = live(store);
    for k in [0.0f32, 1.0, 2.0] {
        call(store, module, "frame", &[Val::F32(k.into())]);
    }
    assert_eq!(live(store), before);
}

#[test]
fn the_interpreter_and_a_linked_module_give_the_same() {
    // The interpreter runs the start function first, as WebAssembly does.
    let mut ir = perasc_driver::compile_ir(PROBE).unwrap_or_else(|e| unreachable!("{e:?}"));
    perasc_ir::optimize(&mut ir);
    let id = ir
        .functions
        .iter()
        .position(|f| f.name == "scenario")
        .and_then(|i| u32::try_from(i).ok())
        .map_or_else(|| unreachable!("no scenario"), perasc_ir::FnId);
    let (value, heap) =
        perasc_ir::interp::run_with_heap(&ir, id, &[]).unwrap_or_else(|e| unreachable!("{e:?}"));
    assert!(
        matches!(value, perasc_ir::interp::Value::F64(v) if (v - SCENARIO).abs() < 1e-9),
        "{value:?}"
    );
    // The arrays kept are not left behind: nothing else is.
    assert!(heap.live.is_empty(), "{:?}", heap.live);
    // Linked into one module, its runtime's and its own start in one
    // (finding F370's bug: the linker dropped the module's start).
    let wasm = build(true);
    let engine = Engine::default();
    let mut store = Store::new(&engine, ());
    let mut linker = Linker::new(&engine);
    let defined = linker
        .func_wrap(
            "peras",
            "fault",
            |_: Caller<'_, ()>, _: i32, _: i32, _: i32, _: i32| {
                Err::<(), _>(wasmi::Error::new("peras fault"))
            },
        )
        .and_then(|l| {
            l.func_wrap(
                "peras",
                "float_text",
                |_: Caller<'_, ()>, _: f64, _: i32, _: i32| 0,
            )
        })
        .and_then(|l| {
            l.func_wrap(
                "peras",
                "float_parse",
                |_: Caller<'_, ()>, _: i32, _: i32| 0.0,
            )
        })
        .and_then(|l| {
            l.func_wrap("peras_rt", "bounds", |_: Caller<'_, ()>, _: i32, _: i32| {
                Err::<(), _>(wasmi::Error::new("bounds"))
            })
        });
    assert!(defined.is_ok());
    let module = wasmi::Module::new(&engine, &wasm[..]).unwrap_or_else(|e| unreachable!("{e}"));
    let instance = linker
        .instantiate_and_start(&mut store, &module)
        .unwrap_or_else(|e| unreachable!("does not instantiate: {e}"));
    let got = call(&mut store, instance, "scenario", &[]);
    assert!((got - SCENARIO).abs() < 1e-9, "{got}");
}

fn codes(source: &str, managed: Option<&str>) -> Vec<String> {
    let localizer = Localizer::new(Language::English);
    let found = match managed {
        None => build_direct(source, "m.wasm", DirectOptions::default(), &localizer).map(|_| ()),
        Some(policy) => {
            let dir = std::env::temp_dir().join(format!("peras-0082-{}", std::process::id()));
            let _ = std::fs::create_dir_all(&dir);
            let _ = std::fs::write(dir.join("store.peras"), source);
            perasc_driver::build_managed(
                &dir.join("policy.apeiron"),
                policy,
                false,
                false,
                &localizer,
            )
            .map(|_| ())
        }
    };
    match found {
        Ok(()) => Vec::new(),
        Err(ToolError::Diagnostics(checked)) => checked
            .diagnostics
            .iter()
            .map(|d| d.code.to_string())
            .collect(),
        Err(other) => vec![format!("{other:?}")],
    }
}

#[test]
fn what_a_module_variable_array_refuses() {
    // Moved out, it would leave the module without it (E0209, as before).
    let moved = "let pool: Array<f32> = [];\nexport fn f(): Array<f32> {\n  return pool;\n}\n";
    assert_eq!(codes(moved, None), ["E0209"]);
    // Replaced: it keeps its own buffer, so that a view of it stays good.
    let replaced = "let pool: Array<f32> = [];\nexport fn f(): i32 {\n  pool = [1.0];\n  return pool.length;\n}\n";
    assert_eq!(codes(replaced, None), ["E0900"]);
    // A module variable holding a string is not compiled yet.
    let string = "let name = \"x\";\nexport fn f(): i32 {\n  return name.length;\n}\n";
    assert_eq!(codes(string, None), ["E0900"]);
    // F369: a managed module importing a `@frame` function that takes an
    // array is refused when it builds, not at every call.
    let store =
        "@frame\nexport fn draw(pool: inout Array<f32>, slot: i32): i32 {\n  return slot;\n}\n";
    let policy = "import { draw } from \"./store.peras\";\n\nexport fn run(): i32 {\n  let p: Array<f32> = [0.0];\n  return draw(&p, 0);\n}\n";
    // E0243 at the import; `draw` then has no definition (E0200).
    assert_eq!(
        codes(store, Some(policy)).first().map(String::as_str),
        Some("E0243")
    );
}
