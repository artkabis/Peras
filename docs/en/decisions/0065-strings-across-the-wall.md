# 0065: Strings across the wall between JavaScript and WebAssembly

_French translation: [../../fr/decisions/0065-strings-across-the-wall.md](../../fr/decisions/0065-strings-across-the-wall.md)._

_Status: protocol registered on 2026-12-07, before any prototype and any measure, as the rule of the project asks; prototypes s1 to s3 and s3b built and the workloads X1 to X5 written on 2026-12-07, nothing measured yet. It answers finding F318 and starts idea I005, chosen by the owner on 2026-12-07, whose aim is strings handled as fast as JavaScript, or faster where it can be. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

What is known, read before writing this (findings M019, M058, M059):

- **How a string crosses today**, read in the glue `perasc-codegen-wasm` writes (`crates/perasc-codegen-wasm/src/lib.rs`, `$toStr`, `$bytesStr`, `$readStr`, `$takeStr`): a string given to an exported function is copied as UTF-8 into a block the runtime allocates (`buf_new`), through a `DataView` and a `Uint8Array` made at each call and `TextEncoder.encodeInto`, with room for one byte a character and an eighth more, then three bytes a character left if that was not enough; the block is released after the call (`buf_release`) unless the parameter is `sink`. A string given back is read through a new `DataView` and `Uint8Array` and a fatal `TextDecoder`, then released.
- **What it costs, profiled by removing** (finding F318, Node 24, a Xeon at 2.30 GHz): `len(s)`, which returns `s.length`, 185 to 190 ns a call on 8 or 64 ASCII characters, where JavaScript's `s.length` takes 6 and a call with an integer 7; the two views made at each call about 100 ns of it; kept while the memory does not grow, 92 to 94 ns. On 64 accented characters, 385 to 460 ns, encoded in two rounds; 150 with room for three bytes a character. `echo(s)`, the string given back, 440 to 1070 ns, not yet taken apart. A profile, which decides nothing (decision 0054).
- **No workload of the repository gives a module strings from JavaScript**: F220's workloads make their strings in the module (finding M059). The workloads below are new.
- **A Peras `String` is UTF-8 bytes in the module's memory**, and `s.length` counts bytes: what JavaScript holds as UTF-16 or Latin-1 is transcoded at every crossing.
- **WebAssembly's JS String Builtins** let a module receive a JavaScript string as an `externref` and read its length and its UTF-16 code units through functions of the engine (`wasm:js-string`), with no copy: in Chrome from 130, so in Node 24, and in Safari from 26.2; Firefox's state was not confirmed on 2026-12-07 ([MDN](https://developer.mozilla.org/en-US/docs/WebAssembly/JavaScript_builtins), [web-features](https://web-platform-dx.github.io/web-features-explorer/features/wasm-string-builtins)). They read UTF-16, where Peras's strings and its `s.length` are UTF-8.
- **wasm-bindgen**, the glue of Rust's WebAssembly, writes ASCII text with a loop over `charCodeAt` and calls `encodeInto` only from the first character that is not ASCII, and keeps its views of memory while the memory does not grow. It is in the repository through `perasc build --backend rust`, which does not compile a program that uses the heap yet (read on 2026-12-07: "the IR uses the heap, which the Rust backend does not compile yet"): it is cited, not measured (finding M049).

## What a user has without it (finding M053)

Two things. A user who needs speed today writes the work in TypeScript, where a string costs nothing to pass: that is the reference every option is read against, the owner's aim. And a user who has many strings to give joins them into one, gives it once and splits it in the module, which Peras allows today: that is the baseline of s5. The units the user meets are nanoseconds a call and milliseconds a workload, given beside every ratio.

## The options

- **s0, today.** The reference.
- **s1, the views kept**: the glue keeps one `Uint8Array` and one `DataView` of the memory and makes them again only when the memory's buffer is not the same, after it grows; every reading and writing of the glue goes through them. The room reserved stays as today.
- **s2, a passing area for a borrowed string**: a string given to a parameter that is not `sink` is written into a block the glue keeps for that parameter's place and reuses from call to call, grown when a string does not fit, instead of a block allocated and released at each call. A call that comes in while the area is in use, a callback calling the module again, takes a block of its own as today. A `sink` parameter keeps today's way.
- **s3, short text written and read by a loop**: on the way in, the characters are written one by one by a loop over `charCodeAt` while they are ASCII, `encodeInto` taking over from the first that is not, with room for three bytes a character left; on the way out, a string of at most _L_ bytes, all ASCII, is made by `String.fromCharCode` over them instead of `TextDecoder`, which keeps the longer and the others. _L_ is chosen among 16, 32, 64 and 128 on the profile of F318, before any measure, and written here as a departure (finding M003).
- **s4, JS String Builtins**: a borrowed `String` parameter received as the JavaScript string itself, read through `wasm:js-string` with no copy, the copy kept where an engine does not have them. It changes how the module reads a string, UTF-16 behind a UTF-8 `String`, and is a work of the compiler: its **floor** is measured first (finding M041), a module written for the workloads that receives `externref` and computes what they compute through the builtins, UTF-8 lengths included. If the floor is not faster than the best of s1 to s3 on a workload, with its interval, s4 is not built, and the floor is its measure.
- **s5, strings given in one batch**: an exported function that takes an array of strings, written into the module in one crossing, its lengths beside. It changes what a user writes, so its **floor** is measured first too: the glue packing the strings by hand into one block, and the module walking it, against the baseline of joining and splitting, which a user has today. If the floor is not faster than that baseline, with its interval, s5 is not built.
- **s3b, s3 within a bound** (added before any measure, a departure below): the loop of s3 for a string of at most 24 characters, `encodeInto` beyond, with s2's room.
- **Measured alone too** (finding M043): s1, s2 and s3 change three things that add up; each is measured alone over s0 (a1, the views; a2, the area; a3, the loops), beside the ladder s1, s2, s3, so that each gain is credited to what makes it.
- **Not built, said now**: a string interned or cached by the glue, given again unchanged (it would hold a JavaScript string's identity, which the glue cannot know without a map as costly as the copy, and would change no workload below where the strings vary); and the module's strings held as UTF-16 (a change of the whole language's text, decision 0020, beyond this decision).

## The programs

New, in `bench/strings/`, each written in Peras and in TypeScript doing the same work, each in ASCII and in French accented text, each checked to give the same result in both before any time is taken:

- **X1, keys counted**: 1,000,000 keys of 8 to 24 characters, 1,000 distinct, given one by one to `count(key)`, which counts them in a `Map<String, i32>` of the module; the result, the map's counts read back.
- **X2, lines parsed**: 200,000 lines of a CSV of sales, about 60 bytes each, given one by one to `parse(line)`, which adds up a field; the result, the sum.
- **X3, labels given back**: 1,000,000 calls to `label(i)`, which gives back a string of 8 to 32 characters, whose lengths JavaScript adds up.
- **X4, a text given and given back**: a paragraph of 4 KiB, given 10,000 times to `shout(text)`, which gives it back with its ASCII letters in capitals.
- **X5, many strings at once** (for s5 only): the 1,000,000 keys of X1 given in batches of 1,000, against the same keys joined by `"\n"`, given once a batch and split in the module.

Built for production (`--allocator tlsf`, finding M029). The guarded programs, which no option may make slower: the garden, the pond, the stream (`examples/stream`, whose `digest(text)` takes its text from JavaScript), Mnemosyne (`examples/mnemosyne`, whose `render(text)` takes Markdown and gives HTML back), and every module of the repository by `check-regression`.

## What is measured, registered now

The measure is made by a committed script, `scripts/bench-strings.mjs`, at a named commit, on GitHub's machines by `measure.yml` (idea I023); it writes `bench/strings/crossing/results.json`, with the commit, the machine, the versions of Node, Chromium and Rust, the options and every round's raw time, and `RESULTS.md` beside it (decision 0054, C1). Its `--check` runs every line the measure runs, with one small round (finding M060). It uses `scripts/stats.mjs` for every interval.

1. **Correctness, before any time is taken**: every version gives s0's result twice on every workload and both texts; and the edges, each a test of the glue: an empty string, a string of one character of four bytes, a lone surrogate (turned into U+FFFD as `encodeInto` does today), a U+FEFF at the start kept (finding F217), a string that grows the memory during its own call, a callback that calls the module again while its area is in use, a `sink` parameter, and bytes given as a `Uint8Array`, which are not UTF-8, refused as today.
2. **The noise, first**: three A/A runs, s0 against itself, before any option is timed; the smallest detectable effect, the largest half-width of their 95 % intervals (decision 0054, C2); if it is more than 0.025, the rounds are raised until it is not, and the number is written here before the options are timed.
3. **Speed**: in Node, in one process, s0, s0 again (A/A), a1, a2, a3, s1, s2, s3, the floors of s4 and s5 and the TypeScript, the order alternating round by round, two calls of warm-up a version each round, nothing else running (decision 0054, G7); 21 rounds to start. The ratio to s0 and to TypeScript taken round by round, its median and 95 % interval by a bootstrap of 10,000 draws; nanoseconds a call beside. Again in Chromium, and in WebKit where it can run (G10).
4. **CPU load**: `process.cpuUsage` over wall time, as decision 0012 measures it.
5. **Memory and bytes**: memory at the end of each workload; the glue's bytes, raw and gzipped, under each option, and each module's by `check-regression` (the options change the glue; a module's `.wasm` should stay identical, and is checked).
6. **The compiler**: its time by `check-regression` (median ratio at most 1.05) and its size.
7. **Ease**: s1 to s4 change nothing a user writes. s5's lines and notions are counted on X5 against the baseline of joining and splitting.

## The criteria, registered now

An option is kept when all of these hold:

- every result is the same, on every workload and every edge of step 1;
- X1, X2 or X3 takes at most 0.90 of s0's time, the whole 95 % interval under 0.90, the A/A control's interval containing 1;
- no workload, and no guarded program, takes more than 1.02 of s0's time, the upper end of the interval at most 1.02;
- memory at most 1.10 times s0's or one page of 64 KiB more (finding M037);
- the glue grows by at most what the option measures and records, its bytes given; every `.wasm` identical, but under s4;
- the compiler no slower than 1.05.

An interval that straddles a threshold gives "not shown", never a pass (finding M001). Of the options kept, the one that writes least glue, unless another takes at most 0.95 of its time on X1, X2 or X3, its interval under it. **Against TypeScript**, the owner's aim: each version's ratio to TypeScript is given on every workload, and the verdict says, workload by workload, whether Peras reaches TypeScript (the interval at or under 1.00), and if not, how far it stays and which floor would close it. It decides no option alone: an option that halves the crossing and stays behind TypeScript is still an improvement.

## What this cannot show, said now

- **A call that does almost nothing cannot reach JavaScript by a copy**: `s.length` costs JavaScript 6 ns, and any copy of a string costs more. s1 to s3 bring the copy down; only s4 removes it, on the engines that have the builtins. Where Peras can be faster than JavaScript is in the work done on a string once it is in the module, which X2 and X4 measure, and in strings that never cross, F220's, which this decision does not touch.
- **V8 decides most of it**: `encodeInto`, `TextDecoder` and the builtins are the engine's; a gain measured on Node 24 is shown for that version, written in the results, and WebKit's run says whether it holds elsewhere.
- **Firefox is not run** in this repository; a verdict says nothing of it.
- **s4 and s5 are measured by floors**: a floor bounds an option's gain, it does not show that the compiler can reach it; if one is kept, its prototype is measured under the same criteria before it lands.

## Record

### Departures from the protocol, before any measure (2026-12-07)

- **_L_: no length registered gives the way back a gain, and s3 keeps `TextDecoder`.** Read in Node 24 on a Xeon at 2.30 GHz, 200,000 strings a way, 11 rounds alternating after 2, all ASCII: at 16 bytes, `TextDecoder` 128 ns, a loop over `String.fromCharCode` 138, `String.fromCharCode.apply` 146; at 32, 122, 226 and 226; at 64, 133, 395 and 380; at 128, 100, 584 and 500. s3 is the loop on the way in alone.
- **A call that comes in while an area is in use cannot be written in Peras today**: an owned module calls no JavaScript (`extern` blocks are a managed module's, `crates/perasc-syntax/src/ast.rs`), so nothing calls it again during a call. The edge is tested on the glue itself, a slot lent twice before it is given back, and stays in the tests for the day an owned module can call out.
- **s3b, an option added**: the loop of s3 loses to `encodeInto` on longer ASCII text, so s3b keeps it for a string of at most 24 characters and gives the others to `encodeInto`, with s2's room. The bound read on a profile of `len`, s3 over s2 in one process, all ASCII: 0.45 at 4 characters, 0.52 at 8, 0.60 at 12, 0.68 at 16, 0.87 at 24, 0.98 at 32, 1.18 at 48, 1.34 at 64; 24 is the longest length tried whose ratio stays under 0.90, the protocol's threshold. A profile, which decides nothing: the measure does.
- **X1 dispatches its keys instead of counting them**: a module keeps no map between calls (`agents/today.md`: module variables are numbers, booleans and structures of them), so `count(key)` cannot be written. X1 becomes `route(key)`, which gives a key's number among sixteen, eight ASCII and eight accented, by `==`, 0 for the others; the keys are the protocol's, 1,000,000 of 8 to 24 characters, 1,000 distinct, the sixteen among them; JavaScript folds the numbers into a digest.
- **X3 has two functions**, `label(i)`, `"item-"` and 3 to 27 `x`, and `labelFr(i)`, `"étiquette-"` and 0 to 11 `é`, so that the text given back is ASCII in one and accented in the other.
- **X5 is measured under every option, not for s5 only**: an `Array<String>` already crosses today, each string through the same helper as a parameter's. X5 is three ways over the same keys in batches of 1,000: one by one (`one(key)`), as an array (`many(keys)`), and joined by `"\n"` in the call, then split in the module (`joined(text)`), the baseline the protocol names. s5's floor is measured against these.
- **The floors of s4 and s5 are not written yet**: they are measured in the options' rounds (finding M048), after the A/A and before any verdict, which waits for them.
- **The TypeScript, written for speed**: `route` through a `Map`; `parse` by `split` and a strict integer, as `parseI32`; `shout` capitalising ASCII letters only, as Peras's `toUpperCase`, by a regular expression; the lengths of X5 counted in UTF-8 bytes, as Peras's `length`. Each result is checked to be s0's, in ASCII and accented text, before any time is taken.
- **The arrays' views go through s1's views too**, as the protocol says of "every reading and writing of the glue": the five `DataView`s and the one `Uint8Array` of the arrays' helpers; the view of decimal numbers, `$memoryBytes`, already kept, is left as it is.

### The prototypes (2026-12-07)

`crates/perasc-codegen-wasm/src/strings_proto.rs`, chosen by `PERAS_PROTO_STRINGS` (`a1`, `a2`, `a3`, `s1`, `s2`, `s3`, `s3b`; `s0` otherwise). It rewrites the string helpers of the glue by exact replacements, each checked to occur once, so that a change of the glue stops the prototype instead of passing in silence; a borrowed string parameter becomes `$lendStr(text, slot)` and `$endStr(slot, h)` under an area, one slot a parameter's place, numbered over the loader; `__perasHeap.live()` and `checkLeaks()` release the areas no call uses first, so that a leak is counted as before.

- **Under s0, nothing changes**: the glue and the `.wasm` of a program that takes and gives strings, of the stream (`telemetry`) and of Mnemosyne (`markdown`) are identical, byte for byte, to the compiler's before the prototype.
- **The edges**, under s0, a1, a2, a3, s1, s2, s3 and s3b, 76 results each, every one the same as s0's: an empty string, `é`, a character of four bytes, a lone surrogate alone and before a letter (U+FFFD, as `encodeInto`), a U+FEFF at the start kept, 100 ASCII and 120 accented characters, 5,000 mixed, each through `len`, a function of two strings, a copy given back, a `sink` string given back, a call that grows the memory by 40,000 to 240,000 elements before it reads its string again, and a call that stops on an index out of bounds; valid bytes given as a `Uint8Array`, invalid ones refused with a `TypeError`; an area grown to 10,000 bytes, then given one, then 10,000 accented bytes; under a2, s2, s3 and s3b, a slot lent twice gives a block of its own, then is reused.
- **Kept by a check**: `node scripts/bench-strings.mjs --check`, in the CI, builds `bench/strings/edges.peras` under every option and stops when one does not give s0's results, leaves a block beyond the calls that stop, or lends one block twice. Broken on purpose, the loop letting Latin-1 characters through as bytes, it stops on a3 and s3 (`TextDecoder`: the bytes are not UTF-8), and passes again once restored (finding M015).
- **A bug found beside them**, finding F319: a call that stops on an index out of bounds leaves its blocks alive, under s0 as under every option.
- **The workloads**, `bench/strings/workloads.peras` and `workloads.ts`, written as a user would: the Peras compiled at the first try. Under every option and in TypeScript, the fourteen programs (X1 to X4 and the three ways of X5, each in ASCII and accented text) give s0's digest twice. Broken on purpose, TypeScript's `shout` capitalising every letter, the check stops on X4 in accented text and passes in ASCII, as it should (finding M015). `node scripts/bench-strings.mjs --check` runs both steps at a hundredth of the sizes, one round, through every line that writes the tables (finding M060); `--aa` gives the noise first, s0 against itself in three runs; without either, every option and TypeScript, written in `bench/strings/crossing/`.
- **A first look, which decides nothing** (one process, no A/A): `len` on 8 ASCII characters 195 ns under s0, 102 under s1, 115 under s2, 56 under s3; on 64 accented characters 574, 423, 356 and 216. a2 alone is slower than s0, 1.24 to 1.47: without the views kept, the area makes more views than today. On 4 KiB given back, a1 and s1 come out at 1.11 to 1.13: the measure says whether it holds.
