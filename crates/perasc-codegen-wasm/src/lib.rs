//! Direct WebAssembly code generation for owned Peras modules (`.peras`).
//!
//! Encodes the IR straight into a `.wasm` binary with `wasm-encoder`: no Rust
//! toolchain, no `cargo`, no `wasm-bindgen`. Since the checker knows every type,
//! the JavaScript loader and the TypeScript declarations are generated here too.
//!
//! Semantics match the Rust backend exactly: integers wrap, division by zero and
//! `i32::MIN / -1` trap, float-to-integer conversions saturate.

use std::fmt::Write as _;

mod simd;
mod strings;

use perasc_ir::{
    BinOp, BufOp, BufStmt, Const, Elem, EnvOp, Expr, ExprKind, FnId, Function, HostMath, IntKind,
    JsShape, MapShape, MathOp, Module, Pass, RuntimeFn, Shape, Stmt, Ty, UnOp, VecOp,
};
use perasc_syntax::javascript::{exported, safe};
use wasm_encoder::{
    BlockType, CodeSection, ConstExpr, DataCountSection, DataSection, EntityType, ExportKind,
    ExportSection, Function as WasmFunction, FunctionSection, GlobalSection, GlobalType, Ieee32,
    Ieee64, ImportSection, Instruction as I, MemArg, MemArgTarget, MemoryType, TypeSection,
    ValType,
};

/// The value type of an IR type; `None` for `void`.
const fn val_type(ty: Ty) -> Option<ValType> {
    match ty {
        // A handle is an address in linear memory.
        Ty::I32 | Ty::Bool | Ty::Owned | Ty::Borrowed => Some(ValType::I32),
        Ty::I64 => Some(ValType::I64),
        Ty::F32 => Some(ValType::F32),
        Ty::F64 => Some(ValType::F64),
        Ty::V128 => Some(ValType::V128),
        Ty::Void => None,
    }
}

/// Module that a module using the heap imports its allocator from.
pub const RUNTIME_MODULE: &str = "peras_rt";
/// The prefix of the runtime's exports in a module the runtime is linked
/// into (`perasc_runtime::RUNTIME_EXPORT`).
pub const RUNTIME_EXPORT: &str = "peras_rt.";

/// The functions a module using the heap imports from [`RUNTIME_MODULE`], in
/// order: their indices come before the module's own functions.
const ALLOC: u32 = 0;
const RELEASE: u32 = 1;
const BUF_NEW: u32 = 2;
const BUF_RESERVE: u32 = 3;
const BUF_RELEASE: u32 = 4;
const BOUNDS: u32 = 5;
const BUF_CLONE: u32 = 6;
/// The first function of the runtime on strings: those the module calls,
/// [`RuntimeFn::ALL`] in order.
const RUNTIME_FIRST: u32 = 7;
/// Added to an element size: the elements are buffers the buffer owns
/// (`perasc_runtime::DEEP`).
const DEEP: i32 = 0x100;
/// A buffer whose elements are in its header's block (`$INLINE` in
/// `perasc-runtime/runtime/buffers.wat`).
const INLINE: u32 = 0x200;
/// An environment of a function value, counted (`$SHARED`, decision 0026).
const SHARED: i32 = 0x2000;
/// A shared value, `Rc<T>` (`$RC`, decision 0032, prototype).
const RC: i32 = 0x4000;
/// The module JavaScript's `Math` is imported as.
pub const HOST_MODULE: &str = "Math";
/// The function types of the imports from `Math`.
const HOST_TYPES: u32 = 2;

/// Where the imported functions are: the runtime's the module calls, and
/// `Math`'s.
#[derive(Clone, Copy)]
struct Host<'m> {
    /// The index of the first function imported from `Math`.
    first: u32,
    /// Those the module imports from `Math`, in order.
    math: &'m [HostMath],
    /// The runtime's functions the module imports, in order.
    runtime: &'m [RuntimeFn],
    /// For each function of the module that is a job run on threads, the
    /// import that dispatches it.
    dispatch: &'m [Option<u32>],
    /// The functions used as values, by their position in the table
    /// (decision 0025).
    table: &'m [FnId],
    /// The signatures of the calls through function values, whose types
    /// follow the functions' own from `indirect_types`.
    indirect: &'m [(Vec<Ty>, Vec<Ty>)],
    indirect_types: u32,
    /// Whether every environment is static (`Module::static_envs_only`):
    /// an environment is then its function's position in the table, and
    /// nothing counts or frees it (decision 0026).
    positions: bool,
}

impl Host<'_> {
    /// The type of a call through a function value with these arguments and
    /// results.
    fn indirect_type(self, args: &[Expr], results: &[Ty]) -> u32 {
        let params: Vec<Ty> = args
            .iter()
            .map(|a| a.ty)
            .chain(std::iter::once(Ty::Borrowed))
            .collect();
        let position = self
            .indirect
            .iter()
            .position(|(p, r)| *p == params && r.as_slice() == results)
            .unwrap_or(0);
        self.indirect_types + u32::try_from(position).unwrap_or(0)
    }

    /// The position of a function in the table.
    fn table_position(self, id: FnId) -> i32 {
        self.table
            .iter()
            .position(|&f| f == id)
            .and_then(|p| i32::try_from(p).ok())
            .unwrap_or(0)
    }

    fn index(self, h: HostMath) -> u32 {
        let position = self.math.iter().position(|&m| m == h).unwrap_or(0);
        self.first + u32::try_from(position).unwrap_or(0)
    }

    /// The index of a function of the runtime the module imports.
    fn runtime_index(self, f: RuntimeFn) -> u32 {
        let position = self.runtime.iter().position(|&r| r == f).unwrap_or(0);
        RUNTIME_FIRST + u32::try_from(position).unwrap_or(0)
    }
}

/// A compiled module, and what its allocation sites are.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Compiled {
    /// The WebAssembly binary.
    pub wasm: Vec<u8>,
    /// Whether it uses WebAssembly SIMD: a loop runs several turns at once.
    pub vectors: bool,
    /// What each allocation or release site is, for messages: `sites[n - 1]` is
    /// site `n`, the number passed to the allocator; 0 means unknown.
    pub sites: Vec<String>,
}

/// Encodes a module as a WebAssembly binary.
#[must_use]
pub fn compile(module: &Module) -> Vec<u8> {
    compile_module(module).wasm
}

/// [`compile_for`] with WebAssembly SIMD, the default.
#[must_use]
pub fn compile_module(module: &Module) -> Compiled {
    compile_for(module, true)
}

/// The most pages a memory of a module built with threads may grow to: a
/// memory shared between threads needs its maximum (2 GiB).
pub const THREAD_PAGES: u64 = 32_768;

/// The namespace of the functions a module built with threads imports to
/// run its `parallel for` loops: `par0`, `par1`…, one per job, which the
/// loader gives.
pub const PARALLEL_MODULE: &str = "peras_par";

/// Declares the runtime's types and imports: the heap, buffers and memory,
/// its maximum given when threads share it. Gives how many types it
/// declared, which come first.
fn heap_imports_into(
    types: &mut TypeSection,
    imports: &mut ImportSection,
    runtime: &[RuntimeFn],
    threads: bool,
) -> u32 {
    use ValType::I32 as T;
    // The types of the allocation and buffer functions, then each function
    // of the runtime's, from its signature, shared when two are the same.
    let mut declared: Vec<(Vec<ValType>, Vec<ValType>)> = vec![
        (vec![T, T], vec![T]),
        (vec![T, T], vec![]),
        (vec![T, T, T], vec![T]),
        (vec![T, T, T, T], vec![]),
    ];
    for (name, ty) in [
        ("alloc", 0),
        ("release", 1),
        ("buf_new", 2),
        ("buf_reserve", 3),
        ("buf_release", 1),
        ("bounds", 1),
        ("buf_clone", 0),
    ] {
        imports.import(RUNTIME_MODULE, name, EntityType::Function(ty));
    }
    let mut runtime_types = Vec::new();
    for &f in runtime {
        let params: Vec<ValType> = std::iter::once(f.receiver())
            .chain(f.operands().iter().copied())
            .filter_map(val_type)
            .collect();
        let results: Vec<ValType> = val_type(f.result()).into_iter().collect();
        let signature = (params, results);
        let ty = if let Some(at) = declared.iter().position(|d| *d == signature) {
            at
        } else {
            declared.push(signature);
            declared.len() - 1
        };
        runtime_types.push((f, ty));
    }
    for (params, results) in &declared {
        types
            .ty()
            .function(params.iter().copied(), results.iter().copied());
    }
    for (f, ty) in runtime_types {
        let ty = u32::try_from(ty).unwrap_or(0);
        imports.import(RUNTIME_MODULE, f.name(), EntityType::Function(ty));
    }
    // The allocator's memory, which buffers live in.
    imports.import(
        RUNTIME_MODULE,
        "memory",
        EntityType::Memory(MemoryType {
            minimum: 1,
            maximum: threads.then_some(THREAD_PAGES),
            memory64: false,
            shared: false,
            page_size_log2: None,
        }),
    );
    u32::try_from(declared.len()).unwrap_or(0)
}

/// Declares the host's `Math` functions the module calls, after the heap's
/// types, the first `first`.
fn math_imports_into(
    types: &mut TypeSection,
    imports: &mut ImportSection,
    math: &[HostMath],
    first: u32,
) {
    // `(f64) -> f64` and `(f64, f64) -> f64`, after the heap's types.
    types.ty().function([ValType::F64], [ValType::F64]);
    types
        .ty()
        .function([ValType::F64, ValType::F64], [ValType::F64]);
    for &h in math {
        let ty = first + u32::from(h.binary());
        imports.import(HOST_MODULE, h.name(), EntityType::Function(ty));
    }
}

/// Encodes a module, and numbers its allocation sites. With `simd`, loops
/// whose turns are independent also run several turns at once, with
/// WebAssembly SIMD; without, the module uses none of it.
///
/// A module that uses the heap imports `alloc(size, site) -> ptr` and
/// `release(ptr, site)` from [`RUNTIME_MODULE`], the debug allocator of
/// `perasc-runtime`; the imports come first, so its own functions follow them.
#[must_use]
pub fn compile_for(module: &Module, simd: bool) -> Compiled {
    compile_with(module, simd, false)
}

/// Declares one dispatcher per job, `par0`, `par1`…, of the job's type, the
/// first of type `first_type` and import index `first_import`; gives, for each
/// function of the module, the import that dispatches it when it is a job.
fn dispatchers_into(
    (types, imports): (&mut TypeSection, &mut ImportSection),
    module: &Module,
    jobs: &[u32],
    (first_type, first_import): (u32, u32),
) -> Vec<Option<u32>> {
    let mut dispatch = vec![None; module.functions.len()];
    for (k, &id) in jobs.iter().enumerate() {
        let k = u32::try_from(k).unwrap_or(0);
        let params: Vec<ValType> = module
            .functions
            .get(usize::try_from(id).unwrap_or(usize::MAX))
            .map(|f| f.params().filter_map(|l| val_type(l.ty)).collect())
            .unwrap_or_default();
        types.ty().function(params, []);
        imports.import(
            PARALLEL_MODULE,
            &format!("par{k}"),
            EntityType::Function(first_type + k),
        );
        if let Some(slot) = dispatch.get_mut(usize::try_from(id).unwrap_or(usize::MAX)) {
            *slot = Some(first_import + k);
        }
    }
    dispatch
}

/// The jobs of a module's `parallel for` loops, in order: their ids.
#[must_use]
pub fn jobs(module: &Module) -> Vec<u32> {
    module
        .functions
        .iter()
        .enumerate()
        .filter(|(_, f)| f.job)
        .filter_map(|(i, _)| u32::try_from(i).ok())
        .collect()
}

/// The data section and its number of segments, if any: each string literal
/// as a passive segment, copied into a new buffer when used; then those only
/// read, each an active segment that writes its header and bytes below the
/// heap when the module is instantiated (decision 0016, finding F211).
fn data_section(module: &Module, table: &[FnId]) -> Option<(u32, DataSection)> {
    let statics = module.statics();
    // A module whose environments are all static passes positions instead.
    let envs = if module.static_envs_only() {
        Vec::new()
    } else {
        module.static_envs()
    };
    let count = u32::try_from(module.data.len() + statics.len() + envs.len()).unwrap_or(u32::MAX);
    if count == 0 {
        return None;
    }
    let mut data = DataSection::new();
    for bytes in &module.data {
        data.passive(bytes.iter().copied());
    }
    for (index, at) in statics {
        let bytes = module
            .data
            .get(usize::try_from(index).unwrap_or(usize::MAX))
            .map_or(&[][..], Vec::as_slice);
        let len = u32::try_from(bytes.len()).unwrap_or(0);
        // len, capacity, data, then bytes of one byte each, inline.
        let mut block = Vec::with_capacity(16 + bytes.len());
        for word in [len, len, at + 16, 1 | INLINE] {
            block.extend_from_slice(&word.to_le_bytes());
        }
        block.extend_from_slice(bytes);
        data.active(
            0,
            &ConstExpr::i32_const(i32::try_from(at).unwrap_or(0)),
            block,
        );
    }
    // The static environments (decision 0026): the function's position, a
    // count of 0, which nothing changes, then SHARED.
    for (at, function) in envs {
        let position = function
            .and_then(|f| table.iter().position(|&t| t == f))
            .and_then(|p| u32::try_from(p).ok())
            .unwrap_or(u32::MAX);
        let mut block = Vec::with_capacity(16);
        for word in [position, 0, 0, SHARED.cast_unsigned()] {
            block.extend_from_slice(&word.to_le_bytes());
        }
        data.active(
            0,
            &ConstExpr::i32_const(i32::try_from(at).unwrap_or(0)),
            block,
        );
    }
    Some((count, data))
}

/// A mutable global per module variable, set to its initial value.
fn globals_section(module: &Module) -> GlobalSection {
    let mut section = GlobalSection::new();
    for global in &module.globals {
        let Some(val_type) = val_type(global.ty) else {
            continue;
        };
        let init = match (global.init, global.ty) {
            (Const::Int(v), Ty::I64) => ConstExpr::i64_const(v),
            (Const::Int(v), _) => ConstExpr::i32_const(i32::try_from(v).unwrap_or(i32::MIN)),
            (Const::Float(v), Ty::F32) => ConstExpr::f32_const(Ieee32::from(narrow(v))),
            (Const::Float(v), _) => ConstExpr::f64_const(Ieee64::from(v)),
            (Const::Bool(v), _) => ConstExpr::i32_const(i32::from(v)),
        };
        section.global(
            GlobalType {
                val_type,
                mutable: true,
                shared: false,
            },
            &init,
        );
    }
    section
}

/// The exports, then the start function, which makes the arrays of the
/// module's variables when it is instantiated (decision 0082), after the
/// `offset` imports.
fn exports_and_start(
    wasm: &mut wasm_encoder::Module,
    exports: &ExportSection,
    module: &Module,
    offset: u32,
) {
    wasm.section(exports);
    let start = module
        .functions
        .iter()
        .position(|f| f.name == perasc_ir::START)
        .and_then(|i| u32::try_from(i).ok());
    if let Some(i) = start {
        wasm.section(&wasm_encoder::StartSection {
            function_index: i + offset,
        });
    }
}

/// [`compile_for`], with threads when `threads`: the memory imported with
/// its maximum, so that the loader can share it between threads; each job
/// exported as `__job0`, `__job1`…, and each call to one made to the
/// function `par0`, `par1`… of [`PARALLEL_MODULE`], which runs its turns
/// on the threads. A module that does not use the heap has nothing to share.
#[must_use]
pub fn compile_with(module: &Module, simd: bool, threads: bool) -> Compiled {
    let mut types = TypeSection::new();
    let mut imports = ImportSection::new();
    let mut functions = FunctionSection::new();
    let mut exports = ExportSection::new();
    let mut code = CodeSection::new();
    let heap = module.needs_runtime();
    let threads = threads && module.uses_heap();
    let math = module.host_math();
    let runtime = module.runtime_fns();
    let jobs = if threads { jobs(module) } else { Vec::new() };
    let heap_imports = if heap {
        RUNTIME_FIRST + u32::try_from(runtime.len()).unwrap_or(0)
    } else {
        0
    };
    let math_imports = u32::try_from(math.len()).unwrap_or(0);
    let job_imports = u32::try_from(jobs.len()).unwrap_or(0);
    let offset = heap_imports + math_imports + job_imports;
    let heap_types = if heap {
        heap_imports_into(&mut types, &mut imports, &runtime, threads)
    } else {
        0
    };
    if !math.is_empty() {
        math_imports_into(&mut types, &mut imports, &math, heap_types);
    }
    let job_types = heap_types + if math.is_empty() { 0 } else { HOST_TYPES };
    let dispatch = dispatchers_into(
        (&mut types, &mut imports),
        module,
        &jobs,
        (job_types, heap_imports + math_imports),
    );
    let type_offset = job_types + job_imports;
    let table = module.fn_table();
    let indirect = module.indirect_signatures();
    let host = Host {
        first: heap_imports,
        runtime: &runtime,
        math: &math,
        dispatch: &dispatch,
        table: &table,
        indirect: &indirect,
        indirect_types: type_offset + u32::try_from(module.functions.len()).unwrap_or(0),
        positions: module.static_envs_only(),
    };
    let mut sites = Vec::new();
    let mut vectors = false;
    for (position, function) in module.functions.iter().enumerate() {
        let position = u32::try_from(position).unwrap_or(u32::MAX);
        let index = position + offset;
        let (params, results) = signature(function);
        types.ty().function(params, results);
        // Its type comes after the import types, as its index after the imports.
        functions.function(position + type_offset);
        if function.exported {
            exports.export(&function.name, ExportKind::Func, index);
        }
        if let Some(k) = jobs.iter().position(|&j| j == position) {
            exports.export(&format!("__job{k}"), ExportKind::Func, index);
        }
        vectors |= simd && simd::vectorizes(&function.body);
        code.function(&FnEncoder::encode(
            function,
            (offset, simd),
            host,
            &mut sites,
            &module.data,
        ));
    }
    // The types of the calls through function values (decision 0025).
    indirect_types_into(&mut types, &indirect);
    let mut wasm = wasm_encoder::Module::new();
    wasm.section(&types);
    if heap || !math.is_empty() || !jobs.is_empty() {
        wasm.section(&imports);
    }
    wasm.section(&functions);
    // The functions used as values, in one table that nothing else changes.
    let table_sections = table_sections(&table, offset);
    if let Some((tables, _)) = &table_sections {
        wasm.section(tables);
    }
    // The module variables, each with its initial value (decision 0023).
    if !module.globals.is_empty() {
        wasm.section(&globals_section(module));
    }
    exports_and_start(&mut wasm, &exports, module, offset);
    if let Some((_, elements)) = &table_sections {
        wasm.section(elements);
    }
    // String literals: passive segments, copied into a new buffer when used;
    // then those only read, written below the heap (decision 0016).
    let data = data_section(module, &table);
    if let Some((count, _)) = &data {
        wasm.section(&DataCountSection { count: *count });
    }
    wasm.section(&code);
    if let Some((_, data)) = &data {
        wasm.section(data);
    }
    Compiled {
        wasm: wasm.finish(),
        vectors,
        sites,
    }
}

