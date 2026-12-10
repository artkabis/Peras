# 0068: Short strings given back without `TextDecoder`

_French translation: [../../fr/decisions/0068-short-strings-given-back.md](../../fr/decisions/0068-short-strings-given-back.md)._

_Status: concluded on 2026-12-10, nothing lands: no option passes its criteria. d1 and d2 cost up to 1.30 to 1.86 of s3b on strings of 64 bytes, in both engines, and are slower than s3b on W3; d3's floor takes W3 to 0.89 of j1w in Chromium, the bound of 0.90 inside its interval widened by the A/A, and was not measured on X3. Protocol registered on 2026-12-10, before any floor, as the rule of the project asks; it answers finding F329 and idea I028, started by the owner on 2026-12-10 ("Go")._

## Context

What Peras does today, read before writing this (findings M019, M064):

- **A string given back by an owned module** is read by the glue `perasc-codegen-wasm` writes (`crates/perasc-codegen-wasm/src/lib.rs`, `$readStr`, `$takeStr`): its UTF-8 bytes are viewed in the module's memory and decoded by a fatal `TextDecoder`, then the block is released. Decision 0065 changed the way in (s3b: a loop for 24 ASCII units or fewer, `encodeInto` beyond) and kept `TextDecoder` on the way back, on a profile read in Node 24 alone: there `TextDecoder` took 100 to 133 ns from 16 to 128 bytes, a loop over `String.fromCharCode` 138 to 584.
- **Chromium was never read for the way back.** Decision 0067's floor of I024 on W3 (at `45f6ad7`) made the result of 26 characters in the module through `fromCharCodeArray` instead of `TextDecoder`: W3 went from 1.39 to 0.745 of j0 in Chromium, 0.65 of j0's time, and from 0.70 to 0.55 in Node 24 (finding F329).
- **What depends on it**: every owned module that gives back a string, in both engines; decision 0067's j1w, whose W3 fails in Chromium at 1.11 of j0 (its second round) while it passes in Node.

## What a user has without it (finding M053)

The glue as it is: a short string given back costs one `TextDecoder.decode` a call. The baseline every option is measured against is s3b, the compiler's glue today.

## The options

- **d0, s3b**: the reference, `TextDecoder` for every string given back.
- **d1, a loop**: a string of at most _L_ bytes, all ASCII, is made by a loop of `String.fromCharCode` over its bytes, the result concatenated; at the first byte over 0x7F, or beyond _L_, `TextDecoder` as today.
- **d2, one call**: the same bound, the bytes checked to be ASCII by a loop, then `String.fromCharCode.apply(null, bytes)` once.
- **d3, the string made by the module**: the module makes the JavaScript string itself through `wasm:js-string`'s `fromCharCodeArray`, as decision 0067's floor did. It needs the builtins (Chromium, Node 24; not Node 22) and a module of its own for an engine without them, and a change of the code generation, not of the glue alone. Its floor is decision 0067's, measured again here on W3 alone, the text given by the glue as today (`h2c-floor out`), so that only the way back differs from j1w.
- **_L_ is 64 bytes**, registered now and not chosen on a profile: the bound _B_ decision 0066 read for the way in, so that one bound holds both ways; X6's `shout` gives back strings of 16, 64, 256, 1,024, 4,096 and 16,384 bytes, so the programs measure both sides of it.
- **Not built, said now**: a cache of the strings given back (a different contract: a string made twice would be the same object, which JavaScript does not promise and Peras does not need); `TextDecoder` with `fatal: false` (it would accept invalid UTF-8, which a Peras string never holds, and gains nothing measured).

## The floors first (finding M041)

d1 and d2 are a change of the glue alone: their floor is the compiler's glue with `$readStr` rewritten by hand, by an exact replacement checked to occur once, in `scripts/decode-floors.mjs`, used by both benchmarks below. d3's floor is `bench/json/owned/h2c-floor.wat` with an export of its own that takes the text's handle from the glue and makes the result. An option whose floor fails the criteria below is not built; the prototype of one kept is the glue the compiler writes, measured under the same criteria before it lands.

## The programs

- **Decision 0065's**, `bench/strings/workloads.peras`, in ASCII and accented text: X3 (labels of 8 to 32 characters given back, a million calls), X4 (a paragraph of 4 KiB given back), X5 joined, and X6's `shout` (16 bytes to 16 KiB given back) and `joined`; X1, X2 and X5 one by one and as an array give back no string, and are left out.
- **Decision 0067's W3**, P1's settings read 100,000 times, the result 26 ASCII characters, with j1w.
- **The guarded programs**: every module of the repository by `check-regression`, once a prototype is built.

