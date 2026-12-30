//! Owned modules that import each other (decision 0022): each refusal, shown
//! in the right file with its reason; and a program split into three files
//! computes what the same program in one file computes, in a module of the
//! same size.

use std::fs;
use std::path::{Path, PathBuf};

use perasc_diag::i18n::Localizer;
use perasc_diag::messages::Language;
use perasc_driver::ToolError;
use perasc_ir::FnId;
use perasc_ir::interp::{self, Value};

/// A folder of its own for one test's files.
fn folder(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("perasc-modules-{}-{name}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap_or_else(|e| unreachable!("{e}"));
    dir
}

/// Writes `files` into a new folder; the path of the first.
fn write(name: &str, files: &[(&str, &str)]) -> PathBuf {
    let dir = folder(name);
    for (file, text) in files {
        let path = dir.join(file);
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).unwrap_or_else(|e| unreachable!("{e}"));
        }
        std::fs::write(&path, text).unwrap_or_else(|e| unreachable!("{e}"));
    }
    dir.join(files.first().map_or("main.peras", |f| f.0))
}

fn compile(root: &Path) -> Result<(perasc_ir::Module, Vec<PathBuf>), ToolError> {
    let source = std::fs::read_to_string(root).unwrap_or_default();
    perasc_driver::compile_graph_ir(root, &source, true)
}

/// The refusal of building `files`: the file it is shown in, by name, and
/// its diagnostics' codes and messages.
fn refusal(name: &str, files: &[(&str, &str)]) -> (String, Vec<String>) {
    let root = write(name, files);
    let (file, checked) = match compile(&root) {
        Ok(_) => unreachable!("{name}: compiles"),
        Err(ToolError::Diagnostics(checked)) => (root.clone(), checked),
        Err(ToolError::InFile { path, checked, .. }) => (path, checked),
        Err(other) => unreachable!("{name}: {other:?}"),
    };
    let shown = file
        .file_name()
        .map(|f| f.to_string_lossy().into_owned())
        .unwrap_or_default();
    let found = checked
        .diagnostics
        .iter()
        .map(|d| format!("{} {:?}", d.code, d.message))
        .collect();
    (shown, found)
}

fn assert_refused(name: &str, files: &[(&str, &str)], in_file: &str, wanted: &[&str]) {
    let (file, found) = refusal(name, files);
    assert_eq!(file, in_file, "{name}: {found:?}");
    for w in wanted {
        assert!(
            found.iter().any(|f| f.contains(w)),
            "{name}: no `{w}` in {found:?}"
        );
    }
}

/// How an `E0244` of `reason` on `name` reads in a diagnostic's message.
fn import(reason: &str, name: &str) -> String {
    format!("Text(\"{reason}\")), (\"name\", Text(\"{name}\"))")
}

// `Box` has a constrained type parameter, which does not cross yet; an
// unconstrained generic does (decision 0059, step (b), b1).
const LIB: &str = "export fn ok(): i32 {\n  return 1;\n}\n\
                   fn hidden(): i32 {\n  return 2;\n}\n\
                   interface Measured {\n  fn size(self): i32;\n}\n\
                   export struct Box<T: Measured> {\n  v: T;\n}\n";

#[test]
fn a_file_not_found_is_reported_at_its_import() {
    assert_refused(
        "missing",
        &[(
            "main.peras",
            "import { f } from \"./nope.peras\";\nexport fn g(): i32 {\n  return 1;\n}\n",
        )],
        "main.peras",
        &["E0244", "Text(\"module\")"],
    );
}

#[test]
fn an_imported_file_that_does_not_compile_is_reported_in_it() {
    assert_refused(
        "broken",
        &[
            (
                "main.peras",
                "import { bad } from \"./bad.peras\";\nexport fn f(): i32 {\n  return bad();\n}\n",
            ),
            ("bad.peras", "export fn bad(): i32 {\n  return \"x\";\n}\n"),
        ],
        "bad.peras",
        &["E0210"],
    );
}

#[test]
fn names_not_exported_generic_or_taken_are_refused() {
    assert_refused(
        "names",
        &[
            (
                "main.peras",
                "import { hidden, Box, ok } from \"./lib.peras\";\nimport { ok } from \"./other.peras\";\n\
                 export fn f(): i32 {\n  return 1;\n}\n",
            ),
            ("lib.peras", LIB),
            ("other.peras", "export fn ok(): i32 {\n  return 3;\n}\n"),
        ],
        "main.peras",
        &[
            &import("name", "hidden"),
            &import("generic", "Box"),
            &import("clash", "ok"),
        ],
    );
    assert_refused(
        "local",
        &[
            (
                "main.peras",
                "import { ok } from \"./lib.peras\";\nfn ok(): i32 {\n  return 2;\n}\n\
                 export fn f(): i32 {\n  return ok();\n}\n",
            ),
            ("lib.peras", LIB),
        ],
        "main.peras",
        &[&import("clash", "ok")],
    );
}

