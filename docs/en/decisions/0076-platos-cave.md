# 0076: Plato's cave, image filters pixel by pixel beside JavaScript

_French translation: [../../fr/decisions/0076-platos-cave.md](../../fr/decisions/0076-platos-cave.md)._

_Status: protocol registered on 2026-12-15 (commit `d8b02d6`), before any version but the reference and before any measure, as the rule of the project asks; measured the same day at `81fbbf0`: H1, H2, H3, H6, H7 and H8 hold, H4 is undetermined, H5 is refuted by a criterion that measured the collector (M071). Run again in WebKit on 2026-12-15 at `34475eb`, for G10: H1, H2 and H3 hold there too (C's radius 3.5 times B's), H4 to H6 undetermined. Results and record below. Asked by the owner on 2026-12-15 (idea I041): a scene where Peras could lead JavaScript in the browser by its structure, WebAssembly's vectors, which JavaScript does not have. A study, not a change of the compiler: nothing lands, and the verdicts say where an advantage is shown, where it is not, and where it is undetermined._

## Context

What the repository measured beside JavaScript in a frame, read before writing this (finding M020):

- **Scenes computed pixel by pixel**: the garden of Apeiron 1.19 times as fast as TypeScript (decision 0013); the pond of lanterns 0.97 (decision 0029, H1 refuted); P2's plasma, drawn into a canvas in Chromium, 1.81 times TypeScript's time (decision 0047, P3). No scene so far was chosen for what WebAssembly has and JavaScript has not.
- **The frame to a canvas without a copy**: an array the page makes in the module's memory, `__perasHeap.array(kind, n)`, lent `inout` at each call and shown through its `view()` as an `ImageData`, costs 0.036 ms a frame more than TypeScript's own (decision 0047).
- **Frames, worst frames and memory over time** were measured on the fireflies and the stream (decision 0052), not on a scene that draws.

What the compiler does, read for this protocol in `crates/perasc-codegen-wasm/src/simd.rs`, and tried on 2026-12-15 on small functions built by `perasc build` at `cbc8b92`, the functions that use SIMD read from the module as the editor extension reads them (`packages/vscode-peras/src/wasm.ts`), and the IR printed (`perasc_driver::compile_ir`, then `perasc_ir::optimize`, finding M064); no time was taken:

