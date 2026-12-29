//! Name, type, ownership, resource and stack-budget checks for the Peras compiler.
//!
//! Names and types are checked in one walk over the tree: each name is resolved
//! and typed where it is used. A name or type already reported as wrong becomes
//! [`ty::Ty::Error`], compatible with everything, so one mistake gives one error.
//! The walk runs only on a tree without syntax errors.

pub mod browser;
pub use foreign::ExternInfo;
pub mod builtins;
pub mod chains;
pub mod constants;
mod errors;
mod expr;
mod foreign;
mod generics;
mod host;
mod javascript;
mod matching;
mod methods;
mod owner;
pub mod quiet;
mod resources;
mod scope;
mod stdlib;
mod stmt;
mod time;
pub mod ty;
mod vectors;

use std::collections::{HashMap, HashSet};

use perasc_diag::{Diagnostic, Span};
use perasc_syntax::ast::{
    Ast, Convention, EnumDecl, ExprId, ExprKind, FnDecl, Ident, ImportDecl, ItemKind, Local, Stmt,
    StmtKind, StructDecl, Symbol, Type, TypeKind,
};

use crate::generics::GenericParam;
use crate::scope::{Binding, Declared, Kind, Scopes};
use crate::ty::{EnumId, FloatTy, FnId, IntTy, StructId, Ty};

/// The methods of arrays that take an arrow function, compiled in place.
#[must_use]
pub const fn stdlib_methods() -> &'static [&'static str] {
    &stdlib::FUNCTION_METHODS
}

/// Checks names and types of a parsed module, returning every error sorted by position.
#[must_use]
pub fn check(ast: &Ast, source: &str) -> Vec<Diagnostic> {
    analyze(ast, source).diagnostics
}

/// What the checker learned about a module.
#[derive(Debug, Clone)]
pub struct Analysis {
    /// Every error, sorted by position.
    pub diagnostics: Vec<Diagnostic>,
    /// The final type of each expression: literals have the type the context gave
    /// them, or `i32` and `f64` when nothing did.
    pub types: HashMap<ExprId, Ty>,
    /// Every structure, indexed by its [`StructId`]: its name
    /// and its fields in order.
    pub structs: Vec<(String, Vec<(String, Ty)>)>,
    /// The variables read where their heap value moves out of them: an
    /// assignment, a `return`, a `sink` argument… Any other read borrows.
    pub moves: HashSet<ExprId>,
    /// Every enumeration, indexed by its [`EnumId`]: its name, and its
    /// variants with the types of their data.
    pub enums: Vec<(String, Vec<Variant>)>,
    /// The number of type parameters of each function, by [`FnId`]: zero
    /// when it is not generic.
    pub fn_generics: Vec<usize>,
    /// Every instance of a generic function the module needs: the function
    /// and its type arguments, all concrete, in the order of the source.
    pub instances: Vec<(FnId, Vec<Ty>)>,
    /// The type arguments of each call to a generic function, in terms of
    /// the type parameters of the function that calls it.
    pub calls: HashMap<ExprId, (FnId, Vec<Ty>)>,
    /// The type of each type written in source, by its span.
    pub written: HashMap<(u32, u32), Ty>,
    /// For each structure made from a generic one: that one, and the type
    /// arguments.
    pub struct_origins: Vec<Option<(StructId, Vec<Ty>)>>,
    /// The structure made from a generic one for these type arguments.
    pub struct_instances: HashMap<(StructId, Vec<Ty>), StructId>,
    /// For each enumeration made from a generic one: that one, and the type
    /// arguments.
    pub enum_origins: Vec<Option<(EnumId, Vec<Ty>)>>,
    /// The enumeration made from a generic one for these type arguments.
    pub enum_instances: HashMap<(EnumId, Vec<Ty>), EnumId>,
    /// The function each method call reaches, by the call.
    pub method_calls: HashMap<ExprId, MethodCall>,
    /// For a call of an interface's method in a generic function: the
    /// method each instance of that function calls, by the call and the
    /// instance's type arguments, with the method's own type arguments.
    pub dyn_targets: HashMap<(ExprId, Vec<Ty>), (FnId, Vec<Ty>)>,
    /// The module's exported functions, as another module imports them.
    pub exports: Vec<ImportedFn>,
    /// The methods it took in with an imported type, by the function the
    /// checker gives each: the import it came through, as written, and its
    /// type's name and its own (decision 0059, step (a)).
    pub imported_methods: HashMap<FnId, (String, String, String)>,
    /// The functions and methods taken from another managed module, at
    /// whose calls the importer copies what it changes (decision 0080).
    pub javascript_fns: Vec<FnId>,
    /// The instances it asks of the modules it imports, of their generic
    /// types' methods: the import, as written, and the request (decision
    /// 0059, step (b)).
    pub requests: Vec<(String, Request)>,
    /// The request each of its instances of an imported method is, by the
    /// instance (decision 0059, step (b), b2).
    pub request_of: HashMap<(FnId, Vec<Ty>), Request>,
    /// The type arguments, as this module writes them, of each instance the
    /// modules importing it asked (decision 0059, step (b), b2).
    pub answers: HashMap<Request, Vec<Ty>>,
    /// Its structures and enumerations, as another module imports them
    /// (decision 0021).
    pub exported_types: ExportedTypes,
    /// The functions of its `extern` blocks.
    pub externs: Vec<ExternInfo>,
    /// Every name declared, by its index: locals, parameters, functions,
    /// types and the names the language provides.
    pub bindings: Vec<Bound>,
    /// The declaration each name read refers to, an index in
    /// [`Analysis::bindings`]: variables, callees and enumerations.
    pub names: HashMap<ExprId, usize>,
    /// The variables and parameters around each arrow function that it
    /// reads, each once, in the order first read, with its index in
    /// [`Analysis::bindings`] (decision 0026).
    pub captures: HashMap<ExprId, Vec<(Symbol, usize)>>,
    /// The arrow functions used as values that escape, or whose capture
    /// moves while they live: they cannot lend what they capture (decision
    /// 0027, prototype `auto`).
    pub escaping: HashSet<ExprId>,
    /// The names of options read after a test that leaves when they are
    /// `None`: their value (decision 0028, option 2e).
    pub narrowed: HashSet<ExprId>,
    /// The fields and elements on the way to a place the program changes:
    /// `b.items` in `b.items.push(4)`. A shared value read on such a way is
    /// made the holder's own first (decision 0032, prototype r1).
    pub changed: HashSet<ExprId>,
    /// Every place the program changes or may change: the binding it starts
    /// from, an index in [`Analysis::bindings`], and where. A shared value
    /// read from a place none changes while it is used is lent
    /// (decision 0032).
    pub mutations: Vec<(usize, Span)>,
    /// The names that stand for a part of another value: what a loop names of
    /// an array whose elements own something, and what a `match` or a loop
    /// gives of what a shared value holds, `true`, which nothing changes there
    /// (finding F429).
    pub parts: HashMap<usize, bool>,
    /// `Math.f(x, …)` calls, each the method `f` of `x` (decision 0035,
    /// option a2).
    pub math_calls: HashSet<ExprId>,
    /// What each `for … of` walks (decision 0087).
    pub walked: HashSet<ExprId>,
    /// The constants the program names, `Math.PI` or `Infinity`, by
    /// expression (decision 0085).
    pub constants: HashMap<ExprId, f64>,
    /// `T.fromJson(text)` and `x.toJson()` calls, by call, with the type
    /// read or written (decision 0038, option j1).
    pub json_calls: HashMap<ExprId, JsonCall>,
    /// The calls of decision 0039's `Duration` and `Instant`, by call.
    pub time_calls: HashMap<ExprId, TimeCall>,
}

/// A call of decision 0039: each is arithmetic on a number of milliseconds.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum TimeCall {
    /// `Duration.seconds(x)` and its kin: `x` times this many milliseconds.
    Make(f64),
    /// `d.toSeconds()` and its kin: the milliseconds divided by this.
    Read(f64),
    /// `Instant.now()`, in a managed module.
    Now,
}

/// A call of decision 0038's option j1: JSON read into or written from a
/// value of the program.
#[derive(Debug, Clone, PartialEq)]
pub enum JsonCall {
    /// `T.fromJson(text)`: a `Result<T, String>`.
    From(Ty),
    /// `x.toJson()`: a `String`.
    To(Ty),
}

/// A declared name, for code generation.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Bound {
    /// Its text.
    pub name: String,
    /// Where it is declared; `None` for the language's names.
    pub span: Option<Span>,
    /// What it is.
    pub kind: NameKind,
    /// Its type.
    pub ty: Ty,
}

/// What a declared name is.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NameKind {
    /// A local variable, a parameter, or a name a pattern gives.
    Local,
    /// A module-level `let` or `const`.
    Global,
    /// A function, the module's or an imported one.
    Fn(FnId),
    /// A structure.
    Struct(StructId),
    /// An enumeration.
    Enum(EnumId),
    /// `Some`.
    Some,
    /// `None`.
    None,
    /// `Ok`.
    Ok,
    /// `Err`.
    Err,
}

/// What a method call reaches.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum MethodCall {
    /// A method of the module: `p.norm()`, with `receiver`, or
    /// `Point.origin()`, without.
    Fn {
        /// The method.
        id: FnId,
        /// Whether the value before the dot is its `self`.
        receiver: bool,
    },
    /// A method of an interface, on a value of a type parameter: the
    /// method of each instance is in [`Analysis::dyn_targets`].
    Interface,
}

/// A variant of an enumeration: its name, and the types of its data.
pub type Variant = (String, Vec<Ty>);

impl Analysis {
    /// Whether some type a value of this one holds is `wanted`, itself first:
    /// in an element, a field, the data of a variant, or shared. `None` asks
    /// what that type holds; a structure and an enumeration are met once.
    pub fn holds(&self, ty: &Ty, wanted: &mut dyn FnMut(&Ty) -> Option<bool>) -> bool {
        let mut left = vec![ty];
        let mut seen: Vec<&Ty> = Vec::new();
        while let Some(ty) = left.pop() {
            match wanted(ty) {
                Some(true) => return true,
                Some(false) => continue,
                None => {}
            }
            match ty {
                Ty::Array(t) | Ty::Option(t) | Ty::Set(t) | Ty::Rc(t) => left.push(t),
                Ty::Map(a, b) | Ty::Result(a, b) => left.extend([&**a, &**b]),
                Ty::Struct(..) | Ty::Enum(..) if seen.contains(&ty) => {}
                Ty::Struct(id, _) => {
                    seen.push(ty);
                    let fields = self.structs.get(id.0).map_or(&[][..], |(_, f)| f);
                    left.extend(fields.iter().map(|(_, t)| t));
                }
                Ty::Enum(id, _) => {
                    seen.push(ty);
                    let variants = self.enums.get(id.0).map_or(&[][..], |(_, v)| v);
                    left.extend(variants.iter().flat_map(|(_, types)| types));
                }
                _ => {}
            }
        }
        false
    }

    /// Whether the module, or one it imports, changes a value of this type in
    /// place: a structure, itself or through a shared value, an array, a map
    /// or a set.
    #[must_use]
    pub fn is_changed(&self, ty: &Ty) -> bool {
        let origin = |id: StructId| Some(self.struct_origins.get(id.0)?.as_ref()?.0);
        let number = numbered(ty, origin).or_else(|| collection(ty));
        number.is_some_and(|n| self.exported_types.changed.contains(&n))
    }

    /// Whether it changes an array where another holds it: `rows[i].push(x)`.
    #[must_use]
    pub fn changes_rows(&self) -> bool {
        self.exported_types.changed.contains(&ROWS)
    }

    /// Whether a value of this type can hold another of the same type.
    #[must_use]
    pub fn holds_itself(&self, ty: &Ty) -> bool {
        let mut met = 0;
        matches!(ty, Ty::Struct(..) | Ty::Enum(..))
            && self.holds(ty, &mut |t| {
                met += u32::from(t == ty);
                (met > 1).then_some(true)
            })
    }

    /// Whether a value of this type is shared by who takes it in a managed
    /// module, as one that moves is in an owned one: its first name is not
    /// read again. Any other is copied, an enumeration too, where a statement
    /// could tell the copy.
    #[must_use]
    pub fn is_moved(&self, ty: &Ty) -> bool {
        match ty {
            Ty::Array(_) | Ty::String | Ty::Map(..) | Ty::Set(_) => true,
            Ty::Option(t) => self.is_moved(t),
            Ty::Result(ok, err) => self.is_moved(ok) || self.is_moved(err),
            Ty::Struct(id, _) => {
                let fields = self.structs.get(id.0);
                fields.is_some_and(|(_, f)| f.iter().any(|(_, t)| self.is_moved(t)))
            }
            _ => false,
        }
    }

