//! JavaScript code generation for managed Peras modules (`.apeiron`).
//!
//! A managed module compiles to one ES module, from its syntax tree and the
//! checker's analysis ([decision 0008]). Its values are JavaScript's, in the
//! shapes the loader of owned modules already gives: a structure is an
//! object, an enumeration `{ kind, values }`, an option a value or
//! `undefined`, a tuple an array. Numbers keep the meaning they have in an
//! owned module: an `i32` wraps, an `i64` is a `BigInt`, an `f32` is rounded
//! after each operation, and a division by zero throws.
//!
//! Generic functions are compiled once per instance, as for WebAssembly, so
//! that `a + b` wraps or not by the type it is given.
//!
//! [decision 0008]: ../../../docs/en/decisions/0008-managed-mode.md

use std::collections::{BTreeSet, HashMap};
use std::fmt::Write as _;

use perasc_check::ty::{FloatTy, FnId, IntTy, Ty};
use perasc_check::{Analysis, NameKind};
use perasc_diag::{Diagnostic, Fix, Label, Message, Span, codes};
use perasc_syntax::ast::{Ast, Block, FnDecl, ItemKind};
use perasc_syntax::javascript::{exported, safe};

mod bounds;
mod browser;
mod dts;
mod expr;
mod foreign;
mod indexed;
mod methods;
mod queues;
mod runtime;
mod share;
mod shared;
mod stmt;
mod vectors;
mod views;

pub use dts::declarations;

/// How the module is written.
#[derive(Debug, Clone)]
pub struct Options {
    /// Imports of `./x.peras` name `./x.js`, the loader `perasc build` writes
    /// next to it. Off for Vite, whose plugin compiles `.peras` imports itself.
    pub peras_imports_as_js: bool,
    /// The text of the `RangeError` an index out of bounds throws, with
    /// `{index}` and `{length}` in it: the one owned modules throw, in the
    /// language of the build.
    pub bounds: String,
    /// The text of the `RangeError` an integer overflow throws in debug, in
    /// the language of the build.
    pub overflow: String,
    /// The text of the error a value JavaScript gives throws in debug when
    /// its type cannot hold it, with `{name}`, `{value}` and `{type}` in it.
    pub misfit: String,
    /// In debug, the leak detector: each resource collected without being
    /// released is reported, with the file and line that made it.
    pub debug: Option<Debug>,
}

/// Where the module comes from, for the messages of the leak detector.
#[derive(Debug, Clone)]
pub struct Debug {
    /// The file, as messages name it.
    pub file: String,
    /// Where each line of the source starts.
    pub lines: Vec<u32>,
}

impl Debug {
    /// The detector's view of `source`, read from `file`.
    #[must_use]
    pub fn new(file: &str, source: &str) -> Self {
        let mut lines = vec![0];
        for (i, b) in source.bytes().enumerate() {
            if b == b'\n' {
                lines.push(u32::try_from(i + 1).unwrap_or(u32::MAX));
            }
        }
        Self {
            file: file.to_owned(),
            lines,
        }
    }
}

impl Options {
    /// `file:line` for a span, or nothing without the detector.
    #[must_use]
    pub fn locate(&self, span: Span) -> String {
        self.debug.as_ref().map_or_else(String::new, |d| {
            let line = d.lines.partition_point(|&start| start <= span.start);
            format!("{}:{line}", d.file)
        })
    }
}

impl Default for Options {
    fn default() -> Self {
        Self {
            peras_imports_as_js: false,
            bounds: "index {index} is out of bounds: the length is {length}".to_owned(),
            overflow: "an integer overflowed: its type cannot hold the result".to_owned(),
            misfit: "`{name}` is {value}, which `{type}` cannot hold".to_owned(),
            debug: None,
        }
    }
}

