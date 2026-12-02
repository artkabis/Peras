# 0059: Generics and methods across files

_French translation: [../../fr/decisions/0059-generics-and-methods-across-files.md](../../fr/decisions/0059-generics-and-methods-across-files.md)._

_Status: steps (a) and (b), b1, landed on 2026-12-02 (record below); b2 and (c) to come. Protocol registered on 2026-12-02, before any prototype and any measure, under decision 0054's grid; asked by the owner on 2026-12-02, the first of the large works the roadmap leaves open (phase 5, "generics next"). Under the owner's rule of 2026-11-17, each step must be an improvement, never a regression; one that is not lands nothing._

## Context

What exists, read before writing this (finding M020):

- **Decision 0022** compiles every `.peras` file of a build into one WebAssembly module. A file imports the functions, structures and enumerations another exports, as signatures the other file's checker gives (`perasc_check::ImportedFn`, `ExportedTypes`), and the lowering reaches an imported function by its name in the other file's table of functions (`Lowering::register`, `Names::exported`).
- **What does not cross**, read in the code and in `agents/today.md`: the methods of an imported structure or enumeration (an `impl` in the file that declares the type; `E0215` on the call in the file that imports it, the methods being keyed by type in the checker, `Checker::methods`, and lowered through the checker's index of each function in its own file, `Lowering::method_callee`); generic structures and enumerations (`ExportedTypes::pending`, `E0244` "generic"), which must be made again for each type from their source; generic functions, which an owned module cannot export at all (`E0230`, its exports being JavaScript's), though another Peras file could take them.
- **What it costs today**: `bench/frame/framebuffer-f3.peras` is written in free functions, since a scene in another file could not call its methods (`agents/today.md`, decision 0047); and no library of generic containers can be written once and imported.

## The options

- **g0, nothing**: free functions in place of methods, a container written again in each file.
- **g1, what a type is crosses with it**, in three steps, each measured and landed on its own:
  - **(a)** importing a structure or an enumeration imports its methods, as a class brings its methods in TypeScript; nothing to write but the import;
  - **(b)** a generic structure or enumeration is imported and made again in the importing file for each type it is used with, from the source of the file that declares it, with its methods;
  - **(c)** a generic function is imported by another Peras file, made again there for each type, and still refused as an export to JavaScript (`E0230`).

A form that imports methods by name, `import { Rect, Rect.area }`, is not built: it is syntax no TypeScript user knows, and a method's file already decides which methods the type has; it is said here so that its absence is a choice.

## What is measured, registered now

For each step:

1. **The same results**: the differential test (`crates/perasc-driver/tests/differential.rs`, decision 0022's split of each program into two files) gains what the step brings, a structure with methods declared in the library file and called from the root for (a), a generic structure for (b), a generic function for (c); 2,000 seeds, the split program against the program in one file, and once with the step broken on purpose (finding M015). End-to-end, a program written in two files gives what it gives in one, in both allocators.
2. **The same module**: a program in two files and the same program in one compile to modules whose run takes the same time, an A/B in one process (finding M017), 21 rounds, three runs, the single file timed against itself (A/A); for (a), the framebuffer of decision 0047 with its methods in a library file and a scene in another, against the scene and the framebuffer in one file.
3. **The cost**: `check-regression`: every module of the benchmarks and examples identical, none using what the step brings yet; the compiler's time and size.
4. **Ease**: the same program written with g0 and with the step: lines, notions to learn, errors met while writing it, with their codes.

## The criteria, registered now

A step lands when: the split programs give the one-file results on every seed, and the step broken on purpose fails the test; the two-file module's time is within 1.10 of the one-file module's, or within its A/A noise, the interval on the right side; every existing module identical; the compiler's time at most 1.05, its growth reported. Of g0 and a step that meets these, the step, unless its program is longer or asks more notions than g0's.

## What this cannot show, said now

The programs are the project's; one engine and one machine for the A/B, which a module identical in its code by construction does not need more of. Whether users find the methods where they expect them is not measured.

## Record

- **2026-12-02, step (a) built, measured and landed.** Importing a structure or an enumeration takes in its methods: the checker exports each non-generic type's methods with their signatures (`ExportedTypes::methods`, its own and those it took in) and an import takes them in as methods of the type here, after this file's own functions, so that those keep the indices of the syntax tree, and again after the imported functions, whose signatures may bring a type in; the lowering keeps each unit's methods by type and name (`Names::methods`) and reaches an imported one through the table of the unit it came from, so that a file that only meets the type in another file's function reaches them too; a managed module takes none, its methods being compiled into the WebAssembly. Two mistakes found on the way and corrected: the methods first taken in before this file's own functions, which then had other functions' signatures (E0210 on a correct program); and a type met only through an imported function, whose methods were not taken in.
  - **Point 1**: the differential test's `Pair` has three methods, two with the same signature, declared in the library file and called from the root by a generated statement; 2,000 seeds pass, and a lowering that takes `heft` for `weight` fails at the comparison of results (a lowering that took one method for another of another signature failed earlier, at the IR verifier). End to end, `methods_cross_with_their_type`: three files, the root meeting `Rect` and `Turn` only in a middle file's functions, a method with `self`, one with `inout self`, one without, an enumeration's, give one file's results with no block left alive; `a_managed_module_takes_no_methods`: `E0215`.
  - **Point 2**: the module of a program in two files is the module of the program in one, **byte for byte**: the reduced case, 3,338 bytes, and the plasma of decision 0047 written with methods (`bench/frame/plasma-methods.peras` importing `bench/frame/framebuffer-methods.peras`), 7,022 bytes, against the same in one file. An identical module counts at 1.000 (finding M037), so the A/B registered measures nothing more and was not run; said here as a departure from the protocol.
  - **Point 3**: against `87aac8e`, the 323 modules identical, the compiler's time 1.004 (0.927 to 1.069), the compiler 39,424 bytes larger.
  - **Point 4**: the plasma is 79 lines with free functions and 79 with methods; its import names 2 names instead of 5 (`Framebuffer, Rgba8` for `Framebuffer, framebuffer, rgba, setPixel, byteAt`); no notion to learn, the methods being those of one file; no error met writing it. It gives the free-function plasma's frame, `3|479824870` over three frames.
  - **What the criteria give: step (a) lands**: every seed and case as one file, the step broken failing, the module identical, every existing module identical, the compiler's time within 1.05, and a program no longer and asking no more.

- **2026-12-02, step (b), b1, built, measured and landed.** A generic structure or enumeration whose type parameters have no constraint is imported with its methods (`ExportedTypes::templates`, its fields written with its type parameters, and `struct_origins`, so that an instance met in a signature is made again from its template): the importing file takes the template in as its own and makes its instances there; a call of one of its methods asks the declaring file for the instance (`Analysis::requests`), which the driver checks again with what its importers ask, from the root back (`perasc_driver::instances_asked`), so that it makes those instances as if it called them, and the lowering reaches each through the declaring file's table (`Names::generic_methods`). Type arguments are those both files write alike, numbers, booleans, strings and arrays, options, results, maps and sets of them; a type of the importing file as an argument is `E0244` ("argument") at each call that needs the instance; a generic with a constraint (`T: Measured`) and a managed module's import of a generic stay refused, `generic`. Found while building it and corrected: a constraint by interface was not read as one, so `Box<T: Measured>` crossed (the module test that expected its refusal failed); `E0244`'s fix first told to move the type into the generic's file, which b1 does not allow; and a managed module took a generic in, which the error tests' snapshot found.
  - **Point 1**: the differential test's library has a generic `Holder<T>` with four methods, used with `i32` and `String` from the root; 2,000 seeds pass. Broken on purpose, every asked instance given the first one made: the two files fail to compile, the IR verifier refusing a `String` where an `i32` is; a confusion between instances of one signature, `count`, gives the same result, the two instances being the same code. End to end, `generic_structures_cross_for_types_written_alike`: `Stack<i32>`, `Stack<String>` and `Stack<f64>`, one met only through a middle file's function, give one file's results with no block left alive; `a_generic_of_another_file_is_not_made_for_a_local_type`: `E0244` at each of the three calls.
  - **Point 2**: at `009f702`, [bench/generics/RESULTS.md](../../../bench/generics/RESULTS.md), `run(200000)`, 21 rounds, three runs: the module of the program in two files takes **1.013 (1.004 to 1.018)** of the one-file module's time, the one file against itself 1.004, half-widths 0.006 to 0.011; the two modules are the same size, 4,435 bytes, their functions in another order.
  - **Point 3**: against `dc9eb04`, the 327 modules identical, the compiler's time 1.024 (0.942 to 1.113), the compiler 72,152 bytes larger.
  - **Point 4**: with g0, a stack of numbers and one of strings are two structures written in each file that needs them, 18 lines of code each (`bench/generics/lib/stack.peras` without its comment and blank lines); with b1, one import. No notion to learn, the generic being the language's; the errors met writing the tests were the language's own (`E0209`, a value moved into the array needing `sink`; `E0207`, a method changing a value read in the same expression).
  - **What the criteria give: b1 lands.** A type of the importing file as an argument, `Stack<Point>`, is b2's.

_To come: b2, then step (c)._