    /// Whether `e` reads a part of what a shared value holds where it is, in a
    /// managed module: `mesh.tris`, or a name a `match` or a loop gave to one.
    #[must_use]
    pub fn in_shared(&self, ast: &Ast, e: ExprId) -> bool {
        let part = |e| self.names.get(&e).and_then(|b| self.parts.get(b));
        in_shared(ast, e, true, &self.types, &|e| part(e) == Some(&true))
    }
}

/// See [`Analysis::in_shared`]: `part` says whether a name stands for such a
/// part. An owned module copies what `get`, `find` and `unwrapOr` give.
fn in_shared(
    ast: &Ast,
    mut e: ExprId,
    managed: bool,
    types: &HashMap<ExprId, Ty>,
    part: &dyn Fn(ExprId) -> bool,
) -> bool {
    loop {
        e = match &ast.expr(e).kind {
            ExprKind::Field { base, .. } | ExprKind::Index { base, .. } => {
                if matches!(types.get(base), Some(Ty::Rc(_))) {
                    return true;
                }
                *base
            }
            ExprKind::Paren(inner) | ExprKind::Lent(inner) => *inner,
            ExprKind::Call { callee, .. } => match &ast.expr(*callee).kind {
                ExprKind::Field { base, name } => match ast.name(name.symbol) {
                    "keys" | "values" | "entries" => *base,
                    "get" | "find" | "unwrapOr" if managed => *base,
                    _ => return false,
                },
                _ => return false,
            },
            ExprKind::Name(_) => return part(e),
            _ => return false,
        }
    }
}

/// Checks a module and keeps the type of every expression, for code generation.
#[must_use]
pub fn analyze(ast: &Ast, source: &str) -> Analysis {
    analyze_with(ast, source, &Context::default())
}

/// Where the checker is.
#[derive(Debug, Clone, Copy, Default)]
struct Flags {
    /// In an `async` function.
    in_async: bool,
    /// A function type may be resolved: at the top of an `extern` parameter,
    /// or of the type of a variable, a parameter or a result in a managed module.
    callback_ok: bool,
    /// In an `extern` block.
    in_extern: bool,
}

/// What a module is checked against: its mode, and the functions of the
/// modules it imports.
#[derive(Debug, Clone, Default)]
pub struct Context {
    /// A managed module (`.apeiron`): its values are the garbage collector's,
    /// with no moves or borrows; `async`, `number` and imports are allowed.
    pub managed: bool,
    /// The modules its `import`s name.
    pub imports: Vec<ImportedModule>,
    /// Its file, as the driver names it: where its structures and
    /// enumerations are declared, so that one imported through two paths is
    /// one type (decision 0022). Empty when not known.
    pub path: String,
}

/// A module an `import` names, as the driver read it.
#[derive(Debug, Clone)]
pub struct ImportedModule {
    /// Its path, as the `import` writes it.
    pub from: String,
    /// Its exported functions; `None` when it could not be read or checked.
    pub functions: Option<Vec<ImportedFn>>,
    /// Its structures and enumerations, which its functions' types name.
    pub types: ExportedTypes,
    /// The files of the circle, `a.peras → b.peras → a.peras`, when it could
    /// not be checked because it imports, directly or through others, the
    /// module that imports it.
    pub circle: Option<String>,
}

/// A structure of an owned module: its name, its fields, whether it is
/// `export`ed, and the file that declares it.
pub type ExportedStruct = (String, Vec<(String, Ty)>, bool, String);

/// An enumeration of an owned module: its name, its variants, whether it is
/// `export`ed, and the file that declares it.
pub type ExportedEnum = (String, Vec<Variant>, bool, String);

/// The structures and enumerations of an owned module, each by its index
/// there, as the types of its exported functions name them: its name, its
/// fields or variants, and whether it is `export`ed, so that a managed
/// module may name it (decision 0021).
#[derive(Debug, Clone, Default)]
pub struct ExportedTypes {
    /// Every structure, by its [`StructId`] in the owned module.
    pub structs: Vec<ExportedStruct>,
    /// Every enumeration, by its [`EnumId`] in the owned module.
    pub enums: Vec<ExportedEnum>,
    /// The names it exports that cannot be imported yet: generic functions,
    /// structures and enumerations (decision 0022, until its step 3b).
    pub pending: Vec<String>,
    /// The methods of its structures and enumerations, its own and those it
    /// took in, which an import of the type takes in with it (decision 0059,
    /// steps (a) and (b)).
    pub methods: Vec<ExportedMethod>,
    /// Its generic structures and enumerations whose type parameters have
    /// no constraint, its own and those it took in, which another module
    /// makes again for its types (decision 0059, step (b), b1).
    pub templates: Vec<ExportedTemplate>,
    /// For each of [`Self::structs`], the generic structure it is made from
    /// and the type arguments, as indices there.
    pub struct_origins: Vec<Option<(usize, Vec<Ty>)>>,
    /// For each of [`Self::enums`], the generic enumeration it is made from.
    pub enum_origins: Vec<Option<(usize, Vec<Ty>)>>,
    /// What it changes in place, or a module it imports does: each structure
    /// of [`Self::structs`], a generic one for all it makes; from [`SHARED`]
    /// on, each changed through a shared value; the [`collection`]s; and
    /// [`ROWS`].
    pub changed: HashSet<usize>,
}

/// See [`ExportedTypes::changed`].
const SHARED: usize = usize::MAX / 2;

/// In [`ExportedTypes::changed`], an array another holds: `rows[i].push(x)`.
const ROWS: usize = usize::MAX;

/// The number in [`ExportedTypes::changed`] of an array's type, a map's or a
/// set's, the same in every module: one for each kind of number or text it
/// holds, one for those of anything else.
fn collection(ty: &Ty) -> Option<usize> {
    let scalar = |t: &Ty| match t {
        Ty::IntLit => Some(ty::IntTy::I32 as usize),
        Ty::Int(t) => Some(*t as usize),
        Ty::Float(t) => Some(8 + *t as usize),
        Ty::Bool => Some(12),
        Ty::String => Some(13),
        _ => None,
    };
    let number = match ty {
        Ty::Array(t) => scalar(t),
        Ty::Set(t) => scalar(t).map(|t| 16 + t),
        Ty::Map(k, v) => scalar(k).zip(scalar(v)).map(|(k, v)| 32 + 16 * k + v),
        _ => return None,
    };
    Some(ROWS - 1 - number.unwrap_or(31))
}

/// The number in [`ExportedTypes::changed`] of a structure's type, or of a
/// shared value's that holds one; `origin` gives the generic one it is made
/// from.
fn numbered(ty: &Ty, origin: impl Fn(StructId) -> Option<StructId>) -> Option<usize> {
    let (held, at) = match ty {
        Ty::Rc(held) => (&**held, SHARED),
        _ => (ty, 0),
    };
    match held {
        Ty::Struct(id, _) => Some(at + origin(*id).unwrap_or(*id).0),
        _ => None,
    }
}

/// A generic structure or enumeration of an owned module, as another module
/// imports it (decision 0059, step (b), b1).
#[derive(Debug, Clone)]
pub struct ExportedTemplate {
    /// Whether it is an enumeration.
    pub enumeration: bool,
    /// Its index in [`ExportedTypes::structs`] or `enums`.
    pub at: usize,
    /// Its type parameters' names, in order.
    pub params: Vec<String>,
    /// Whether an `import` may name it: `export`ed, and its module's own.
    pub exported: bool,
}

/// An instance a module asks of a module it imports, of a method of a
/// generic type: the type's name, the method's, and the type arguments,
/// each described by what it is (decision 0059, step (b)).
pub type Request = (String, String, Vec<Portable>);

/// A type as one module describes it to another: by what it is, not by its
/// index in either, so that a structure of the module that asks crosses to
/// the module that makes the instance as a copy of its fields (decision
/// 0059, step (b), b2). A structure passes as its scalars, so two copies of
/// the same fields are one value to both. Its variants are in the order of
/// their names, the order the instances asked were sorted in by their
/// `Debug` text (F231).
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Portable {
    /// `Array<T>`.
    Array(Box<Portable>),
    /// `bool`.
    Bool,
    /// An enumeration: its file, its name, and its variants.
    Enum(String, String, Option<Vec<(String, Vec<Portable>)>>),
    /// A float.
    Float(ty::FloatTy),
    /// A sized integer.
    Int(ty::IntTy),
    /// `Map<K, V>`.
    Map(Box<Portable>, Box<Portable>),
    /// `Option<T>`.
    Option(Box<Portable>),
    /// `Result<T, E>`.
    Result(Box<Portable>, Box<Portable>),
    /// `Set<T>`.
    Set(Box<Portable>),
    /// `String`.
    String,
    /// A structure: the file that declares it, its name, and its fields;
    /// `None` for one already described above it, which contains itself.
    Struct(String, String, Option<Vec<(String, Portable)>>),
    /// `void`.
    Void,
}

/// A method of a structure or an enumeration of an owned module, as another
/// module imports it with its type (decision 0059, step (a)).
#[derive(Debug, Clone)]
pub struct ExportedMethod {
    /// Whether its type is an enumeration.
    pub enumeration: bool,
    /// Its type's index in [`ExportedTypes::structs`] or `enums`.
    pub at: usize,
    /// Its name.
    pub name: String,
    /// Whether its first parameter is `self`.
    pub has_self: bool,
    /// The type parameters of its `impl`, those of its generic type.
    pub generics: usize,
    /// Its parameters' types and conventions, `self` first when it has one.
    pub params: Vec<(Ty, Convention)>,
    /// Its result.
    pub ret: Ty,
    /// The import that brought it, for a type of another file, as this module
    /// writes it: `"./shapes.apeiron"` (finding F390).
    pub from: Option<String>,
}

/// An exported function of an imported module.
#[derive(Debug, Clone)]
pub struct ImportedFn {
    /// Its name.
    pub name: String,
    /// Its parameters' types and conventions.
    pub params: Vec<(Ty, Convention)>,
    /// Its result.
    pub ret: Ty,
    /// Marked `@frame` (decision 0081), so that a managed module, whose
    /// arrays it would refuse, does not import it with one (decision 0082).
    pub frame: bool,
}

/// `E0250`, for the driver, which follows the imports: `span` an import of
/// the cycle, `path` its files, `a.peras → b.peras → a.peras`
/// (decision 0022).
#[must_use]
pub fn import_cycle(span: Span, path: &str) -> Diagnostic {
    errors::import_cycle(span, path)
}

/// `E0244` for a package the driver does not find (decision 0073):
/// `reason` `package` or `exposed`, `name` what the import names, `package`
/// the package's name.
#[must_use]
pub fn import_package(span: Span, reason: &str, name: &str, package: &str) -> Diagnostic {
    errors::import_package(span, reason, name, package)
}

/// The exported functions of an owned module's source, as a managed module
/// imports them; `None` when it does not parse or check.
#[must_use]
pub fn exports_of(source: &str) -> Option<Vec<ImportedFn>> {
    module_exports(source).map(|(functions, _)| functions)
}

/// The exported functions of an owned module's source, and the structures
/// and enumerations their types name, as a managed module imports them;
/// `None` when it does not parse or check.
#[must_use]
pub fn module_exports(source: &str) -> Option<(Vec<ImportedFn>, ExportedTypes)> {
    let parsed = perasc_syntax::parse(source);
    if !parsed.diagnostics.is_empty() {
        return None;
    }
    let analysis = analyze(&parsed.ast, source);
    analysis
        .diagnostics
        .is_empty()
        .then_some((analysis.exports, analysis.exported_types))
}

/// The functions of a module marked `@frame` (decision 0081), by name.
fn frame_names(ast: &Ast) -> Vec<&str> {
    ast.items
        .iter()
        .filter_map(|item| match &item.kind {
            ItemKind::Fn(decl)
                if decl
                    .attributes
                    .iter()
                    .any(|a| ast.name(a.symbol) == "frame") =>
            {
                Some(ast.name(decl.name.symbol))
            }
            _ => None,
        })
        .collect()
}

