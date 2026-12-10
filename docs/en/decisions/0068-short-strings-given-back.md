# 0068: Short strings given back without `TextDecoder`

_French translation: [../../fr/decisions/0068-short-strings-given-back.md](../../fr/decisions/0068-short-strings-given-back.md)._

_Status: protocol registered on 2026-12-10, before any floor, prototype or measure, as the rule of the project asks. It answers finding F329 and idea I028, started by the owner on 2026-12-10 ("Go"). Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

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