## What is measured, registered now

1. **Build**: s3b by the release compiler, `--allocator tlsf`, and s3b again, built a second time (the A/A); d1 and d2 its glue rewritten; d3 on W3 alone.
2. **Correctness**: every version gives s3b's result on every program, both instances, or the run stops; the edges of decision 0065 (`bench/strings/edges-s0.json`) under d1 and d2: an empty string, a lone surrogate, a U+FEFF at the start, 63, 64 and 65 bytes in ASCII and accented text.
3. **Speed**: `scripts/bench-strings.mjs --decision 0068 --out decode --only x3,x4,x5-joined,x6 --blocks 10 --mirror --rounds 24 --versions "s3b again,d1 floor,d2 floor"`, three runs, in Chromium then in Node 24; W3 by `scripts/bench-json-grid.mjs --decode --only W3`, three runs of 24 rounds in mirror, Chromium then Node 24. The ratio to s3b round by round, its median and 95 % interval (`scripts/stats.mjs`).
4. **CPU load**: as decision 0065 measures it, in Node; a page has none.
5. **Memory**: the module's at the end, as decision 0065 reads it; d1 and d2 keep no array, d3 an array of units between calls.
6. **Bytes**: the glue and the `.wasm`, raw and gzipped.
7. **Ease**: what a user writes does not change under any option; said, not counted.

## The criteria, registered now

- **The gain**: X3 in ASCII and W3 under 0.90 of s3b in Chromium, their 95 % intervals widened by the margin of their A/A.
- **No regression**: no program over 1.02 of s3b in either engine, widened alike; X3 in accented text and every program beyond _L_ are where the check costs and nothing gains.
- **Memory**: at most 1.10 times s3b's or one page of 64 KiB more (finding M037).
- **Bytes**: reported; the glue grows by what the option brings, said in bytes.
- **Two engines**: an option that gains in one engine and costs in the other fails; the glue is the same in both.

## What this cannot show, said now

- One processor (G10 for Node 24 and Chromium only; WebKit is not installed here), so no public claim.
- d3's floor is measured on W3 alone; it needs the builtins and a second module, which no floor shows the cost of.
- V8 decides most of it: `TextDecoder`, `String.fromCharCode` and the builtins are the engine's; a figure holds for the versions written in the results.

## Record

### Departure from the protocol

`bench-strings.mjs` makes one run a launch and has no `--runs`: the three runs of each engine were three launches, into `--out decode-1`, `decode-2` and `decode-3` (`bench/strings/decode-*`), not one folder. Every other line is as registered: floors at `9c2d066`, Chromium 158.0.8127.36 and Node 24, an Intel Xeon of 4 cores at 2.30 GHz, 24 rounds in mirror, two calls of warm-up, nothing else running.

### Correctness

Every version gave s3b's result on every program, both instances, in both engines; d1 and d2 kept every edge of decision 0065, 63, 64 and 65 bytes included, in ASCII and accented text. On W3, every version gives P1 to P4 as j1w does.

### X3 to X6, the floors d1 and d2 against s3b

The median ratio to s3b of each run, round by round ([decode-1](../../../bench/strings/decode-1/RESULTS-b10-m-chromium.md) and its twins). Only the programs where an option moves are shown. X6's `shout` of 16 accented bytes follows the ASCII line (d1 0.78 to 0.80 and d2 0.75 to 0.78 in Chromium, 1.02 to 1.05 and 0.99 to 1.03 in Node 24); every other program, X4, X5, X6's `joined` and X6's `shout` from 256 bytes on, is within 0.97 to 1.04 for every version, the A/A's own range.