/// The structures and enumerations of a module, as another imports them:
/// each `export`ed one that no generic made is nameable there.
fn exported_types(checker: &Checker<'_>, ast: &Ast) -> ExportedTypes {
    let mut exported = HashSet::new();
    let mut pending = Vec::new();
    for item in &ast.items {
        let (name, generic) = match &item.kind {
            ItemKind::Struct(decl) if decl.exported => {
                (decl.name.symbol, !decl.generics.is_empty())
            }
            ItemKind::Enum(decl) if decl.exported => (decl.name.symbol, !decl.generics.is_empty()),
            _ => continue,
        };
        exported.insert(ast.name(name).to_owned());
        // A generic type whose parameters have no constraint crosses
        // (decision 0059, step (b), b1); one with a constraint does not yet.
        if generic && !unconstrained(checker, ast.name(name)) {
            pending.push(ast.name(name).to_owned());
        }
    }
    pending.extend(
        checker
            .exported
            .iter()
            .filter_map(|id| checker.fns.get(id.0))
            .filter(|f| !f.generics.is_empty())
            .map(|f| f.name.clone()),
    );
    // A type taken in from another file keeps that file as its home.
    let home = |enumeration: bool, id: usize| -> String {
        checker
            .homes
            .get(&(enumeration, id))
            .cloned()
            .unwrap_or_else(|| checker.path.to_owned())
    };
    ExportedTypes {
        structs: checker
            .structs
            .iter()
            .enumerate()
            .map(|(i, d)| {
                let named = d.origin.is_none()
                    && d.generics.is_empty()
                    && exported.contains(&d.name)
                    && !checker.homes.contains_key(&(false, i));
                (d.name.clone(), d.fields.clone(), named, home(false, i))
            })
            .collect(),
        enums: checker
            .enums
            .iter()
            .enumerate()
            .map(|(i, d)| {
                let named = d.origin.is_none()
                    && d.generics.is_empty()
                    && exported.contains(&d.name)
                    && !checker.homes.contains_key(&(true, i));
                (d.name.clone(), d.variants.clone(), named, home(true, i))
            })
            .collect(),
        pending,
        methods: exported_methods(checker),
        templates: exported_templates(checker, &exported),
        struct_origins: checker
            .structs
            .iter()
            .map(|d| d.origin.as_ref().map(|(t, a)| (t.0, a.clone())))
            .collect(),
        enum_origins: checker
            .enums
            .iter()
            .map(|d| d.origin.as_ref().map(|(t, a)| (t.0, a.clone())))
            .collect(),
        changed: checker.changed_types.clone(),
    }
}

/// The import `of` of the file imported as `from`, as a file beside the
/// importer writes it: `"./b.apeiron"` of `"./lib/a.apeiron"` is
/// `"./lib/b.apeiron"`.
fn beside(from: &str, of: &str) -> String {
    match (from.rsplit_once('/'), of.strip_prefix("./")) {
        // A package's, `"./../…"`, keeps its `./`: [`placed`] cuts there.
        (Some((folder, _)), Some(file)) if file.starts_with("../") => format!("{folder}/{of}"),
        (Some((folder, _)), Some(file)) => format!("{folder}/{file}"),
        _ => of.to_owned(),
    }
}

/// Where `perasc build` writes the import `from` of a managed module: beside
/// it, or, for the file of a package, `"./../node_modules/a/src/b.apeiron"`,
/// in `./peras_modules/a/src/`, never out of the output folder (decision
/// 0091).
#[must_use]
pub fn placed(from: &str) -> String {
    let (mut out, mut part, mut package) = (String::from("."), String::new(), false);
    for name in from.split('/') {
        match name {
            // The start, or where another package's path begins ([`beside`]).
            "." => {
                out.push_str(&part);
                part.clear();
                package = false;
            }
            ".." | "node_modules" => {
                package = true;
                part.clear();
            }
            _ => {
                if package && part.is_empty() {
                    part.push_str("/peras_modules");
                }
                part.push('/');
                part.push_str(name);
            }
        }
    }
    out.push_str(&part);
    out
}

/// Whether the generic structure or enumeration `name` of the module has no
/// constraint on its type parameters.
fn unconstrained(checker: &Checker<'_>, name: &str) -> bool {
    let free = |g: &[GenericParam]| g.iter().all(GenericParam::unconstrained);
    checker
        .structs
        .iter()
        .filter(|d| d.name == name && d.origin.is_none())
        .all(|d| free(&d.generics))
        && checker
            .enums
            .iter()
            .filter(|d| d.name == name && d.origin.is_none())
            .all(|d| free(&d.generics))
}

/// The generic structures and enumerations of a module that another can
/// make again: unconstrained, its own or taken in (decision 0059, step (b),
/// b1).
fn exported_templates(checker: &Checker<'_>, exported: &HashSet<String>) -> Vec<ExportedTemplate> {
    let free = |g: &[GenericParam]| !g.is_empty() && g.iter().all(GenericParam::unconstrained);
    let structs = checker
        .structs
        .iter()
        .enumerate()
        .filter(|(_, d)| d.origin.is_none() && free(&d.generics))
        .map(|(i, d)| ExportedTemplate {
            enumeration: false,
            at: i,
            params: d.generics.iter().map(|p| p.name.clone()).collect(),
            exported: exported.contains(&d.name) && !checker.homes.contains_key(&(false, i)),
        });
    let enums = checker
        .enums
        .iter()
        .enumerate()
        .filter(|(_, d)| d.origin.is_none() && free(&d.generics))
        .map(|(i, d)| ExportedTemplate {
            enumeration: true,
            at: i,
            params: d.generics.iter().map(|p| p.name.clone()).collect(),
            exported: exported.contains(&d.name) && !checker.homes.contains_key(&(true, i)),
        });
    structs.chain(enums).collect()
}

/// The methods of a module's structures and enumerations that are not
/// generic, as another module imports them with their type (decision 0059,
/// step (a)).
fn exported_methods(checker: &Checker<'_>) -> Vec<ExportedMethod> {
    let mut out: Vec<ExportedMethod> = checker
        .methods
        .iter()
        .filter_map(|((key, name), id)| {
            let (enumeration, at) = match key {
                methods::TypeKey::Struct(s) => (false, s.0),
                methods::TypeKey::Enum(e) => (true, e.0),
                methods::TypeKey::Opaque(_) => return None,
            };
            // A generic type's methods have its type parameters, and no
            // other (decision 0059, step (b)); another's have none.
            let generics = if enumeration {
                checker.enums.get(at).map(|d| d.generics.len())
            } else {
                checker.structs.get(at).map(|d| d.generics.len())
            }?;
            let f = checker.fns.get(id.0)?;
            if f.generics.len() != generics {
                return None;
            }
            Some(ExportedMethod {
                enumeration,
                at,
                name: name.clone(),
                has_self: f.has_self,
                generics,
                params: f
                    .params
                    .iter()
                    .cloned()
                    .zip(f.conventions.iter().copied())
                    .collect(),
                ret: f.ret.clone(),
                from: checker.imported_methods.get(id).map(|m| m.0.clone()),
            })
        })
        .collect();
    // In a fixed order, so that a build is the same each time.
    out.sort_by(|a, b| (a.enumeration, a.at, &a.name).cmp(&(b.enumeration, b.at, &b.name)));
    out
}

/// Every name declared, as code generation reads it.
fn bound(bindings: &[Binding]) -> Vec<Bound> {
    bindings
        .iter()
        .map(|b| Bound {
            name: b.name.clone(),
            span: b.span,
            kind: match b.kind {
                Kind::Local { .. } | Kind::Param { .. } | Kind::Pattern => NameKind::Local,
                Kind::Global { .. } => NameKind::Global,
                Kind::Fn(id) => NameKind::Fn(id),
                Kind::Struct(id) => NameKind::Struct(id),
                Kind::Enum(id) => NameKind::Enum(id),
                Kind::Some => NameKind::Some,
                Kind::None => NameKind::None,
                Kind::Ok => NameKind::Ok,
                Kind::Err => NameKind::Err,
            },
            ty: b.ty.clone(),
        })
        .collect()
}

/// Checks a module in its mode, against the modules it imports.
#[must_use]
pub fn analyze_with(ast: &Ast, source: &str, context: &Context) -> Analysis {
    analyze_with_requests(ast, source, context, &[])
}

/// [`analyze_with`], making also the instances `requests` names, which the
/// modules that import this one ask of its generic types' methods (decision
/// 0059, step (b), b1).
#[must_use]
pub fn analyze_with_requests(
    ast: &Ast,
    source: &str,
    context: &Context,
    requests: &[Request],
) -> Analysis {
    let mut checker = Checker::new(ast, source, context);
    checker.requests = requests.to_vec();
    checker.rules(context.managed);
    let (instances, dyn_targets) = if checker.diagnostics.is_empty() {
        checker.monomorphize()
    } else {
        (Vec::new(), HashMap::new())
    };
    checker.import_changes();
    let requests = checker.requests_of(&instances);
    let fn_generics = checker.fns.iter().map(|f| f.generics.len()).collect();
    let bindings = bound(&checker.scopes.bindings);
    let frames = frame_names(ast);
    let exports = checker
        .exported
        .iter()
        .filter_map(|id| checker.fns.get(id.0))
        .filter(|f| f.generics.is_empty())
        .map(|f| ImportedFn {
            name: f.name.clone(),
            params: f
                .params
                .iter()
                .cloned()
                .zip(f.conventions.iter().copied())
                .collect(),
            ret: f.ret.clone(),
            frame: frames.contains(&f.name.as_str()),
        })
        .collect();
    let exported_types = exported_types(&checker, ast);
    let struct_origins = checker.structs.iter().map(|s| s.origin.clone()).collect();
    let enum_origins = checker.enums.iter().map(|e| e.origin.clone()).collect();
    let mut diagnostics = checker.diagnostics;
    perasc_diag::in_order(&mut diagnostics);
    Analysis {
        exported_types,
        diagnostics,
        types: checker
            .expr_types
            .into_iter()
            .map(|(id, ty)| (id, ty.defaulted()))
            .collect(),
        structs: checker
            .structs
            .into_iter()
            .map(|s| (s.name, s.fields))
            .collect(),
        fn_generics,
        instances,
        calls: checker.calls,
        written: checker
            .written
            .into_iter()
            .map(|(span, ty)| (span, ty.defaulted()))
            .collect(),
        struct_origins,
        struct_instances: checker.struct_instances,
        enum_origins,
        enum_instances: checker.enum_instances,
        method_calls: checker
            .method_calls
            .into_iter()
            .map(|(id, call)| (id, call.public()))
            .collect(),
        dyn_targets,
        exports,
        imported_methods: checker.imported_methods,
        javascript_fns: checker.javascript_fns,
        requests,
        request_of: checker.request_of,
        answers: checker.answers,
        externs: checker.externs,
        bindings,
        names: checker.resolved,
        captures: checker.captures,
        escaping: checker.escaping,
        narrowed: checker.narrowed,
        changed: checker.changed,
        mutations: checker.mutations,
        parts: checker.parts,
        math_calls: checker.math_calls,
        walked: checker.walked,
        constants: checker.constants,
        json_calls: checker.json_calls,
        time_calls: checker.time_calls,
        moves: checker.moves,
        enums: checker
            .enums
            .into_iter()
            .map(|e| (e.name, e.variants))
            .collect(),
    }
}

/// A structure's fields, in order.
struct StructDef {
    name: String,
    fields: Vec<(String, Ty)>,
    /// Its type parameters, when it is generic.
    generics: Vec<GenericParam>,
    /// The generic structure it is made from, and the type arguments.
    origin: Option<(StructId, Vec<Ty>)>,
    /// Its name, where it is declared.
    span: Span,
}

/// A function's signature.
pub(crate) struct FnSig {
    name: String,
    name_span: Span,
    generics: Vec<GenericParam>,
    params: Vec<Ty>,
    ret: Ty,
    /// How it takes each parameter.
    conventions: Vec<Convention>,
    /// For a method: the type of its `impl`, which `Self` names.
    self_ty: Option<Ty>,
    /// For a method: whether its first parameter is `self`.
    has_self: bool,
}

/// A generic structure or enumeration, which a type names with arguments.
#[derive(Clone, Copy)]
enum Template {
    Struct(StructId),
    Enum(EnumId),
}

/// What a type name refers to.
#[derive(Clone)]
pub(crate) enum TypeDef {
    Plain(Ty),
    /// `number`, a managed module's `f64`.
    Number,
    /// `Promise<T>`, in a managed module.
    Promise,
    /// A type of the browser, in a managed module.
    Host(browser::Host),
    Array,
    Map,
    Set,
    Option,
    Result,
    /// `Rc<T>` (decision 0032, prototype).
    Rc,
    Generic(Template, usize),
    /// `type Name = …`, by its index in [`Checker::aliases`].
    Alias(usize),
    /// An interface, by its index in [`Checker::interfaces`]: a constraint,
    /// not a type.
    Interface(usize),
}

impl TypeDef {
    /// How many type arguments it takes, an alias's and an interface's
    /// aside.
    const fn arity(&self) -> usize {
        match self {
            Self::Array | Self::Set | Self::Option | Self::Promise | Self::Rc => 1,
            Self::Result | Self::Map => 2,
            Self::Generic(_, count) => *count,
            _ => 0,
        }
    }
}

