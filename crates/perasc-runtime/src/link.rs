//! A module and its runtime in one: the runtime's functions, memory, globals
//! and data first, then the module's, renumbered, and each call the module
//! made through an import of the runtime made to the function itself. A call
//! between two instances is a call the engine does not inline; inside one
//! module, it is (decision 0016, finding F212).
//!
//! The runtime's exports stay, named `peras_rt.` and their name, a name no
//! Peras function can have; the loader reads them there. The module's imports
//! that the runtime does not give, `bounds` and the functions of `Math`, stay
//! imports. A runtime that imports its memory, built for threads, is not
//! linked: its memory is shared with other instances.

use wasm_encoder::reencode::{Error as ReencodeError, Reencode, RoundtripReencoder, utils};
use wasm_encoder::{
    BlockType, CodeSection, DataCountSection, DataSection, ElementSection, EntityType, ExportKind,
    ExportSection, Function, FunctionSection, GlobalSection, ImportSection, Instruction,
    MemorySection, StartSection, TableSection, TypeSection, ValType,
};
use wasmparser::{ExternalKind, FunctionBody, Operator, Parser, Payload, TypeRef};

use crate::prune::PruneError;

/// The prefix of the runtime's exports in a linked module.
pub const RUNTIME_EXPORT: &str = "peras_rt.";

/// Four bytes of a released block, as the debug allocator leaves them.
const POISON: i32 = 0xDDDD_DDDD_u32.cast_signed();

/// The module that a module not linked imports its runtime from.
const RUNTIME_MODULE: &str = "peras_rt";

/// What is read of one module.
#[derive(Default)]
struct Parts<'a> {
    types: Option<wasmparser::TypeSectionReader<'a>>,
    imports: Vec<wasmparser::Import<'a>>,
    functions: Vec<u32>,
    memories: Vec<wasmparser::MemoryType>,
    globals: Option<wasmparser::GlobalSectionReader<'a>>,
    exports: Vec<wasmparser::Export<'a>>,
    start: Option<u32>,
    bodies: Vec<wasmparser::FunctionBody<'a>>,
    data: Option<wasmparser::DataSectionReader<'a>>,
    data_count: u32,
    type_count: u32,
    global_count: u32,
    /// The table of functions used as values, and the segment that fills
    /// it (decision 0025): the module's only.
    tables: Option<wasmparser::TableSectionReader<'a>>,
    elements: Option<wasmparser::ElementSectionReader<'a>>,
}

impl Parts<'_> {
    fn imported_functions(&self) -> u32 {
        u32::try_from(
            self.imports
                .iter()
                .filter(|i| matches!(i.ty, TypeRef::Func(_)))
                .count(),
        )
        .unwrap_or(u32::MAX)
    }
}

fn read(wasm: &[u8]) -> Result<Parts<'_>, PruneError> {
    let mut parts = Parts::default();
    for payload in Parser::new(0).parse_all(wasm) {
        match payload.map_err(|e| e.to_string())? {
            Payload::TypeSection(section) => {
                parts.type_count = section.count();
                parts.types = Some(section);
            }
            Payload::ImportSection(section) => {
                for import in section.into_imports() {
                    parts.imports.push(import.map_err(|e| e.to_string())?);
                }
            }
            Payload::FunctionSection(section) => {
                for ty in section {
                    parts.functions.push(ty.map_err(|e| e.to_string())?);
                }
            }
            Payload::MemorySection(section) => {
                for memory in section {
                    parts.memories.push(memory.map_err(|e| e.to_string())?);
                }
            }
            Payload::GlobalSection(section) => {
                parts.global_count = section.count();
                parts.globals = Some(section);
            }
            Payload::ExportSection(section) => {
                for export in section {
                    parts.exports.push(export.map_err(|e| e.to_string())?);
                }
            }
            Payload::StartSection { func, .. } => parts.start = Some(func),
            Payload::CodeSectionEntry(body) => parts.bodies.push(body),
            Payload::DataSection(section) => {
                parts.data_count = section.count();
                parts.data = Some(section);
            }
            Payload::TableSection(section) => parts.tables = Some(section),
            Payload::ElementSection(section) => parts.elements = Some(section),
            Payload::TagSection(_) => {
                return Err("a module with tags is not linked".to_owned());
            }
            _ => {}
        }
    }
    Ok(parts)
}

/// The new index of every function, type, global and data segment of one of
/// the two modules.
struct Renumber {
    functions: Vec<u32>,
    types: u32,
    globals: u32,
    data: u32,
    /// How many parameters each of its types takes, once they are read.
    params: Vec<u32>,
}