#[test]
fn a_managed_module_is_not_imported_by_an_owned_one() {
    assert_refused(
        "managed",
        &[
            (
                "main.peras",
                "import { f } from \"./page.apeiron\";\nexport fn g(): i32 {\n  return 1;\n}\n",
            ),
            ("page.apeiron", "export fn f(): number {\n  return 1;\n}\n"),
        ],
        "main.peras",
        &["Text(\"managed\")"],
    );
}

#[test]
fn cycles_are_refused_with_their_path() {
    assert_refused(
        "cycle2",
        &[
            (
                "a.peras",
                "import { b } from \"./b.peras\";\nexport fn a(): i32 {\n  return b();\n}\n",
            ),
            (
                "b.peras",
                "import { a } from \"./a.peras\";\nexport fn b(): i32 {\n  return 1;\n}\n",
            ),
        ],
        "b.peras",
        &["E0250", "a.peras → b.peras → a.peras"],
    );
    assert_refused(
        "cycle3",
        &[
            (
                "a.peras",
                "import { b } from \"./lib/b.peras\";\nexport fn a(): i32 {\n  return b();\n}\n",
            ),
            (
                "lib/b.peras",
                "import { c } from \"./c.peras\";\nexport fn b(): i32 {\n  return c();\n}\n",
            ),
            (
                "lib/c.peras",
                "import { b } from \"./b.peras\";\nexport fn c(): i32 {\n  return 1;\n}\n",
            ),
        ],
        "c.peras",
        &["E0250", "lib/b.peras → lib/c.peras → lib/b.peras"],
    );
}

/// Three files: `size.peras`, imported by `area.peras` and by `main.peras`,
/// which imports `area.peras` too: a diamond. Each has a private `helper`.
const SIZE: &str = r"
export struct Item {
  name: String;
  tags: Array<String>;
  weight: i32;
}

export enum Kind {
  Light,
  Heavy(i32),
}

fn helper(x: i32): i32 {
  return x * 2;
}

export fn make(n: i32): Item {
  let tags: Array<String> = [];
  for (let i = 0; i < n % 4; i++) {
    tags.push(`t${i}`);
  }
  return Item(`item${n}`, tags, helper(n));
}

export fn kind(item: Item): Kind {
  if (item.weight > 10) {
    return Kind.Heavy(item.weight);
  }
  return Kind.Light;
}
";

const AREA: &str = r#"
import { Item, Kind, kind } from "./size.peras";

fn helper(x: i32): i32 {
  return x + 1;
}

export fn renamed(item: sink Item): Item {
  let out = item;
  out.name += "!";
  out.tags.push("r");
  return out;
}

export fn score(item: sink Item): i32 {
  const k = match (kind(item)) {
    Kind.Light => 0,
    Kind.Heavy(w) => w,
  };
  return helper(k + item.name.length + item.tags.length);
}
"#;

const MAIN: &str = r#"
import { Item, make } from "./lib/size.peras";
import { renamed, score } from "./lib/area.peras";

fn helper(x: i32): i32 {
  return x - 3;
}

export fn run(n: i32): i32 {
  const a = make(n);
  const b = renamed(a);
  return helper(score(b));
}
"#;

/// The same program in one file, its helpers renamed apart.
const ONE: &str = r#"
struct Item {
  name: String;
  tags: Array<String>;
  weight: i32;
}

enum Kind {
  Light,
  Heavy(i32),
}

fn helper1(x: i32): i32 {
  return x * 2;
}

fn make(n: i32): Item {
  let tags: Array<String> = [];
  for (let i = 0; i < n % 4; i++) {
    tags.push(`t${i}`);
  }
  return Item(`item${n}`, tags, helper1(n));
}

fn kind(item: Item): Kind {
  if (item.weight > 10) {
    return Kind.Heavy(item.weight);
  }
  return Kind.Light;
}

fn helper2(x: i32): i32 {
  return x + 1;
}

fn renamed(item: sink Item): Item {
  let out = item;
  out.name += "!";
  out.tags.push("r");
  return out;
}

fn score(item: sink Item): i32 {
  const k = match (kind(item)) {
    Kind.Light => 0,
    Kind.Heavy(w) => w,
  };
  return helper2(k + item.name.length + item.tags.length);
}

fn helper3(x: i32): i32 {
  return x - 3;
}

export fn run(n: i32): i32 {
  const a = make(n);
  const b = renamed(a);
  return helper3(score(b));
}
"#;

