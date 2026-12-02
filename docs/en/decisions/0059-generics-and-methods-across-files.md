# 0059: Generics and methods across files

_French translation: [../../fr/decisions/0059-generics-and-methods-across-files.md](../../fr/decisions/0059-generics-and-methods-across-files.md)._

_Status: step (a) landed on 2026-12-02 (record below); (b) and (c) to come. Protocol registered on 2026-12-02, before any prototype and any measure, under decision 0054's grid; asked by the owner on 2026-12-02, the first of the large works the roadmap leaves open (phase 5, "generics next"). Under the owner's rule of 2026-11-17, each step must be an improvement, never a regression; one that is not lands nothing._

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

_To come: step (b), then (c)._