impl Reencode for Renumber {
    type Error = PruneError;

    fn function_index(&mut self, func: u32) -> Result<u32, ReencodeError<PruneError>> {
        self.functions
            .get(usize::try_from(func).unwrap_or(usize::MAX))
            .copied()
            .ok_or_else(|| ReencodeError::UserError(format!("function {func} is out of range")))
    }

    fn func_type(
        &mut self,
        ty: wasmparser::FuncType,
    ) -> Result<wasm_encoder::FuncType, ReencodeError<PruneError>> {
        self.params
            .push(u32::try_from(ty.params().len()).unwrap_or(0));
        utils::func_type(self, ty)
    }

    fn type_index(&mut self, ty: u32) -> Result<u32, ReencodeError<PruneError>> {
        Ok(self.types + ty)
    }

    fn global_index(&mut self, global: u32) -> Result<u32, ReencodeError<PruneError>> {
        Ok(self.globals + global)
    }

    fn data_index(&mut self, data: u32) -> Result<u32, ReencodeError<PruneError>> {
        Ok(self.data + data)
    }
}

fn err(e: impl std::fmt::Debug) -> PruneError {
    format!("{e:?}")
}

/// `module`, which imports its runtime from `peras_rt`, with `runtime` linked
/// into it.
///
/// # Errors
///
/// When either is not a module this crate and perasc build in that shape:
/// the runtime imports its memory, or either has a table.
pub fn link(runtime: &[u8], module: &[u8]) -> Result<Vec<u8>, PruneError> {
    let r = read(runtime)?;
    let m = read(module)?;
    if r.memories.len() != 1 || r.imports.iter().any(|i| !matches!(i.ty, TypeRef::Func(_))) {
        return Err("the runtime must define its memory and import only functions".to_owned());
    }
    if !m.memories.is_empty() || m.imports.iter().any(|i| matches!(i.ty, TypeRef::Global(_))) {
        return Err("the module must import its memory and no global".to_owned());
    }
    if r.tables.is_some() || r.elements.is_some() {
        return Err("the runtime must have no table".to_owned());
    }
    let (mut r_map, mut m_map, kept) = plan(&r, &m)?;
    let mut out = wasm_encoder::Module::new();
    head(&mut out, &r, &m, &mut r_map, &mut m_map, &kept)?;
    out.section(&exports(&r, &m, &mut r_map, &mut m_map)?);
    tail(&mut out, r, m, &mut r_map, &mut m_map)?;
    Ok(out.finish())
}

/// The module's function imports the runtime does not give: kept as imports.
type Kept<'a> = Vec<(&'a str, &'a str, u32)>;

/// How the runtime's and the module's indices are renumbered, and the
/// imports kept.
fn plan<'a>(r: &Parts<'a>, m: &Parts<'a>) -> Result<(Renumber, Renumber, Kept<'a>), PruneError> {
    let r_imported = r.imported_functions();
    let r_defined = u32::try_from(r.functions.len()).map_err(err)?;
    // The runtime's functions by export name.
    let exported = |name: &str| {
        r.exports
            .iter()
            .find(|e| e.kind == ExternalKind::Func && e.name == name)
            .map(|e| e.index)
    };
    // The module's function imports: given by the runtime, or kept.
    let mut kept = Vec::new();
    let mut module_imports = Vec::new();
    for import in &m.imports {
        if let TypeRef::Func(ty) = import.ty {
            if let Some(index) = (import.module == RUNTIME_MODULE)
                .then(|| exported(import.name))
                .flatten()
            {
                module_imports.push(Err(index));
            } else {
                module_imports.push(Ok(u32::try_from(kept.len()).map_err(err)?));
                kept.push((import.module, import.name, ty));
            }
        }
    }
    let kept_count = u32::try_from(kept.len()).map_err(err)?;
    let r_base = r_imported + kept_count;
    let m_base = r_base + r_defined;
    let runtime_function = |f: u32| {
        if f < r_imported {
            f
        } else {
            r_base + (f - r_imported)
        }
    };
    let r_map = Renumber {
        functions: (0..r_imported + r_defined).map(runtime_function).collect(),
        types: 0,
        globals: 0,
        data: 0,
        params: Vec::new(),
    };
    let mut m_functions: Vec<u32> = module_imports
        .iter()
        .map(|i| match i {
            Ok(k) => r_imported + k,
            Err(index) => runtime_function(*index),
        })
        .collect();
    m_functions.extend((0..u32::try_from(m.functions.len()).map_err(err)?).map(|f| m_base + f));
    let m_map = Renumber {
        functions: m_functions,
        types: r.type_count,
        globals: r.global_count,
        data: r.data_count,
        params: Vec::new(),
    };
    Ok((r_map, m_map, kept))
}