/// The WebAssembly types of a function's parameters and results.
fn signature(function: &Function) -> (Vec<ValType>, Vec<ValType>) {
    let params = function.params().filter_map(|l| val_type(l.ty)).collect();
    let results = function
        .results()
        .into_iter()
        .filter_map(val_type)
        .collect();
    (params, results)
}

/// The types of the calls through function values, in order.
fn indirect_types_into(types: &mut TypeSection, indirect: &[(Vec<Ty>, Vec<Ty>)]) {
    for (params, results) in indirect {
        let params: Vec<ValType> = params.iter().filter_map(|&t| val_type(t)).collect();
        let results: Vec<ValType> = results.iter().filter_map(|&t| val_type(t)).collect();
        types.ty().function(params, results);
    }
}

/// The table of the functions used as values, and the segment that fills it
/// once, at instantiation (decision 0025); none when there are none.
fn table_sections(
    table: &[FnId],
    offset: u32,
) -> Option<(wasm_encoder::TableSection, wasm_encoder::ElementSection)> {
    let size = u64::try_from(table.len()).ok().filter(|&n| n > 0)?;
    let mut tables = wasm_encoder::TableSection::new();
    tables.table(wasm_encoder::TableType {
        element_type: wasm_encoder::RefType::FUNCREF,
        table64: false,
        minimum: size,
        maximum: Some(size),
        shared: false,
    });
    let indices: Vec<u32> = table.iter().map(|f| f.0 + offset).collect();
    let mut elements = wasm_encoder::ElementSection::new();
    elements.active(
        None,
        &wasm_encoder::ConstExpr::i32_const(0),
        wasm_encoder::Elements::Functions(std::borrow::Cow::Owned(indices)),
    );
    Some((tables, elements))
}

/// What an enclosing structured instruction is, to compute `br` depths.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Frame {
    /// The block a `break` leaves.
    Break,
    /// The `loop` itself.
    Top,
    /// The block a `continue` leaves, to reach the step.
    Continue,
    /// A block that `leave` exits.
    Leave,
    /// An `if`, or a short-circuit `&&` / `||`.
    Other,
}

struct FnEncoder<'a> {
    out: WasmFunction,
    frames: Vec<Frame>,
    /// Index of the module's first own function: the imports come before.
    offset: u32,
    /// The functions imported from `Math`.
    host: Host<'a>,
    /// The function's name, and how many sites of each kind it has so far.
    name: &'a str,
    allocs: u32,
    releases: u32,
    /// Every site of the module so far.
    sites: &'a mut Vec<String>,
    /// Scratch locals, indexed after the function's own locals: for integer
    /// `abs`, a checked index, and the value a `buf.push` stores.
    temp_i32: u32,
    temp_i64: u32,
    temp_len: u32,
    temp_f32: u32,
    temp_f64: u32,
    /// The buffer a string literal is copied into.
    temp_buffer: u32,
    /// A new environment while its slots are written, and the environment
    /// of an indirect call while its function is read (decision 0026).
    temp_env: u32,
    temp_callee: u32,
    /// The first of the vector locals of the function's vector loops.
    temp_v128: u32,
    /// Whether loops may run several turns at once.
    simd: bool,
    /// The bytes of each literal, for their lengths.
    data: &'a [Vec<u8>],
    /// The function's locals, for the types of an indirect call's results.
    locals: &'a [perasc_ir::Local],
}

impl<'a> FnEncoder<'a> {
    /// `targets = call_indirect callee args` (decision 0025): the arguments,
    /// the value, the call, then the results, the last on top.
    fn call_many_indirect(&mut self, targets: &[perasc_ir::LocalId], callee: &Expr, args: &[Expr]) {
        for arg in args {
            self.expr(arg);
        }
        self.callee(callee);
        let results: Vec<Ty> = targets
            .iter()
            .map(|t| {
                usize::try_from(t.0)
                    .ok()
                    .and_then(|i| self.locals.get(i))
                    .map_or(Ty::Void, |l| l.ty)
            })
            .collect();
        let type_index = self.host.indirect_type(args, &results);
        self.emit(&I::CallIndirect {
            type_index,
            table_index: 0,
        });
        for target in targets.iter().rev() {
            self.emit(&I::LocalSet(target.0));
        }
    }

    fn encode(
        function: &'a Function,
        (offset, simd): (u32, bool),
        host: Host<'a>,
        sites: &'a mut Vec<String>,
        data: &'a [Vec<u8>],
    ) -> WasmFunction {
        let params = usize::try_from(function.param_count).unwrap_or(0);
        let mut locals: Vec<(u32, ValType)> = function
            .locals
            .iter()
            .skip(params)
            .filter_map(|l| val_type(l.ty).map(|t| (1, t)))
            .collect();
        let count = u32::try_from(function.locals.len()).unwrap_or(u32::MAX);
        for ty in [
            ValType::I32,
            ValType::I64,
            ValType::I32,
            ValType::F32,
            ValType::F64,
            ValType::I32,
            ValType::I32,
            ValType::I32,
        ] {
            locals.push((1, ty));
        }
        let vectors = if simd {
            simd::vectors_needed(&function.body)
        } else {
            0
        };
        if vectors > 0 {
            locals.push((vectors, simd::V128));
        }
        let mut encoder = Self {
            out: WasmFunction::new(locals),
            frames: Vec::new(),
            offset,
            host,
            name: &function.name,
            allocs: 0,
            releases: 0,
            sites,
            temp_i32: count,
            temp_i64: count + 1,
            temp_len: count + 2,
            temp_f32: count + 3,
            temp_f64: count + 4,
            temp_buffer: count + 5,
            temp_env: count + 6,
            temp_callee: count + 7,
            temp_v128: count + 8,
            simd,
            data,
            locals: &function.locals,
        };
        encoder.stmts(&function.body);
        if function.ret != Ty::Void {
            // The checker proved every path returns: this end is never reached.
            encoder.emit(&I::Unreachable);
        }
        encoder.emit(&I::End);
        encoder.out
    }

    /// A new site number, with what it is.
    fn site(&mut self, what: String) -> i32 {
        self.sites.push(what);
        i32::try_from(self.sites.len()).unwrap_or(0)
    }

    fn emit(&mut self, instruction: &I<'_>) {
        self.out.instruction(instruction);
    }

    /// The `br` depth of the innermost frame of this kind.
    fn depth(&self, target: Frame) -> u32 {
        let position = self
            .frames
            .iter()
            .rev()
            .position(|f| *f == target)
            .unwrap_or(0);
        u32::try_from(position).unwrap_or(0)
    }

    /// The `br` depth of the `n`-th enclosing [`Frame::Leave`], innermost first.
    fn leave_depth(&self, n: u32) -> u32 {
        let position = self
            .frames
            .iter()
            .rev()
            .enumerate()
            .filter(|(_, f)| **f == Frame::Leave)
            .nth(usize::try_from(n).unwrap_or(usize::MAX))
            .map_or(0, |(i, _)| i);
        u32::try_from(position).unwrap_or(0)
    }

    fn stmts(&mut self, stmts: &[Stmt]) {
        for stmt in stmts {
            self.stmt(stmt);
        }
    }

    fn stmt(&mut self, stmt: &Stmt) {
        match stmt {
            Stmt::Set(local, value) => {
                self.expr(value);
                self.emit(&I::LocalSet(local.0));
            }
            // The module imports no global: its own come first (decision 0023).
            Stmt::SetGlobal(global, value) => {
                self.expr(value);
                self.emit(&I::GlobalSet(global.0));
            }
            Stmt::Expr(e) => {
                self.expr(e);
                if e.ty != Ty::Void {
                    self.emit(&I::Drop);
                }
            }
            Stmt::If {
                cond,
                then,
                otherwise,
            } => {
                self.expr(cond);
                self.emit(&I::If(BlockType::Empty));
                self.frames.push(Frame::Other);
                self.stmts(then);
                if !otherwise.is_empty() {
                    self.emit(&I::Else);
                    self.stmts(otherwise);
                }
                self.frames.pop();
                self.emit(&I::End);
            }
            Stmt::Loop { cond, body, step } => self.loop_(cond.as_ref(), body, step),
            Stmt::Block(body) => {
                self.emit(&I::Block(BlockType::Empty));
                self.frames.push(Frame::Leave);
                self.stmts(body);
                self.frames.pop();
                self.emit(&I::End);
            }
            Stmt::Leave(n) => {
                let depth = self.leave_depth(*n);
                self.emit(&I::Br(depth));
            }
            Stmt::ReturnMany(values) => {
                for value in values {
                    self.expr(value);
                }
                self.emit(&I::Return);
            }
            Stmt::CallMany {
                targets,
                callee,
                args,
            } => {
                for arg in args {
                    self.expr(arg);
                }
                self.emit(&I::Call(callee.0 + self.offset));
                // The last result is on top of the stack.
                for target in targets.iter().rev() {
                    self.emit(&I::LocalSet(target.0));
                }
            }
            Stmt::CallManyIndirect {
                targets,
                callee,
                args,
            } => self.call_many_indirect(targets, callee, args),
            Stmt::Release(local) => {
                self.emit(&I::LocalGet(local.0));
                self.releases += 1;
                let number = self.site(format!("{} (release {})", self.name, self.releases));
                self.emit(&I::I32Const(number));
                self.emit(&I::Call(RELEASE));
            }
            Stmt::Buf(op, args) => self.buf_stmt(*op, args),
            Stmt::Break => {
                let depth = self.depth(Frame::Break);
                self.emit(&I::Br(depth));
            }
            Stmt::Continue => {
                let depth = self.depth(Frame::Continue);
                self.emit(&I::Br(depth));
            }
            Stmt::Return(value) => {
                if let Some(value) = value {
                    self.expr(value);
                }
                self.emit(&I::Return);
            }
        }
    }

    /// A rotated loop, as LLVM writes them: the condition is checked once before
    /// the loop, then at the bottom, so that each turn takes one branch.
    ///
    /// `block $break { br_if $break !cond; loop $top { block $continue { body } step;
    /// br_if $top cond } }`; without a condition, the bottom is `br $top`.
    fn loop_(&mut self, cond: Option<&Expr>, body: &[Stmt], step: &[Stmt]) {
        // Several turns at once first, when they are independent.
        if let (true, Some(plan), Some(cond)) = (self.simd, simd::plan(cond, body, step), cond) {
            self.vector_loop(&plan, cond, body);
        }
        self.emit(&I::Block(BlockType::Empty));
        self.frames.push(Frame::Break);
        if let Some(cond) = cond {
            self.condition(cond, true);
            let depth = self.depth(Frame::Break);
            self.emit(&I::BrIf(depth));
        }
        self.emit(&I::Loop(BlockType::Empty));
        self.frames.push(Frame::Top);
        self.emit(&I::Block(BlockType::Empty));
        self.frames.push(Frame::Continue);
        self.stmts(body);
        self.frames.pop();
        self.emit(&I::End);
        self.stmts(step);
        let depth = self.depth(Frame::Top);
        if let Some(cond) = cond {
            self.condition(cond, false);
            self.emit(&I::BrIf(depth));
        } else {
            self.emit(&I::Br(depth));
        }
        self.frames.pop();
        self.emit(&I::End);
        self.frames.pop();
        self.emit(&I::End);
    }

    /// A condition for `br_if`, negated if asked; `!x` costs no instruction.
    fn condition(&mut self, cond: &Expr, negate: bool) {
        if let ExprKind::Unary(UnOp::Not, inner) = &cond.kind {
            self.condition(inner, !negate);
            return;
        }
        self.expr(cond);
        if negate {
            self.emit(&I::I32Eqz);
        }
    }

    fn expr(&mut self, e: &Expr) {
        match &e.kind {
            ExprKind::Const(c) => self.constant(*c, e.ty),
            ExprKind::Global(global) => self.emit(&I::GlobalGet(global.0)),
            // A handle is an address: moving or lending it copies the number. The
            // release verifier proved a moved-from local is not used again.
            ExprKind::Local(local) | ExprKind::Move(local) | ExprKind::Borrow(local) => {
                self.emit(&I::LocalGet(local.0));
            }
            ExprKind::Alloc(size) => {
                self.expr(size);
                let number = self.alloc_site();
                self.emit(&I::I32Const(number));
                self.emit(&I::Call(ALLOC));
            }
            ExprKind::Buf(op, args) => self.buf_op(*op, args),
            ExprKind::Vector(op, args) => self.vector(*op, args),
            ExprKind::Unary(op, operand) => self.unary(*op, operand, e.ty),
            ExprKind::Binary(op, lhs, rhs) => self.binary(*op, lhs, rhs),
            ExprKind::Call(id, args) => {
                for arg in args {
                    self.expr(arg);
                }
                // A job runs on the threads, through its dispatcher.
                let dispatcher = self
                    .host
                    .dispatch
                    .get(usize::try_from(id.0).unwrap_or(usize::MAX))
                    .copied()
                    .flatten();
                self.emit(&I::Call(dispatcher.unwrap_or(id.0 + self.offset)));
            }
            ExprKind::Env(op, args) => self.env(*op, args),
            ExprKind::CallIndirect(callee, args) => {
                for arg in args {
                    self.expr(arg);
                }
                self.callee(callee);
                let results = if e.ty == Ty::Void {
                    Vec::new()
                } else {
                    vec![e.ty]
                };
                let type_index = self.host.indirect_type(args, &results);
                self.emit(&I::CallIndirect {
                    type_index,
                    table_index: 0,
                });
            }
            ExprKind::Convert(operand) => {
                self.expr(operand);
                if let Some(instruction) = conversion(operand.ty, e.ty) {
                    self.emit(&instruction);
                }
            }
            ExprKind::Math(op, operand) => self.math(*op, operand),
        }
    }

    /// The environment of an indirect call, the function's last argument,
    /// then the position in the table it holds (decision 0026).
    fn callee(&mut self, callee: &Expr) {
        self.expr(callee);
        self.emit(&I::LocalTee(self.temp_callee));
        self.emit(&I::LocalGet(self.temp_callee));
        if !self.host.positions {
            self.emit(&I::I32Load(mem(0, 4)));
        }
    }

    /// An environment (decision 0026): static, below the heap; new, its
    /// header then its slots; or a slot read.
    fn env(&mut self, op: EnvOp, args: &[Expr]) {
        let positions = self.host.positions;
        match op {
            EnvOp::Static(f, _) if positions => {
                let position = self.host.table_position(f);
                self.emit(&I::I32Const(position));
            }
            EnvOp::Static(_, at) => self.emit(&I::I32Const(i32::try_from(at).unwrap_or(0))),
            EnvOp::Zero if positions => self.emit(&I::I32Const(-1)),
            EnvOp::Zero => {
                self.emit(&I::I32Const(
                    i32::try_from(perasc_ir::ZERO_ENV).unwrap_or(0),
                ));
            }
            EnvOp::New(_, owned) | EnvOp::Shared(owned) => {
                let bytes = 16 + 8 * args.len();
                self.emit(&I::I32Const(i32::try_from(bytes).unwrap_or(i32::MAX)));
                let site = self.alloc_site();
                self.emit(&I::I32Const(site));
                self.emit(&I::Call(ALLOC));
                self.emit(&I::LocalSet(self.temp_env));
                // A shared value (decision 0032) names no function: its +0
                // counts its weak holders, and it carries RC.
                let (position, flags) = match op {
                    EnvOp::New(f, _) => (self.host.table_position(f), SHARED),
                    _ => (0, SHARED | RC),
                };
                let owned = i32::try_from(owned).unwrap_or(i32::MAX);
                for (offset, word) in [(0, position), (4, 1), (8, owned), (12, flags)] {
                    self.emit(&I::LocalGet(self.temp_env));
                    self.emit(&I::I32Const(word));
                    self.emit(&I::I32Store(mem(offset, 4)));
                }
                for (i, slot) in args.iter().enumerate() {
                    self.emit(&I::LocalGet(self.temp_env));
                    self.expr(slot);
                    let offset = 16 + 8 * u64::try_from(i).unwrap_or(0);
                    // A buffer's handle, in the low half of its slot.
                    if slot.ty.is_handle() {
                        self.emit(&I::I32Store(mem(offset, 4)));
                    } else {
                        self.emit(&I::I64Store(mem(offset, 8)));
                    }
                }
                self.emit(&I::LocalGet(self.temp_env));
            }
            EnvOp::Load(slot) => {
                if let Some(env) = args.first() {
                    self.expr(env);
                }
                self.emit(&I::I64Load(mem(16 + 8 * u64::from(slot), 8)));
            }
            EnvOp::LoadHandle(slot) => {
                if let Some(env) = args.first() {
                    self.expr(env);
                }
                self.emit(&I::I32Load(mem(16 + 8 * u64::from(slot), 4)));
            }
            EnvOp::Store(slot) => {
                for arg in args {
                    self.expr(arg);
                }
                self.emit(&I::I64Store(mem(16 + 8 * u64::from(slot), 8)));
            }
            EnvOp::StoreHandle(slot) => {
                // The buffer it held released first: the lowering gives the
                // new one moved out of a local, which this cannot free.
                let offset = 16 + 8 * u64::from(slot);
                if let Some(env) = args.first() {
                    self.expr(env);
                    self.emit(&I::I32Load(mem(offset, 4)));
                    let site = self.site(format!("{} (rc field)", self.name));
                    self.emit(&I::I32Const(site));
                    self.emit(&I::Call(BUF_RELEASE));
                }
                for arg in args {
                    self.expr(arg);
                }
                self.emit(&I::I32Store(mem(offset, 4)));
            }
        }
    }

    /// A new allocation site of this function.
    fn alloc_site(&mut self) -> i32 {
        self.allocs += 1;
        self.site(format!("{} (alloc {})", self.name, self.allocs))
    }

    /// The address of element `index` of a buffer: its elements, plus
    /// `index * size`. `buffer` is a local: evaluating it twice costs nothing.
    fn element_address(&mut self, buffer: &Expr, index: &Expr, elem: Elem) {
        self.expr(buffer);
        self.emit(&I::I32Load(mem(8, 4)));
        self.expr(index);
        self.scale(elem);
        self.emit(&I::I32Add);
    }