struct Checker<'a> {
    ast: &'a Ast,
    source: &'a str,
    /// A managed module (`.apeiron`): no ownership, `async`, `number`, imports.
    managed: bool,
    /// The functions of the modules it imports, as the driver read them.
    imports: &'a [ImportedModule],
    /// The structures and enumerations imported so far, by the file that
    /// declares them, the kind (`true` for an enumeration) and the name:
    /// their index here. One type reached through two imports is one.
    imported_types: HashMap<(String, bool, String), usize>,
    /// The file each imported structure and enumeration comes from, by kind
    /// and index here; the others are this file's own.
    homes: HashMap<(bool, usize), String>,
    /// The methods taken in with imported types (decision 0059, step (a)):
    /// for each, the import it came through, its type's name and its own.
    imported_methods: HashMap<FnId, (String, String, String)>,
    /// See [`Analysis::javascript_fns`].
    javascript_fns: Vec<FnId>,
    /// The imported types whose methods are taken in once this file's own
    /// functions are registered, so that those keep the indices of
    /// [`Ast::functions`]: the module, the type's place there, and its type.
    methods_to_import: Vec<(usize, (bool, usize), Ty, Span)>,
    /// The instances the modules that import this one ask of its generic
    /// types' methods (decision 0059, step (b)).
    requests: Vec<Request>,
    /// Each request, with the type arguments it is made with here.
    answers: HashMap<Request, Vec<Ty>>,
    /// The request each instance of an imported method is.
    request_of: HashMap<(FnId, Vec<Ty>), Request>,
    /// This file, as the driver names it.
    path: &'a str,
    /// The names the module declares: structures, enumerations, functions
    /// and constants, which no import may take.
    own_types: HashSet<String>,
    /// The names imported so far, which no other import may take.
    imported_names: HashSet<String>,
    /// Where the checker is: in an `async` function, in an `extern` parameter.
    flags: Flags,
    /// The types of `extern` blocks declared so far.
    opaque_count: usize,
    /// The functions of `extern` blocks.
    externs: Vec<ExternInfo>,
    /// The module's exported functions, in order.
    exported: Vec<FnId>,
    diagnostics: Vec<Diagnostic>,
    scopes: Scopes,
    types: HashMap<String, TypeDef>,
    structs: Vec<StructDef>,
    fns: Vec<FnSig>,
    /// Return type of the function being checked; `None` when not annotated.
    ret: Option<(Ty, Option<Span>)>,
    /// Types of the values returned so far, to infer a missing return type.
    returned: Vec<Ty>,
    /// Type of each expression checked so far.
    expr_types: HashMap<ExprId, Ty>,
    /// The binding each name expression resolves to.
    resolved: HashMap<ExprId, usize>,
    /// The arrow functions being checked, innermost last: each one's
    /// expression, how many bindings existed when it began, so that a name
    /// it reads among those is one it captures, and whether it is a value
    /// (decision 0026).
    arrows: Vec<(ExprId, usize, bool)>,
    /// The arrow functions checked as values, not given in place.
    value_arrows: HashSet<ExprId>,
    /// See [`Analysis::captures`].
    captures: HashMap<ExprId, Vec<(Symbol, usize)>>,
    /// See [`Analysis::escaping`].
    escaping: HashSet<ExprId>,
    /// The options narrowed to their value now, with the type of the option,
    /// and every name read so (decision 0028, option 2e).
    narrowed_now: HashMap<usize, Ty>,
    narrowed: HashSet<ExprId>,
    /// The fields narrowed now, `child.parent` in the block of
    /// `if (child.parent.isSome())`: a binding, the fields' names from it,
    /// and the type of the option's value (finding F115).
    narrowed_fields: Vec<(usize, Vec<Symbol>, Ty)>,
    /// See [`Analysis::changed`].
    changed: HashSet<ExprId>,
    /// See [`Analysis::mutations`].
    mutations: Vec<(usize, Span)>,
    /// See [`Analysis::parts`].
    parts: HashMap<usize, bool>,
    /// What the names a pattern gives now are a part of a shared value.
    giving_shared: bool,
    /// See [`ExportedTypes::changed`].
    changed_types: HashSet<usize>,
    /// The places written with `&`, and where, but the `inout` arguments.
    marked: HashMap<ExprId, Span>,
    /// See [`Analysis::constants`].
    constants: HashMap<ExprId, f64>,
    /// See [`Analysis::walked`].
    walked: HashSet<ExprId>,
    /// See [`Analysis::math_calls`].
    math_calls: HashSet<ExprId>,
    /// See [`Analysis::json_calls`].
    json_calls: HashMap<ExprId, JsonCall>,
    /// See [`Analysis::time_calls`].
    time_calls: HashMap<ExprId, TimeCall>,
    /// The `const`s an integer division initialised, by binding: that
    /// division (decision 0034, option d1, prototype).
    int_divisions: HashMap<usize, ExprId>,
    /// The `const` bindings read from an element of an array, with the text
    /// of that element: a copy, which changing would leave the element as it
    /// was (F122).
    element_copies: HashMap<usize, String>,
    /// The binding each variable or parameter declares, by the start of its name.
    declared: HashMap<u32, usize>,
    /// See [`Analysis::moves`].
    moves: HashSet<ExprId>,
    enums: Vec<EnumDef>,
    /// The type parameters of the declaration being checked.
    generics: Vec<GenericParam>,
    struct_instances: generics::Instances<StructId>,
    enum_instances: generics::Instances<EnumId>,
    /// See [`Analysis::calls`].
    calls: HashMap<ExprId, (FnId, Vec<Ty>)>,
    /// See [`Analysis::written`].
    written: HashMap<(u32, u32), Ty>,
    /// Whether every generic structure and enumeration has its fields.
    templates_ready: bool,
    /// Where an endless instantiation was reported, once each.
    endless_reported: HashSet<u32>,
    /// The type aliases, resolved when first used.
    aliases: Vec<methods::AliasDef<'a>>,
    /// The interfaces, with the methods they require.
    interfaces: Vec<methods::InterfaceDef>,
    /// The methods of each type, by its generic template and their name.
    methods: HashMap<(methods::TypeKey, String), FnId>,
    /// The interfaces each type implements.
    implements: HashSet<(methods::TypeKey, usize)>,
    /// See [`Analysis::method_calls`]; the receiver of an interface's method.
    method_calls: HashMap<ExprId, methods::Target>,
    /// The type `Self` names here: the type of the `impl`, or the type that
    /// meets the interface whose methods are being declared.
    self_ty: Option<Ty>,
    /// The generic structure of each size of tuple.
    tuple_templates: HashMap<usize, StructId>,
}

/// An enumeration's variants, in order, each with the types of its data.
struct EnumDef {
    name: String,
    variants: Vec<(String, Vec<Ty>)>,
    generics: Vec<GenericParam>,
    origin: Option<(EnumId, Vec<Ty>)>,
    span: Span,
}

impl<'a> Checker<'a> {
    /// Every rule, each pass after the ones it relies on.
    fn rules(&mut self, managed: bool) {
        self.module();
        self.stray_marks();
        // Resources need correct types too: each must have exactly one owner.
        if self.diagnostics.is_empty() && managed {
            resources::Resources::new(self).module();
        }
        if self.diagnostics.is_empty() {
            self.untyped();
        }
        // Ownership needs correct types: one wrong type would give false moves.
        // A managed module has none: its values are the garbage collector's.
        if self.diagnostics.is_empty() && !managed {
            owner::Owner::new(self).module();
        }
    }

    fn new(ast: &'a Ast, source: &'a str, context: &'a Context) -> Self {
        let mut types = HashMap::new();
        for int in IntTy::ALL {
            types.insert(int.name().to_owned(), TypeDef::Plain(Ty::Int(int)));
        }
        for float in [FloatTy::F32, FloatTy::F64] {
            types.insert(float.name().to_owned(), TypeDef::Plain(Ty::Float(float)));
        }
        // Decision 0039: a duration and an instant, numbers of milliseconds.
        for float in [FloatTy::Duration, FloatTy::Instant] {
            types.insert(float.name().to_owned(), TypeDef::Plain(Ty::Float(float)));
        }
        // Decision 0078, prototype: vectors written by hand.
        for v in ty::VecTy::ALL {
            types.insert(v.name().to_owned(), TypeDef::Plain(Ty::Vector(v)));
        }
        types.insert("bool".to_owned(), TypeDef::Plain(Ty::Bool));
        types.insert("String".to_owned(), TypeDef::Plain(Ty::String));
        types.insert("void".to_owned(), TypeDef::Plain(Ty::Void));
        types.insert("Array".to_owned(), TypeDef::Array);
        types.insert("Map".to_owned(), TypeDef::Map);
        types.insert("Set".to_owned(), TypeDef::Set);
        types.insert("Option".to_owned(), TypeDef::Option);
        types.insert("Result".to_owned(), TypeDef::Result);
        // Decision 0032's `Rc<T>`.
        types.insert("Rc".to_owned(), TypeDef::Rc);
        // Managed only, each refused in an owned module.
        types.insert("number".to_owned(), TypeDef::Number);
        types.insert("Promise".to_owned(), TypeDef::Promise);
        // The browser's types, managed only; a structure of the module with
        // the same name replaces one.
        for h in browser::Host::ALL {
            types.insert(h.name().to_owned(), TypeDef::Host(h));
        }
        Self {
            ast,
            source,
            managed: context.managed,
            imports: &context.imports,
            imported_types: HashMap::new(),
            homes: HashMap::new(),
            imported_methods: HashMap::new(),
            javascript_fns: Vec::new(),
            methods_to_import: Vec::new(),
            requests: Vec::new(),
            answers: HashMap::new(),
            request_of: HashMap::new(),
            imported_names: HashSet::new(),
            path: &context.path,
            own_types: HashSet::new(),
            flags: Flags::default(),
            opaque_count: 0,
            externs: Vec::new(),
            exported: Vec::new(),
            diagnostics: Vec::new(),
            scopes: Scopes::default(),
            types,
            structs: Vec::new(),
            fns: Vec::new(),
            ret: None,
            returned: Vec::new(),
            expr_types: HashMap::new(),
            resolved: HashMap::new(),
            arrows: Vec::new(),
            value_arrows: HashSet::new(),
            captures: HashMap::new(),
            escaping: HashSet::new(),
            narrowed_now: HashMap::new(),
            narrowed: HashSet::new(),
            narrowed_fields: Vec::new(),
            changed: HashSet::new(),
            mutations: Vec::new(),
            parts: HashMap::new(),
            giving_shared: false,
            changed_types: HashSet::new(),
            marked: HashMap::new(),
            math_calls: HashSet::new(),
            walked: HashSet::new(),
            constants: HashMap::new(),
            json_calls: HashMap::new(),
            time_calls: HashMap::new(),
            int_divisions: HashMap::new(),
            element_copies: HashMap::new(),
            declared: HashMap::new(),
            moves: HashSet::new(),
            enums: Vec::new(),
            generics: Vec::new(),
            struct_instances: HashMap::new(),
            enum_instances: HashMap::new(),
            calls: HashMap::new(),
            written: HashMap::new(),
            templates_ready: false,
            endless_reported: HashSet::new(),
            aliases: Vec::new(),
            interfaces: Vec::new(),
            methods: HashMap::new(),
            implements: HashSet::new(),
            method_calls: HashMap::new(),
            self_ty: None,
            tuple_templates: HashMap::new(),
        }
    }

    fn report(&mut self, diagnostic: Diagnostic) {
        self.diagnostics.push(diagnostic);
    }

