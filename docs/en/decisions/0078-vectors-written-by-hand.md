# 0078: Vectors written by hand

[Version française](../../fr/decisions/0078-vectors-written-by-hand.md)

_Status: **v1b landed on 2026-12-22**, its surface completed first, by the owner's word ("Compléter puis atterrir"), with K2 and K4 undetermined, said in its verdict, and its compiler cost an open finding (F362). Protocol registered on 2026-12-16, before any prototype or measure, as the rule of the project asks; the floors measured the same day at `3afed88`: both pass (W1, F's R60 1.621 times C's; W2, 0.366 of v0's time); v1 built and measured at `bc5118d`: it meets K3 and fails K2 by its bound and K4 by 40 %, the cost of its unproved bounds checks; nothing lands, a v1b with those checks proved is registered. Asked by the owner on 2026-12-16 ("Travaillons sur les types SIMD écrits à la main et les liaisons WebGPU"), the first of phase 6's two steps; the bridge to WebGPU follows it, a decision of its own. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

- **Peras vectorizes loops itself, and only some.** A loop whose turns are independent gets a copy that runs four `f32` or `i32`, or two `f64`, per instruction (`crates/perasc-codegen-wasm/src/simd.rs`). It refuses two kinds of loop a writer may want in vectors: one that reads neighbours at `i + k` (every blur and stencil), and a reduction of floats, whose order of additions it may not change, since a float's addition is not associative.
- **Decision 0076 measured what the first costs.** Its floor, `bench/cave/cave-floor.wat`, WebAssembly written by hand with 128-bit loads at `i + k`, held a blur radius 1.632 times Peras's at sixty frames a second (the cave, R60); the room was entered as idea I046, a vectorizer that reads neighbours.
- **The second has no measure yet.** A dot product or a sum of squares of `f32` runs one lane at a time; four partial sums, which a writer may choose and the compiler may not, would run four.
- **What a writer can do today**: nothing in Peras; write the module in Rust with `core::arch::wasm32`, or in AssemblyScript with `v128` and its `f32x4` functions, both outside Peras. JavaScript has no vectors.

## What a user has without it (finding M053)

A Peras program written as scalar loops, vectorized where the compiler can; the same program in Rust or AssemblyScript for the loops it cannot.

## The options

- **v0, today.** No vector type; the vectorizer alone. The baseline of every measure.
- **v1, vector types.** Four types, values held in a register, never on the heap: `f32x4`, `i32x4`, `f64x2`, `u8x16`. Written as numbers are: `a + b`, `a * b`, `-a`, `a < b` (a mask, `select(mask, x, y)`), `f32x4.splat(x)`, `f32x4(a, b, c, d)`, `v.lane(2)`, `v.min(w)`, `v.max(w)`, `v.abs()`, `v.sqrt()`, `v.sum()` (the lanes added in order, 0 then 1, 2, 3), conversions between `f32x4` and `i32x4`; from and into an array of the lane's type: `xs.vec4(i)` reads `xs[i]` to `xs[i + 3]`, `xs.setVec4(i, v)` writes them, the bounds checked once for the four. In the owned mode, WebAssembly's `v128`; the Rust backend, arrays of four lanes computed lane by lane; in the managed mode, each vector split into its lanes at compile time (four locals), nothing allocated, so a program builds in both modes.
- **v2, intrinsics on one vector type.** One type, `v128`, and a function per WebAssembly instruction, `f32x4_add(a, b)`, `f32x4_splat(x)`, `v128_load(xs, i)`, as AssemblyScript and C's `wasm_simd128.h` write them. The same code generation as v1 under other names: built as a layer over v1's, so that the two are compared by the same machinery, on ease above all.

Not in this decision: the vectorizer that reads neighbours (idea I046), which would bring the blur's gain without a type to learn and none for the reduction of floats; it stays the owner's to order, and this decision's W1 gives it a measure (F, its floor, is the same).

## The estimate, before any prototype

