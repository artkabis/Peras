# 0064: Small functions inlined, within bounds

_French translation: [../../fr/decisions/0064-bounded-inlining.md](../../fr/decisions/0064-bounded-inlining.md)._

_Status: protocol registered on 2026-12-07, before any prototype and any measure, as the rule of the project asks; prototypes built on 2026-12-07; every module's bytes and the compiler's time read on 2026-12-10, before any time is taken: n1 and n2 fail on bytes (65 and 81 modules larger, finding M038), n3 on the compiler's time (1.252); the garden and the pond timed on 2026-12-10 at `a62c941`, the floors included: neither floor reaches 0.95 (the garden 1.050, the pond 0.984), so no option can meet the criterion of speed either. None chosen, n0 kept, by the owner on 2026-12-10; the prototypes removed from the compiler the same day, their code in git at `a62c941`. It answers finding F230, with F222 beside it: decision 0051 kept no option on P2 and A3, but measured the garden faster under its bounded options in both its runs, which its criteria did not judge. Asked by the owner on 2026-12-07. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

What is known, read before writing this (findings M020, M058):

- **Two decisions measured inlining and kept nothing.** [Decision 0036](0036-inlining-and-invariants.md)'s i1 inlined every small function whose body is one `return e`: the garden 1.046 and 1.053 of its time, 19 modules larger. [Decision 0051](0051-calls-in-hot-loops.md) inlined _leaves_, straight-line functions of at most 40 nodes once their own calls are inlined, under c1 in loops and under c2 at every call, and without the bound under c1u and c2u; its criteria asked P2 or A3 at 0.95, which no option met, its floor 0.969 on P2.
- **The garden was faster under the bounded options, in both runs** (decision 0051, Intel Xeon at 2.10 GHz, 21 rounds): c1 0.964 and 0.942, c2 0.941 and 0.925, every round of c2's second run under 0.98, the A/A control at 1.015 and 1.005. They inline `unit`, `mix`, `clamp` and `byte` (7 to 25 nodes) and leave `hash` (46) and `noise`. Without the bound, c1u and c2u copy `noise`, 310 nodes once its calls are inlined, into `fbm` and `ridge`, and the garden is slower, 1.041 to 1.063. Those figures are ranges, not intervals, and decision 0054's grid did not exist yet: by it, they are "not shown" (decision 0054, C1 and C2).
- **The pond calls `byte` three times a pixel and `tri` at each pixel of a row** (finding F222): written by hand, each gave 0.966 and 0.965 of the frame (decision 0029's profile by removal).
- **Where the two programs stand against TypeScript**: the garden takes about 0.84 of TypeScript's time in Chromium ([results](../../../bench/garden/RESULTS.md), 769.4 ms against 913.8); the pond about 1.03, TypeScript's time over Peras's 0.97 (0.88 to 1.15) ([results](../../../bench/lanterns/RESULTS.md)). The pond is one of the programs where Peras is not yet ahead.
- **Every option of decision 0051 made 53 to 73 modules larger**, and finding M038 asks that a module grow only where its time is measured faster: decision 0049 lost b3 on fourteen modules that grew for no gain.
- **V8 sizes its own inlining from the module** (`crates/perasc-ir/src/inline.rs`): when half of the function bodies are under 50 bytes, it allows five times a function's size, otherwise two. Inlining small functions takes small bodies out of the module and may change what V8 does with the rest. A cause possible for c1u's loss on the garden, not shown (finding M001).
- **The code of decision 0051's options is in git** at `bd7dab1` (`crates/perasc-ir/src/leaves.rs`, `PERAS_PROTO_INLINE`), its tests with it: the prototypes start from it, not from nothing.

## What a user has without it (finding M053)

A user who wants the gain today copies the small function into the loop by hand: the floor below. It costs lines and a function written twice. The unit the user meets is the time of a frame, in milliseconds, given beside every ratio.

## The options

- **n0, nothing.** The reference.
- **n1, leaves inlined in loops**: decision 0051's c1, a call inside a loop to a leaf of at most 40 nodes replaced by its body.
- **n2, leaves inlined at every call**: decision 0051's c2, the same bound, inside a loop or not.
- **n3, leaves inlined where the module does not grow**: a leaf of at most 40 nodes is inlined at every call and removed once no call to it is left, only when the module the direct backend writes is no larger, in raw bytes, than without it; leaves tried one at a time, the smallest first, each kept only if the module does not grow. By construction it can meet finding M038 on every module; the cost is in the compiler's time, measured.
- **Not built, said now**: the bound itself as a free parameter. Decision 0051 read the sizes on the garden; a bound between 25 and 45 selects the same leaves there. The sizes on the pond, P2 and A3 are read under each option before any measure (finding M003), and a bound that would select differently on them is recorded as a departure, before any time is taken. Leaving it to the engine is n0.

## The programs

- **Judged**: the garden (decision 0013, `bench/garden/garden.peras`, one 1024 × 1024 frame) and the pond (decision 0029, `bench/lanterns/pond.peras`, frame 600 at 1024 × 768 with 1,000 lanterns), each built for production (`--allocator tlsf`, finding M029), with their TypeScript beside them so that every option also reads as a ratio to TypeScript.
- **Guarded, none may be slower**: P2 (`bench/frame/plasma-f3.peras`), A3 (`bench/frame/particles-f3.peras`), the ledger (`bench/next/ledger.peras`) and the kernels of `bench/browser` in Chromium.
- **The floor** (finding M041), committed before any measure: `bench/inline/garden-floor.peras` and `bench/inline/pond-floor.peras`, each the program with its leaves written by hand where the options would copy them, its result the program's, byte for byte. It is measured in the options' own rounds (finding M048), never cited from another session.
- **Every module of the repository**, by `node scripts/check-regression.mjs <the commit before> PERAS_PROTO_INLINE=<option>` (finding M039).

## What is measured, registered now

The measure is made by a committed script, `scripts/bench-inline.mjs`, at a named commit; it writes `bench/inline/bounded/results.json`, with the commit, the machine, the versions of Node, Chromium and Rust, the options and every round's raw time, and `RESULTS.md` beside it (decision 0054, C1). It uses `scripts/stats.mjs` for every interval.

1. **Correctness, before any time is taken**: every version gives n0's result twice on one instance (the garden's SHA-256 at zoom 1, the pond's pixels, P2's and A3's frames); the differential test passes with `PERAS_DIFFERENTIAL_SEEDS=2000` under each option, its generator keeping decision 0051's extension, and fails with each option broken on purpose (finding M015); every trap the same, by `leaves_inlined_keep_every_result_and_every_trap` and the tests decision 0051 kept, restored with the prototype.
2. **The noise, first**: three A/A runs, n0 against itself, at the number of rounds registered below, before any option is timed; from them, the smallest detectable effect, the largest half-width of their 95 % intervals (decision 0054, C2). If it is more than half the distance from 1 to a threshold, 0.025 for 0.95, the rounds are raised until it is not, and the number used is written here before the options are timed.
3. **Speed**: in Node, in one process, n0, n0 again (A/A), n1, n2, n3 and the floor, the order alternating round by round, two frames of warm-up a version each round, nothing else running (decision 0054, G7); 21 rounds to start, raised by step 2. The ratio to n0 taken round by round, its median and 95 % interval by a bootstrap of 10,000 draws. The garden again in Chromium (`scripts/bench-garden.mjs`'s page), as a second engine's run (G10), which decides nothing alone.
4. **CPU load**: the time a core is kept busy over each version's frames, `process.cpuUsage` over wall time, as decision 0012 measures it.
5. **Memory and bytes**: each module's size, raw and gzipped, under each option, by `check-regression`; memory at the end of the frames for every program timed.
6. **The compiler**: its time by `check-regression` (median ratio at most 1.05) and its size, the pass in it.
7. **Ease**: no option changes what a user writes; the floor's lines against the program's say what a user saves, counted, not measured on users.

## The criteria, registered now

An option is kept when all of these hold:

- every result is the same, and every trap; the differential test passes, and fails when the option is broken;
- the garden **or** the pond takes at most 0.95 of n0's time, the whole 95 % interval under 0.95, the A/A control's interval containing 1;
- P2, A3, the ledger, the kernels, and whichever of the garden or the pond is not under 0.95, each take at most 1.05 of n0's time, the upper end of the interval at most 1.05;
- no module is larger, but those whose time is measured faster, each named with its interval entirely under 1 (finding M038): a module that grows and is not timed fails the option;
- memory at most 1.10 times n0's or one page of 64 KiB more (finding M037);
- the compiler no slower than 1.05.

An interval that straddles a threshold gives "not shown", never a pass (finding M001). Of the options kept, the one that grows least code: n3 before n1, n1 before n2, unless another takes at most 0.95 of its time on the garden or the pond, its interval under it.

## What this cannot show, said now

- **The measure is on one family of engines**: Node and Chromium are both V8. Firefox and WebKit are not run; a verdict here says nothing of them (G10 is met for V8 only).
- **The floor bounds the gain**: if the floor's interval does not reach under 0.95 on the garden or the pond, no option can meet the criterion, and the decision records the floor as its measure before building more (finding M041).
- **A module's growth is weighed by its time only where a benchmark times it**: under n1 and n2, a module that grows and that no script times fails the option by the rule above; n3 exists so that an option can pass without timing every module.
- **V8's own heuristics may change** with its versions: a gain measured on Node 24 is shown for that version, and the engine's version is written in the results.
- This decision measures the calls alone; the invariants of F222, `tri` of the row computed at each pixel, are left to the loop-invariant pass as it is.

## Record

### Departures from the protocol, before any measure (2026-12-07)

- **The leaves and their sizes, read under each option before any time is taken** (finding M003), by `PERAS_PROTO_INLINE_TRACE`: the garden's `unit` 7 nodes, `mix` 8, `clamp` 14, `byte` 25 (`hash`, 46, is no leaf); the pond's `unit` 7, `tri` 10, `byte` 22; P2's `word` 14, `byteAt` 22, `setPixel` 35, `channel` 36; A3's the same and `Scene.random` 17; the ledger has none. Any bound from 25 to 45 selects the same leaves on the garden and the pond; on P2 and A3, a bound under 36 would leave `channel` and `setPixel`. The bound stays 40, as registered.
- **n3 keeps no leaf on the garden nor on the pond.** Each leaf tried alone makes the module larger once inlined at every call: the garden's 6,166 bytes become 6,302 (`mix`) to 6,417 (`byte`), the pond's 14,652 become 14,878 (`byte`) to 15,253 (`tri`). Under n3 their modules are n0's, their ratio 1.000 by finding M037, and n3 cannot meet the criterion of speed; it is still built and timed with the others, and its bytes read on every module. On P2 and A3 it keeps `byteAt`, which no loop calls and whose removal leaves the module the same size.
- **"Removed" is a stub**: a leaf nothing names any more keeps its index, so that no other function is renumbered, and its body becomes one `return` of zeros, a few bytes; n3 weighs those bytes with the rest.
- **The ledger has no leaf**: its module is the same under every option, its ratio 1.000 (finding M037); it is timed all the same, as registered.
- **The floors are written**, [`bench/inline/garden-floor.peras`](../../../bench/inline/garden-floor.peras) and [`bench/inline/pond-floor.peras`](../../../bench/inline/pond-floor.peras), generated from the programs by replacing each call with the leaf's body at every call, as n2 does, each argument of `tri` in a local of its own; `node scripts/bench-inline.mjs --check` finds every version, the floors and TypeScript included, giving n0's result twice.

### The prototypes (2026-12-07)

Behind `PERAS_PROTO_INLINE` (`perasc_check::proto_inline`), n0 by default, in `crates/perasc-ir/src/leaves.rs`, decision 0051's pass taken back from git at `bd7dab1`: n1 is its c1, n2 its c2, and c1u and c2u are gone. n3 is `inline_leaves_sized`, which the driver calls before `optimize` with the size of the module the direct backend writes (`crates/perasc-driver/src/lib.rs`); `optimize` alone does nothing under n3, so the Rust backend and the tests that call `optimize` see n0 there. `PERAS_PROTO_INLINE_TRACE` prints the leaves, their sizes and each trial of n3, to read them before any measure.

Correctness: the suites of `perasc-ir` and `perasc-driver` pass under n0, n1, n2 and n3; the three tests decision 0051 left with its options are back (`leaves_inlined_keep_every_result_and_every_trap`, `a_leaf_copied_in_a_loop_reads_its_variables_as_zero_again`, `a_leaf_whose_targets_are_its_arguments_reads_them_before_it_writes_them`), and one is new, `leaves_kept_by_size_keep_every_result_and_every_trap`, which runs n3 with a size that never grows, every leaf kept and stubbed, and with one that grows at each trial, nothing kept, every result and every trap the program's. `values_that_could_change_stay_in_their_loop` checks n0's shape and now lets n1 and n2 inline `g`, as decision 0051 found they should. The differential test runs n3 with a size that never grows, the most it can do, before `optimize`; it passes with `PERAS_DIFFERENTIAL_SEEDS=2000` under n1, n2 and n3.

Mutations (finding M015), each caught: every argument put in its parameter's place, under n2, fails the differential test and two of the optimizer's tests; a leaf stubbed while a call still names it, under n3, fails the differential test; a leaf kept though the module grows, under n3, fails `leaves_kept_by_size_keep_every_result_and_every_trap`, which the differential test cannot see, as it reads no size.

The measure is made by `scripts/bench-inline.mjs` (in git at `a62c941`), committed before any time is taken; its `--check` runs in the CI.

### Bytes and the compiler, read before any time (2026-12-10)

`node scripts/check-regression.mjs 1deb65a PERAS_PROTO_INLINE=<option>`, at `1deb65a`, on the 351 modules of the repository (161 refused by both compilers on purpose), the compiler's time over 11 rounds, nothing else running:

| Option | Modules larger | Smaller | Changed, same size | Compiler's time, median (range) | Compiler's size |
| ------ | -------------: | ------: | -----------------: | ------------------------------- | --------------- |
| n1     |             65 |       0 |                  0 | 1.014 (0.931 to 1.127)          | +0              |
| n2     |             81 |       0 |                  0 | 1.041 (0.935 to 1.132)          | +0              |
| n3     |              0 |       7 |                  5 | 1.252 (1.225 to 1.307)          | +0              |

- **n1 and n2 fail the criterion on bytes**, whatever their speed: the modules that grow include the kernels, `bench/chars`, `bench/options`, `bench/tests` and `bench/parallel`, which no program of this decision times, so they cannot each be "measured faster" (finding M038). The compiler's size is the same, as the prototype is already in it behind its variable.
- **n3 fails the compiler's time**: 1.252 of n0, every round over 1.05, as it builds the module once a leaf to weigh it. Its seven smaller modules are of `bench/frame` (canvas, framebuffer methods, plasma's rows and floor, 62 to 120 bytes less each, `byteAt` taken out); the five that change at the same size are P2's and A3's `f2` and `f3` and `plasma-methods`, a stub in place of a body. On the garden and the pond it keeps no leaf, as read on 2026-12-07.
- **So no option can be kept by the registered criteria**, before any time is taken. The speed measure would still say what a bounded inlining could win, by the floors, and whether an option of another shape is worth registering: n1 or n2 limited to the modules timed faster is not one, as the rule asks a module to grow only where its time is measured faster, and the compiler cannot know which.

### The garden and the pond, timed (2026-12-10)

`node scripts/bench-inline.mjs --aa --only garden,pond`, then `node scripts/bench-inline.mjs --only garden,pond`, at `a62c941`, Intel Xeon at 2.30 GHz, 4 cores, Node 24.22.3, 21 rounds, nothing else running ([AA.md](../../../bench/inline/bounded/AA.md), [RESULTS.md](../../../bench/inline/bounded/RESULTS.md), every round in their JSON). P2, A3, the ledger and the kernels were not timed: once the floors failed, they could change no verdict (finding M041), a departure from the protocol said here.

**The noise first**: the smallest detectable effect at 21 rounds is 0.0131 on the garden and 0.0115 on the pond, the largest half-width of three A/A runs, under the 0.025 the protocol allows; the rounds stay 21.

| Version    | Garden, / n0 (95 %)    | Garden, ms | Pond, / n0 (95 %)      | Pond, ms | Bytes, garden / pond |
| ---------- | ---------------------- | ---------: | ---------------------- | -------: | -------------------- |
| n0         | 1.000                  |      900.4 | 1.000                  |    47.05 | 6,166 / 14,652       |
| n0 again   | 0.998 (0.991 to 1.004) |      898.4 | 0.986 (0.975 to 1.015) |    46.16 | the same             |
| n1         | 0.993 (0.983 to 0.998) |      895.4 | 0.958 (0.932 to 0.983) |    44.72 | 6,595 / 16,002       |
| n2         | 1.009 (1.002 to 1.012) |      907.5 | 0.936 (0.928 to 0.976) |    44.32 | 6,997 / 16,002       |
| n3         | 1.002 (0.990 to 1.013) |      897.5 | 0.992 (0.945 to 1.006) |    45.19 | n0's                 |
| floor      | 1.050 (1.028 to 1.054) |      940.9 | 0.984 (0.954 to 0.998) |    46.35 | 6,526 / 15,503       |
| TypeScript | 1.091 (1.086 to 1.108) |      986.1 | 1.137 (1.106 to 1.180) |    53.37 | –                    |

Every version gave n0's result twice before any time was taken; memory is n0's for every version (4,160 KiB and 46,144 KiB); CPU over wall time 0.99 to 1.03.

### Verdict, by the registered criteria

- **The floors bound the gain, and neither reaches 0.95**: the leaves written by hand make the garden slower, 1.050, and the pond 0.984, its interval down to 0.954 only. By finding M041, no option can meet the criterion of speed.
- **n2 on the pond**, 0.936, is the only median under 0.95, and its interval reaches 0.976: not shown (finding M001). It is faster than its own floor, which copies the same leaves; the two differ in what V8 then does with the module, which these figures do not explain.
- **The garden's gain of decision 0051 is not met again**: c1 0.942 to 0.964 and c2 0.925 to 0.941 there, on another Xeon at 2.10 GHz and an earlier Node, where n1 is 0.993 and n2 1.009 here. Finding F230's 6 % is not shown on this machine.
- With the bytes and the compiler read before, **no option is kept**. Proposal: n0 stays, nothing lands, and the prototypes (`crates/perasc-ir/src/leaves.rs`, `PERAS_PROTO_INLINE`, their tests) leave the compiler as the rule asks once the owner decides, their code in git at `a62c941`.

### The prototypes removed (2026-12-10)

`crates/perasc-ir/src/leaves.rs`, `PERAS_PROTO_INLINE` and their tests leave the compiler, and `scripts/bench-inline.mjs` the repository, its `--check` the CI. `node scripts/check-regression.mjs 5100192`: the 351 modules identical, the compiler's time 0.995 (0.864 to 1.035), the compiler 5,298,776 → 5,196,360 bytes (−102,416).