fn exported(module: &perasc_ir::Module, name: &str) -> FnId {
    let at = module
        .functions
        .iter()
        .position(|f| f.exported && f.name == name)
        .unwrap_or_else(|| unreachable!("no export `{name}`"));
    FnId(u32::try_from(at).unwrap_or(u32::MAX))
}

fn run(module: &perasc_ir::Module, n: i32) -> (Value, bool) {
    let id = exported(module, "run");
    match interp::run_with_heap(module, id, &[Value::I32(n)]) {
        Ok((value, report)) => (value, report.live.is_empty()),
        Err(trap) => unreachable!("traps: {trap:?}"),
    }
}

fn wasm(module: &perasc_ir::Module) -> usize {
    let mut module = module.clone();
    perasc_ir::optimize(&mut module);
    perasc_driver::emit_direct_for(
        &module,
        "m.wasm",
        perasc_driver::DirectOptions::default(),
        &Localizer::new(Language::English),
    )
    .wasm
    .len()
}

#[test]
fn three_files_compute_what_one_file_computes() {
    let root = write(
        "diamond",
        &[
            ("main.peras", MAIN),
            ("lib/size.peras", SIZE),
            ("lib/area.peras", AREA),
        ],
    );
    let (split, inputs) = compile(&root).unwrap_or_else(|e| unreachable!("{e:?}"));
    // The diamond: `size.peras` once, before what imports it, the root last.
    let names: Vec<String> = inputs
        .iter()
        .filter_map(|p| p.file_name().map(|f| f.to_string_lossy().into_owned()))
        .collect();
    assert_eq!(names, ["size.peras", "area.peras", "main.peras"]);
    // Only the root's exports are JavaScript's.
    let exports: Vec<&str> = split
        .functions
        .iter()
        .filter(|f| f.exported)
        .map(|f| f.name.as_str())
        .collect();
    assert_eq!(exports, ["run"]);
    let one = perasc_driver::compile_ir_with(ONE, true).unwrap_or_else(|e| unreachable!("{e:?}"));
    for n in [-5, 0, 1, 3, 4, 7, 20, 1000] {
        let (a, clean_a) = run(&split, n);
        let (b, clean_b) = run(&one, n);
        assert_eq!(a, b, "run({n})");
        assert!(clean_a && clean_b, "run({n}) leaves blocks alive");
    }
    let (s, o) = (wasm(&split), wasm(&one));
    let ratio =
        f64::from(u32::try_from(s).unwrap_or(u32::MAX)) / f64::from(u32::try_from(o).unwrap_or(1));
    assert!(
        (0.99..=1.01).contains(&ratio),
        "three files give {s} bytes, one file {o}: {ratio}"
    );
}

/// A file imported twice under two paths is one: its structure passes from
/// one importer to the other.
#[test]
fn a_type_reached_by_two_paths_is_one_type() {
    let root = write(
        "two-paths",
        &[
            (
                "main.peras",
                "import { Item, make } from \"./lib/size.peras\";\nimport { score } from \"./lib/area.peras\";\n\
                 export fn run(n: i32): i32 {\n  return score(make(n));\n}\n",
            ),
            ("lib/size.peras", SIZE),
            ("lib/area.peras", AREA),
        ],
    );
    let (module, _) = compile(&root).unwrap_or_else(|e| unreachable!("{e:?}"));
    assert_eq!(run(&module, 7).0, Value::I32(23));
}

/// A managed module imports an owned one that imports others: the owned one
/// is checked with the files it imports, and its exports cross.
#[test]
fn a_managed_module_imports_an_owned_one_that_imports_others() {
    let page = "import { run } from \"./main.peras\";\n\
                export fn shown(n: i32): i32 {\n  return run(n);\n}\n";
    let root = write(
        "managed-root",
        &[
            ("page.apeiron", page),
            ("main.peras", MAIN),
            ("lib/size.peras", SIZE),
            ("lib/area.peras", AREA),
        ],
    );
    let checked = perasc_driver::check_file(&root, page);
    assert!(checked.diagnostics.is_empty(), "{:?}", checked.diagnostics);
}

/// Decision 0059, step (a): a structure's and an enumeration's methods.
const SHAPES: &str = r"export struct Rect {
  w: i32;
  h: i32;
}

impl Rect {
  fn square(n: i32): Rect {
    return Rect(n, n);
  }

  fn area(self): i32 {
    return self.w * self.h;
  }

  fn stretch(inout self, by: i32) {
    self.w = self.w * by;
  }
}

export enum Turn {
  Left,
  Right,
}

impl Turn {
  fn flip(self): Turn {
    match (self) {
      Turn.Left => {
        return Turn.Right;
      }
      Turn.Right => {
        return Turn.Left;
      }
    }
  }
}
";

const SHAPES_USE: &str = r#"import { Rect, Turn } from "./shapes.peras";