/// For the loader of an owned module in a debug build: `$given`, which holds
/// what JavaScript gives an exported function to the types declared, and
/// `$shapes`, those of each one's parameters (decision 0093); `misfit` as in
/// [`Options`].
#[must_use]
pub fn given(ast: &Ast, analysis: &Analysis, misfit: String) -> String {
    let options = Options {
        misfit,
        ..Options::default()
    };
    let module = Module::new(ast, analysis, &options);
    let mut out = [
        &runtime::source("$ranges", &options),
        "\n",
        &runtime::source("$given", &options),
        "\nconst $shapes = { ",
    ]
    .concat();
    for export in &analysis.exports {
        out.push_str(&[&export.name, ": ", &module.given_shapes(export), ", "].concat());
    }
    out + "};\n"
}

/// Compiles a checked managed module to JavaScript.
///
/// # Errors
///
/// One `E0900` diagnostic per construct this generator does not support yet,
/// sorted by position.
pub fn generate(
    ast: &Ast,
    analysis: &Analysis,
    options: &Options,
) -> Result<String, Vec<Diagnostic>> {
    let mut module = Module::new(ast, analysis, options);
    module.nested_options();
    let body = module.items();
    let body = module.named_copies() + &body;
    // Asked for by a copy, which is written with no helper at hand.
    if body.contains("$hold(") {
        module.helper("$hold");
    }
    // Before the helpers are written: the wrappers use some.
    let (extern_imports, wrappers) = module.externs_code();
    if !module.diagnostics.is_empty() {
        let mut diagnostics = module.diagnostics;
        perasc_diag::in_order(&mut diagnostics);
        return Err(diagnostics);
    }
    let mut out = String::from("// Generated by perasc from a managed module.\n");
    let mut taken: Vec<&String> = Vec::new();
    // In the order the checker took them in.
    let mut ids: Vec<usize> = analysis.imported_methods.keys().map(|id| id.0).collect();
    ids.sort_unstable();
    let methods: Vec<FnId> = ids.into_iter().map(FnId).collect();
    for item in &ast.items {
        if let ItemKind::Import(decl) = &item.kind {
            // A structure or an enumeration is a type, with nothing to import
            // at run time: both modes give it to JavaScript as a plain object
            // (decision 0021).
            let is_type = |name: &str| {
                analysis.structs.iter().any(|(n, _)| n == name)
                    || analysis.enums.iter().any(|(n, _)| n == name)
            };
            // In a debug build, what a managed module gives another is not
            // looked at: its types already hold it (decision 0093).
            let itself = options.debug.is_some() && decl.from.ends_with(".apeiron");
            let mut names: Vec<String> = decl
                .names
                .iter()
                .map(|n| ast.name(n.symbol))
                .filter(|n| !is_type(n))
                .map(|n| {
                    let (theirs, ours) = (
                        if itself {
                            ["$", n].concat()
                        } else {
                            n.to_owned()
                        },
                        safe(n),
                    );
                    if theirs == ours {
                        ours
                    } else {
                        [&theirs, " as ", &ours].concat()
                    }
                })
                .collect();
            method_names(analysis, &methods, &decl.from, &mut names);
            if names.is_empty() {
                continue;
            }
            import_line(&mut out, options, &names, &decl.from);
            taken.push(&decl.from);
        }
    }
    // The methods of a type another file of these gave, from the file that
    // declares it, which this one does not name (finding F390).
    for id in &methods {
        if let Some((from, ..)) = analysis.imported_methods.get(id)
            && from.ends_with(".apeiron")
            && !taken.contains(&from)
        {
            let mut names = Vec::new();
            method_names(analysis, &methods, from, &mut names);
            import_line(&mut out, options, &names, from);
            taken.push(from);
        }
    }
    out.push_str(&extern_imports);
    let named = module.named_shapes();
    for helper in runtime::closure(&module.helpers) {
        let mut source = runtime::source(helper, options);
        if !named.is_empty() {
            for (start, more) in runtime::NAMED {
                source = source.replace(start, &[start, more].concat());
            }
        }
        if module.maps.get() {
            source = source.replace(runtime::MAPPED.0, runtime::MAPPED.1);
        }
        if module.keyed.get() {
            for (texts, any) in runtime::KEYED {
                source = source.replace(texts, any);
            }
        }
        if !source.is_empty() {
            out.push_str(&source);
            out.push('\n');
        }
    }
    out.push_str(&named);
    out.push_str(&wrappers);
    out.push_str(&body);
    Ok(out)
}

