# 0070: Short strings held without a block of the heap

_French translation: [../../fr/decisions/0070-short-strings-without-a-block.md](../../fr/decisions/0070-short-strings-without-a-block.md)._

_Status: **open**: its floors pass, and the protocol of an option is the owner's to order. Protocol registered on 2026-12-11, before any time taken, prototype or measure, as the rule of the project asks; the floors written the same day, each giving its program's result. The floors measured on 2026-12-11 at `99ba2fe`: both pass, W2's at 0.223 of k0's time in Node 24 (0.237 in Chromium), W3's at 0.490 (0.491); an option may be designed, its protocol the owner's to order. It answers idea I030 and finding F220, started by the owner on 2026-12-11 ("On peut intercaler 2 ?"), between the steps of phase 7. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

What Peras does today, read before writing this (findings M019, M020):

- **Every string is a block of the heap.** A string is an `i32`, the address of a 16-byte header (length, capacity, the address of its bytes, the size of an element), allocated by the allocator and released at the end of its owner's scope (`crates/perasc-runtime/runtime/buffers.wat`). A short string already takes one allocation, not two: up to 256 bytes follow its header in the same block (`INLINE`, `INLINE_MAX`). Making one, copying one and releasing one are each a call into the allocator.
- **What it costs, by removal** (finding F220, `node scripts/profile-options.mjs` at `e63366c`, Node 24, 21 rounds): on decision 0028's W2, a row holding a short string made by a template, the string is 0.84 of the time: with no string in the row 0.164 of it, a literal in place of the template 0.711, the template alone 0.910. On W3, the names copied out of a map are 0.52 of the time; decision 0069 lends a value whose fallback is lent, which W3's template fallback is not, and W3 is unchanged by it.
- **What JavaScript does**: V8 keeps every string as an object of its own heap, short ones included; its speed on W2 and W3 comes from a nursery that allocates by a bump and frees by a scavenge, not from strings without objects. The managed module takes 0.12 to 0.36 of the owned module's time on these workloads (F220).
- **What others do**: a string held in its own handle when it is short, the "small string optimization", is in C++'s standard libraries (libc++ up to 22 bytes, libstdc++ up to 15) and in Rust's crates `smol_str` and `compact_str` (up to 23 or 24 bytes); it is cited here, never installed (the rule of the project).

## What a user has without it (finding M053)

The string as written, one block a string, the reference; or the bytes kept by hand in integers beside their length, which is each program's floor below: lines of shifts and masks, the text no longer a string, nothing of the string's methods. The unit a user meets is the time of the loop, in milliseconds, given beside every ratio.

## The floors first (finding M041)

Before any option is designed, each program's floor is written by hand in Peras, the short string's bytes in an `i64` and its length beside it, no block of the heap, its result the program's, byte for byte, committed in `bench/short/` with this protocol. It is the least a string held in its own handle could cost: it makes the bytes, copies a word where the string is copied, and reads the length; it pays none of the test an option would add to every string's operations (short or not), which the options' own measure would find. If no floor's interval reaches under the gain's bound below, no option is built, and the decision records the floors as its measure.

- **W2's floor** (`bench/short/w2-floor.peras`): the row's string, `r${i % 100}`, written into an `i64` as the template writes it, UTF-8, the first byte lowest.
- **W3's floor** (`bench/short/w3-floor.peras`): the map holds a structure of the word and the length for each name, `name${k}` (at most 7 bytes); a name read out of the map is a copy of the word; the fallback, `unknown ${id}`, longer than a word holds, keeps its block, as it would under such a representation.

## The programs

