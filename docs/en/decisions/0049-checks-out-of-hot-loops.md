# 0049: Checks out of hot loops

_French translation: [../../fr/decisions/0049-checks-out-of-hot-loops.md](../../fr/decisions/0049-checks-out-of-hot-loops.md)._

_Status: protocol registered on 2026-11-30, before any prototype, as the rule of the project asks, after finding F229 measured its floor; options measured at `6e6d424`; proposal: b0 stays, no option meeting the criteria registered; the owner chose b0 on 2026-11-30, and the options left the compiler. Asked by the owner on 2026-11-30, after F229: P2's gap to Rust on one thread is its checks and its calls, the checks first. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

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

### Departures from the protocol, before any measure (2026-11-30)

- **An option added, b1l.** Reading P2's optimized IR once b1 was built showed its pixel loop calling `setPixel`, which writes an element of the frame: not a function that changes nothing, so b1 leaves the loop as it is. What the pass needs is narrower than purity: that no length changes. b1l lets a call keep a body quiet when its function, with every function it calls, grows, truncates, appends to, releases and moves no buffer, makes none, writes no module variable and calls no function value, though it may write an element (`keep_lengths` in `crates/perasc-ir/src/bounds.rs`). b3 is now b1l and b2, and **b4**, b1 and b2, is measured beside it (finding M043). The criteria are unchanged.
- **Traps are checked by the optimizer's tests, not by the differential test.** The differential test's oracle is the interpreter, which fails on a program that traps; its generator gains loops that call small functions, one writing an element, and index by a mask times a constant and by an invariant base plus the index, with guards that fail and loops run as written, never past an end. Traps at the same element after the same writes are checked by `bounded_indices_are_guarded_once_and_trap_the_same` and `a_call_that_keeps_lengths_keeps_a_body_quiet` in `crates/perasc-ir/src/opt_tests.rs`, which compare every result and every trap of the program as written and optimized, under the options that build them.

### The prototypes (2026-11-30)

Behind `PERAS_PROTO_BOUNDS` (`perasc_check::proto_bounds`), b0 by default: `quiet_calls` gives the pass the functions a quiet body may call, none under b0 and b2; `masked` finds the `i32` locals every assignment of which is `e & m`; `bounded_checks` gives, for each check of an index that is not a local, the guard that proves it, `len > largest` for an index made of a masked local times and plus constants, `base >= 0 && bound >= 0 && bound <= len && base <= len - bound` for a base plus the index, so that nothing overflows. On P2's `Plasma.draw`, b1l versions the pixel loop and b3 leaves its fast copy with no check: seven checks before, eleven after, all in the loops as written.

Correctness: the whole suite of `perasc-ir` and `perasc-driver` passes under b0, b3 and b4, and the optimizer's tests under all six; the differential test passes under b0 and b3 with 300 seeds. Mutations (finding M015): b2's guard made `len >= largest` fails `bounded_indices_are_guarded_once_and_trap_the_same`, the differential test passing, as no generated program reaches an end; a truncation taken as keeping lengths passed every test, as the test of a call that pops counted the checks, which a versioned loop keeps in its copy as written: the test now also counts the loops, and fails (finding M027).

### The measure (2026-11-30)

At `6e6d424`, a script of this session, not kept in the repository as the options leave the compiler with it: each program built for production (`--allocator tlsf`) under b0, b0 again, b1l and b3, 21 rounds in one process, the order alternating round by round, the ratio to b0 taken round by round; CPU time by `process.cpuUsage` over each version's runs; every version gives b0's result twice on one instance. Intel Xeon at 2.30 GHz, 4 cores, Node 24.22.1. `check-regression` under each option first: under all five, A3 (`particles-f3`), the garden and the kernels of `bench/browser` build identical to b0's, so their ratio is 1.000 (finding M037); b1, b2 and b4 leave P2's module identical too, and cannot meet the criterion on P2 or A3. Only b1l and b3 were timed, on P2 and on every module they make larger (finding M038).