v1 touches the lexer's type names, the checker (a type `Ty::Vector`, its operators and methods, an error for a vector stored in an array or a structure field, which this step leaves out), the IR, both owned backends, the managed back end's splitting and the docs: three to five sessions, said now and corrected by the first prototype's IR (finding M064). v2 adds the names, a day.

## The floors first (finding M041)

- **W1's floor is F**, `bench/cave/cave-floor.wat`, decision 0076's, measured again in this decision's rounds (finding M048); its R60 gates v1 and v2 together: if F's R60 is not at least 1.4 times C's here, neither is built.
- **W2's floor**: the dot product written in WebAssembly by hand with four partial sums in one `f32x4`, against the same program in Peras today; if it does not take at most 0.5 of v0's time, W2 gives no reason to build, said.

## The programs

- **W1, the cave's blur** (decision 0076, `bench/cave/`): C, the Peras of today; V1 and V2, the same blur with its pass across and its pass down written in vectors; F, the floor. Measured by `scripts/bench-cave.mjs`'s R60 (the largest radius whose 99th percentile frame is at most 16.667 ms), in Chromium, 15 rounds.
- **W2, a reduction of floats**: the dot product and the sum of squares of two `Array<f32>` of 2²⁰ elements, scalar (v0) and with four partial sums (v1, v2); the result compared with the same order of additions written in TypeScript.
- **W3, a loop the vectorizer already takes**: the game's sparks (`examples/game/src/game.peras`, `sparks`), as written and with its arithmetic in `f64x2` by hand: hand vectors must not lose where the compiler already wins.
- **W4, ease**: W1's blur and W2's dot product written in Peras v0, v1 and v2, in AssemblyScript with `v128` and in Rust with `core::arch::wasm32` (competitors read, not shipped: lines, notions to learn, errors met while writing).

## What is measured, registered now

Speed: W1 by R60 per round, its ratio to C's taken round by round; W2 and W3 by time in one Node process, the versions alternating, 21 rounds in three runs, the median of the ratios and its 95 % interval by bootstrap (`scripts/stats.mjs`), each version run twice before it is timed. The noise: an A/A in each (C beside C′, v0 beside v0′), and the compiler's time twice (finding M042). CPU load: the busy time of W1's frames, as decision 0076 reads it. Memory: none allocated in a frame (bounded by W1's memory line, decision 0076's). Bytes: each module's size. Every version gives the same result as its reference, checked before it is timed.

## The criteria, registered now

1. **K1, right (blocking).** Each program with vectors gives the result of the same program written lane by lane in the same order, in the direct backend, the Rust backend (the differential test, `Backends agree`) and the managed mode; a read or write out of bounds fails as the scalar one does.
2. **K2, a wider blur.** W1: the option's R60 at least 1.4 times C's, the lower bound of its interval at least 1.25.
3. **K3, a faster reduction.** W2: the option's time at most 0.5 of v0's, the upper bound under 0.55.
4. **K4, no loss where the compiler wins.** W3: at most 1.02 of v0's time, upper bound.
5. **K5, no regression.** `check-regression`: every module identical but those that use vectors; the compiler no slower (median ratio at most 1.05); its growth reported, an open finding if accepted.
6. **K6, ease.** W4: lines and notions per version; v1 and v2 ranked by them, AssemblyScript and Rust reported beside.