export fn make(n: i32): Rect {
  return Rect.square(n % 9 + 1);
}

export fn turned(n: i32): Turn {
  if (n % 2 == 0) {
    return Turn.Left.flip();
  }
  return Turn.Left;
}
"#;

const SHAPES_MAIN: &str = r#"import { make, turned } from "./lib/use.peras";

export fn run(n: i32): i32 {
  let r = make(n);
  r.stretch(3);
  let k = 0;
  match (turned(n).flip()) {
    Turn.Right => {
      k = 1000;
    }
    Turn.Left => {
      k = 0;
    }
  }
  return r.area() + k;
}
"#;

/// Decision 0059, step (a): the methods of a structure and of an enumeration
/// cross with their type, to a file that imports it and to one that only
/// takes it in through another file's function, and give what one file
/// gives.
#[test]
fn methods_cross_with_their_type() {
    let root = write(
        "methods",
        &[
            ("main.peras", SHAPES_MAIN),
            ("lib/use.peras", SHAPES_USE),
            ("lib/shapes.peras", SHAPES),
        ],
    );
    let (split, _) = compile(&root).unwrap_or_else(|e| unreachable!("{e:?}"));
    let one = format!(
        "{SHAPES}\n{}\n{}",
        SHAPES_USE.replace("import { Rect, Turn } from \"./shapes.peras\";", ""),
        SHAPES_MAIN.replace("import { make, turned } from \"./lib/use.peras\";", "")
    );
    let one = perasc_driver::compile_ir_with(&one, true).unwrap_or_else(|e| unreachable!("{e:?}"));
    for n in [-5, 0, 1, 2, 3, 8, 20, 1001] {
        let (a, clean_a) = run(&split, n);
        let (b, clean_b) = run(&one, n);
        assert_eq!(a, b, "run({n})");
        assert!(clean_a && clean_b, "run({n}) leaves blocks alive");
    }
}

/// Decision 0059, step (a): a managed module takes no methods in with an
/// owned module's type, its methods being compiled into the WebAssembly.
#[test]
fn a_managed_module_takes_no_methods() {
    let root = write(
        "methods-managed",
        &[
            (
                "main.apeiron",
                "import { Rect } from \"./shapes.peras\";\n\nexport fn run(r: Rect): i32 {\n  return r.area();\n}\n",
            ),
            ("shapes.peras", SHAPES),
        ],
    );
    let source = std::fs::read_to_string(&root).unwrap_or_default();
    let refused = perasc_driver::build_managed(
        &root,
        &source,
        true,
        false,
        &Localizer::new(Language::English),
    );
    let Err(ToolError::Diagnostics(checked)) = refused else {
        unreachable!("a managed module called an owned module's method");
    };
    assert!(
        checked
            .diagnostics
            .iter()
            .any(|d| d.code.to_string() == "E0215"),
        "{:?}",
        checked.diagnostics
    );
}

/// Decision 0059, step (b), b1: a generic structure and its methods.
const STACK: &str = r"export struct Stack<T> {
  items: Array<T>;
}

impl<T> Stack<T> {
  fn empty(): Stack<T> {
    let items: Array<T> = [];
    return Stack(items);
  }

  fn push(inout self, x: sink T) {
    self.items.push(x);
  }

  fn last(inout self, d: sink T): T {
    return self.items.pop().unwrapOr(d);
  }

  fn size(self): i32 {
    return self.items.length;
  }
}
";

const STACK_MIDDLE: &str = r#"import { Stack } from "./stack.peras";

export fn started(n: i32): Stack<i32> {
  let s: Stack<i32> = Stack.empty();
  s.push(n);
  return s;
}
"#;

const STACK_MAIN: &str = r#"import { Stack } from "./lib/stack.peras";
import { started } from "./lib/middle.peras";

export fn run(n: i32): i32 {
  let s = started(n);
  s.push(n + 1);
  let t: Stack<String> = Stack.empty();
  t.push("ab");
  t.push("cde");
  const top = t.last("z");
  let f: Stack<f64> = Stack.empty();
  f.push(1.5);
  const size = s.size();
  const last = s.last(0);
  return size * 1000 + last * 10 + top.length + f.size() * 100000;
}
"#;

