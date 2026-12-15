# 0074: `padStart` on strings

_French translation: [../../fr/decisions/0074-padstart.md](../../fr/decisions/0074-padstart.md)._

_Status: protocol registered on 2026-12-14, before any floor, prototype or measure, as the rule of the project asks; the floors measured the same day at `96a0c01`: W1's fails (0.931 of p0's time in Node 24, its interval not under 0.90), so p3i is not built; W2's passes (0.272), so p3s may be; p1 and p2 are built whatever the floors give; built on 2026-12-15 at `12fc179` with p3s and measured at `5261981`: **no option is kept**, each failing K3 on W1 (p3s by the least, 1.024, its interval 1.021 to 1.029), while p3s passes every other criterion (0.562 of p0's time on W2); the gate that kept p3i, the option meant for W1, from being built is an error of method (M068). On 2026-12-15 the owner chose to build p3i as a departure, registered below before any code; p3i and p3 measured with every option at `64464ae`: **p3 is the only option under 1.02 on W1, W2 and W3 in Node and Chromium** (0.945, 0.539 and 0.990 of p0's time in Node), but W2's A/A control does not contain 1 (0.981, 0.939 to 0.989), so by the rule speed is not shown and no option is kept; **the owner accepted p3 on 2026-12-15 despite that control, and it landed**: `padStart(width, fill)` on strings in every module, p1, p2, p3s and p3i removed. Its scope and estimate were written on 2026-12-09 as 0069 on a branch that was never merged; that number and the four after it were taken on `main` meanwhile, so it is 0074. Asked by the owner on 2026-12-14 ("Enregistre le protocole de la décision 0069"). It takes up the ninth friction [decision 0046](0046-what-to-build-next-again.md) ranks, "`String(month).padStart(2, "0")` → a pad2 written by hand". Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

What was read before writing this (findings M019, M064), at `cbc8b92`:

- **The friction**: decision 0046's ledger, translated from `bench/next/ledger.ts`, met `E0200` twice on `String(month).padStart(2, "0")`; the developer wrote `pad2` by hand (`bench/next/ledger.peras`, six lines, [ledger](../../../bench/next/ease/ledger.md)). `String(x)` has an answer today, `x.toString()`; `padStart` has none, in either mode: it is not in `STRING_METHODS` (`crates/perasc-check/src/builtins.rs`).
- **Its nearest neighbour is `repeat`**, followed end to end: the checker's `string_method` (one line), `RuntimeFn::Repeat` in `crates/perasc-ir/src/lib.rs` (its place in `ALL`, 83 functions today, its name, its operands, its result), `text_method` in `crates/perasc-ir/src/lower/functional.rs` (one line), the interpreter's oracle (`crates/perasc-ir/src/interp.rs`, four lines), `str_repeat` in `crates/perasc-runtime/runtime/buffers.wat` (17 lines), the managed module's `$repeat` (`crates/perasc-codegen-js/src/runtime.rs`, one line). The direct backend imports a runtime function by its name and needs no change (`crates/perasc-codegen-wasm/src/lib.rs`, `BufOp::Runtime`); the Rust backend compiles no string.
- **The IR, printed before this protocol was written** (M064; `perasc_driver::compile_ir`, then `perasc_ir::optimize`, the same before and after here), of the ways a user pads today:
  - by hand on an integer, `` `0${n}` `` under an `if`: one buffer, the digits written into it (`fmt_int_len`, `fmt_int_append`, decision 0017), no string of their own;
  - by hand on a float, as the ledger's `pad2(n: f64)`: `fmt_float` makes a string, the template a second into which the first is copied, then the first is released, two buffers where one would do (finding F342, recorded with this decision); and the caller's template copies `pad2`'s result a third time;
  - with `fill.repeat(width - s.length) + s`: `str_repeat` makes a buffer, the `+` a second, the first is released;
  - in a template, `` `2026-${"0".repeat(2 - ms.length)}${ms}` ``, the same: each `repeat` a buffer of its own, released after the template's buffer is filled.
    A `padStart` has an obvious place in that IR: `ExprKind::Buf(BufOp::Runtime(RuntimeFn::PadStart), [s, width, fill])`, operands a lent string, an `i32`, a lent string, result an owned string, the same shape as `Replace`'s with an integer in the middle. No new kind of place, no new type, no ownership rule: the lowering's paths that write are not touched (the trap of F016).
- **Pruning** (`crates/perasc-runtime/src/prune.rs`) keeps only the runtime functions a module calls: a module that does not call `padStart` keeps the bytes it has today.
- **`length` counts bytes in an owned module, UTF-16 units in a managed one** (decision 0008, finding F309, decision 0056): `padStart`'s width inherits it. On ASCII the two agree; beyond it they differ, as `length` already does.
- **[Decision 0070](0070-short-strings-without-a-block.md)**, short strings held in a word with no block, has its floors measured and no option designed: if it lands before this protocol runs, the two-byte pads of W1 and W3 allocate nothing in p0 either, and the ratios here change. This protocol runs at a named commit and says which.

## What a user has without it (finding M053)

`pad2` written by hand for a width known and small, or `fill.repeat(width - s.length) + s` for any width, which takes the fill whole (no cut when it is longer than one character) and costs two allocations. p0 below is what a user writes, the way decision 0046's translation wrote it.

## The meaning, the same in every option

- `s.padStart(width: i32, fill: String): String`: when `s.length >= width` or `fill` is empty, a copy of `s`; otherwise `fill` repeated and cut to `width - s.length`, then `s`; as JavaScript's.
- In an owned module, a cut inside a character of `fill` moves back to its start, as `slice` does, so the result is valid text and can be up to three bytes shorter than `width`.
- A width beyond what one block holds stops the program as `repeat` does (`TOO_LARGE`).
- **Both arguments required**: a built-in method has a fixed list of parameters (`Method { params }`); a second arity is a change of the checker of its own. The one-argument form, `padStart(8)`, gives a diagnostic that writes `padStart(8, " ")`.
- **Not in this decision**: `padEnd` (the same function with one operand more; added in the same step if `padStart` lands, its own A/B otherwise), and `String(x)` (`x.toString()` exists; making `E0200` name it is a diagnostic's change).

**Checked by code before it was registered** (finding M003): the rule above, written twice in JavaScript, by UTF-16 units and by UTF-8 bytes with the cut moved back, gives `String.prototype.padStart`'s result on 100,000 random ASCII cases (widths from -5 to 24, fills of 0 to 3 characters), both ways. Its first version cut the bytes wrongly on a fill of two bytes and wrote a replacement character; the rule as written is the second. Four cases beyond ASCII are the reference, owned and managed:

| `s`    | `width` | `fill` | Owned (bytes) | Managed, JavaScript's |
| ------ | ------: | ------ | ------------- | --------------------- |
| `"ab"` |       5 | `"·"`  | `"·ab"`, 4    | `"···ab"`             |
| `"ab"` |       6 | `"·"`  | `"··ab"`, 6   | `"····ab"`            |
| `"é"`  |       4 | `"x"`  | `"xxé"`, 4    | `"xxxé"`              |
| `"ab"` |       7 | `"é·"` | `"é·ab"`, 6   | `"é·é·éab"`           |

## The options

- **p0. As today**: `pad2` by hand, or `repeat` and `+`.
- **p1, a runtime function**: `str_pad_start(s, width, fill) -> owned` in `buffers.wat`, one allocation of exactly the size; `padStart` in the managed module is JavaScript's own (`PERAS_PROTO_PAD=p1`).
- **p2, lowered into what exists**: the compiler writes p0's `repeat`, `slice` (for the cut) and `+` itself; no byte of runtime more, three allocations where the fill is cut, two otherwise (`PERAS_PROTO_PAD=p2`).
- **p3s, a string padded into the template**: p1, and when `padStart`'s result goes straight into a template or a `+`, a piece of its own in `template()` (`crates/perasc-ir/src/lower/format.rs`, `enum Piece`): its room is `max(width, s.length)`, the fill and `s` appended into the template's buffer by `str_pad_append`, no string of its own (`PERAS_PROTO_PAD=p3s`).
- **p3i, an integer's digits padded into the template**: p1, and `n.toString().padStart(w, f)` on an integer in a template writes the digits padded (`fmt_int_pad_len`, `fmt_int_pad_append`), as decision 0017 writes them unpadded, no string at all (`PERAS_PROTO_PAD=p3i`).
- **p3**: p3s and p3i together (`PERAS_PROTO_PAD=p3`). Each part is measured alone and both together (finding M043).

The managed module gets JavaScript's `padStart` under every option but p0; its only alternative, a helper of the glue, is not an option: it would be slower than the engine's own and grow the glue (F320).

## The estimate, before any prototype

From the code read and the IR printed above; a figure here is a sizing, one build on one machine, "not shown" under decision 0054's grid until this protocol measures it.

| Option | Files touched                                                                                                            | Lines, about                                       | Work, about      | Runtime bytes in a module that calls it                                                                                                                                                                                   |
| ------ | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| p1     | checker (2 lines), IR (`RuntimeFn`, 6), lowering (1), interpreter and `text` (20), `buffers.wat` (35 to 40), managed (1) | 70 of code, 80 to 120 of tests, docs in both langs | one session      | 200 to 400: at `cbc8b92`, `str_repeat`'s use measured 380 more than `toString()` alone (3,791 and 3,411 bytes, TLSF linked), `toUpperCase()`'s 191, `slice()`'s 247; `str_pad_start` reads two lengths more and cuts once |
| p2     | checker, lowering (30, a conditional and up to three operations)                                                         | 40 of code, the same tests                         | half a session   | none more than `repeat` and `slice`                                                                                                                                                                                       |
| p3s    | p1, and `format.rs`'s `Piece` (a variant, its room, its append), one runtime function                                    | p1 and 60 to 90                                    | one session more | p1's and 100 to 200                                                                                                                                                                                                       |
| p3i    | p1, and `format.rs`'s `Piece`, two runtime functions beside `fmt_int_len` and `fmt_int_append`                           | p1 and 60 to 90                                    | one session more | p1's and 100 to 200                                                                                                                                                                                                       |
| all    | a module that does not call `padStart`                                                                                   |                                                    |                  | 0, by pruning; `check-regression` must read every such module identical                                                                                                                                                   |

The compiler grows by the assembled functions (the allocator module holds every runtime function) and the checker's lines: a few hundred bytes for p1. Its speed is not expected to move: one name more in a `match`, one function more in a runtime already parsed once; `used_helpers`'s trap (F320) does not apply, `padStart` adds no helper to the managed glue. p3's pieces change the template's lowering, which the differential test does not see (M026): their tests are end to end.

## The floors first (finding M041)

Each floor is written by hand in Peras with the layout an option would have the compiler produce, its result the program's, byte for byte, committed in `bench/pad/` before any prototype:

- **W1's floor, p3i's layout**: the date written by four templates under `if`, one for each of `m < 10` and `d < 10`, the integers' digits written into the line's buffer and the `"0"` a piece of static text; no string of the month or the day.
- **W2's floor, p3s's layout**: the pads of each width and fill made once, before the loop, in an array, and each cell written `` `${pads[k]}${s}` ``, both lent into the row's buffer; no string of the padded cell.

p3i is built only if W1's floor takes at most 0.90 of p0's time, and p3s only if W2's floor does, the whole 95 % interval under 0.90; a floor that fails is the measure of its option, recorded, and the option is not built. p1 and p2 are built whatever the floors give: they bring the capability, and the floors do not bound them.

## The programs

Each written in TypeScript first, as a developer does, then translated into Peras under each option as decision 0046 translated, by `perasc check` runs until it builds; every version gives the TypeScript's result.

- **W1, dates** (`bench/pad/w1.peras`, `w1.ts`): 1,000,000 dates `yyyy-mm-dd` made from three `i32` drawn by decision 0046's generator, each line padded twice, `String(m).padStart(2, "0")` in TypeScript; the result the number of lines and a hash of their bytes, so that no string crosses to JavaScript in the loop. p0 is a `pad2(n: i32): String` as a user writes it.
- **W2, a table** (`bench/pad/w2.peras`, `w2.ts`): 100,000 rows of three cells read from an array of 64 words, padded to widths 8, 12 and 20, two with the fill `" "` and one with `"·"` (two bytes in UTF-8, cut at odd widths in an owned module); the result a hash. p0 is `fill.repeat(k / fill.length) + s` under `if (k > 0)`, which gives the cut rule's result for a fill of one character.
- **W3, the ledger** (`bench/next/ledger.peras`): `pad2(month)` written `month.toString().padStart(2, "0")`, the rest unchanged, against the version with `pad2` (p0) and `ledger.ts`, with decision 0046's inputs (`scripts/bench-next.mjs`: 20,000 lines). Its month is an `f64`: this is the float's case of the context, where p1 makes as many strings as p0.
- **Guarded, none may change**: every module of the repository by `check-regression`, none of which calls `padStart`.

## What is measured, registered now

The measure is made by a committed script, `scripts/bench-pad.mjs`, at a named commit; it writes `bench/pad/results.json`, with the commit, the machine, the versions of Node and Rust and every round's raw time, and `RESULTS.md` beside it (decision 0054, C1); every interval by `scripts/stats.mjs`. Its `--check` runs every line of the measure with one small round (finding M060). Every owned module is built by `target/release/perasc` of that commit, optimized, with the TLSF allocator, each option by its `PERAS_PROTO_PAD` (finding M029); the TypeScript by the same build as `scripts/bench-next.mjs`.

1. **Correctness, before any time is taken**: every version of every program gives the TypeScript's result, twice on one instance (finding M035), in both modes; the four reference cases above give their row in each mode; 100,000 random ASCII `(s, width, fill)`, widths from -5 to 24 and fills of 0 to 3 characters, give JavaScript's `padStart` in both modes, the owned module beside the interpreter's oracle; the differential test passes with `PERAS_DIFFERENTIAL_SEEDS=2000` under each option, its generator extended with `padStart` on strings of the program and on an integer's `toString()`, and fails with each option's runtime function broken on purpose (finding M015); no block is left alive or read after it is released, under the debug allocator (`__perasHeap.checkLeaks()`).
2. **The noise, first**: three A/A runs, p0 against itself at 21 rounds, on W1 and W2, each instance loaded in turn in each place (finding M061); the smallest detectable effect is the largest half-width of their 95 % intervals (decision 0054, C2). If it is more than 0.01, half the distance from 1 to the bound of 1.02 below, the rounds are raised until it is not, to 101 at most, and the number used is written here before the options are timed; if 101 rounds do not bring it under 0.01, the bound of 1.02 stays and an interval that straddles it gives "not shown".
3. **Speed**: in Node 24, in one process, p0, p0 again, each option built and each floor, the order alternating round by round, two calls of warm-up a version each round, nothing else running (decision 0054, G7). The ratio to p0 taken round by round, its median and 95 % interval by a bootstrap of 10,000 draws. W1 and W2 again in Chromium, a second engine (G10), which decides nothing alone. The managed module of W1 and W2 is timed against the TypeScript as a guard, which decides nothing: under p1, it calls the same function.
4. **CPU load**: the time a core is kept busy over each version's loop, `process.cpuUsage` over wall time, as decision 0012 measures it.
5. **Memory and bytes**: each module's size, raw and gzipped, under each option, by `check-regression`; the module's memory at the end of the loop, and the blocks left alive under the debug allocator, for every program timed.
6. **The compiler**: its time by `check-regression` (median ratio at most 1.05) and its size, under each option.
7. **Ease**: W1, W2 and W3 written in p0 and with `padStart`: lines, notions to learn beyond the TypeScript, errors met at each `perasc check` run, counted as decision 0046 counts them (`bench/next/ease/`).

## The criteria, registered now

An option is kept when all of these hold:

- **K1, correctness**: every result is the same, the reference cases and the random ones included; the differential test passes and fails when the option is broken; no block is left alive or read after it is released, on every program and test.
- **K2, ease**: W1, W2 and W3 with `padStart` meet no error of `padStart` or of `String`, and each is shorter than its p0, in lines; no notion is learned that the TypeScript does not have.
- **K3, speed**: W1, W2 and W3 each take at most 1.02 of p0's time, the upper end of the interval at most 1.02, the A/A control's interval containing 1: a user who writes as in TypeScript pays no more than one who pads by hand.
- **K4, bytes**: every module that does not call `padStart` is identical (`check-regression`, finding M038); a module that calls it grows by at most p1's 400 bytes, p2's nothing beyond `repeat` and `slice`, and 200 more for p3s or p3i each.
- **K5, memory**: at most 1.10 times p0's, or one page of 64 KiB more (finding M037).
- **K6, the compiler**: no slower than 1.05; its size reported, and its growth entered as an open finding the day the option lands (F231's rule).

An interval that straddles a threshold gives "not shown", never a pass (finding M001). Of the options kept, the one that adds fewest bytes to a module that calls it: p2, then p1, then p3s or p3i, then p3; a larger one is chosen only if it takes at most 0.90 of the smaller's time on W1 or W2, its whole interval under 0.90. If no option is kept, nothing lands and the decision records why.

**Expected, not deciding**: p1 on W1 makes a string of the digits and one of the pad, where p0's `pad2` makes one: p1 may fail K3 there, and p3i is what would pass it. On W3, a float's month, p1 makes as many strings as p0.

## What this cannot show, said now

- **One family of engines**: Node and Chromium are both V8; Firefox and WebKit are not run (G10 for V8 only).
- **The width's unit differs between the modes beyond ASCII**; this decision does not change it (decision 0056's), and the reference cases say how.
- **The one-argument form** is left to a change of the checker that gives built-in methods a default; its absence is a friction that stays.
- **W1 and W2 are of this decision's writing**; W3 is the only program written before it, and its pads are a small part of its time: K3 guards it, it is not expected to show a gain.

## Record

### A departure before any time is taken: W2's text against the TypeScript (2026-12-14)

The protocol asked every version of every program to give the TypeScript's result. W2 cannot, by the meaning it registers: its "·" column is padded by bytes in an owned module and by UTF-16 units in TypeScript, the difference the reference cases show. Written before any time was taken, `scripts/bench-pad.mjs` compares W2's owned versions with p0's text, whole, and p0's text with the TypeScript's on the ASCII columns, the first and the third, line by line; W1, all ASCII, is compared whole, its checksum too. This is the decision's own "cannot show", applied to W2; nothing else changes.

### The floors, measured (2026-12-14)

At `96a0c01`, by `node scripts/bench-pad.mjs` ([RESULTS.md](../../../bench/pad/RESULTS.md), [A/A](../../../bench/pad/AA.md), [Chromium](../../../bench/pad/RESULTS-chromium.md)); Intel Xeon at 2.10 GHz, 4 cores; Node 24.22.3; rustc 1.99.1; 21 rounds, the order alternating, two calls of warm-up a version each round; each floor's IR read before any time (neither makes a string of a pad), and every version's text checked first.

**The noise first**: three A/A runs, p0 against itself. The smallest detectable effect is 0.048 on W1 and 0.021 on W2, both under the 0.05 the floors' bound of 0.90 asks; each A/A interval contains 1. Neither is under the 0.01 K3's bound of 1.02 asks: the options' rounds are raised as step 2 says, before they are timed.

| Program     | Floor / p0, Node 24 (95 % interval) | A/A control            | Chromium 158, a second engine | Verdict                                   |
| ----------- | ----------------------------------- | ---------------------- | ----------------------------- | ----------------------------------------- |
| W1, dates   | 0.931 (0.927 to 0.963)              | 0.995 (0.969 to 1.027) | 0.918 (0.894 to 0.939)        | **fails**: the interval is not under 0.90 |
| W2, a table | 0.272 (0.266 to 0.273)              | 1.024 (0.983 to 1.066) | 0.256 (0.241 to 0.262)        | **passes**                                |

- **p3i is not built**, by the registered rule: with no string of the month or the day at all, W1 gains at most 7 %. The floor is p3i's measure. Where W1's time goes instead: the generator's arithmetic in `f64` and, at each line, `` out += `…` `` making the line a buffer of its own before appending it, the same in every version (finding F343, entered today).
- **p3s may be built**: with the pads lent into the row, W2 takes a quarter of p0's time; p0's `pad` makes a string by `repeat`, another by `+`, and the row copies it.
- **p1 and p2 are built whatever the floors give**, as registered; then the options are timed against p0 in the same rounds as the floors (finding M048).
- CPU over wall time is 0.99 to 1.00 for every version: one core, no thread. Memory at the end is the same for every version of a program in each engine.

### The noise for the options, before they are timed (2026-12-15)

At `12fc179`, the prototypes committed, by `node scripts/bench-pad.mjs --aa --rounds 101 --tag r101` ([AA-r101.md](../../../bench/pad/AA-r101.md)), Node 24: at 21 rounds the smallest detectable effect was 0.048 on W1, above the 0.01 that K3's bound of 1.02 asks; at 101 rounds, the most step 2 allows, it is **0.0043 on W1, 0.0071 on W2 and 0.0055 on W3**, each under 0.01. **The options are timed at 101 rounds.** W3's A/A control does not contain 1 in two of its three runs (0.995, 0.989 to 1.000; 0.995, 0.991 to 0.997; 0.991, 0.985 to 0.996): the instance loaded second is up to 1 % faster, finding M061's bias. K3 asks the control's interval to contain 1 in the options' own run; where it does not, the program's verdict on speed is "not shown", as registered, and the options' ratios are read beside the control's.

### The options, measured (2026-12-15)

At `5261981`, by `node scripts/bench-pad.mjs --rounds 101 --tag options` ([RESULTS-options.md](../../../bench/pad/RESULTS-options.md); [Chromium](../../../bench/pad/RESULTS-options-chromium.md); the noise, [AA-r101.md](../../../bench/pad/AA-r101.md)); Intel Xeon at 2.30 GHz, 4 cores; Node 24.22.3; Chromium 158; rustc 1.99.1; 101 rounds, the order alternating, two calls of warm-up a version each round. p3i was not built (its floor failed, above).

**Correctness first (K1), passed by every option**: before any time, the prototype's fixture under p1, p2 and p3s, built for release, gave its reference cases and 100,000 random cases of ASCII their text, alone and in a template, on the debug allocator with no block left alive, and its ASCII cases in a managed module; `crates/perasc-driver/tests/heap.rs` gives the same in the interpreter and in WebAssembly, and fails with each option broken on purpose (the runtime's cut, p2's slice, p3s's width); the differential test passes 2,000 seeds under each option, two statements of `padStart` in its generator, and fails at seed 2 with the runtime's cut broken; every version of W1, W2 and W3 gives p0's text twice on one instance, and W1's and W3's are the TypeScript's.

| Program                  | p1                         | p2                     | p3s                        | Floor        | A/A control            |
| ------------------------ | -------------------------- | ---------------------- | -------------------------- | ------------ | ---------------------- |
| W1, dates (integers)     | 1.115 (1.112 to 1.119)     | 1.158 (1.152 to 1.162) | 1.024 (1.021 to 1.029)     | 0.934        | 1.000 (0.996 to 1.003) |
| W2, a table              | **0.820** (0.818 to 0.822) | 1.041 (1.034 to 1.045) | **0.562** (0.560 to 0.563) | 0.273        | 1.000 (0.997 to 1.002) |
| W3, the ledger (floats)  | **0.999** (0.995 to 1.002) | 1.027 (1.024 to 1.031) | **0.996** (0.989 to 1.000) | –            | 1.000 (0.996 to 1.002) |
| Chromium 158: W1, W2, W3 | 1.121, 0.829, 0.989        | 1.151, 1.083, 1.013    | 1.026, 0.486, 0.988        | 0.926, 0.261 | 1.000, 0.997, 0.997    |

Ratios to p0's time in Node 24, median and 95 % interval; in bold, those whose whole interval is at most 1.02. Every control's interval contains 1 in this run.

- **K2, ease, passed by every option**: with `padStart`, W1 takes 34 lines of code against p0's 40, W2 29 against 36, W3 92 against 98; no error met at the first `perasc check` of each, under each option; the notions are the TypeScript's own (`padStart`, and `toString()` where TypeScript writes `String(x)`, as p0 already did). The ledger, as decision 0046 translated it, met `E0200` twice where `padStart` was missing.
- **K3, speed, failed by every option**: each takes more than 1.02 of p0's time on W1, p3s by the least, 1.024. On W1, `m.toString().padStart(2, "0")` makes the digits a string before padding them, where p0's `pad2` writes them into its one string; p3s removes the pad's own string, not the digits'. p3i, which would write the digits padded with no string, is the option the protocol expected to pass W1 (above), and it was not built: the floor's gate asked a gain of 10 % over p0 where K3 asks not to lose 2 % (finding M068). p2 also fails W2 and W3.
- **K4, bytes**: every module of the repository is identical under each option (`check-regression` against `673a506`: 416 compared, none larger or smaller). A module that calls `padStart` grows by: p1 361 bytes on W1 (within 400), 100 fewer on W2, 10 fewer on W3; p3s 153 bytes on W1, 312 fewer on W2, 146 fewer on W3; **p2 1,952 more on W1** and 2,888 on W2, failing K4.
- **K5, memory, passed by every option**: the same at the end of the loop for every version of a program, in each engine.
- **K6, the compiler**: no slower under any option (median ratios 1.005, 1.009, 1.004, each interval containing 1); **18,992 bytes larger** (5,242,424 to 5,261,416), the same binary for the three options, fifty times the estimate (finding M069).
- CPU over wall time is 1.00 for every version: one core, no thread.

### Verdict by the registered rule (2026-12-15)

**No option is kept**: each fails K3 on W1. By the rule registered, nothing lands, and `padStart` stays absent from Peras; the prototypes, behind `PERAS_PROTO_PAD`, are removed when the owner confirms this verdict, their code in git at `12fc179` and their figures here.

What the measure says beyond the verdict, for the owner, and not a verdict: p3s passes every criterion but K3 on W1, where it misses by 0.004 (1.024, 1.021 to 1.029); it takes 0.562 of p0's time on W2 and keeps W3 as it is. The option that would pass W1 is p3i, which the gate of finding M068 kept from being built. Two ways are the owner's to choose, each a departure from the protocol: build p3i and measure p3s with it, in the same rounds; or keep the verdict.

### A departure chosen by the owner: p3i built (2026-12-15)

The owner chose on 2026-12-15, after the verdict above ("Inscrit p3i"), to build p3i, which the floor's gate had kept from being built (finding M068). Registered here before any code:

- **What p3i covers**: in a template, `n.toString().padStart(width, fill)` with `n` an integer that the template already writes without a string (`Piece::Int` of `crates/perasc-ir/src/lower/format.rs`: every integer type but `u64`), written by one runtime function, `fmt_int_pad_append(out, n, width, fill)`, the digits padded into the template's buffer as `str_pad_append` pads a string; its room is the larger of `width` and `fmt_int_len(n)`. The sign is part of the text, as JavaScript's `String(-5).padStart(3, "0")` gives `"0-5"`. Anywhere else, `padStart` is p1's.
- **Each part alone and both together** (finding M043): p3i (p1 and the digits padded), and p3 (p3s and p3i), by `PERAS_PROTO_PAD=p3i` and `PERAS_PROTO_PAD=p3`.
- **The same rounds for every version** (finding M048): p0, p0 again, p1, p2, p3s, p3i, p3 and the floors, at 101 rounds, in Node 24 then in Chromium, by `scripts/bench-pad.mjs`; the figures above are kept, this run's are the ones the verdict reads.
- **The criteria do not change**: K1 to K6, the order of choice and its 0.90; K1's tests extended with integers padded in a template (negative ones, widths under and over the digits, an empty fill and one beyond ASCII), in the fixture and in the differential test's generator, each failing with p3i's runtime function broken on purpose.
- **Expected, not deciding**: on W1, p3i writes what W1's floor writes, 0.934 of p0's time; on W2 and W3, which pad no integer, p3i is p1 and p3 is p3s.
- **The compiler's growth is measured by building it** (finding M069), never estimated: `check-regression` under p3i and p3.

### p3i and p3, measured with every option (2026-12-15)

Built at `64464ae`, timed in the same rounds as p1, p2 and p3s, 101 rounds, the order alternating ([RESULTS-options-p3i.md](../../../bench/pad/RESULTS-options-p3i.md), every round in [results-options-p3i.json](../../../bench/pad/results-options-p3i.json); Chromium 158 as G10, [RESULTS-options-p3i-chromium.md](../../../bench/pad/RESULTS-options-p3i-chromium.md)). Before any time, the fixture's cases and 100,000 random cases gave their text under each option on the debug allocator with no block left alive, and its ASCII cases in a managed module. Time over p0's, median (95 % interval):

| Program, Node 24 | p1    | p2    | p3s   | p3i   | p3                         | Floor | p0 again (A/A)         |
| ---------------- | ----- | ----- | ----- | ----- | -------------------------- | ----- | ---------------------- |
| W1, dates        | 1.111 | 1.144 | 1.023 | 0.946 | **0.945** (0.944 to 0.947) | 0.931 | 1.000 (0.998 to 1.002) |
| W2, a table      | 0.783 | 1.029 | 0.540 | 0.791 | **0.539** (0.522 to 0.550) | 0.264 | 0.981 (0.939 to 0.989) |
| W3, the ledger   | 1.015 | 1.023 | 0.983 | 1.019 | **0.990** (0.980 to 0.999) | none  | 0.996 (0.983 to 1.005) |

| Program, Chromium 158 | p1    | p2    | p3s   | p3i   | p3                         | p0 again (A/A)         |
| --------------------- | ----- | ----- | ----- | ----- | -------------------------- | ---------------------- |
| W1, dates             | 1.072 | 1.171 | 1.005 | 0.942 | **0.942** (0.939 to 0.945) | 1.001 (0.999 to 1.004) |
| W2, a table           | 0.746 | 1.075 | 0.497 | 0.746 | **0.506** (0.502 to 0.508) | 0.982 (0.974 to 0.988) |
| W3, the ledger        | 1.010 | 1.006 | 0.986 | 1.003 | **0.971** (0.965 to 0.979) | 1.005 (0.997 to 1.009) |

- **p3 is the only option under 1.02 on all three programs in both engines**, and the only one whose interval stays under 1 on each: W1 0.945, W2 0.539, W3 0.990 in Node; 0.942, 0.506 and 0.971 in Chromium. p3i alone fails K3 on W3 in Node (1.019, its interval to 1.026); p3s alone fails it on W1 (1.023).
- **By the registered rule, speed is still not shown**: K3 asks that the A/A control's interval contain 1, and W2's does not, in Node (0.981, 0.939 to 0.989) nor in Chromium (0.982, 0.974 to 0.988). The second p0 is about 2 % faster than the first on W2, a program of 14 to 23 ms a round, where the bound asks 1 %: the order alternates, so the cause is not the order alone, and it is not measured. The verdict by the rule is that no option is kept.
- **Bytes**: under p3, W1's module is 5,713 bytes (p0's 5,729), W2's 5,861 (p0's 6,156), W3's 17,192 (p0's 17,321): each program written with `padStart` ships fewer bytes than the same program padded by hand.