/// The types, imports, functions, memory and globals of both, in order.
fn head(
    out: &mut wasm_encoder::Module,
    r: &Parts<'_>,
    m: &Parts<'_>,
    r_map: &mut Renumber,
    m_map: &mut Renumber,
    kept: &Kept<'_>,
) -> Result<(), PruneError> {
    let mut types = TypeSection::new();
    if let Some(section) = r.types.clone() {
        r_map.parse_type_section(&mut types, section).map_err(err)?;
    }
    if let Some(section) = m.types.clone() {
        m_map.parse_type_section(&mut types, section).map_err(err)?;
    }
    out.section(&types);

    let mut imports = ImportSection::new();
    for import in &r.imports {
        let ty = r_map.entity_type(import.ty).map_err(err)?;
        imports.import(import.module, import.name, ty);
    }
    for (module_name, name, ty) in kept {
        let ty = m_map.type_index(*ty).map_err(err)?;
        imports.import(module_name, name, EntityType::Function(ty));
    }
    out.section(&imports);

    let mut functions = FunctionSection::new();
    for &ty in &r.functions {
        functions.function(r_map.type_index(ty).map_err(err)?);
    }
    for &ty in &m.functions {
        functions.function(m_map.type_index(ty).map_err(err)?);
    }
    out.section(&functions);

    if let Some(section) = m.tables.clone() {
        let mut tables = TableSection::new();
        m_map
            .parse_table_section(&mut tables, section)
            .map_err(err)?;
        out.section(&tables);
    }

    let mut memories = MemorySection::new();
    for &memory in &r.memories {
        memories.memory(RoundtripReencoder.memory_type(memory).map_err(err)?);
    }
    out.section(&memories);

    let mut globals = GlobalSection::new();
    if let Some(section) = r.globals.clone() {
        r_map
            .parse_global_section(&mut globals, section)
            .map_err(err)?;
    }
    if let Some(section) = m.globals.clone() {
        m_map
            .parse_global_section(&mut globals, section)
            .map_err(err)?;
    }
    out.section(&globals);
    Ok(())
}

/// The module's exports, then the runtime's, named [`RUNTIME_EXPORT`] and
/// their name.
fn exports(
    r: &Parts<'_>,
    m: &Parts<'_>,
    r_map: &mut Renumber,
    m_map: &mut Renumber,
) -> Result<ExportSection, PruneError> {
    let mut exports = ExportSection::new();
    for export in &m.exports {
        let (kind, index) = match export.kind {
            ExternalKind::Func => (
                ExportKind::Func,
                m_map.function_index(export.index).map_err(err)?,
            ),
            ExternalKind::Global => (
                ExportKind::Global,
                m_map.global_index(export.index).map_err(err)?,
            ),
            other => return Err(format!("the module exports a {other:?}")),
        };
        exports.export(export.name, kind, index);
    }
    for export in &r.exports {
        let (kind, index) = match export.kind {
            ExternalKind::Func => (
                ExportKind::Func,
                r_map.function_index(export.index).map_err(err)?,
            ),
            ExternalKind::Global => (ExportKind::Global, export.index),
            ExternalKind::Memory => (ExportKind::Memory, export.index),
            other => return Err(format!("the runtime exports a {other:?}")),
        };
        exports.export(&format!("{RUNTIME_EXPORT}{}", export.name), kind, index);
    }
    Ok(exports)
}

/// Prototype c1 of decision 0093, `PERAS_PROTO_READS=all`: whether an
/// instruction reads the memory at all.
const fn reads(op: &Operator<'_>) -> bool {
    matches!(
        op,
        Operator::I32Load { .. }
            | Operator::I64Load { .. }
            | Operator::F32Load { .. }
            | Operator::F64Load { .. }
            | Operator::I32Load8S { .. }
            | Operator::I32Load8U { .. }
            | Operator::I32Load16S { .. }
            | Operator::I32Load16U { .. }
            | Operator::V128Load { .. }
    )
}