/// Decision 0059, step (b), b1: a generic structure's instances made for
/// another file, with numbers and strings, directly and through a middle
/// file's function, give one file's results with no block left alive.
#[test]
fn generic_structures_cross_for_types_written_alike() {
    let root = write(
        "generics",
        &[
            ("main.peras", STACK_MAIN),
            ("lib/middle.peras", STACK_MIDDLE),
            ("lib/stack.peras", STACK),
        ],
    );
    let (split, _) = compile(&root).unwrap_or_else(|e| unreachable!("{e:?}"));
    let one = format!(
        "{STACK}\n{}\n{}",
        STACK_MIDDLE.replace("import { Stack } from \"./stack.peras\";", ""),
        STACK_MAIN
            .replace("import { Stack } from \"./lib/stack.peras\";", "")
            .replace("import { started } from \"./lib/middle.peras\";", "")
    );
    let one = perasc_driver::compile_ir_with(&one, true).unwrap_or_else(|e| unreachable!("{e:?}"));
    for n in [-5, 0, 1, 2, 9, 40] {
        let (a, clean_a) = run(&split, n);
        let (b, clean_b) = run(&one, n);
        assert_eq!(a, b, "run({n})");
        assert!(clean_a && clean_b, "run({n}) leaves blocks alive");
    }
}

const LOCAL_MAIN: &str = r#"import { Stack } from "./lib/stack.peras";

struct Point {
  x: i32;
  name: String;
  tags: Array<i32>;
}

enum Mark {
  None,
  At(Point),
}

export fn run(n: i32): i32 {
  let s: Stack<Point> = Stack.empty();
  s.push(Point(n, "ab", [n, 2]));
  s.push(Point(n + 1, "cde", [3]));
  const top = s.last(Point(0, "", []));
  let m: Stack<Mark> = Stack.empty();
  m.push(Mark.At(Point(7, "x", [])));
  m.push(Mark.None);
  const first = m.last(Mark.None);
  const second = m.last(Mark.None);
  const a = match (second) {
    Mark.At(p) => p.x,
    Mark.None => -1,
  };
  const b = match (first) {
    Mark.At(p) => p.x * 1000,
    Mark.None => 1,
  };
  const total = a + b;
  return top.x * 100 + top.name.length * 10 + top.tags.length + s.size() * 100000 + total * 1000000;
}
"#;

/// Decision 0059, step (b), b2: a generic structure's instances made for a
/// structure and an enumeration of the importing file, with a string and an
/// array in their fields and one in the other, give one file's results with
/// no block left alive.
#[test]
fn generic_structures_cross_for_types_of_the_importing_file() {
    let root = write(
        "generics-local",
        &[("main.peras", LOCAL_MAIN), ("lib/stack.peras", STACK)],
    );
    let (split, _) = compile(&root).unwrap_or_else(|e| unreachable!("{e:?}"));
    let one = format!(
        "{STACK}\n{}",
        LOCAL_MAIN.replace("import { Stack } from \"./lib/stack.peras\";", "")
    );
    let one = perasc_driver::compile_ir_with(&one, true).unwrap_or_else(|e| unreachable!("{e:?}"));
    for n in [-5, 0, 1, 2, 9, 40] {
        let (a, clean_a) = run(&split, n);
        let (b, clean_b) = run(&one, n);
        assert_eq!(a, b, "run({n})");
        assert!(clean_a && clean_b, "run({n}) leaves blocks alive");
    }
}

/// Finding F120: what `perasc build` refuses with `E0900`, `perasc check`
/// and an editor report too, at the same place, rather than say the file is
/// valid; JSON read into a `u64` in an owned module, which decision 0067's
/// j1w leaves to E0900.
#[test]
fn check_reports_what_build_refuses() {
    let main = "export struct Stop {\n  name: String;\n  x: i32;\n  big: u64;\n}\n\n\
                export fn count(text: String): i32 {\n  match (Stop.fromJson(text)) {\n    Ok(s) => {\n      return s.x;\n    }\n    Err(e) => {\n      return -1;\n    }\n  }\n}\n";
    let root = write("check-refused", &[("main.peras", main)]);
    let refused = match compile(&root) {
        Err(ToolError::Diagnostics(checked)) => checked.diagnostics,
        other => unreachable!("build refuses it: {:?}", other.map(|_| ())),
    };
    assert!(
        refused.iter().all(|d| d.code.to_string() == "E0900"),
        "{refused:?}"
    );
    let checked = perasc_driver::check_file(&root, main);
    let spans = |ds: &[perasc_diag::Diagnostic]| -> Vec<(String, u32)> {
        ds.iter()
            .map(|d| {
                (
                    d.code.to_string(),
                    d.labels.first().map_or(0, |l| l.span.start),
                )
            })
            .collect()
    };
    assert_eq!(spans(&checked.diagnostics), spans(&refused));
}

