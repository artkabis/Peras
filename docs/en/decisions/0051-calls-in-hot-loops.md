# 0051: Calls in hot loops

_French translation: [../../fr/decisions/0051-calls-in-hot-loops.md](../../fr/decisions/0051-calls-in-hot-loops.md)._

_Status: protocol registered on 2026-11-30, before any prototype, as the rule of the project asks, its floor already measured by removal from Peras (findings M041, M046); prototypes built on 2026-11-30, two options added before any measure; options measured at `bd7dab1`; proposal: c0 stays, no option meeting the criteria registered; the owner chose c0 on 2026-11-30, and the options left the compiler. Asked by the owner on 2026-11-30: the calls of finding F229, after decision 0049 measured the checks. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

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

Behind `PERAS_PROTO_INLINE` (`perasc_check::proto_inline`), c0 by default, in `crates/perasc-ir/src/leaves.rs` (in git at `bd7dab1`). A leaf is a function whose locals and results are numbers or booleans, its buffers lent parameters, whose body has no loop, release, function value or buffer made, writes a lent buffer only by `buf.set` with its checks, and has no call left once its own calls to leaves are inlined; a function that calls itself, or one that calls it, is none. A copy sets each argument that is not put in its parameter's place into a local of its own, in order, sets to zero a local the leaf may read before it writes it (none in the repository: lowering assigns a variable where it is declared), turns each `return` into the call's targets and, but for the last statement, a `leave` of a block around the copy.

On P2's `Plasma.draw`, c1 inlines `setPixel` and `word` and leaves the call to `rgba`; c2 does the same and inlines the four `channel` into `rgba`; c1u and c2u leave the pixel loop with no call. On A3 (`particles-f3`), 16 calls in the module under c0, 10 under c1, 7 under c2, 9 under c1u.

Correctness:

- **The differential test**, its generator extended (`duo`, which returns early and divides; `spread`, which reads and writes a lent buffer and gives two results; `twin`, which calls `duo` and `inc`; `flip`, a structure given back; `once`, which calls them out of any loop; and two statements that call them in loops, with arguments that call `bumped`, whose order counts): passed with `PERAS_DIFFERENTIAL_SEEDS=2000` under c0, c1, c2, c1u and c2u.
- **Mutations** (finding M015), each under c1, c2 and c1u: every argument put in its parameter's place fails the differential test; a `return` that does not leave the copy fails it; a call computed before its statement when what comes before is not simple fails it. Two passed it (finding M027): the reset of a local read before written, and a target taking a parameter's place. No program reaches either: lowering assigns a variable where it is declared, and writes the results of a call into temporaries before it copies them to the variables. Two tests now build such IR by hand from a compiled program, and fail under each mutation: `a_leaf_copied_in_a_loop_reads_its_variables_as_zero_again`, which takes a leaf's first assignment out, and `a_leaf_whose_targets_are_its_arguments_reads_them_before_it_writes_them`, which merges `t1, t2 = flip(a, b); a = t1; b = t2` into `a, b = flip(a, b)`.
- **The whole suite** passes under c0; the suites of `perasc-ir` and `perasc-driver` under each option, but for `values_that_could_change_stay_in_their_loop`, which checks c0's shape: a call to `g(n)`, which gives `n`, stays in its loop; each option inlines it, as it should.

### The measure (2026-11-30)

At `bd7dab1`, a script of this session, not kept in the repository, as the options would leave the compiler with it: each program built for production (`--allocator tlsf`) under c0, c0 again (the A/A control, finding M042), c1, c2, c1u and c2u, 21 rounds in one process, the order alternating round by round, the ratio to c0 taken round by round; CPU time by `process.cpuUsage` over each version's runs; every version gives c0's result twice on one instance. Two runs, one after the other, nothing else running. Intel Xeon at 2.10 GHz, 4 cores, Node 24.22.3: another processor than F229's and decision 0049's (2.30 GHz), so the figures are compared by the ratios measured here, never with theirs (finding M016).

`check-regression` against `61ede79` first. Under c0, every one of 309 modules is identical. Under the options, 53 builds are larger (c1), 67 (c2), 57 (c1u) and 73 (c2u), none smaller. The ledger (`bench/next/ledger.peras`) and the kernels of `bench/browser` build identical to c0's under all four, so their ratio is 1.000 (finding M037). The compiler takes 1.012 (c1), 0.994 (c2), 0.993 (c1u) and 0.987 (c2u) times its time, and is 33,944 bytes larger, the pass in it whichever option.

**The floor, measured again in P2's rounds.** F229 measured its floor, P2 with the pixel written in the loop by hand, in another session, and its source was not kept. Written again, [`bench/frame/plasma-floor.peras`](../../../bench/frame/plasma-floor.peras) (`rgba`, its four `channel`, `word` and `setPixel` written in the loop as the compiler would copy them, its result P2's), it was timed as a seventh version in the second run's rounds.

