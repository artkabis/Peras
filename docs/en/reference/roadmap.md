# Toward a complete language

The seven phases this page planned are done: data on the heap, a complete type system, a standard library, managed mode, modules and packages, graphics, tooling. It keeps what each brought, with the decision that measured it, and what each left for later, said "next". What comes after them is chosen from the [ideas](../ideas.md), what a TypeScript developer still misses first; every feature arrives the same way as the rest: checked, explained in English and French, tested, and documented here.

Two examples on this page, under phases 2 and 4, show a syntax the compiler still refuses, which the documentation's tests check; the others build.

## Phase 1: data on the heap

The first types that need memory, on the foundations already built: the release verifier and the debug allocator.

- ~~`Array<T>` compiled: indexing with bounds checks, `push`, `pop`, `for…of`~~: done for every element type, strings and arrays included, with `copy()`.
- ~~`String` compiled, in UTF-8~~: done, with `+`, `+=`, `==`, `length` in bytes and `copy()`.
- ~~`Option<T>` compiled~~: done, with `?` and checked arithmetic.
- ~~Ownership checks: moves, `inout` and `sink`, aliasing refused~~: done ([E0204](../errors/E0204.md), [E0206](../errors/E0206.md), [E0207](../errors/E0207.md), [E0209](../errors/E0209.md)), with `inout` on every type, and the history of a value in errors: where it was given, moved, then used.

## Phase 2: a complete type system

What lets a program say precisely what its data can be.

