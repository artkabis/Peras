# 0051: Calls in hot loops

_French translation: [../../fr/decisions/0051-calls-in-hot-loops.md](../../fr/decisions/0051-calls-in-hot-loops.md)._

_Status: protocol registered on 2026-11-30, before any prototype, as the rule of the project asks, its floor already measured by removal from Peras (findings M041, M046). Asked by the owner on 2026-11-30: the calls of finding F229, after decision 0049 measured the checks. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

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

_To come: the prototypes, the measures, the proposal._