### The owner's decision: p3 lands (2026-12-15)

On 2026-12-15 the owner accepted p3 despite W2's control ("Accepte p3 malgré le témoin de W2"). It is the owner's decision, not the rule's: the rule gives "not shown" for speed, and it is said so here. What is shown either way: K1 (correctness, below), K2 (every program shorter with `padStart`), K4 (below), K5 (memory the same on every program), and on W1 and W3, where the controls contain 1, p3 at 0.945 and 0.990 of p0's time.

**Landed**: `padStart(width, fill)` on a string, in owned and managed modules, with no environment variable. A call is the runtime's `str_pad_start`; in a template, a string's pad is written into the template's buffer (`str_pad_append`) and an integer's `toString()` padded as its digits with no string (`fmt_int_pad_append`). `fill` is required: `s.padStart(4)` is E0214, whose fix writes `, " "`. p1, p2, p3s and p3i are removed from the compiler with `PERAS_PROTO_PAD`, their figures kept above and their code in git (`64464ae`); `scripts/bench-pad.mjs` builds the compiler's p3 since.

**A growth of every module, found and closed before landing** (finding F355): `fmt_int_pad_append(out, n, width, fill)` took `(i32, i64, i32, i32) -> ()`, a signature no other function of the runtime has, and `link.rs` keeps the runtime's types whole, so 340 of 418 modules grew by 7 bytes, the bytes of that one type, `padStart` or not (`check-regression 673a506` under p1). The integer now comes last, `(out, width, fill, n)`, a signature the runtime has; `crates/perasc-runtime/tests/types.rs` checks `padStart`'s functions as it checked JSON's, and fails on the old order. The function is also written after `$sort64`, the first of that signature: written before it, it renumbered the runtime's types, and 340 modules changed at the same size.

**Correctness (K1)**: `pad_start_gives_the_registered_text` (the twenty reference cases and edges, a width of `-2147483648` among them, F344; 2,000 random cases in WebAssembly, 100 in the interpreter, nothing left on the heap) and the differential test with its three `padStart` statements, drawn by every seed since, at `PERAS_DIFFERENTIAL_SEEDS=2000`.

**`check-regression 673a506`** (the commit before the decision's first code; `main` at `40bc15d` already held the prototypes, merged with pull request #65, and the 7 bytes of F355): 418 modules compared, **every one identical**; the three `-pad` programs build now only; compile time 0.983 of before (0.861 to 1.135), median of 11 rounds; the compiler 5,242,424 → 5,258,760 bytes (+16,336). Against `40bc15d`, 340 modules are 7 bytes smaller and none larger.

**The compiler's growth** is an open finding, F356, as F231's rule asks: 16,336 bytes for the checker's method, three runtime functions and their lowering, about 300 lines.
