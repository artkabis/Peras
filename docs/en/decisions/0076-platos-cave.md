# 0076: Plato's cave, image filters pixel by pixel beside JavaScript

_French translation: [../../fr/decisions/0076-platos-cave.md](../../fr/decisions/0076-platos-cave.md)._

_Status: protocol registered on 2026-12-15, before any version but the reference and before any measure, as the rule of the project asks. Asked by the owner on 2026-12-15 (idea I041): a scene where Peras could lead JavaScript in the browser by its structure, WebAssembly's vectors, which JavaScript does not have. A study, not a change of the compiler: nothing lands, and the verdicts say where an advantage is shown, where it is not, and where it is undetermined._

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

| When (2026-12-15)       | Commit | Step                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| before the registration | —      | The reference written in TypeScript, then drawn in Chromium at four frames and radii, to see that the specification draws and is deterministic. Seen on the first renders, before any other version: at 640 by 360 the sway made the edges of the shadows a saw, so it is slower and wider; A took about 7 ms a frame at _r_ = 0 and 3 ms more a unit of radius, a radius held near 3, too coarse for a probe in whole radii, so the wall is 480 by 270 and the light falls faster. These times are informal, of the reference alone, taken before any threshold, and bear on no ratio. The definition of R60 then tried on A alone, in one page, nine times (finding M054): 12, 11 and 10 with the 99th percentile of 100 frames; 7, 5 and 11 of 200 frames; 11, 13 and 8 with the median of 100 frames instead. One round's R60 moves by a third whatever its definition, so the probe keeps the owner's 99th percentile of 100 frames, is taken over 15 rounds rather than 11, its control's band is 0.80 to 1.25, and the cost of a radius (measure 2), which reads every frame, is the finer figure. |
