//! Modules that use the heap, linked to the debug allocator and run in an
//! interpreter: what the release verifier accepts runs cleanly, and what it
//! refuses is caught by the allocator at run time, with its sites.

#[path = "fixtures/heap_ir.rs"]
mod heap_ir;

use perasc_diag::i18n::Localizer;
use perasc_diag::messages::Language;
use perasc_ir::{Module, verify};
use perasc_runtime::Fault;

#[path = "fixtures/link.rs"]
mod link;

use link::{Linked, Reported};

fn link(module: &Module) -> Result<Linked, wasmi::Error> {
    let output = perasc_driver::emit_direct(
        module,
        "m.wasm",
        perasc_runtime::Allocator::Debug,
        &Localizer::new(Language::English),
    );
    link::instantiate_with(&output.wasm, perasc_runtime::DEBUG_ALLOCATOR)
}

impl Linked {
    fn call(&mut self, name: &str, n: i32) -> Result<Option<i32>, Reported> {
        let func = self.module.get_func(&self.store, name);
        let mut results =
            vec![wasmi::Val::I32(0); func.map_or(0, |f| f.ty(&self.store).results().len())];
        let outcome = func.map(|f| f.call(&mut self.store, &[wasmi::Val::I32(n)], &mut results));
        match outcome {
            Some(Ok(())) => Ok(results.first().and_then(wasmi::Val::i32)),
            _ => Err(self.store.data_mut().take()),
        }
    }

    fn runtime(&mut self, name: &str) -> Result<i32, Reported> {
        let func = self
            .allocator
            .get_typed_func::<(), i32>(&self.store, name)
            .map_err(|_| None)?;
        func.call(&mut self.store, ())
            .map_err(|_| self.store.data_mut().take())
    }

    fn check_leaks(&mut self) -> Result<(), Reported> {
        let func = self
            .allocator
            .get_typed_func::<(), ()>(&self.store, "check_leaks")
            .map_err(|_| None)?;
        func.call(&mut self.store, ())
            .map_err(|_| self.store.data_mut().take())
    }
}

fn linked(module: &Module) -> Linked {
    link(module).unwrap_or_else(|e| unreachable!("the modules do not link: {e}"))
}

#[test]
fn a_verified_module_allocates_and_releases_through_the_allocator() {
    let module = heap_ir::work();
    assert_eq!(verify(&module), Ok(()));
    let mut m = linked(&module);
    assert_eq!(m.call("work", 1000), Ok(Some(1000)));
    assert_eq!(m.runtime("allocations"), Ok(1000));
    assert_eq!(m.runtime("live_count"), Ok(0));
    assert_eq!(m.check_leaks(), Ok(()));
}

#[test]
fn what_the_verifier_refuses_the_allocator_catches_with_its_sites() {
    let twice = heap_ir::twice();
    assert!(verify(&twice).is_err());
    let sites = perasc_codegen_wasm::compile_module(&twice).sites;
    assert_eq!(
        sites,
        ["twice (alloc 1)", "twice (release 1)", "twice (release 2)"]
    );
    // Site numbers start at 1: the second release is site 3.
    assert_eq!(
        linked(&twice).call("twice", 0),
        Err(Some((Some(Fault::DoubleRelease), 1, 3)))
    );

    let keep = heap_ir::keep();
    assert!(verify(&keep).is_err());
    let mut m = linked(&keep);
    assert_eq!(m.call("keep", 0), Ok(None));
    assert_eq!(m.call("keep", 0), Ok(None));
    // The leak names the first block's site; the count travels as the last number.
    assert_eq!(m.check_leaks(), Err(Some((Some(Fault::Leak), 1, 2))));
}

#[test]
fn the_loader_speaks_the_language_asked() {
    for (language, double) in [
        (Language::English, "is released a second time, at {release}"),
        (Language::French, "est libéré une seconde fois, à {release}"),
    ] {
        let output = perasc_driver::emit_direct(
            &heap_ir::twice(),
            "m.wasm",
            perasc_runtime::Allocator::Debug,
            &Localizer::new(language),
        );
        assert!(output.js.contains(double), "{language:?}:\n{}", output.js);
        assert!(output.js.contains("\"twice (release 2)\""), "{}", output.js);
        assert!(output.dts.contains("__perasHeap"), "{}", output.dts);
    }
    // A module that does not use the heap carries no allocator.
    let plain = perasc_driver::build_direct(
        "export fn f(n: i32): i32 { return n; }",
        "f.wasm",
        perasc_driver::DirectOptions::default(),
        &Localizer::new(Language::English),
    );
    let js = plain.map(|o| o.js).unwrap_or_default();
    assert!(
        js.contains("const $imports = { Math };") && !js.contains("PerasMemoryError"),
        "{js}"
    );
}