/// Adds the methods taken in from the managed module `from`, by the names it
/// exports them under (decision 0080).
fn method_names(analysis: &Analysis, methods: &[FnId], from: &str, names: &mut Vec<String>) {
    for id in methods {
        if let Some((file, of, name)) = analysis.imported_methods.get(id)
            && file == from
        {
            names.push(format!("{of}${name}"));
        }
    }
}

/// `import { … } from "./x.js";`, or from the source, for a bundler.
fn import_line(out: &mut String, options: &Options, names: &[String], from: &str) {
    let placed = perasc_check::placed(from);
    let built = placed
        .strip_suffix(".peras")
        .or_else(|| placed.strip_suffix(".apeiron"))
        .filter(|_| options.peras_imports_as_js)
        .map(|stem| format!("{stem}.js"));
    let _ = writeln!(
        out,
        "import {{ {} }} from {};",
        names.join(", "),
        expr::string_literal(built.as_deref().unwrap_or(from))
    );
}

/// What the types that hold themselves are written as, each once.
type Named = std::cell::RefCell<Vec<(Ty, String)>>;

/// The whole module being generated.
struct Module<'a> {
    ast: &'a Ast,
    analysis: &'a Analysis,
    options: &'a Options,
    /// The runtime helpers the code calls.
    helpers: BTreeSet<&'static str>,
    diagnostics: Vec<Diagnostic>,
    /// The JavaScript name of each function that is not generic, by its id.
    fns: HashMap<usize, String>,
    /// The JavaScript name of each instance of a generic function.
    instances: HashMap<(usize, Vec<Ty>), String>,
    /// The binding each declared name has, by its span.
    declared: HashMap<(u32, u32), usize>,
    /// The names given at the module's level.
    top: HashMap<usize, String>,
    /// The function being generated.
    current: Function,
    /// The types that hold themselves, and what each looks like.
    shapes: Named,
    /// Whether a shape written holds a map, and one whose keys are not texts
    /// (finding F467).
    maps: std::cell::Cell<bool>,
    keyed: std::cell::Cell<bool>,
    /// The same, and how each is copied.
    copies: Named,
    /// The locals split into lanes (decision 0078), by binding.
    vector_locals: std::collections::HashSet<usize>,
    /// The calls of `toUtf8` whose bytes are only read (decision 0087).
    views: std::collections::HashSet<perasc_syntax::ast::ExprId>,
}

/// What generating one function needs.
#[derive(Default)]
struct Function {
    /// Its type arguments, when it is an instance of a generic one.
    args: Vec<Ty>,
    /// The JavaScript name of each local binding.
    locals: HashMap<usize, String>,
    /// How many times each name was given, to make the next one unique.
    taken: HashMap<String, u32>,
    /// Temporaries made so far.
    temps: u32,
    /// The statements written so far, at the current depth.
    lines: Vec<String>,
    /// The current depth of blocks, for indentation.
    depth: usize,
    /// Inside an arrow function: `?` cannot return from the function.
    in_lambda: bool,
    /// Generating `wrappingAdd` and the others, which wrap on purpose: no
    /// overflow check.
    wrapping: bool,
    /// The bounds proven by the loops being generated.
    proofs: Vec<bounds::Proof>,
}