    /// Multiplies the `i32` on the stack by the size of an element.
    fn scale(&mut self, elem: Elem) {
        let shift = elem.size().trailing_zeros();
        if shift > 0 {
            self.emit(&I::I32Const(i32::try_from(shift).unwrap_or(0)));
            self.emit(&I::I32Shl);
        }
    }

    fn buf_op(&mut self, op: BufOp, args: &[Expr]) {
        match (op, args) {
            (BufOp::New(elem), [cap]) => {
                self.expr(cap);
                let deep = if elem == Elem::Handle { DEEP } else { 0 };
                self.emit(&I::I32Const(i32::try_from(elem.size()).unwrap_or(1) | deep));
                let site = self.alloc_site();
                self.emit(&I::I32Const(site));
                self.emit(&I::Call(BUF_NEW));
            }
            (BufOp::Len, [buffer]) => {
                self.expr(buffer);
                self.emit(&I::I32Load(mem(0, 4)));
            }
            (BufOp::Get(elem), [buffer, index]) => {
                self.element_address(buffer, index, elem);
                self.emit(&load(elem));
            }
            (BufOp::Take, [buffer, index]) => {
                self.element_address(buffer, index, Elem::Handle);
                self.emit(&I::I32Load(mem(0, 4)));
            }
            // Only static environments: a copy is the same position.
            (BufOp::Clone, [buffer]) if self.host.positions => self.expr(buffer),
            (BufOp::Clone, [buffer]) => {
                self.expr(buffer);
                let site = self.alloc_site();
                self.emit(&I::I32Const(site));
                self.emit(&I::Call(BUF_CLONE));
            }
            // A literal only read: its header, written when the module was
            // instantiated (decision 0016).
            (BufOp::Static(_, at), []) => {
                self.emit(&I::I32Const(i32::try_from(at).unwrap_or(0)));
            }
            (BufOp::Literal(segment), []) => {
                let len = self
                    .data
                    .get(usize::try_from(segment).unwrap_or(usize::MAX))
                    .map_or(0, Vec::len);
                let len = i32::try_from(len).unwrap_or(i32::MAX);
                // h = buf_new(len, 1); memory.init into its bytes; length = len
                self.emit(&I::I32Const(len));
                self.emit(&I::I32Const(1));
                let site = self.alloc_site();
                self.emit(&I::I32Const(site));
                self.emit(&I::Call(BUF_NEW));
                self.emit(&I::LocalTee(self.temp_buffer));
                self.emit(&I::I32Load(mem(8, 4)));
                self.emit(&I::I32Const(0));
                self.emit(&I::I32Const(len));
                self.emit(&I::MemoryInit {
                    mem: 0,
                    data_index: segment,
                });
                self.emit(&I::LocalGet(self.temp_buffer));
                self.emit(&I::I32Const(len));
                self.emit(&I::I32Store(mem(0, 4)));
                self.emit(&I::LocalGet(self.temp_buffer));
            }
            (BufOp::Runtime(f), operands) => {
                for operand in operands {
                    self.expr(operand);
                }
                if f.result() == Ty::Owned {
                    // A new buffer: its site, for the allocator's messages.
                    let _ = self.alloc_site();
                }
                self.emit(&I::Call(self.host.runtime_index(f)));
            }
            // The verifier refuses any other shape.
            _ => self.emit(&I::Unreachable),
        }
    }

    /// Stores a buffer into an element of an array of buffers; the buffer it
    /// replaces is released.
    fn replace_element(&mut self, buffer: &Expr, index: &Expr, value: &Expr) {
        // The new buffer first; then the one it replaces is released.
        self.expr(value);
        self.emit(&I::LocalSet(self.temp_buffer));
        self.element_address(buffer, index, Elem::Handle);
        self.emit(&I::LocalTee(self.temp_len));
        self.emit(&I::I32Load(mem(0, 4)));
        self.releases += 1;
        let site = self.site(format!("{} (release {})", self.name, self.releases));
        self.emit(&I::I32Const(site));
        self.emit(&I::Call(BUF_RELEASE));
        self.emit(&I::LocalGet(self.temp_len));
        self.emit(&I::LocalGet(self.temp_buffer));
        self.emit(&I::I32Store(mem(0, 4)));
    }

    /// Adds the elements of `other` at the end of `buffer`.
    fn append(&mut self, buffer: &Expr, other: &Expr, elem: Elem) {
        let width = i32::try_from(elem.size()).unwrap_or(1);
        let other_len = Expr {
            kind: ExprKind::Buf(BufOp::Len, vec![other.clone()]),
            ty: Ty::I32,
        };
        let len = Expr {
            kind: ExprKind::Buf(BufOp::Len, vec![buffer.clone()]),
            ty: Ty::I32,
        };
        // Room first: it may move the elements, of `other` too when
        // both are the same buffer.
        self.expr(buffer);
        self.expr(&other_len);
        self.emit(&I::I32Const(width));
        let site = self.alloc_site();
        self.emit(&I::I32Const(site));
        self.emit(&I::Call(BUF_RESERVE));
        self.element_address(buffer, &len, elem);
        self.expr(other);
        self.emit(&I::I32Load(mem(8, 4)));
        self.expr(&other_len);
        self.scale(elem);
        self.emit(&I::MemoryCopy {
            src_mem: 0,
            dst_mem: 0,
        });
        self.expr(buffer);
        self.expr(&len);
        self.expr(&other_len);
        self.emit(&I::I32Add);
        self.emit(&I::I32Store(mem(0, 4)));
    }

    fn buf_stmt(&mut self, op: BufStmt, args: &[Expr]) {
        match (op, args) {
            (BufStmt::Set(Elem::Handle), [buffer, index, value]) => {
                self.replace_element(buffer, index, value);
            }
            (BufStmt::Set(elem), [buffer, index, value]) => {
                self.element_address(buffer, index, elem);
                self.expr(value);
                self.emit(&store(elem));
            }
            (BufStmt::Push(elem), [buffer, value]) => {
                // The value first, as written; then room, then the store.
                let temp = match elem.ty() {
                    Ty::I64 => self.temp_i64,
                    Ty::F32 => self.temp_f32,
                    Ty::F64 => self.temp_f64,
                    _ => self.temp_i32,
                };
                self.expr(value);
                self.emit(&I::LocalSet(temp));
                // Room is made by the runtime only when the buffer is full: a
                // call into another module, which most pushes do not need.
                let site = self.alloc_site();
                self.expr(buffer);
                self.emit(&I::I32Load(mem(0, 4)));
                self.expr(buffer);
                self.emit(&I::I32Load(mem(4, 4)));
                self.emit(&I::I32GeU);
                self.emit(&I::If(BlockType::Empty));
                self.frames.push(Frame::Other);
                self.expr(buffer);
                self.emit(&I::I32Const(1));
                self.emit(&I::I32Const(i32::try_from(elem.size()).unwrap_or(1)));
                self.emit(&I::I32Const(site));
                self.emit(&I::Call(BUF_RESERVE));
                self.frames.pop();
                self.emit(&I::End);
                let len = Expr {
                    kind: ExprKind::Buf(BufOp::Len, vec![buffer.clone()]),
                    ty: Ty::I32,
                };
                self.element_address(buffer, &len, elem);
                self.emit(&I::LocalGet(temp));
                self.emit(&store(elem));
                self.expr(buffer);
                self.expr(&len);
                self.emit(&I::I32Const(1));
                self.emit(&I::I32Add);
                self.emit(&I::I32Store(mem(0, 4)));
            }
            (BufStmt::Append(elem), [buffer, other]) => self.append(buffer, other, elem),
            (BufStmt::Truncate, [buffer, len]) => {
                self.expr(buffer);
                self.expr(len);
                self.emit(&I::I32Store(mem(0, 4)));
            }
            (BufStmt::CheckIndex, [index, len]) => {
                // Unsigned: a negative index is out of bounds too.
                self.expr(index);
                self.emit(&I::LocalTee(self.temp_i32));
                self.expr(len);
                self.emit(&I::LocalTee(self.temp_len));
                self.emit(&I::I32GeU);
                self.emit(&I::If(BlockType::Empty));
                self.frames.push(Frame::Other);
                self.emit(&I::LocalGet(self.temp_i32));
                self.emit(&I::LocalGet(self.temp_len));
                self.emit(&I::Call(BOUNDS));
                self.emit(&I::Unreachable);
                self.frames.pop();
                self.emit(&I::End);
            }
            (BufStmt::CheckOverflow, [fits]) => {
                // The host's `bounds` with a length of -1: an overflow.
                self.expr(fits);
                self.emit(&I::I32Eqz);
                self.emit(&I::If(BlockType::Empty));
                self.frames.push(Frame::Other);
                self.emit(&I::I32Const(-1));
                self.emit(&I::I32Const(-1));
                self.emit(&I::Call(BOUNDS));
                self.emit(&I::Unreachable);
                self.frames.pop();
                self.emit(&I::End);
            }
            // Only static environments: nothing to release.
            (BufStmt::Release, [buffer]) if self.host.positions => {
                self.expr(buffer);
                self.emit(&I::Drop);
            }
            (BufStmt::Release, [buffer]) => {
                self.expr(buffer);
                self.releases += 1;
                let number = self.site(format!("{} (release {})", self.name, self.releases));
                self.emit(&I::I32Const(number));
                self.emit(&I::Call(BUF_RELEASE));
            }
            _ => self.emit(&I::Unreachable),
        }
    }

    fn constant(&mut self, c: Const, ty: Ty) {
        let instruction = match (c, ty) {
            (Const::Int(v), Ty::I64) => I::I64Const(v),
            (Const::Int(v), _) => I::I32Const(i32::try_from(v).unwrap_or(i32::MIN)),
            (Const::Float(v), Ty::F32) => I::F32Const(Ieee32::from(narrow(v))),
            (Const::Float(v), _) => I::F64Const(Ieee64::from(v)),
            (Const::Bool(v), _) => I::I32Const(i32::from(v)),
        };
        self.emit(&instruction);
    }

    fn unary(&mut self, op: UnOp, operand: &Expr, ty: Ty) {
        match (op, ty) {
            // An unsigned conversion (decision 0024).
            (UnOp::ConvertU, _) => {
                self.expr(operand);
                let instruction = match (operand.ty, ty) {
                    (Ty::I32, Ty::I64) => I::I64ExtendI32U,
                    (Ty::I32, Ty::F32) => I::F32ConvertI32U,
                    (Ty::I32, Ty::F64) => I::F64ConvertI32U,
                    (Ty::I64, Ty::F32) => I::F32ConvertI64U,
                    (Ty::I64, Ty::F64) => I::F64ConvertI64U,
                    (Ty::I64, Ty::I32) => I::I32WrapI64,
                    (Ty::F32, Ty::I32) => I::I32TruncSatF32U,
                    (Ty::F64, Ty::I32) => I::I32TruncSatF64U,
                    (Ty::F32, Ty::I64) => I::I64TruncSatF32U,
                    (Ty::F64, Ty::I64) => I::I64TruncSatF64U,
                    // The same type: nothing to do; the verifier refuses the rest.
                    _ => return,
                };
                self.emit(&instruction);
            }
            // The same bits as the other type (decision 0026).
            (UnOp::Bits, _) => {
                self.expr(operand);
                let instruction = match (operand.ty, ty) {
                    (Ty::F64, Ty::I64) => I::I64ReinterpretF64,
                    (Ty::I64, Ty::F64) => I::F64ReinterpretI64,
                    (Ty::F32, Ty::I32) => I::I32ReinterpretF32,
                    (Ty::I32, Ty::F32) => I::F32ReinterpretI32,
                    _ => return,
                };
                self.emit(&instruction);
            }
            (UnOp::Neg, Ty::I32) => {
                self.emit(&I::I32Const(0));
                self.expr(operand);
                self.emit(&I::I32Sub);
            }
            (UnOp::Neg, Ty::I64) => {
                self.emit(&I::I64Const(0));
                self.expr(operand);
                self.emit(&I::I64Sub);
            }
            (UnOp::Neg, Ty::F32) => {
                self.expr(operand);
                self.emit(&I::F32Neg);
            }
            (UnOp::Neg, _) => {
                self.expr(operand);
                self.emit(&I::F64Neg);
            }
            (UnOp::Not, _) => {
                self.expr(operand);
                self.emit(&I::I32Eqz);
            }
            (UnOp::BitNot, Ty::I64) => {
                self.expr(operand);
                self.emit(&I::I64Const(-1));
                self.emit(&I::I64Xor);
            }
            (UnOp::BitNot, _) => {
                self.expr(operand);
                self.emit(&I::I32Const(-1));
                self.emit(&I::I32Xor);
            }
        }
    }

    fn binary(&mut self, op: BinOp, lhs: &Expr, rhs: &Expr) {
        // Short-circuit: the right operand runs only when needed.
        if matches!(op, BinOp::And | BinOp::Or) {
            self.expr(lhs);
            self.emit(&I::If(BlockType::Result(ValType::I32)));
            self.frames.push(Frame::Other);
            if op == BinOp::And {
                self.expr(rhs);
                self.emit(&I::Else);
                self.emit(&I::I32Const(0));
            } else {
                self.emit(&I::I32Const(1));
                self.emit(&I::Else);
                self.expr(rhs);
            }
            self.frames.pop();
            self.emit(&I::End);
            return;
        }
        self.expr(lhs);
        self.expr(rhs);
        if matches!(op, BinOp::Pow | BinOp::Atan2) {
            let h = if op == BinOp::Pow {
                HostMath::Pow
            } else {
                HostMath::Atan2
            };
            self.host_call(h, lhs.ty);
            return;
        }
        let instruction = match lhs.ty {
            Ty::I32 | Ty::Bool | Ty::Owned | Ty::Borrowed => int32(op),
            Ty::I64 => int64(op),
            Ty::F32 => float32(op),
            Ty::F64 | Ty::Void | Ty::V128 => float64(op),
        };
        self.emit(&instruction);
    }

    /// A vector operation (decision 0078, prototype): WebAssembly's own.
    fn vector(&mut self, op: VecOp, args: &[Expr]) {
        for arg in args {
            if !matches!(op, VecOp::Load(_) | VecOp::Store(_) | VecOp::Make(_)) {
                self.expr(arg);
            }
        }
        match (op, args) {
            (VecOp::Load(l), [buffer, index]) => {
                self.element_address(buffer, index, l.elem());
                self.emit(&I::V128Load(mem(0, l.elem().size())));
            }
            (VecOp::Store(l), [buffer, index, value]) => {
                self.element_address(buffer, index, l.elem());
                self.expr(value);
                self.emit(&I::V128Store(mem(0, l.elem().size())));
            }
            (VecOp::Make(l), lanes) => {
                for (k, lane) in lanes.iter().enumerate() {
                    self.expr(lane);
                    let k = u8::try_from(k).unwrap_or(0);
                    if k == 0 {
                        self.emit(&simd::splat_lanes(l));
                    } else {
                        self.emit(&simd::replace_lane(l, k));
                    }
                }
            }
            (VecOp::Splat(l), _) => self.emit(&simd::splat_lanes(l)),
            // `[a, b, mask]`: the mask's lanes made all ones where not zero,
            // so that a lane is chosen whole, then `v128.bitselect`.
            (VecOp::Select, _) => {
                self.emit(&I::V128Const(0));
                self.emit(&I::I32x4Ne);
                self.emit(&I::V128Bitselect);
            }
            (VecOp::Lane(l, k), _) => self.emit(&simd::extract_lane(l, k)),
            (op, _) => {
                if let Some(instruction) = simd::lanes_op(op) {
                    self.emit(&instruction);
                }
            }
        }
    }

    fn math(&mut self, op: MathOp, operand: &Expr) {
        self.expr(operand);
        if let Some(h) = op.host() {
            self.host_call(h, operand.ty);
            return;
        }
        let instruction = match (op, operand.ty) {
            (MathOp::Round, Ty::F32) => {
                self.emit(&I::F64PromoteF32);
                self.js_round();
                I::F32DemoteF64
            }
            (MathOp::Round, _) => return self.js_round(),
            (MathOp::Abs, Ty::I32) => return self.int_abs(false),
            (MathOp::Abs, Ty::I64) => return self.int_abs(true),
            (MathOp::Abs, Ty::F32) => I::F32Abs,
            (MathOp::Sqrt, Ty::F32) => I::F32Sqrt,
            (MathOp::Floor, Ty::F32) => I::F32Floor,
            (MathOp::Ceil, Ty::F32) => I::F32Ceil,
            (MathOp::Trunc, Ty::F32) => I::F32Trunc,
            (MathOp::RoundEven, Ty::F32) => I::F32Nearest,
            (MathOp::Abs, _) => I::F64Abs,
            (MathOp::Sqrt, _) => I::F64Sqrt,
            (MathOp::Floor, _) => I::F64Floor,
            (MathOp::Ceil, _) => I::F64Ceil,
            (MathOp::Trunc, _) => I::F64Trunc,
            (MathOp::RoundEven, _) => I::F64Nearest,
            // Computed by `Math`, above.
            _ => I::Unreachable,
        };
        self.emit(&instruction);
    }

    /// A function of `Math` on the operands on the stack, of type `ty`: an
    /// `f32` goes through `f64`, as JavaScript computes.
    fn host_call(&mut self, h: HostMath, ty: Ty) {
        let narrow = ty == Ty::F32;
        if narrow && h.binary() {
            // The second operand is on top: widened through a scratch local.
            self.emit(&I::LocalSet(self.temp_f32));
            self.emit(&I::F64PromoteF32);
            self.emit(&I::LocalGet(self.temp_f32));
        }
        if narrow {
            self.emit(&I::F64PromoteF32);
        }
        self.emit(&I::Call(self.host.index(h)));
        if narrow {
            self.emit(&I::F32DemoteF64);
        }
    }

    /// `x < 0 ? 0 - x : x`, wrapping for the smallest value, with a scratch local.
    /// JavaScript's `Math.round` of the `f64` on the stack, in the module
    /// (finding F127): the floor, one more where what is left is at least a
    /// half, chosen with no branch, and the operand's sign kept, so that
    /// `Math.round(-0.4)` is `-0` (finding F129). `x - floor(x)` is exact
    /// for every finite `x`; NaN and the infinities give themselves.
    fn js_round(&mut self) {
        let x = self.temp_f64;
        self.emit(&I::LocalSet(x));
        for i in [
            I::LocalGet(x),
            I::F64Floor,
            I::F64Const(1.0.into()),
            I::F64Add,
            I::LocalGet(x),
            I::F64Floor,
            I::LocalGet(x),
            I::LocalGet(x),
            I::F64Floor,
            I::F64Sub,
            I::F64Const(0.5.into()),
            I::F64Ge,
            I::Select,
            I::LocalGet(x),
            I::F64Copysign,
        ] {
            self.emit(&i);
        }
    }