- ~~**Enumerations with data, and `match`**, checked for exhaustiveness~~: done, see [enumerations and match](../guide/enums.md).
- ~~**`Result<T, E>` and `?`**, for errors that are values~~: done, see [results](../guide/enums.md#results-errors-as-values); a text read as a number, `text.parseI32()`, gives an option.
- ~~**Generics**, on functions and structures, with constraints~~: done, on enumerations too, see [generics](../guide/generics.md); with built-in constraints, and interfaces for your own.
- ~~**Methods on structures** (`impl`) and **interfaces** for shared behaviour, resolved at compile time~~: done, see [methods and interfaces](../guide/methods.md).
- ~~Tuples, type aliases, module-level constants compiled~~: done, see [types](types.md#tuples) and [module constants](../guide/basics.md#module-constants).
- ~~Module variables compiled~~: done for numbers, booleans, and structures, enumerations and options of them ([decision 0023](../decisions/0023-module-variables.md)), and for arrays of numbers or of structures of numbers ([decision 0082](../decisions/0082-arrays-a-module-keeps.md)); strings, maps and sets next.
- ~~Every integer type compiled, `i8` to `u64`~~: done, arrays stored at each element's width ([decision 0024](../decisions/0024-integer-types.md), [types](types.md)).
- ~~A field moved out of a structure, and functions as values in owned modules~~: done ([decision 0025](../decisions/0025-moved-fields-and-function-values.md), [functions](../guide/functions.md#functions-as-values)); ~~closures over numbers and booleans~~: done ([decision 0026](../decisions/0026-closures.md)); ~~closures over strings, arrays and function values~~: done ([decision 0027](../decisions/0027-closures-over-the-heap.md)).
- ~~Options and moves as JavaScript writes them~~: done, a move at the call, an option narrowed by a test that leaves, a fallback evaluated only when needed ([decision 0028](../decisions/0028-options-and-moves.md)). ~~Sharing by a count~~: done, `Rc<T>` read only and copied on write ([decision 0032](../decisions/0032-shared-values.md)).
- ~~Parallel loops that can draw a frame~~: done, pure calls and parts in a turn ([decision 0031](../decisions/0031-useful-parallel-loops.md)): the pond of decision 0029 on four threads at 0.424 of the TypeScript's time.

```peras planned
fn parse_port(text: String): Result<u16, ParseError> {
  const n = text.parse::<u32>()?;
  if (n > 65535) {
    return Err(ParseError.OutOfRange);
  }
  return Ok(n.toU16());
}
```

## Phase 3: a standard library

The everyday tools, with the same rules: explicit types, no hidden allocation, errors as values. Done: the production allocator, TLSF, came first ([decision 0002](../decisions/0002-tlsf-allocator.md)), then pieces of text as views into the text they come from ([decision 0004](../decisions/0004-strings-without-allocation.md)); chains of methods as one loop came last ([decision 0094](../decisions/0094-chains-walks-and-pairs.md)). The [methods](methods.md) page lists it all.

| Area        | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| text        | ~~`slice`, `split`, `indexOf`, `includes`, `startsWith`, `replace`, `trim`, case conversion, `join`, `toString` on integers and booleans, `parseI32`, `parseI64`, template strings, floats as text~~ (done)                                                                                                                                                                                                                                                                                                                                       |
| arrays      | ~~`map`, `filter`, `reduce`, `find`, `findIndex`, `some`, `every`~~ (done, with arrow functions), ~~`sort`, `slice`, `concat`, `join`, `reverse`, `includes`, `indexOf`~~ (done), ~~the index given to an arrow, arrays filled at once~~ (done, [decision 0088](../decisions/0088-ranges-filled-arrays-and-the-index.md), where the range was measured and not kept), ~~iterators~~ (done, [decision 0094](../decisions/0094-chains-walks-and-pairs.md): chains as one loop, the keys, values and pairs of a map walked, `forEach`; no generator) |
| collections | ~~`Map<K, V>`, `Set<T>`~~ (done, [decision 0005](../decisions/0005-maps-and-sets.md); keys of structures and floats later), ~~a queue~~ (done, `shift` and `unshift` on an array in place of a `Deque<T>`, [decision 0089](../decisions/0089-a-queue.md))                                                                                                                                                                                                                                                                                         |
| numbers     | ~~`min`, `max`, `clamp`, `pow`, `exp`, `log`, `atan2`, `hypot`~~ (done), ~~constants, seeded random numbers~~ (done, [decision 0085](../decisions/0085-constants-and-seeded-random.md))                                                                                                                                                                                                                                                                                                                                                           |
| time        | ~~durations and instants~~ (done, [decision 0039](../decisions/0039-durations-and-instants.md)), ~~dates and time zones~~ (done as the package `dates-peras`, [decision 0090](../decisions/0090-dates-and-time-zones.md))                                                                                                                                                                                                                                                                                                                         |
| data        | ~~JSON~~ (done in managed modules, [decision 0038](../decisions/0038-json.md), and in owned modules, [decision 0067](../decisions/0067-json-in-owned-modules.md)), ~~text encoding, bytes~~ (done, [decision 0086](../decisions/0086-text-and-its-bytes.md))                                                                                                                                                                                                                                                                                      |

```peras build
export fn words(text: String): i32 {
  return text.split(" ").filter((w) => w.length > 0).length;
}
```

## Phase 4: managed mode, for the rest of the application

`.apeiron` modules compiled to JavaScript, for everything that talks to the browser ([spec](../spec.md#managed-mode-apeiron), [decision 0008](../decisions/0008-managed-mode.md)). Done: the language compiles to JavaScript, with the meaning numbers have in owned modules ([managed modules](../guide/managed.md)).

- ~~`.apeiron` modules compiled to JavaScript, through the CLI and the Vite plugin~~: done, with `number` for `f64`.
- ~~`async` and `await`~~: done.
- ~~Calls from managed to owned modules, with conversions checked at the boundary~~: done for numbers, strings, structures and enumerations, and arrays, options, results, maps and sets of them ([decision 0021](../decisions/0021-phases-4-and-5.md)).
- ~~The DOM, events, `fetch`, timers, storage, with typed APIs~~: done for a subset, the [browser reference](browser.md) ([decision 0009](../decisions/0009-browser-and-resources.md)); WebSockets, Web Workers, forms and `requestAnimationFrame` next.
- ~~Rules that prevent the classic leaks: a listener or a timer is a resource, released with its owner, and a leak detector reports the ones that are not~~: done.
- ~~Arrow functions with statements that capture what they use, and functions as values~~: done ([guide](../guide/managed.md#arrow-functions)); the case study keeps its state in the table it mounts, shown twice in one page.
- ~~Replacing a resource releases the previous one~~: done, with a `Slot` of a group for an arrow function that replaces one ([browser reference](browser.md)); the case study searches after a delay.
- ~~`sortBy(key)`~~: done, `sortBy` and `sortByDescending` in both modes ([methods](methods.md#sorting-by-a-key)), 3 to 7 times TypeScript's speed by a number.
- ~~`toFixed`~~: done, in both modes, JavaScript's text by construction ([methods](methods.md#as-text)); the cost on the machine is measured with every step from now on ([decision 0012](../decisions/0012-cost-on-the-machine.md)).
- ~~Integer overflow stopped in debug~~: done, in both modes, a counted loop's counter left unchecked; production wraps, at no cost ([types](types.md)).
- Next, in the order [decision 0011](../decisions/0011-what-to-build-next.md) measured: ~~structures across `.apeiron` and `.peras`~~ (done); elements owned by a group.

```apeiron planned
import { inside } from "./mandel.peras";

export async fn render(canvas: HTMLCanvasElement): Promise<void> {
  const response = await fetch("/settings.json");
  const settings = Settings.fromJson(await response.text())?;
  draw(canvas, settings, inside);
}
```

## Phase 5: modules and packages

- ~~`import` and `export` between Peras modules~~: done for functions, structures and enumerations, every file of a build compiled into one WebAssembly module, cycles refused ([decision 0022](../decisions/0022-owned-modules.md), [modules](../guide/modules.md)); a type's methods cross with it, and a generic structure or enumeration without constraints, for any type argument, one of the importing file included ([decision 0059](../decisions/0059-generics-and-methods-across-files.md)); managed modules import each other too, each file its own ES module ([decision 0080](../decisions/0080-managed-modules-that-import-each-other.md)); generic functions and generics with a constraint next.
- ~~Typed use of JavaScript libraries~~: done with `extern` blocks, each value from JavaScript checked against the types declared ([decision 0010](../decisions/0010-calling-javascript.md)); `extern` blocks proposed from `.d.ts` declarations next.
- ~~Packages: a manifest, versions, a registry~~: done with npm as the registry, a package's `package.json` naming its Peras files under `"peras"`, `pnpm add geometry` then `import { … } from "geometry"`, found in a `node_modules` above the file ([decision 0073](../decisions/0073-packages.md), [modules](../guide/modules.md#packages)).

## Phase 6: graphics and performance

What the spec calls rasterization ([spec](../spec.md#rasterization)).

- ~~`Framebuffer<Rgba8>` and pixel types, shared with the canvas without copying~~: done, measured ([decision 0047](../decisions/0047-framebuffer.md)), f3 kept. A float's `roundEven()` rounds a half to the even in one instruction, as a `Uint8ClampedArray` stores a number; the framebuffer is a package of the workspace, `packages/framebuffer-peras`, written with methods, its drawing methods `@frame` (decision 0081); a frame drawn into an array kept in the module's memory is shown through a view, no pixel copied. The particle scene from 3.08 to 2.14 times TypeScript's time, a full frame from 3.57 to 1.80.
- ~~SIMD types and operations~~: done, `f32x4`, `i32x4` and `f64x2` written by hand, in both modes ([decision 0078](../decisions/0078-vectors-written-by-hand.md), [guide](../guide/vectors.md)); `u8x16` and a lane chosen at run time next.
- ~~The `@frame` rule~~: done, a function marked `@frame` may not allocate, itself or through what it calls, and the compiler proves it on the IR ([decision 0081](../decisions/0081-the-frame-rule.md), [guide](../guide/frame.md)); its loader takes a `PerasArray` only.
- ~~The `Pool<T>` allocator~~: measured and not kept ([decision 0044](../decisions/0044-pools.md)): a pool whose handles carry a generation catches every stale read, and costs 25 to 41 % of time and 12 to 21 % of memory over indices by hand even when the compiler checks it once per walk; most of that cost is the layout of its handles, which a later decision on the layout of arrays of structures could take up. Arenas were measured and not kept ([decision 0043](../decisions/0043-arenas.md)): a written arena gains 6 to 7 % on a frame's temporaries, and costs more memory than the rules allow; they may come back with `@frame`, as an arena whose size is a declared budget.
- ~~Memory streamed by proximity~~: measured, the game's rule kept ([decision 0083](../decisions/0083-memory-streamed-by-proximity.md)), on the typed channel that landed for it ([decision 0082](../decisions/0082-arrays-a-module-keeps.md): an owned module keeps its arrays, a managed one passes it numbers). On a store of 200 squares of the game's city, a proximity score missed 0.44 of the game's rule on a scripted flight and 3.05 times it on random walks; LRU up to seventeen times; every option without a frame missed and with a flat memory.
- ~~WebGPU bindings~~: measured, nothing added ([decision 0084](../decisions/0084-a-bridge-to-webgpu.md), [guide](../guide/webgpu.md)): a module's array already goes to the GPU with one copy and no conversion, by `queue.writeBuffer(buffer, 0, xs.view())`; a view kept saves about 120 bytes of garbage a frame and no time shown, and a method of the loader costs 219 bytes in every module that uses the heap.

## Phase 7: tooling

- An editor extension: done, `packages/vscode-peras`, an open VS Code extension asking `perasc serve` ([decision 0061](../decisions/0061-an-open-editor-extension.md)): highlighting, errors as you type and their explanation, completion, hover, go to definition, references, renaming within a file, formatting, the module's size and SIMD on save, the project's commands ([editors](../guide/editors.md)); renaming across files and a field next (F313).
- A formatter, so that every Peras file looks the same: done, `perasc fmt` at a width of 100 ([decision 0041](../decisions/0041-formatter.md)).
- A test runner: tests written in Peras, run by Vitest: done, `test` blocks and `expect(a).toBe(b)` ([decision 0040](../decisions/0040-tests.md)).
- `create-peras`, to start a project in one command: done, `node packages/create-peras/index.mjs <folder>` (`pnpm create peras` once it is published), a project of Vite, Peras and Vitest that builds, tests and passes its audit ([decision 0071](../decisions/0071-create-peras.md)); `--from` links the packages and `perasc` of this repository until they are published.
- A playground in this documentation: done, the page [Try Peras](../try.md): `perasc` itself, built for WASI, runs in a worker of the page and gives the module of `perasc build` byte for byte, its diagnostics as you type ([decision 0072](../decisions/0072-playground.md)); owned modules only, managed modules next.

Out of this list, by the owner's choice on 2026-12-11, since nothing of it is built in this repository: the tools that study an application stay proprietary ([decision 0060](../decisions/0060-a-permissive-licence.md)): a memory leak analyzer, built on what Peras publishes. The leak checks of the debug allocator stay in the language.

## Phase 8: stability

What a first publication would freeze, settled before it ([decision 0096](../decisions/0096-what-a-version-may-change.md)):

- What a version may change, and how it says so: done, [decision 0096](../decisions/0096-what-a-version-may-change.md).
- The words JavaScript reserves, kept from naming a variable, a function or a type: done, twenty-nine of them, `yield`, `switch`, `new` ([keywords](keywords.md#reserved-with-javascript)).
- `toUpperCase`, `toLowerCase` and `trim` on every character, not on ASCII alone.
- A result without effect that nobody reads, `xs.concat(ys);`, refused.
- The functions of `Math` that were missing: done, sixteen of them, `log2`, `cbrt`, `trunc`, the inverse functions, with JavaScript's results in both modes ([methods](methods.md#floats)); no advice gives another number (F393 to F395).
- `a ? b : c` and `a ?? b`.
- What differs from TypeScript, on one page: a text's length, what a value read from another shares.

## Before using Peras in production

An outside review of the project, in November 2026, advised against using it in production yet. Its facts that hold, checked in this repository, are kept here; each is work for the phases above, not a verdict on where the language is going. The published research on adopting a new language, which bears on several of them, is in [the research behind Peras](../research.md#adoption-and-its-risks).

- **Version 0.7.0, no stability promise yet**: its middle number is the count of this page's phases that are done ([decision 0063](../decisions/0063-versions.md)), and only that number may break a program; a change that breaks one is announced in the changelog. What may change between two such versions is [decision 0096](../decisions/0096-what-a-version-may-change.md), in force from 0.8.0.
- **Half of the design was missing**: `.apeiron` modules compile to JavaScript and call owned modules ([managed modules](../guide/managed.md)), with a typed part of the browser ([browser reference](browser.md), [decision 0009](../decisions/0009-browser-and-resources.md)); the standard library is built into the compiler, and `std/` holds only its README.
- **One maintainer**: the project depends on one person, helped by an AI assistant; it has no community yet.
- **No libraries of its own**: the plan is to use those of npm, not to rewrite them; a managed module calls them through `extern` blocks, each declared by hand ([decision 0010](../decisions/0010-calling-javascript.md)).
- **No code on the GPU yet**: a module runs in Web Workers as it is, one instance each, measured 2.6 to 2.9 times faster on 4 cores where the work outweighs copying the data and slower where it does not ([Web Workers](../../../bench/README.md#web-workers)); a `parallel for` runs on every core over shared memory, with `--threads on` ([decision 0007](../decisions/0007-threads-over-shared-memory.md), [decision 0031](../decisions/0031-useful-parallel-loops.md)); the page sends a module's arrays to WebGPU itself ([guide](../guide/webgpu.md)), and Peras compiles no shader.
- **Ownership is learned**: diagnostics explain every refusal, with the value's history and the fix, but there is no community knowledge to lean on yet.
- **Compared with Rust and AssemblyScript as usually written, not yet with their experts**: Peras runs at the speed of idiomatic Rust, ahead where its compiler does more (SIMD loops with branches, radix sort, text crossing), and 2.3 to 7.6 times faster than AssemblyScript where it allocates or loops ([against Rust and AssemblyScript](../../../bench/README.md#against-rust-and-assemblyscript)).
- **A licence was missing**: settled by [decision 0006](../decisions/0006-licensing.md).

Today, Peras fits where its risk stays small: a few functions of computation, compiled to WebAssembly and called from a TypeScript application through the Vite plugin.

## Why this order

1. **Data first**: almost every program needs arrays and text, and the memory foundations for them are ready.
2. **Types next**: enumerations, `match`, `Result` and generics change how every later API is written; the standard library is designed on top of them, not before.
3. **The standard library** then gives each type the methods that make it useful.
4. **Managed mode** opens the browser: the DOM and `async` make Peras an application language, not only a computation language.
5. **Modules, graphics and tooling** follow, the editor support starting as soon as the type system is stable.

What already works is on the [status page](status.md).