/// Arrays written in Peras, compiled to WebAssembly, linked to the debug
/// allocator: the results, then nothing left alive. Any memory bug the release
/// verifier missed would be a fault of the allocator here.
#[test]
fn peras_arrays_run_on_the_debug_allocator_without_a_leak() {
    let source = "export fn squares(n: i32): i32 {\n  let xs: Array<i32> = [];\n  for (let i = 0; i < n; i++) {\n    xs.push(i * i);\n  }\n  let total = 0;\n  for (const x of xs) {\n    total += x;\n  }\n  return total;\n}\n\
         export fn churn(n: i32): i32 {\n  let xs: Array<i32> = [];\n  for (let i = 0; i < n; i++) {\n    xs = [i, i + 1, i + 2];\n    let copy = xs.copy();\n    copy.push(i);\n    if (i % 7 == 3) {\n      continue;\n    }\n    xs = grow(copy);\n  }\n  return xs.length;\n}\n\
         fn grow(xs: sink Array<i32>): Array<i32> {\n  let ys = xs;\n  ys.push(0);\n  return ys;\n}\n\
         export fn early(n: i32): i32 {\n  let kept = [1, 2];\n  for (let i = 0; i < 100; i++) {\n    let inner = [i];\n    if (i == n) {\n      return inner[0] + kept.length;\n    }\n    if (i == 50) {\n      break;\n    }\n  }\n  return -1;\n}\n\
         export fn pick(n: i32): i32 {\n  let xs = [5, 6, 7];\n  return xs[n];\n}\n";
    let module = perasc_driver::compile_ir(source)
        .unwrap_or_else(|e| unreachable!("does not compile: {e:?}"));
    let mut m = linked(&module);
    assert_eq!(m.call("squares", 100), Ok(Some(328_350)));
    // 10 000 pushes, one by one: the buffer grows by doubling.
    assert_eq!(m.call("squares", 10_000), Ok(Some(-1_724_114_088)));
    assert_eq!(m.call("churn", 1000), Ok(Some(5)));
    assert_eq!(m.call("early", 10), Ok(Some(12)));
    assert_eq!(m.call("early", 70), Ok(Some(-1)));
    assert_eq!(m.call("pick", 2), Ok(Some(7)));
    assert_eq!(m.runtime("live_count"), Ok(0));
    assert_eq!(m.check_leaks(), Ok(()));
    // Out of bounds: the program stops, through `bounds`, before any access.
    assert!(m.call("pick", 3).is_err());
}

/// Strings: literals copied from passive data segments, appended and
/// compared, on the debug allocator, without a leak.
#[test]
fn peras_strings_run_on_the_debug_allocator_without_a_leak() {
    let source = "export fn build(n: i32): i32 {\n  let s = \"\";\n  for (let i = 0; i < n; i++) {\n    s += \"héllo \";\n  }\n  const t = s + s;\n  if (t == s + s) {\n    return t.length;\n  }\n  return -1;\n}\n\
         export fn differ(n: i32): i32 {\n  let a = \"abc\";\n  if (n > 0) {\n    a = \"abd\";\n  }\n  if (a == \"abc\") {\n    return 1;\n  }\n  return 0;\n}\n";
    let module = perasc_driver::compile_ir(source)
        .unwrap_or_else(|e| unreachable!("does not compile: {e:?}"));
    let mut m = linked(&module);
    // "héllo " is 7 bytes; doubled.
    assert_eq!(m.call("build", 1000), Ok(Some(14_000)));
    assert_eq!(m.call("build", 0), Ok(Some(0)));
    assert_eq!(m.call("differ", 0), Ok(Some(1)));
    assert_eq!(m.call("differ", 1), Ok(Some(0)));
    assert_eq!(m.runtime("live_count"), Ok(0));
    assert_eq!(m.check_leaks(), Ok(()));
}

