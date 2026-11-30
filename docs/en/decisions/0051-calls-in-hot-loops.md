# 0051: Calls in hot loops

_French translation: [../../fr/decisions/0051-calls-in-hot-loops.md](../../fr/decisions/0051-calls-in-hot-loops.md)._

_Status: protocol registered on 2026-11-30, before any prototype, as the rule of the project asks, its floor already measured by removal from Peras (findings M041, M046); prototypes built on 2026-11-30, two options added before any measure. Asked by the owner on 2026-11-30: the calls of finding F229, after decision 0049 measured the checks. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

What the compiler does today, read before writing this (finding M020):

- **P2's pixel loop calls six functions a pixel** (`bench/frame/plasma-f3.peras`, its IR at `5e820b7`): `rgba`, which calls `channel` four times, and `setPixel`, which calls `word`. Each is one `return` of an expression: `channel` a clamp and a rounding, `rgba` a structure of four channels, `word` four shifts and ors, `setPixel` one element written.
- **No pass of the optimizer runs on the function that holds the loop**: `optimize` (`crates/perasc-ir/src/opt.rs`) skips every function that uses the heap or calls one giving several results, and `Plasma_draw` does both; `rgba` gives four results and `setPixel` writes into a lent buffer.
- **Decision 0036's i1 inlined small functions** whose body is one `return e` without loop, call to itself or value of the heap, in the functions the optimizer runs on; it made 19 modules larger and the garden 5 % slower, and i0 was kept. It could not reach P2: its callees give several results or write a lent buffer, and its caller is one the optimizer skips.
- **The floor, by removal from Peras** (finding F229): P2 with the pixel written in the loop by hand, no call, **0.927** of its time, 21 rounds of 120 frames in one process, every version giving TypeScript's pixels.

## The options

- **c0, nothing.** The reference.
- **c1, calls in a loop to small leaf functions inlined**: a call inside a loop, in any function of the module, the heap's included, to a function of the module whose body is straight-line code (no loop, no call to itself), at most 40 nodes once its own such calls are inlined, that makes and releases no buffer, may read or write the buffers it is lent, and gives any number of results, is replaced by that body: each argument evaluated once, in order, into a local of its own; each result into the call's targets. A call outside every loop stays.
- **c2, the same at every call**, inside a loop or not: i1's reach widened to several results and lent buffers.
- **Not built, said now: leaving it to the engine.** V8 may inline WebAssembly calls itself; what it does today is c0, which is measured.

## The programs

- **P2**, decision 0047's full frame with f3, `bench/frame/plasma-f3.peras`, and **A3** with f3, `bench/frame/particles-f3.peras`, against TypeScript.
- **The ledger** of decision 0046, `bench/next/ledger.peras`, 1.59 times TypeScript's time.
- **The garden** (decision 0013), which i1 made slower, and **the kernels in Chromium** (`bench/browser`): nothing may be slower.
- **Every module of the repository**, by `scripts/check-regression.mjs`.

## What is measured, registered now

1. **Correctness**: the differential test, its generator extended with calls in loops and out of them to small functions that give several results, read and write a lent buffer, call each other, and take arguments with effects whose order counts, some of them trapping; passed with `PERAS_DIFFERENTIAL_SEEDS=2000`, and failed with each option broken on purpose (finding M015); every result of P2, A3, the ledger and the garden the same as c0's.
2. **Speed**: each option against c0 in one process, the order alternating round by round, 21 rounds, with an A/A control, c0 against itself (finding M042); P2, A3, the ledger and the garden in Node, the kernels in Chromium.
3. **CPU load**: the time a core is kept busy over P2's frames.
4. **Memory and bytes**: each module's size, raw and gzipped, under each option, by `check-regression`; memory at its peak for P2, A3 and the garden.
5. **The compiler**: its time (median ratio at most 1.05) and its size.
6. **Ease**: neither option changes what a user writes; said, not measured.

## The criteria, registered now

An option is kept when: every result is the same, and every trap; it passes the differential test and fails it when broken; P2 or A3 takes at most 0.95 of c0's time, the A/A control's median within 0.95 to 1.05; the ledger, the garden and every kernel take at most 1.05 of c0's time; no module is larger, but those whose time it measures faster, each named with its figures (finding M038); the compiler is no slower than 1.05. Of the options kept, c1 over c2 unless c2 takes at most 0.95 of c1's time on P2, since c1 grows less code.

## What this cannot show, said now

The floor, 0.927, leaves a margin of 0.023 under the criterion: an option that inlines every call of P2's loop and reaches the floor passes, one that keeps a call may not. A body copied into a loop grows the function the engine compiles, which may change what the engine inlines or how it allocates registers; the garden is there to find it, as it found it under i1, not to prove it cannot happen.

## Record

### Departures from the protocol, before any measure (2026-11-30)