impl<'a> Module<'a> {
    fn new(ast: &'a Ast, analysis: &'a Analysis, options: &'a Options) -> Self {
        let declared = analysis
            .bindings
            .iter()
            .enumerate()
            .filter_map(|(i, b)| b.span.map(|s| ((s.start, s.end), i)))
            .collect();
        Self {
            ast,
            analysis,
            options,
            helpers: BTreeSet::new(),
            diagnostics: Vec::new(),
            fns: HashMap::new(),
            instances: HashMap::new(),
            declared,
            top: HashMap::new(),
            current: Function::default(),
            shapes: Named::default(),
            maps: std::cell::Cell::new(false),
            keyed: std::cell::Cell::new(false),
            copies: Named::default(),
            vector_locals: std::collections::HashSet::new(),
            views: std::collections::HashSet::new(),
        }
    }

    /// Every function, instance and module variable, in the source's order.
    fn items(&mut self) -> String {
        let decls = self.ast.functions();
        // Names first: a function may call one declared after it.
        let mut taken: HashMap<String, u32> = HashMap::new();
        let mut unique = |base: String| {
            let n = taken.entry(base.clone()).or_insert(0);
            *n += 1;
            if *n == 1 { base } else { format!("{base}${n}") }
        };
        for (index, decl) in decls.iter().enumerate() {
            let name = self.ast.name(decl.name.symbol);
            let base = match decl.impl_of {
                Some(of) => format!("{}${name}", self.ast.name(of.symbol)),
                None => safe(name),
            };
            if !self.analysis.is_generic(FnId(index)) {
                self.fns.insert(index, unique(base));
            }
        }
        for (k, (id, args)) in self.analysis.instances.iter().enumerate() {
            if let Some(decl) = decls.get(id.0) {
                let name = self.ast.name(decl.name.symbol);
                let base = match decl.impl_of {
                    Some(of) => format!("{}${name}", self.ast.name(of.symbol)),
                    None => safe(name),
                };
                self.instances
                    .insert((id.0, args.clone()), unique(format!("{base}${k}")));
            }
        }
        // The methods of a managed module's types, by the name it exports
        // them under (decision 0080).
        for (id, (from, of, name)) in &self.analysis.imported_methods {
            if from.ends_with(".apeiron") {
                self.fns.insert(id.0, format!("{of}${name}"));
            }
        }
        // Imported functions come after the module's own, by the checker.
        for (index, bound) in self.analysis.bindings.iter().enumerate() {
            match bound.kind {
                NameKind::Fn(id) if id.0 >= decls.len() => {
                    self.fns.insert(id.0, safe(&bound.name));
                }
                NameKind::Global => {
                    self.top.insert(index, unique(safe(&bound.name)));
                }
                _ => {}
            }
        }
        // `extern` functions are called through their wrappers.
        self.extern_names();
        let mut out = String::new();
        for item in &self.ast.items {
            match &item.kind {
                ItemKind::Global(local) => {
                    self.current = Function::default();
                    let value = local.init.map(|init| self.expr(init));
                    let name = self.binding_name(local.name.span);
                    let keyword = if local.mutable { "let" } else { "const" };
                    for line in std::mem::take(&mut self.current.lines) {
                        out.push_str(&line);
                        out.push('\n');
                    }
                    match value {
                        Some(value) => {
                            let _ = writeln!(out, "{keyword} {name} = {value};");
                        }
                        None => {
                            let _ = writeln!(out, "let {name};");
                        }
                    }
                }
                ItemKind::Fn(decl) => self.function_and_instances(&decls, decl, &mut out),
                ItemKind::Impl(decl) => {
                    for method in &decl.methods {
                        self.function_and_instances(&decls, method, &mut out);
                    }
                }
                _ => {}
            }
        }
        out
    }

    /// A function, or each instance of a generic one.
    fn function_and_instances(&mut self, decls: &[&FnDecl], decl: &FnDecl, out: &mut String) {
        let Some(index) = decls.iter().position(|d| std::ptr::eq(*d, decl)) else {
            return;
        };
        if let Some(name) = self.fns.get(&index).cloned() {
            self.function(decl, &name, Vec::new(), out);
        }
        let instances: Vec<(Vec<Ty>, String)> = self
            .analysis
            .instances
            .iter()
            .filter(|(id, _)| id.0 == index)
            .filter_map(|(id, args)| {
                let name = self.instances.get(&(id.0, args.clone()))?;
                Some((args.clone(), name.clone()))
            })
            .collect();
        for (args, name) in instances {
            self.function(decl, &name, args, out);
        }
    }