/// Arrays of strings and of arrays: buffers that own buffers, released and
/// copied deeply by the runtime, without a leak.
#[test]
fn arrays_of_buffers_release_and_copy_what_they_own() {
    let source = "export fn wordy(n: i32): i32 {\n  let words: Array<String> = [];\n  for (let i = 0; i < n; i++) {\n    words.push(\"w\" + \"é\");\n  }\n  let copy = words.copy();\n  copy[0] = \"replaced\";\n  words[n - 1] += \"!\";\n  let total = 0;\n  for (const w of words) {\n    total += w.length;\n  }\n  return total + copy[0].length * 1000;\n}\n\
         export fn table(n: i32): i32 {\n  let rows: Array<Array<i32>> = [];\n  for (let i = 0; i < n; i++) {\n    let row: Array<i32> = [];\n    for (let j = 0; j < n; j++) {\n      row.push(i * j);\n    }\n    rows.push(row);\n  }\n  rows = rows.copy();\n  return rows[n - 1][n - 1];\n}\n";
    let module = perasc_driver::compile_ir(source)
        .unwrap_or_else(|e| unreachable!("does not compile: {e:?}"));
    let mut m = linked(&module);
    // 100 words of 3 bytes, one with "!", and "replaced" in the copy.
    assert_eq!(m.call("wordy", 100), Ok(Some(8301)));
    assert_eq!(m.call("table", 30), Ok(Some(841)));
    assert_eq!(m.runtime("live_count"), Ok(0));
    assert_eq!(m.check_leaks(), Ok(()));
}

/// Floats as text: the runtime asks the host, here the fixture, which writes
/// what the loader writes; each case adds its bit when the text is right.
#[test]
fn floats_as_text_go_through_the_host_without_a_leak() {
    let source = "export fn check(n: i32): i32 {\n  let ok = 0;\n  const x = n.toF64() / 8.0;\n  const y: f32 = 0.1;\n  const zero = 0.0;\n  if ((0.1 + 0.2).toString() == \"0.30000000000000004\") ok += 1;\n  if (`${x}` == \"0.375\") ok += 2;\n  if (y.toString() == \"0.1\") ok += 4;\n  if (`${1000000000000000000000.0}|${0.0000001}` == \"1e+21|1e-7\") ok += 8;\n  if (`${zero / zero}, ${-x / zero}, ${-zero}` == \"NaN, -Infinity, 0\") ok += 16;\n  if (`${-x * 1000000.0}` == \"-375000\") ok += 32;\n  return ok;\n}\n";
    let module = perasc_driver::compile_ir(source)
        .unwrap_or_else(|e| unreachable!("does not compile: {e:?}"));
    let mut m = linked(&module);
    assert_eq!(m.call("check", 3), Ok(Some(63)));
    assert_eq!(m.runtime("live_count"), Ok(0));
    assert_eq!(m.check_leaks(), Ok(()));
}

/// `&&` and `||` whose right side makes a temporary, here the string `"1"`:
/// it is released in the branch that made it, whether that side runs or not.
#[test]
fn temporaries_of_a_right_side_that_may_not_run_are_released_where_made() {
    let source = "export fn check(n: i32): i32 {\n  const s = \"x\" + n.toString();\n  let k = 0;\n  if (n < 50 && s.endsWith(\"1\")) k += 1;\n  if (n > 50 || s.startsWith(\"y\" + \"z\")) k += 2;\n  return k;\n}\n";
    let module = perasc_driver::compile_ir(source)
        .unwrap_or_else(|e| unreachable!("does not compile: {e:?}"));
    for (n, expected) in [(1, 1), (31, 1), (7, 0), (60, 2), (51, 2)] {
        let mut m = linked(&module);
        assert_eq!(m.call("check", n), Ok(Some(expected)), "check({n})");
        assert_eq!(m.runtime("live_count"), Ok(0), "check({n})");
        assert_eq!(m.check_leaks(), Ok(()));
    }
}