/// Finding F333: `perasc check` reports what the default `perasc build`
/// refuses, overflow checked, on every parallel program of `bench/`, where
/// a refusal that only the overflow checks caused was not reported.
#[test]
fn check_lowers_as_the_default_build() {
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../bench/parallel");
    let mut files: Vec<PathBuf> = fs::read_dir(&dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|e| e == "peras"))
        .collect();
    files.sort();
    assert!(files.len() >= 5, "{files:?}");
    let localizer = Localizer::new(Language::English);
    for path in files {
        let text = fs::read_to_string(&path).unwrap_or_default();
        let built = perasc_driver::build_direct_file(
            &path,
            &text,
            "out.wasm",
            perasc_driver::DirectOptions::default(),
            &localizer,
        );
        let refused: Vec<String> = match built {
            Ok(_) => Vec::new(),
            Err(ToolError::Diagnostics(checked) | ToolError::InFile { checked, .. }) => checked
                .diagnostics
                .iter()
                .map(|d| d.code.to_string())
                .collect(),
            Err(other) => unreachable!("{}: {other:?}", path.display()),
        };
        let checked: Vec<String> = perasc_driver::check_file(&path, &text)
            .diagnostics
            .iter()
            .map(|d| d.code.to_string())
            .collect();
        assert_eq!(checked, refused, "{}", path.display());
    }
}

// Packages (decision 0073): a bare name is a package found in a
// `node_modules` folder above the importing file, from what its
// `package.json` lists under `"peras"`; a package not there, or a file it
// does not list, is refused with what installs it.
const GEOMETRY: &str = "export struct Vec2 {\n  x: f64;\n  y: f64;\n}\n\
                        export fn dot(a: Vec2, b: Vec2): f64 {\n  return a.x * b.x + a.y * b.y;\n}\n";
const GEOMETRY_JSON: &str = "{\n  \"name\": \"geometry\",\n  \"version\": \"1.0.0\",\n  \
                             \"peras\": { \".\": \"./src/index.peras\", \"./half.peras\": \"./src/half.peras\" }\n}\n";
const HALF: &str = "export fn half(x: f64): f64 {\n  return x / 2.0;\n}\n";

/// The workspace's `framebuffer-peras` (decision 0047's f3 as a package),
/// installed and imported by its name; its drawing functions are `@frame`,
/// and a `@frame` function of the program may call them (decision 0081).
#[test]
fn the_framebuffer_package_is_imported_by_its_name() {
    let root = write(
        "framebuffer-package",
        &[
            (
                "src/main.peras",
                "import { Framebuffer, Rgba8 } from \"framebuffer-peras\";\n\
                 @frame\nfn draw(fb: inout Framebuffer): void {\n  fb.clear(Rgba8.of(1.0, 2.0, 3.0, 4.0));\n  \
                 fb.setPixel(1, 0, Rgba8.of(9.0, 8.0, 7.0, 6.0));\n}\n\
                 export fn f(): i32 {\n  let fb = Framebuffer.new(2, 1);\n  draw(&fb);\n  \
                 return fb.byteAt(0).toI32() * 1000 + fb.byteAt(4).toI32();\n}\n",
            ),
            (
                "node_modules/framebuffer-peras/package.json",
                include_str!("../../../packages/framebuffer-peras/package.json"),
            ),
            (
                "node_modules/framebuffer-peras/src/index.peras",
                include_str!("../../../packages/framebuffer-peras/src/index.peras"),
            ),
        ],
    );
    let (module, _) = compile(&root).unwrap_or_else(|e| unreachable!("{e:?}"));
    let got = interp::run(&module, exported(&module, "f"), &[]);
    assert!(matches!(got, Ok(Value::I32(1009))), "{got:?}");
}

#[test]
fn a_package_is_found_in_node_modules_above_the_file() {
    let root = write(
        "package",
        &[
            (
                "src/main.peras",
                "import { Vec2, dot } from \"geometry\";\nimport { half } from \"geometry/half.peras\";\n\
                 export fn f(): f64 {\n  return half(dot(Vec2(1.0, 2.0), Vec2(3.0, 4.0)));\n}\n",
            ),
            ("node_modules/geometry/package.json", GEOMETRY_JSON),
            ("node_modules/geometry/src/index.peras", GEOMETRY),
            ("node_modules/geometry/src/half.peras", HALF),
        ],
    );
    let (module, files) = compile(&root).unwrap_or_else(|e| unreachable!("{e:?}"));
    assert_eq!(files.len(), 3, "{files:?}");
    let got = interp::run(&module, exported(&module, "f"), &[]);
    assert!(
        matches!(got, Ok(Value::F64(v)) if (v - 5.5).abs() < 1e-12),
        "{got:?}"
    );
}

