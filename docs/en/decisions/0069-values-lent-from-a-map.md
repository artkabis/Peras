# 0069: A value read from a map, lent rather than copied

_French translation: [../../fr/decisions/0069-values-lent-from-a-map.md](../../fr/decisions/0069-values-lent-from-a-map.md)._

_Status: protocol registered on 2026-12-10, before any floor, prototype or measure, as the rule of the project asks; the floors measured on 2026-12-10 at `e63f828`, each under 0.80 (W3 0.535, W4 0.682, W5 0.465): the options may be built. Built as l1a and l2a, a lend only when the fallback is itself lent (a departure the owner chose), and measured on 2026-12-10 at `8389a33`: l2a passes every criterion, l1a's gain is not shown (its A/A control misses 1 on W3le); the rule registered would choose l2a too, 0.425 of l1a's time on W3l, 0.43 of l0's on W3l, W3le and W5 in Node 24, 0.40 in Chromium. Landed on 2026-12-10, the owner's go: l2a is the compiler's behaviour, `PERAS_PROTO_LEND` removed. It answers idea I029 and finding F220, started by the owner on 2026-12-10 ("Oui"). Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

What Peras does today, read before writing this (findings M019, M020):

- **`m.get(k).unwrapOr(fallback)` copies the value it finds.** Decision 0017's step 2 lowers it as one lookup, the value read where it is and copied once (`map_get_or`, `crates/perasc-ir/src/lower/maps.rs`): a string or an array is cloned out of the entry (`BufOp::Clone`) and released at the end of its scope, because the map keeps its own. The fallback is made only when the key is missing.
- **The copy is the same in an expression and in a binding.** `total + names.get(id).unwrapOr(…).length`, the value never named, builds a module 6 bytes smaller than the same with `const label = …`, and takes the same time (70.5 against 69.1 ms in one run of 15 rounds, a probe of 2026-12-10, not a measure under this protocol).
- **What it costs, by removal** (finding F220, `node scripts/profile-options.mjs` at `e63366c`, Node 24, 21 rounds): on decision 0028's W3, a million lookups in a map of 900 strings found nine times in ten, the copy is 0.52 of the time: with lengths in the map in place of the strings, 0.480 (0.467 to 0.495); the lookup alone, 0.412; the managed module, 0.269.
- **A user can avoid it today, by hand**: an index from the key to a position in an array, the element read in place (`labels[at].length`, which does not copy). On W3 it took 31.2 ms against 52.8 for W3 as written, about 0.59, in one run of 15 rounds (a probe of 2026-12-10). Binding the element, `const label = labels[at]`, is refused (E0209): an element is moved or copied with `.copy()`, never lent to a name.
- **Lent values exist in Peras already**: a literal only read is lent from a static header and never copied (decision 0016, finding F211); a parameter that is not `sink` borrows its argument. A value read from a map would be lent the same way, for as long as nothing can change the map.
- **What a lend risks**: a write to the map (`set`, `delete`, `clear`) may move or release the entry, and a lend kept past it would read freed memory, in silence in production. Every option is judged first on that.

## What a user has without it (finding M053)

Two ways: the copy, as written (`m.get(k).unwrapOr(…)`), the reference; or the index and the array written by hand, which is each program's floor below and costs lines, a second structure kept in step with the map, and the fallback written in a branch. The unit a user meets is the time of the loop, in milliseconds, given beside every ratio.

## The options