/// A `match` on a temporary that holds a buffer, left from an arm by
/// `return`, `break` or `continue`: the temporary is released on that way
/// out too (finding F324; before, the release verifier refused the module).
#[test]
fn a_match_left_from_an_arm_releases_the_value_it_matched() {
    let source = "fn mk(n: i32): Option<String> {\n  if (n > 0) {\n    return Some(\"x\".repeat(n));\n  }\n  return None;\n}\n\
         fn res(n: i32): Result<String, String> {\n  if (n > 0) {\n    return Ok(\"ok\");\n  }\n  return Err(\"bad\");\n}\n\
         export fn early(n: i32): i32 {\n  match (mk(n)) {\n    Some(s) => {\n      return s.length;\n    }\n    None => {\n      return 0;\n    }\n  }\n}\n\
         export fn either(n: i32): i32 {\n  match (res(n)) {\n    Ok(s) => {\n      return s.length;\n    }\n    Err(e) => {\n      return 0 - e.length;\n    }\n  }\n}\n\
         export fn looped(n: i32): i32 {\n  let k = 0;\n  for (let i = 0; i < 10; i++) {\n    match (mk(i)) {\n      Some(s) => {\n        if (s.length == n) {\n          break;\n        }\n        k += s.length;\n        continue;\n      }\n      None => {\n        k += 100;\n      }\n    }\n  }\n  return k;\n}\n";
    let module = perasc_driver::compile_ir(source)
        .unwrap_or_else(|e| unreachable!("does not compile: {e:?}"));
    for (name, n, expected) in [
        ("early", 3, 3),
        ("early", 0, 0),
        ("either", 1, 2),
        ("either", 0, -3),
        ("looped", 4, 106),
        ("looped", 20, 145),
    ] {
        let mut m = linked(&module);
        assert_eq!(m.call(name, n), Ok(Some(expected)), "{name}({n})");
        assert_eq!(m.runtime("live_count"), Ok(0), "{name}({n})");
        assert_eq!(m.check_leaks(), Ok(()), "{name}({n})");
    }
}

/// Decision 0067's prototype j1w, `T.fromJson` read and `x.toJson()` written
/// in the module: each case of the fixtures gives what the managed module gives, in the interpreter and
/// in WebAssembly on the debug allocator, with nothing left on the heap. The
/// option is read from the environment when the module is lowered: the test
/// runs itself again with it set.
#[test]
fn json_in_an_owned_module_gives_what_the_managed_module_gives() {
    const OPTION: &str = "PERAS_PROTO_JSON_OWNED";
    if std::env::var(OPTION).as_deref() != Ok("j1w") {
        let me = std::env::current_exe().unwrap_or_else(|e| unreachable!("{e}"));
        let out = std::process::Command::new(me)
            .args([
                "--exact",
                "json_in_an_owned_module_gives_what_the_managed_module_gives",
                "--nocapture",
            ])
            .env(OPTION, "j1w")
            .output()
            .unwrap_or_else(|e| unreachable!("{e}"));
        let text = String::from_utf8_lossy(&out.stdout);
        assert!(
            out.status.success() && text.contains("1 passed"),
            "{text}{}",
            String::from_utf8_lossy(&out.stderr)
        );
        return;
    }
    for source in [
        include_str!("fixtures/json_owned.peras"),
        include_str!("fixtures/json_owned_write.peras"),
        include_str!("fixtures/json_owned_ints.peras"),
    ] {
        json_cases(source);
    }
}

/// Every case of a fixture of decision 0067's j1w, in both machines.
fn json_cases(source: &str) {
    let module = perasc_driver::compile_ir(source)
        .unwrap_or_else(|e| unreachable!("does not compile: {e:?}"));
    verify(&module).unwrap_or_else(|e| unreachable!("refused by the verifier: {e:?}"));
    let id = |name: &str| {
        module
            .functions
            .iter()
            .position(|f| f.name == name)
            .and_then(|i| u32::try_from(i).ok())
            .map_or_else(|| unreachable!("no {name}"), perasc_ir::FnId)
    };
    let count = linked(&module).call("count", 0);
    let Ok(Some(count)) = count else {
        unreachable!("count: {count:?}")
    };
    for n in 0..count {
        let mut m = linked(&module);
        assert_eq!(m.call("check", n), Ok(Some(1)), "case {n} in WebAssembly");
        assert_eq!(m.runtime("live_count"), Ok(0), "case {n}");
        assert_eq!(m.check_leaks(), Ok(()), "case {n}");
        let ran = perasc_ir::interp::run_with_heap(
            &module,
            id("check"),
            &[perasc_ir::interp::Value::I32(n)],
        );
        let Ok((value, heap)) = ran else {
            unreachable!("case {n} in the interpreter: {ran:?}")
        };
        assert_eq!(
            value,
            perasc_ir::interp::Value::I32(1),
            "case {n} in the interpreter"
        );
        assert!(heap.live.is_empty(), "case {n} leaves {:?}", heap.live);
    }
}