#[test]
fn a_package_not_installed_or_a_file_not_listed_is_refused() {
    assert_refused(
        "no-package",
        &[(
            "main.peras",
            "import { dot } from \"geometry\";\nexport fn f(): i32 {\n  return 1;\n}\n",
        )],
        "main.peras",
        &["E0244", &import("package", "geometry")],
    );
    assert_refused(
        "not-listed",
        &[
            (
                "main.peras",
                "import { dot } from \"geometry/src/index.peras\";\nexport fn f(): i32 {\n  return 1;\n}\n",
            ),
            ("node_modules/geometry/package.json", GEOMETRY_JSON),
            ("node_modules/geometry/src/index.peras", GEOMETRY),
        ],
        "main.peras",
        &["E0244", &import("exposed", "geometry/src/index.peras")],
    );
}

/// Finding F390: a type received through a file that only imported it keeps
/// its methods, imported from the file that declares it, and is one type with
/// the same imported by its name, in either order and through two files.
#[test]
fn a_type_received_through_another_file_keeps_its_methods() {
    let shape = "export struct Shape { n: i32; }\nimpl Shape { fn twice(self): i32 { return self.n * 2; } }\n";
    let mid = "import { Shape } from \"./shape.apeiron\";\nexport fn mid(n: i32): Option<Shape> { return Some(Shape(n)); }\n";
    let far = "import { mid } from \"./mid.apeiron\";\nimport { Shape } from \"./shape.apeiron\";\n\
               export fn far(n: i32): Option<Shape> { return mid(n + 1); }\n";
    let english = Localizer::new(Language::English);
    let both = "import { Shape } from \"./lib/shape.apeiron\";\n";
    for (tag, first, second, name, imports) in [
        (
            "mid",
            "",
            "",
            "mid",
            "mid.js\";\nimport { Shape$twice } from \"./lib/shape.js\";",
        ),
        (
            "far",
            "",
            "",
            "far",
            "far.js\";\nimport { Shape$twice } from \"./lib/shape.js\";",
        ),
        (
            "before",
            both,
            "",
            "mid",
            "import { Shape$twice } from \"./lib/shape.js\";\nimport { mid }",
        ),
        (
            "after",
            "",
            both,
            "mid",
            "mid.js\";\nimport { Shape$twice } from \"./lib/shape.js\";",
        ),
    ] {
        let main = format!(
            "{first}import {{ {name} }} from \"./lib/{name}.apeiron\";\n{second}\
             export fn main(): i32 {{ const s = {name}(3); if (s.isNone()) {{ return 0; }} return s.twice(); }}\n"
        );
        let root = write(
            &format!("managed-through-{tag}"),
            &[
                ("main.apeiron", &main),
                ("lib/shape.apeiron", shape),
                ("lib/mid.apeiron", mid),
                ("lib/far.apeiron", far),
            ],
        );
        let js = perasc_driver::build_managed(&root, &main, true, false, &english)
            .unwrap_or_else(|e| unreachable!("{tag}: {e:?}"))
            .js;
        assert!(js.contains(imports), "{tag}: {js}");
        assert_eq!(js.matches("import {").count(), 2, "{tag}: {js}");
    }
}

/// Decision 0080's m1, prototyped: a managed module imports another's
/// function, structure, enumeration and a structure's method; it names
/// `./geo.js`, and the module imported exports the method it reaches.
#[test]
fn a_managed_module_imports_another() {
    let geo = "export struct Point {\n  x: number;\n  y: number;\n}\n\nimpl Point {\n  fn len2(self): number {\n    return self.x * self.x + self.y * self.y;\n  }\n}\n\nexport enum Shape {\n  Dot,\n  Circle(number),\n}\n\nexport fn moved(p: Point, by: number): Point {\n  return Point(p.x + by, p.y);\n}\n";
    let main = "import { Point, Shape, moved } from \"./geo.apeiron\";\n\nexport fn main(): number {\n  const p = moved(Point(2, 4), 1);\n  return p.len2();\n}\n";
    let root = write(
        "managed-imports",
        &[("main.apeiron", main), ("geo.apeiron", geo)],
    );
    let english = Localizer::new(Language::English);
    let built = perasc_driver::build_managed(&root, main, true, false, &english)
        .unwrap_or_else(|e| unreachable!("{e:?}"));
    assert!(
        built
            .js
            .contains("import { moved, Point$len2 } from \"./geo.js\";"),
        "{}",
        built.js
    );
    assert!(built.js.contains("Point$len2(p)"), "{}", built.js);
    assert_eq!(built.managed_imports.len(), 1);
    let geo_built = perasc_driver::build_managed(
        &root.with_file_name("geo.apeiron"),
        geo,
        true,
        false,
        &english,
    )
    .unwrap_or_else(|e| unreachable!("{e:?}"));
    assert!(
        geo_built.js.contains("export function Point$len2(self)"),
        "{}",
        geo_built.js
    );
    // A cycle of imports is refused, as between owned modules.
    let a = "import { b } from \"./b.apeiron\";\n\nexport fn a(): number {\n  return b();\n}\n";
    let b = "import { a } from \"./a.apeiron\";\n\nexport fn b(): number {\n  return a();\n}\n";
    let root = write("managed-cycle", &[("a.apeiron", a), ("b.apeiron", b)]);
    assert!(perasc_driver::build_managed(&root, a, true, false, &english).is_err());
}

