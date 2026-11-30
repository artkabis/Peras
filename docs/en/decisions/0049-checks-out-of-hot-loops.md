# 0049: Checks out of hot loops

_French translation: [../../fr/decisions/0049-checks-out-of-hot-loops.md](../../fr/decisions/0049-checks-out-of-hot-loops.md)._

_Status: protocol registered on 2026-11-30, before any prototype, as the rule of the project asks, after finding F229 measured its floor. Asked by the owner on 2026-11-30, after F229: P2's gap to Rust on one thread is its checks and its calls, the checks first. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

What the compiler does today, read before writing this (finding M020):

- **`crates/perasc-ir/src/bounds.rs` removes the checks a counted loop proves.** A loop `for (let i = start; i < bound; i++)` whose step is `i = i + 1`, whose bound does not change and whose body is _quiet_ proves `0 <= i < bound`; a check of `i` against a buffer's length goes when that length is at least `bound`, known or guarded once before the loop, the loop then versioned: the loop without checks when the guard holds, the loop as written otherwise, so that a program traps where it trapped, after the same effects.
- **A quiet body calls no function** (`quiet_expr`: `Call`, `CallIndirect`, `CallMany` are not quiet), since a callee could change a length through an `inout` parameter. P2's pixel loop calls `rgba` and `word` and keeps every check (F229).
- **Only the loop's own index is read as bounded** (`checks_of`): a check of `(v & 255) * 3 + k` against the palette's length, or of `y * width + x` against the frame's, stays.
- **Decision 0031 already proves which functions change nothing** (`pure_functions` in `crates/perasc-ir/src/lower/parallel.rs`): with every function they call, they make, move and release no buffer, write no element, read and write no module variable, and call no function value.
- **Reading each buffer's length and address into locals before a loop was measured and was slower** (the module's documentation: 23 ms against 21 on the particles kernel): V8 keeps those loads out of the loop itself. It is not an option here.
- **The floor, F229, by Rust with Peras's costs added**: the checks cost Rust 1.199 of its time alone and 1.118 on top of the calls; Peras with its checks removed and its calls kept would take about 0.89 of its time on P2, and about 0.79 with its calls inlined too, Rust's own.

## The options

- **b0, nothing.** The reference.
- **b1, pure calls in a quiet body**: a call to a function that `pure_functions` proves changes nothing, with arguments that are quiet, keeps a body quiet.
- **b2, bounded indices**: beside the loop's index, a check of an index of the form `(e & m) * k + c`, with `m`, `k` and `c` constants of zero or more and no overflow possible, is needless when the buffer is at least `m * k + c + 1` long; and of the form `base + i`, with `base` a local the loop does not assign, when `base >= 0` and the buffer is at least `base + bound` long. Each guarded once before the loop, as today.
- **b3, both**, measured apart and together (finding M043).

## The programs

- **P2**, decision 0047's full frame with f3, `bench/frame/plasma-f3.peras`, and **A3** with f3, `bench/frame/particles-f3.peras`, against TypeScript.
- **The garden** (decision 0013) and **the kernels in Chromium** (`bench/browser`), where checks are already removed: nothing may be slower.
- **Every module of the repository**, by `scripts/check-regression.mjs`.

## What is measured, registered now

1. **Correctness**: the differential test (`crates/perasc-driver/tests/differential.rs`), its generator extended with counted loops that call small pure functions and index buffers by a mask times a constant and by an invariant base plus the index, some of them out of bounds, passed with `PERAS_DIFFERENTIAL_SEEDS=2000`, and failed with each option broken on purpose (finding M015); every result of P2, A3 and the garden the same as the reference's; a program that traps traps at the same element, after the same effects.
2. **Speed**: each option against b0 in one process, the order alternating round by round, 21 rounds, with an A/A control, b0 against itself (finding M042); P2, A3 and the garden in Node, the kernels in Chromium.
3. **CPU load**: the time a core is kept busy over P2's frames, as decision 0012 measures it.
4. **Memory and bytes**: each module's size, raw and gzipped, under each option, by `check-regression`; memory at its peak for P2, A3 and the garden.
5. **The compiler**: its time (median ratio at most 1.05) and its size.
6. **Ease**: none of these options changes what a user writes; said, not measured.

## The criteria, registered now

An option is kept when: every result is the same, and every trap; it passes the differential test and fails it when broken; P2 or A3 takes at most 0.95 of b0's time, the A/A control's median within 0.95 to 1.05; the garden and every kernel take at most 1.05 of b0's time; no module is larger, but those whose time it measures faster, each named with its figures (finding M038); the compiler is no slower than 1.05. Of the options kept, the one that does least; b3 over b1 or b2 only if it takes at most 0.95 of the better one's time on P2.

## What this cannot show, said now

The guard of a versioned loop costs a branch before it and doubles its code; a program with many short loops may lose by it, which the modules of the repository are there to find, not to prove it cannot happen. The calls stay: this decision measures the checks alone, and F229's 0.79 needs the calls inlined too, a decision of its own. V8 compiles P2's TypeScript faster than Rust compiles it to WebAssembly (F228): this decision can bring Peras near Rust, not past TypeScript on one thread.

## Record

_To come: the prototypes, the measures, the proposal._