- **"40 nodes" is now defined, and two options added, c1u and c2u.** The protocol did not say what a node is: it is what [`crate::inline::size`](../../../crates/perasc-ir/src/inline.rs) counts, each statement and each expression one, the count the compiler already bounds recursion unrolling with. Read with it on P2 before any measure (finding M003): `channel` is 36 nodes, `word` 14, `setPixel` with `word` inlined 35, `byteAt` 22, and `rgba` with its four `channel` inlined 149. So under c1 `rgba` is no leaf, and P2's pixel loop keeps its call to `rgba` and the four calls to `channel` in it: five of its six calls stay, where the protocol said that one that keeps a call may not pass. Under c2, `rgba` is no leaf either, but its own calls to `channel` are inlined in its body: one call a pixel stays. **c1u** and **c2u** are c1 and c2 without the bound, every call of P2's loop inlined. The criteria are unchanged; the rule that chooses between options kept reads: the one that grows least code, c1 before c2 and a bound before none, unless another takes at most 0.95 of its time on P2.
- **An argument that cannot change takes its parameter's place.** "Each argument evaluated once, in order, into a local of its own": a constant, or a local that is no target of the call, takes the place of a parameter the leaf never assigns, and a lent buffer the place of its parameter, since only a parameter may be `borrowed` (the verifier's rule); evaluated later, they give the same value and do nothing. Every other argument goes into a local of its own.
- **A call inside an expression is inlined only where it is safe to compute it first**: when everything the statement evaluates before it is simple (no call, no division, no read of memory or of a module variable) and the call is always evaluated, not on the right of `&&` or `||`, nor in the condition of a loop. Otherwise it stays a call, as under decision 0036's i1.
- **Traps are checked by the optimizer's tests, not by the differential test**, as decision 0049 found: its oracle, the interpreter, fails on a program that traps. Its generator gains small functions that can trap (a division, an index) with arguments that do not; every trap, by an index and by a division, is checked by `leaves_inlined_keep_every_result_and_every_trap` in `crates/perasc-ir/src/opt_tests.rs`, which compares every result and every trap of the program as written and optimized.
- **The inlining runs first in `optimize`**, and the passes after it see the copies: a loop whose calls are all gone may now be quiet for decision 0049's `bounds`, which then removes the check of the loop's own index. That is what the compiler does with the option, not a second change: decision 0049 measured what those checks cost P2, 0.985 of its time with more of them removed.

### The prototypes (2026-11-30)

Behind `PERAS_PROTO_INLINE` (`perasc_check::proto_inline`), c0 by default, in [`crates/perasc-ir/src/leaves.rs`](../../../crates/perasc-ir/src/leaves.rs). A leaf is a function whose locals and results are numbers or booleans, its buffers lent parameters, whose body has no loop, release, function value or buffer made, writes a lent buffer only by `buf.set` with its checks, and has no call left once its own calls to leaves are inlined; a function that calls itself, or one that calls it, is none. A copy sets each argument that is not put in its parameter's place into a local of its own, in order, sets to zero a local the leaf may read before it writes it (none in the repository: lowering assigns a variable where it is declared), turns each `return` into the call's targets and, but for the last statement, a `leave` of a block around the copy.

On P2's `Plasma.draw`, c1 inlines `setPixel` and `word` and leaves the call to `rgba`; c2 does the same and inlines the four `channel` into `rgba`; c1u and c2u leave the pixel loop with no call. On A3 (`particles-f3`), 16 calls in the module under c0, 10 under c1, 7 under c2, 9 under c1u.

Correctness:

- **The differential test**, its generator extended (`duo`, which returns early and divides; `spread`, which reads and writes a lent buffer and gives two results; `twin`, which calls `duo` and `inc`; `flip`, a structure given back; `once`, which calls them out of any loop; and two statements that call them in loops, with arguments that call `bumped`, whose order counts): passed with `PERAS_DIFFERENTIAL_SEEDS=2000` under c0, c1, c2, c1u and c2u.
- **Mutations** (finding M015), each under c1, c2 and c1u: every argument put in its parameter's place fails the differential test; a `return` that does not leave the copy fails it; a call computed before its statement when what comes before is not simple fails it. Two passed it (finding M027): the reset of a local read before written, and a target taking a parameter's place. No program reaches either: lowering assigns a variable where it is declared, and writes the results of a call into temporaries before it copies them to the variables. Two tests now build such IR by hand from a compiled program, and fail under each mutation: `a_leaf_copied_in_a_loop_reads_its_variables_as_zero_again`, which takes a leaf's first assignment out, and `a_leaf_whose_targets_are_its_arguments_reads_them_before_it_writes_them`, which merges `t1, t2 = flip(a, b); a = t1; b = t2` into `a, b = flip(a, b)`.
- **The whole suite** passes under c0; the suites of `perasc-ir` and `perasc-driver` under each option, but for `values_that_could_change_stay_in_their_loop`, which checks c0's shape: a call to `g(n)`, which gives `n`, stays in its loop; each option inlines it, as it should.

_To come: the measures, the proposal._
