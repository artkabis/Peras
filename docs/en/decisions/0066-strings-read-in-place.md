# 0066: Strings read where they are, by the engine's builtins

_French translation: [../../fr/decisions/0066-strings-read-in-place.md](../../fr/decisions/0066-strings-read-in-place.md)._

_Status: protocol registered on 2026-12-08, before any floor, prototype or measure, as the rule of the project asks. It answers idea I024, the owner's, and follows decision 0065, which concludes with s3b and gives this decision s4, whose floor passed there on short strings and failed on long ASCII text. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

What is known, read before writing this (findings M019, M049, M058):

- **Decision 0065's floor of s4** ([`bench/strings/s4-floor.wat`](../../../bench/strings/s4-floor.wat), Node 24, a Xeon at 2.30 GHz, 24 × 10 blocks in mirror), over s0, ASCII and accented: X1 0.205 and 0.087, X2 0.419 and 0.346, X3 0.162 and 0.134, X5 one by one 0.282 and 0.202; X4 1.818 and 0.585; X5 joined 1.255 and 0.972. s3b, the option 0065 concludes with, gives X1 0.646 and 0.612, X2 0.851 and 0.817, X3 0.851 and 0.863.
- **Where the floor loses, read in its text**: X4's `shout` already copies the string once, by `intoCharCodeArray`, into an array of UTF-16 units of WebAssembly's GC, walks it and makes a string again by `fromCharCodeArray`; on 4 KiB of ASCII that copy and that string cost more than s0's `encodeInto` into the module's memory and `TextDecoder`. X5 joined calls `charCodeAt` at each of 4 KiB of units to count its UTF-8 bytes. On short strings the crossing dominates, and the builtins remove it; on long ones the work per unit dominates, and the engine's copy of UTF-8 bytes wins.
- **The compiler knows no `externref` today**: no file of `crates/` names it (read on 2026-12-08). A Peras `String` is UTF-8 bytes in the module's memory, and `s.length` counts bytes; under s4 a length is a walk over UTF-16 units.
- **An `externref` cannot be stored in linear memory**: a string kept in an `Array<String>`, a `Map` or a field lives in the module's memory, so a string kept is copied in under every option here; X5 as an array crosses by a copy under all of them.
- **The builtins** are in Chrome from 130, so in Node 24 and in the Chromium of this container (158), and in Safari from 26.2; Firefox's state was not confirmed on 2026-12-07 (decision 0065's sources). An engine without them cannot run a module that imports `wasm:js-string` but by a JavaScript polyfill, whose every call crosses the wall.
- **WebKit is not installed in this container**, which does not run `playwright install`: this decision runs in Node and Chromium, and says what it cannot show of Safari.

## What a user has without it (finding M053)

s3b, once decision 0065 lands: every option is read against it. And TypeScript, where a string costs nothing to pass, the owner's aim. The units the user meets are nanoseconds a call and milliseconds a workload, given beside every ratio.

## The options

- **h0, s3b.** The reference, what 0065 lands.
- **h1, s4 alone**: a borrowed `String` parameter received as the JavaScript string (`externref`), every operation through `wasm:js-string`; a walk over a whole string through `charCodeAt` or one array of UTF-16 units. Its floor is 0065's, measured again here.
- **h2, s4 with a copy for long walks**: one representation, the JavaScript string; the operations that do not walk a string (`==`, `+`, a slice, a character at an index) through the builtins; an operation that walks a whole string (a loop over its characters, `split`, `toUpperCase`, `parseI32`, its length in UTF-8 bytes) reads its units through `charCodeAt` when it has at most _B_ of them, and beyond, copies it once into the module's memory as UTF-8 bytes, s3b's way, through a helper of the glue the module imports, then walks the bytes; a long string given back is read by `TextDecoder`, as s3b. Only the walks are compiled twice, the bound tested inside the module.
- **h3, two representations chosen at the crossing** (idea I024 as the owner put it): the glue gives a string of at most _B_ units as the JavaScript string and a longer one copied as s3b does; every function that takes a string is compiled for both, the glue choosing one at each call.
- **_B_** is chosen among 64, 128, 256, 512, 1,024, 2,048 and 4,096 units on a profile of X6 below, h1 against h0, before any option is timed, and written here as a departure (finding M003): the longest length whose ratio stays under 0.90, as 0065 chose s3b's bound.
- **The engines without the builtins**: under h1 to h3 the glue checks that the engine has them (`WebAssembly.validate` of a module that imports one, with `builtins`), and loads h0's module when it does not; the bytes of both are counted, and that way is measured by refusing the builtins on purpose.
- **Not built, said now**: strings kept as `externref` in a table of the module, so that an `Array<String>` or a `Map` holds them without a copy (a change of how the module keeps every string, beyond this decision); the module's strings held as UTF-16 (decision 0020); a JavaScript polyfill of `wasm:js-string` as the way for an engine without them (each unit read would cross the wall, X4's 4 KiB four thousand times).