/// `perasc check`, and an editor with it, names the cycle in each of its
/// files, where the import is, in both modes. It said that the file imported
/// did not check, and of that one that the first did not (finding F454).
#[test]
fn a_check_names_the_cycle_from_each_of_its_files() {
    let program = |other: &str, own: &str, ext: &str| {
        format!(
            "import {{ {other} }} from \"./{other}.{ext}\";\n\n\
             export fn {own}(n: i32): i32 {{\n  return {other}(n);\n}}\n"
        )
    };
    for ext in ["peras", "apeiron"] {
        // a → b → c → a, and d, which only imports the cycle.
        let texts: Vec<(String, String)> = [("a", "b"), ("b", "c"), ("c", "a"), ("d", "a")]
            .iter()
            .map(|(own, other)| (format!("{own}.{ext}"), program(other, own, ext)))
            .collect();
        let files: Vec<(&str, &str)> = texts
            .iter()
            .map(|(name, text)| (name.as_str(), text.as_str()))
            .collect();
        let root = write(&format!("check-cycle-{ext}"), &files);
        let said = |name: &str, text: &str| -> Vec<String> {
            let path = root.with_file_name(format!("{name}.{ext}"));
            perasc_driver::check_file(&path, text)
                .diagnostics
                .iter()
                .map(|d| format!("{} {:?}", d.code, d.message))
                .collect()
        };
        for (i, way) in ["a → b → c → a", "b → c → a → b", "c → a → b → c"]
            .iter()
            .enumerate()
        {
            let (name, text) = &texts[i];
            let found = said(&name[..1], text);
            let way = way
                .split(" → ")
                .map(|file| format!("{file}.{ext}"))
                .collect::<Vec<_>>()
                .join(" → ");
            assert_eq!(found.len(), 1, "{name}: {found:?}");
            assert!(
                found[0].starts_with("E0250") && found[0].contains(&way),
                "{name}: {found:?}"
            );
        }
        // Out of the cycle: the file it imports has errors, and is named.
        let found = said("d", &texts[3].1);
        assert!(
            found.len() == 1 && found[0].starts_with("E0244"),
            "{found:?}"
        );
    }
}

/// Node, from `PATH` or the folders it is installed in here.
fn node() -> Option<PathBuf> {
    std::env::var_os("PATH")
        .map(|p| std::env::split_paths(&p).collect::<Vec<_>>())
        .unwrap_or_default()
        .into_iter()
        .chain(
            std::fs::read_dir("/opt")
                .into_iter()
                .flatten()
                .flatten()
                .map(|e| e.path().join("bin")),
        )
        .map(|dir| dir.join("node"))
        .find(|path| path.is_file())
}

/// Decision 0080, P3: the seams of decision 0077 across files. A structure
/// kept by a module that never changes it, then changed by the module that
/// gave it, stays as it was given, as in one file (`one.apeiron`, a0),
/// exported (`S`) or not (`T`); built without the copies at the seam, the
/// program gives `4 4 4 4`. What the imported module changes, the importer
/// holding it too (finding F424), stays as it was given: `2 1 1 50`, where
/// `2 2 50 50` came before.
#[test]
fn a_value_kept_across_files_is_not_changed_by_the_other() {
    let Some(node) = node() else {
        return;
    };
    let fixtures = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/seams");
    let english = Localizer::new(Language::English);
    let out = folder("seams-out");
    for file in ["main", "store", "bump", "one"] {
        let path = fixtures.join(format!("{file}.apeiron"));
        let source = std::fs::read_to_string(&path).unwrap_or_else(|e| unreachable!("{e}"));
        let built = perasc_driver::build_managed(&path, &source, true, false, &english)
            .unwrap_or_else(|e| unreachable!("{file}: {e:?}"));
        std::fs::write(out.join(format!("{file}.js")), built.js)
            .unwrap_or_else(|e| unreachable!("{e}"));
    }
    let run = |file: &str| {
        let script = format!(
            "import({:?}).then((m) => console.log(m.seams(), m.changes()))",
            out.join(file).display().to_string()
        );
        let output = std::process::Command::new(&node)
            .args(["--input-type=module", "-e", &script])
            .output()
            .unwrap_or_else(|e| unreachable!("{e}"));
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        String::from_utf8_lossy(&output.stdout).trim().to_owned()
    };
    assert_eq!(run("one.js"), "1 2 3 4 1 11 1 9 1 2 2 1 1 50");
    assert_eq!(run("main.js"), run("one.js"));
}