    fn int_abs(&mut self, wide: bool) {
        let (temp, zero, sub, lt) = if wide {
            (self.temp_i64, I::I64Const(0), I::I64Sub, I::I64LtS)
        } else {
            (self.temp_i32, I::I32Const(0), I::I32Sub, I::I32LtS)
        };
        self.emit(&I::LocalSet(temp));
        self.emit(&zero);
        self.emit(&I::LocalGet(temp));
        self.emit(&sub);
        self.emit(&I::LocalGet(temp));
        self.emit(&I::LocalGet(temp));
        self.emit(&zero);
        self.emit(&lt);
        self.emit(&I::Select);
    }
}

/// A memory access at `offset`, aligned to `size` bytes.
const fn mem(offset: u64, size: u32) -> MemArg {
    MemArg {
        offset,
        align: size.trailing_zeros(),
        target: MemArgTarget::Memory(0),
        ordering: None,
    }
}

const fn load(elem: Elem) -> I<'static> {
    match elem {
        Elem::U8 => I::I32Load8U(mem(0, 1)),
        Elem::I8 => I::I32Load8S(mem(0, 1)),
        Elem::I16 => I::I32Load16S(mem(0, 2)),
        Elem::U16 => I::I32Load16U(mem(0, 2)),
        Elem::I32 | Elem::U32 | Elem::Bool | Elem::Handle => I::I32Load(mem(0, 4)),
        Elem::I64 | Elem::U64 => I::I64Load(mem(0, 8)),
        Elem::F32 => I::F32Load(mem(0, 4)),
        Elem::F64 => I::F64Load(mem(0, 8)),
    }
}

const fn store(elem: Elem) -> I<'static> {
    match elem {
        Elem::U8 | Elem::I8 => I::I32Store8(mem(0, 1)),
        Elem::I16 | Elem::U16 => I::I32Store16(mem(0, 2)),
        Elem::I32 | Elem::U32 | Elem::Bool | Elem::Handle => I::I32Store(mem(0, 4)),
        Elem::I64 | Elem::U64 => I::I64Store(mem(0, 8)),
        Elem::F32 => I::F32Store(mem(0, 4)),
        Elem::F64 => I::F64Store(mem(0, 8)),
    }
}

/// An `f64` constant as `f32`, rounded to nearest as in Rust's `as`.
#[allow(clippy::cast_possible_truncation)]
const fn narrow(v: f64) -> f32 {
    v as f32
}

const fn int32(op: BinOp) -> I<'static> {
    match op {
        BinOp::Add => I::I32Add,
        BinOp::Sub => I::I32Sub,
        BinOp::Mul => I::I32Mul,
        BinOp::Div => I::I32DivS,
        BinOp::Rem => I::I32RemS,
        BinOp::BitAnd | BinOp::And => I::I32And,
        BinOp::BitOr | BinOp::Or => I::I32Or,
        BinOp::BitXor => I::I32Xor,
        BinOp::Shl => I::I32Shl,
        BinOp::Shr => I::I32ShrS,
        BinOp::Eq => I::I32Eq,
        BinOp::Ne => I::I32Ne,
        BinOp::Lt => I::I32LtS,
        BinOp::Le => I::I32LeS,
        BinOp::Gt => I::I32GtS,
        BinOp::Ge => I::I32GeS,
        BinOp::DivU => I::I32DivU,
        BinOp::RemU => I::I32RemU,
        BinOp::ShrU => I::I32ShrU,
        BinOp::LtU => I::I32LtU,
        BinOp::LeU => I::I32LeU,
        BinOp::GtU => I::I32GtU,
        BinOp::GeU => I::I32GeU,
        BinOp::Pow | BinOp::Atan2 | BinOp::Min | BinOp::Max => I::Unreachable,
    }
}

const fn int64(op: BinOp) -> I<'static> {
    match op {
        BinOp::Add => I::I64Add,
        BinOp::Sub => I::I64Sub,
        BinOp::Mul => I::I64Mul,
        BinOp::Div => I::I64DivS,
        BinOp::Rem => I::I64RemS,
        BinOp::BitAnd | BinOp::And => I::I64And,
        BinOp::BitOr | BinOp::Or => I::I64Or,
        BinOp::BitXor => I::I64Xor,
        BinOp::Shl => I::I64Shl,
        BinOp::Shr => I::I64ShrS,
        BinOp::Eq => I::I64Eq,
        BinOp::Ne => I::I64Ne,
        BinOp::Lt => I::I64LtS,
        BinOp::Le => I::I64LeS,
        BinOp::Gt => I::I64GtS,
        BinOp::Ge => I::I64GeS,
        BinOp::DivU => I::I64DivU,
        BinOp::RemU => I::I64RemU,
        BinOp::ShrU => I::I64ShrU,
        BinOp::LtU => I::I64LtU,
        BinOp::LeU => I::I64LeU,
        BinOp::GtU => I::I64GtU,
        BinOp::GeU => I::I64GeU,
        BinOp::Pow | BinOp::Atan2 | BinOp::Min | BinOp::Max => I::Unreachable,
    }
}

const fn float32(op: BinOp) -> I<'static> {
    match op {
        BinOp::Sub => I::F32Sub,
        BinOp::Mul => I::F32Mul,
        BinOp::Div => I::F32Div,
        BinOp::Eq => I::F32Eq,
        BinOp::Ne => I::F32Ne,
        BinOp::Lt => I::F32Lt,
        BinOp::Le => I::F32Le,
        BinOp::Gt => I::F32Gt,
        BinOp::Ge => I::F32Ge,
        BinOp::Min => I::F32Min,
        BinOp::Max => I::F32Max,
        // `+`; other operators never reach floats (the checker refuses them).
        _ => I::F32Add,
    }
}

const fn float64(op: BinOp) -> I<'static> {
    match op {
        BinOp::Sub => I::F64Sub,
        BinOp::Mul => I::F64Mul,
        BinOp::Div => I::F64Div,
        BinOp::Eq => I::F64Eq,
        BinOp::Ne => I::F64Ne,
        BinOp::Lt => I::F64Lt,
        BinOp::Le => I::F64Le,
        BinOp::Gt => I::F64Gt,
        BinOp::Ge => I::F64Ge,
        BinOp::Min => I::F64Min,
        BinOp::Max => I::F64Max,
        _ => I::F64Add,
    }
}

/// The instruction converting `from` to `to`; float-to-integer saturates.
const fn conversion(from: Ty, to: Ty) -> Option<I<'static>> {
    Some(match (from, to) {
        (Ty::I32, Ty::I64) => I::I64ExtendI32S,
        // A `bool` in an environment's slot (decision 0026).
        (Ty::Bool, Ty::I64) => I::I64ExtendI32U,
        (Ty::I64, Ty::Bool | Ty::I32) => I::I32WrapI64,
        (Ty::I32, Ty::F32) => I::F32ConvertI32S,
        (Ty::I32, Ty::F64) => I::F64ConvertI32S,
        (Ty::I64, Ty::F32) => I::F32ConvertI64S,
        (Ty::I64, Ty::F64) => I::F64ConvertI64S,
        (Ty::F32, Ty::I32) => I::I32TruncSatF32S,
        (Ty::F64, Ty::I32) => I::I32TruncSatF64S,
        (Ty::F32, Ty::I64) => I::I64TruncSatF32S,
        (Ty::F64, Ty::I64) => I::I64TruncSatF64S,
        (Ty::F32, Ty::F64) => I::F64PromoteF32,
        (Ty::F64, Ty::F32) => I::F32DemoteF64,
        _ => return None,
    })
}

/// The first line of the loader's imports: what the module is instantiated
/// with. `vite-plugin-peras` keeps the imports and the exports, and replaces the
/// part between [`LOAD_MARKER`] and [`EXPORTS_MARKER`]: do not change them.
pub const IMPORTS_MARKER: &str = "// perasc:imports";
/// The first line of the part that loads the module into `$instance`.
/// Every name the loader declares starts with `$`, which a Peras name cannot:
/// an exported function or a parameter never hides one.
pub const LOAD_MARKER: &str = "// perasc:load (needs `$imports`)";
/// The line after which the loader only needs `$instance`.
pub const EXPORTS_MARKER: &str = "// perasc:exports (needs `$instance`)";

/// What a loader needs to link the debug allocator into a module using the heap.
#[derive(Debug, Clone, Copy)]
pub struct Runtime<'a> {
    /// The allocator module: `perasc_runtime::DEBUG_ALLOCATOR` or the TLSF one.
    pub allocator: &'a [u8],
    /// The sites of the module, from [`compile_module`].
    pub sites: &'a [String],
    /// The message of each fault kind, kind 1 first, in the user's language,
    /// with `{alloc}`, `{release}`, `{count}` and `{size}` to fill in.
    pub faults: &'a [String],
    /// The message of an index out of bounds, with `{index}` and `{length}`.
    pub bounds: &'a str,
    /// The message of an integer overflow, in a debug build: `bounds` is
    /// called with a length of -1.
    pub overflow: &'a str,
    /// In a debug build, `$given`, which holds the values JavaScript gives to
    /// their types, and `$shapes`, those of each exported function's
    /// parameters (decision 0093).
    pub given: Option<&'a str>,
    /// When the module uses WebAssembly SIMD, in its runtime or its loops:
    /// the message thrown before loading it where the engine has none.
    pub simd: Option<&'a str>,
    /// When the module runs its `parallel for` loops on threads: where the
    /// shared bit of each memory import is.
    pub threads: Option<Threads>,
    /// The runtime is linked into the module's `.wasm` (`perasc_runtime::link`,
    /// decision 0016): the loader reads it from the module's exports named
    /// `peras_rt.`, instead of instantiating `allocator` first. Never with
    /// threads.
    pub linked: bool,
}

/// Where a module built with threads, and its runtime, declare their memory
/// import: the byte a page that can share memory sets to `0x03`.
#[derive(Debug, Clone, Copy)]
pub struct Threads {
    /// In the runtime, which imports its memory from `env.memory`.
    pub runtime_flag: usize,
    /// In the module, which imports it from the runtime.
    pub module_flag: usize,
}

/// Decision 0058: in a module worker, the messages that arrive before the
/// module is loaded, held by a listener added first, which stops them.
const WORKER_HOLD: &str = "const $held = typeof WorkerGlobalScope === \"function\" && globalThis instanceof WorkerGlobalScope ? [] : null;\n\
const $hold = (e) => { $held.push(e); e.stopImmediatePropagation(); };\n\
if ($held) addEventListener(\"message\", $hold);\n";

/// Decision 0058: the messages held given back, in their order, once the
/// module that imports this one has run and added its listeners; those that
/// arrive until then are held too, so that the order is kept.
const WORKER_REPLAY: &str = "if ($held) setTimeout(() => { removeEventListener(\"message\", $hold); for (const e of $held) dispatchEvent(new MessageEvent(\"message\", { data: e.data, origin: e.origin, lastEventId: e.lastEventId, source: e.source, ports: [...e.ports] })); });\n";

/// The smallest module that uses WebAssembly SIMD, `v128.const` in a
/// function: an engine that validates it has SIMD.
const SIMD_PROBE: &str = "0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,22,1,20,0,253,12,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,11";

/// A JavaScript ES module that loads the `.wasm` file next to it and exports its
/// functions; `bool` results become JavaScript booleans. A module that uses the
/// heap also gets the debug allocator, which throws a `PerasMemoryError` on a
/// memory bug, and an `__perasHeap` export to count live blocks and check leaks.
#[must_use]
pub fn js_loader(module: &Module, wasm_file: &str, runtime: Option<&Runtime<'_>>) -> String {
    let mut js = format!(
        "// Generated by perasc. Loads {wasm_file} and exports its functions.\n{IMPORTS_MARKER}\n"
    );
    let heap = module.needs_runtime();
    if let Some(message) = runtime.and_then(|r| r.simd) {
        let _ = writeln!(
            js,
            "if (!WebAssembly.validate(new Uint8Array([{SIMD_PROBE}]))) throw new Error({});",
            js_string(message)
        );
    }
    match runtime.filter(|_| heap) {
        Some(runtime) => js.push_str(&runtime_imports(
            runtime,
            &module.runtime_fns(),
            crosses_map(module),
            &job_dispatch(module),
        )),
        None if heap => js.push_str(
            "throw new Error(\"perasc: this module uses the heap but was built without its runtime\");\n",
        ),
        None => js.push_str("const $imports = { Math };\n"),
    }
    let threads = runtime.is_some_and(|r| r.threads.is_some()) && heap;
    // A module whose memory may be shared is patched before it is compiled.
    let patched = |bytes: &str| {
        if threads {
            format!("$patch({bytes})")
        } else {
            bytes.to_owned()
        }
    };
    let stream = if threads {
        "false"
    } else {
        "response.headers.get(\"content-type\")?.startsWith(\"application/wasm\")"
    };
    // Decision 0058: in a module worker, the messages that arrive while the
    // module loads held, at the end of the imports, which a page built by
    // `vite-plugin-peras` keeps too.
    js.push_str(WORKER_HOLD);
    let read_file = patched("await (await import(\"node:fs/promises\")).readFile($url)");
    let downloaded = patched("await response.arrayBuffer()");
    let _ = write!(
        js,
        "{LOAD_MARKER}\n\
         const $url = new URL(\"./{wasm_file}\", import.meta.url);\n\
         const $load = async () => {{\n  \
         if ($url.protocol === \"file:\")\n    \
         return WebAssembly.instantiate({read_file}, $imports);\n  \
         const response = await fetch($url);\n  \
         if (!response.ok) throw new Error(`Peras: cannot load ${{response.url}} (${{response.status}})`);\n  \
         // Compiled while it downloads, when the server labels it as WebAssembly.\n  \
         return {stream}\n    \
         ? WebAssembly.instantiateStreaming(response, $imports)\n    \
         : WebAssembly.instantiate({downloaded}, $imports);\n\
         }};\n\
         const {{ instance: $instance }} = await $load();\n\
         {EXPORTS_MARKER}\n\
         const $wasm = $instance.exports;\n",
    );
    if heap && runtime.is_some_and(|r| r.linked && r.threads.is_none()) {
        js.push_str(&linked_runtime(module));
    }
    if threads {
        js.push_str(&start_threads(module));
    }
    if module
        .functions
        .iter()
        .any(|f| f.exported && f.shape.is_some())
    {
        js.push_str(VALUE_HELPERS);
    }
    let given = runtime.and_then(|r| r.given);
    if let Some(given) = given {
        js.push_str(given);
    }
    let (areas, stops) = function_exports(module, heap, given.is_some(), &mut js);
    if stops && module.globals.iter().any(|g| g.ty == Ty::Borrowed) {
        js.push_str("$variables();\n");
    }
    if heap {
        js.push_str(&heap_export(module, threads, areas, stops));
    }
    if js.contains(HELPERS_MARKER) {
        let helpers = used_helpers(&heap_helpers(stops, areas), &js);
        js = js.replacen(HELPERS_MARKER, &helpers, 1);
    }
    // Decision 0058: the messages held given back, at the end of the
    // exports, which a page built by `vite-plugin-peras` keeps too.
    js.push_str(WORKER_REPLAY);
    js
}

/// The exported functions, as a loader gives them to JavaScript, `given` where
/// it holds what they are given to its types; whether one borrows a string,
/// for which it keeps a block (decision 0065), and whether one may leave blocks
/// when an error stops it, or stops the copy of what it is given (finding
/// F403).
fn function_exports(module: &Module, heap: bool, given: bool, js: &mut String) -> (bool, bool) {
    let (mut slots, mut stops) = (0, false);
    // Finding F319: a function that holds a block, or makes one through what
    // it calls, leaves it when an error stops it, whatever stops it.
    let holds = |f: &Function| f.locals.iter().any(|l| l.ty == Ty::Owned);
    let held = heap && module.functions.iter().any(holds);
    let makes = perasc_ir::frame::allocating(&module.functions);
    for (f, makes) in module.functions.iter().zip(makes) {
        if !f.exported {
            continue;
        }
        let leaves = held && (makes.is_some() || holds(f));
        let given = given && f.param_count > 0;
        let value = if f.shape.is_some() || leaves || given || f.ret == Ty::Bool {
            wrapper(f, leaves, given, &mut slots)
        } else {
            ["$wasm.", &f.name].concat()
        };
        stops |= leaves || value.contains(STOPPED);
        let (before, after) = exported(&f.name);
        let name = safe(&f.name);
        for piece in [before, "const ", &name, " = ", &value, ";\n", &after] {
            js.push_str(piece);
        }
    }
    (slots > 0, stops)
}

/// An exported function JavaScript cannot call as it is: its values looked at
/// (`given`), changed to what WebAssembly takes, and its result back.
fn wrapper(f: &Function, leaves: bool, given: bool, slots: &mut usize) -> String {
    let (params, body) = if let Some(shape) = &f.shape {
        object_wrapper(&f.name, shape, leaves)
    } else {
        // Named one by one where a call may leave blocks or its values are
        // looked at: spread, they would slow a small one.
        let params = if leaves || given {
            let names: Vec<String> = f.params().map(|l| safe(&l.name)).collect();
            names.join(", ")
        } else {
            "...args".to_owned()
        };
        let flag = if f.ret == Ty::Bool { " !== 0" } else { "" };
        let body = [&call(&f.name, &params, leaves), flag].concat();
        (params, body)
    };
    let mut body = strings::number_slots(&body, slots);
    if given {
        if !body.starts_with('{') {
            body = ["{ return ", &body, "; }"].concat();
        }
        let shapes = ["{ $given($shapes.", &f.name, ", { ", &params, " }); "].concat();
        body = [&shapes, body.as_str(), " }"].concat();
    }
    ["(", &params, ") => ", &body].concat()
}

/// A call of a function of the module; through `$call` where it may leave
/// blocks when an error stops it (finding F319).
fn call(name: &str, args: &str, leaves: bool) -> String {
    let (open, comma) = match (leaves, args.is_empty()) {
        (false, _) => ("$wasm.", "("),
        (true, true) => ("$call($wasm.", ""),
        (true, false) => ("$call($wasm.", ", "),
    };
    [open, name, comma, args, ")"].concat()
}

/// What a wrapper does with an error that may leave blocks it has no name for.
const STOPPED: &str = " } catch (e) { $stopped(e);";