## The floors first (finding M041)

Each option is first a module written by hand, with the layout and the work the compiler would produce, measured in the options' rounds (finding M048), its source kept in `bench/strings/`:

- **h1**: `s4-floor.wat` as it is.
- **h2**: `s4-floor.wat` with a memory and an imported helper that writes a string into it as UTF-8 (`encodeInto`) and one that reads bytes back (`TextDecoder`); `shout`, `parse`, `one` and `joined` take the copy beyond _B_ units.
- **h3**: a glue written by hand over h0's build and h1's floor, choosing one at each call by the string's length; its bytes are the sum of both.

An option whose floor fails the criteria below is not built, the floor its measure. The prototype of an option kept is built in the compiler (`PERAS_PROTO_STRINGS`) and measured under the same criteria before it lands.

## The programs

Decision 0065's, `bench/strings/workloads.peras` and `workloads.ts`, the fourteen programs of X1 to X5 in ASCII and accented text, and one new:

- **X6, the length of a walk**: `shout(text)` and `joined(text)` over texts of 16, 64, 256, 1,024, 4,096 and 16,384 bytes, ASCII and accented, 4 MiB of text given in all at each length; where the bound must fall is read there.

The guarded programs, which no option may make slower: 0065's, the garden, the pond, the stream and Mnemosyne, and every module of the repository by `check-regression`.

## What is measured, registered now

By `scripts/bench-strings.mjs` at a named commit, which writes its results with the commit, the machine, the versions of Node, Chromium and Rust, the options and every round's raw time, beside a table (decision 0054, C1); its `--check` runs every line the measure runs, at a hundredth of the sizes (finding M060).

