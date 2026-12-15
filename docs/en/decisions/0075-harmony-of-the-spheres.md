# 0075: The harmony of the spheres, real-time audio in an AudioWorklet

_French translation: [../../fr/decisions/0075-harmony-of-the-spheres.md](../../fr/decisions/0075-harmony-of-the-spheres.md)._

_Status: protocol registered on 2026-12-15, before any program of the scene and before any measure; its way of timing tried first on throwaway processors in the scratchpad, none of the scene's (finding M003). Asked by the owner on 2026-12-15 (idea I041, written on the branch `claude/padstart-protocol`, which brings it to `main`): a scene where Peras could lead JavaScript in the browser by its structure, real-time audio. A study, not a change of the compiler: nothing lands in it, and what Peras lacks is recorded as findings and ideas, for the owner to decide._

## Context

Real-time audio on the web runs in an AudioWorklet: the browser calls a processor's `process()` on a thread of its own, once every render quantum of 128 samples, 2.667 ms at 48 kHz, and hears silence where a quantum is late: a click. A late quantum can come from too much work, or from a pause the work did not ask for: a garbage collection, a function compiled again. An owned Peras module has no collector and is compiled ahead of time; JavaScript has both a collector and a compiler that works while the program runs. Whether that structure gives Peras more voices, or shorter worst blocks, is what this decision measures; that it does is a hypothesis, not a premise.

What the repository measured beside JavaScript, read before writing this (finding M020): decision 0052 registered the latency of frames and the collector's pauses, measured in Node only, as Chromium gives a page no `gc` entries; its L1 and L2 were not run. No measure of the repository is of a thread with a deadline. Decision 0029's pond takes 0.934 of TypeScript's time, the garden 1.107: on pure computation, Peras and JavaScript written for speed are near each other.

