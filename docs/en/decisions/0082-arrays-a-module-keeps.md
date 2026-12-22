# 0082: Arrays a module keeps

_French translation: [../../fr/decisions/0082-arrays-a-module-keeps.md](../../fr/decisions/0082-arrays-a-module-keeps.md)._

_Status: **c2 landed on 2026-12-22**, by the owner's word ("Atterrir c2"), after meeting K1, K3 and K4, K2's budget (11,016 bytes of 8,192) and K5 as written (42 lines against 37) missed and said; c1 and c3 not built. Protocol registered on 2026-12-22, before any prototype or measure, as the rule of the project asks; the compiler's budget estimated the same day by a skeleton of c2, built and set aside (+2,248 bytes). It is the typed channel between the two modes that idea I063's streamed memory needs, chosen first by the owner on 2026-12-22 ("Canal typé dans 0082"), and the skeleton to build left to the one that makes the most sense ("Le squelette qui aura le plus de sens"); it answers finding F369. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

What Peras does today, read before writing this (findings M019, M064):

- **A managed module cannot hand an owned one an array without a copy** (finding F369). It passes a JavaScript array; the loader of an ordinary owned function copies it into the module's memory and back at every call, and the loader of a `@frame` function ([decision 0081](0081-the-frame-rule.md)) refuses it, so a `@frame` function that takes an array cannot be called from a managed module at all: it builds, and throws at every call.
- **An owned module cannot keep an array between calls**: a module variable may hold numbers and booleans (decision 0023), and `let pool: Array<f32> = [];` at the top of a `.peras` file is refused with E0900, "module variables holding a string, an array, a map or a set", though the checker accepts it (`lower.rs`, `module_variable`). Only JavaScript can keep an owned module's array, as a `PerasArray` made by `__perasHeap.array`, which is how the game keeps its kernels' arrays.
- **What the streamed memory of I063 needs**: a policy in a managed module that tells a store in an owned module which chunks to draw into which slot, each frame, the store's slots made once; with today's language, the policy cannot hold the slots, and the store cannot keep them.
- **A user without this decision** writes the store's slots as a `PerasArray` made in JavaScript and passed through every call, or lets the managed module pass its own array and pay the copy (M053's baseline).

## The options

- **c0, today**: the managed module makes the slots as its own `Array<f32>` and passes it to an owned function that is not `@frame` at every call; the loader copies it in and back.
- **c2, the owned module keeps it**: a module variable of an owned module may hold an array of numbers, made when the module is instantiated, by WebAssembly's start function, before any call; its functions read it, write it, grow it and lend it as a local array, and a `@frame` function may use it without allocating. A managed module then passes numbers only. A module variable's array is never moved out nor replaced: `return pool` and `pool = other` are refused with what to write (`copy()`, `clear` and `push`).
- **F369's case** under c2: a managed module's call to an owned `@frame` function with an array parameter is refused when it builds, the fix to keep the array in the owned module, rather than failing at every call.

**Not built**:

- **c1, the managed module keeps an array of the owned module's memory**, the way the owner chose first, every way of building it breaks a rule of the project. Either every owned module whose exported function gives an array grows a second path in its loader, one that does not copy, so modules that do not use it grow (the owner's rule of 2026-11-17; check-regression fails), or the build of an owned module must know which managed modules import it and how, which a build of each file alone, as Vite's plugin makes it, does not have.
- **c3, the array made at the first call**, a test at the entry of each exported function: built first by the skeleton, and refused by `@frame` itself (E0252 on the store's `draw`, whose entry may make the array). The start function makes it before any call, so no function of the module makes it.

## The estimate, before any prototype (findings M069, M078)

A skeleton of c2 was built on 2026-12-22 at `3fb17b3` and set aside (`git diff` of 153 lines): an array of numbers in a module variable, made by a start function the lowering adds, the module's start section, and the verifier's two rules. The store of the programs below builds with it, its `draw` proved `@frame`, and a managed module calls it with numbers. **It adds 2,248 bytes** to `perasc` (5,368,184 → 5,370,432).

**Budget, registered now**: **c2, 8 KiB** over `3fb17b3`: the skeleton, arrays of structures (one buffer by field), an initial value other than `[]`, the refusals with their messages in both languages and their pages, F369's refusal at build. Over its budget, the prototype stops and is measured piece by piece (finding M013).

## The programs

- **P1, the probe**: module variables holding `Array<f32>`, `Array<i32>`, `Array<u8>` and an array of a structure, made by `[]` and by a literal; read by index, written, grown by `push`, shrunk by `pop`, walked by `for … of`, their `length`, lent `inout` to a function of the module; a `@frame` function that writes one; and the refusals, `return pool`, `pool = other`, F369's call.
- **P2, the store**: 200 slots of one square of the game's city each (160 buildings of 9 floats, 1,440 floats a slot), drawn by the game's `city` kernel; a managed policy calls it six times a frame, 7,200 frames, the squares of a scripted flight, nearest first, as the game draws them. c0 with the slots in the managed module, copied at each call; c2 with the slots kept by the store.

## What is measured, registered now

- **Correctness**: P1's cases give the values written beside them, in a test, in WebAssembly and by the IR's interpreter; each refusal gives its code; P2 draws the same bytes under c0 and c2.
- **No cost**: every module of the benchmarks and examples built by `check-regression` against `3fb17b3`, identical; the compiler's time, median ratio; its size.
- **Speed and processor**: P2's time a frame, c2 against c0, in one process, the order alternated, five rounds, the A/A of c0 against itself.
- **Memory**: P2's module memory every 600 frames, and the JavaScript heap at the start and the end, under each option.
- **Ease**: the store and its policy written under each option: lines, notions, errors met.

## The criteria, registered now

- **K1, correctness**: every case of P1 as written; every refusal with its code at the line that gives it; P2's bytes the same under both.
- **K2, no cost**: every module identical; the compiler no slower (median at most 1.05); within c2's budget.
- **K3, speed**: P2's frame median under c2 at most 0.5 of c0's, outside the A/A's margin.
- **K4, a flat memory**: under c2, P2's module memory the same at every reading after the first.
- **K5, ease**: c2's store and policy no longer than c0's, and with no notion c0's do not have.
- **Choice**: c2 if it meets K1 to K5; otherwise nothing lands, and F369 is closed by its refusal at build alone, measured as its own change.

## What this cannot show, said now

- Arrays of numbers and of structures of numbers only: a module variable holding a string, a map or a set stays refused (E0900); said in the decision's record, not measured.
- P2 is one store and one policy; decision 0083 measures the policies (I063) on what lands here.
- P2's times are Node's; they are run again in Chromium for line G10 of decision 0054.

## Record

### The prototype (2026-12-22)

- **c2, built** at `c1490ae`: a module variable of an owned module holds an array of numbers, or of structures of numbers, one buffer a field (`let pool: Array<f32> = [];`, `let is: Array<i32> = [1, 2, 3];`, `let ps: Array<P> = [];`), made by a start function the lowering adds and WebAssembly runs when it instantiates the module, before any call. Its functions read, write, grow and lend it `inout`, and a `@frame` function uses it without allocating (E0252 does not see the start function). Moving it out stays refused (E0209); replacing it, `pool = [1.0]`, is refused (E0900, "a new array given to a module variable, which keeps its own"), as the protocol registered: built first, keeping its buffer, it cost 4,638 bytes. A managed module importing a `@frame` function that takes an array is refused at the import (E0243, F369). The interpreter runs the start function first and does not count the arrays kept as left on the heap.
- **Found while building** (finding F370): the linker kept the runtime's start function and dropped the module's; linked, a module variable's initial array read garbage. Fixed, its test failing with the old rule.
- **The size**: **11,016 bytes**, over the budget of 8,192 (by 2,824, 34 %). Measured piece by piece (`nm`, F369): 3.1 KB making the arrays, 1.5 KB the start function, 0.8 KB the interpreter's start, 0.5 KB lending one `inout`, 0.4 KB each the verifier, the start section and the linker, about 1.8 KB F369's refusal with its messages.

### The measures (2026-12-22)

- **P1** (`crates/perasc-driver/tests/module_arrays.rs`): every case as written, beside its runtime and linked with it, in wasmi, and by the interpreter; three `@frame` calls leave the blocks alive as they were; the refusals give E0209, E0900, E0900 for a string, E0243.
- **No cost** (`check-regression cc57891`): 468 modules compared, none larger, none smaller, none changed; the compiler's time 0.981 (0.833 to 1.149), median of 11 rounds.
- **P2** (`scripts/bench-module-arrays.mjs`, `bench/module-arrays/results.json`; Node 24.22, an Intel Xeon at 2.30 GHz, 4 cores; `perasc build --allocator tlsf`, the production build, at `c1cee40`; five rounds of 7,200 frames, the order alternated, each version a fresh instance): the same 569,653 buildings drawn and the same bytes under both. A frame, **c0 33.0 to 35.5 ms, c2 0.050 to 0.051 ms**: c2 against c0 **0.0015** (0.0014 to 0.0016); the A/A of c0 against itself 1.007 (0.960 to 1.052). The store's memory, **c2 65 pages at every reading** (its 200 slots kept), c0 36 at every reading (the slots copied in and released at each call). The JavaScript heap over a flight, c0 about 3.2 MB more, c2 about 60 KB.
- **A departure, kept with its flaw** (finding M080): the first run of P2, at `7784cbe`, built the modules with `perasc build`'s default, the debug build, its integers and its memory checked, where the protocol names no build and line G3 of decision 0054 asks for the production one. It gave c0 35.8 to 37.1 ms and c2 0.133 to 0.137 ms, 0.0037, and c0's store 1,513 pages, about 95 MB, which were the debug allocator's quarantine, not the copy's. Those figures were told to the owner and written in this record, the changelog and the READMEs on 2026-12-22, and corrected the same day by the run above.
- **Ease**: the store and its policy, without blank lines and comments, **c2 42 lines** (store 23, policy 19), **c0 37** (13 and 24). c2 has a function to make its slots once (`reserve`) and two `@frame` marks; c0 passes the slots and a state array at each call. c2's notion, a module variable holding an array, is TypeScript's; c0's are not new either.

### Verdict (2026-12-22)

- **K1, correctness**: met.
- **K2, no cost**: every module identical and the compiler no slower, met; **not within c2's budget** (11,016 of 8,192), not met.
- **K3, speed**: 0.0015 of c0's time, far below 0.5 and outside the A/A's margin: met.
- **K4, a flat memory**: c2's 65 pages at every reading: met.
- **K5, ease**: c2's store and policy are 42 lines against c0's 37, so **not met as written**; without its two optional `@frame` marks, 40.
- **Choice, by the rule registered**: c2 does not meet K2 and K5, so nothing lands but F369's refusal at build, measured as its own change. Whether c2 lands despite them, its cost and its five lines against its speed and its memory, is the owner's word.

### Landing (2026-12-22)

- **c2 lands** by the owner's word ("Atterrir c2"), asked with K2's budget and K5 said as they are. No option is left in the compiler to remove: c1 and c3 were not built, c3's test at each entry was the skeleton's and left it.
- **Updated**: the guide's module variables ([basics](../guide/basics.md)), with a block the docs test compiles; `agents/today.md`, the READMEs, the changelog; F369 fixed, F370 fixed, idea I063 on to decision 0083. The compiler, 5,379,200 bytes, 11,016 over `cc57891`: the feature's price, accepted with it, kept as the open finding F371.