1. **Correctness**: every version gives h0's result twice, on every program, both texts and both instances; a prototype also keeps 0065's edges.
2. **The noise, first**: three A/A runs, h0 against itself, 24 × 10 blocks in mirror (decision 0065's schedule); the largest half-width at most 0.025 on every program, a bias counted as 0065 counts it (finding M061); the margin of a program, its half-width and its bias, or its in-run control's distance to 1 if larger.
3. **Speed**: in Node, in one process, h0, h0 again, h1, h2, h3 and the TypeScript, the order alternating, both instances, two calls of warm-up; the ratio to h0 and to TypeScript taken round by round, its median and 95 % interval by `scripts/stats.mjs`. Again in Chromium (G10); WebKit where it can run, which is not this container.
4. **CPU load**: `process.cpuUsage` over wall time, in Node.
5. **Memory and bytes**: memory at the end of each program; the `.wasm` and the glue, raw and gzipped, under each option, h0's module counted where an option ships it for the engines without the builtins.
6. **The engines without the builtins**: each option kept, its builtins refused on purpose, gives h0's results and h0's time.
7. **The compiler**, for a prototype: its time by `check-regression` (median ratio at most 1.05) and its size, the bytes `externref` and the walks compiled twice bring.
8. **Ease**: no option changes what a user writes; the lines and notions a prototype adds to the compiler are counted.

## The criteria, registered now

An option is kept when all of these hold:

- every result is h0's, on every program, text and edge;
- X1, X2 or X3 takes at most 0.90 of h0's time, the whole 95 % interval under, widened by the program's margin;
- no program of X1 to X6, and no guarded program, takes more than 1.02 of h0's time, the upper end of the interval at most 1.02 after its margin;
- memory at most 1.10 times h0's or one page of 64 KiB more (finding M037);
- the bytes shipped grow by at most what the option measures and records, given raw and gzipped;
- on an engine without the builtins, h0's results and h0's time, within the same bound of 1.02;
- for a prototype, the compiler no slower than 1.05.

An interval that straddles a threshold gives "not shown", never a pass (finding M001). Of the options kept, the one that ships fewest bytes, unless another takes at most 0.95 of its time on X1, X2 or X3, its interval under. Against TypeScript, each version's ratio on every program, and the verdict says where Peras reaches it.

## What this cannot show, said now

- **A floor bounds a gain**: it does not show that the compiler can reach it; a prototype is measured before anything lands.
- **Strings kept in the module's memory** (an `Array<String>`, a `Map`, a field) are copied under every option; this decision speeds the crossing of a string read and let go, not one kept.
- **Safari and Firefox are not run**: the builtins' speed there, and h3's choice at each call, are not shown; the verdict says so.
- **V8 decides most of it**: the builtins, `encodeInto` and `TextDecoder` are the engine's; a gain is shown for the versions written in the results.

## Record

### Departures from the protocol, before any measure (2026-12-08)

- **X6, written, and how _B_ is read, registered before the profile**: X6 is in [`scripts/strings-runner.mjs`](../../../scripts/strings-runner.mjs), `x6-shout-<bytes>-<text>` and `x6-joined-<bytes>-<text>`, 24 programs: a text cut at a character so that it holds at most its length in UTF-8 bytes, the paragraph of X4 repeated for `shout`, X1's keys joined by `"\n"` for `joined`, 4 MiB given in all at each length; under `--check`, at a hundredth, every version gives s3b's result, s4's floor included. `bench-strings.mjs` takes `--out` and `--decision`, so that this decision's results go to `bench/strings/read-in-place/` and 0065's stay as measured. The profile: `--only x6 --blocks 10 --mirror --rounds 24 --versions "s3b again,s4 floor,typescript" --decision 0066 --out read-in-place`, one run in Node, about 4 minutes. _B_ is the longest length _L_ among 64, 256, 1,024 and 4,096 (X6's lengths that are among _B_'s candidates) such that at _L_ and at every shorter length of X6, `shout` and `joined`, ASCII and accented text, s4's floor takes under 0.90 of s3b's time, the whole 95 % interval widened by the distance of the in-run control (s3b again) to 1; an accented text of _L_ bytes holds fewer units than _L_, so _B_ in units is _L_ read on ASCII text. If no length passes, h2 and h3 are not built, the profile their measure (finding M041).
- **The profile of X6, measured** (2026-12-08, commit `4fb7bc9`, a Xeon at 2.10 GHz, Node 24, 24 × 10 blocks in mirror, one run, [RESULTS-b10-m.md](../../../bench/strings/read-in-place/RESULTS-b10-m.md), [results-b10-m.json](../../../bench/strings/read-in-place/results-b10-m.json)): every version gives s3b's result on the 24 programs. s4's floor over s3b, the upper end widened by the in-run control, `shout` then `joined`: in ASCII, 16 bytes 0.189 (0.194) and 0.360 (0.364), 64 bytes 0.305 (0.315) and 0.607 (0.646), 256 bytes 0.762 (0.770) and **1.325 (1.360)**, 1,024 bytes 1.531 and 2.439, 4,096 bytes 1.837 and 2.879, 16,384 bytes 2.059 and 3.074; in accented text, 0.206 and 0.150, 0.202 and 0.378, 0.353 and 0.439, 0.513 and 0.765, 0.597 and 1.662, 0.611 and 1.096. **_B_ is 64 units**, by the rule registered: every program passes at 16 and 64 bytes, and `joined` in ASCII fails at 256, its walk of `charCodeAt` over 256 units 1.33 times s3b's copy. The two walks cross apart: `shout` in ASCII between 256 and 1,024 bytes, in accented text beyond 16,384; `joined` in ASCII between 64 and 256, in accented text between 1,024 and 4,096. Every program has a block under 2 ms, reported as the protocol asks: from 256 bytes on, a part of s3b takes 0.14 to 1.8 ms; the intervals stay within ±0.02 and the bound falls where the ratios are 0.65 and 1.36, far from 0.90 on either side.
- **The floors of h2 and h3, written** (2026-12-08, before any of them is timed): [`bench/strings/h2-floor.wat`](../../../bench/strings/h2-floor.wat), s4's floor with one memory and two imports of the glue, `encode` (`encodeInto` into the memory at address 0, room for three bytes a unit, the memory grown when a string needs more) and `decode` (`TextDecoder`), a view of the memory kept while it does not grow; `parse`, `shout`, `one` and `joined` read the units through the builtins up to _B_ = 64 and walk the copied bytes beyond; 2,325 bytes (1,303 gzipped), its glue 409 (250). h3's floor is a glue written by hand in `bench-strings.mjs` (`hybrid`), over instances of its own of s3b's module and of s4's floor: a string of at most 64 units goes to s4's floor, a longer one to s3b's module, at each call; X3, which takes no string, runs s4's floor, whose strings it makes, and X5 as an array s3b's; its bytes are both modules' and its own, 11,291 of `.wasm` (5,483 gzipped) and 15,562 of glue (5,429). Under `--check`, every version gives s3b's result twice on the 38 programs, both instances. Broken on purpose, h2's long `shout` leaving out the letters `u` to `z`, the check stops on X4 and on X6 from 256 bytes, passes at 16 and 64, and passes again once restored (finding M015); a first break, `z` alone, passed: the texts hold no `z`, a mutation that did not reach what it tests (skill `peras-compiler`).
- **Phase 2, the noise, passed** (2026-12-08, commit `6a4789d`, the Xeon at 2.10 GHz, Node 24, 24 × 10 blocks in mirror, three runs, about 25 minutes, [AA-b10-m.md](../../../bench/strings/read-in-place/AA-b10-m.md), [aa-b10-m.json](../../../bench/strings/read-in-place/aa-b10-m.json)): the largest half-width is 0.0024 to 0.0152, under 0.025 on all 38 programs. Four programs' controls leave out 1 in all three runs, their biases counted (finding M061): X1 in accented text 0.026, as in decision 0065 (0.021), X6's `shout` on 16 bytes of accented text 0.026, X1 in ASCII 0.010, X5 one by one in accented text 0.010. The margins, half-width and bias: 0.004 to 0.036, X6's `shout` on 16 accented bytes and X1 in accented text the widest. Blocks under 2 ms are reported on X6 from 256 bytes, as in the profile. Every threshold of 0.90 stays readable; on those four, the bound of 1.02 gives "not shown" under its margin. Its raw times, and the profile's, are written to the nanosecond, past the clock's resolution, as `bench-strings.mjs` writes them since, so that each file stays under 1 MiB (finding M052): 1.35 MB as first written, 0.73 MB.
- **Phase 3, the floors in Node** (2026-12-08, commit `0a1d2e0`, the Xeon at 2.10 GHz, Node 24, 24 × 10 blocks in mirror, one run, about 20 minutes; its files in [`bench/strings/floors/`](../../../bench/strings/floors/RESULTS-b10-m.md), a departure: the first start wrote into `read-in-place/`, over the profile's files, and was stopped within seconds, nothing written): every version gives s3b's result on the 38 programs, both instances. Over s3b, the median and its 95 % interval, ASCII then accented text:
  - **Under _B_, every floor gains alike**: X1 h1 0.315 and 0.140, h2 0.315 and 0.140, h3 0.265 and 0.119; X2 h1 0.497 and 0.421, h2 0.487 and 0.412, h3 0.498 and 0.423; X3 0.19 to 0.20 and 0.15 to 0.16; X5 one by one 0.45 and 0.33; X6 at 16 and 64 bytes 0.13 to 0.48. Every interval of X1, X2 and X3, widened by its margin, is under 0.90.
  - **Beyond _B_, h1 fails as its floor did**: X4 in ASCII 1.848, X5 joined 1.254 and 0.974, X6 at 256 bytes and more up to 3.049.
  - **h2 fails on `joined`**: X5 joined 1.056 and 1.047, X6's `joined` from 256 bytes 1.15 to 1.72 in ASCII and from 1,024 bytes 1.12 to 1.18 in accented text, while its `shout` beyond _B_ is faster than s3b's, 0.87 to 0.96. Its walk beyond _B_ is the byte loop written in its floor, not the walk the compiler would run there, which is s3b's own (finding M063): its figures beyond _B_ are the floor's, not h2's.
  - **h3** gives s3b's time beyond _B_, 0.988 to 1.045, its own instance of s3b's module behind one check of the length in JavaScript: X4 1.000 and 0.998, X5 joined 1.002 and 1.000, X5 as an array 0.997 and 1.008; over 1.02 once widened on X6's `shout` at 256 bytes in ASCII (1.014, up to 1.032 widened), its `joined` at 256 and 1,024 bytes in ASCII (1.034 and 1.015), its `shout` at 16,384 bytes in accented text (**1.045, 1.035 to 1.051**, the whole interval over 1.02 before its margin), its `joined` at 16,384 accented bytes (1.012, up to 1.030) and X5 as an array in accented text (1.008, up to 1.021). It fails on one program and is not shown on five.
  - **Against TypeScript**, TypeScript's time over s3b's: X1 0.198 and 0.088, X2 1.437 and 1.207, X3 0.378 and 0.185, X5 one by one 0.523 and 1.073; the floors under _B_ reach TypeScript on X2, X3 and X5 one by one, and leave X1 at 1.3 to 1.6 times TypeScript's time.
  - **Memory**: h2's floor 64 KiB; h3's as s3b's, 64 to 256 KiB; s4's floor none of the module's. **Bytes**: s3b 9,553 of `.wasm` (4,472 gzipped) and 14,698 of glue (5,065); s4's floor 1,738 (1,011), no glue; h2's 2,325 (1,303) and 409 (250); h3's, both modules and its own, 11,291 (5,483) and 15,562 (5,429). Blocks under 2 ms are reported on 26 programs, X6 from 256 bytes.
  - **A reading, not a verdict**: no floor meets every criterion in Node. The gain under _B_ is the same for all three and large; beyond it, the question is what a long string costs behind the check, which only h3's floor measures with the compiler's own walk.
