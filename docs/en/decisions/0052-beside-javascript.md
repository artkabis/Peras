# 0052: Peras beside JavaScript: latency, memory over time, threads

_French translation: [../../fr/decisions/0052-beside-javascript.md](../../fr/decisions/0052-beside-javascript.md)._

_Status: protocol registered on 2026-11-30, before any measure, as the rule of the project asks; its definitions tested on a first version (finding M003). Asked by the owner on 2026-11-30, after decision 0051: where Peras is of real use on the web beside JavaScript. A study, not a change of the compiler: nothing lands, and the verdicts say where an advantage is shown, where it is not, and where it is undetermined._

## Context

What the repository measured beside JavaScript, read before writing this (finding M020). The TypeScript of the benchmarks is JavaScript once V8 runs it: "TypeScript" below means JavaScript in V8.

- **Speed on one thread depends on the work.** Peras digests the stream of sensors 2.01 to 2.27 times as fast as JavaScript written for speed (decision 0015) and aggregates data 3 times as fast as idiomatic JavaScript, but at 0.28 to 0.35 of the speed of JavaScript written for speed (decision 0014). The pond takes 0.934 of JavaScript's time, the garden 1.107, the ledger 1.59, P2 1.89 (`bench/parallel`, decision 0046, `bench/frame/PARALLEL.md`); decisions 0049 and 0051 found little left to gain on P2.
- **Memory**: at 4,000,000 rows, Peras's peak is 0.23 times idiomatic JavaScript's, while JavaScript written for speed adds almost nothing (decision 0014). Over an hour, Peras's memory stays at 832 KiB under TLSF (`bench/arena/LONG.md`), with no JavaScript beside it.
- **Latency**: the stream's 99th percentile at 100,000 rows is 31.8 ms in Peras, 66.5 in JavaScript written for speed, 115.2 as written; but 1.74 times its median in Peras, 1.60 and 1.56 in JavaScript (decision 0015, H5 refuted). No measure of the frames of a scene that allocates, nor of the collector's pauses.
- **Threads**, four in Chromium, against JavaScript's workers on shared memory: the garden 0.32 of JavaScript's time on one thread, its workers 0.38; the pond 0.417 against 0.441; P2 0.654 against 0.566 (`bench/parallel`, `bench/frame/PARALLEL.md`). Only at four threads; no scaling, no cost of starting the threads.

What the compiler and its loader allow, read for this protocol:

- **An owned module has no clock**: `Instant.now()` is a managed module's only (`agents/today.md`). Each frame is timed by JavaScript around a call, in every version alike.
- **A module variable cannot be an array** (decision 0023): a scene whose state lives across frames takes it lent, as `__perasHeap.array("f64", n)` made by JavaScript and passed `inout` at each call, as the garden takes its pixels.
- **A module's threads are `navigator.hardwareConcurrency` less one workers, at most 15** (`crates/perasc-codegen-wasm/src/lib.rs`, the loader), beside the calling thread: a page measured at k threads defines `navigator.hardwareConcurrency` as k before the module loads.
- **Node reports the collector's pauses** to a `PerformanceObserver` of `gc` entries (`node:perf_hooks`); Chromium gives a page no such entries. Pauses are measured in Node only.

## The programs and the versions

Every version of a program gives the same result as the others before any time is taken, checked at each run.

- **L1, the fireflies frame by frame**: decision 0043's W2 (`bench/arena/frame.peras`), 10,000 fireflies on a 64 × 64 grid, each frame the grid of arrays built again and each firefly's neighbours gathered into an array, read and dropped: the temporaries a collector must take back. Written for this study as `frame(xs, ys)`, the positions lent across frames.
  - **A, JavaScript as written**, `bench/latency/fireflies.ts`: the same code, arrays of arrays and an array of neighbours per firefly.
  - **B, JavaScript written for speed**, `bench/latency/fireflies-fast.ts`: typed arrays, the grid by a counting sort into one `Int32Array`, the neighbours read in place, no allocation in a frame.
  - **C, Peras**, `bench/latency/fireflies.peras`, built for production (`--allocator tlsf`).