/// Decision 0069: every function of the fixture gives what the copy gave,
/// in the interpreter and in WebAssembly on the debug allocator, with nothing
/// left on the heap; a `lent_` function lends (`MapValueOrH`), a `copied_`
/// one, whose map or fallback changes or moves while the value could still
/// be read, never does.
#[test]
fn a_value_read_from_a_map_is_lent_only_where_nothing_changes_it() {
    lend_cases();
}

/// Every function of the lend fixture, against the copy's results.
fn lend_cases() {
    // The copy's results, n from 0 to 6: found for 0 to 4, the fallback after.
    let expected: [(&str, [i32; 7]); 12] = [
        ("lent_const", [13, 13, 13, 13, 13, 4, 4]),
        ("lent_expr", [26, 26, 26, 26, 26, 8, 8]),
        ("lent_name", [25, 25, 25, 25, 25, 24, 24]),
        ("lent_struct", [9, 12, 15, 18, 21, 104, 104]),
        ("lent_loop", [0, 5, 12, 19, 26, 33, 40]),
        ("copied_set", [13, 13, 13, 13, 13, 4, 4]),
        ("copied_delete", [17, 17, 17, 17, 17, 9, 9]),
        ("copied_clear", [13, 13, 13, 13, 13, 4, 4]),
        ("copied_sink", [18, 18, 18, 18, 18, 9, 9]),
        ("copied_reassigned", [13, 13, 13, 13, 13, 4, 4]),
        ("copied_fallback_changed", [26, 26, 26, 26, 26, 17, 17]),
        ("copied_template", [13, 13, 13, 13, 13, 6, 6]),
    ];
    let module = perasc_driver::compile_ir(include_str!("fixtures/lend.peras"))
        .unwrap_or_else(|e| unreachable!("does not compile: {e:?}"));
    verify(&module).unwrap_or_else(|e| unreachable!("refused: {e:?}"));
    for (name, values) in expected {
        let (at, function) = module
            .functions
            .iter()
            .enumerate()
            .find(|(_, f)| f.name == name)
            .unwrap_or_else(|| unreachable!("no {name}"));
        let lends = format!("{:?}", function.body).contains("MapValueOrH");
        assert_eq!(lends, name.starts_with("lent_"), "{name}: lent {lends}");
        let id = perasc_ir::FnId(u32::try_from(at).unwrap_or(0));
        for (n, &value) in (0..).zip(values.iter()) {
            let mut m = linked(&module);
            assert_eq!(m.call(name, n), Ok(Some(value)), "{name}({n})");
            assert_eq!(m.runtime("live_count"), Ok(0), "{name}({n})");
            assert_eq!(m.check_leaks(), Ok(()), "{name}({n})");
            let ran =
                perasc_ir::interp::run_with_heap(&module, id, &[perasc_ir::interp::Value::I32(n)]);
            let Ok((got, heap)) = ran else {
                unreachable!("{name}({n}) in the interpreter: {ran:?}")
            };
            assert_eq!(
                got,
                perasc_ir::interp::Value::I32(value),
                "{name}({n}) interpreted"
            );
            assert!(heap.live.is_empty(), "{name}({n}) leaves {:?}", heap.live);
        }
    }
}