| Program, run  |         c0 again (A/A) |                     c1 |                         c2 |                    c1u |                    c2u |                  floor |
| ------------- | ---------------------: | ---------------------: | -------------------------: | ---------------------: | ---------------------: | ---------------------: |
| **P2**, 1     | 1.007 (0.712 to 1.203) | 0.983 (0.713 to 1.318) |     0.966 (0.723 to 1.214) | 0.969 (0.705 to 1.119) | 0.991 (0.782 to 1.289) |                      – |
| **P2**, 2     | 1.014 (0.760 to 1.171) | 0.995 (0.747 to 1.142) |     0.983 (0.747 to 1.191) | 0.971 (0.759 to 1.119) | 0.981 (0.750 to 1.066) | 0.969 (0.777 to 1.188) |
| **A3**, 1     | 1.011 (0.760 to 1.203) | 0.999 (0.725 to 1.314) |     0.991 (0.640 to 1.203) | 0.987 (0.628 to 1.187) | 0.994 (0.623 to 1.278) |                      – |
| **A3**, 2     | 0.990 (0.784 to 1.249) | 0.980 (0.833 to 1.135) |     0.988 (0.795 to 1.255) | 1.003 (0.708 to 1.287) | 0.959 (0.688 to 1.153) |                      – |
| the garden, 1 | 1.015 (0.938 to 1.064) | 0.964 (0.907 to 1.071) |     0.941 (0.874 to 1.060) | 1.063 (0.981 to 1.090) | 1.056 (1.000 to 1.118) |                      – |
| the garden, 2 | 1.005 (0.948 to 1.119) | 0.942 (0.883 to 0.990) | **0.925** (0.881 to 0.975) | 1.043 (0.993 to 1.150) | 1.041 (1.002 to 1.096) |                      – |

The module's bytes, raw, c0 → c1, c2, c1u, c2u: P2 7,022 → 7,156, 7,569, 9,483, 9,896 (the floor 8,568); A3 12,157 → 12,662, 13,075, 13,060, 13,859; the garden 6,166 → 6,595, 6,997, 8,630, 10,220. Memory at the end is the same under every option for each program: 2,112 KiB for P2, 640 for A3, 4,160 for the garden. A core is kept busy all the time under each, CPU over wall time 0.98 to 1.00. The other modules that grow were not timed: no option meets the criterion on P2 or A3, which decides alone; their times would change no verdict.

### Proposal

By the criteria registered, **no option is kept, and c0 stays**:

- **No option takes 0.95 of c0's time on P2 or A3.** On P2, 0.966 at best (c2, first run; 0.983 in the second), c1u 0.969 and 0.971; on A3, 0.959 at best (c2u, second run; 0.994 in the first). The A/A control stays within 0.990 to 1.014.
- **c1u reaches the floor and the floor misses the criterion.** c1u inlines every call of P2's loop and takes 0.971 of c0's time where the pixel written by hand takes 0.969, in the same rounds: the compiler does what the hand does. But on this machine the floor itself is 0.969, where F229 measured 0.927 in its session: the margin of 0.023 under 0.95 that the protocol relied on is not there, and no inlining can meet the criterion on P2 here (finding M048).
- **Without the bound, the garden is slower**: c1u 1.063 and 1.043, c2u 1.056 and 1.041, above the 1.05 of the criterion in the first run. Both copy `noise`, 310 nodes once its calls to `hash` and `unit` are inlined, into the loops of `fbm` and `ridge`. Why it is slower is not measured; the engine's own inlining may change, as decision 0036 supposed under i1, a cause possible, not shown (finding M001).
- **With the bound, the garden is faster**, in both runs: c1 0.964 and 0.942, c2 0.941 and 0.925, every round of c2's second run under 0.98. They inline `unit`, `mix`, `clamp` and `byte`, 7 to 25 nodes, and leave `hash` (46) and `noise`. The protocol does not decide on it, as it asked for P2 or A3, and its criteria are not changed after the measure: recorded as finding F230, a lead for a decision of its own, registered with the garden and the pond (F222) as its programs.
- **Every option makes modules larger**, 53 to 73 builds, and none was measured faster but the garden under c1 and c2.

Once the owner decides, the options and `PERAS_PROTO_INLINE` leave the compiler, their code kept in git at `bd7dab1`, the three tests that only they reach with them; the differential test's extension and the floor stay.

### Decision (2026-11-30)

The owner chose **c0**, the reference, and said what it means: a stagnation. On one thread, P2 and A3 gain nothing that this decision could show, and the floor written by hand, 0.969 on this machine, says that no inlining of their calls could. The options leave the compiler: `PERAS_PROTO_INLINE`, `perasc_check::proto_inline`, `crates/perasc-ir/src/leaves.rs`, and the three tests that only they reached, their code kept in git at `bd7dab1`; the differential test's extension and the floor, `bench/frame/plasma-floor.peras`, stay. `check-regression` against the commit before, `bdfb739`: of 311 modules, every one identical; the compiler 33,944 bytes smaller, what the options had added, and 0.990 times its time (0.938 to 1.088).

What does not stagnate is recorded apart: the garden's credible gain under c1 and c2 (finding F230), a lead for a decision of its own, registered with the garden and the pond as its programs and the rounds decision 0054 asks; and what this decision taught of method (findings M048, and decision 0054's C1 and C2, by which its own verdict on c2 may have been "not shown" rather than "no").