    /// Whether `name`, a method's function, is one a module importing this
    /// one may call: a method of a type it declares `export` (decision 0080).
    fn method_reached(&self, name: &str) -> bool {
        let types = &self.analysis.exported_types;
        types.methods.iter().any(|m| {
            let of = if m.enumeration {
                types.enums.get(m.at).filter(|e| e.2).map(|e| &e.0)
            } else {
                types.structs.get(m.at).filter(|s| s.2).map(|s| &s.0)
            };
            of.is_some_and(|of| name.strip_prefix(of.as_str()) == Some(&format!("${}", m.name)))
        })
    }

    fn function(&mut self, decl: &FnDecl, name: &str, args: Vec<Ty>, out: &mut String) {
        self.current = Function {
            args,
            depth: 1,
            ..Function::default()
        };
        let params: Vec<String> = decl
            .params
            .iter()
            .map(|p| self.declare(p.name.span, self.ast.name(p.name.symbol)))
            .collect();
        self.block_stmts(&decl.body);
        let asynchronous = if decl.is_async { "async " } else { "" };
        let (export, alias) = if decl.exported && decl.impl_of.is_none() {
            let declared = self.ast.name(decl.name.symbol);
            let (export, mut alias) = if self.checked_export(decl, name, asynchronous, &params, out)
            {
                ("", String::new())
            } else {
                exported(declared)
            };
            if self.options.debug.is_some() {
                alias.push_str(&["export { ", name, " as $", declared, " };\n"].concat());
            }
            (export, alias)
        } else if self.method_reached(name) {
            ("export ", String::new())
        } else {
            ("", String::new())
        };
        let _ = writeln!(
            out,
            "{export}{asynchronous}function {name}({}) {{",
            params.join(", ")
        );
        for line in std::mem::take(&mut self.current.lines) {
            out.push_str(&line);
            out.push('\n');
        }
        out.push_str("}\n");
        out.push_str(&alias);
    }

    /// In a debug build, what JavaScript calls in place of the function
    /// `name`: what it gives held to the types declared, then the function,
    /// which this module's calls reach at once, and those of another managed
    /// one by a `$` before its name (decision 0093). Whether there is one: not
    /// for a function that takes nothing, nor for an instance of a generic
    /// one, which JavaScript does not call.
    fn checked_export(
        &mut self,
        decl: &FnDecl,
        name: &str,
        asynchronous: &str,
        params: &[String],
        out: &mut String,
    ) -> bool {
        let declared = self.ast.name(decl.name.symbol);
        let exports = &self.analysis.exports;
        let Some(export) = exports.iter().find(|e| e.name == declared) else {
            return false;
        };
        if self.options.debug.is_none() || params.is_empty() || !self.current.args.is_empty() {
            return false;
        }
        let (shapes, params) = (self.given_shapes(export), params.join(", "));
        self.helper("$given");
        let alias = ["$given_", name].concat();
        for piece in [
            "export { ",
            &alias,
            " as ",
            declared,
            " };\n",
            asynchronous,
            "function ",
            &alias,
            "(",
            &params,
            ") {\n  $given(",
            &shapes,
            ", { ",
            &params,
            " });\n  return ",
            name,
            "(",
            &params,
            ");\n}\n",
        ] {
            out.push_str(piece);
        }
        true
    }

    /// The shapes of an exported function's parameters, for `$given`.
    fn given_shapes(&self, export: &perasc_check::ImportedFn) -> String {
        let shapes: Vec<String> = export.params.iter().map(|(ty, _)| self.shape(ty)).collect();
        ["[", &shapes.join(", "), "]"].concat()
    }

