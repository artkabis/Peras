# 0052: Peras beside JavaScript: latency, memory over time, threads

_French translation: [../../fr/decisions/0052-beside-javascript.md](../../fr/decisions/0052-beside-javascript.md)._

_Status: **open**: L3, the spring of Mnemosyne, is measured ([record](#record)); L1, L2 and T1 to T3 are not. Protocol registered on 2026-11-30, before any measure, as the rule of the project asks; its definitions tested on a first version (finding M003); a third scene of latency, L3, the spring of Mnemosyne, added the same day before any measure. Asked by the owner on 2026-11-30, after decision 0051: where Peras is of real use on the web beside JavaScript. A study, not a change of the compiler: nothing lands, and the verdicts say where an advantage is shown, where it is not, and where it is undetermined._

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

### A scene added before any measure: L3, the spring of Mnemosyne (2026-11-30)

Asked by the owner on 2026-11-30: a long conversation with a model, Gemini, Claude or another, opens after minutes of a white page in Chromium; could Peras let the user act sooner, by loading only what the viewport shows, or by loading the rest with more sense. The cause in a given application is not known here (finding M001): the model reading its whole context again is the server's time, and no page changes it; the transfer is the network's; what a page can change is what it does with the history once it has it. This scene measures that part, and only it. Registered before it is built, under decision 0054's grid; the owner asked that it keep the project's references and its manner, the science at its heart, and that it show by beauty and poetry without taking anything from the rigour.

**The image.** On the gold tablets of the Orphics (the tablet of Petelia, fourth century BC, in the British Museum), the soul is told to pass by the first spring it meets and to drink from the lake of Mnemosyne, memory, the mother of the Muses; the first, later writers call Lethe, forgetting. A conversation is a memory; a page that holds all of it at once drowns in it; a page that keeps in the light only what the eye reads, and lets the rest rest in Lethe until the gaze returns, is the one that can answer. Peras is the limit set on the unlimited: here, the viewport set on the history.

**The conversation.** One conversation, the same for every version, generated from a seed by the garden's hash (`lowbias32`, Wellons, 2018): messages of paragraphs, lists, tables and code blocks, of the lengths a long working session has; at 500, 5,000 and 20,000 messages. Its text is Markdown of a subset of CommonMark (CommonMark Spec 0.31.2) stated in the scene's specification: paragraphs, emphasis, inline code, fenced code, lists, tables. Every version turns a message into the same HTML, byte for byte, checked by a SHA-256 of every message's HTML before any time is taken (G8).

**The versions**, each changing one thing from the one before it (finding M043):

- **A, all at once**: every message parsed and put into the page on the main thread, as a page first written does.
- **B, the page lets the browser forget**: A, with `content-visibility: auto` on each message (CSS Containment Module Level 2): every message in the page, those out of view neither laid out nor painted.
- **C, a window on the memory**: only the messages in view and a margin of one screen above and below are in the page; each is parsed when it enters; the rest is a height. JavaScript on the main thread.
- **D, the reading moved aside**: C, the parsing done in a Web Worker in JavaScript, the HTML handed back.
- **E, the same reading in Peras**: D, the worker's parser an owned Peras module, built for production.

C against A and B measures the window; D against C, the worker; E against D, the language alone.

**The same journey for each**, in a fresh page isolated from other origins, in Chromium (`/opt/pw-browsers/chromium`): open the conversation at its last message, as a chat opens; type a word in the field; scroll to the first message over ten seconds and back. Measured by the page and through the Chrome DevTools Protocol, which Playwright reaches:

1. **the time to a usable field**: from the navigation's start to the first frame that shows a typed character in the field, the last message drawn above it;
2. **the main thread's long tasks** (W3C Long Tasks API, a task of 50 ms or more): their number and their sum, while opening and while scrolling;
3. **the main thread's busy time**: the `TaskDuration`, `ScriptDuration` and `LayoutDuration` of `Performance.getMetrics`;
4. **the frames late while scrolling**: frames whose interval exceeds 16.7 ms, by `requestAnimationFrame`;
5. **memory**: the JavaScript heap used, the module's memory for E, and the nodes in the page.

**What each image shows, one probe each, and never a verdict**:

- the history is a column of tablets; those in the page are lit, those in Lethe are a darker water, so that the window is seen;
- a lamp is lit at the instant the field is usable: its delay is probe 1;
- each long task falls into the spring as a stone, its size its duration: probe 2;
- a candle under each version burns as its main thread's busy time, the observatory's candle: probe 3;
- the water's surface trembles at each late frame: probe 4;
- the spring's level is the memory held: probe 5.

The figures stand beneath each version, with their intervals; the legend says which image is which probe. The images are drawn from the figures of the run, after it; nothing in them is chosen to please.

**The mathematics.** Beside each figure at each size, how it grows: for each version and probe, the exponent `k` of `t ≈ c · n^k` over the three sizes, by least squares on the logarithms, with its 95 % interval by resampling the rounds. A page that holds everything should grow about linearly, `k` near 1; a window should not grow, `k` near 0. The rounds, the A/A control and the smallest detectable effect follow decision 0054's C2: at least three A/A runs of A, and enough rounds that the largest half-width is at most half the distance to each threshold.

**The hypotheses, registered now**, numbered after 0052's:

- **H9, the window.** At 5,000 messages, C's time to a usable field is at most 0.50 of A's, its interval below 0.50; and its exponent's interval is below 0.2, where A's is above 0.8.
- **H10, the reading aside.** While scrolling at 5,000 messages, D's sum of long tasks is at most 0.50 of C's.
- **H11, the language.** E's time to parse the conversation in its worker is at most 0.90 of D's; E's time to a usable field and its long tasks are reported against D's with their intervals, judged only if outside them.
- **The prior, said now so that it can be found wrong**: most of the gain is expected from C, the window, which any language can write; E is expected to differ from D only in the worker's time, which the user does not wait for. If the measure says otherwise, the record says so.

**What it cannot show, said now**: the model's own time to read a long context, on the server, which is often the larger part of the wait; the network; Gemini's or any other product's page, whose code is not ours; formulas, whose renderer would be a dependency; Firefox and Safari, until decision 0054's C5; a user's real machine. A scene written by the project's authors, every version shown in full so that it can be bettered.

**Built by** `examples/mnemosyne/`, the page, and `scripts/bench-mnemosyne.mjs`, its measure, with a `--check` run in the CI (decision 0054, C4); both committed before the first run (G2).

#### L3's visual specification, chosen by the owner (2026-11-30)

Before the page is written, the owner chose:

- **The gold and the black of the tablets.** A leaf of gold on a black ground, the only two materials: the gold of the lit tablets and of the figures, the black of the cave and of Lethe's water, and no third colour but the lamp's flame. As colour tokens of the page, defined once; text drawn in gold on black at a contrast of at least 4.5 to 1 (WCAG 2.2, criterion 1.4.3), checked by a test of the page, so that the gold stays a reading and not only an ornament.
- **The real conversation, readable when it is lit.** A lit tablet carries the text of the generated message it stands for, legible; a tablet in Lethe is a darker leaf with no letters. In A and B every tablet is lit, as every message is in the page; in C, D and E only the band the window holds.
- **Two homes.** A page of its own, `examples/mnemosyne/`, where the visitor runs the journey on their machine; and a third scene of the observatory (`examples/observatory`), which replays the figures recorded by `scripts/bench-mnemosyne.mjs` and links to the page.
- **The epigraph**: the passage of the two springs on the tablet of Petelia, in Greek, with a translation of the project's own, so that no published translation is reproduced.

**The rule that keeps the image from changing the measure.** The page that is measured is the plain page of each version, a field and its history, with no cave in it: an image drawn beside it would take the main thread the probes measure. The cave is drawn afterwards, from the run's recorded figures: each tablet lit for the moments its message was in the page, each stone at the instant and of the size of its long task, the lamp lit at the measured instant, the candle and the water from the figures. The replay's frame of time is the run's, shown on a scale beneath, so that the image can be read against the figures.

**Motion and access.** Under `prefers-reduced-motion`, the water does not tremble and the stones do not fall: each is shown as a mark on the scale of time. Every figure is written as text beneath its cave, so that nothing is said by the image alone.

**Typography.** A serif with Greek, under a free licence and served with the page, chosen when the page is written and named in its record; code in the monospace face the site already uses.

**The epigraph.** The tablet of Petelia, its lines of the two springs, as edited in Bernabé, _Poetae Epici Graeci II, Orphicorum fragmenta_ (OF 476); the Greek below is given from memory in this session, which could not reach the edition, and is to be checked against it, line by line, before the page is published:

> Εὑρήσεις δ᾽ Ἀΐδαο δόμων ἐπ᾽ ἀριστερὰ κρήνην,\
> πὰρ δ᾽ αὐτῆι λευκὴν ἑστηκυῖαν κυπάρισσον·\
> ταύτης τῆς κρήνης μηδὲ σχεδὸν ἐμπελάσειας.\
> εὑρήσεις δ᾽ ἑτέραν, τῆς Μνημοσύνης ἀπὸ λίμνης\
> ψυχρὸν ὕδωρ προρέον· φύλακες δ᾽ ἐπίπροσθεν ἔασιν.\
> εἰπεῖν· Γῆς παῖς εἰμι καὶ Οὐρανοῦ ἀστερόεντος.

> You will find, to the left of the house of Hades, a spring,\
> and beside it, standing, a white cypress:\
> to this spring do not come near at all.\
> You will find another: from the lake of Memory\
> cold water flowing; and guardians stand before it.\
> Say: I am a child of Earth and of starry Heaven.

- **2026-11-30, steps 1 and 2 of L3**: the conversation and the subset of Markdown stated in [the spring of Mnemosyne](../mnemosyne.md), its renderer written in TypeScript and in Peras, the same HTML byte for byte on 22 cases written by hand and 3,000 messages of the conversation, held by `examples/mnemosyne/test` and `examples/mnemosyne/e2e`.

- **2026-11-30, step 3 of L3, and departures before any measure.** The five versions are written (`examples/mnemosyne/pages`: `all.ts` for A and B, `window.ts` for C, D and E, the HTML of D and E from a worker, `worker-js.ts` and `worker-peras.ts`), and the measure is `scripts/bench-mnemosyne.mjs`, its `--check` run in the CI. Departures, each found by trying the definitions on a first version (finding M003), before the measure:
  - **the climb at 5,000 messages only**, H10's size: at three sizes, twenty seconds a journey in six versions and 21 rounds is more than an hour and a half for that probe alone; the opening is measured at every size;
  - **a frame is late when it was dropped**, its interval more than 1.5 times the run's median interval: the registered 16.7 ms counted the display clock's jitter, frames of 16.8 ms, as late;
  - **one journey of each version first, discarded**: a fresh browser's first page paid its cold start, A at 478 ms where the same page then took 183;
  - **the key is sent again until the page has taken one**: one sent when the navigation commits, before the field exists, was lost; the time to a usable field is the frame after both the key has been taken and the history has been painted;
  - **every version receives the conversation as data**, a JSON fetched and parsed on the main thread, as a page receives a history; D and E then post it to their worker, a copy the main thread pays.

- **2026-12-01, the first run of L3, flawed, and departures before the second.** The run of 21 rounds at `20743e4` is kept with its flaw in [`bench/mnemosyne/flawed-2026-11-30/`](../../../bench/mnemosyne/flawed-2026-11-30/RESULTS.md) and not read for a verdict: E's worker never received the conversation (findings M051 and F315), and E was timed on an empty page, 58 nodes at every size. Before the second run, at the commit that carries this entry:
  - the worker adds its listener before anything is awaited, the renderer awaited inside it, in D and in E alike;
  - **a probe added, the newest message readable**: the frame after its HTML is in the page. D and E place their window before their worker has sent any HTML, and the time to a usable field does not wait for it; both times are reported, and the opening's metrics (busy time, nodes, heap) are read once both are reached;
  - **H11's quantity had no probe**, the worker's time to parse the conversation: it is added, the time spent in `render` over the whole conversation, on the worker's own clock;
  - a journey whose page never shows its newest message, or whose worker never ends, fails the run instead of being timed;
  - **said now, before the second run**: in the first run no version had a long task while climbing, so H10's ratio to C's sum would divide by zero; if C's sum is zero again, H10 is "not shown", whatever D's is.

- **2026-12-01, the second run of L3, and the verdicts.** At `43c7c97`, [bench/mnemosyne/RESULTS.md](../../../bench/mnemosyne/RESULTS.md), raw rounds beside it. **A departure**: the run was stopped during round 19 by a restart of the session's worker; the 18 complete rounds are kept, the order alternating nine times each way, and the partial round left out. Every version shows its text: C, D and E hold the same 325 to 460 nodes. A/A at 5,000 messages, A again against A: 1.009 (0.983 to 1.028), one A/A run in this series; decision 0054's C2 asks three, so a difference between versions smaller than about 0.05 is not read.
  - **H9, not shown, on one clause of three.** At 5,000 messages C's time to a usable field is 0.132 of A's (0.125 to 0.138), far below 0.50; C's exponent is 0.172 (0.152 to 0.190), below 0.2; A's is 0.812, its interval 0.776 to 0.824, not wholly above 0.8 as registered. The window's gain is shown many times over; the clause on A's growth is not, by 0.024. At 20,000 messages C takes 0.062 of A's time, 182 ms against 3,000.
  - **H10, not shown**, as said before the run: no version had a long task while climbing, C's sum is 0 ms, and there is nothing to halve. What the climb shows instead: B, which lets the browser skip what is out of view, drops 165 frames (134 to 185) of the climb and keeps the main thread busy 19,972 ms of its 20 s; every other version drops none.
  - **H11, not held.** E's worker parses the conversation in 1.834 of D's time (1.705 to 1.871) at 5,000 messages, 1.667 at 500 and 1.683 at 20,000: the Peras renderer, called once a message across the module's boundary, is slower than the JavaScript one in a worker; where that time goes, the boundary's copies of each text or the renderer itself, is not measured here. The user does not wait for it: E's time to a usable field is 107 ms (105 to 115) against D's 115 (107 to 117), the newest message readable at 120 against 115, within the noise.
  - **The prior held**: the gain is the window's, which a page in JavaScript writes as well, and Peras changes nothing the user sees in this scene. The scene says so, and puts Peras's figures forward no more than that.

- **2026-12-01, the scene.** Built from these rounds as [the observatory](../observatory.md)'s third scene, its data in `bench/mnemosyne/scene.json`, its verdicts computed by the page and tested against this record. The epigraph's Greek is still given from memory: the one source reached, the introduction of Edmonds's _The "Orphic" Gold Tablets and Greek Religion_ (Cambridge, 2011), prints only its English, which follows the six lines in the same order and sense; Bernabé's edition could not be read from this container, and the Greek is to be checked against it before the page is published outside the repository.

_To come: a profile of E's worker, by removing (the boundary alone, the renderer alone)._

The definitions were tested before this was registered (finding M003), on a first L1 of 600 frames in one Node process, C's state lent by two `__perasHeap.array("f64", 10000)`: A and C give the same total, every frame is timed around its call, the `gc` entries arrive for A and none for C, and the blocks alive after the calls can be read. Its times are not reported: that run is not the measure.
