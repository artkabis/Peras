# 0093: Three errors no longer silent

_French translation: [../../fr/decisions/0093-errors-no-longer-silent.md](../../fr/decisions/0093-errors-no-longer-silent.md)._

_Status: landed on 2026-12-28, by its rule: a1, b1 and c2, every criterion met at the third run ([record](#record)). Protocol registered the same day, before any measure; asked by the owner ("Oui, commence par les trois bugs"). Three findings, F319, F326 and F331, each of which asked for a measure before it was closed; the second changes a line of [decision 0024](0024-integer-types.md), which asked for a decision of its own. Under the owner's rule of 2026-11-17, what lands must be an improvement, never a regression._

## Context

Three things go wrong in a module without a word:

- **A call an error stops keeps what it had made (F319).** `fail(5)` makes an array, reads past its end, and throws a `RangeError`. The page catches it and goes on; the array stays, one more at each call.
- **A number its type cannot hold is taken all the same (F326).** `id(3e9)`, where `id` takes an `i32`, reads -1294967296; `id(1.5)` reads 1; a field missing reads 0. Decision 0024 chose it, as a typed array does, and put aside the check of what JavaScript gives: "if it is wanted, it should come for every integer type at once, in its own decision".
- **A read of a released block gives what the release wrote over it (F331).** The debug allocator catches a second release, a write after a release, a write past the end, a leak; not a read. Only a fault of the compiler makes one: the release verifier is there to refuse it.

A fourth was found on the way and is fixed with them, with no option to choose from: a function or a parameter named by a word JavaScript keeps, `delete` or `new`, gave a file no engine reads (F400).

## Options

**A, a call that an error stops.**

- **a0**: today, its blocks stay.
- **a1**: the loader gives them back. A function that may leave a block is called in a `try`; when an error stops it, the loader waits for the call to end, then releases every live block but those the page holds by a `PerasArray` and those of the module's variables.
- **a2**: a module an error has stopped refuses every later call, as after a memory bug. Not built: a page that catches an error and goes on works today, and would stop working.

**B, a value its type cannot hold**, in both modes.

- **b0**: today, taken as a typed array takes it in an owned module, and as it is in a managed one.
- **b1**: refused in a debug build, its path named: "`rows[1].count` is 0.1, which `i32` cannot hold". A production build does as today. It is the rule an overflow already follows ([decision 0011](0011-what-to-build-next.md)): stopped in debug, wrapped in production.
- **b2**: refused in both builds.

A typed array is taken as it is in every option: its elements already have one width, and a page that gives pixels as a `Uint32Array` means their bits.

**C, a read of a released block**, in a debug build.

- **c0**: today.
- **c1**: every read of the module and of its runtime looks first at whether the block was released.
- **c2**: only the reads of a header do: a buffer's length, its data's address, a closure's slot. Every use of a block reads one of them first. What it misses: an element read by an address taken before the release and kept, which the code perasc writes never does, and the functions of its runtime seldom.

## Written before this protocol

a1, b1 and c2 were written first, to weigh them (M069); looks were taken with them, which decide nothing. c1, a call to the allocator before every read, took 4.84 times today's time on `nbody`. The first c2, the same call before a header's reads alone, 1.49 there, but 2.38 on the hand of the two infinities, whose page has a test of its speed, in a debug build: it failed. c2 as it is now looks at the word where it was just read, and calls only on the poison: 1.00 and 1.14. The compiler grew by 4,784 bytes for a1, 8,384 for b1, 4,200 for c2 and 2,032 for the names of F400, less 400 for two messages the production loader no longer carries.

## Budgets

For the compiler: 5 KiB for a1, 9 KiB for b1, 4.5 KiB for c2, 2.5 KiB for the names; 19 KiB for the four.

## What is measured

`scripts/bench-errors.mjs`, on this machine, each compiler named by its commit, in three runs of their own process; 21 rounds a run, the order of the versions turned at each round, eight rounds of warm-up not counted; today's version loaded twice, as an A/A; every version's results compared before any time is taken. Intervals at 95 % by [`scripts/stats.mjs`](../../../scripts/stats.mjs).

1. **Production, a1 against a0**: `tiny`, the smallest call that makes a block; `piece`, a text split and joined; `words`, of the browser's kernels; `render`, Mnemosyne's Markdown.
2. **Debug, everything against today**: seven of the browser's kernels, the eighth, `add`, timing a call alone; `render`; the hand of the two infinities; a frame of the cave and of the pond of lanterns. c1 beside c2.
3. **What b costs a call**: `id` (a number), `count` (a structure of four fields), `counts` (a thousand of them), `sum` (a list of 100,000 numbers), b1 in debug, b2 in production.

## Criteria

- **K1, right.** Each finding's case has a test that fails before and passes after, on both allocators, and in both modes for b. c is tested by a module whose release is written one statement too early.
- **K2, production not slower.** a1's time on `piece`, `words` and `render` at most 1.05 of a0's, the interval's upper end included; on `tiny`, at most 10 ns more a call.
- **K3, production no heavier where nothing is asked.** A module whose calls leave no block keeps its `.wasm` byte for byte, and its loader does not grow. Elsewhere, at most 1 KiB more of loader, 400 bytes once compressed, and 128 bytes of `.wasm`.
- **K4, a debug build one can work with.** Everything against today's debug build: at most 1.10 on the median program, at most 1.5 on the worst, the upper end of its interval included. No figure of the literature says how slow a debug build may be: these are the owner's to change, chosen so that a page that holds its rhythm in debug still does. A call given numbers, in debug: at most 1 µs more for `id` and `count`, 5 ms for the 100,000 numbers of `sum`, a third of a frame.
- **K5, the compiler.** Within the budgets; its time at most 1.05 (`check-regression`).

## Verdict rule

- a1 lands if K1, K2 and K3 hold; otherwise F319 stays open with its figures.
- b1 lands if K1 and K4 hold. b2 makes every loader that takes a number heavier: under the rule of no regression it does not land by itself, whatever it costs in time. Its figures are given to the owner, who may ask for it.
- c2 lands if K1 and K4 hold; c1 in its place if it passes K4 too, since it misses less.
- What they add to the compiler is an open finding, whatever the verdict (F231's rule).

## Departure: rounds of production too short (2026-12-28, before the second run)

The first run ([kept as it is](../../../bench/errors/first/RESULTS.md)) decided everything but one line. In production, a round of `words` was 0.35 ms: today's version differed from itself by up to 10 %, and a1's 1.085 (1.048 to 1.103) of its time was on neither side of the bound. Looked at alone, in rounds of 3.7 ms and four orders of loading, the same two modules give 0.988 to 1.009. A round of each of the four programs of production is therefore made some 5 ms long; nothing else changes, and the whole is run again, at the same commit of the compiler.

## Departure: a1 written anew (2026-12-28, after the second run)

The second run ([kept](../../../bench/errors/second/RESULTS.md)) held K2: a1 at most 1.040 of a0's time, the interval's upper end, and less than 1 ns more a call on `tiny`. **K3 did not hold.** Every module of the repository was weighed in production, and 6 of the 215 whose calls may leave a block grew by more than the 1 KiB registered, 1,607 bytes at most: they export 9 to 34 functions, and a1 wrote a `try` and a `catch` around the call of each.

The bound stays; a1 changes. The `try` is written once, in `$call`, which each export gives its function and its arguments: `export const past = (i) => $call($wasm.past, i);`. Four ways were tried on twenty functions, and this one costs no time (24.8 ns a call, the first a1 24.7, the function called with nothing around it 26.3), where a guard made once for each name costs 6 ns more and a function given to `$call` 8. The heaviest of the 215 now grows by 875 bytes, 259 compressed. The options not chosen leave the compiler with it; the whole is run a third time, the compiler that lands beside the one that held them.

## Record

_Measured on 2026-12-28 at `0cedca3` ([results](../../../bench/errors/RESULTS.md)), on one machine and one engine: line G10 of [decision 0054](0054-method-of-the-benchmarks.md)'s grid is not met, and no public claim is made of these figures._

- **K1, right: met.** Four tests that failed before: `stops.test.ts`, eight cases of a stopped call, on both allocators; `given.test.ts`, 17 calls taken and 26 refused, in both modes; `names.test.ts`, 46 names; `linked.rs`, a release written one statement too early stopped at a length, an element and a text, and numbers that hold the poison's bytes read as any other. The pages of the examples, tested in a debug build, had nothing refused.
- **K2, production not slower: met.** `piece` 1.005 (1.003 to 1.009) of its time, `words` 1.034 (1.028 to 1.037), `render` 1.011 (1.005 to 1.019); `tiny` 24 ns a call for 23.
- **K3, production no heavier where nothing is asked: met.** Of the 297 owned modules of the repository, 40 are identical; 42 that use the heap and leave nothing keep their `.wasm`, their loader 168 bytes smaller; 215 grow, by 483 to 875 bytes of loader, 195 to 259 compressed, and 97 to 101 of `.wasm`. That is what the first bug costs every program that makes a block, whether it meets an error or not. A managed module is identical in production.
- **K4, a debug build one can work with: met.** 1.056 on the median of eleven programs, 1.244 (1.231 to 1.258) on the worst, `sorted`. Given values, `id` takes 17 ns for 8, `count` 204 for 11, `sum` 4.1 ms for 1.8. c1 passes neither bound: 1.197 and 2.075 (2.053 to 2.151).
- **K5, the compiler: met.** 18,264 bytes more, within the 19 KiB, an open finding (F402); its time 1.005 (0.962 to 1.095).

**a1, b1 and c2 land, by the rule**, with the names of F400. F319, F326, F331 and F400 are closed.

**b2, for the owner to ask for.** Refused in production too, `id` takes 20 ns for 10, `count` 207 for 14, `sum` 3.7 ms for 1.6, and the loader of `calls.peras` is 892 bytes heavier, compressed.

**What changes for a program.** In a debug build alone, a page that gave 1.5 to an `i32` and lived with 1 is stopped, and told where: it says `Math.trunc(x)`, or the parameter becomes an `f64`. A production build takes what it took.

**What is left.** A module built with threads, whose runtime is not linked, looks at no read (c). A call whose second argument could not be copied kept the copy of the first, in production (F403, fixed on 2026-12-29). A shared value did not cross to JavaScript (F401, fixed by [decision 0095](0095-shared-values-seen-as-they-are.md)).

**A check left behind.** `scripts/bench-strings.mjs --check` had F319's leak in the count it expected, and failed the CI once the leak was gone. It now asks for no block left, the calls that stop included ([finding M105](../findings.md)).