    fn name(&self, symbol: Symbol) -> &'a str {
        self.ast.name(symbol)
    }

    fn slice(&self, span: Span) -> &'a str {
        let start = usize::try_from(span.start).unwrap_or(0);
        let end = usize::try_from(span.end).unwrap_or(0);
        self.source.get(start..end).unwrap_or("")
    }

    /// Declares a binding, reporting duplicates and shadowing.
    fn declare(&mut self, symbol: Symbol, span: Option<Span>, kind: Kind, ty: Ty) {
        let name = self.name(symbol).to_owned();
        let binding = Binding {
            symbol,
            name: name.clone(),
            span,
            kind,
            ty,
            used: false,
        };
        let outcome = self.scopes.declare(binding);
        let Some(span) = span else { return };
        self.declared
            .insert(span.start, self.scopes.bindings.len().saturating_sub(1));
        match outcome {
            Declared::Ok => {}
            Declared::Duplicate(previous) => {
                // The first one is now unreachable: do not also report it unused.
                if let Some(first) = self.scopes.bindings.get_mut(previous) {
                    first.used = true;
                }
                let previous = self.scopes.bindings.get(previous).and_then(|b| b.span);
                self.report(match previous {
                    Some(previous) => errors::duplicate(span, &name, previous),
                    None => errors::shadowing(span, &name, None),
                });
            }
            Declared::Shadows(previous) => {
                let previous = self.scopes.bindings.get(previous).and_then(|b| b.span);
                self.report(errors::shadowing(span, &name, previous));
            }
        }
    }

    /// A name read or assigned inside arrow functions: a variable or a
    /// parameter declared around one is one it captures (decision 0026). In
    /// an owned module, an arrow function used as a value copies what it
    /// captures when it is made, so it cannot capture what can change after:
    /// a `let`, or an `inout` parameter (`E0251`).
    fn capture(&mut self, index: usize, span: Span) {
        let Some(binding) = self.scopes.bindings.get(index) else {
            return;
        };
        let changing = match binding.kind {
            Kind::Local { mutable, .. } => mutable.then_some("let"),
            Kind::Param { convention, .. } => (convention == Convention::Inout).then_some("inout"),
            Kind::Pattern => None,
            _ => return,
        };
        let (symbol, name) = (binding.symbol, binding.name.clone());
        let mut refused = false;
        for &(arrow, start, value) in &self.arrows {
            if index >= start {
                continue;
            }
            let captured = self.captures.entry(arrow).or_default();
            if !captured.contains(&(symbol, index)) {
                captured.push((symbol, index));
                refused |= value && !self.managed && changing.is_some();
            }
        }
        if refused && let Some(kind) = changing {
            self.report(errors::closure_capture(span, &name, kind));
        }
    }

    /// Closes a scope, reporting every variable and parameter never read.
    fn pop_scope(&mut self) {
        for index in self.scopes.pop() {
            let Some(binding) = self.scopes.bindings.get(index) else {
                continue;
            };
            if binding.used || !binding.must_be_used() {
                continue;
            }
            if let Some(span) = binding.span {
                let parameter = matches!(binding.kind, Kind::Param { .. });
                let d = errors::unused(span, &binding.name, parameter);
                self.report(d);
            }
        }
    }

    // --- Module -------------------------------------------------------------

    fn module(&mut self) {
        self.scopes.push();
        let some = self.ast.interner_symbol("Some");
        let none = self.ast.interner_symbol("None");
        if let Some(symbol) = some {
            self.declare(symbol, None, Kind::Some, Ty::Error);
        }
        if let Some(symbol) = none {
            self.declare(symbol, None, Kind::None, Ty::Option(Box::new(Ty::Error)));
        }
        for (text, kind) in [("Ok", Kind::Ok), ("Err", Kind::Err)] {
            if let Some(symbol) = self.ast.interner_symbol(text) {
                self.declare(symbol, None, kind, Ty::Error);
            }
        }

        // Structures, enumerations, aliases and interfaces first, so that any
        // signature can name them.
        let items = &self.ast.items;
        // Interfaces before all, as constraints of the type parameters below.
        for item in items {
            if let ItemKind::Interface(decl) = &item.kind {
                self.register_interface(decl);
            }
        }
        for item in items {
            match &item.kind {
                ItemKind::Struct(decl) => self.register_struct(decl),
                ItemKind::Enum(decl) => self.register_enum(decl),
                ItemKind::Alias(decl) => self.register_alias(decl),
                ItemKind::Extern(decl) => self.extern_types(decl),
                _ => {}
            }
        }
        // The structures and enumerations a managed module imports by name,
        // before any signature or field names them (decision 0021).
        self.own_types = self
            .structs
            .iter()
            .map(|s| s.name.clone())
            .chain(self.enums.iter().map(|e| e.name.clone()))
            .collect();
        // Its functions and constants too: an imported name may be none of
        // them (decision 0022).
        for item in items {
            match &item.kind {
                ItemKind::Fn(decl) if decl.impl_of.is_none() => {
                    self.own_types
                        .insert(self.name(decl.name.symbol).to_owned());
                }
                ItemKind::Global(local) => {
                    self.own_types
                        .insert(self.name(local.name.symbol).to_owned());
                }
                _ => {}
            }
        }
        for item in items {
            if let ItemKind::Import(decl) = &item.kind {
                self.import_types(decl);
            }
        }
        for item in items {
            match &item.kind {
                ItemKind::Struct(decl) => self.struct_fields(decl),
                ItemKind::Enum(decl) => self.enum_variants(decl),
                _ => {}
            }
        }
        self.templates_done();
        // Every alias, used or not, so that one containing itself is reported.
        for index in 0..self.aliases.len() {
            self.alias_type(index);
        }
        for item in items {
            if let ItemKind::Interface(decl) = &item.kind {
                self.interface_methods(decl);
            }
        }
        // Functions and methods, in the order of [`Ast::functions`].
        for item in items {
            match &item.kind {
                ItemKind::Fn(decl) => {
                    self.register_fn(decl, None);
                }
                ItemKind::Impl(decl) => self.register_impl(decl),
                _ => {}
            }
        }
        // Imported types' methods, after this file's own (decision 0059).
        self.import_pending_methods();
        for item in items {
            if let ItemKind::Impl(decl) = &item.kind {
                self.check_implementation(decl);
            }
        }
        for item in items {
            match &item.kind {
                ItemKind::Import(decl) => self.import(decl, item.span),
                ItemKind::Extern(decl) => self.extern_fns(decl, item.span),
                _ => {}
            }
        }
        for item in items {
            if let ItemKind::Global(local) = &item.kind {
                self.global(local);
            }
        }
        for (index, decl) in self.ast.functions().into_iter().enumerate() {
            self.fn_body(decl, FnId(index));
        }
        self.pop_scope();
    }

    fn register_struct(&mut self, decl: &StructDecl) {
        let name = self.name(decl.name.symbol).to_owned();
        let id = StructId(self.structs.len());
        let generics = self.generic_params(&decl.generics);
        let def = if generics.is_empty() {
            TypeDef::Plain(Ty::Struct(id, name.clone()))
        } else {
            TypeDef::Generic(Template::Struct(id), generics.len())
        };
        self.structs.push(StructDef {
            name: name.clone(),
            fields: Vec::new(),
            generics,
            origin: None,
            span: decl.name.span,
        });
        // A type of the module takes the place of a built-in one of that name.
        self.types.insert(name.clone(), def);
        self.declare(
            decl.name.symbol,
            Some(decl.name.span),
            Kind::Struct(id),
            Ty::Struct(id, name),
        );
    }

    fn register_enum(&mut self, decl: &EnumDecl) {
        let name = self.name(decl.name.symbol).to_owned();
        let id = EnumId(self.enums.len());
        let generics = self.generic_params(&decl.generics);
        let def = if generics.is_empty() {
            TypeDef::Plain(Ty::Enum(id, name.clone()))
        } else {
            TypeDef::Generic(Template::Enum(id), generics.len())
        };
        self.enums.push(EnumDef {
            name: name.clone(),
            variants: Vec::new(),
            generics,
            origin: None,
            span: decl.name.span,
        });
        self.types.insert(name.clone(), def);
        self.declare(
            decl.name.symbol,
            Some(decl.name.span),
            Kind::Enum(id),
            Ty::Enum(id, name),
        );
    }

    /// The variants of an enumeration, each name once.
    fn enum_variants(&mut self, decl: &EnumDecl) {
        let name = self.name(decl.name.symbol);
        let Some(index) = self.enums.iter().position(|e| e.name == name) else {
            return;
        };
        self.generics = self
            .enums
            .get(index)
            .map(|e| e.generics.clone())
            .unwrap_or_default();
        let mut seen: Vec<(Symbol, Span)> = Vec::new();
        let mut variants = Vec::new();
        for variant in &decl.variants {
            if let Some((_, previous)) = seen.iter().find(|(s, _)| *s == variant.name.symbol) {
                let d =
                    errors::duplicate(variant.name.span, self.name(variant.name.symbol), *previous);
                self.report(d);
                continue;
            }
            seen.push((variant.name.symbol, variant.name.span));
            let fields = variant
                .fields
                .iter()
                .map(|t| self.resolve_type(t))
                .collect();
            variants.push((self.name(variant.name.symbol).to_owned(), fields));
        }
        if let Some(def) = self.enums.get_mut(index) {
            def.variants = variants;
        }
        self.generics.clear();
    }

    /// The variants of a type that has some: an enumeration, or an option
    /// (`None`, `Some(value)`).
    pub(crate) fn variants_of(&self, ty: &Ty) -> Option<Vec<(String, Vec<Ty>)>> {
        match ty {
            Ty::Enum(id, _) => self.enums.get(id.0).map(|e| e.variants.clone()),
            Ty::Option(inner) => Some(vec![
                ("None".to_owned(), Vec::new()),
                ("Some".to_owned(), vec![(**inner).clone()]),
            ]),
            Ty::Result(ok, err) => Some(vec![
                ("Ok".to_owned(), vec![(**ok).clone()]),
                ("Err".to_owned(), vec![(**err).clone()]),
            ]),
            _ => None,
        }
    }

    fn struct_fields(&mut self, decl: &StructDecl) {
        let name = self.name(decl.name.symbol);
        let Some(index) = self.structs.iter().position(|s| s.name == name) else {
            return;
        };
        self.generics = self
            .structs
            .get(index)
            .map(|s| s.generics.clone())
            .unwrap_or_default();
        let mut seen: Vec<(Symbol, Span)> = Vec::new();
        let mut fields = Vec::new();
        for field in &decl.fields {
            if let Some((_, previous)) = seen.iter().find(|(s, _)| *s == field.name.symbol) {
                let d = errors::duplicate(field.name.span, self.name(field.name.symbol), *previous);
                self.report(d);
                continue;
            }
            seen.push((field.name.symbol, field.name.span));
            let ty = self.resolve_type(&field.ty);
            fields.push((self.name(field.name.symbol).to_owned(), ty));
        }
        if let Some(def) = self.structs.get_mut(index) {
            def.fields = fields;
        }
        self.generics.clear();
    }

    /// A function's signature; a method's, with the type of its `impl`, is
    /// not a name of the module but a member of that type.
    fn register_fn(&mut self, decl: &FnDecl, self_ty: Option<&Ty>) -> FnId {
        self.generics = self.generic_params(&decl.generics);
        self.self_ty = self_ty.cloned();
        if decl.exported && !self.generics.is_empty() {
            let name = self.name(decl.name.symbol);
            self.report(errors::generic_export(decl.name.span, name));
        }
        let params: Vec<Ty> = decl.params.iter().map(|p| self.value_type(&p.ty)).collect();
        let ret = match &decl.ret {
            Some(ty) => self.value_type(ty),
            // Unannotated: `void`, unless it returns a value (reported in the body).
            None if returns_value(&decl.body.stmts) => Ty::Error,
            None => Ty::Void,
        };
        let name = self.name(decl.name.symbol).to_owned();
        // JavaScript would call it with functions whose values go unchecked.
        if decl.exported
            && params
                .iter()
                .chain(std::iter::once(&ret))
                .any(|t| self.holds_function(t))
        {
            self.report(errors::arrow_export(decl.name.span, &name));
        }
        let id = FnId(self.fns.len());
        self.fns.push(FnSig {
            name: name.clone(),
            name_span: decl.name.span,
            generics: std::mem::take(&mut self.generics),
            params,
            ret,
            conventions: decl.params.iter().map(|p| p.convention).collect(),
            self_ty: self.self_ty.take(),
            has_self: decl.has_self(),
        });
        if decl.exported && decl.impl_of.is_none() {
            self.exported.push(id);
        }
        if decl.impl_of.is_none() {
            self.declare(
                decl.name.symbol,
                Some(decl.name.span),
                Kind::Fn(id),
                Ty::Fn(id, name),
            );
        }
        id
    }

    fn global(&mut self, local: &Local) {
        let ty = self.local_type(local);
        // A constant, and in an owned module a variable too, which is set
        // before any call (decision 0023).
        if (!local.mutable || !self.managed)
            && let Some(init) = local.init
        {
            self.check_constant(init);
        }
        self.declare(
            local.name.symbol,
            Some(local.name.span),
            Kind::Global {
                mutable: local.mutable,
                keyword: local.keyword,
            },
            ty,
        );
    }

    /// What the body of a function returns: for an `async` one, the `T` of
    /// the `Promise<T>` it declares.
    fn async_result(
        &mut self,
        decl: &FnDecl,
        ret: Option<Ty>,
        ret_span: Option<Span>,
    ) -> Option<Ty> {
        if !decl.is_async {
            return ret;
        }
        if !self.managed {
            self.report(errors::managed_only(decl.name.span, "async"));
        }
        match ret {
            Some(Ty::Promise(inner)) => Some(*inner),
            Some(Ty::Error) | None => ret,
            Some(other) => {
                if let Some(span) = ret_span {
                    let want = Ty::Promise(Box::new(other.clone()));
                    self.report(errors::mismatch(span, &want, &other, None));
                }
                Some(Ty::Error)
            }
        }
    }

    /// A managed module has no owners: nothing is given with `sink`. A value
    /// JavaScript shares, an array, a map, a set or a structure, may be
    /// `inout`, which says the function changes it for its caller; one it
    /// copies, a number, a string or an option, cannot be.
    fn managed_conventions(&mut self, decl: &FnDecl, id: FnId) {
        // Decision 0081: `@frame` is proved on an owned module's memory;
        // a managed module's belongs to the garbage collector (finding F367).
        for attribute in &decl.attributes {
            if self.name(attribute.symbol) == "frame" {
                self.report(errors::owned_only(attribute.span, "frame"));
            }
        }
        let types = self
            .fns
            .get(id.0)
            .map(|f| f.params.clone())
            .unwrap_or_default();
        for (i, param) in decl.params.iter().enumerate() {
            let shared = matches!(
                types.get(i),
                Some(Ty::Array(_) | Ty::Map(..) | Ty::Set(_) | Ty::Struct(..) | Ty::Error)
            );
            let what = match param.convention {
                Convention::Let => continue,
                Convention::Inout if shared => continue,
                Convention::Inout => "inout",
                Convention::Sink => "sink",
            };
            self.report(errors::owned_only(param.name.span, what));
        }
    }

    fn fn_body(&mut self, decl: &FnDecl, id: FnId) {
        let (ret, ret_span) = match (&decl.ret, self.fns.get(id.0)) {
            (Some(ty), Some(sig)) => (Some(sig.ret.clone()), Some(ty.span)),
            _ => (None, None),
        };
        self.flags.in_async = decl.is_async;
        let ret = self.async_result(decl, ret, ret_span);
        if self.managed {
            self.managed_conventions(decl, id);
        }
        self.ret = ret.clone().map(|t| (t, ret_span));
        self.returned.clear();
        self.generics = self
            .fns
            .get(id.0)
            .map(|s| s.generics.clone())
            .unwrap_or_default();
        self.self_ty = self.fns.get(id.0).and_then(|s| s.self_ty.clone());

        self.scopes.push();
        let param_types: Vec<Ty> = self
            .fns
            .get(id.0)
            .map(|s| s.params.clone())
            .unwrap_or_default();
        for (param, ty) in decl.params.iter().zip(param_types) {
            // `inout` is written before `self`, and before the type of the others.
            let type_start = if param.is_self {
                param.name.span.start
            } else {
                param.ty.span.start
            };
            let kind = Kind::Param {
                convention: param.convention,
                type_start,
            };
            self.declare(param.name.symbol, Some(param.name.span), kind, ty);
        }
        self.block(&decl.body.stmts);
        self.pop_scope();

        let name = self.name(decl.name.symbol);
        match (ret, ret_span) {
            (Some(ret), Some(ret_span)) => {
                let returns = !matches!(ret, Ty::Void | Ty::Error);
                if returns && !always_returns(self.ast, &decl.body.stmts) {
                    let end = decl.body.span.end;
                    let closing = Span::new(end.saturating_sub(1), end);
                    self.report(errors::missing_return(closing, name, &ret, ret_span));
                }
            }
            _ => {
                if decl.exported || !self.returned.is_empty() {
                    let inferred = self
                        .returned
                        .iter()
                        .find(|t| !matches!(t, Ty::Error))
                        .cloned()
                        .map_or(Ty::Void, Ty::defaulted);
                    let at = decl.params_span.end;
                    let d = errors::missing_return_type(
                        decl.name.span,
                        name,
                        decl.exported,
                        at,
                        &inferred,
                    );
                    self.report(d);
                }
            }
        }
        self.ret = None;
        self.flags.in_async = false;
        self.generics.clear();
        self.self_ty = None;
    }

    /// An `export`ed structure or enumeration of imported module `index`,
    /// by name: whether it is an enumeration, and its index there.
    fn exported_type(&self, index: usize, name: &str) -> Option<(bool, usize)> {
        let types = &self.imports.get(index)?.types;
        types
            .structs
            .iter()
            .position(|(n, _, exported, _)| *exported && n == name)
            .map(|i| (false, i))
            .or_else(|| {
                types
                    .enums
                    .iter()
                    .position(|(n, _, exported, _)| *exported && n == name)
                    .map(|i| (true, i))
            })
    }

    /// `import { Rect } from "./shapes.peras"`: each exported structure or
    /// enumeration named, taken in as the module's own, under its name
    /// (decision 0021). Functions are imported after.
    fn import_types(&mut self, decl: &ImportDecl) {
        let found = self.imports.iter().position(|m| m.from == decl.from);
        // A module that was not found or does not check, or a managed one in
        // an owned module.
        let read = found
            .filter(|_| self.managed || !decl.from.ends_with(".apeiron"))
            .and_then(|index| Some((index, self.imports.get(index)?.functions.clone()?)));
        let Some((index, functions)) = read else {
            for name in &decl.names {
                self.import_unread(name);
            }
            return;
        };
        for name in &decl.names {
            let text = self.name(name.symbol).to_owned();
            // A generic, not importable yet: reported with the functions.
            if self
                .imports
                .get(index)
                .is_some_and(|m| m.types.pending.contains(&text))
            {
                self.import_unread(name);
                continue;
            }
            // A generic structure or enumeration, made again here for each
            // type it is used with (decision 0059, step (b), b1); not in a
            // managed module, which compiles to JavaScript.
            if let Some(place) = self
                .exported_template(index, &text)
                .filter(|_| !self.managed)
            {
                if !self.imported_names.insert(text.clone()) {
                    self.report(errors::import(name.span, "clash", &text));
                    continue;
                }
                if let Some(id) = self.import_template(index, place, name.span) {
                    let (template, kind, ty) = if place.0 {
                        (
                            Template::Enum(EnumId(id)),
                            Kind::Enum(EnumId(id)),
                            Ty::Enum(EnumId(id), text.clone()),
                        )
                    } else {
                        (
                            Template::Struct(StructId(id)),
                            Kind::Struct(StructId(id)),
                            Ty::Struct(StructId(id), text.clone()),
                        )
                    };
                    let count = self.template_params(place.0, id);
                    self.types.insert(text, TypeDef::Generic(template, count));
                    self.declare(name.symbol, Some(name.span), kind, ty);
                }
                continue;
            }
            let Some((is_enum, at)) = self.exported_type(index, &text) else {
                if functions.iter().all(|f| f.name != text) {
                    self.import_unread(name);
                }
                continue;
            };
            if !self.imported_names.insert(text.clone()) {
                self.report(errors::import(name.span, "clash", &text));
                continue;
            }
            let reported = self.diagnostics.len();
            let ty = if is_enum {
                self.import_enum(index, at, name.span)
            } else {
                self.import_struct(index, at, name.span)
            };
            let Some(ty) = ty else {
                if self.diagnostics.len() == reported {
                    self.report(errors::import(name.span, "signature", &text));
                }
                continue;
            };
            let kind = match &ty {
                Ty::Enum(id, _) => Kind::Enum(*id),
                Ty::Struct(id, _) => Kind::Struct(*id),
                _ => continue,
            };
            self.types.insert(text, TypeDef::Plain(ty.clone()));
            self.declare(name.symbol, Some(name.span), kind, ty);
        }
    }

    /// A name whose import is refused, with the functions: known all the same,
    /// of a type nothing more is said of, so that one mistake gives one error
    /// and not one at each use (finding F450).
    fn import_unread(&mut self, name: &Ident) {
        let text = self.name(name.symbol).to_owned();
        if self.own_types.contains(&text) || self.scopes.lookup(name.symbol).is_some() {
            return;
        }
        self.types.insert(text, TypeDef::Plain(Ty::Error));
        let kind = Kind::Global {
            mutable: true,
            keyword: name.span,
        };
        self.declare(name.symbol, Some(name.span), kind, Ty::Error);
    }

    /// A type of imported module `index`, as this module knows it: each
    /// structure or enumeration taken in once. `None` for what does not cross:
    /// a function, a type of the browser, a generic structure.
    fn import_ty(&mut self, index: usize, ty: &Ty, at: Span) -> Option<Ty> {
        let inner = |this: &mut Self, t: &Ty| this.import_ty(index, t, at).map(Box::new);
        Some(match ty {
            // A type parameter, of a generic type's method or field, too.
            Ty::Int(_) | Ty::Float(_) | Ty::Bool | Ty::String | Ty::Void | Ty::Param(..) => {
                ty.clone()
            }
            Ty::Array(t) => Ty::Array(inner(self, t)?),
            Ty::Option(t) => Ty::Option(inner(self, t)?),
            Ty::Set(t) => Ty::Set(inner(self, t)?),
            Ty::Map(a, b) => Ty::Map(inner(self, a)?, inner(self, b)?),
            Ty::Result(a, b) => Ty::Result(inner(self, a)?, inner(self, b)?),
            Ty::Struct(id, _) => {
                let origin = self
                    .imports
                    .get(index)
                    .and_then(|m| m.types.struct_origins.get(id.0).cloned().flatten());
                match origin {
                    // An instance of a generic structure: made here from the
                    // template, with these arguments (decision 0059, b1).
                    Some((template, args)) => {
                        let template = self.import_template(index, (false, template), at)?;
                        let args: Option<Vec<Ty>> =
                            args.iter().map(|a| self.import_ty(index, a, at)).collect();
                        self.struct_instance(StructId(template), args?)
                    }
                    None => self.import_struct(index, id.0, at)?,
                }
            }
            Ty::Enum(id, _) => {
                let origin = self
                    .imports
                    .get(index)
                    .and_then(|m| m.types.enum_origins.get(id.0).cloned().flatten());
                match origin {
                    Some((template, args)) => {
                        let template = self.import_template(index, (true, template), at)?;
                        let args: Option<Vec<Ty>> =
                            args.iter().map(|a| self.import_ty(index, a, at)).collect();
                        self.enum_instance(EnumId(template), args?)
                    }
                    None => self.import_enum(index, id.0, at)?,
                }
            }
            // Between managed modules, JavaScript on both sides: what only a
            // managed module holds crosses too (decision 0080).
            Ty::Promise(t) if self.imports_managed(index) => Ty::Promise(inner(self, t)?),
            Ty::Rc(t) if self.imports_managed(index) => Ty::Rc(inner(self, t)?),
            Ty::Callback(params, ret) if self.imports_managed(index) => {
                let params: Option<Vec<Ty>> = params
                    .iter()
                    .map(|t| self.import_ty(index, t, at))
                    .collect();
                Ty::Callback(params?, inner(self, ret)?)
            }
            Ty::Host(_) | Ty::Vector(_) if self.imports_managed(index) => ty.clone(),
            _ => return None,
        })
    }

    /// Whether the module `index` imports is managed: JavaScript, as this
    /// one (decision 0080).
    fn imports_managed(&self, index: usize) -> bool {
        self.imports
            .get(index)
            .is_some_and(|m| m.from.ends_with(".apeiron"))
    }

    /// What the managed modules it imports change in place is changed for this
    /// one too, which may share what it gives them (decision 0080).
    fn import_changes(&mut self) {
        for (index, module) in self.imports.iter().enumerate() {
            if !self.imports_managed(index) {
                continue;
            }
            for &number in &module.types.changed {
                let at = if number >= SHARED { SHARED } else { 0 };
                let Some((name, _, _, home)) = module.types.structs.get(number - at) else {
                    self.changed_types.insert(number);
                    continue;
                };
                let key = (Self::home_of(index, home.clone()), false, name.clone());
                if let Some(id) = self.imported_types.get(&key) {
                    self.changed_types.insert(at + id);
                }
            }
        }
    }

    /// The generic structure or enumeration `name` imported module `index`
    /// lets an `import` name: whether it is an enumeration, and its index
    /// there (decision 0059, step (b), b1).
    fn exported_template(&self, index: usize, name: &str) -> Option<(bool, usize)> {
        let types = &self.imports.get(index)?.types;
        types
            .templates
            .iter()
            .find(|t| {
                t.exported
                    && if t.enumeration {
                        types.enums.get(t.at).is_some_and(|e| e.0 == name)
                    } else {
                        types.structs.get(t.at).is_some_and(|s| s.0 == name)
                    }
            })
            .map(|t| (t.enumeration, t.at))
    }

    /// The count of type parameters of the generic structure or enumeration
    /// `id` here.
    fn template_params(&self, enumeration: bool, id: usize) -> usize {
        if enumeration {
            self.enums.get(id).map_or(0, |e| e.generics.len())
        } else {
            self.structs.get(id).map_or(0, |s| s.generics.len())
        }
    }

    /// The generic structure or enumeration at `(enumeration, at)` in
    /// imported module `index`, taken in once as a template of this module,
    /// its fields or variants written with its type parameters, its methods
    /// taken in after this module's own functions (decision 0059, step (b),
    /// b1); its index here.
    fn import_template(
        &mut self,
        index: usize,
        (enumeration, at): (bool, usize),
        span: Span,
    ) -> Option<usize> {
        let module = self.imports.get(index)?;
        let template = module
            .types
            .templates
            .iter()
            .find(|t| t.enumeration == enumeration && t.at == at)?
            .clone();
        let (name, home) = if enumeration {
            let e = module.types.enums.get(at)?;
            (e.0.clone(), e.3.clone())
        } else {
            let s = module.types.structs.get(at)?;
            (s.0.clone(), s.3.clone())
        };
        let home = Self::home_of(index, home);
        let key = (home.clone(), enumeration, name.clone());
        if let Some(&id) = self.imported_types.get(&key) {
            return Some(id);
        }
        if self.own_types.contains(&name) {
            self.report(errors::import(span, "clash", &name));
            return None;
        }
        let generics: Vec<GenericParam> = template
            .params
            .iter()
            .map(|p| GenericParam {
                name: p.clone(),
                span,
                bounds: Vec::new(),
                interfaces: Vec::new(),
                unknown: false,
                insert_at: span.end,
            })
            .collect();
        let params: Vec<Ty> = template
            .params
            .iter()
            .enumerate()
            .map(|(i, p)| Ty::Param(u32::try_from(i).unwrap_or(u32::MAX), p.clone()))
            .collect();
        let id = if enumeration {
            let id = self.enums.len();
            self.enums.push(EnumDef {
                name: name.clone(),
                variants: Vec::new(),
                generics,
                origin: None,
                span,
            });
            id
        } else {
            let id = self.structs.len();
            self.structs.push(StructDef {
                name: name.clone(),
                fields: Vec::new(),
                generics,
                origin: None,
                span,
            });
            id
        };
        self.imported_types.insert(key, id);
        self.homes.insert((enumeration, id), home);
        let module = self.imports.get(index)?;
        if enumeration {
            let variants = module.types.enums.get(at)?.1.clone();
            let mut taken = Vec::with_capacity(variants.len());
            for (variant, fields) in &variants {
                let fields: Option<Vec<Ty>> = fields
                    .iter()
                    .map(|t| self.import_ty(index, t, span))
                    .collect();
                taken.push((variant.clone(), fields?));
            }
            if let Some(def) = self.enums.get_mut(id) {
                def.variants = taken;
            }
            let owner = self.enum_instance(EnumId(id), params);
            self.methods_to_import
                .push((index, (true, at), owner, span));
        } else {
            let fields = module.types.structs.get(at)?.1.clone();
            let mut taken = Vec::with_capacity(fields.len());
            for (field, ty) in &fields {
                taken.push((field.clone(), self.import_ty(index, ty, span)?));
            }
            if let Some(def) = self.structs.get_mut(id) {
                def.fields = taken;
            }
            let owner = self.struct_instance(StructId(id), params);
            self.methods_to_import
                .push((index, (false, at), owner, span));
        }
        Some(id)
    }

    /// The file a type of imported module `index` comes from: the one it
    /// names, or, when the driver gave none, the import itself.
    fn home_of(index: usize, home: String) -> String {
        if home.is_empty() {
            format!("#{index}")
        } else {
            home
        }
    }

    /// Structure `at` of imported module `index`, taken in once; a name the
    /// module declares itself is reported, two types of one name being two.
    fn import_struct(&mut self, index: usize, at: usize, span: Span) -> Option<Ty> {
        let (name, fields, _, home) = self.imports.get(index)?.types.structs.get(at)?.clone();
        let home = Self::home_of(index, home);
        let key = (home.clone(), false, name.clone());
        if let Some(&id) = self.imported_types.get(&key) {
            return Some(Ty::Struct(StructId(id), name));
        }
        if self.own_types.contains(&name) {
            self.report(errors::import(span, "clash", &name));
            return None;
        }
        let id = self.structs.len();
        self.structs.push(StructDef {
            name: name.clone(),
            fields: Vec::new(),
            generics: Vec::new(),
            origin: None,
            span,
        });
        self.imported_types.insert(key, id);
        self.homes.insert((false, id), home);
        let mut taken = Vec::with_capacity(fields.len());
        for (field, ty) in &fields {
            taken.push((field.clone(), self.import_ty(index, ty, span)?));
        }
        if let Some(def) = self.structs.get_mut(id) {
            def.fields = taken;
        }
        let ty = Ty::Struct(StructId(id), name);
        self.methods_to_import
            .push((index, (false, at), ty.clone(), span));
        Some(ty)
    }

    /// Decision 0059, step (a): the methods of every type taken in since
    /// the last call, taken in with it.
    fn import_pending_methods(&mut self) {
        while let Some((index, place, owner, span)) = self.methods_to_import.pop() {
            self.import_methods(index, place, &owner, span);
        }
    }

    /// Decision 0059, step (a): the methods of imported type `owner`, at
    /// `(enumeration, at)` in module `index`, taken in with it, as methods of
    /// its type here. A managed module takes none of an owned module's: they
    /// are compiled into it, not exported to JavaScript; it takes a managed
    /// module's, which exports them (decision 0080). One whose types do not
    /// cross is left out, as a function would be.
    fn import_methods(
        &mut self,
        index: usize,
        (enumeration, at): (bool, usize),
        owner: &Ty,
        span: Span,
    ) {
        if self.managed && !self.imports_managed(index) {
            return;
        }
        // A managed module exports the methods of the types it declares
        // `export`, and only those (decision 0080); those of a type it took
        // from another come from there (finding F390).
        let managed = self.imports_managed(index);
        let declared = |m: &ImportedModule| {
            if enumeration {
                m.types.enums.get(at).is_some_and(|e| e.2)
            } else {
                m.types.structs.get(at).is_some_and(|s| s.2)
            }
        };
        let own = !managed || self.imports.get(index).is_some_and(declared);
        let Some(module) = self.imports.get(index) else {
            return;
        };
        let from = module.from.clone();
        let methods: Vec<ExportedMethod> = module
            .types
            .methods
            .iter()
            .filter(|m| m.enumeration == enumeration && m.at == at && (own || m.from.is_some()))
            .cloned()
            .collect();
        let Some(key) = self.type_key(owner) else {
            return;
        };
        // The type's own name, a generic one's without its arguments, and its
        // type parameters, which its methods have (decision 0059, step (b)).
        let (type_name, generics) = match key {
            methods::TypeKey::Struct(t) => self
                .structs
                .get(t.0)
                .map(|d| (d.name.clone(), d.generics.clone())),
            methods::TypeKey::Enum(t) => self
                .enums
                .get(t.0)
                .map(|d| (d.name.clone(), d.generics.clone())),
            methods::TypeKey::Opaque(_) => None,
        }
        .unwrap_or_default();
        for m in methods {
            let params: Option<Vec<Ty>> = m
                .params
                .iter()
                .map(|(t, _)| self.import_ty(index, t, span))
                .collect();
            let ret = self.import_ty(index, &m.ret, span);
            let (Some(params), Some(ret)) = (params, ret) else {
                continue;
            };
            let id = FnId(self.fns.len());
            self.fns.push(FnSig {
                name: m.name.clone(),
                name_span: span,
                generics: if m.generics > 0 {
                    generics.clone()
                } else {
                    Vec::new()
                },
                params,
                ret,
                conventions: m.params.iter().map(|(_, c)| *c).collect(),
                self_ty: Some(owner.clone()),
                has_self: m.has_self,
            });
            self.methods.insert((key, m.name.clone()), id);
            let mut home = from.clone();
            if managed {
                self.javascript_fns.push(id);
                home = m.from.map_or(home, |of| beside(&from, &of));
            }
            self.imported_methods
                .insert(id, (home, type_name.clone(), m.name));
        }
    }

    /// Enumeration `at` of imported module `index`, taken in once.
    fn import_enum(&mut self, index: usize, at: usize, span: Span) -> Option<Ty> {
        let (name, variants, _, home) = self.imports.get(index)?.types.enums.get(at)?.clone();
        let home = Self::home_of(index, home);
        let key = (home.clone(), true, name.clone());
        if let Some(&id) = self.imported_types.get(&key) {
            return Some(Ty::Enum(EnumId(id), name));
        }
        if self.own_types.contains(&name) {
            self.report(errors::import(span, "clash", &name));
            return None;
        }
        let id = self.enums.len();
        self.enums.push(EnumDef {
            name: name.clone(),
            variants: Vec::new(),
            generics: Vec::new(),
            origin: None,
            span,
        });
        self.imported_types.insert(key, id);
        self.homes.insert((true, id), home);
        let mut taken = Vec::with_capacity(variants.len());
        for (variant, fields) in &variants {
            let fields: Option<Vec<Ty>> = fields
                .iter()
                .map(|t| self.import_ty(index, t, span))
                .collect();
            taken.push((variant.clone(), fields?));
        }
        if let Some(def) = self.enums.get_mut(id) {
            def.variants = taken;
        }
        let ty = Ty::Enum(EnumId(id), name);
        self.methods_to_import
            .push((index, (true, at), ty.clone(), span));
        Some(ty)
    }

    /// `import { a, b } from "./x.peras"`: each name declared as a function
    /// of the module, with the signature the imported module gives it.
    fn import(&mut self, decl: &ImportDecl, _span: Span) {
        // An owned module compiles to WebAssembly, which cannot call the
        // JavaScript a managed one becomes (decision 0022).
        if !self.managed && decl.from.ends_with(".apeiron") {
            self.report(errors::import(decl.from_span, "managed", &decl.from));
            return;
        }
        let module = self.imports.iter().find(|m| m.from == decl.from);
        let Some(functions) = module.and_then(|m| m.functions.as_ref()) else {
            if let Some(circle) = module.and_then(|m| m.circle.as_deref()) {
                self.report(errors::import_cycle(decl.from_span, circle));
                return;
            }
            let reason = if decl.from.ends_with(".apeiron") {
                "managed-module"
            } else {
                "module"
            };
            self.report(errors::import(decl.from_span, reason, &decl.from));
            return;
        };
        let functions = functions.clone();
        let index = self
            .imports
            .iter()
            .position(|m| m.from == decl.from)
            .unwrap_or(0);
        for name in &decl.names {
            let text = self.name(name.symbol).to_owned();
            // A structure or an enumeration, imported before the functions.
            // A managed module takes no generic: it still does not cross.
            let template = self.exported_template(index, &text).is_some();
            let pending = self
                .imports
                .get(index)
                .is_some_and(|m| m.types.pending.contains(&text))
                || (template && self.managed);
            if !pending && (self.exported_type(index, &text).is_some() || template) {
                continue;
            }
            let Some(f) = functions.iter().find(|f| f.name == text) else {
                let reason = if pending { "generic" } else { "name" };
                self.report(errors::import(name.span, reason, &text));
                continue;
            };
            // A name this module declares, or another import took.
            if self.own_types.contains(&text) || !self.imported_names.insert(text.clone()) {
                self.report(errors::import(name.span, "clash", &text));
                continue;
            }
            // Its types, each structure or enumeration taken in as the
            // module's own; any other type does not cross.
            let reported = self.diagnostics.len();
            let params: Option<Vec<Ty>> = f
                .params
                .iter()
                .map(|(t, _)| self.import_ty(index, t, name.span))
                .collect();
            let ret = self.import_ty(index, &f.ret, name.span);
            let (Some(params), Some(ret)) = (params, ret) else {
                // A name clash already said why.
                if self.diagnostics.len() == reported {
                    self.report(errors::import(name.span, "signature", &text));
                }
                continue;
            };
            // F369: a managed module's array would be refused by a `@frame`
            // function at every call; the owned module keeps it instead.
            if self.managed && f.frame && f.params.iter().any(|(t, _)| matches!(t, Ty::Array(_))) {
                self.report(errors::owned_only(name.span, "frame-array"));
                continue;
            }
            let id = FnId(self.fns.len());
            if self.imports_managed(index) {
                self.javascript_fns.push(id);
            }
            self.fns.push(FnSig {
                name: text,
                name_span: name.span,
                generics: Vec::new(),
                params,
                ret,
                conventions: f.params.iter().map(|(_, c)| *c).collect(),
                self_ty: None,
                has_self: false,
            });
            self.declare(
                name.symbol,
                Some(name.span),
                Kind::Fn(id),
                Ty::Fn(id, self.name(name.symbol).to_owned()),
            );
        }
        // The methods of the types its functions' signatures took in, which a
        // file that only calls those functions reaches too (decision 0059).
        self.import_pending_methods();
    }

    /// Whether a value of `ty` holds a function, which cannot cross to
    /// JavaScript: a function type, or a structure, an option, an array…
    /// holding one (decision 0025).
    pub(crate) fn holds_function(&self, ty: &Ty) -> bool {
        self.holds_function_in(ty, 0)
    }

    fn holds_function_in(&self, ty: &Ty, depth: u32) -> bool {
        if depth > 32 {
            return false;
        }
        let deeper = |t: &Ty| self.holds_function_in(t, depth + 1);
        match ty {
            Ty::Callback(..) | Ty::Fn(..) => true,
            Ty::Option(t) | Ty::Array(t) | Ty::Set(t) => deeper(t),
            Ty::Result(a, b) | Ty::Map(a, b) => deeper(a) || deeper(b),
            Ty::Struct(id, _) => self
                .structs
                .get(id.0)
                .is_some_and(|s| s.fields.iter().any(|(_, f)| deeper(f))),
            Ty::Enum(id, _) => self
                .enums
                .get(id.0)
                .is_some_and(|e| e.variants.iter().any(|(_, fs)| fs.iter().any(deeper))),
            _ => false,
        }
    }

    /// A function of the module as a value, `twice` where it is not called:
    /// of a function type, unless it is generic or takes a parameter `sink`
    /// or `inout`, which a function type cannot say (decision 0025).
    pub(crate) fn function_value(&self, id: FnId) -> Option<Ty> {
        let sig = self.fns.get(id.0)?;
        let plain = sig.generics.is_empty()
            && !sig.has_self
            && sig.conventions.iter().all(|c| *c == Convention::Let);
        plain.then(|| Ty::Callback(sig.params.clone(), Box::new(sig.ret.clone())))
    }

    /// The declared or inferred type of a `let` or `const`, its value checked.
    fn local_type(&mut self, local: &Local) -> Ty {
        let annotated = local.ty.as_ref().map(|t| self.value_type(t));
        match (annotated, local.init) {
            (Some(ty), Some(init)) => {
                self.expect(init, &ty);
                ty
            }
            (Some(ty), None) => ty,
            (None, Some(init)) => self.infer(init, None).defaulted(),
            (None, None) => Ty::Error,
        }
    }

    // --- Types written in source -------------------------------------------

    /// The type of a variable, a parameter or a result: in a managed module,
    /// a function type too.
    pub(crate) fn value_type(&mut self, ty: &Type) -> Ty {
        self.flags.callback_ok = self.managed;
        let resolved = self.resolve_type(ty);
        self.flags.callback_ok = false;
        resolved
    }

    pub(crate) fn resolve_type(&mut self, ty: &Type) -> Ty {
        let resolved = self.resolve_type_inner(ty);
        self.written
            .insert((ty.span.start, ty.span.end), resolved.clone());
        resolved
    }

    /// `(A, B) => R`, where `callback_ok` says one may be written.
    /// Outside an `extern` block, a function type is written wherever a type
    /// is, in both modes (decision 0025).
    fn function_type(&mut self, span: Span, params: &[Type], ret: &Type, callback_ok: bool) -> Ty {
        if !callback_ok && self.flags.in_extern {
            self.report(errors::extern_decl(span, "callback", ""));
            return Ty::Error;
        }
        let params: Vec<Ty> = params.iter().map(|t| self.resolve_type(t)).collect();
        let ret = self.resolve_type(ret);
        Ty::Callback(params, Box::new(ret))
    }

    /// A type only a managed module has: `number`, `Promise<T>`, the
    /// browser's; refused in an owned one.
    fn managed_type(&mut self, def: &TypeDef, span: Span, args: &[Type]) -> Ty {
        let (what, ty) = match def {
            TypeDef::Number => ("number", Ty::Float(FloatTy::F64)),
            TypeDef::Host(h) => ("browser", Ty::Host(*h)),
            _ => ("promise", Ty::Promise(Box::new(self.type_arg(args)))),
        };
        if !self.managed {
            self.report(errors::managed_only(span, what));
        }
        ty
    }

    fn resolve_type_inner(&mut self, ty: &Type) -> Ty {
        // A function type only at the top of an `extern` parameter.
        let callback_ok = std::mem::take(&mut self.flags.callback_ok);
        let (name, args) = match &ty.kind {
            TypeKind::Named { name, args } => (name, args),
            TypeKind::Tuple(items) => {
                let items: Vec<Ty> = items.iter().map(|t| self.resolve_type(t)).collect();
                return self.tuple_type(items);
            }
            TypeKind::Fn { params, ret } => {
                return self.function_type(ty.span, params, ret, callback_ok);
            }
            TypeKind::Error => return Ty::Error,
        };
        let text = self.name(name.symbol);
        if text == "Self"
            && args.is_empty()
            && let Some(own) = self.self_ty.clone()
        {
            return own;
        }
        if let Some(param) = self.type_param(text) {
            if !args.is_empty() {
                self.report(errors::type_argument_count(ty.span, text, 0, args.len()));
                return Ty::Error;
            }
            return param;
        }
        let Some(def) = self.types.get(text).cloned() else {
            let suggestion =
                scope::suggest(text, self.types.keys().map(String::as_str)).map(str::to_owned);
            self.report(errors::unknown_type(name.span, text, suggestion.as_deref()));
            return Ty::Error;
        };
        let expected = match def {
            TypeDef::Alias(index) => self.aliases.get(index).map_or(0, |a| a.generics.len()),
            TypeDef::Interface(index) => {
                let name = self.interfaces.get(index).map(|i| i.name.clone());
                self.report(errors::interface_as_type(
                    ty.span,
                    &name.unwrap_or_default(),
                ));
                return Ty::Error;
            }
            ref other => other.arity(),
        };
        if args.len() != expected {
            self.report(errors::type_argument_count(
                ty.span,
                text,
                expected,
                args.len(),
            ));
            return Ty::Error;
        }
        match def {
            TypeDef::Plain(t) => t,
            TypeDef::Number | TypeDef::Host(_) | TypeDef::Promise => {
                self.managed_type(&def, ty.span, args)
            }
            TypeDef::Array => Ty::Array(Box::new(self.type_arg(args))),
            TypeDef::Map => {
                let key = self.type_arg(args);
                let value = args.get(1).map_or(Ty::Error, |a| self.resolve_type(a));
                self.check_key(&key, args.first().map_or(ty.span, |a| a.span));
                Ty::Map(Box::new(key), Box::new(value))
            }
            TypeDef::Set => {
                let key = self.type_arg(args);
                self.check_key(&key, args.first().map_or(ty.span, |a| a.span));
                Ty::Set(Box::new(key))
            }
            TypeDef::Option => Ty::Option(Box::new(self.type_arg(args))),
            TypeDef::Rc => Ty::Rc(Box::new(self.type_arg(args))),
            TypeDef::Result => {
                let ok = self.type_arg(args);
                let err = args.get(1).map_or(Ty::Error, |a| self.resolve_type(a));
                Ty::Result(Box::new(ok), Box::new(err))
            }
            TypeDef::Alias(index) => {
                let args: Vec<Ty> = args.iter().map(|a| self.resolve_type(a)).collect();
                let aliased = self.alias_type(index);
                self.subst(&aliased, &args)
            }
            TypeDef::Interface(_) => Ty::Error,
            TypeDef::Generic(template, _) => {
                let args: Vec<Ty> = args.iter().map(|a| self.resolve_type(a)).collect();
                self.check_bounds(template, &args, ty);
                match template {
                    Template::Struct(id) => self.struct_instance(id, args),
                    Template::Enum(id) => self.enum_instance(id, args),
                }
            }
        }
    }

    /// `E0227` for each type argument written that misses a constraint of
    /// its parameter, as in `Sorted<String>` with `struct Sorted<T: Ord>`.
    fn check_bounds(&mut self, template: Template, args: &[Ty], ty: &Type) {
        let generics = match template {
            Template::Struct(id) => self.structs.get(id.0).map(|s| s.generics.clone()),
            Template::Enum(id) => self.enums.get(id.0).map(|e| e.generics.clone()),
        }
        .unwrap_or_default();
        let TypeKind::Named { args: written, .. } = &ty.kind else {
            return;
        };
        for ((param, arg), at) in generics.iter().zip(args).zip(written) {
            for &bound in &param.bounds {
                if !self.satisfies(arg, bound) {
                    self.report(errors::constraint_not_met(
                        at.span,
                        arg,
                        &param.name,
                        bound.name(),
                        param.span,
                    ));
                }
            }
        }
    }

    /// `E0240` unless `key` can be a map's key or a set's element: an
    /// integer, a `bool` or a `String`, for now ([decision 0005]).
    ///
    /// [decision 0005]: https://github.com/artkabis/Peras/blob/main/docs/en/decisions/0005-maps-and-sets.md
    fn check_key(&mut self, key: &Ty, span: Span) {
        if !matches!(key, Ty::Int(_) | Ty::Bool | Ty::String | Ty::Error) {
            self.report(errors::map_key(span, key));
        }
    }

    fn type_arg(&mut self, args: &[Type]) -> Ty {
        args.first().map_or(Ty::Error, |a| self.resolve_type(a))
    }
}