/// F330: a variable moved into a lazy fallback, `m.get(k).unwrapOr(Pair(name,
/// 0))` or the same of an option, is moved on the fallback's path only; the
/// verifier refused the module, the other path holding it still. Each
/// function gives its result with nothing left on the heap.
#[test]
fn a_variable_moved_into_a_lazy_fallback_is_released_on_the_other_path() {
    let module = perasc_driver::compile_ir(include_str!("fixtures/moved_into_fallback.peras"))
        .unwrap_or_else(|e| unreachable!("refused: {e:?}"));
    for (name, n, expected) in [
        ("a", 5, 20),
        ("b", 0, 0),
        ("b", 5, 12),
        ("c", 1, 3),
        ("d", 4, 24),
    ] {
        let mut m = linked(&module);
        assert_eq!(m.call(name, n), Ok(Some(expected)), "{name}({n})");
        assert_eq!(m.runtime("live_count"), Ok(0), "{name}({n})");
        assert_eq!(m.check_leaks(), Ok(()), "{name}({n})");
    }
}

/// Decision 0074's prototype, `padStart` on strings, under each of its
/// options: the reference cases and the edges give their text, called alone
/// and in a template, in the interpreter and in WebAssembly on the debug
/// allocator, with nothing left on the heap; 2,000 random cases of ASCII
/// give the oracle's, 100 in the interpreter (scripts/bench-pad.mjs checks
/// 100,000 in V8 before any time is taken). The option is read from the environment when the
/// module is lowered: the test runs itself again with each set.
#[test]
fn pad_start_gives_the_registered_text_under_each_option() {
    const OPTION: &str = "PERAS_PROTO_PAD";
    if std::env::var(OPTION).is_err() {
        for option in ["p1", "p2", "p3s", "p3i", "p3"] {
            let me = std::env::current_exe().unwrap_or_else(|e| unreachable!("{e}"));
            let out = std::process::Command::new(me)
                .args([
                    "--exact",
                    "pad_start_gives_the_registered_text_under_each_option",
                    "--nocapture",
                ])
                .env(OPTION, option)
                .output()
                .unwrap_or_else(|e| unreachable!("{e}"));
            let text = String::from_utf8_lossy(&out.stdout);
            assert!(
                out.status.success() && text.contains("1 passed"),
                "{option}: {text}{}",
                String::from_utf8_lossy(&out.stderr)
            );
        }
        return;
    }
    let module = perasc_driver::compile_ir(include_str!("fixtures/pad.peras"))
        .unwrap_or_else(|e| unreachable!("does not compile: {e:?}"));
    verify(&module).unwrap_or_else(|e| unreachable!("refused by the verifier: {e:?}"));
    let id = |name: &str| {
        module
            .functions
            .iter()
            .position(|f| f.name == name)
            .and_then(|i| u32::try_from(i).ok())
            .map_or_else(|| unreachable!("no {name}"), perasc_ir::FnId)
    };
    let count = linked(&module).call("count", 0);
    let Ok(Some(count)) = count else {
        unreachable!("count: {count:?}")
    };
    for n in 0..count {
        let mut m = linked(&module);
        assert_eq!(m.call("check", n), Ok(Some(1)), "case {n} in WebAssembly");
        assert_eq!(m.runtime("live_count"), Ok(0), "case {n}");
        assert_eq!(m.check_leaks(), Ok(()), "case {n}");
        let ran = perasc_ir::interp::run_with_heap(
            &module,
            id("check"),
            &[perasc_ir::interp::Value::I32(n)],
        );
        let Ok((value, heap)) = ran else {
            unreachable!("case {n} in the interpreter: {ran:?}")
        };
        assert_eq!(
            value,
            perasc_ir::interp::Value::I32(1),
            "case {n} in the interpreter"
        );
        assert!(heap.live.is_empty(), "case {n} leaves {:?}", heap.live);
    }
    let mut m = linked(&module);
    assert_eq!(
        m.call("random", 2_000),
        Ok(Some(0)),
        "random cases in WebAssembly"
    );
    assert_eq!(m.runtime("live_count"), Ok(0));
    assert_eq!(m.check_leaks(), Ok(()));
    let ran = perasc_ir::interp::run_with_heap(
        &module,
        id("random"),
        &[perasc_ir::interp::Value::I32(100)],
    );
    let Ok((value, heap)) = ran else {
        unreachable!("random cases in the interpreter: {ran:?}")
    };
    assert_eq!(
        value,
        perasc_ir::interp::Value::I32(0),
        "random cases in the interpreter"
    );
    assert!(
        heap.live.is_empty(),
        "the random cases leave {:?}",
        heap.live
    );
}