    /// The statements of a block, at the current depth.
    fn block_stmts(&mut self, block: &Block) {
        self.stmts(&block.stmts);
    }

    /// Statements in order. A variable that owns a resource releases it when
    /// its block ends, by any way out, unless it gave it away: the rest of
    /// the block runs in a `try` whose `finally` releases it.
    fn stmts(&mut self, stmts: &[perasc_syntax::ast::Stmt]) {
        for (i, stmt) in stmts.iter().enumerate() {
            self.stmt(stmt);
            let perasc_syntax::ast::StmtKind::Local(local) = &stmt.kind else {
                continue;
            };
            let span = local.name.span;
            if !self.owns_resource(span) {
                continue;
            }
            let name = self
                .declared
                .get(&(span.start, span.end))
                .map(|&b| self.variable(b))
                .unwrap_or_default();
            let release = self.helper("$release");
            self.line(format!("let {name}$live = true;"));
            self.line("try {");
            self.current.depth += 1;
            self.stmts(stmts.get(i + 1..).unwrap_or_default());
            self.current.depth -= 1;
            self.line("} finally {");
            self.current.depth += 1;
            self.line(format!("if ({name}$live) {release}({name});"));
            self.current.depth -= 1;
            self.line("}");
            return;
        }
    }

    // --- Names ------------------------------------------------------------

    /// Gives a new local, declared at `span`, a name unique in its function.
    fn declare(&mut self, span: Span, text: &str) -> String {
        let base = safe(text);
        let n = self.current.taken.entry(base.clone()).or_insert(0);
        *n += 1;
        let name = if *n == 1 { base } else { format!("{base}${n}") };
        if let Some(&binding) = self.declared.get(&(span.start, span.end)) {
            self.current.locals.insert(binding, name.clone());
        }
        name
    }

    /// Gives the binding declared at `span` the text of a place, for a name.
    fn stands_for(&mut self, span: Span, place: String) {
        if let Some(&binding) = self.declared.get(&(span.start, span.end)) {
            self.current.locals.insert(binding, place);
        }
    }

    /// The name of the binding declared at `span`: a module variable's.
    fn binding_name(&self, span: Span) -> String {
        self.declared
            .get(&(span.start, span.end))
            .and_then(|b| self.top.get(b))
            .cloned()
            .unwrap_or_else(|| "$unnamed".to_owned())
    }

    /// The binding a name read refers to.
    fn bound(&self, id: perasc_syntax::ast::ExprId) -> Option<(usize, NameKind)> {
        let &index = self.analysis.names.get(&id)?;
        Some((index, self.analysis.bindings.get(index)?.kind))
    }

    /// The JavaScript name of a variable.
    fn variable(&self, binding: usize) -> String {
        self.current
            .locals
            .get(&binding)
            .or_else(|| self.top.get(&binding))
            .cloned()
            .unwrap_or_else(|| "$unnamed".to_owned())
    }

    /// A new temporary.
    fn temp(&mut self) -> String {
        self.current.temps += 1;
        format!("$t{}", self.current.temps)
    }

    /// Writes a statement at the current depth.
    fn line(&mut self, text: impl AsRef<str>) {
        let indent = "  ".repeat(self.current.depth);
        self.current
            .lines
            .push(format!("{indent}{}", text.as_ref()));
    }

    /// Runs `f` with its statements written apart, one level deeper; gives
    /// its result and the statements.
    fn apart<T>(&mut self, f: impl FnOnce(&mut Self) -> T) -> (T, Vec<String>) {
        let saved = std::mem::take(&mut self.current.lines);
        self.current.depth += 1;
        let value = f(self);
        self.current.depth -= 1;
        let lines = std::mem::replace(&mut self.current.lines, saved);
        (value, lines)
    }