| Program                    |         b0 again (A/A) |                    b1l |                         b3 | bytes raw, b0 → b3 |
| -------------------------- | ---------------------: | ---------------------: | -------------------------: | ------------------ |
| **P2**, `plasma-f3`        | 1.004 (0.814 to 1.083) | 1.010 (0.796 to 1.124) | **0.985** (0.789 to 1.314) | 7,022 → 7,726      |
| `plasma-f0`                |                  0.999 |                  0.999 |                      1.021 | 6,736 → 7,694      |
| `plasma-f1`                |                  1.001 |                  0.977 |                      0.978 | 6,745 → 7,497      |
| `plasma-f2`                |                  1.000 |                  1.001 |                      0.994 | 7,126 → 7,830      |
| `canvas-f3`                |                  1.002 |                  0.981 |                      0.940 | 5,312 → 6,113      |
| `plasma-rows`              |                  1.000 |                  0.942 |                      0.928 | 5,481 → 6,329      |
| the pond, as written       |                  1.019 |                  1.021 |                      1.012 | 14,647 → 14,972    |
| the pond                   |                  1.018 |                  1.019 |                      1.011 | 14,652 → 14,977    |
| `pond-bands`               |                  1.014 |                  1.015 |                      1.008 | 17,219 → 25,960    |
| W1 of decision 0032        |                  1.011 |                  1.011 |                      1.000 | 14,989 → 20,384    |
| `blur-rows`                |                  1.011 |                  1.011 |                      1.001 | 4,844 → 5,510      |
| `garden-pixels`            |                  1.006 |                  1.002 |                      0.999 | 6,233 → 6,444      |
| `garden-rows`              |                  1.003 |                  1.024 |                      1.024 | 6,291 → 6,780      |
| decision 0044's pool scene |                  1.018 |                  0.972 |                      0.960 | 5,412 → 5,555      |

Memory at the end is the same under every option for every program. P2's CPU per run: 419.3 ms under b0 again, 421.8 under b1l, 417.8 under b3, a core kept busy all the time under each. The compiler, by `check-regression`: 0.993 times its time under b1l, 0.988 under b3, its binary the same, the pass in it whichever option.

### Proposal

By the criteria registered, **no option is kept, and b0 stays**:

- **b3** gives every result the same and every trap, passes the differential test and fails it when broken, but takes 0.985 of b0's time on P2, where 0.95 was asked, the A/A control at 1.004; A3 is identical. It makes 27 modules larger, by 2 to 51 %, and measures faster only `plasma-rows` (0.928) and `canvas-f3` (0.940), both within ranges that reach 1.098 and 1.088: fourteen modules grow for no gain, which finding M038 forbids.
- **b1l** takes 1.010 on P2; **b1**, **b2** and **b4** leave P2 and A3 identical and cannot meet the criterion.

Why the floor said 0.89 and the measure 0.985 is an error of method, recorded as finding M046: F229 added Peras's checks to Rust with `read_volatile` on each array's header, so that Rust read the length and the address at every access as Peras's module does; but V8 keeps those reads out of the loop itself in Peras's module, which `bounds.rs` had measured and written down. The model paid a cost Peras does not pay: the checks that remain are a compare and a branch the processor predicts, and they cost P2 about 1.5 %. What F229 measured by removal stands: the calls cost 0.927 of Peras's time, the lever for one thread, a decision of its own. Once the owner decides, the options and `PERAS_PROTO_BOUNDS` leave the compiler, their code kept in git at `6e6d424`, the tests that a mutation passed (M027) and the differential test's extension kept.

### Decision (2026-11-30)

The owner chose **b0**. The options leave the compiler: `PERAS_PROTO_BOUNDS`, `quiet_calls`, `keep_lengths`, `masked` and `bounded_checks`, and the two tests that only they reached, their code kept in git at `6e6d424`; the test that now counts the loops (M027) and the differential test's extension stay. `check-regression` against the commit before: of 309 modules, every one identical; the compiler 15,136 bytes smaller, what the options had added, and 0.963 times its time (0.924 to 1.127).