/// Adds a function of type `ty`, of the `module` or of its runtime. With
/// `live`, the debug allocator's, what each use of a block reads first, a word
/// of its header or a slot of a closure, is looked at (decision 0093). A word
/// is once read, in place, which costs less than a call: where the poison is,
/// `live` faults. An element, which follows an addition, is left alone: its
/// array's header is read beside it. No word of a header is the poison, so the
/// module stops there; the runtime, which reads elements by their address too,
/// goes on when `live` finds the block alive.
fn function(
    map: &mut Renumber,
    code: &mut CodeSection,
    body: &FunctionBody<'_>,
    ty: u32,
    live: Option<u32>,
    module: bool,
) -> Result<(), ReencodeError<PruneError>> {
    use Instruction as I;
    let mut locals = Vec::new();
    // The address, then the word read there: two locals after its own.
    let mut address = map.params.get(ty as usize).copied().unwrap_or(0);
    for pair in body.get_locals_reader()? {
        let (count, ty) = pair?;
        address += count;
        locals.push((count, map.val_type(ty)?));
    }
    if live.is_some() {
        locals.push((2, ValType::I32));
    }
    let word = address + 1;
    let every = live.is_some() && std::env::var_os("PERAS_PROTO_READS").is_some();
    let mut f = Function::new(locals);
    let mut reader = body.get_operators_reader()?;
    let mut element = false;
    while !reader.eof() {
        let op = reader.read()?;
        let (header, slot) = match op {
            Operator::I32Load { .. } if !element => (live, None),
            Operator::I64Load { memarg } if memarg.offset >= 16 => (None, live),
            _ => (None, live.filter(|_| every && reads(&op))),
        };
        element = matches!(op, Operator::I32Add);
        if header.is_some() {
            f.instruction(&I::LocalTee(address));
        }
        if let Some(live) = slot {
            f.instruction(&I::Call(live));
        }
        f.instruction(&map.instruction(op)?);
        if let Some(live) = header {
            for i in [
                I::LocalTee(word),
                I::I32Const(POISON),
                I::I32Eq,
                I::If(BlockType::Empty),
                I::LocalGet(address),
                I::Call(live),
                if module { I::Unreachable } else { I::Drop },
                I::End,
                I::LocalGet(word),
            ] {
                f.instruction(&i);
            }
        }
    }
    code.function(&f);
    Ok(())
}

/// The start function, the code and the data of both, in order.
fn tail(
    out: &mut wasm_encoder::Module,
    r: Parts<'_>,
    m: Parts<'_>,
    r_map: &mut Renumber,
    m_map: &mut Renumber,
) -> Result<(), PruneError> {
    // The runtime's start function, or the module's: the one that makes the
    // arrays of its variables (decision 0082). Never both.
    let start = match (r.start, m.start) {
        (Some(_), Some(_)) => return Err("two start functions".to_owned()),
        (Some(start), None) => Some(r_map.function_index(start).map_err(err)?),
        (None, Some(start)) => Some(m_map.function_index(start).map_err(err)?),
        (None, None) => None,
    };
    if let Some(function_index) = start {
        out.section(&StartSection { function_index });
    }
    if let Some(section) = m.elements.clone() {
        let mut elements = ElementSection::new();
        m_map
            .parse_element_section(&mut elements, section)
            .map_err(err)?;
        out.section(&elements);
    }
    let r_imported = r.imported_functions();
    let data_count = r.data_count + m.data_count;
    if data_count > 0 {
        out.section(&DataCountSection { count: data_count });
    }

    // The debug allocator gives `live`, for the reads of the module and of
    // the runtime's functions written after `buf_release`, which says better
    // what a second release is (decision 0093).
    let find = |name: &str| {
        let export = r.exports.iter().find(|e| e.name == name);
        export.map(|e| e.index)
    };
    let last = find("buf_release");
    let live = find("live")
        .map(|f| r_map.function_index(f).map_err(err))
        .transpose()?;
    let mut code = CodeSection::new();
    for ((body, &ty), f) in r.bodies.iter().zip(&r.functions).zip(r_imported..) {
        let live = live.filter(|_| Some(f) > last);
        function(r_map, &mut code, body, ty, live, false).map_err(err)?;
    }
    for (body, &ty) in m.bodies.iter().zip(&m.functions) {
        function(m_map, &mut code, body, ty, live, true).map_err(err)?;
    }
    out.section(&code);

    if data_count > 0 {
        let mut data = DataSection::new();
        if let Some(section) = r.data {
            r_map.parse_data_section(&mut data, section).map_err(err)?;
        }
        if let Some(section) = m.data {
            m_map.parse_data_section(&mut data, section).map_err(err)?;
        }
        out.section(&data);
    }
    Ok(())
}
