# 0064: Small functions inlined, within bounds

_French translation: [../../fr/decisions/0064-bounded-inlining.md](../../fr/decisions/0064-bounded-inlining.md)._

_Status: protocol registered on 2026-12-07, before any prototype and any measure, as the rule of the project asks. It answers finding F230, with F222 beside it: decision 0051 kept no option on P2 and A3, but measured the garden faster under its bounded options in both its runs, which its criteria did not judge. Asked by the owner on 2026-12-07. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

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