- **A loop is vectorized** when every element is read or stored at its counter `i` itself, its lanes `i32`, `f32` or `f64`, its operations `+ - *`, bitwise operations, shifts and comparisons under a mask. `acc[i] = acc[i] + row[i] * w` over two `Array<i32>` is vectorized, its checks moved before the loop; so is a colour computed from `b[i]` into `out[i]` with an `if` that clamps.
- **It is not** when an element is read at `i + k` (a neighbour, as every convolution reads), when it is stored at `y * W + x`, or when the elements are `u32`.
- **An element of an array of arrays** cannot be bound, `const row = rows[j]` is E0209 ("cannot move an element out of its array"); passed to a function, `addInto(& acc, rows[j], w)`, it is lent, with no copy (`buf.get.handle` in the IR).
- **A module variable cannot be an array** (decision 0023), and the page can make in the module's memory only arrays of numbers: an array of rows cannot be kept from one frame to the next, so a Peras version that adds rows made of rows builds them in the call, each frame.
- **`performance.now()`** is rounded to 100 µs in a page that is not isolated from other origins, and to 5 µs in one that is (Chromium's coarsening of timers): the page measured is served isolated, so that a frame of a few milliseconds is timed to its microseconds.

## The image

In the seventh book of the _Republic_ (514a–517a), Plato's prisoners are chained facing the wall of a cave; behind them a fire burns, and between the fire and their backs figures are carried along; the prisoners see only shadows, and take them for the world. Here the fire flickers, the figures walk, the warm air sways the wall, and the shadows are blurred: the farther from the things, the softer the shade. The blur's radius grows until the frame no longer keeps sixty a second: the point where the shadows stop moving smoothly is the measure. The poetry shows what the probes measure and never decides (decision 0013, the garden of Apeiron).

## The scene

One frame, numbered _t_, with a blur of radius _r_, is drawn by every version as `bench/cave/cave-written.ts` says, in this order:

1. **The fire and the figures**, at half size, 240 by 135: the flame flickers by a hash of _t_ and sways by a triangle wave; each pixel's light falls with the square of its distance to the flame, with a grain of the rock drawn from a hash of the pixel, clamped to 0 to 255; five figures, a body and a head each, two ellipses that walk and bob by triangle waves, darken the light to a quarter where they stand.
2. **The wall**: the half image stretched to 480 by 270, each row shifted by a sway of the warm air, a triangle wave of the row and of _t_; each pixel takes the nearest of the half image, its column clamped to the edge. This is the resizing.
3. **The blur**, a tent of radius _r_, across then down, each tap _k_ from −*r* to _r_ weighted _r_ + 1 − |_k_|, the edge repeated; the sum normalized by multiplying by ⌊2²² / (_r_ + 1)²⌋, adding 2²¹ and shifting by 22. This is the convolution: 2 _r_ + 1 taps a pixel a pass, the cost that grows with the radius.
4. **The colour of the fire**: red ⌊300 _v_ / 256⌋ clamped to 255, green ⌊180 _v_ / 256⌋, blue ⌊90 _v_ / 256⌋, opaque, in the canvas's bytes. This is the conversion of colour.

**The same pixels everywhere.** Every number is an integer of 32 bits, every sum and product within 2³¹ for _r_ from 0 to 239 (the largest product is 255 × 2²²), so every version gives the same bytes, and a vector lane the same as a scalar; the hash is lowbias32 (Wellons, 2018), as decisions 0013 and 0029. `bench/cave/cave-written.ts`, at the commit that registers this protocol, says every number and every order; each other version translates it.

## The versions

- **A, TypeScript as usually written**, `bench/cave/cave-written.ts`: the specification itself, as a canvas filter is usually written: one byte a value (`Uint8ClampedArray`), x and y loops, each tap's index clamped by `Math.min` and `Math.max`, the figures an array of arrays made each frame, the colour written a byte at a time into the `ImageData`. The baseline a user has (finding M053).
- **B, TypeScript written for speed**, `bench/cave/cave-fast.ts`, written after this registration from A: planes of `Int32Array` kept across frames, the figures in a typed array, the pass across with its edges apart and its middle without clamps, the pass down as rows added into a row (for each row drawn, each tap's source row multiplied and added), the colour as one word into an `Int32Array` over the `ImageData`'s bytes; nothing allocated in a frame. Shown in full, so that it can be bettered (decision 0054, G9).
- **C, Peras**, `bench/cave/cave.peras`, written after this registration from A and B, as a Peras user writes it with what the compiler gives today, built for production (`--allocator tlsf`; `--simd on`, the default): B's structure, the canvas's pixels an `Array<i32>` made by the page in the module's memory and lent `inout`, shown through its view, no copy (decision 0047); the planes it needs made in the call. Its errors met while written are kept, run by run, in `bench/cave/ease/`.
- **F, the floor**, `bench/cave/cave-floor.wat`, WebAssembly written by hand and assembled by `cargo run --release -p perasc-runtime --example wat2wasm`: C's layout, the planes and the pixels in the module's memory, nothing allocated in a frame, and 128-bit vectors where a vectorizer that read neighbours could put them: the pass across with its loads at `i + k`, the pass down, and the colour stored at a row's offset; the fire and the wall scalar, as C's. It is not a version a user writes: F against C is the room the compiler leaves, the least cost this layout allows (finding M041).
- **A′ and C′, the controls**: A under a second name, transpiled again, and C built a second time into another directory, each loaded as a module of its own and timed in the same rounds (findings M042, M061).

Rust is not a version: the question is Peras beside JavaScript, which a page has; decision 0029 measured Peras at 0.89 of Rust's speed on a scene of the same kind. No npm package is installed for any version (finding M004).

## How a frame is timed in headless Chromium

- **The browser**: Chromium of `/opt/pw-browsers/chromium` (`PERAS_CHROMIUM`), driven by Playwright, headless; its version recorded with the machine, Node's version and the commit (G4). One page, served by the script on `localhost` with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`; the page checks `crossOriginIsolated` and the run stops if it is false.
- **No `requestAnimationFrame` in the measure**: headless Chromium does not pace frames to a display, and its callbacks' cadence is not the work's. A frame is the call that draws it and the `putImageData` that shows it into the version's own canvas of 480 by 270, timed together by `performance.now()` on the main thread, frames back to back. The budget of sixty a second is 16.667 ms of that time. What it leaves out, the compositor and the screen, is the same for every version and is not measured.
- **Warm-up**: one round of every version that is not kept, and 20 frames before each timed series.
- **The order** of the versions alternates round by round, one round in order, the next reversed (G7); nothing else runs on the machine meanwhile (finding M032).
- **The same pixels, before any time** (G8): at (_t_, _r_) = (0, 0), (37, 3), (120, 16) and (301, 48), the SHA-256 of each version's canvas (`getImageData`, `crypto.subtle`) equals A's; and each timed series ends on a frame whose digest is compared with A's at the same _t_ and _r_: a series that does not show its work fails the run (finding M051).

## What is measured, registered now

1. **The radius held at sixty frames a second** (R60): for each version, each round, the largest _r_ from 0 to 239 at which the 99th percentile of 100 frames (_t_ = 0 to 99, after 20 to warm up), by nearest rank, is at most 16.667 ms; found by bisection, which takes the cost as growing with _r_. 15 rounds, the versions alternating; per version, the median; per round, the ratios C/A, C/B, F/C and the controls C′/C and A′/A.
2. **The time of a frame at fixed radii**, _r_ = 0, 8 and 32: 21 rounds, each version 60 frames at each radius after its 20 to warm up, the versions alternating; per series, the median frame. Per round, the ratios C/A, C/B, F/C, A′/A and C′/C at each radius; and **the cost of a radius**, each version's slope of its median frame on _r_ by least squares over the three radii, in ms per unit, its ratio C/B per round. Each ratio decided on with the 95 % interval of its median, a seeded bootstrap of 10,000 resamples (`scripts/stats.mjs`, G6).
3. **The worst frames**: at _r_ = 8, each version's frames of measure 2 pooled over its rounds, their median, 99th percentile and maximum, the 99th percentile over the median; per round, the ratio of C's 99th percentile to B's.
4. **Memory over time**: each version alone in a fresh page, 18,000 frames at _r_ = 8 (five minutes at sixty a second, run back to back), in chunks of 1,000. After each chunk: its time; the JavaScript heap used (`Runtime.getHeapUsage` through the Chrome DevTools Protocol, after no forced collection); the bytes outside the heap that the version holds, its typed arrays for A and B, its module's `memory.buffer.byteLength` for C and F. Per version: the peak of their sum, and the drift, the sum at the end over the sum after the second chunk.
5. **The load on the processor**: the main thread's busy time per frame at _r_ = 8, from the Chrome DevTools Protocol's `Performance.getMetrics` (`TaskDuration`, `ScriptDuration`) read before and after each series of measure 2, over the 16.667 ms budget, as decision 0012 counts the time a core is kept busy. Every version runs on the main thread alone: this is a share of one core.
6. **Bytes shipped**: each version's JavaScript and WebAssembly, raw and gzipped; A and B transpiled by `typescript` to ES2022, as `scripts/bench-frame.mjs` does.
7. **Ease of writing**: each version's lines, blank lines and comments aside; the notions it asks beyond plain JavaScript (typed arrays, a view over another's bytes, `inout`, `&`, a function to add rows so that a loop is vectorized, the planes made each frame); the errors met while writing C, with their codes, each friction entered as a finding.
8. **The noise** (decision 0054, G5): `--aa`, three runs of measure 2 with A against A′ and C against C′ only, at 21 rounds; the smallest detectable effect is the largest half-width of their 95 % intervals.

`node scripts/bench-cave.mjs` runs them and writes `bench/cave/results.json`, every round's raw times, and `bench/cave/RESULTS.md`; `--check` runs every line of it once at a small size (one round, five frames a series, R60 on [0, 7], 2,000 frames of memory) and writes nothing (finding M060); `--aa` the noise. A scene page, `bench/cave/scene.html`, served by `node scripts/bench-cave.mjs --scene`, shows A and C side by side, the radius growing by one each second while a version keeps its budget, the figures of `RESULTS.md` beneath; it decides nothing.

## The hypotheses and their criteria, registered now

A verdict holds when the 95 % interval of its ratio is wholly on its side of the threshold, is refuted when it is wholly on the other side, and is undetermined otherwise, or when the control it rests on is outside its band, or when a value could not be measured (finding M001, G6).

- **H1, a larger radius at sixty frames a second.** C's R60 is at least 1.25 times B's. Rests on C′/C's R60 within 0.80 to 1.25, a band set by the trial recorded below, where one round's R60 is a coarse figure.
- **H2, a cheaper radius.** C's slope is at most 0.75 of B's. Rests on C′/C's slope within 0.90 to 1.10.
- **H3, a faster frame where the blur is the work.** At _r_ = 32, C's frame is at most 0.80 of B's. Rests on C′/C and A′/A within 0.95 to 1.05.
- **H4, shorter worst frames.** At _r_ = 8, C's 99th percentile is at most 0.90 of B's, and its 99th percentile over its median at most B's. Rests on C′/C's 99th percentile within 0.90 to 1.10.
- **H5, no drift.** Over 18,000 frames, C's memory at the end is within one page of 64 KiB, or 1 %, of its memory after the second chunk, though C makes its planes each frame.
- **H6, no more memory.** C's peak, heap and bytes outside it, is at most 1.10 times B's, or one page of 64 KiB more (finding M037).
- **H7, few bytes more.** C's JavaScript and WebAssembly, gzipped, are at most 8 KiB more than B's, the size of a small image.
- **H8, as easy to write as JavaScript written for speed.** C's lines are at most 1.25 times B's, blank lines and comments aside (decision 0029's H6).

Against A, the baseline a user has, every figure is reported beside B's: C's R60 over A's, its frames, its worst frames, its memory and its bytes; they are not judged, as B is the stronger JavaScript.

**The floor**: F's R60 and slope against C's are reported. Where F's R60 is at least 1.5 times C's, the room is entered as an idea for the owner (a vectorizer that reads neighbours at `i + k` and stores at a row's offset); nothing is built in the compiler without the owner.

What the verdicts say together, said now: a hypothesis that holds is an advantage of Peras over JavaScript in Chromium shown on this machine, for this scene; one refuted is an advantage not there; none holding is said plainly.

## What this cannot show, said now

- One machine, one engine, headless: Firefox and Safari, whose JavaScript and WebAssembly compilers differ, are not run, and a phone may order the versions otherwise. A public claim needs another processor or engine (G10).
- Integers only, so that every version gives the same bytes: a filter in floats would give `f64` two lanes, or `f32` four, which JavaScript computes in `f64` unless written with `Math.fround` at each step; that is not measured.
- The blur is a convolution of 2 _r_ + 1 taps, as the specification says; a running sum, whose cost does not grow with the radius, would serve every language and is not measured.
- One thread: `parallel for` (decision 0031) and JavaScript's workers would share the rows; that is decision 0052's T1 to T3, not this one.
- The authors wrote every version, from A; an expert of JavaScript may write B faster, and B is shown in full so that one can.
- What is measured on the main thread leaves out the compositor and the screen.

## Record

| When (2026-12-15)       | Commit        | Step                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| before the registration | —             | The reference written in TypeScript, then drawn in Chromium at four frames and radii, to see that the specification draws and is deterministic. Seen on the first renders, before any other version: at 640 by 360 the sway made the edges of the shadows a saw, so it is slower and wider; A took about 7 ms a frame at _r_ = 0 and 3 ms more a unit of radius, a radius held near 3, too coarse for a probe in whole radii, so the wall is 480 by 270 and the light falls faster. These times are informal, of the reference alone, taken before any threshold, and bear on no ratio. The definition of R60 then tried on A alone, in one page, nine times (finding M054): 12, 11 and 10 with the 99th percentile of 100 frames; 7, 5 and 11 of 200 frames; 11, 13 and 8 with the median of 100 frames instead. One round's R60 moves by a third whatever its definition, so the probe keeps the owner's 99th percentile of 100 frames, is taken over 15 rounds rather than 11, its control's band is 0.80 to 1.25, and the cost of a radius (measure 2), which reads every frame, is the finer figure. |
| after the registration  | (this commit) | B, C and F written from A; B and C drafted in the scratchpad while the protocol's checks ran, after its text was fixed and before its commit, no time taken. Each gives A's pixels bit for bit at the four frames of G8 and at the last frame of every series (`node scripts/bench-cave.mjs --check`). C was refused twice before it built (`bench/cave/ease/`): `w += if (k < 0) { 1 } else { -1 };`, E0100, then `w += k < 0 ? 1 : -1;`, E0104 "unexpected `1`, expected `;`": Peras has no conditional expression, and its message does not say so; written as an `if`. The scene page, `bench/cave/scene.html`, and the script, `scripts/bench-cave.mjs`. The times the `--check` prints, one round of five frames, are informal and bear on no verdict.                                                                                                                                                                                                                                                                                                                                              |

### The measure (2026-12-15)

`node scripts/bench-cave.mjs` at `81fbbf0`, after its `--check` passed on the same commit; [`bench/cave/RESULTS.md`](../../../bench/cave/RESULTS.md), every round's raw times in `bench/cave/results.json`. An Intel Xeon at 2.30 GHz, 4 cores, Node 24.22.3, Chromium 158.0.8127.88 headless, the page isolated. Every version gave A's pixels at the four frames of G8 and at the last frame of every series. The noise, `--aa` on the same commit: [`bench/cave/AA.md`](../../../bench/cave/AA.md).

| Version                  | R60, median of 15 rounds | A frame at _r_ = 0, 8 and 32, ms | Cost of a radius, ms a unit | 99th percentile at _r_ = 8, ms | Gzip bytes | Lines |
| ------------------------ | -----------------------: | -------------------------------- | --------------------------: | -----------------------------: | ---------: | ----: |
| A, TypeScript as written |                        5 | 3.88, 18.30, 58.04               |                       1.684 |                          28.43 |      1,536 |    95 |
| B, TypeScript for speed  |                       12 | 2.60, 9.29, 31.99                |                       0.924 |                          16.66 |      1,643 |   106 |
| C, Peras                 |                       31 | 1.85, 3.83, 13.26                |                       0.365 |                           6.75 |      7,001 |   132 |
| F, the floor, by hand    |                       48 | 1.22, 2.13, 6.62                 |                       0.169 |                           3.84 |      1,126 |   233 |

**The noise** (`--aa`, three runs of 21 rounds, A against A′ and C against C′): the half-widths of the intervals are 0.004 to 0.018 but one, C′/C at _r_ = 0 in the first run, 0.121 (0.997 to 1.240, one round's outlier); the smallest detectable effect is that largest half-width, 0.121, and 0.018 at _r_ = 8 and 32, where the hypotheses are judged. Every ratio below on which a verdict rests is farther from 1 than that.

The ratios, the median of the rounds' ratios and its 95 % interval:

| Ratio | R60                    | _r_ = 32               | Cost of a radius       | 99th percentile at _r_ = 8 |
| ----- | ---------------------- | ---------------------- | ---------------------- | -------------------------- |
| C/B   | 2.615 (2.267 to 3.455) | 0.411 (0.403 to 0.416) | 0.391 (0.381 to 0.402) | 0.387 (0.316 to 0.428)     |
| C/A   | 6.000 (5.167 to 6.800) | 0.228 (0.226 to 0.230) | 0.216 (0.214 to 0.219) | 0.220 (0.209 to 0.238)     |
| F/C   | 1.632 (1.444 to 1.913) | 0.494 (0.488 to 0.526) | 0.468 (0.458 to 0.507) | —                          |
| C′/C  | 0.967 (0.875 to 1.148) | 1.004 (0.994 to 1.015) | 0.988 (0.941 to 1.007) | 1.028 (0.880 to 1.179)     |
| A′/A  | 1.000 (0.833 to 1.500) | 1.008 (0.996 to 1.022) | 1.011 (0.995 to 1.027) | —                          |

The verdicts, each by its registered criterion:

| Hypothesis                                    | Verdict          | Measured                                                                                                                                                                                                                                                                                   |
| --------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| H1, a larger radius at sixty frames a second  | **holds**        | C's R60 2.615 times B's (2.267 to 3.455), threshold 1.25; C′/C 0.967 (0.875 to 1.148), within 0.80 to 1.25                                                                                                                                                                                 |
| H2, a cheaper radius                          | **holds**        | C's slope 0.391 of B's (0.381 to 0.402), threshold 0.75; C′/C 0.988 (0.941 to 1.007), within 0.90 to 1.10                                                                                                                                                                                  |
| H3, a faster frame where the blur is the work | **holds**        | at _r_ = 32, 0.411 of B's frame (0.403 to 0.416), threshold 0.80; C′/C and A′/A within 0.95 to 1.05                                                                                                                                                                                        |
| H4, shorter worst frames                      | **undetermined** | C's 99th percentile 0.387 of B's (0.316 to 0.428) and its 99th over median 1.760 against B's 1.791; but the control C′/C, 1.028 (0.880 to 1.179), is not within 0.90 to 1.10, and C′'s own 99th over median, 1.871, is above B's: the worst frames of 60 a series move more than the bound |
| H5, no drift                                  | **refuted**      | C's sum at the end 1.145 of its sum after the second chunk (3,820 KiB against 3,337); see below: the module's memory did not move, the heap did                                                                                                                                            |
| H6, no more memory                            | **holds**        | C's peak 3,836 KiB, 1.085 times B's 3,536, bound 1.10                                                                                                                                                                                                                                      |
| H7, few bytes more                            | **holds**        | C ships 7,001 bytes gzipped, 5,358 more than B, bound 8 KiB                                                                                                                                                                                                                                |
| H8, as easy to write as JavaScript for speed  | **holds**        | 132 lines against 106, 1.245, bound 1.25; two errors met (below)                                                                                                                                                                                                                           |

**What H5 shows.** C's module kept 1,984 KiB of memory, 31 pages, from the first chunk to the last, and two blocks alive after each chunk, the canvas's array and one more, the same two from the first chunk to the last, though it makes its planes each frame: TLSF gave back every block. What moved is the JavaScript heap, sampled without a collection, from 1,283 to 1,836 KiB; B's moved as much (1.135) and A's the other way (0.695). The criterion, written on the sum, measured when the collector had last run, not a drift of the program: an error of method, M071. The verdict stays as registered.

**The load on the processor.** The main thread was busy 3.95 ms a frame for C at _r_ = 8, 24 % of the budget, against 9.66 ms for B (58 %) and 18.75 ms for A (113 %, over the budget): one core's share, as every version runs on the main thread.

**Ease.** C asked what B asks (typed planes, a word a pixel over the canvas's bytes) and more: the pixels made by the page in the module's memory (`__perasHeap.array`), lent with `inout` and `&`; the rows added through a function, `addRow`, so that the loop is vectorized and an element of an array of rows is lent (binding it, `const row = rows[j]`, is E0209, whose fix, `.copy()`, would copy a row per tap: F347); the planes made each frame by `push`, as a module variable cannot be an array and an array has no constructor of a length. Two errors before it built: an `if` as a value (E0100), then `k < 0 ? 1 : -1` (E0104, "unexpected `1`, expected `;`"): Peras has no conditional expression, and its message does not say so (F346).

**The floor.** F's R60 is 1.632 times C's, above the 1.5 registered: the room is entered as idea I043, a vectorizer that reads neighbours at `i + k` and stores at a row's offset, for the owner; nothing is built.

**What the verdicts say together.** On this machine, in Chromium, for this scene, Peras holds a blur 2.6 times as wide at sixty frames a second as JavaScript written for speed, and six times as wide as JavaScript as usually written; a unit of radius costs it 0.39 of the first's time. It is the structure that does it: the pass down, rows added at their index, runs in WebAssembly's vectors, four pixels an instruction, which JavaScript has no way to write. Its worst frames are shorter, but steadier frames are not shown. It ships 5.2 KiB more than JavaScript, and writes 25 % more lines. A public claim needs another processor or engine (G10), not run.

### The scene (2026-12-15)

![The scene: on the left, A holds a radius of 3, its shadows sharp; on the right, C holds 29, its shadows soft](../../../bench/cave/scene.png)

`node scripts/bench-cave.mjs --scene`, after 90 seconds in headless Chromium; the picture is `bench/cave/scene.png`. A and C draw the same frames side by side, each radius kept for a hundred frames and grown while their 99th percentile, by nearest rank, stays within the budget, as R60's probe; both run in one page and one frame of the browser, so the radii it reaches, 3 and 29 here, are near the measure's 5 and 31, not it. Corrected after the measure, before this record: the page first judged each second's frames and grew the radius before sixty were gathered, so A was shown growing to 25 at 50 ms a frame; then without a warm-up, so A broke at its first radius. It decides nothing; the figures beneath it are read from `results.json`.

### A departure registered before it runs: the same measure in WebKit, G10 (2026-12-15)

Asked by the owner on 2026-12-15, so that the figure may be shown among the README's measured results, which asks G10 of decision 0054 (another processor or engine). Registered here before any time is taken in WebKit:

- **The same protocol, in WebKit** (Safari's engine, the build of the pinned Playwright, installed by `scripts/install-browser.mjs webkit`), by `node scripts/bench-cave.mjs --browser webkit`: the same versions built the same way, the same pixels checked before any time, the same sizes, rounds, order and warm-up, the same criteria and thresholds; written to `results-webkit.json` and `RESULTS-webkit.md` beside Chromium's.
- **The noise first**: three A/A runs of measure 2 in WebKit (`--aa --browser webkit`, `AA-webkit.md`), before the measure.
- **What WebKit cannot give**: it has no CDP, so the main thread's busy time (measure 2's column) and the heap (measure 4) are not read; measure 4 gives the bytes outside the heap only. H5 and H6, which rest on the heap, are undetermined in WebKit, never held (M001); the busy time decides no hypothesis.
- **What a public claim may say**: a figure is shown only where both engines give a verdict on the same side; it quotes both engines and the lesser of their intervals. Where WebKit does not confirm Chromium, the README says so, and the claim keeps to Chromium with its engine named.
- `--check --browser webkit` ran every line once at a small size before this was written, to see that the harness works there; its figures are a check's and are not read.

### The measure in WebKit (2026-12-15)

At `34475eb`, by `node scripts/bench-cave.mjs --browser webkit` ([RESULTS-webkit.md](../../../bench/cave/RESULTS-webkit.md), every round in [results-webkit.json](../../../bench/cave/results-webkit.json)), in WebKit 27.2, the build of the pinned Playwright, on another processor than Chromium's run (a Xeon at 2.10 GHz against 2.30 GHz). The same pixels were checked before any time. **The noise first** ([AA-webkit.md](../../../bench/cave/AA-webkit.md)): three runs of measure 2, every A/A interval containing 1, the smallest detectable effect 0.047 at _r_ = 0 and 0.028 at most at _r_ = 8 and 32.

| Hypothesis                                    | Verdict in WebKit | The figures                                                                                                                          |
| --------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| H1, a larger radius at sixty frames a second  | **holds**         | R60 of C 15, of B 4: C/B 3.500 (3.000 to 3.750), threshold 1.25; C′/C 1.000 (0.867 to 1.143), within 0.80 to 1.25                    |
| H2, a cheaper radius                          | **holds**         | slope C/B 0.374 (0.371 to 0.381), threshold 0.75; C′/C 0.979 (0.974 to 1.027)                                                        |
| H3, a faster frame where the blur is the work | **holds**         | at _r_ = 32, C/B 0.418 (0.415 to 0.423), threshold 0.80; C′/C 0.991 (0.975 to 1.010), A′/A 0.992 (0.976 to 1.014)                    |
| H4, shorter worst frames                      | **undetermined**  | C's 99th percentile 0.588 of B's (0.517 to 0.630), but its 99th over median 1.899 against B's 1.746, and C′/C 0.941 (0.829 to 0.996) |
| H5, no drift                                  | **undetermined**  | the heap is not read in WebKit; the bytes outside it do not move (1,984 KiB from the second chunk to the end)                        |
| H6, no more memory                            | **undetermined**  | the heap is not read in WebKit                                                                                                       |
| H7, few bytes more                            | **holds**         | the same modules as in Chromium: 7,001 bytes gzipped, 5,358 more than B                                                              |
| H8, as easy to write as JavaScript for speed  | **holds**         | the same sources: 132 lines against 106, 1.245                                                                                       |

**What both engines say together.** H1, H2 and H3 hold in Chromium and in WebKit, on two processors: by the rule registered for a public claim, the figure may be shown, quoting both engines. Peras holds a blur **2.6 times as wide** at sixty frames a second as JavaScript written for speed in Chromium (2.3 to 3.5) and **3.5 times** in WebKit (3.0 to 3.75), and against JavaScript as usually written 6.0 times in Chromium and 14 times in WebKit (6.5 to 15, A holding a radius of one or two there). The floor F stays 2.2 times beyond C in WebKit, as in Chromium: the room left to the compiler's vectorizer, idea I043's. Measure 4's last column, C's last chunk 1.252 times its third in WebKit, is a time read beside memory and decides nothing; it is reported.