    /// Calls a runtime helper, which the module then carries.
    fn helper(&mut self, name: &'static str) -> &'static str {
        self.helpers.insert(name);
        name
    }

    // --- Types ------------------------------------------------------------

    /// The type of an expression, in the instance being generated.
    fn ty(&self, id: perasc_syntax::ast::ExprId) -> Ty {
        self.analysis.types.get(&id).map_or(Ty::Error, |t| {
            self.analysis.subst(t, &self.current.args).defaulted()
        })
    }

    /// The fields of a structure, in order.
    fn fields(&self, ty: &Ty) -> Vec<String> {
        match ty {
            Ty::Struct(id, _) => self
                .analysis
                .structs
                .get(id.0)
                .map(|(_, fields)| fields.iter().map(|(n, _)| n.clone()).collect())
                .unwrap_or_default(),
            _ => Vec::new(),
        }
    }

    /// Whether a structure is a tuple: an array in JavaScript.
    fn is_tuple(&self, ty: &Ty) -> bool {
        self.fields(ty).first().is_some_and(|f| f == "0")
    }

    /// Reports each expression whose type holds an option of an option: in
    /// JavaScript, `Some(None)` and `None` are both `undefined`.
    fn nested_options(&mut self) {
        fn nested(ty: &Ty) -> bool {
            match ty {
                Ty::Option(inner) => matches!(**inner, Ty::Option(_)) || nested(inner),
                Ty::Array(t) | Ty::Set(t) | Ty::Promise(t) => nested(t),
                Ty::Map(a, b) | Ty::Result(a, b) => nested(a) || nested(b),
                _ => false,
            }
        }
        let found = self.analysis.types.iter().filter(|(_, ty)| nested(ty));
        let spans = found.map(|(id, _)| self.ast.expr(*id).span);
        if let Some(first) = spans.min_by_key(|s| (s.start, s.end)) {
            self.unsupported(first, "nested-option");
        }
    }

    /// Reports a construct this generator does not support yet.
    fn unsupported(&mut self, span: Span, feature: &'static str) {
        self.diagnostics.push(Diagnostic {
            code: codes::NOT_SUPPORTED_YET,
            message: Message::new("gen-unsupported").text("feature", feature),
            labels: vec![Label {
                span,
                message: Message::new("gen-unsupported-label").text("feature", feature),
                primary: true,
            }],
            cause: Message::new("gen-unsupported-why"),
            fix: Fix {
                message: Message::new("gen-unsupported-fix"),
                edits: Vec::new(),
            },
        });
    }
}

/// How an integer type wraps a JavaScript value of the right kind.
fn wrap(int: IntTy, value: &str) -> String {
    match int {
        IntTy::I32 => format!("(({value}) | 0)"),
        IntTy::U32 => format!("(({value}) >>> 0)"),
        IntTy::I16 => format!("((({value}) << 16) >> 16)"),
        IntTy::I8 => format!("((({value}) << 24) >> 24)"),
        IntTy::U16 => format!("(({value}) & 65535)"),
        IntTy::U8 => format!("(({value}) & 255)"),
        IntTy::I64 => format!("BigInt.asIntN(64, {value})"),
        IntTy::U64 => format!("BigInt.asUintN(64, {value})"),
    }
}

/// Whether an integer type is a `BigInt` in JavaScript.
const fn is_big(int: IntTy) -> bool {
    matches!(int, IntTy::I64 | IntTy::U64)
}

/// The smallest and largest values of an integer type that is a number.
const fn range(int: IntTy) -> (i64, i64) {
    match int {
        IntTy::I8 => (-128, 127),
        IntTy::I16 => (-32_768, 32_767),
        IntTy::U8 => (0, 255),
        IntTy::U16 => (0, 65_535),
        IntTy::U32 => (0, 4_294_967_295),
        IntTy::I32 | IntTy::I64 | IntTy::U64 => (-2_147_483_648, 2_147_483_647),
    }
}

/// Rounds to `f32` when the type is one.
fn round(ty: &Ty, value: String) -> String {
    if *ty == Ty::Float(FloatTy::F32) {
        format!("Math.fround({value})")
    } else {
        value
    }
}

#[cfg(test)]
mod tests;