What the browser and the compiler allow, tried on 2026-12-15 in Chrome for Testing 158.0.8127.88, headless, before this was written (scratchpad processors, not the scene's):

- **The real-time thread runs in headless Chromium.** An `AudioContext` at 48 kHz is `running` without a sound card, paced by Chromium's own output at real time (1,000 quanta in 2,646 ms), and `AudioContext.playbackStats.underrunEvents` counts the dropouts as Chromium sees them: 0 under light work, 27 and 99 a second when the work exceeds the quantum, and 1 once at a load that holds otherwise, the noise this protocol measures.
- **The browser's trace times every quantum.** A trace of the categories `webaudio`, `v8` and `disabled-by-default-v8.gc` holds one `AudioWorkletHandler::Process` event a quantum on the `Realtime AudioWorklet thread`, with its duration in microseconds, and the collector's events of that thread's own V8 (`MinorGC`, `V8.GC_SCAVENGER`, `MajorGC`, …).
- **An AudioWorklet has no clock of its own**: no `performance` in `AudioWorkletGlobalScope`, `Date.now()` to the millisecond only; nor `fetch`, `URL`, `TextDecoder` or `setTimeout`. `SharedArrayBuffer` and `Atomics` are there when the page is cross-origin isolated, `WebAssembly.Module` and `WebAssembly.Instance` compile synchronously, `FinalizationRegistry` exists.
- **A Peras loader does not load in an AudioWorklet as built.** It reads its `.wasm` with `new URL(…, import.meta.url)` and `fetch`, and instantiates it with the asynchronous `WebAssembly.instantiate`, whose promise does not settle before `addModule` ends (the processor is then not registered). With a shim of 12 lines imported before it (a `fetch` that gives the module's bytes, a `URL`, an `instantiate` that compiles synchronously), the loader as built loads and its functions run in the processor. This is recorded as finding F345 and idea I042, the shim kept as the scene's glue and counted against Peras in the ease of writing; no change of the compiler is made without the owner.
- **The worklet's heap is read through the DevTools protocol**: the worklet is a target of its own, and `Runtime.getHeapUsage` and `Runtime.evaluate` answer on its session.

## The scene

Pythagorean spheres in orbit. Each sphere is a voice; its pitch is a rung of the chain of fifths, as Pythagoras's tuning builds the scale: sphere _i_ (from 0) takes _k_ = _i_ mod 12 fifths, the ratio (3/2)^_k_ brought into the octave [1, 2) by halving, and the octave _o_ = ⌊_i_ / 12⌋ mod 4, so its fundamental is 55 Hz × ratio × 2^_o_, at most 880 Hz. Its sound is the sum of 12 partials, the partial _p_ at _p_ times the fundamental with an amplitude 1/_p_: the harmonic series, the "harmony" of the spheres in the sense of Boethius's _musica mundana_. Spheres are added one at a time until the first dropout: then the click is heard, and on screen the sphere just added goes dark.

**The same samples everywhere.** Every version computes, in this order, with `f64`:

1. **At a sphere's birth**, for each partial _p_ = 1 … 12, θ = 2π × _p_ × _f_ / 48000 and the step (cos θ, sin θ) by `Math.cos` and `Math.sin`, the state (_c_, _s_) = (1, 0); the orbit's step the same with θ_o = 2π × 128 / (48000 × _T_), _T_ = 3 + (_i_ mod 7) seconds, its state (1, 0); its age 0.
2. **Each quantum**, the master gain _g_ = 0.1 / √*N* for _N_ voices; then for each sphere, in the order of birth: its envelope _e_ = min(1, age / 38) (a tenth of a second); its tremolo _m_ = 0.75 + 0.25 × _s_o_; its gains _gL_ = ((_g_ × _m_) × _e_) × (0.5 − 0.4 × _c_o_), _gR_ = ((_g_ × _m_) × _e_) × (0.5 + 0.4 × _c_o_).
3. **Each sample** _j_ of the quantum, the sphere's value _v_ = Σ over _p_ in order of (1/_p_) × _s_p_, each partial first turned, _c'_ = _c_ × cos θ − _s_ × sin θ, _s'_ = _s_ × cos θ + _c_ × sin θ; then the mix, from 0, _L_[_j_] += _gL_ × _v_ and _R_[_j_] += _gR_ × _v_, sphere after sphere in the order of birth.
4. **At the quantum's end**, each oscillator and orbit brought back to the circle by _r_ = 1.5 − 0.5 × (_c_² + _s_²), _c_ ×= _r_, _s_ ×= _r_ (exact operations, as decision 0013 asks); the orbit turned once; the age plus one.
5. **The output**: each sample of _L_ and _R_ stored in the quantum's `Float32Array`, rounded as JavaScript rounds a number to `float32`.

Only `+`, `-`, `*`, `/`, `sqrt` and `min`, which IEEE 754 defines exactly, run in a quantum; `Math.cos` and `Math.sin` run at a birth only, the same V8 function in every version, so that every version gives the same bits. A sphere's work is 12 partials × 128 samples a quantum, about 13,000 operations; the number of voices a version holds is set by that work and by what else the thread does.

## The versions

Every version is a processor of the same AudioWorklet, given the same `processorOptions` (the probe and its numbers), and writes the number of its voices and of its quanta in a `SharedArrayBuffer` of the page, two `Atomics.store` a quantum, the same glue in each. Nothing else crosses: the page draws the orbits from the same rules and the context's clock, without asking the processor.

- **A, TypeScript as usually written** (`bench/spheres/spheres.ts`), the baseline a user has (finding M053): a class `Sphere` holding an array of `Partial` objects and its orbit as an object, the processor's `process()` going sample by sample, `for (const sphere of this.spheres)` and `sphere.next()` for each sample, as the tutorials of the Web Audio API write a synthesiser. The order of the operations is the specification's; the style is that of a first program, not slowed on purpose.
- **B, TypeScript written for speed** (`bench/spheres/spheres-fast.ts`): the states in one `Float64Array`, sphere after sphere, partial after partial (_c_, _s_, cos θ, sin θ); sphere-outer, partial-outer, sample-inner loops into a `Float64Array` of 128, no allocation in a quantum.
- **C, Peras** (`bench/spheres/spheres.peras`), owned, built for production (`--allocator tlsf`, SIMD on, as by default): the same layout as B, in arrays made in the module's memory by `__perasHeap.array` and passed `inout` at each call, as the garden takes its pixels (a module variable cannot be an array, decision 0023); the processor copies the module's two arrays of 128 `f32` into the outputs. Loaded by its own loader with the shim above.
- **F, the floor** (`bench/spheres/spheres-floor.wat`): WebAssembly written by hand with C's layout and C's work, scalar, no index checked, no runtime, called by the same glue as C: the least cost of Peras's structure on this scene (finding M041). C over F is what the compiler leaves.
- **A′ and C′, the controls**: A and C again, loaded from copies under other names, in the same rounds (findings M042, M061).

The TypeScript is transpiled by `typescript` to ES2022, as `scripts/bench-frame.mjs` does; the WebAssembly text is assembled by `crates/perasc-runtime/examples/wat2wasm.rs`; no package beyond those the project has (finding M004). Every version is written by the authors of Peras; A and B are shown in full beside C (G9).

## How a quantum is timed, and why this way

Chosen: **the real-time `AudioContext`, timed by the browser's own trace.** Not chosen: an `OfflineAudioContext`, which renders as fast as it can and has no deadline, so that it can count neither a dropout nor a late quantum, and whose processor has no clock; and a worklet driven by a clock of the harness's (a worker writing the time in shared memory), which keeps a core busy beside the thread measured and times the processor from outside the browser's own call. The trace's `AudioWorkletHandler::Process` is the browser's time of the call it makes, on the thread it makes it on, in microseconds; the dropouts are the browser's own count. The cost of tracing falls on every version alike, and the ramp, which decides the voices held, runs without it.

- **The page**: served by the script with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`; Chromium launched with `--autoplay-policy=no-user-gesture-required`; the context at 48 kHz, `latencyHint: "interactive"`. Each version of each round in a fresh page, so that each processor starts in a fresh V8 of its thread, its compilers cold, as a user's does; the context closed before the next.
- **The order**: the six versions in a rotation that starts one further each round and runs backward every other round (G7). Nothing else runs on the machine meanwhile.
- **Warm-up, said**: none is removed. The start, where JavaScript's compilers work, is part of what a listener hears; it is reported apart as well (the first 375 quanta, one second).

## What is measured, registered now

Every version gives the same result before any time is taken (G8): each renders one second in an `OfflineAudioContext` at 48 kHz, 64 spheres added one every 8 quanta from the first, and the SHA-256 of its two channels' `float32` bytes is the same for all; a version that differs, or whose output is silent (its RMS below 10⁻⁴), stops the run (finding M051).

1. **P1, the voices held** (the ramp, the scene): in real time, without tracing, the processor adds one sphere every 8 quanta (21.3 ms), from one; the page reads `playbackStats.underrunEvents` every 10 ms; at the first count above the start's, it reads the number of voices _N_ in the shared memory and stops. Voices held: _N_ − 1. A run bounds it (finding M055): at most 4,096 spheres or 90 seconds, said in the results when reached.
2. **P2, the steady load**: every version at the same number of spheres, _N_s_ = ⌊0.5 × the median of A's voices held in P1 of that run⌋, so that the same music is played by each: the spheres added one every 8 quanta, then held for 20 seconds (7,500 quanta), traced. Per version: the worst quantum and the 99th and 99.9th percentiles of `AudioWorkletHandler::Process`, over the whole and over the 20 seconds held; the quanta longer than 2.667 ms (deadlines missed); the dropouts (`underrunEvents`); the collector's events of V8 on the `Realtime AudioWorklet thread` (their number, their sum, the longest, and the quanta they fall in); the median quantum, the time the thread is busy (CPU load, decision 0012's sense: the median over 2.667 ms).
3. **Memory**: at the end of P2, on the worklet's session, `Runtime.getHeapUsage` (`usedSize`, `totalSize`, `backingStorageSize`), and for C and F the module's memory, `memory.buffer.byteLength`; the larger of the JavaScript heap's `totalSize` plus the module's memory is the version's memory.
4. **Bytes shipped**: what the processor's thread loads for each version, its JavaScript (the shim and loader included for C, the glue for F) and its WebAssembly, minified by esbuild as Vite does, raw and gzip.
5. **Ease**: each version's lines, blank lines and comments apart, the processor's glue included; the notions asked beyond the TypeScript of A (typed arrays, a layout by hand, `inout`, the module's arrays, the shim); the errors met while writing, with their codes.
6. **The noise** (G5): the ratios A′/A and C′/C of every figure, round by round. **Three runs** of 7 rounds each; in each run, the median of each ratio and its 95 % interval, by a bootstrap of the rounds (10,000 resamples, a seed fixed); the smallest detectable effect of a figure is the largest distance from 1 of those intervals' bounds, over both controls and the three runs.

Every run records the machine (`/proc/cpuinfo`'s model, the cores), Chromium's, Node's and `perasc`'s versions, the commit, and every round's raw figures (G2, G4). `node scripts/bench-spheres.mjs` runs it; `--check` runs every line with one small round (finding M060): the same-samples check, P1 bounded at 16 spheres, P2 at 8 spheres for one second, the trace read, the heap read, the bytes, the tables written to a temporary folder.

## The hypotheses and their criteria, registered now

A ratio is the median over the rounds of the ratio taken round by round (finding M017), with its 95 % interval; a hypothesis on a ratio holds when the whole interval is on its side of the threshold, is refuted when the whole interval is on the other side, and is undetermined otherwise, or when its threshold is within the smallest detectable effect of its figure, or when a value could not be measured (findings M001, M054; G6). The verdict is given on each of the three runs and holds only if it is the same on all three; otherwise it is undetermined.

- **H1, more voices than the user's JavaScript.** P1: C's voices held at least 1.10 times A's.
- **H2, more voices than JavaScript written for speed.** P1: C's voices held at least 1.05 times B's. This is the lead by structure the owner asks about.
- **H3, shorter worst quanta.** P2: C's worst quantum, over the whole probe, at most 0.80 of A's (H3a) and of B's (H3b).
- **H4, no dropout at the same music.** P2: C misses no deadline and has no dropout, in any round of any run. Refuted by one. A's and B's counts are reported beside.
- **H5, no pause of a collector.** P2: no event of V8's collector on the audio thread during C's probe, in any round. Refuted by one; A's and B's reported.
- **H6, less of the thread.** P2: C's median quantum at most 0.90 of A's; against B, reported.
- **H7, near its floor.** P2: C's median quantum at most 1.10 of F's. Refuted: the gap is entered as a finding, for a decision on the compiler.
- **H8, memory.** C's memory at most 1.10 of A's, or one page of 64 KiB more (finding M037).
- **H9, as easy to write.** C's lines, glue and shim included, at most 1.25 times A's.

Bytes shipped are reported, not judged: no threshold was registered for them before this protocol, and one chosen now would be chosen knowing the loaders' sizes.

What the verdicts say together, said now: H2 and H3b holding would be a lead of Peras over JavaScript written for speed on this machine, for this scene; H1 alone, a lead over the JavaScript a user first writes, which JavaScript can close by being rewritten; none holding is said plainly. None changes the compiler. A refuted hypothesis is not hidden in the scene: the figures under the spheres are the measured ones, whatever they show.

## What this cannot show, said now

One machine, its four cores, Chromium headless and its own output at real time: a sound card's driver, another operating system's scheduler, Firefox's and Safari's worklets and collectors are not measured. The scene is the authors' own, chosen before measuring, and its work is pure arithmetic over arrays: a synthesiser that allocates a note's objects as it plays, or that calls `Math.sin` each sample, would measure other things (the latter is not measured here, as every version calls it at a birth only). The dropout is Chromium's count, which is the browser's buffering policy as much as the processor's time: a quantum over 2.667 ms is not always heard, and is reported apart. B is written by the authors and shown in full, so that it can be bettered.

## The page of the scene

`bench/spheres/scene/`: two skies side by side, TypeScript (A) and Peras (C), each with its spheres on their orbits, each sphere's light its partials' sum; one journey at a time, the same for both, the spheres added one by one until the first click, and the sphere that broke the music going dark. Beneath, the figures of the last run (voices held, worst quantum, deadlines missed, collector's pauses, memory, bytes), read from `bench/spheres/results.json`, each with its interval and its A/A. The poetry shows what the probes measure and never decides (decision 0013): the page is drawn from the results, not the other way.

## Consequences

- `bench/spheres`, `node scripts/bench-spheres.mjs` and its `--check`, the results under this protocol, the scene's page.
- A finding for the loader in an AudioWorklet, and whatever finding the measures give; nothing of the compiler changed.

## Record

| When (2026-12-15)       | Commit | Step                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| before the registration | —      | The way of timing tried on throwaway processors in the scratchpad: the `AudioContext` runs headless at real time, `playbackStats` counts the dropouts, the trace times each quantum and shows the collector on the audio thread, the worklet's heap answers on its session; the loader as built refused in a worklet, and loaded with a shim. No program of the scene. |
| after the registration  | —      | Numbers only, asked by the session that coordinates the branches: the finding is F345 (F342 to F344 are held by `claude/padstart-protocol`), and the row of idea I041 is left to that branch, which writes it first. No word of the protocol changed.                                                                                                                  |