- **W2**, decision 0028's W2, every line good, as profiled for F220 (`bench/short/w2.peras`, a copy of `bench/options/profile/w2v0.peras`): 1,000,000 rows, each holding a short string made by a template, its length read.
- **W3**, decision 0069's W3 (`bench/short/w3.peras`, a copy of `bench/lend/w3.peras`): 1,000,000 lookups in a map of 900 short names, found nine times in ten, the name copied out; its fallback a template.
- **For the options, said now and not timed by the floors**: a program of long strings, which an option slows by its test and never speeds (decision 0069's W4 appends labels into a text that grows); decision 0014's dashboard; the ledger; every module of the repository by `check-regression`.

## The options, said now and built only if a floor passes

- **k0, a block a string**: today's layout, the reference.
- **k1, a short string in the handle**: a string of at most N bytes held in the value itself, a bit of the handle saying which; every operation on strings tests it first. Its layout (an `i32` handle holding 3 bytes, an `i64` holding 7, or a wider value), N and what crosses to JavaScript are chosen after the floors, by a protocol of their own written in this decision's record before any prototype.
- **Not built, said now**: strings counted and shared (decision 0032's `Rc` gives that to whoever asks; it changes every string's release, not its allocation); an arena for a loop's strings (decision 0043 measured arenas and did not keep them; they may come back with `@frame`).

## What is measured, registered now

The measure is made by a committed script, `node scripts/bench-lend.mjs --set short`, at a named commit; it writes `bench/short/results.json`, with the commit, the machine, the versions of Node and Rust and every round's raw time, and `RESULTS.md` beside it (decision 0054, C1); every interval by `scripts/stats.mjs`.

1. **Correctness, before any time is taken**: each floor gives its program's result twice on one instance, at 10,000 and 1,000,000, in each engine.
2. **The noise, first**: `--aa`, three A/A runs, k0 against itself, at 21 rounds; the smallest detectable effect is the largest half-width of their 95 % intervals (decision 0054, C2). If it is more than half the distance from 1 to the gain's bound, 0.10 for 0.80, the rounds are raised until it is not, and the number used is written here before the floors are timed.
3. **Speed**: in Node 24, in one process, k0, k0 again and the floor, the order alternating round by round, two calls of warm-up a version each round, nothing else running (decision 0054, G7). The ratio to k0 taken round by round, its median and 95 % interval by a bootstrap of 10,000 draws. The same in Chromium (`--browser chromium`), a second engine (G10), which decides nothing alone.
4. **CPU load**: `process.cpuUsage` over wall time in Node, as decision 0012 measures it.
5. **Memory and bytes**: each module's size, raw and gzipped; memory at the end of the loop (a floor with no heap reads 0).
6. **Ease**: the floor's lines against the program's, counted; what an option would save a user is the floor's lines, since an option changes nothing a user writes.

## The criteria, registered now

The floors pass, and an option may be designed, when:

- every floor gives its program's result, in both engines;
- W2's or W3's floor takes at most 0.80 of k0's time in Node 24, the whole 95 % interval under 0.80, the A/A control's interval containing 1.

An interval that straddles 0.80 gives "not shown", never a pass (finding M001). The criteria of an option itself (every program and guarded module at most 1.02, no module larger but those measured faster, memory at most 1.10 times or one page more, the compiler at most 1.05) are those of decision 0069, written again in the option's protocol before it is built.

## What this cannot show, said now

- **A floor pays no test**: an option tests every string's form at each operation; the floor shows what removing the block gains, not what the test costs. A floor that passes by little may give an option that does not.
- **One family of engines**: Node and Chromium are both V8; Firefox and WebKit are not run (G10 for V8 only).
- **Two programs of short strings**, chosen because F220's profile found the cost there; a real application whose strings are long would gain nothing and pay the test.

## Record

### The floors, measured (2026-12-11)

`node scripts/bench-lend.mjs --set short --aa`, then `--set short`, then both again with `--browser chromium --tag chromium`, at `99ba2fe`, Intel Xeon at 2.10 GHz, 4 cores, Node 24.22.3 and Chromium 158.0.8127.36, 21 rounds, nothing else running ([AA.md](../../../bench/short/AA.md), [RESULTS.md](../../../bench/short/RESULTS.md), [AA-chromium.md](../../../bench/short/AA-chromium.md), [RESULTS-chromium.md](../../../bench/short/RESULTS-chromium.md), every round in their JSON). Every version gave k0's result twice at 10,000 and 1,000,000 in each engine before any time was taken.

**The noise first**: the smallest detectable effect at 21 rounds is 0.016 on W2 and 0.024 on W3 in Node, 0.041 and 0.015 in Chromium, each under the 0.10 the protocol allows; the rounds stay 21.

Each version against k0 (the reference, named l0 in the script's tables), median (95 % interval):

| Program | Engine   | k0, ms | k0 again               | Floor                      | Floor, ms | Bytes, k0 / floor | Memory, k0 / floor |
| ------- | -------- | -----: | ---------------------- | -------------------------- | --------: | ----------------- | ------------------ |
| W2      | Node 24  |  26.71 | 0.997 (0.987 to 1.003) | **0.223** (0.217 to 0.225) |      5.93 | 3,803 / 314       | 64 KiB / none      |
| W2      | Chromium |  25.89 | 0.996 (0.985 to 1.016) | **0.237** (0.233 to 0.238) |      6.09 | 3,803 / 314       | 64 KiB / none      |
| W3      | Node 24  |  45.46 | 0.996 (0.978 to 1.004) | **0.490** (0.483 to 0.508) |     22.64 | 6,257 / 6,399     | 128 KiB / 128 KiB  |
| W3      | Chromium |  45.13 | 1.009 (0.997 to 1.014) | **0.491** (0.475 to 0.496) |     22.29 | 6,257 / 6,399     | 128 KiB / 128 KiB  |

CPU over wall time 1.00 for every version in Node (not read in Chromium).

**Against the criteria**: every floor gives its program's result in both engines; W2's floor takes 0.223 of k0's time in Node 24 and W3's 0.490, each whole interval under 0.80, the A/A control's interval containing 1 on both. **Both floors pass**: an option holding short strings without a block may be designed, by a protocol of its own written here before any prototype.

**What the figures show, and do not**:

- **W2's floor is near the profile's bound**: F220's profile put W2 with no string in its row at 0.164; the floor, which still makes the bytes, is at 0.223. Its module holds no allocator at all, 314 bytes against 3,803, because nothing in it allocates; an option keeps the allocator for other strings and adds its test to every operation on a string, neither of which the floor pays (said in the protocol). The gap between 0.223 and the bound of 0.80 is wide enough that a test costing several times the block it saves would still leave room; how much room is the option's own measure.
- **W3's floor halves the time**, the names copied out of the map now words; its fallback keeps its block. It reaches W3 as written, which decision 0069 could not (its fallback is a template).
- **Ease**: the floors are what a user writes today to get this: W2's 31 lines of code against 21, W3's 40 against 13, with shifts and masks and the text no longer a string; an option would give it with no line changed.
- **What the next protocol must settle first**: the layout (an `i32` handle holds at most 3 bytes, too few for W3's names of 5 to 7; an `i64` handle changes every string's value type in the IR, the runtime and the glue), the cost of the test on long strings (decision 0069's W4, the dashboard, the ledger) and what a short string becomes when it crosses to JavaScript (decision 0065's s3b).