/// The heap's helpers, piece by piece. Where a call may be stopped with
/// blocks of its own (`stops`), `$stopped` has them given back once its stack
/// is gone, by `$settle`: every block but the arrays the page holds, noted as
/// they are made, and those of the module's variables, noted by `$variables`
/// as it starts, each a handle and the data it points to. After a memory bug
/// nothing is given back: the memory is not to be trusted (finding F319).
/// Elsewhere, nothing is noted.
fn heap_helpers(stops: bool, areas: bool) -> String {
    let [arrays, stopped, page, owner, released, given] = HEAP_HELPERS;
    let (collect, hold, drop, free) = if stops {
        (
            "{ $arrays.delete(h); $runtime.buf_release(h, 0); }",
            " $arrays.add(h);",
            " $arrays.delete(h);",
            // A block kept for a string is forgotten with the others: its
            // call may have stopped at a later argument, before it ended.
            if areas {
                "$freeAreas();\n  if ($stop.due) $areas.length = 0;\n  "
            } else {
                ""
            },
        )
    } else {
        ("$runtime.buf_release(h, 0)", "", "", "")
    };
    [
        arrays, free, stopped, collect, page, hold, owner, drop, released, drop, given,
    ]
    .concat()
}

/// Where the heap's helpers go in a loader, once it is known which it uses.
const HELPERS_MARKER: &str = "// perasc:helpers\n";

/// The words of a text: its runs of letters, digits, `_` and `$`.
fn words(text: &str) -> impl Iterator<Item = &str> {
    text.split(|c: char| !(c.is_alphanumeric() || c == '_' || c == '$'))
        .filter(|w| !w.is_empty())
}

/// The top-level definitions of `helpers` that `rest` names, directly or
/// through another one kept, in their order: a loader carries only the
/// helpers its functions use. A definition starts at a line with no
/// indentation, `const $name =` or `class Name`; the comments just above it
/// go with it.
fn used_helpers(helpers: &str, rest: &str) -> String {
    let mut chunks: Vec<(String, String)> = Vec::new();
    let mut pending = String::new();
    for line in helpers.split_inclusive('\n') {
        let name = line
            .strip_prefix("const ")
            .or_else(|| line.strip_prefix("class "))
            .and_then(|r| r.split([' ', '=']).next())
            .filter(|n| !n.is_empty());
        match name {
            Some(n) => chunks.push((n.to_owned(), std::mem::take(&mut pending) + line)),
            None if line.starts_with("//") => pending.push_str(line),
            None => match chunks.last_mut() {
                Some((_, code)) => code.push_str(line),
                None => pending.push_str(line),
            },
        }
    }
    // A name is used where it is one of a text's words, so each text is read
    // once, and the definitions kept are those reached from `rest` (decision
    // 0065: trying every name in every kept definition took 0.6 ms a module
    // once the strings' helpers grew).
    let mut by_name: std::collections::HashMap<&str, Vec<usize>> = std::collections::HashMap::new();
    for (i, (name, _)) in chunks.iter().enumerate() {
        by_name.entry(name.as_str()).or_default().push(i);
    }
    let reach = |word: &str, kept: &mut [bool], queue: &mut Vec<usize>| {
        for &i in by_name.get(word).map_or(&[][..], Vec::as_slice) {
            if !kept[i] {
                kept[i] = true;
                queue.push(i);
            }
        }
    };
    let mut kept = vec![false; chunks.len()];
    let mut queue = Vec::new();
    for w in words(rest) {
        reach(w, &mut kept, &mut queue);
    }
    while let Some(i) = queue.pop() {
        let name = chunks[i].0.as_str();
        for w in words(&chunks[i].1) {
            // A definition does not keep one of its own name.
            if w != name {
                reach(w, &mut kept, &mut queue);
            }
        }
    }
    pending
        + &chunks
            .into_iter()
            .zip(kept)
            .filter(|(_, k)| *k)
            .map(|((_, code), _)| code)
            .collect::<String>()
}

/// An exported function taking or returning structures, as JavaScript objects:
/// a parameter object is passed field by field, and the results, which
/// WebAssembly returns as an array when there are several, become an object.
/// Its parameters and its body.
fn object_wrapper(name: &str, shape: &JsShape, leaves: bool) -> (String, String) {
    let params: Vec<String> = shape.params.iter().map(|(n, _)| safe(n)).collect();
    let mut marshal = Marshal {
        frame: shape.frame,
        ..Marshal::default()
    };
    for (param, (_, value)) in params.iter().zip(&shape.params) {
        flatten(param, value, false, &mut marshal);
    }
    // What was given for good is left by an argument that cannot be read, and
    // a result by an object that cannot be changed.
    let given = marshal.given && marshal.args.len() > 1;
    marshal.caught |= leaves && (given || !shape.writeback.is_empty());
    let call = call(name, &marshal.args.join(", "), leaves && !marshal.caught);
    // WebAssembly returns the result, then the numbers of the `inout` objects.
    let back: usize = shape.writeback.iter().map(|(_, s)| numbers(s)).sum();
    let given = shape.result.as_ref().map_or(0, |r| r.scalars().len());
    let many = given + back > 1;
    let mut index = 0;
    let value = shape
        .result
        .as_ref()
        .map(|result| rebuild(result, many, &mut index));
    let mut assigns = Vec::new();
    for (param, value) in &shape.writeback {
        write_back(&safe(param), value, many, &mut index, &mut assigns);
    }
    let assigns = assigns.join(" ");
    let plain = marshal.buffers == 0 && !marshal.caught;
    // `$` cannot start a Peras name, so `$r` never hides a parameter.
    let body = match (value, assigns.is_empty()) {
        (None, true) if plain => call,
        (None, true) => format!("{call};"),
        (None, false) => format!("const $r = {call}; {assigns}"),
        (Some(value), true) => format!("const $r = {call}; return {value};"),
        (Some(value), false) => format!("const $r = {call}; {assigns} return {value};"),
    };
    let params = params.join(", ");
    if plain {
        let body = if body.ends_with(';') {
            format!("{{ {body} }}")
        } else {
            body
        };
        return (params, body);
    }
    (params, marshal.around(&body))
}

/// The columns of an array of structures: their kinds as JavaScript reads
/// them (`bool` as a number, turned back by `!== 0`), and a function building
/// element `i` from the columns `c`.
/// The names of the variants of an enumeration, as a JavaScript array.
fn variant_names(variants: &[(String, Vec<Shape>)]) -> String {
    let names: Vec<String> = variants.iter().map(|(v, _)| format!("\"{v}\"")).collect();
    format!("[{}]", names.join(", "))
}

fn rows(element: &Shape) -> (String, String) {
    let mut columns = Vec::new();
    record_columns("v", element, 0, false, &mut columns);
    let kinds: Vec<String> = columns
        .iter()
        .map(|(_, kind)| {
            let kind = if kind == "bool" { "i32" } else { kind.as_str() };
            format!("\"{kind}\"")
        })
        .collect();
    let mut index = 0;
    let object = rebuild_at(element, &mut index, &|k| format!("c[{k}][i]"), false);
    (kinds.join(", "), format!("(c, i) => {object}"))
}

/// Starts the threads of a module built with them, once it is loaded.
fn start_threads(module: &Module) -> String {
    let kinds: Vec<String> = job_kinds(module)
        .iter()
        .map(|k| {
            let k: Vec<String> = k.iter().map(|k| format!("\"{k}\"")).collect();
            format!("[{}]", k.join(", "))
        })
        .collect();
    format!(
        "if ($shared) $threads = await $startThreads(await WebAssembly.compile($moduleBytes), [{}]);\n",
        kinds.join(", ")
    )
}

/// The kind of each argument of each job after `start` and `end`, as the
/// threads read them: an `i64` as a `BigInt`, any other as a number.
/// Each job's kinds, and the fewest turns its loop is split from: two when a
/// turn holds a loop or a call, a heavy turn, a band of rows; 256 otherwise,
/// waking the threads costing more than such turns (decision 0031).
fn job_dispatch(module: &Module) -> Vec<(Vec<&'static str>, u32)> {
    let heavy = module
        .functions
        .iter()
        .filter(|f| f.job)
        .map(|f| turns_are_heavy(&f.body));
    job_kinds(module)
        .into_iter()
        .zip(heavy)
        .map(|(kinds, heavy)| (kinds, if heavy { 2 } else { 256 }))
        .collect()
}

/// Whether the loop over a job's turns holds a loop or a call: what a turn
/// holds is that loop's body. The optimizations may put the loop under an
/// `if` or in a block, as the check of its bounds made once does (F019).
fn turns_are_heavy(stmts: &[Stmt]) -> bool {
    stmts.iter().any(|s| match s {
        Stmt::Loop { body, .. } => holds_loop_or_call(body),
        Stmt::If {
            then, otherwise, ..
        } => turns_are_heavy(then) || turns_are_heavy(otherwise),
        Stmt::Block(body) => turns_are_heavy(body),
        _ => false,
    })
}

/// Whether statements hold a loop or a call.
fn holds_loop_or_call(stmts: &[Stmt]) -> bool {
    let mut found = stmts.iter().any(|s| match s {
        Stmt::Loop { .. } | Stmt::CallMany { .. } | Stmt::CallManyIndirect { .. } => true,
        Stmt::If {
            then, otherwise, ..
        } => holds_loop_or_call(then) || holds_loop_or_call(otherwise),
        Stmt::Block(body) => holds_loop_or_call(body),
        _ => false,
    });
    perasc_ir::each_expr(stmts, &mut |e| {
        if matches!(
            e.kind,
            perasc_ir::ExprKind::Call(..) | perasc_ir::ExprKind::CallIndirect(..)
        ) {
            found = true;
        }
    });
    found
}

fn job_kinds(module: &Module) -> Vec<Vec<&'static str>> {
    module
        .functions
        .iter()
        .filter(|f| f.job)
        .map(|f| {
            f.params()
                .skip(2)
                .map(|l| if l.ty == Ty::I64 { "i64" } else { "f64" })
                .collect()
        })
        .collect()
}

/// Whether a map crosses between JavaScript and the module: one is then
/// made by the loader, which must have its hashing key first.
fn crosses_map(module: &Module) -> bool {
    fn has(shape: &Shape) -> bool {
        match shape {
            Shape::Map(_) => true,
            Shape::Object(_, fields) => fields.iter().any(|(_, f)| has(f)),
            Shape::Option(inner) | Shape::Records(inner, _) => has(inner),
            Shape::Enum(_, variants) => variants.iter().any(|(_, f)| f.iter().any(has)),
            Shape::Value(_) | Shape::Int(_) | Shape::Array(..) | Shape::String(_) => false,
        }
    }
    module
        .functions
        .iter()
        .filter_map(|f| f.shape.as_ref())
        .any(|s| s.params.iter().any(|(_, p)| has(p)) || s.result.as_ref().is_some_and(has))
}

/// A number or a `BigInt` given by JavaScript, wrapped to `kind` as a typed
/// array of that type stores it (decision 0024).
fn js_wrap(kind: IntKind, value: &str) -> String {
    match kind {
        IntKind::I8 => format!("(({value} << 24) >> 24)"),
        IntKind::I16 => format!("(({value} << 16) >> 16)"),
        IntKind::U8 => format!("({value} & 255)"),
        IntKind::U16 => format!("({value} & 65535)"),
        IntKind::U32 => format!("({value} >>> 0)"),
        IntKind::U64 => format!("BigInt.asUintN(64, {value})"),
    }
}

/// What the loader needs to know of a map's key: whether it is a string,
/// and the kind of an integer or boolean key.
fn map_key(map: &MapShape) -> (u8, &'static str) {
    match map.key {
        Shape::String(_) => (1, "\"i64\""),
        Shape::Value(Ty::I32) => (0, "\"i32\""),
        Shape::Value(Ty::Bool) => (0, "\"bool\""),
        // Decision 0024: wrapped to its type, then widened by its extension.
        Shape::Int(IntKind::U64) => (0, "\"u64\""),
        Shape::Int(IntKind::U32) => (0, "\"u32\""),
        Shape::Int(IntKind::U16) => (0, "\"u16\""),
        Shape::Int(IntKind::U8) => (0, "\"u8\""),
        Shape::Int(IntKind::I16) => (0, "\"i16\""),
        Shape::Int(IntKind::I8) => (0, "\"i8\""),
        _ => (0, "\"i64\""),
    }
}

/// `$toMap(…)`: a new map in the module's memory, filled from the `Map` or
/// the `Set` at `source`; each value's slots come from its columns.
fn to_map(source: &str, map: &MapShape, depth: usize) -> String {
    let (strings, key) = map_key(map);
    let columns = match &map.value {
        Some(value) => {
            let item = format!("m{depth}");
            let mut columns = Vec::new();
            record_columns(&item, value, depth + 1, false, &mut columns);
            let pairs: Vec<String> = columns
                .into_iter()
                .map(|(x, kind)| format!("[{x}, \"{kind}\"]"))
                .collect();
            format!("({item}) => [{}]", pairs.join(", "))
        }
        None => "undefined".to_owned(),
    };
    format!(
        "$toMap({source}, {strings}, {}, {key}, {columns})",
        map.slots
    )
}

/// What `$readMap` needs to rebuild a map: whether its keys are strings,
/// their kind, the kind of each slot, and how a value is made of its slots.
fn map_reader(map: &MapShape) -> (u8, &'static str, String, String) {
    let (strings, key) = map_key(map);
    match &map.value {
        Some(value) => {
            let mut columns = Vec::new();
            record_columns("v", value, 0, false, &mut columns);
            let kinds: Vec<String> = columns
                .into_iter()
                .map(|(_, kind)| format!("\"{kind}\""))
                .collect();
            let build = rebuild_at(value, &mut 0, &|k| format!("s[{k}]"), false);
            (strings, key, kinds.join(", "), format!("(s) => {build}"))
        }
        None => (strings, key, String::new(), "undefined".to_owned()),
    }
}

/// The columns of an array of `shape`, for an element at `path`: the
/// JavaScript expression of each stored number, and its kind. A string or an
/// array inside an element becomes a new buffer, stored as a pointer (`ptr`),
/// which the column owns.
fn record_columns(
    path: &str,
    shape: &Shape,
    depth: usize,
    optional: bool,
    out: &mut Vec<(String, String)>,
) {
    match shape {
        Shape::Int(kind) => {
            let zero = if *kind == IntKind::U64 { "0n" } else { "0" };
            let read = if optional {
                format!("({path} ?? {zero})")
            } else {
                path.to_owned()
            };
            let elem = if *kind == IntKind::U64 { "i64" } else { "i32" };
            out.push((js_wrap(*kind, &read), elem.to_owned()));
        }
        Shape::Value(ty) => {
            let elem = Elem::of(*ty).unwrap_or(Elem::I32);
            let value = if optional {
                let zero = match ty {
                    Ty::I64 => "0n",
                    Ty::Bool => "false",
                    _ => "0",
                };
                format!("({path} ?? {zero})")
            } else {
                path.to_owned()
            };
            out.push((value, elem_kind(elem).to_owned()));
        }
        Shape::Object(_, fields) => {
            let dot = if optional { "?." } else { "." };
            for (field, value) in fields {
                record_columns(&member(path, dot, field), value, depth, optional, out);
            }
        }
        Shape::Option(inner) => {
            out.push((format!("{path} !== undefined"), "bool".to_owned()));
            record_columns(path, inner, depth, true, out);
        }
        Shape::Enum(_, variants) => {
            out.push((
                format!("$tagOf({path}.kind, {})", variant_names(variants)),
                "i32".to_owned(),
            ));
            for (variant, fields) in variants {
                for (j, field) in fields.iter().enumerate() {
                    let part =
                        format!("({path}.kind === \"{variant}\" ? {path}.values[{j}] : undefined)");
                    record_columns(&part, field, depth, true, out);
                }
            }
        }
        Shape::String(_) => {
            let text = if optional {
                format!("({path} ?? \"\")")
            } else {
                path.to_owned()
            };
            out.push((format!("$toStr({text})"), "ptr".to_owned()));
        }
        Shape::Array(elem, _) => {
            let values = if optional {
                format!("({path} ?? [])")
            } else {
                path.to_owned()
            };
            out.push((
                format!("$toBuf({values}, \"{}\")", elem_kind(*elem)),
                "ptr".to_owned(),
            ));
        }
        Shape::Map(map) => {
            let source = if optional {
                format!("({path} ?? [])")
            } else {
                path.to_owned()
            };
            out.push((to_map(&source, map, depth), "ptr".to_owned()));
        }
        Shape::Records(inner, _) => {
            let item = format!("w{depth}");
            let path = &if optional {
                format!("({path} ?? [])")
            } else {
                path.to_owned()
            };
            let mut columns = Vec::new();
            record_columns(&item, inner, depth + 1, false, &mut columns);
            for (column, kind) in columns {
                out.push((
                    format!("$toBuf({path}.map(({item}) => {column}), \"{kind}\")"),
                    "ptr".to_owned(),
                ));
            }
        }
    }
}

/// How many numbers an `inout` value gives back: its scalars, not its buffers,
/// which are changed in place.
fn numbers(shape: &Shape) -> usize {
    match shape {
        Shape::Value(_) | Shape::Int(_) => 1,
        Shape::Object(_, fields) => fields.iter().map(|(_, f)| numbers(f)).sum(),
        Shape::Option(inner) => 1 + numbers(inner),
        Shape::Enum(..) => shape.scalars().len(),
        Shape::Array(..) | Shape::String(_) | Shape::Records(..) | Shape::Map(_) => 0,
    }
}

/// `p.x = $r[1];` for each number of an `inout` object, in order.
fn write_back(path: &str, shape: &Shape, many: bool, index: &mut usize, out: &mut Vec<String>) {
    match shape {
        Shape::Value(_) | Shape::Int(_) => {
            let value = rebuild(shape, many, index);
            out.push(format!("{path} = {value};"));
        }
        Shape::Object(_, fields) => {
            for (field, value) in fields {
                write_back(&member(path, ".", field), value, many, index, out);
            }
        }
        // perasc refuses options passed `inout` from JavaScript.
        Shape::Option(_)
        | Shape::Enum(..)
        | Shape::Array(..)
        | Shape::String(_)
        | Shape::Records(..)
        | Shape::Map(_) => {}
    }
}

/// What calling a function from JavaScript needs: the arguments, and what is
/// done before and after the call for the arrays among them.
#[derive(Default)]
struct Marshal {
    args: Vec<String>,
    buffers: usize,
    /// What makes the first buffer, before any `try`: a copy that cannot be
    /// made leaves nothing by itself (finding F403).
    first: String,
    /// The names of the others, and what makes them.
    names: String,
    made: String,
    /// What follows the call, also when it throws: what it changed read back,
    /// if every buffer was made, and each one that was, given back.
    post: String,
    /// A `@frame` function's: a plain array refused, not copied.
    frame: bool,
    /// Whether one is given to the function for good.
    given: bool,
    /// Whether an error may leave blocks the wrapper has no name for: those of
    /// a copy of several, or some the function may have released.
    caught: bool,
}