/// Whether a function body contains `return <value>`, at any depth.
fn returns_value(stmts: &[Stmt]) -> bool {
    stmts.iter().any(|stmt| match &stmt.kind {
        StmtKind::Return(Some(_)) => true,
        StmtKind::Block(block) => returns_value(&block.stmts),
        StmtKind::If {
            then, otherwise, ..
        } => {
            returns_value(std::slice::from_ref(then))
                || otherwise
                    .as_ref()
                    .is_some_and(|o| returns_value(std::slice::from_ref(o)))
        }
        StmtKind::While { body, .. }
        | StmtKind::For { body, .. }
        | StmtKind::ForOf { body, .. } => returns_value(std::slice::from_ref(body)),
        _ => false,
    })
}

/// Whether statements never end normally: they return, or leave a loop by
/// `break` or `continue`, on every path (decision 0028).
pub(crate) fn never_ends(ast: &Ast, stmts: &[Stmt]) -> bool {
    stmts.iter().any(|s| match &s.kind {
        StmtKind::Break | StmtKind::Continue => true,
        StmtKind::Block(block) => never_ends(ast, &block.stmts),
        StmtKind::If {
            then,
            otherwise: Some(otherwise),
            ..
        } => {
            never_ends(ast, std::slice::from_ref(then))
                && never_ends(ast, std::slice::from_ref(otherwise))
        }
        _ => stmt_always_returns(ast, s),
    })
}