- **L2, the stream of sensors batch by batch**: decision 0015's digest, its versions A (`examples/stream/src/digest.ts`), B (`bench/stream/digest-optimized.ts`) and C (`examples/stream/src/telemetry.peras`, `--allocator tlsf`), batches of 10,000 rows; strings, the other kind of garbage.
- **T1 to T3, threads**: the garden (`bench/parallel/garden-rows.peras` against `garden-rows.ts` on workers), the pond (`pond-bands.peras` against `pond-rows.ts`) and P2 (decision 0047's frame, as `scripts/bench-frame-par.mjs` runs it), in Chromium (`/opt/pw-browsers/chromium`), the page cross-origin isolated, JavaScript's workers and Peras's threads sharing one memory, both on the same number of threads.

The TypeScript is transpiled by `typescript` to ES2022, as `scripts/bench-frame.mjs` does: no package beyond those the project has (finding M004). The script, `scripts/bench-vs-js.mjs`, with a `--check` of small sizes run with every check of the project, is written before the first measure and committed with its programs (finding M002).

## What is measured, registered now

1. **Latency** (L1, L2), in Node: each version in a process of its own, so that one version's garbage is not collected in another's time, the processes in an order that alternates, five processes a version. A process runs 120 frames (L1) or 20 batches (L2) to warm up, then 3,600 frames (a minute at 60 a second) or 1,000 batches, each timed by `performance.now()`. Per version, pooled over its processes: the median, the 99th and 99.9th percentiles and the maximum; the 99th percentile over the median; the frames over twice the version's own median, and over 16.7 ms. The collector's pauses: their number, their sum and the longest, from the `gc` entries. L1 also in Chromium, one page a version, the same counts but the pauses.
2. **Memory over time** (L1), in Node: each version in a process of its own, 216,000 frames, an hour at 60 a second run back to back, in chunks of 1,000. After each chunk: its time; the process's resident memory and, for A and B, the heap used (`process.memoryUsage()`); for C, the module's memory (`memory.buffer.byteLength`) and the blocks alive after the call. Drift, as `bench/arena/LONG.md` measures it: the resident memory at the end over after the tenth chunk; the median time of the last 10 chunks over that of chunks 11 to 20.
3. **Threads** (T1 to T3), in Chromium: each version at 1, 2 and 4 threads, 21 rounds of each program in one page, the versions and thread counts alternating round by round (finding M017); the time a frame, the speed-up over the same version on one thread, the CPU time of every thread over the wall time; and the time from loading the module to the first frame drawn, threads started, in a fresh page, five pages a version.
4. **Bytes shipped**: each version's JavaScript and WebAssembly, raw and gzipped.
5. **Ease**: each version's lines, blank lines and comments apart; the notions it asks beyond plain JavaScript (typed arrays, workers, shared memory, `Atomics`, `inout`, `parallel for`, its parts); the errors met while writing it, with their codes.
6. **The noise** (finding M042): A and C each run as a second version under another name, in its own processes (L1, L2, memory) or in the same rounds (threads), A/A and C/C.

Every run records the machine, Node's and Chromium's versions and the commit (finding M016).

## The hypotheses and their criteria, registered now

A verdict holds, is refuted, or is undetermined when the control it rests on is outside its band or a value could not be measured (finding M001).

- **H1, shorter worst frames.** On L1 and on L2, C's 99th percentile and its maximum are at most 0.90 of both A's and B's, in Node. Rests on A/A and C/C giving 0.90 to 1.10 for those two figures.
- **H2, steadier frames.** On L1 and on L2, C's 99th percentile over its median is at most B's. Rests on the same controls.
- **H3, no pause.** On L1, C's frames are not lengthened by the collector: the sum of the pauses during C's frames is at most 1 % of their time, where it is reported for A and B beside.
- **H4, less memory.** On L1, C's peak resident memory is at most 0.90 of A's; against B it is reported, not judged.
- **H5, no drift.** Over 216,000 frames, C's resident memory at the end is within one page of 64 KiB, or 1 %, of its memory after the tenth chunk, no block alive after a call, and its time drift at most C/C's own plus 0.05.
- **H6, faster on threads.** On at least two of T1 to T3, C at 4 threads takes at most 0.95 of JavaScript's workers at 4 threads, the C/C control within 0.95 to 1.05.
- **H7, better scaling.** On at least two of T1 to T3, C's speed-up from 1 to 4 threads is at least JavaScript's.
- **H8, a faster start.** On T1 to T3, C's time to the first frame at 4 threads is at most JavaScript's.

What the verdicts say together, said now: a hypothesis that holds is an advantage of Peras over JavaScript shown on this machine, for these programs; one refuted is an advantage not there; none holding is said plainly, as decision 0051 said no option. None changes the compiler. A finding is recorded for each hypothesis that is refuted where the repository's documents claim it.

## What this cannot show, said now

One machine and its processor, Node and Chromium: Firefox and Safari, whose collectors differ, are not run. The collector's pauses are seen in Node only; in Chromium, only their effect on the frames. The programs are the project's own, chosen by its authors; JavaScript written for speed is written by them too, and a better one may exist: B is shown in full, so that it can be bettered. A minute and an hour of frames run back to back say nothing of a page idle between frames, where a collector may work unseen. The number of threads is set through `navigator.hardwareConcurrency`, which the loader reads; a page that does not let it be set is not measured.

## Record

_To come: the script and the programs, the runs, the verdicts._

The definitions were tested before this was registered (finding M003), on a first L1 of 600 frames in one Node process, C's state lent by two `__perasHeap.array("f64", 10000)`: A and C give the same total, every frame is timed around its call, the `gc` entries arrive for A and none for C, and the blocks alive after the calls can be read. Its times are not reported: that run is not the measure.