/// The last buffer, named before it is known.
const LAST: &str = "%last%";

impl Marshal {
    fn next(&self) -> String {
        format!("$a{}", self.buffers)
    }

    /// The name of a new buffer, which `made` gives, by a copy of one block or
    /// of several (`deep`).
    fn buffer(&mut self, made: &str, pass: Pass, deep: bool) -> String {
        let name = self.next();
        if self.frame || self.buffers == 0 && !deep {
            add(&mut self.first, &["const ", &name, " = ", made, "; "]);
        } else {
            let before = if self.names.is_empty() { "let " } else { ", " };
            add(&mut self.names, &[before, &name, " = 0"]);
            add(&mut self.made, &[&name, " = ", made, "; "]);
        }
        self.buffers += 1;
        self.given |= pass == Pass::Sink;
        self.caught |= deep;
        name
    }

    /// `code` done after the call where `buffer` was made, and `when`.
    fn after(&mut self, buffer: &str, when: &str, code: &str) {
        let sure = buffer != LAST && !self.names.contains(buffer);
        let (buffer, and) = match (sure, when.is_empty()) {
            (true, true) => return add(&mut self.post, &[code, " "]),
            (true, false) => ("", ""),
            (false, true) => (buffer, ""),
            (false, false) => (buffer, " && "),
        };
        let pieces = ["if (", buffer, and, when, ") ", code, " "];
        add(&mut self.post, &pieces);
    }

    /// `buffer` given back after the call.
    fn release(&mut self, buffer: &str, when: &str) {
        let release = ["$runtime.buf_release(", buffer, ", 0);"].concat();
        self.after(buffer, when, &release);
    }

    /// The call `body`, its buffers made before it and given back after it.
    fn around(&self, body: &str) -> String {
        let alone = self.names.is_empty();
        let post = if alone {
            let post = self.post.replace("%last% && ", "");
            post.replace("if (%last%) ", "")
        } else {
            self.post.replace(LAST, &format!("$a{}", self.buffers - 1))
        };
        // A copy back that cannot be made is thrown after every buffer is
        // released, so that none is left alive.
        let (error, thrown) = if post.contains("$copyBack") {
            ("let $e; ", "if ($e) throw $e; ")
        } else {
            ("", "")
        };
        let caught = if self.caught { STOPPED } else { "" };
        let (open, finally, close) = match (post.is_empty(), self.caught) {
            (true, false) => ("", "", ""),
            (true, true) => ("try { ", "", " }"),
            (false, _) => ("try { ", " } finally { ", "}"),
        };
        let end = if alone { "" } else { "; " };
        let before = ["{ ", &self.first, &self.names, end, error, open];
        let after = [caught, finally, &post, thrown, close, " }"];
        let mut code = before.concat();
        add(&mut code, &[&self.made, body]);
        add(&mut code, &after);
        code
    }
}

/// `pieces` added to a text.
fn add(to: &mut String, pieces: &[&str]) {
    for piece in pieces {
        to.push_str(piece);
    }
}

/// The name the loader's helpers give an element type.
const fn elem_kind(elem: Elem) -> &'static str {
    match elem {
        Elem::I32 => "i32",
        Elem::I64 => "i64",
        Elem::F32 => "f32",
        Elem::F64 => "f64",
        Elem::Bool => "bool",
        Elem::U8 => "u8",
        Elem::I8 => "i8",
        Elem::I16 => "i16",
        Elem::U16 => "u16",
        Elem::U32 => "u32",
        Elem::U64 => "u64",
        Elem::Handle => "ptr",
    }
}

/// An array of scalars passed as a parameter: copied into a new buffer, or
/// a `PerasArray` passed as it is.
fn flatten_array(path: &str, elem: Elem, pass: Pass, optional: bool, out: &mut Marshal) {
    let kind = elem_kind(elem);
    let values = if optional {
        format!("({path} ?? [])")
    } else {
        path.to_owned()
    };
    // A `PerasArray` already lives in the module's memory: it is lent,
    // or given to a `sink` parameter, with no copy.
    let take = if pass == Pass::Sink { "$give" } else { "$lend" };
    // A `@frame` function makes no block: a plain array, which would be
    // copied into a new one, is refused (decision 0081).
    let other = if out.frame {
        format!("$notFrame(\"{path}\")")
    } else {
        format!("$toBuf({values}, \"{kind}\")")
    };
    let made = format!("{values} instanceof PerasArray ? {values}.{take}(\"{kind}\") : {other}");
    let buffer = out.buffer(&made, pass, false);
    let copied = format!("!({values} instanceof PerasArray)");
    if pass == Pass::Inout && !out.frame {
        let back = format!("$e ??= $copyBack({path}, {buffer}, \"{kind}\");");
        out.after(LAST, &copied, &back);
    }
    // A `sink` parameter is released by the function itself.
    if pass != Pass::Sink {
        out.release(&buffer, &copied);
    }
    out.args.push(buffer);
}

/// A map or a set passed as a parameter: a new map in the module's memory,
/// its entries given back to an `inout` one.
fn flatten_map(path: &str, map: &MapShape, optional: bool, out: &mut Marshal) {
    let source = if optional {
        format!("({path} ?? [])")
    } else {
        path.to_owned()
    };
    let buffer = out.buffer(&to_map(&source, map, 0), map.pass, true);
    // An `inout` map gets the function's entries back, in order.
    if map.pass == Pass::Inout {
        let (strings, key, kinds, build) = map_reader(map);
        let back = format!(
            "{{ {path}.clear(); $readMap({buffer}, {strings}, {key}, [{kinds}], {build}, {path}); }}"
        );
        out.after(LAST, "", &back);
    }
    if map.pass != Pass::Sink {
        out.release(&buffer, "");
    }
    out.args.push(buffer);
}

/// The scalars of a parameter, as JavaScript expressions: `p.x`, `p.inner.y`.
/// Inside an option, which JavaScript passes as `undefined` when it is empty,
/// fields are read with `?.` and an absent scalar is zero.
fn flatten(path: &str, shape: &Shape, optional: bool, out: &mut Marshal) {
    match shape {
        Shape::Array(elem, pass) => flatten_array(path, *elem, *pass, optional, out),
        Shape::Records(element, pass) => {
            // One column per scalar of an element: `(v) => v.x`, or a new
            // buffer for a string or an array inside it.
            let mut columns = Vec::new();
            record_columns("v", element, 0, false, &mut columns);
            let mut buffers = Vec::new();
            for (column, kind) in &columns {
                let rows = if optional {
                    format!("({path} ?? [])")
                } else {
                    path.to_owned()
                };
                let made = format!("$toBuf({rows}.map((v) => {column}), \"{kind}\")");
                buffers.push(out.buffer(&made, *pass, kind == "ptr"));
            }
            if *pass == Pass::Inout {
                let (kinds, build) = rows(element);
                let all = buffers.join(", ");
                let back = format!("$setRows({path}, [{all}], [{kinds}], {build});");
                out.after(LAST, "", &back);
            }
            // Releasing a column of buffers releases the buffers too.
            if *pass != Pass::Sink {
                for buffer in &buffers {
                    out.release(buffer, "");
                }
            }
            out.args.extend(buffers);
        }
        Shape::Enum(_, variants) => {
            let names = variant_names(variants);
            out.args.push(format!("$tagOf({path}.kind, {names})"));
            for (variant, fields) in variants {
                for (j, field) in fields.iter().enumerate() {
                    let part =
                        format!("({path}.kind === \"{variant}\" ? {path}.values[{j}] : undefined)");
                    flatten(&part, field, true, out);
                }
            }
        }
        Shape::String(pass) => {
            let text = if optional {
                format!("({path} ?? \"\")")
            } else {
                path.to_owned()
            };
            // JavaScript strings never change: `inout` is not exported (perasc
            // refuses it), and a `sink` parameter is released by the function.
            let buffer = if *pass == Pass::Sink {
                out.buffer(&format!("$toStr({text})"), *pass, false)
            } else {
                let (made, end) = strings::lend(&text, &out.next());
                let buffer = out.buffer(&made, *pass, false);
                out.after(&buffer, "", &end);
                buffer
            };
            out.args.push(buffer);
        }
        Shape::Map(map) => flatten_map(path, map, optional, out),
        Shape::Value(ty) if optional => {
            let zero = match ty {
                Ty::I64 => "0n",
                Ty::Bool => "false",
                _ => "0",
            };
            out.args.push(format!("({path} ?? {zero})"));
        }
        Shape::Value(_) => out.args.push(path.to_owned()),
        // Wrapped to its type, as a typed array of it stores a number
        // (decision 0024).
        Shape::Int(kind) => {
            let read = if optional {
                let zero = if *kind == IntKind::U64 { "0n" } else { "0" };
                format!("({path} ?? {zero})")
            } else {
                path.to_owned()
            };
            out.args.push(js_wrap(*kind, &read));
        }
        Shape::Object(_, fields) => {
            let dot = if optional { "?." } else { "." };
            for (field, value) in fields {
                flatten(&member(path, dot, field), value, optional, out);
            }
        }
        Shape::Option(inner) => {
            out.args.push(format!("{path} !== undefined"));
            flatten(path, inner, true, out);
        }
    }
}

/// A result rebuilt from `$r`, the WebAssembly result: an array when `many`.
fn rebuild(shape: &Shape, many: bool, index: &mut usize) -> String {
    let at = |k: usize| {
        if many {
            format!("$r[{k}]")
        } else {
            "$r".to_owned()
        }
    };
    rebuild_at(shape, index, &at, true)
}

/// A value rebuilt from scalars that `at` reads by their position. The
/// buffers it reaches are released when `owned`; otherwise their owner,
/// a column of an array, releases them afterwards.
fn rebuild_at(
    shape: &Shape,
    index: &mut usize,
    at: &dyn Fn(usize) -> String,
    owned: bool,
) -> String {
    match shape {
        Shape::Value(ty) => {
            let scalar = at(*index);
            *index += 1;
            if *ty == Ty::Bool {
                format!("{scalar} !== 0")
            } else {
                scalar
            }
        }
        // A `u32` or a `u64` is never negative (decision 0024).
        Shape::Int(kind) => {
            let scalar = at(*index);
            *index += 1;
            match kind {
                IntKind::U32 => format!("({scalar} >>> 0)"),
                IntKind::U64 => format!("BigInt.asUintN(64, {scalar})"),
                _ => scalar,
            }
        }
        // A tuple is an array.
        Shape::Object(name, fields) if name.is_empty() => {
            let items: Vec<String> = fields
                .iter()
                .map(|(_, value)| rebuild_at(value, index, at, owned))
                .collect();
            format!("[{}]", items.join(", "))
        }
        Shape::Object(_, fields) => {
            let fields: Vec<String> = fields
                .iter()
                .map(|(field, value)| format!("{field}: {}", rebuild_at(value, index, at, owned)))
                .collect();
            format!("({{ {} }})", fields.join(", "))
        }
        Shape::Array(elem, _) => {
            let handle = at(*index);
            *index += 1;
            let take = if owned { "$take" } else { "$fromBuf" };
            format!("{take}({handle}, \"{}\")", elem_kind(*elem))
        }
        Shape::Records(element, _) => {
            let (kinds, build) = rows(element);
            let mut columns = Vec::new();
            record_columns("v", element, 0, false, &mut columns);
            let count = columns.len();
            let handles: Vec<String> = (0..count).map(|k| at(*index + k)).collect();
            *index += count;
            let take = if owned { "$takeRows" } else { "$readRows" };
            format!("{take}([{}], [{kinds}], {build})", handles.join(", "))
        }
        Shape::String(_) => {
            let handle = at(*index);
            *index += 1;
            let take = if owned { "$takeStr" } else { "$readStr" };
            format!("{take}({handle})")
        }
        Shape::Map(map) => {
            let handle = at(*index);
            *index += 1;
            let (strings, key, kinds, build) = map_reader(map);
            let take = if owned { "$takeMap" } else { "$readMap" };
            format!("{take}({handle}, {strings}, {key}, [{kinds}], {build})")
        }
        Shape::Option(inner) => {
            // Both read, so that a buffer inside is released even when empty.
            let some = rebuild_at(&Shape::Value(Ty::Bool), index, at, owned);
            let value = rebuild_at(inner, index, at, owned);
            format!("$opt({some}, {value})")
        }
        Shape::Enum(_, variants) => {
            let tag = at(*index);
            *index += 1;
            let payloads: Vec<String> = variants
                .iter()
                .map(|(_, fields)| {
                    let values: Vec<String> = fields
                        .iter()
                        .map(|f| rebuild_at(f, index, at, owned))
                        .collect();
                    format!("[{}]", values.join(", "))
                })
                .collect();
            format!(
                "$variant({tag}, {}, [{}])",
                variant_names(variants),
                payloads.join(", ")
            )
        }
    }
}