/// Whether every path through these statements ends with `return` or loops forever.
pub(crate) fn always_returns(ast: &Ast, stmts: &[Stmt]) -> bool {
    stmts.iter().any(|s| stmt_always_returns(ast, s))
}

fn stmt_always_returns(ast: &Ast, stmt: &Stmt) -> bool {
    match &stmt.kind {
        StmtKind::Return(_) => true,
        // A `match` whose arms all return; one that misses a value is E0222.
        StmtKind::Expr(e) => match_arms(ast, *e).is_some_and(|arms| {
            !arms.is_empty() && arms.iter().all(|stmts| always_returns(ast, stmts))
        }),
        StmtKind::Block(block) => always_returns(ast, &block.stmts),
        StmtKind::If {
            then,
            otherwise: Some(otherwise),
            ..
        } => stmt_always_returns(ast, then) && stmt_always_returns(ast, otherwise),
        // `for (;;)` and `while (true)` without `break` never end normally.
        StmtKind::For {
            cond: None, body, ..
        } => !breaks(ast, body),
        StmtKind::While { cond, body } => {
            matches!(ast.expr(*cond).kind, ExprKind::Bool(true)) && !breaks(ast, body)
        }
        _ => false,
    }
}

/// Whether a loop body contains a `break` for this loop (not a nested one).
fn breaks(ast: &Ast, stmt: &Stmt) -> bool {
    match &stmt.kind {
        StmtKind::Break => true,
        StmtKind::Block(block) => block.stmts.iter().any(|s| breaks(ast, s)),
        StmtKind::If {
            then, otherwise, ..
        } => breaks(ast, then) || otherwise.as_ref().is_some_and(|o| breaks(ast, o)),
        StmtKind::Expr(e) => match_arms(ast, *e).is_some_and(|arms| {
            arms.iter()
                .any(|stmts| stmts.iter().any(|s| breaks(ast, s)))
        }),
        _ => false,
    }
}

/// The statements of each block arm of a `match` used as a statement.
fn match_arms(ast: &Ast, e: ExprId) -> Option<Vec<&[Stmt]>> {
    let ExprKind::Match { arms, .. } = &ast.expr(e).kind else {
        return None;
    };
    Some(
        arms.iter()
            .map(|arm| match &arm.body {
                perasc_syntax::ast::ArmBody::Block(block) => block.stmts.as_slice(),
                perasc_syntax::ast::ArmBody::Expr(_) => &[],
            })
            .collect(),
    )
}

#[cfg(test)]
mod tests;