- **l0, the copy**: today's lowering, the reference.
- **l1, lent within one expression**: the value found is lent when `m.get(k).unwrapOr(f)` is read inside the expression that contains it and goes no further: a field, `.length`, a comparison, a concatenation, a template, an argument to a parameter that borrows. The fallback, when made, is released after the expression, as a copy is today. Nothing can write the map inside one expression but a call, and a call that takes the map (`inout` or `sink`) or that is not a function of the module's own makes the lowering copy as l0 does.
- **l2, lent to a binding**: l1, and a `const` bound to `m.get(k).unwrapOr(f)` is lent when every use of it until the end of its scope is a read as above, and no statement between the binding and its last use writes the map, passes it `inout` or `sink`, or calls a function that is not the module's own; a flag set when the fallback was made says what to release. A `let`, or a binding passed `sink`, copies as l0.
- **Not built, said now**: a string shared by a count (decision 0032's `Rc` already gives that contract to whoever asks for it; making every string counted changes the layout of all of them, idea I030's ground, not this one's); a lend across a call (it needs to know what each function may write, a pass of its own); `get` returning a view the user names as one (a change of the language, which l1 and l2 do not make).

## The floors first (finding M041)

Each program's floor is written by hand in Peras with the index and the array, the element read in place, its result the program's, byte for byte, committed before any measure in `bench/lend/`. It is the least the options can cost, and also what a user writes today; if no floor's interval reaches under the gain's bound below, no option is built, and the decision records the floors as its measure.

## The programs

- **W3**, decision 0028's lookup with a string fallback (`bench/options/profile/w3v0.peras`): the value's length read, a binding (`const label`). l1 reaches it once written as one expression, which the program also gives (W3e).
- **W4, labels**, written for this decision (`bench/lend/w4.peras`): a map of 200 keys to their labels, as a page's translations are kept, and 1,000,000 lines each made of two labels and a number in a template; the labels read, never kept. One label in twenty is missing and falls back to its key.
- **W5, records**, written for this decision (`bench/lend/w5.peras`): a map from an id to a structure of a name and a price, 1,000,000 reads of the price and the name's length; the structure's string is what would be copied.
- **Guarded, none may be slower**: decision 0014's dashboard (`bench/data/dashboard.peras`), whose `pairs.get(key).unwrapOr(…)` is changed and set back and must keep its copy; the ledger (`bench/next/ledger.peras`); every module of the repository by `check-regression`.

## What is measured, registered now

The measure is made by a committed script, `scripts/bench-lend.mjs`, at a named commit; it writes `bench/lend/results.json`, with the commit, the machine, the versions of Node and Rust and every round's raw time, and `RESULTS.md` beside it (decision 0054, C1); every interval by `scripts/stats.mjs`.

1. **Correctness, before any time is taken**: every version gives l0's result twice on one instance; the differential test passes with `PERAS_DIFFERENTIAL_SEEDS=2000` under each option, its generator extended with maps of strings read and written in one scope, and fails with each option broken on purpose (finding M015): a lend kept across a `set`, under l2, must be caught. Tests that a write to the map, a `sink` of it and a call to a function that is not the module's own each make the lowering copy, on both allocators, the debug allocator's use-after-free check included.
2. **The noise, first**: three A/A runs, l0 against itself, at 21 rounds; the smallest detectable effect is the largest half-width of their 95 % intervals (decision 0054, C2). If it is more than half the distance from 1 to the gain's bound, 0.10 for 0.80, the rounds are raised until it is not, and the number used is written here before the options are timed.
3. **Speed**: in Node 24, in one process, l0, l0 again, l1, l2 and the floor, the order alternating round by round, two calls of warm-up a version each round, nothing else running (decision 0054, G7). The ratio to l0 taken round by round, its median and 95 % interval by a bootstrap of 10,000 draws. W3 and W4 again in Chromium, a second engine (G10), which decides nothing alone.
4. **CPU load**: the time a core is kept busy over each version's loop, `process.cpuUsage` over wall time, as decision 0012 measures it.
5. **Memory and bytes**: each module's size, raw and gzipped, under each option, by `check-regression`; memory at the end of the loop, and the blocks left alive under the debug allocator, for every program timed.
6. **The compiler**: its time by `check-regression` (median ratio at most 1.05) and its size, the pass in it.
7. **Ease**: what a user writes does not change under l1 or l2; the floor's lines against the program's say what the options save a user, counted.

## The criteria, registered now

An option is kept when all of these hold:

- every result is the same, the differential test passes and fails when the option is broken, and no block is read after it is released, under the debug allocator, on every program and test;
- W3 or W4 takes at most 0.80 of l0's time, the whole 95 % interval under 0.80, the A/A control's interval containing 1;
- every other program timed, and the guarded ones, at most 1.02 of l0's time, the upper end of the interval at most 1.02;
- no module is larger, but those whose time is measured faster, each named with its interval entirely under 1 (finding M038);
- memory at most 1.10 times l0's or one page of 64 KiB more (finding M037);
- the compiler no slower than 1.05.

An interval that straddles a threshold gives "not shown", never a pass (finding M001). Of the options kept, the one that lends in fewer places: l1 before l2, unless l2 takes at most 0.90 of l1's time on W3 or W4, its interval under it.

## What this cannot show, said now

- **One family of engines**: Node and Chromium are both V8; Firefox and WebKit are not run (G10 for V8 only).
- **The programs are small and of this decision's writing**, but W3: a real application whose lookups are read-only is not in the repository; the dashboard is its nearest, and it changes what it reads.
- **A lend's safety is shown by tests and the differential test**, not proved; an option that relies on a rule the tests do not reach is not kept.

## Record

### The floors, measured (2026-12-10)

`node scripts/bench-lend.mjs --aa`, then `node scripts/bench-lend.mjs`, at `e63f828`, Intel Xeon at 2.10 GHz, 4 cores, Node 24.22.3, 21 rounds, nothing else running ([AA.md](../../../bench/lend/AA.md), [RESULTS.md](../../../bench/lend/RESULTS.md), every round in their JSON). Every version gave l0's result twice at 1,000 and 1,000,000 before any time was taken.

**The noise first**: the smallest detectable effect at 21 rounds is 0.024 on W3 and W3e, 0.020 on W4 and 0.014 on W5, the largest half-width of three A/A runs, under the 0.10 the protocol allows; the rounds stay 21.

| Program | l0, ms | l0 again, / l0 (95 %)  | Floor, / l0 (95 %)         | Floor, ms | Bytes, l0 / floor |
| ------- | -----: | ---------------------- | -------------------------- | --------: | ----------------- |
| W3      |  49.22 | 1.012 (0.984 to 1.038) | **0.535** (0.524 to 0.540) |     26.32 | 6,257 / 6,415     |
| W3e     |  48.65 | 0.992 (0.974 to 1.010) | **0.525** (0.520 to 0.542) |     25.70 | 6,251 / 6,415     |
| W4      |  67.91 | 1.001 (0.988 to 1.028) | **0.682** (0.669 to 0.695) |     46.74 | 6,769 / 7,028     |
| W5      |  42.50 | 1.005 (0.977 to 1.011) | **0.465** (0.460 to 0.474) |     19.59 | 6,316 / 6,439     |

Memory is l0's under every floor (64 or 128 KiB); CPU over wall time 1.00.

- **Every floor is under the gain's bound of 0.80**, its whole interval with it: the options are worth building (finding M041). What a copy costs is 0.32 to 0.54 of the loop's time, the least on W4, where each label is also appended to the text.
- **The floors are what a user writes today**: an index and an array beside the map, kept in step with it, and the fallback in a branch; 6 lines more a program, and a module 123 to 259 bytes larger. The options would give the same without a line changed.

### A departure before any option is timed: l1a and l2a (2026-12-10)

l1 and l2 as registered cannot be built without a change to the IR's rules, said here before any time is taken. Their value is the one inside the map, lent, or a fallback the lowering makes, owned: one variable that holds a block on one path and not on the other. The release verifier (`own.rs`) refuses it, rightly: an owned local must hold its block on every path that meets or on none; and only a parameter may be a borrowed local, so the value cannot be named either. A flag that says what to release, as l2 planned, is a new kind of local the verifier would have to learn.

The owner chose, on 2026-12-10, to build first the case that needs no such change: **a lend only when the fallback is itself lent**, a literal, a variable or a structure built of them. Both sides are then lent, and the lowering reads them through one new function of the runtime, `map_value_or_h(map, entry, slot, fallback)`, the buffer inside when the entry exists, else the fallback, re-read at each use; a scalar of the value is chosen once. The options timed become:

- **l1a**: l1 restricted to such fallbacks, within one expression (`PERAS_PROTO_LEND=l1a`);
- **l2a**: l1a, and a `const` bound to such a read (`PERAS_PROTO_LEND=l2a`);
- l1 and l2 for any fallback stay unbuilt; a fallback made by the program, as W3's template or W4's copy, keeps the copy under both.

The rule that keeps a lend valid is l2's, applied to both: nothing from the read to the end of the function changes or moves the map, the key's variables or the fallback's (the ownership analysis's `mutations` and `moves`, as decision 0032's shared values are lent). Inside one expression, the checker already refuses any change of a map an argument reads (E0207, `joined(m.get(k).unwrapOr("x"), touch(&m, k))`), so l1a cannot be broken by a change within its expression.

**Programs added, written before any time**: W3 and W4 make their fallback (a template, a copy), so neither option reaches them. W3l (`bench/lend/w3l.peras`) is W3 with the literal fallback `"unknown"`, bound to a `const` (l2a's case); W3le (`w3le.peras`) is the same read inside one expression (l1a's); their floor (`w3l-floor.peras`) is W3's with the same literal. W5's fallback, `Product("none", 0)`, is a structure of literals: l2a reaches it. The criterion's "W3 or W4" reads "W3l or W3le" for this departure, the registered program with the one change that lets an option reach it; W5 keeps its registered role, at most 1.02 of l0's time. A look was taken before this was written, said here so that it is not taken for a measure (finding M066): nine rounds of one process with no A/A, W5 and W3l under l2a at 0.60 and 0.58 of l0; it decides nothing.

**Correctness, checked before any time** (measure 1 of the protocol):

- the fixture `crates/perasc-driver/tests/fixtures/lend.peras`, twelve functions: five `lent_` ones lent where their option reaches (a `const`, an expression, a variable as fallback, a structure, a read after a `set` in a loop), seven `copied_` ones that keep the copy (`set`, `delete`, `clear`, a `sink` of the map, the map reassigned, the fallback changed, a template), each at seven sizes, in WebAssembly on the debug allocator and in the interpreter, nothing left alive (`a_value_read_from_a_map_is_lent_only_where_nothing_changes_it`); with the rule broken on purpose (every lend kept), each `copied_` function gives a wrong value and the test fails;
- the differential test, its generator extended with two maps filled before the loop and read with lent fallbacks, and a statement that writes one of them between the read and the use. Its oracle is the lowered IR, which a lend kept too long changes alike on both sides (finding M026): broken on purpose, it passed. A test is added, `lent_programs_compute_what_copied_ones_do`, which compares every program under the option with the same program under l0, run again in a child process; with l2a's rule broken it fails (seed 8), and with l1a's read broken in the interpreter it fails (seed 6);
- the debug allocator does not stop a read of a released block's length: it reads its poison (finding F331); a lend kept too long is caught by the values, not by a trap.

Extending the generator found a bug of the compiler under l0, F330, fixed in the same change: a variable moved into a lazy fallback, `m.get(k).unwrapOr(Pair(name, 0))`, was moved on the fallback's path only, and the verifier refused the module.

`bench-lend.mjs` builds l1a and l2a under `--options`, and under `--check` too, so the CI checks the options' results on every program.

### The options, measured (2026-12-10)

`node scripts/bench-lend.mjs --aa --only w3l,w3le --tag lit`, then `--options --tag options`, then both again with `--browser chromium` on W3l and W3le, at `8389a33`, Intel Xeon at 2.10 GHz, 4 cores, Node 24.22.3 and Chromium 158.0.8127.36, 21 rounds, nothing else running ([AA-lit.md](../../../bench/lend/AA-lit.md), [RESULTS-options.md](../../../bench/lend/RESULTS-options.md), [AA-lit-chromium.md](../../../bench/lend/AA-lit-chromium.md), [RESULTS-options-chromium.md](../../../bench/lend/RESULTS-options-chromium.md), every round in their JSON). Before any time: the differential test passed at 2,000 seeds under l0, l1a and l2a, its three tests each (1,394 to 1,540 s); every version gave l0's result twice at 1,000 and 1,000,000 in each engine.

**A departure, a run kept with its flaw**: the first run of the Node part was made in Node 22.23.5, the background shell having not been given the newest Node; the protocol names Node 24. It is kept as it was ([RESULTS-options-node22.md](../../../bench/lend/RESULTS-options-node22.md), [AA-lit-node22.md](../../../bench/lend/AA-lit-node22.md)) and the part run again in Node 24, which the verdict reads. It said the same: W3l under l2a 0.560, W3le under l1a 0.550, W5 under l2a 0.643, every module unchanged within its noise.

**The noise first**: the smallest detectable effect at 21 rounds is 0.018 on W3l and 0.016 on W3le in Node, 0.016 and 0.020 in Chromium; W3, W3e, W4 and W5 keep the floors' 0.024, 0.024, 0.020 and 0.014. The rounds stay 21.

In Node 24, each version against l0, median (95 % interval):

| Program | l0, ms | l0 again               | l1a                        | l2a                        | Floor                  | Bytes, l0 / l1a / l2a |
| ------- | -----: | ---------------------- | -------------------------- | -------------------------- | ---------------------- | --------------------- |
| W3      |  50.28 | 1.000 (0.991 to 1.021) | 0.996 (0.979 to 1.010)     | 0.997 (0.982 to 1.014)     | 0.550 (0.529 to 0.554) | 6,257 / same / same   |
| W3e     |  50.81 | 0.982 (0.957 to 0.997) | 0.984 (0.961 to 1.014)     | 1.000 (0.986 to 1.013)     | 0.529 (0.518 to 0.538) | 6,251 / same / same   |
| W3l     |  50.11 | 1.001 (0.997 to 1.040) | 1.004 (0.988 to 1.013)     | **0.426** (0.414 to 0.437) | 0.454 (0.448 to 0.458) | 6,168 / 6,168 / 6,147 |
| W3le    |  49.49 | 1.018 (1.014 to 1.029) | **0.429** (0.419 to 0.435) | **0.428** (0.419 to 0.434) | 0.460 (0.455 to 0.466) | 6,162 / 6,147 / 6,147 |
| W4      |  72.41 | 0.997 (0.972 to 1.017) | 0.993 (0.956 to 1.014)     | 0.979 (0.962 to 0.996)     | 0.699 (0.686 to 0.709) | 6,769 / same / same   |
| W5      |  43.11 | 0.992 (0.984 to 1.008) | 1.007 (0.986 to 1.013)     | **0.432** (0.425 to 0.451) | 0.460 (0.445 to 0.469) | 6,316 / 6,316 / 6,289 |

In Chromium: W3l, l1a 0.989 (0.978 to 0.999), l2a **0.399** (0.387 to 0.405), floor 0.418; W3le, l1a **0.413** (0.399 to 0.417), l2a **0.400** (0.391 to 0.412), floor 0.427; l0 against itself 0.978 and 1.007.

Memory is l0's under every option (64 or 128 KiB); CPU over wall time 1.00 in Node (not read in Chromium).

`node scripts/check-regression.mjs 2ea0402 PERAS_PROTO_LEND=l1a`: 387 modules compared, none larger, 2 smaller (W3le, 62 bytes under each allocator); compiler time 1.009 (0.951 to 1.068); `PERAS_PROTO_LEND=l2a`: none larger, 6 smaller (W3l, W3le and W5, 62 to 74 bytes); time 0.984 (0.877 to 1.050). The compiler is 16,776 bytes larger, both options and F330's fix in it. The dashboard and the ledger, guarded, are identical modules under both, which the protocol counts at 1.000.

**Against the criteria**:

- the same results everywhere, the differential test passing and failing when broken (l2a's rule, seed 8; l1a's read, seed 6), nothing left alive under the debug allocator: both options;
- W3l or W3le at most 0.80 of l0, the whole interval under it, the A/A control's interval containing 1: **l2a on W3l in Node 24** (0.426, its control 1.001, 0.997 to 1.040). On W3le the control misses 1, 1.018 (1.014 to 1.029) in Node and 1.007 (1.001 to 1.025) in Chromium, and on W3l in Chromium, 0.978 (0.955 to 0.985): there the gain, 0.40 to 0.43, is far beyond the control's drift, but the line asks the control to contain 1, so W3le shows nothing by the letter (finding M001). **l1a, whose only program is W3le, has its gain not shown**; l2a's is shown by W3l;
- every other program at most 1.02, the upper end included: both; a program an option does not reach is an identical module, and its intervals are the A/A's (W3e under l1a reaches 1.014, its A/A 0.997);
- no module larger, those smaller timed faster with their interval under 1: both;
- memory: identical; the compiler: 1.009 and 0.984.

**l2a passes every criterion; l1a passes all but the gain, not shown by the letter.** The rule registered to choose between two options kept gives the same answer: l1a, unless l2a takes at most 0.90 of l1a's time on the registered program, its interval under it. On W3l, l2a takes **0.425 of l1a's time (0.423 to 0.430)**, round by round, and 0.400 in Chromium; on W5, 0.429; on W3le, where both lend, 1.006 (0.997 to 1.013). **l2a is the option the measure chooses.**

What it gives a user: a value read from a map with a literal, a variable or a structure of them as its fallback, `const p = products.get(id).unwrapOr(Product("none", 0))`, costs what the index and the array written by hand cost, 0.43 to 0.46 of the copy's time in Node 24, without a line changed; the floor's 6 lines and its second structure kept in step are no longer needed for it. A fallback the program makes, a template or a copy, keeps the copy: W3 and W4 gain nothing, and finding F220 stays open for them.

The decision lands when the owner says so: l2a made the compiler's behaviour, the variable and l1a's separate path removed, `check-regression` run again without an option.

### l2a lands (2026-12-10)

The owner said on 2026-12-10 to land it if everything was green and it was an advance. The CI of `8389a33`, the prototypes and the script, passed every job but `conventional-title`, which reads the pull request's title, not the code.

- **What lands**: a value read from a map whose fallback is a literal, a variable or a structure of them is lent, within one expression or bound to a `const`, when nothing from the read to the end of the function changes or moves the map, the key's variables or the fallback's (`map_get_lent` and `lent_map_local` in `crates/perasc-ir/src/lower/maps.rs`, the runtime's `map_value_or_h`). `PERAS_PROTO_LEND` is removed; l2a holds l1a's case, a read inside one expression, so no path of l1a's alone remains. `bench-lend.mjs` loses `--options`: its "l0" is today's compiler, which lends; the options' figures stay in [RESULTS-options.md](../../../bench/lend/RESULTS-options.md), their code in git at `abe0722`.
- **The tests without the option**: the fixture's test asserts that every `lent_` function lends and every `copied_` one copies, against the copy's results written in the test. The differential test's comparison with l0 has no l0 left to run; its statement that writes a map between the read and the use now checks itself, dividing by zero when the value read is no longer the one found, which stops the oracle: with the rule broken on purpose (every lend kept), it fails at seed 8.
- **`node scripts/check-regression.mjs 2ea0402`**, no option: 387 modules compared, none larger, 6 smaller (W3l, W3le and W5, 62 to 74 bytes under each allocator), every other module identical; the compiler's time 0.993 (0.959 to 1.048); the compiler 16,816 bytes larger than at `2ea0402`, the lend and F330's fix in it.

F220 stays open for a fallback the program makes; idea I029 is done for a lent fallback.