The option chosen meets K1 to K5; between v1 and v2, K6 decides, v1 on a tie (no type to learn beyond the lane's). If neither meets K2 and K3, nothing lands, and I046 is the recommendation for the blur.

## What this cannot show, said now

- One engine for W1's R60 (Chromium); G10 (another engine) is needed before a public claim, WebKit by `--browser webkit`.
- Vectors held in arrays or structures (`Array<f32x4>`) are left out; their layout is a step of its own.
- Wider vectors do not exist in WebAssembly (128 bits); nothing here speaks of 256.

### The floors, measured (2026-12-16)

At `3afed88`, on the Xeon of the session (4 cores), Node 24 and Chromium 158; the rounds in `bench/vectors/`.

| Floor                                        | Ratio, round by round, median (95 % interval) | A/A                    |
| -------------------------------------------- | --------------------------------------------- | ---------------------- |
| W1, F's R60 over C's (15 rounds)             | 1.621 (1.536 to 1.871)                        | 1.071 (1.036 to 1.143) |
| W2, F's time over v0's (21 rounds in 3 runs) | 0.366 (0.354 to 0.375)                        | 1.051 (1.034 to 1.069) |

- **W1's floor passes its gate**: F holds a radius 1.621 times C's, where the gate asks 1.4; decision 0076 had measured 1.632. v1 and v2 are built.
- **W2's floor passes**: four partial sums written by hand take 0.366 of the scalar loop's time, under 0.5 and its bound under 0.55. Each version gave the sum its own order of additions gives before it was timed.
- **Both A/A controls lean the same way, said before any option is timed**: the second copy of the same module is 5 to 7 % ahead, an interval that leaves out 1, as finding M061 met in decision 0065. Both gaps the floors show are far wider; the options will be read against the copy loaded at the same place, and a criterion whose margin is inside 1.07 will be said undetermined (finding M042).

### The prototype, and its departures from the protocol, said before any option is timed (2026-12-16)

v1 is built (`crates/perasc-check/src/vectors.rs`, `crates/perasc-ir/src/lower/vectors.rs`, `crates/perasc-ir/src/interp_vec.rs`, the direct backend's `vector` and `simd.rs`, the Rust backend's `mod pv`). What it does differs from the registration in these ways, each found while building or reading:

1. **W3 changes program.** The game's sparks keep a write index `w` that grows only for the sparks still alive: a compaction, whose turns depend on each other, which the vectorizer does not take. W3 is a loop it takes, `y = a·x + y` over 2²⁰ `f32` (`bench/vectors/saxpy.peras`, and `saxpy-v1.peras` with its lanes by hand), each element of `y` checked.
2. **The surface of the prototype.** In: `f32x4`, `i32x4`, `f64x2`; `+ - *`, `/` on floats, unary `-`; `& | ^ << >>` on `i32x4` (added: the cave's colour needs them); `splat`, the constructor, `lane(k)` with `k` written as a number, `min`, `max`, `sum()`; `vec4`/`setVec4` on arrays of `f32` and `i32`, `vec2`/`setVec2` on arrays of `f64`. Left out until landing, if v1 lands: `u8x16`, comparisons and `select`, `abs`, `sqrt`, conversions, a lane chosen at run time.
3. **`--simd off` is refused** with an error of its own (`cli-vectors-simd-off`), rather than a module that browsers without SIMD cannot load; and the loader now checks for SIMD whenever a module computes with vectors (it checked only for the runtime and the vectorizer's loops: a module with vectors alone would have failed without saying why).
4. **The managed mode refuses vectors** in the prototype (E0900); **the Rust backend** computes them as values (`u128`, lane by lane), and code that reads them from an array, which uses the heap, never reaches it, as for every array. K1 is read on the direct backend and the interpreter here; the managed mode's splitting is built before anything lands, or K1 fails.
5. **v2 is not built for the speed measure**: it would give the same IR, the same instructions, as v1 (a layer of names); its speed is v1's by construction, and K6 compares the two on the programs written in each. If K6 can only be read by building it, it is built then.
6. **The checks of a vector's bounds cost**: `xs.vec4(i)` checks `i` and `i + 3` against the length, each reading it; the vectorizer's loops prove theirs away (`bounds.rs`), these are not proved. Measured as built: a gap to F that this leaves is the room of a later step, said with the figures.

### The options, measured (2026-12-16)

At `bc5118d`, on the Xeon of the session (4 cores), Node 24 and Chromium 158; the rounds in `bench/vectors/results.json` and `cave.json`, the tables in `RESULTS.md` and `CAVE.md`. Every version gave its reference's result before it was timed (W1 the same pixels as A, W2 the sum of its order, W3 every element of `y`).

| Program                                    | V1, ratio to the reference, median (95 % interval) | F, the floor           | A/A                    | Criterion                            |
| ------------------------------------------ | -------------------------------------------------- | ---------------------- | ---------------------- | ------------------------------------ |
| W1, the cave's R60 over C's (15 rounds)    | 1.429 (1.222 to 1.655)                             | 1.643 (1.394 to 1.871) | 1.000 (0.931 to 1.071) | K2: at least 1.4, its low bound 1.25 |
| W2, the time over v0's (21 rounds, 3 runs) | 0.435 (0.417 to 0.446)                             | 0.329 (0.312 to 0.341) | 1.021 (1.007 to 1.033) | K3: at most 0.5, its high bound 0.55 |
| W3, the time over v0's (21 rounds, 3 runs) | 1.421 (1.371 to 1.626)                             |                        | 1.002 (0.990 to 1.014) | K4: at most 1.02, its high bound     |

- **K1** holds on what the prototype covers: the direct backend and the interpreter give the results lane by lane (`vector_tests.rs`, `vectors_need_simd`), and every version its reference's here; the managed mode is not built (departure 4), so K1 cannot be met for landing yet.
- **K2 fails by its bound**: V1 holds a radius 1.429 times C's, above 1.4, but its interval goes down to 1.222, under 1.25.
- **K3 holds**: the dot product in vectors takes 0.435 of the scalar loop's time.
- **K4 fails, and by much**: where the vectorizer already runs `y = a·x + y` four lanes at once, the same loop written in vectors takes 1.421 of its time.
- **The cause, read in the IR before the measure (departure 6)**: each `vec4` and `setVec4` checks its first and last lane against a length it reads again, four checks a turn in W2, six in W3, where the vectorizer's loops have none, proved away by `bounds.rs`. F, which has none, is 0.329 on W2 where V1 is 0.435, and W3's V1 does three times the checks of W2's.

**Verdict, as built: v1 does not land.** It meets K3 and fails K2 by its bound and K4 by 40 %. The protocol's rule says nothing lands when K2 is not met. The room is named: the checks of a vector's lanes, which the compiler could prove as it proves a scalar's (`i + 3 < xs.length` from the loop's condition). That is a prototype v1b, registered here before it is built or measured, with the same programs and criteria: v1 with the bounds of `vec4`, `setVec4`, `vec2` and `setVec2` proved where the loop's condition covers their last lane, written `i + 3 < xs.length`, and only checked elsewhere. The owner asked on 2026-12-16 for `>>>` first; v1b follows it.

### v1b, built, and what it covers, said before it is timed (2026-12-16)

`crates/perasc-ir/src/bounds.rs` now counts a loop whose condition is `i + k < bound`, `k` from 0 to 15, and whose step is `i = i + s`, `s` from 1 to `k + 1`: inside, a check of `i + j`, `j` from 0 to `k`, is proved, under the guard `bound <= 2147483647 - k` that the condition's addition cannot overflow, computed once with the others before the loop; the loop as written runs when a guard fails, its results and traps unchanged. Tests: `a_loop_of_four_lanes_proves_its_bounds` (`opt_tests.rs`, failing with a step of `k + 2`), and the differential test's generator (`crates/perasc-driver/tests/differential.rs`) extended with loops of four lanes and of three reads, passing at 2,000 seeds and failing when the fast loop forgets `+ k`.

The programs: W2's and W3's V1b (`bench/vectors/dot-v1b.peras`, `saxpy-v1b.peras`), V1's with their loops written `i + 3 < xs.length`. **W1 is not changed by v1b**: the cave's pass across reads the wall at `o + x + k`, a row's offset, the radius's turn and the pixel, which no counted loop of `x` proves; its V1b is its V1, measured again in this decision's rounds with `node scripts/bench-cave.mjs --vectors`. K2 may then fail again by its bound, as at `bc5118d`, which this registration says before the measure.

### v1b, measured (2026-12-16)

At `83b7373`, the same machine, Node 24 and Chromium 158; the rounds in `bench/vectors/results.json` and `cave.json` (which replace `bc5118d`'s, kept in git).

| Program            | V1b, ratio to the reference (95 % interval) | V1 in the same rounds  | F                      | A/A                    | Criterion                |
| ------------------ | ------------------------------------------- | ---------------------- | ---------------------- | ---------------------- | ------------------------ |
| W1, R60 over C's   | 1.417 (1.370 to 1.652), V1b is V1           |                        | 1.720 (1.625 to 1.870) | 1.000 (0.958 to 1.087) | K2: 1.4, low bound 1.25  |
| W2, time over v0's | 0.345 (0.336 to 0.355)                      | 0.407 (0.399 to 0.423) | 0.309 (0.299 to 0.315) | 1.002 (0.986 to 1.009) | K3: 0.5, high bound 0.55 |
| W3, time over v0's | 1.031 (1.014 to 1.053)                      | 1.589 (1.517 to 1.672) |                        | 1.011 (1.000 to 1.028) | K4: 1.02, high bound     |

- **K3 holds**, and v1b brings W2 within 12 % of the floor (0.345 against F's 0.309), where V1 was 32 % above it.
- **K4: v1b cut W3's loss from 59 % to 3 %, and K4 is undetermined.** V1b's high bound is 1.053, over 1.02; but the A/A's own high bound is 1.028, over 1.02 too: K4's threshold sits inside this machine's noise, and by the rule of finding M042 it decides nothing here. What can be said: hand vectors no longer lose to the vectorizer by more than a few per cent on the loop it takes best.
- **K2: the same program, measured twice, crossed its bound.** W1's V1 gave a low bound of 1.222 at `bc5118d` and 1.370 here, with medians of 1.429 and 1.417: K2's low bound of 1.25 sits inside what one run of 15 rounds can move, the trap of finding M054. Both medians are above 1.4.
- **K1, K5 and K6 are still to be met before anything lands**: the managed mode refuses vectors (departure 4); `check-regression` and the ease of W4, written in AssemblyScript's `v128` and Rust's `core::arch::wasm32`, are not yet run.

**Where it stands**: the vectors written by hand give the dot product 2.9 times the scalar loop's speed (0.345), and a blur radius 1.4 times wider at sixty frames a second, at the cost of nothing measurable on a loop the compiler already vectorizes. To land, v1b needs the managed mode's splitting (K1), `check-regression` (K5) and W4's ease (K6), then the verdict.

### K1, K5 and K6 (2026-12-16)

- **K1, the managed mode, built** (`crates/perasc-codegen-js/src/vectors.rs`): each vector split into its lanes at compile time, one JavaScript variable or temporary each, nothing allocated; an `f32` lane rounded at each step (`Math.fround`), an `i32` lane wrapped, `min` and `max` of floats with WebAssembly's NaN and -0 (`$vmin`, `$vmax`), an array read or written four at once after its first and last lane are checked. A vector given to or returned by a function, or held in a field or an element, is refused there (E0900), as in this prototype's surface. Checked: a probe of every operation (ints wrapping, NaN, -0, `Infinity`, reads out of bounds) gives the same 26 results in both modes; the cave's V1 gives the same pixels as C at five frames and radii, the dot product and `saxpy` the same values; `vectors_are_split_into_lanes` failed with the `f32` rounding removed. **K1 holds** on what the prototype covers.
- **K5**: `node scripts/check-regression.mjs 43ec3b7` (the commit before the decision's code, decision 0079's `>>>` in between): 438 modules compared, none changed; the compiler's time 0.992 (0.936 to 1.049); its size 5,271,424 → 5,413,240 bytes, +141,816, of which 6,280 are `>>>` (finding F361): **the vectors cost the compiler about 135,500 bytes** (+2.6 %), its checker, IR, interpreter, both owned backends, the Rust prelude and the managed splitting. Open finding F362, put to the owner.
- **K6, ease**, the dot product written in each surface (`bench/vectors/dot.peras`, `dot-v1b.peras`, `bench/vectors/ease/`): v0 7 lines, no notion; **v1 7 lines, 4 names to learn** (`f32x4` with the operators of numbers, `splat`, `vec4`, `sum`); v2 7 lines, 6 (`v128` and five functions); AssemblyScript 8 lines, 6 and an address computed by hand; Rust 15 lines, 9 with `unsafe` and pointers. **v1 is ranked before v2**, fewer notions at equal lines. The AssemblyScript and Rust versions are read and counted: compiling them was refused in this session, so the errors met while writing them are not measured, a departure said here.

### The surface completed, registered before it is built (2026-12-22)

The owner, asked how to finish phase 6's SIMD types: "Compléter puis atterrir", complete the surface left out, then land with the compiler's cost as an open finding (idea I062).

- **Added**, on every vector type where WebAssembly has the instruction, in the checker, the IR and its interpreter, both owned backends and the managed splitting: `abs()` and `sqrt()` (floats); the comparisons of `f32x4` and `i32x4`, `a.eq(b)`, `ne`, `lt`, `le`, `gt`, `ge`, each lane all ones or zero in an `i32x4` mask, as WebAssembly gives them (methods, so that `<` keeps giving a `bool`); `f32x4.select(mask, a, b)` and `i32x4.select(mask, a, b)`, each lane of `a` where the mask's is set, of `b` elsewhere (`v128.bitselect`), the type written in the call; `f.toI32x4()` (truncated, saturated, NaN to 0) and `i.toF32x4()`.
- **Left out, said now**: `u8x16`, a fourth lane type through every layer, which no program of decision 0078 needs; a lane chosen at run time, which WebAssembly has no instruction for (a store and a load, or a swizzle); conversions and comparisons of `f64x2`, which WebAssembly gives only on half an `i32x4` or as a mask of two 64-bit lanes, a type Peras does not have.
- **The estimate, by building** (finding M069): `abs()` and `sqrt()` built first, across every layer: +5,104 bytes (5,337,200 → 5,342,304), the same results in WebAssembly and in a managed module, `-0`, `NaN` and the smallest `i32` included. **The budget of the completion: 20 KiB** over `ee376c6`, weighed at each commit; over it, the work stops and is measured piece by piece.
- **Its criteria**: K1 as registered, each new operation in the differential test's generator, the interpreter and the managed splitting against WebAssembly lane by lane; K5, every module that uses no vector identical. K2 to K4 are not measured again: no workload of the decision uses the operations added.

### The completion, measured (2026-12-22)

Built at `ef15ff5`, the compiler 18,200 bytes larger (5,337,200 → 5,355,400), within its budget of 20 KiB. **K1**: the three backends agree lane by lane on a probe of every operation added (NaN, `-0`, the smallest `i32`, a mask whose lanes are not all ones, a conversion saturated), the managed one held by `the_vectors_surface_gives_what_webassembly_gives`, the Rust prelude compiled and run apart; the differential test's generator uses every operation added, 2,000 seeds pass, an inverted mask in `select` fails them. **K5**: `node scripts/check-regression.mjs 9d6384c`, 467 modules compared, every one identical; the compile time 0.982 (0.881 to 1.045).

### Verdict and landing (2026-12-22)

**v1b lands**, by the owner's word, given before the completion: "Compléter puis atterrir". As measured: K1 holds in every backend; K3 holds (W2 at 0.345 of v0, the bound 0.5); K5 holds (every module without vectors identical) and K6 ranks v1 before v2. **K2 and K4 are not shown**: W1's R60 at 1.429 and 1.417 of C's, both medians above 1.4, their intervals' low bounds at 1.222 and 1.370, on either side of K2's 1.25 in two runs of the same program (finding M054), W3 at 1.031 against an A/A of 1.011 whose interval holds the bound of 1.02. They are not failed either; the decision lands on the owner's word with both undetermined, as said here, the way decision 0067 landed with W3 open.

- **Nothing to remove**: v2 was counted from text, never built; the options' code was the same as v1b's.
- **The cost**: the vectors' own, about 110,840 bytes of the compiler, accepted as the feature's price, finding F362 open with what to measure to come back to it.
- **Pages**: a guide page, [Vectors](../guide/vectors.md), its two blocks compiled by the docs test; the status, the roadmap (phase 6's SIMD struck through), `agents/today.md`, the READMEs, the changelog.