| Program                       | Engine   | A/A          | d1               | d2               |
| ----------------------------- | -------- | ------------ | ---------------- | ---------------- |
| X3 ASCII                      | Chromium | 0.99 to 1.02 | 0.98 to 1.01     | **0.81 to 0.83** |
| X3 ASCII                      | Node 24  | 0.99 to 1.01 | 1.31 to 1.35     | 1.16 to 1.20     |
| X3 accented                   | Chromium | 0.99 to 1.01 | 1.04 to 1.06     | 1.12 to 1.15     |
| X3 accented                   | Node 24  | 0.98 to 1.00 | 1.03 to 1.06     | 1.12 to 1.14     |
| X6 `shout`, 16 bytes ASCII    | Chromium | 0.99 to 1.00 | 0.79 to 0.81     | 0.75 to 0.77     |
| X6 `shout`, 16 bytes ASCII    | Node 24  | 1.00         | 1.03 to 1.10     | 1.02 to 1.04     |
| X6 `shout`, 64 bytes ASCII    | Chromium | 0.99 to 1.01 | **1.31 to 1.40** | **1.31 to 1.33** |
| X6 `shout`, 64 bytes ASCII    | Node 24  | 0.99 to 1.01 | **1.82 to 1.87** | **1.70 to 1.71** |
| X6 `shout`, 64 bytes accented | Chromium | 1.00 to 1.01 | 1.23             | 1.06 to 1.07     |
| X6 `shout`, 64 bytes accented | Node 24  | 0.99 to 1.00 | 1.31 to 1.34     | 1.13 to 1.14     |

Memory is s3b's for every version (64 or 128 KiB, the same page count); the `.wasm` is the same, 9,553 bytes; the glue grows by 222 bytes for d1 (52 gzipped) and 189 for d2 (61 gzipped).

### W3, the three floors against j1w

`scripts/bench-json-grid.mjs --decode --only W3`, three runs of 24 rounds ([RESULTS-decode-chromium.md](../../../bench/json/grid/RESULTS-decode-chromium.md), [RESULTS-decode-node24.md](../../../bench/json/grid/RESULTS-decode-node24.md)). The ratio to j0 as the grid gives it, and d3's to j1w taken round by round from the same raw rounds (`scripts/stats.mjs`). The A/A's margin, j0 again, is 0.013 in Chromium.

| Version                  | Chromium, / j0                                 | Node 24, / j0                                  | Bytes (gzip)    |
| ------------------------ | ---------------------------------------------- | ---------------------------------------------- | --------------- |
| j1w (s3b's glue)         | 1.195 to 1.211                                 | 0.701 to 0.707                                 | 26,736 (10,477) |
| j1w d1                   | 1.229 to 1.250                                 | 0.734 to 0.742                                 | 26,958 (10,528) |
| j1w d2                   | 1.216 to 1.252                                 | 0.741 to 0.746                                 | 26,925 (10,537) |
| d3, `h2c-floor out`      | 1.064 to 1.077                                 | 0.605 to 0.609                                 | 28,440 (11,461) |
| d3 / j1w, round by round | 0.889 to 0.892, intervals up to 0.885 to 0.897 | 0.862 to 0.863, intervals up to 0.860 to 0.865 |                 |

### Verdict, by the registered criteria

- **d1** fails: no gain on X3 ASCII in Chromium (0.98 to 1.01), and up to 1.87 of s3b on 64 bytes, 1.35 on X3 ASCII in Node 24, slower than j1w on W3 in both engines.
- **d2** gains on X3 ASCII in Chromium (0.81 to 0.83), and fails the rest: 1.31 to 1.71 of s3b on 64 bytes in both engines, 1.12 to 1.20 on X3 in Node 24 and on accented text, and slower than j1w on W3 in both engines. An option that gains in one engine and costs in the other fails.
- **d3** is not shown: on W3 in Chromium its median is 0.89 of j1w, and its intervals, widened by the A/A's 0.013, reach 0.907 to 0.910, over the bound of 0.90; X3 was not measured for it, as registered, so the gain's other half is not shown either (finding M001). It gains in Node 24 too, 0.86. Its cost, the builtins, a second module for an engine without them and a change of the code generation, is not measured by any floor.
- **Nothing lands**: the glue stays s3b's, `TextDecoder` for every string given back.

### What the figures show beyond the verdict

- A loop of `String.fromCharCode` is cheaper than `TextDecoder` for a few bytes in Chromium and dearer from some tens on, in both engines: 0.75 to 0.81 at 16 bytes, 1.31 to 1.87 at 64. The bound _L_ registered, 64, is on the wrong side of that crossing; a lower bound is a new option, to register before it is measured.
- W3's result, 26 characters, is no faster by d1 or d2 in Chromium, where X3's labels of 8 to 32 are, by d2: the strings and the calls differ, and these floors do not say why.
- The halves of decision 0067's floor do not add up: on W3 in Chromium, j1w is at 1.20 of j0, the text copied by the module alone (`h2c-floor in`) was at 1.39, the result made by the module alone (d3) is at 1.07, and both together (`h2c-floor`) at 0.745. Finding F329's figure, 1.39 to 0.745, compares both against the copy alone; the result made by the module alone is worth 0.89 of j1w.