/// The allocator, instantiated first, and the imports it gives the module.
fn runtime_imports(
    runtime: &Runtime<'_>,
    used: &[RuntimeFn],
    maps: bool,
    jobs: &[(Vec<&'static str>, u32)],
) -> String {
    let faults: Vec<String> = runtime.faults.iter().map(|m| js_string(m)).collect();
    let sites: Vec<String> = std::iter::once("?".to_owned())
        .chain(runtime.sites.iter().cloned())
        .map(|s| js_string(&s))
        .collect();
    let linked = runtime.linked && runtime.threads.is_none();
    let instantiate = if linked {
        format!(
            "// The runtime is linked into the module (decision 0016): read from its exports.\n\
             const $bounds = (index, length) => {{\n  \
             if (length === -1) throw new RangeError({overflow});\n  \
             throw new RangeError({bounds}.replace(\"{{index}}\", String(index)).replace(\"{{length}}\", String(length)));\n\
             }};\n\
             const $imports = {{ peras: {{ fault: $fault, float_text: $floatText, float_parse: $floatParse }}, {module}: {{ bounds: $bounds }}, Math }};\n",
            bounds = js_string(runtime.bounds),
            overflow = js_string(runtime.overflow),
            module = RUNTIME_MODULE,
        )
    } else {
        String::new()
    };
    let imports = format!(
        "// The allocator chosen at build time, inlined: debug (decision 0001) or TLSF\n\
         // (decision 0002). A memory fault throws a PerasMemoryError.\n\
         const $faults = [{faults}];\n\
         const $sites = [{sites}];\n\
         const $site = (n) => $sites[n] ?? \"?\";\n\
         const $fault = (kind, ptr, allocSite, releaseSite) => {{\n  \
         const text = ($faults[kind - 1] ?? `memory fault ${{kind}}`)\n    \
         .replaceAll(\"{{alloc}}\", $site(allocSite))\n    \
         .replaceAll(\"{{release}}\", $site(releaseSite))\n    \
         .replaceAll(\"{{count}}\", String(releaseSite))\n    \
         .replaceAll(\"{{size}}\", String(ptr >>> 0));\n  \
         const error = new Error(text);\n  \
         error.name = \"PerasMemoryError\";\n  \
         Object.assign(error, {{ kind, allocSite: $site(allocSite), releaseSite: $site(releaseSite) }});\n  \
         throw error;\n\
         }};\n\
         let $memoryBytes = new Uint8Array(0);\n\
         const $floatText = (x, single, at) => {{\n  \
         let text = single > 1 ? x.toFixed(single - 2) : String(x);\n  \
         if (single === 1 && Number.isFinite(x))\n    \
         for (let p = 1; p < 10; p++) {{\n      \
         const t = x.toPrecision(p);\n      \
         if (Math.fround(Number(t)) === x) {{\n        \
         text = String(Number(t));\n        \
         break;\n      \
         }}\n    \
         }}\n  \
         // One view of the memory, made again only when it has grown.\n  \
         if ($memoryBytes.buffer !== $runtime.memory.buffer) $memoryBytes = new Uint8Array($runtime.memory.buffer);\n  \
         for (let i = 0; i < text.length; i++) $memoryBytes[at + i] = text.charCodeAt(i);\n  \
         return text.length;\n\
         }};\n\
         // A decimal number the runtime has checked but cannot read exactly by itself.\n\
         const $floatParse = (at, len) => {{\n  \
         if ($memoryBytes.buffer !== $runtime.memory.buffer) $memoryBytes = new Uint8Array($runtime.memory.buffer);\n  \
         let text = \"\";\n  \
         for (let i = 0; i < len; i++) text += String.fromCharCode($memoryBytes[at + i]);\n  \
         return Number(text);\n\
         }};\n\
         {separate}\
",
        faults = faults.join(", "),
        sites = sites.join(", "),
        separate = if linked {
            instantiate
        } else {
            separate_runtime(runtime, used, maps, jobs)
        },
    );
    imports + HELPERS_MARKER
}

/// `__perasHeap`: the blocks alive, the check of leaks, the arrays made in
/// the module's memory, and the threads its loops run on.
fn heap_export(module: &Module, threads: bool, areas: bool, stops: bool) -> String {
    let threads_count = if threads {
        "\n  threads: () => $threads.length + 1,"
    } else if module.functions.iter().any(|f| f.job) {
        "\n  threads: () => 1,"
    } else {
        ""
    };
    let (live, leaks) = strings::heap_counts(areas, stops);
    format!(
        "export const __perasHeap = {{\n  \
         live: {live},\n  \
         checkLeaks: {leaks},\n  \
         array: $array,{threads_count}\n}};\n\
         export {{ PerasArray }};\n",
    )
}

/// The runtime of a module it is linked into: its exports named
/// [`RUNTIME_EXPORT`], read once the module is instantiated.
fn linked_runtime(module: &Module) -> String {
    format!(
        "const $runtime = Object.fromEntries(Object.entries($wasm).filter(([k]) => k.startsWith(\"{RUNTIME_EXPORT}\")).map(([k, v]) => [k.slice({len}), v]));\n{seed}",
        len = RUNTIME_EXPORT.len(),
        seed = map_seed(&module.runtime_fns(), crosses_map(module)),
    )
}

/// Whether the loader seeds the maps' hash: a map hashes its keys with a key
/// of its own, drawn here, so that who chooses the keys of a map cannot
/// choose their collisions.
fn map_seed(used: &[RuntimeFn], maps: bool) -> &'static str {
    if maps || used.contains(&RuntimeFn::MapNew) {
        "if (globalThis.crypto?.getRandomValues) {\n  \
         const k = globalThis.crypto.getRandomValues(new BigInt64Array(2));\n  \
         $runtime.map_seed(k[0], k[1]);\n\
         }\n"
    } else {
        ""
    }
}

/// The runtime as its own instance, made before the module, and the imports
/// it gives the module.
fn separate_runtime(
    runtime: &Runtime<'_>,
    used: &[RuntimeFn],
    maps: bool,
    jobs: &[(Vec<&'static str>, u32)],
) -> String {
    format!(
        "const $allocator = Uint8Array.from(atob(\"{allocator}\"), (c) => c.charCodeAt(0));\n\
         {memory}\
         const $runtime = (await WebAssembly.instantiate($allocator, {{ peras: {{ fault: $fault, float_text: $floatText, float_parse: $floatParse }}{env} }})).instance.exports;\n\
         {seed}\
         const $bounds = (index, length) => {{\n  \
         if (length === -1) throw new RangeError({overflow});\n  \
         throw new RangeError({bounds}.replace(\"{{index}}\", String(index)).replace(\"{{length}}\", String(length)));\n\
         }};\n\
         const $imports = {{ {module}: {{ alloc: $runtime.alloc, release: $runtime.release, buf_new: $runtime.buf_new, buf_reserve: $runtime.buf_reserve, buf_release: $runtime.buf_release, bounds: $bounds, buf_clone: $runtime.buf_clone, {strings}memory: $runtime.memory }}, Math{par} }};\n\
         {pool}",
        strings = used.iter().fold(String::new(), |mut out, f| {
            let _ = write!(out, "{name}: $runtime.{name}, ", name = f.name());
            out
        }),
        seed = map_seed(used, maps),
        bounds = js_string(runtime.bounds),
        overflow = js_string(runtime.overflow),
        allocator = base64(runtime.allocator),
        module = RUNTIME_MODULE,
        memory = runtime
            .threads
            .map_or_else(String::new, |t| thread_memory(t.runtime_flag)),
        env = if runtime.threads.is_some() {
            ", env: { memory: $memory }"
        } else {
            ""
        },
        par = runtime
            .threads
            .map_or_else(String::new, |_| dispatchers(jobs)),
        pool = runtime
            .threads
            .map_or_else(String::new, |t| thread_pool(t.module_flag)),
    )
}

/// The memory of a module built with threads: shared where the page can
/// share it, and the runtime's import marked shared to match.
fn thread_memory(runtime_flag: usize) -> String {
    format!(
        "// Threads share the module's memory where the page is cross-origin isolated\n\
         // (decision 0007); elsewhere the module runs on one thread, with the same results.\n\
         const $shared = typeof SharedArrayBuffer !== \"undefined\" && globalThis.crossOriginIsolated === true && typeof Worker !== \"undefined\";\n\
         const $memory = new WebAssembly.Memory({{ initial: 1, maximum: {THREAD_PAGES}, shared: $shared }});\n\
         if ($shared) $allocator[{runtime_flag}] = 3;\n"
    )
}

/// The `par0`, `par1`… the module imports: each runs the turns of its job,
/// whose arguments after `start` and `end` have these kinds.
fn dispatchers(jobs: &[(Vec<&'static str>, u32)]) -> String {
    if jobs.is_empty() {
        return String::new();
    }
    let entries: Vec<String> = jobs
        .iter()
        .enumerate()
        .map(|(k, (kinds, shortest))| {
            let kinds: Vec<String> = kinds.iter().map(|k| format!("\"{k}\"")).collect();
            format!(
                "par{k}: (start, end, ...args) => $par({k}, [{}], start, end, args, {shortest})",
                kinds.join(", ")
            )
        })
        .collect();
    format!(", {PARALLEL_MODULE}: {{ {} }}", entries.join(", "))
}

/// The pool of threads and `$par`, which runs a job's turns on them; and
/// `$patch`, which marks the module's memory import shared to match.
fn thread_pool(module_flag: usize) -> String {
    format!(
        "let $moduleBytes;\n\
         const $patch = (bytes) => {{\n  \
         $moduleBytes = new Uint8Array(bytes);\n  \
         if ($shared) $moduleBytes[{module_flag}] = 3;\n  \
         return $moduleBytes;\n\
         }};\n\
         // Each thread runs the module over the same memory, with no runtime: a\n\
         // job never allocates. It waits for a job, runs its range, and counts down.\n\
         const $threadCode = `onmessage = ({{ data }}) => {{\n  \
         const {{ module, memory, control, args, w }} = data;\n  \
         const ctl = new Int32Array(control);\n  \
         const f = new Float64Array(args, 0, 64);\n  \
         const b = new BigInt64Array(args, 512, 64);\n  \
         const imports = {{}};\n  \
         for (const i of WebAssembly.Module.imports(module)) {{\n    \
         const ns = (imports[i.module] ??= {{}});\n    \
         ns[i.name] = i.kind === \"memory\" ? memory\n      \
         : i.module === \"Math\" ? Math[i.name]\n      \
         : i.name === \"bounds\" ? (index, length) => {{ ctl[4] = index; ctl[5] = length; throw new RangeError(\"bounds\"); }}\n      \
         : () => {{ throw new Error(\"perasc: \" + i.name + \" called on a thread\"); }};\n  \
         }}\n  \
         const exports = new WebAssembly.Instance(module, imports).exports;\n  \
         postMessage(\"ready\");\n  \
         let generation = Atomics.load(ctl, 0);\n  \
         for (;;) {{\n    \
         Atomics.wait(ctl, 0, generation);\n    \
         generation = Atomics.load(ctl, 0);\n    \
         const start = ctl[16 + 2 * w], end = ctl[17 + 2 * w];\n    \
         if (start < end) {{\n      \
         const kinds = data.jobs[ctl[2]];\n      \
         try {{\n        \
         exports[\"__job\" + ctl[2]](start, end, ...kinds.map((k, j) => (k === \"i64\" ? b[j] : f[j])));\n      \
         }} catch (e) {{\n        \
         Atomics.compareExchange(ctl, 3, 0, e instanceof RangeError && e.message === \"bounds\" ? 1 : 2);\n      \
         }}\n    \
         }}\n    \
         if (Atomics.sub(ctl, 1, 1) === 1) Atomics.notify(ctl, 1);\n  \
         }}\n\
         }};`;\n\
         let $threads = [];\n\
         const $control = typeof SharedArrayBuffer === \"undefined\" ? new ArrayBuffer(4) : new SharedArrayBuffer(64 * 4 + 2 * 64 * 4);\n\
         const $ctl = new Int32Array($control);\n\
         const $args = typeof SharedArrayBuffer === \"undefined\" ? new ArrayBuffer(1024) : new SharedArrayBuffer(1024);\n\
         const $argsF = new Float64Array($args, 0, 64);\n\
         const $argsI = new BigInt64Array($args, 512, 64);\n\
         // At most 15 threads beside the page's own.\n\
         const $startThreads = async (module, jobs) => {{\n  \
         const count = Math.min(Math.max((globalThis.navigator?.hardwareConcurrency ?? 1) - 1, 0), 15);\n  \
         const url = URL.createObjectURL(new Blob([$threadCode], {{ type: \"text/javascript\" }}));\n  \
         const started = Array.from({{ length: count }}, (_, w) => new Promise((ready, fail) => {{\n    \
         const thread = new Worker(url);\n    \
         thread.onmessage = () => ready(thread);\n    \
         thread.onerror = fail;\n    \
         thread.postMessage({{ module, memory: $memory, control: $control, args: $args, w, jobs }});\n  \
         }}));\n  \
         return Promise.all(started);\n\
         }};\n\
         // A job's turns from `start` to `end`: a part for each thread and one for\n\
         // the page, which then waits for every thread. The page may not block:\n\
         // it spins. A short loop runs on the page alone.\n\
         const $par = (k, kinds, start, end, args, shortest) => {{\n  \
         const job = $wasm[\"__job\" + k];\n  \
         const n = end - start;\n  \
         if ($threads.length === 0 || n < shortest) return job(start, end, ...args);\n  \
         const size = Math.ceil(n / ($threads.length + 1));\n  \
         kinds.forEach((kind, j) => {{\n    \
         if (kind === \"i64\") $argsI[j] = args[j];\n    \
         else $argsF[j] = args[j];\n  \
         }});\n  \
         $ctl[2] = k;\n  \
         $ctl[3] = 0;\n  \
         $threads.forEach((_, w) => {{\n    \
         $ctl[16 + 2 * w] = Math.min(start + w * size, end);\n    \
         $ctl[17 + 2 * w] = Math.min(start + (w + 1) * size, end);\n  \
         }});\n  \
         Atomics.store($ctl, 1, $threads.length);\n  \
         Atomics.add($ctl, 0, 1);\n  \
         Atomics.notify($ctl, 0);\n  \
         let failure;\n  \
         const mine = Math.min(start + $threads.length * size, end);\n  \
         try {{\n    \
         if (mine < end) job(mine, end, ...args);\n  \
         }} catch (e) {{\n    \
         failure = e;\n  \
         }}\n  \
         while (Atomics.load($ctl, 1) !== 0);\n  \
         if (failure !== undefined) throw failure;\n  \
         if ($ctl[3] === 1) $bounds($ctl[4], $ctl[5]);\n  \
         if ($ctl[3] !== 0) throw new Error(\"perasc: a thread of a parallel loop failed\");\n\
         }};\n"
    )
}

/// The loader's helpers for options and enumerations: every part is read,
/// so that the buffers inside are released, then one is chosen.
const VALUE_HELPERS: &str = "const $opt = (some, value) => (some ? value : undefined);
const $variant = (tag, names, payloads) => ({ kind: names[tag], values: payloads[tag] });
const $tagOf = (kind, names) => {
  const tag = names.indexOf(kind);
  if (tag < 0) throw new TypeError(`unknown variant ${String(kind)}`);
  return tag;
};
";

/// The loader's helpers for arrays and strings, which cross the boundary as
/// copies: into a new buffer, and out of one.
const HEAP_HELPERS: [&str; 6] = [
    "// Arrays cross as copies: into a new buffer, and out of one.\n\
         const $kinds = { i32: [4, \"getInt32\", \"setInt32\"], i64: [8, \"getBigInt64\", \"setBigInt64\"], f32: [4, \"getFloat32\", \"setFloat32\"], f64: [8, \"getFloat64\", \"setFloat64\"], bool: [4, \"getInt32\", \"setInt32\"], u8: [1, \"getUint8\", \"setUint8\"], i8: [1, \"getInt8\", \"setInt8\"], i16: [2, \"getInt16\", \"setInt16\"], u16: [2, \"getUint16\", \"setUint16\"], u32: [4, \"getUint32\", \"setUint32\"], u64: [8, \"getBigUint64\", \"setBigUint64\"], ptr: [4, \"getInt32\", \"setInt32\"] };\n\
         // A `@frame` function makes no block of the heap (decision 0081).\n\
         const $notFrame = (name) => { throw new TypeError(`${name}: a @frame function takes a PerasArray, not an array it would copy into the module's memory`); };\n\
         const $toBuf = (values, kind) => {\n  \
         const [size, , set] = $kinds[kind];\n  \
         const n = values.length;\n  \
         // A column of pointers owns the buffers they point to (DEEP).\n  \
         const h = $runtime.buf_new(n, kind === \"ptr\" ? size | 0x100 : size, 0);\n  \
         const view = $dv();\n  \
         const data = view.getUint32(h + 8, true);\n  \
         try {\n    \
         for (let i = 0; i < n; i++) view[set](data + i * size, kind === \"bool\" ? (values[i] ? 1 : 0) : values[i], true);\n  \
         } catch (e) {\n    \
         $runtime.buf_release(h, 0);\n    \
         throw e;\n  \
         }\n  \
         view.setUint32(h, n, true);\n  \
         return h;\n\
         };\n\
         const $fromBuf = (h, kind) => {\n  \
         const [size, get] = $kinds[kind];\n  \
         const view = $dv();\n  \
         const n = view.getUint32(h, true);\n  \
         const data = view.getUint32(h + 8, true);\n  \
         const out = new Array(n);\n  \
         for (let i = 0; i < n; i++) {\n    \
         const v = view[get](data + i * size, true);\n    \
         out[i] = kind === \"bool\" ? v !== 0 : v;\n  \
         }\n  \
         return out;\n\
         };\n\
         const $take = (h, kind) => {\n  \
         const out = $fromBuf(h, kind);\n  \
         $runtime.buf_release(h, 0);\n  \
         return out;\n\
         };\n\
         const $arrays = new Set();\n\
         const $stop = { due: false };\n\
         const $stopped = (e) => {\n  \
         if (!$stop.due && !(e.kind > 2)) {\n    \
         $stop.due = true;\n    \
         Promise.resolve().then($settle);\n  \
         }\n  \
         throw e;\n\
         };\n\
         const $call = (f, ...args) => {\n  \
         try {\n    \
         return f(...args);\n  \
         } catch (e) {\n    \
         $stopped(e);\n  \
         }\n\
         };\n\
         const $settle = () => {\n  ",
    "if (!$stop.due) return;\n  \
         $stop.due = false;\n  \
         const view = $dv();\n  \
         const kept = new Set([...$arrays].flatMap((h) => [h, view.getUint32(h + 8, true)]));\n  \
         for (let p = $runtime.next_live(0), next; p !== 0; p = next) {\n    \
         next = $runtime.next_live(p);\n    \
         if (!kept.has(p)) $runtime.release(p, 0);\n  \
         }\n\
         };\n\
         const $variables = () => {\n  \
         for (let p = $runtime.next_live(0); p !== 0; p = $runtime.next_live(p)) $arrays.add(p);\n  \
         for (const h of $arrays) $arrays.delete($dv().getUint32(h + 8, true));\n\
         };\n\
         // An array of numbers can also stay in the module's memory, and be\n\
         // passed and read with no copy: a `PerasArray`, made by `__perasHeap.array`.\n\
         const $typed = { i32: Int32Array, i64: BigInt64Array, f32: Float32Array, f64: Float64Array, bool: Int32Array, u8: Uint8Array, i8: Int8Array, i16: Int16Array, u16: Uint16Array, u32: Uint32Array, u64: BigUint64Array };\n\
         const $collected = new FinalizationRegistry((h) => ",
    ");\n\
         class PerasArray {\n  \
         #h; #kind;\n  \
         constructor(h, kind) { this.#h = h; this.#kind = kind; $collected.register(this, h, this);",
    " }\n  \
         get kind() { return this.#kind; }\n  \
         get length() { return $dv().getUint32(this.#check(), true); }\n  \
         // A typed array over the elements, no copy: valid until the next call\n  \
         // into the module, which may grow its memory or move the elements.\n  \
         view() {\n    \
         const h = this.#check();\n    \
         const v = $dv();\n    \
         return new $typed[this.#kind]($runtime.memory.buffer, v.getUint32(h + 8, true), v.getUint32(h, true));\n  \
         }\n  \
         toArray() { return $fromBuf(this.#check(), this.#kind); }\n  \
         release() { const h = this.#check(); $collected.unregister(this); this.#h = 0;",
    " $runtime.buf_release(h, 0); }\n  \
         $lend(kind) {\n    \
         const h = this.#check();\n    \
         if (kind !== this.#kind) throw new TypeError(`a PerasArray of ${this.#kind} where ${kind} is expected`);\n    \
         return h;\n  \
         }\n  \
         $give(kind) { const h = this.$lend(kind); $collected.unregister(this); this.#h = 0;",
    " return h; }\n  \
         #check() {\n    \
         if (this.#h === 0) throw new Error(\"this PerasArray was released, or given to a sink parameter\");\n    \
         return this.#h;\n  \
         }\n\
         }\n\
         const $array = (kind, init) => {\n  \
         if (!(kind in $typed)) throw new TypeError(`no PerasArray of ${kind}`);\n  \
         if (typeof init !== \"number\") return new PerasArray($toBuf(init, kind), kind);\n  \
         const [size] = $kinds[kind];\n  \
         const h = $runtime.buf_new(init, size, 0);\n  \
         const view = $dv();\n  \
         const at = view.getUint32(h + 8, true);\n  \
         $u8().fill(0, at, at + init * size);\n  \
         view.setUint32(h, init, true);\n  \
         return new PerasArray(h, kind);\n\
         };\n\
         // Strings cross as UTF-8 bytes.\n\
         const $encoder = new TextEncoder();\n\
         // A string given back keeps every character, a U+FEFF at its start\n\
         // included: it is text, not a file (finding F217).\n\
         const $decoder = new TextDecoder(\"utf-8\", { fatal: true, ignoreBOM: true });\n\
         // Decision 0065: the views of the memory, made again only when its\n\
         // buffer is not the same, after it grows.\n\
         const $view = { buf: null, u8: null, dv: null };\n\
         const $dv = () => {\n  \
         const b = $runtime.memory.buffer;\n  \
         if (b !== $view.buf) {\n    \
         $view.buf = b;\n    \
         $view.u8 = new Uint8Array(b);\n    \
         $view.dv = new DataView(b);\n  \
         }\n  \
         return $view.dv;\n\
         };\n\
         const $u8 = () => {\n  \
         $dv();\n  \
         return $view.u8;\n\
         };\n\
         // Decision 0065: one byte a character while they are ASCII, written\n\
         // by a loop; from the first that is not, encodeInto with room for 3\n\
         // bytes a character left. The buffer has room for one byte a unit.\n\
         const $strLoop = (h, text) => {\n  \
         const n = text.length;\n  \
         let v = $dv();\n  \
         const u8 = $u8();\n  \
         const at = v.getUint32(h + 8, true);\n  \
         let i = 0;\n  \
         for (; i < n; i++) {\n    \
         const c = text.charCodeAt(i);\n    \
         if (c > 0x7f) break;\n    \
         u8[at + i] = c;\n  \
         }\n  \
         v.setUint32(h, i, true);\n  \
         if (i === n) return h;\n  \
         const room = (n - i) * 3;\n  \
         $runtime.buf_reserve(h, room, 1, 0);\n  \
         v = $dv();\n  \
         const from = v.getUint32(h + 8, true) + i;\n  \
         const { written } = $encoder.encodeInto(text.slice(i), $u8().subarray(from, from + room));\n  \
         v.setUint32(h, i + written, true);\n  \
         return h;\n\
         };\n\
         const $strEncode = (h, text) => {\n  \
         let room = $room(text.length);\n  \
         let rest = text;\n  \
         let done = 0;\n  \
         for (;;) {\n    \
         const v = $dv();\n    \
         const at = v.getUint32(h + 8, true) + done;\n    \
         const { read, written } = $encoder.encodeInto(rest, $u8().subarray(at, at + room));\n    \
         done += written;\n    \
         v.setUint32(h, done, true);\n    \
         if (read === rest.length) return h;\n    \
         rest = rest.slice(read);\n    \
         room = rest.length * 3;\n    \
         $runtime.buf_reserve(h, room, 1, 0);\n  \
         }\n\
         };\n\
         // Decision 0065, s3b: the loop for a string of at most 24 units,\n\
         // encodeInto beyond, where the loop was slower on the profile.\n\
         const $room = (n) => (n <= 24 ? n : n + (n >>> 3));\n\
         const $strInto = (h, text) => (text.length <= 24 ? $strLoop(h, text) : $strEncode(h, text));\n\
         // Bytes are copied as they are, then checked to be UTF-8 as a fatal\n\
         // TextDecoder checks them, with no string made (decision 0020).\n\
         const $toStr = (text) => {\n  \
         if (text instanceof Uint8Array) return $bytesStr(text);\n  \
         text.charCodeAt(0);\n  \
         return $strInto($runtime.buf_new($room(text.length), 1, 0), text);\n\
         };\n\
         const $bytesStr = (given) => {\n  \
         // A byte order mark at the start is no character, as a TextDecoder\n  \
         // drops it (finding F217).\n  \
         const text = given.length >= 3 && given[0] === 0xef && given[1] === 0xbb && given[2] === 0xbf ? given.subarray(3) : given;\n  \
         // A view of the module's own memory would be detached as it grows.\n  \
         const bytes = text.buffer === $runtime.memory.buffer ? text.slice() : text;\n  \
         const h = $runtime.buf_new(bytes.length, 1, 0);\n  \
         const v = $dv();\n  \
         const at = v.getUint32(h + 8, true);\n  \
         $u8().set(bytes, at);\n  \
         v.setUint32(h, bytes.length, true);\n  \
         if ($runtime.str_check_utf8(h)) return h;\n  \
         $runtime.buf_release(h, 0);\n  \
         throw new TypeError(\"Peras: the bytes given as a String are not UTF-8\");\n\
         };\n\
         // Decision 0065: a string a function only borrows is written into a\n\
         // block kept for its parameter's place, its length set again at each\n\
         // call. A call that comes in while the block is in use, a callback\n\
         // calling the module again, takes a block of its own, as bytes do.\n\
         const $areas = [];\n\
         const $lendStr = (text, slot) => {\n  \
         let a = $areas[slot];\n  \
         if (a === undefined) {\n    \
         a = { h: 0, busy: false };\n    \
         $areas[slot] = a;\n  \
         }\n  \
         if (a.busy || text instanceof Uint8Array) return $toStr(text);\n  \
         const room = $room(text.length);\n  \
         if (a.h === 0) a.h = $runtime.buf_new(0, 1, 0);\n  \
         const v = $dv();\n  \
         v.setUint32(a.h, 0, true);\n  \
         if (v.getUint32(a.h + 4, true) < room) $runtime.buf_reserve(a.h, room, 1, 0);\n  \
         $strInto(a.h, text);\n  \
         a.busy = true;\n  \
         return a.h;\n\
         };\n\
         const $endStr = (slot, h) => {\n  \
         const a = $areas[slot];\n  \
         if (a !== undefined && a.busy && a.h === h) a.busy = false;\n  \
         else $runtime.buf_release(h, 0);\n\
         };\n\
         // The blocks no call uses, released before the live blocks are\n\
         // counted: they are the glue's, not the program's.\n\
         const $freeAreas = () => {\n  \
         for (const a of $areas) {\n    \
         if (a !== undefined && a.h !== 0 && !a.busy) {\n      \
         $runtime.buf_release(a.h, 0);\n      \
         a.h = 0;\n    \
         }\n  \
         }\n\
         };\n\
         const $readStr = (h) => {\n  \
         const v = $dv();\n  \
         const n = v.getUint32(h, true);\n  \
         const at = v.getUint32(h + 8, true);\n  \
         const bytes = $u8().subarray(at, at + n);\n  \
         // A decoder reads no shared memory: a copy of it, with threads.\n  \
         return $decoder.decode(bytes.buffer instanceof ArrayBuffer ? bytes : bytes.slice());\n\
         };\n\
         const $takeStr = (h) => {\n  \
         const text = $readStr(h);\n  \
         $runtime.buf_release(h, 0);\n  \
         return text;\n\
         };\n\
         // Arrays of structures: one buffer per field, rebuilt into objects.\n\
         // The buffers inside are read first; releasing the columns releases them.\n\
         const $readRows = (handles, kinds, build) => {\n  \
         const c = handles.map((h, k) => $fromBuf(h, kinds[k]));\n  \
         const n = c.length > 0 ? c[0].length : 0;\n  \
         const out = new Array(n);\n  \
         for (let i = 0; i < n; i++) out[i] = build(c, i);\n  \
         return out;\n\
         };\n\
         const $takeRows = (handles, kinds, build) => {\n  \
         const out = $readRows(handles, kinds, build);\n  \
         for (const h of handles) $runtime.buf_release(h, 0);\n  \
         return out;\n\
         };\n\
         const $setRows = (values, handles, kinds, build) => {\n  \
         const c = handles.map((h, k) => $fromBuf(h, kinds[k]));\n  \
         const n = c.length > 0 ? c[0].length : 0;\n  \
         values.length = n;\n  \
         for (let i = 0; i < n; i++) values[i] = build(c, i);\n\
         };\n\
         // The values of an `inout` array, back into the array JavaScript\n\
         // passed; a typed array cannot change length: the error is returned.\n\
         const $copyBack = (values, h, kind) => {\n  \
         const out = $fromBuf(h, kind);\n  \
         if (ArrayBuffer.isView(values)) {\n    \
         if (values.length !== out.length) return new RangeError(`a ${values.constructor.name} of ${values.length} cannot become ${out.length} long: pass an array or a PerasArray`);\n    \
         values.set(out);\n    \
         return undefined;\n  \
         }\n  \
         values.length = out.length;\n  \
         for (let i = 0; i < out.length; i++) values[i] = out[i];\n  \
         return undefined;\n\
         };\n\
         // Maps and sets cross as copies, in insertion order: into a new map in\n\
         // the module's memory, and out into a new Map or Set. A key or a\n\
         // scalar is kept in 64 bits: an i32 or a bool as a BigInt.\n\
         const $mapInt = (x, kind) => (kind === \"i64\" ? x : kind === \"bool\" ? (x ? 1n : 0n) : kind === \"u64\" ? BigInt.asIntN(64, x) : kind === \"u32\" ? BigInt(x >>> 0) : kind === \"u16\" ? BigInt(x & 65535) : kind === \"u8\" ? BigInt(x & 255) : kind === \"i16\" ? BigInt((x << 16) >> 16) : kind === \"i8\" ? BigInt((x << 24) >> 24) : BigInt(x));\n\
         const $toMap = (source, strings, slots, keyKind, columns) => {\n  \
         const h = $runtime.map_new(strings, slots);\n  \
         for (const item of source) {\n    \
         const [k, v] = columns === undefined ? [item, undefined] : item;\n    \
         const e = strings ? $runtime.map_put_s(h, $toStr(k)) : $runtime.map_put_i(h, $mapInt(k, keyKind));\n    \
         if (columns === undefined) continue;\n    \
         columns(v).forEach(([x, kind], slot) => {\n      \
         if (kind === \"ptr\") $runtime.map_store_h(h, e, slot, x);\n      \
         else if (kind === \"f64\" || kind === \"f32\") $runtime.map_store_f(h, e, slot, x);\n      \
         else $runtime.map_store(h, e, slot, $mapInt(x, kind));\n    \
         });\n  \
         }\n  \
         return h;\n\
         };\n\
         // A map's entries, its buffers lent: `build` makes a value of its slots.\n\
         const $readMap = (h, strings, keyKind, kinds, build, into) => {\n  \
         const out = into ?? (build === undefined ? new Set() : new Map());\n  \
         for (let e = $runtime.map_next(h, 0); e >= 0; e = $runtime.map_next(h, e + 1)) {\n    \
         const i = strings ? 0n : $runtime.map_key_i(h, e);\n    \
         const k = strings ? $readStr($runtime.map_key_s(h, e)) : keyKind === \"i64\" ? i : keyKind === \"u64\" ? BigInt.asUintN(64, i) : keyKind === \"bool\" ? i !== 0n : Number(i);\n    \
         if (build === undefined) {\n      \
         out.add(k);\n      \
         continue;\n    \
         }\n    \
         out.set(k, build(kinds.map((kind, slot) =>\n      \
         kind === \"ptr\" ? $runtime.map_value_h(h, e, slot)\n      \
         : kind === \"f64\" || kind === \"f32\" ? $runtime.map_value_f(h, e, slot)\n      \
         : kind === \"i64\" ? $runtime.map_value(h, e, slot)\n      \
         : Number($runtime.map_value(h, e, slot)))));\n  \
         }\n  \
         return out;\n\
         };\n\
         const $takeMap = (h, strings, keyKind, kinds, build) => {\n  \
         const out = $readMap(h, strings, keyKind, kinds, build);\n  \
         $runtime.buf_release(h, 0);\n  \
         return out;\n\
         };\n",
];

/// A JavaScript string literal.
fn js_string(text: &str) -> String {
    let mut out = String::with_capacity(text.len() + 2);
    out.push('"');
    for c in text.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            c if c.is_control() => {
                let _ = write!(out, "\\u{{{:x}}}", u32::from(c));
            }
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

/// Standard base64, for `atob`.
fn base64(bytes: &[u8]) -> String {
    const ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let n = chunk
            .iter()
            .enumerate()
            .fold(0_u32, |n, (i, &b)| n | u32::from(b) << (16 - 8 * i));
        for i in 0..4 {
            if i <= chunk.len() {
                let index = usize::try_from((n >> (18 - 6 * i)) & 63).unwrap_or(0);
                out.push(char::from(ALPHABET[index]));
            } else {
                out.push('=');
            }
        }
    }
    out
}

/// TypeScript declarations of the exported functions: `i64` is a `bigint`.
#[must_use]
pub fn dts(module: &Module) -> String {
    let ts = |ty: Ty| match ty {
        Ty::I64 => "bigint",
        Ty::Bool => "boolean",
        Ty::Void => "void",
        _ => "number",
    };
    let mut out = String::from("// Generated by perasc.\n");
    // Each structure seen by JavaScript, once, before the functions.
    let mut interfaces: Vec<(String, String)> = Vec::new();
    for f in module.functions.iter().filter(|f| f.exported) {
        if let Some(shape) = &f.shape {
            let values = shape
                .params
                .iter()
                .map(|(_, s)| s)
                .chain(shape.result.iter());
            for value in values {
                interface(value, &mut interfaces);
            }
        }
    }
    for (_, declaration) in &interfaces {
        out.push_str(declaration);
    }
    if module.uses_heap() {
        out.push_str(
            "/** The kinds of number a `PerasArray` holds, and the typed array that views each. */\n\
             export interface PerasKinds { i32: Int32Array; i64: BigInt64Array; f32: Float32Array; f64: Float64Array; bool: Int32Array; u8: Uint8Array; i8: Int8Array; i16: Int16Array; u16: Uint16Array; u32: Uint32Array; u64: BigUint64Array }\n\
             /** An array of numbers in the module's memory, passed to its functions with no copy. */\n\
             export declare class PerasArray<K extends keyof PerasKinds> {\n  \
             readonly kind: K;\n  \
             readonly length: number;\n  \
             /** A view of the elements, with no copy; valid until the next call into the module. */\n  \
             view(): PerasKinds[K];\n  \
             toArray(): (K extends \"i64\" | \"u64\" ? bigint : K extends \"bool\" ? boolean : number)[];\n  \
             /** Gives its memory back; released when collected otherwise. */\n  \
             release(): void;\n\
             }\n\
             /** Blocks still alive, a check that throws on a leak, and arrays made in the module's memory. */\n\
             export declare const __perasHeap: {\n  \
             live(): number;\n  \
             checkLeaks(): void;\n  \
             array<K extends keyof PerasKinds>(kind: K, init: number | readonly (K extends \"i64\" | \"u64\" ? bigint : K extends \"bool\" ? boolean : number)[]): PerasArray<K>;\n\
             };\n",
        );
        // A module with `parallel for` loops says how many threads run them.
        if module.functions.iter().any(|f| f.job) {
            out = out.replacen(
                "  checkLeaks(): void;\n",
                "  checkLeaks(): void;\n  /** The threads its `parallel for` loops run on: 1 where memory cannot be shared. */\n  threads(): number;\n",
                1,
            );
        }
    }
    for f in module.functions.iter().filter(|f| f.exported) {
        if let Some(shape) = &f.shape {
            let params: Vec<String> = shape
                .params
                .iter()
                .map(|(name, value)| [&safe(name), ": ", &ts_param(value)].concat())
                .collect();
            let result = shape
                .result
                .as_ref()
                .map_or_else(|| "void".to_owned(), ts_shape);
            declaration(&mut out, &f.name, &params, &result);
            continue;
        }
        let params: Vec<String> = f
            .params()
            .map(|p| [&safe(&p.name), ": ", ts(p.ty)].concat())
            .collect();
        declaration(&mut out, &f.name, &params, ts(f.ret));
    }
    out
}

/// The TypeScript declaration of an exported function.
fn declaration(out: &mut String, name: &str, params: &[String], result: &str) {
    let (before, after) = exported(name);
    let (name, params) = (safe(name), params.join(", "));
    for piece in [
        before,
        "declare function ",
        &name,
        "(",
        &params,
        "): ",
        result,
        ";\n",
        &after,
    ] {
        out.push_str(piece);
    }
}

/// The TypeScript type of a scalar.
const fn ts_scalar(ty: Ty) -> &'static str {
    match ty {
        Ty::I64 => "bigint",
        Ty::Bool => "boolean",
        Ty::Void => "void",
        _ => "number",
    }
}

/// The variants of an enumeration as a TypeScript union of `{ kind, values }`.
fn union(variants: &[(String, Vec<Shape>)]) -> String {
    let cases: Vec<String> = variants
        .iter()
        .map(|(variant, fields)| {
            let values: Vec<String> = fields.iter().map(ts_shape).collect();
            format!("{{ kind: \"{variant}\"; values: [{}] }}", values.join(", "))
        })
        .collect();
    cases.join(" | ")
}

/// The TypeScript type of a value: a scalar type, or a structure's name.
fn ts_shape(shape: &Shape) -> String {
    match shape {
        Shape::Value(ty) => ts_scalar(*ty).to_owned(),
        Shape::Int(kind) => if *kind == IntKind::U64 {
            "bigint"
        } else {
            "number"
        }
        .to_owned(),
        // A result has no name of its own: its union is written in place.
        Shape::Enum(name, variants) if name.is_empty() => format!("({})", union(variants)),
        Shape::Object(name, fields) if name.is_empty() => {
            let items: Vec<String> = fields.iter().map(|(_, f)| ts_shape(f)).collect();
            format!("[{}]", items.join(", "))
        }
        Shape::Object(name, _) | Shape::Enum(name, _) => name.clone(),
        Shape::Option(inner) => format!("{} | undefined", ts_shape(inner)),
        Shape::String(_) => "string".to_owned(),
        Shape::Records(element, pass) => {
            let item = ts_shape(element);
            // `(number | undefined)[]`, not `number | undefined[]`.
            let item = if item.contains('|') {
                format!("({item})")
            } else {
                item
            };
            if matches!(pass, Pass::Borrow | Pass::Sink) {
                format!("readonly {item}[]")
            } else {
                format!("{item}[]")
            }
        }
        Shape::Map(map) => {
            let key = ts_shape(&map.key);
            let read_only = if matches!(map.pass, Pass::Borrow | Pass::Sink) {
                "Readonly"
            } else {
                ""
            };
            match &map.value {
                Some(value) => format!("{read_only}Map<{key}, {}>", ts_shape(value)),
                None => format!("{read_only}Set<{key}>"),
            }
        }
        Shape::Array(elem, pass) => {
            let item = ts_scalar(elem.ty());
            // An array the function does not change can be read-only.
            if matches!(pass, Pass::Borrow | Pass::Sink) {
                format!("readonly {item}[]")
            } else {
                format!("{item}[]")
            }
        }
    }
}

/// The TypeScript type of a parameter: an array of numbers can also be a
/// typed array, copied in, or a `PerasArray`, passed with no copy.
fn ts_param(shape: &Shape) -> String {
    match shape {
        Shape::Array(elem, _) => {
            // A typed array of the same numbers is copied in, as an array is.
            let typed = match elem {
                Elem::I32 => " | Int32Array",
                Elem::I64 => " | BigInt64Array",
                Elem::F32 => " | Float32Array",
                Elem::F64 => " | Float64Array",
                Elem::U8 => " | Uint8Array",
                Elem::I8 => " | Int8Array",
                Elem::I16 => " | Int16Array",
                Elem::U16 => " | Uint16Array",
                Elem::U32 => " | Uint32Array",
                Elem::U64 => " | BigUint64Array",
                Elem::Bool | Elem::Handle => "",
            };
            format!(
                "{}{typed} | PerasArray<\"{}\">",
                ts_shape(shape),
                elem_kind(*elem)
            )
        }
        // Bytes are copied in as they are, checked to be UTF-8 (decision 0020).
        Shape::String(_) => "string | Uint8Array".to_owned(),
        other => ts_shape(other),
    }
}

/// `p.x`, or `t[0]` for a field of a tuple; `?.` when `p` may be absent.
fn member(path: &str, dot: &str, field: &str) -> String {
    if field.bytes().all(|b| b.is_ascii_digit()) {
        let dot = if dot == "?." { "?." } else { "" };
        format!("{path}{dot}[{field}]")
    } else {
        format!("{path}{dot}{field}")
    }
}

/// `export interface Point { x: number; y: number; }`, for a structure and the
/// structures in it, each once.
fn interface(shape: &Shape, out: &mut Vec<(String, String)>) {
    if let Shape::Option(inner) | Shape::Records(inner, _) = shape {
        return interface(inner, out);
    }
    if let Shape::Map(map) = shape {
        interface(&map.key, out);
        if let Some(value) = &map.value {
            interface(value, out);
        }
        return;
    }
    if let Shape::Enum(name, variants) = shape {
        for (_, fields) in variants {
            for field in fields {
                interface(field, out);
            }
        }
        if name.is_empty() || out.iter().any(|(n, _)| n == name) {
            return;
        }
        out.push((
            name.clone(),
            format!("export type {name} = {};\n", union(variants)),
        ));
        return;
    }
    let Shape::Object(name, fields) = shape else {
        return;
    };
    for (_, field) in fields {
        interface(field, out);
    }
    // A tuple is written in place, `[number, string]`.
    if name.is_empty() || out.iter().any(|(n, _)| n == name) {
        return;
    }
    let fields: Vec<String> = fields
        .iter()
        .map(|(field, value)| format!("{field}: {};", ts_shape(value)))
        .collect();
    out.push((
        name.clone(),
        format!("export interface {name} {{ {} }}\n", fields.join(" ")),
    ));
}

#[cfg(test)]
mod tests;
