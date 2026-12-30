<p align="center"><a href="https://artkabis.github.io/Peras/"><img src="docs/assets/banner.en.svg" width="1000" alt="Peras: TypeScript’s syntax, Rust’s rigour. Open the site. Beside it the logo, animated: the letter Π at the centre, and at its edge Mercury, Venus, the Earth and Mars turning at the ratio of their true periods"></a></p>

<p align="center"><a href="https://artkabis.github.io/Peras/"><b>Site</b></a> · <a href="https://artkabis.github.io/Peras/en/docs.html">Documentation</a> · <a href="https://artkabis.github.io/Peras/playground/">Try it in the browser</a> · <a href="https://artkabis.github.io/Peras/infinities/">The two infinities</a> · <a href="https://artkabis.github.io/Peras/observatory/">The observatory</a> · <a href="https://artkabis.github.io/Peras/game/">The game</a></p>

# Peras

_Version française : [README.fr.md](README.fr.md)_

> **Peras** (πέρας), in ancient Greek: _the limit_, the bound that gives a thing its form.
>
> **Apeiron** (ἄπειρον): _the unlimited_, the boundless, which Anaximander named the origin of all things.
>
> For the Pythagoreans, everything good arises from limit imposed on the unlimited (_apeiron_).

Peras is a web language with TypeScript syntax and Rust-grade rigour, in two modes that bear these two names:

- **`.peras` modules, the limit**: they compile to WebAssembly with exact, garbage-collector-free memory, every block released where the compiler proves it can be.
- **`.apeiron` modules, the unlimited**: they compile to JavaScript, disciplined by the compiler, and reach a typed part of the browser: the DOM, events, `fetch`, timers, storage and JSON.

**Contents:** [Why Peras](#why-peras) · [Try it live](#try-it-live) · [Measured results](#measured-results) · [Status](#status) · [Pillars](#pillars) · [Documentation](#documentation) · [Repository layout](#repository-layout) · [Getting started](#getting-started) · [Contributing](#contributing) · [Licence](#licence)

## Why Peras

Where it is better, each figure read from its results files and shown with the one it replaced, the rival it is measured against and its limit. Where it is not better yet, the [observatory](docs/en/observatory.md) shows it beside these, and the [page](docs/en/why.md) tells for whom Peras is today.

<!-- why:start: generated from the results files by `node examples/observatory/why.mts`; do not edit by hand -->

<!-- prettier-ignore-start -->

_Measured on 29 December 2026, the median of 3 passes; in parentheses, their range where it passes 10 %, and the same measure in November 2026, kept beside each results file._

- **Computes with less processor time**: the garden's zoom, **6.7 times less** processor time (6.0 to 6.9 over the passes; 8.5 in November).  
  _Against TypeScript as usually written; against TypeScript tuned by hand, 1.19 times its time_ ([results](bench/candle/RESULTS.md)).
- **Beats JavaScript written by an expert**: hashing **5.5 times faster**, an image in grey **1.5 times** (5.4 to 5.5 and 1.4 to 2.0 over the passes; 5.4 and 3.9 in November).  
  _In Chromium, against the fastest JavaScript measured; on short calls, 1.39 times its time_ ([results](bench/browser/RESULTS.md)).
- **Streams and animates faster**: a CSV stream **4.0 times faster**, 1,500,000 particles **5.6 times** (4.0 to 4.2 and 5.4 to 7.1 over the passes; 4.0 and 6.0 in November).  
  _Against TypeScript as usually written; against TypeScript tuned by hand, 2.3 and 1.5 (1.4 to 2.8) times_ ([results](bench/stream/RESULTS.md), [results](bench/demo/RESULTS.md)).
- **Holds less memory on data**: a dashboard over 4,000,000 rows, **0.23 of the memory** at its peak, **2.64 times the speed** (0.23 and 2.52 in November).  
  _Against TypeScript written plainly; TypeScript optimized by hand is 3.4 (3.4 to 4.0) times faster, and Peras ships 14.3 times the bytes_ ([results](bench/data/RESULTS.md)).
- **Uses every core in two lines**: a full frame on four cores, **1.3 times faster** than TypeScript, with `parallel for` (1.3 to 1.8 over the passes; 1.5 in November).  
  _Against TypeScript on one thread; against TypeScript split between Web Workers by hand, about 25 lines, 0.97 of its time (0.90 to 1.06)_ ([results](bench/frame/PARALLEL.md)).
- **Stops the bugs TypeScript lets through**: of 17 bugs of web applications, **1 silent** where TypeScript leaves 8; listeners and timers left running stopped at compile time (the same in November).  
  _Against TypeScript at its strictest with typescript-eslint; stopped at compile time 9 against 7, at run time 6 against 1_ ([results](bench/web-bugs/RESULTS.md)).

<!-- prettier-ignore-end -->

<!-- why:end -->

In one sentence: Peras is today the choice for code where computation is critical, images, simulation, data and every core, and for applications where a leak or a value of the wrong type costs dear; for an ordinary interface, TypeScript is faster for now.

## Try it live

- **[Zoom into it yourself in the playground](https://artkabis.github.io/Peras/playground/)**: the stored image and the program side by side, down to 65,536 times ([source](examples/garden)).
- **[Watch a stream of data read live](https://artkabis.github.io/Peras/stream/)**: sensor readings as CSV text, read by Peras in a Web Worker beside the same code in plain TypeScript, the same numbers checked in every batch, the speed, percentiles and leaks measured as it runs, and exported as JSON or CSV ([how it works](docs/en/stream.md), [source](examples/stream)).
- **[Open the observatory](https://artkabis.github.io/Peras/observatory/)**: TypeScript and Peras drawing the same frame side by side in your browser, the same pixels checked as it runs, a measure you run on your own machine with its A/A control, and every figure the repository has recorded on one axis, where Peras is faster and where it is slower, read from the results files when the page is built ([how it is measured](docs/en/observatory.md), [source](examples/observatory)); served at `/observatory/` on the documentation site.
- **[Hear the spring of Mnemosyne](https://artkabis.github.io/Peras/observatory/#mnemosyne)**: the observatory's third scene, a long conversation with an AI opened five ways in Chromium, the median round of each replayed from the measure with its sound, its verdicts computed from the intervals ([decision 0052](docs/en/decisions/0052-beside-javascript.md), [source](examples/observatory/src/mnemosyne.ts)): measured on 2026-12-01 at 5,000 messages, 18 rounds, on one machine, the window gives speech back in 0.13 of the time of holding everything; Peras opens in the same time as JavaScript, and its worker reads 1.8 times slower.
- **[Play Manhattan au jet pack](https://artkabis.github.io/Peras/game/)**: a 2.5D city at night in your browser, its fireworks, pigeons, traffic, rain, mist, endless blocks and music computed by Peras compiled to WebAssembly, each switchable in the game's lab to objects or typed arrays; a demo, not a measure ([source](examples/game)).
- **[Travel the two infinities](https://artkabis.github.io/Peras/infinities/)**: every size and every age on one ring with no end, on a computer or a phone. The first light as the Planck satellite mapped it, a quasar, its black hole and the star it tears, then one fall with no cut from the Milky Way to the Earth, Geneva and the tunnel of the Large Hadron Collider, and on to a cell, an atom, the Higgs field. Matter parts under a finger or the mouse, goes round it and trembles. Peras computes in your browser the gravity of 262,144 masses, the ways of light around the hole, the fall of the star and the fluid that carries that wake, and the journey is written in Apeiron; the page is in French; a demo, not a measure ([source](examples/infinities)).

[![The two infinities, animated, once round the ring and again with no end: a fog that lifts on the first light of the universe, as the Planck satellite mapped it; a quasar and its two jets; the black hole that lights it, its disc bent over its shadow, and the star it draws out into a thread that winds around it; the cosmic web; the Milky Way; the Solar System; the Earth in its magnetic field; a person on a quay of Lake Geneva, a hand, the ridges of a fingertip; a human egg; DNA; an atom of hydrogen; a proton; the ring of the Large Hadron Collider in the country of Geneva, its tunnel, the detector ATLAS and a collision; the Higgs field; vibrating strings; each shape flowing into the next](docs/assets/infinities.webp)](https://artkabis.github.io/Peras/infinities/)

_**The two infinities.** Once round the ring, drawn by the page itself (`node scripts/infinities-showcase.mjs`): the same points make every shape, and flow from one to the next; on the way a black hole tears a star, four times faster than on the page, and a hand goes through the galaxy and the cell. The ring closes where the smallest size and the first instant meet. The pictures of the sky and of the Earth come from NASA's collections, each credited in [the example's README](examples/infinities/README.md#the-photographs)._

![Before and after, zoomed 8 and 64 times into the same corner of the garden of Apeiron. Left, the stored image, an AVIF of 9.5 KB, enlarged: blocks of colour, then a flat green. Right, the Peras program of 5.7 KB, drawing the same window at that zoom: sharp flowers, their petals and hearts, and smaller ones between them](docs/assets/garden-before-after.webp)

_**Before, after.** The same corner of the garden of Apeiron, zoomed 8 then 64 times. Left, what a stored image gives: the smallest AVIF of the whole scene that looks right at full size, 9.5 KB, enlarged; zoomed 64 times, 16 pixels of it fill the frame, and nothing is left. Right, what the Peras program gives, 5.7 KB: it draws the window at that zoom, and the closer you look, the more flowers it makes. Even the lossless PNG, 471 KB, has only 16 pixels across at ×64; to match the program there, a stored image would need some 41.5 MB ([decision 0013](docs/en/decisions/0013-garden-of-apeiron.md), measured under a protocol registered before any measure; `node scripts/garden-showcase.mjs` makes this image again, its numbers computed from the files)._

## Measured results

Every figure below was measured under a protocol registered before the measure, and each links to its results file and its decision. Where Peras is behind is told beside where it is ahead.

### Where Peras is faster, and where it is not yet

Each dot is Peras's time over TypeScript's on one program, the median of three passes, on a scale of logarithms: left of 1, Peras is faster; right of it, slower; grey, equal within the 0.95 to 1.05 an A/A control measures as noise. A hollow circle is the same figure in November 2026, by the compiler and the Chromium of then. The upper group is against TypeScript as it is usually written, the lower against TypeScript tuned by hand or written by an expert, two different rivals. On computation, Peras is 4 to 7 times as fast as usual TypeScript (a stream of CSV, the garden's zoom, 1,500,000 particles), and ahead of tuned TypeScript in 8 comparisons of 12, equal in 2, behind in 2 (the garden's zoom 1.19, short calls 1.39). On ordinary applications translated from TypeScript as written (decision 0046), a route finder takes 0.64 of its time (ahead), a list of notes 1.05 (level), a ledger read from CSV 1.53 (behind), a scene of particles 2.42 (behind). On four cores, the same full frame written with `parallel for` over its rows, two lines changed, takes 0.74 of usual TypeScript's time on one thread, and 0.97 of TypeScript split between Web Workers by hand, the tuned rival ([results](bench/frame/PARALLEL.md), finding F228). The image is drawn from the [observatory](docs/en/observatory.md) page, which reads the results files, and `node scripts/observatory-map.mjs --check` fails when it no longer says what they say.

![Peras's time over TypeScript's, on a scale of logarithms, for each program measured, and in November 2026: against TypeScript as usually written, a stream 0.25, the garden's zoom 0.15, 1,500,000 particles 0.18, a route finder 0.64, a ledger 1.53, a full frame 1.75, a particle scene 1.50, a list of notes 1.05, a full frame on four cores 0.74; against tuned TypeScript, eleven comparisons from 0.18 to 1.39, and the full frame on four cores against Web Workers 0.97](docs/assets/observatory-map.en.svg)

### What the compiler gained, version by version

The figures of November and of today come from two runs, a month and a browser apart. What the compiler alone changed is asked apart: the same programs, as written today, compiled by twelve versions of perasc and timed in the same rounds of one page. Since 12 November, or since the first version that runs them, three programs of 17 are faster by the compiler, in time over their time then: a list of notes 0.30, a scene of particles 0.78, a dashboard 0.95; the others stand within 3 % of where they were. The work of those weeks went elsewhere: of the ten modules measured, six did not compile on 12 November, and all do today. It has a price: an owned module weighs 5 to 18 % more for the same speed ([finding F436](docs/en/findings.md)). Where speed is still to be won is to the right of the dashed line ([results, version by version](bench/history/RESULTS.md), `node scripts/bench-history.mjs` to measure it again).

![Seventeen programs, each its time over TypeScript's by the compiler of 12 November and by today's, on a scale of logarithms: the list of notes and the scene of particles moved to the left, the others stayed where they were](docs/assets/history.en.svg)

### Speed against JavaScript, Rust and AssemblyScript

Measured on 29 December 2026 in Chromium, the median of three passes, on eight small kernels, against JavaScript written for speed ([benchmark](bench/README.md#browser-benchmark-benchbrowser)): 5.5 times faster on 64-bit integers, 1.5 to 1.6 times on numbers in arrays, sorting and text, the same speed on structures and floating-point arithmetic alone, and slower on very short calls across the boundary, 1.39 times the time. Against JavaScript as usually written, the gaps are larger; both are published. On the same kernels, against Rust and AssemblyScript as usually written, Peras is level with Rust or ahead of it (Rust takes 0.97 to 1.66 times Peras's time) and level with AssemblyScript or ahead of it (1.00 to 7.60); their experts' versions are not measured. On whole programs, Peras runs at 0.84 (the garden, 2026-12-29), 0.79 (P2, a full frame, 2026-11-30) and 0.89 (the pond, 2026-11-17) times Rust's speed.

### Computation, in pictures

![The candle and the garden: the same zoom into the garden, from the whole landscape to a flower, drawn three times side by side, each above a candle whose wax burns as the processor works. TypeScript as often written burns its candle almost to the end; TypeScript by hand burns an eighth as much, Peras a little more than that](docs/assets/candle.gif)

_**The candle and the garden.** The same zoom, 40 frames from the whole garden to a flower, drawn by TypeScript as often written (a new object for each colour, cell and petal), by TypeScript written by hand, and by Peras; the three give the same pixels, checked frame by frame. Each candle's wax is the processor time its version has spent, measured in Chromium, median of 5 rounds and of three passes: 30.2 s, 3.8 s and 4.4 s. Peras burns 6.7 times less than the TypeScript often written, and 1.19 times what the TypeScript written by hand burns, where it burned 0.95 in November: the module of November's compiler is as slow in today's Chromium ([finding F435](docs/en/findings.md)). This machine counts time, not energy, which time drives ([results](bench/candle/RESULTS.md), `node scripts/candle.mjs` to measure it again)._

![The same animation of 1,500,000 particles in three versions, side by side: TypeScript with immutable objects at 7 frames a second, its memory climbing to over 1 GB and falling back at each collection; TypeScript with typed arrays by hand at 40 frames a second; Peras at 54 frames a second, its memory flat](docs/assets/demo.gif)

_The same animation, 1.5 million particles, in Chromium on 4 cores, the last of three passes, whose medians are 9, 40 and 58 frames a second ([results](bench/demo/RESULTS.md), `node scripts/demo.mjs` to run it again). Left, TypeScript as it is often written, a new object per particle at each frame: 7 frames a second, the heap climbing past 1 GB and falling at each collection. Middle, TypeScript written for speed by hand, typed arrays: 40 frames a second, flat. Right, Peras compiled to WebAssembly: 54 frames a second, the same memory as the expert's, flat. Typed arrays bring TypeScript most of the way; Peras gets there from code written plainly, and the rest of the way. Each panel draws its own frame rate and memory, on one scale._

![The garden of Apeiron at three zooms: the whole landscape, a sky at dawn, three ranges of mountains and a meadow; the meadow zoomed 8 times, full of flowers; zoomed 64 times, single flowers with their petals and hearts, and smaller ones between them](docs/assets/garden.webp)

_The garden of Apeiron, zoomed 1, 8 and 64 times: a scene drawn pixel by pixel from a few rules, that gains detail as it is zoomed ([decision 0013](docs/en/decisions/0013-garden-of-apeiron.md)). Its hypotheses were registered before any measure, and its three versions, TypeScript, Peras and Rust, give the same pixels, bit for bit. Four held: the 6 KB program is smaller than the smallest AVIF of its image at SSIM 0.95, 10 KB; zoomed 64 times, a stored image would need 4,452 times more; every lossy format scores higher seen from afar; the overflow checks cost at most 2 % of a frame. One was refuted: 1.3 times TypeScript's speed was registered, Peras gave 1.19 in November and gives 0.93 in today's Chromium, 0.84 of Rust's, by the same code ([finding F435](docs/en/findings.md)). And the same program in TypeScript ships five times smaller than Peras's, whose runtime weighs ([results](bench/garden/RESULTS.md))._

![How many times faster Peras reads the stream than TypeScript, run after run, at 100,000 rows: over TypeScript as written from 1.70 to 4.04 in November and 4.18 on 29 December, over TypeScript written for speed from 0.96 to 2.27 and 2.36, each with its 95 % interval](docs/assets/stream-history.svg)

_**Reading a stream, run after run.** The stream app's digest, measured six times under one protocol registered before any measure: 10 browser processes, the order of the versions crossed, a 95 % interval by a hierarchical bootstrap ([decision 0015](docs/en/decisions/0015-stream-measured.md)). The data, the TypeScript and the thresholds stayed the same; only the compiler changed, from techniques published over forty years ([decision 0016](docs/en/decisions/0016-faster-from-the-literature.md)). In the first run, Peras was 0.96 times as fast as TypeScript written for speed by hand. In the sixth, it was 2.01 to 2.27 times as fast, and 3.36 to 4.04 times as fast as TypeScript as written: 182 ns per row, against 439. Measured again on 29 December 2026, three passes: 2.12 to 2.27 times, and 3.56 to 4.03; its slowest calls, 1.74 times its median in November where 1.5 was registered, are at 1.68 ([results](bench/stream/RESULTS.md), `node scripts/bench-stream.mjs` to measure it again)._

[![The spring of Mnemosyne, animated: a long conversation with an AI opened five ways, each a lane of black water until its lamp is lit, then the climb back through the history, where only the version that lets the browser skip what is out of view drops frames; beneath, the three verdicts as the page computes them.](docs/assets/mnemosyne.webp)](https://artkabis.github.io/Peras/observatory/#mnemosyne)

_**The spring of Mnemosyne.** A conversation of 5,000 messages opened by five pages in Chromium (decision 0052, measured on 2026-12-01, 18 rounds on one machine), each lane the round whose opening is the median of its rounds, drawn from `bench/mnemosyne/scene.json` by `scripts/mnemosyne-showcase.mjs`: the black water lasts while the page can take nothing, each stone is a long task, the lamp is lit when the field takes a key. The window opens in 0.13 of the time of holding everything; Peras's worker opens in the same time as JavaScript's and reads 1.8 times slower; the climb's dropped frames are B's alone. The opening is slowed 5 times and the climb shown 4 times as fast, as the image says; an image has no sound: [hear it in the observatory](https://artkabis.github.io/Peras/observatory/#mnemosyne)._

### Bugs stopped

Seventeen bugs of web applications, each written as it is naturally written in TypeScript and in a managed Peras module, and the earliest point where each toolchain stops it, TypeScript at its strictest with typescript-eslint's strict type-checked rules against `perasc check`, in Chromium ([decision 0011](docs/en/decisions/0011-what-to-build-next.md), [results](bench/web-bugs/RESULTS.md)): at compile time, TypeScript 7 and Peras 9; at run time, by an error, 1 and 6; in silence, a wrong result or a listener left running, 8 and 1. The one Peras lets through, an alias that changes its input, TypeScript lets through too. Two cases are not bugs in one of them: a sum past 2³¹ is exact in TypeScript's number and stops a Peras `i32` at run time; a handler removed by the wrong reference leaks in TypeScript and gives the right result in Peras.

### Applications written as TypeScript is

The figures above are programs of computation, where Peras is strongest. Decision 0046 wrote four ordinary applications in TypeScript first, then translated each into Peras as a developer coming from TypeScript would; each gives its TypeScript's result, built for production, timed in one process over 21 rounds against an A/A control, the TypeScript timed against itself, whose medians lie between 0.94 and 1.02. Against TypeScript's time, on 29 December 2026 (November in parentheses): a route finder 0.64 (0.66), faster; a list of notes, a managed module, 1.05 (5.80), after a bug of perasc that made it 186 times slower was found by this measure and fixed (finding F124); a ledger read from CSV 1.53 (1.59); a particle scene 2.42 (3.28). Writing the four met 115 errors, and four results changed with no diagnostic before they were fixed. The causes are measured, one thing removed at a time with the same result kept: values copied where TypeScript shares them, a quarter of the particle scene's time (finding F125), gone since for a value taken from a map and put back (decision 0050); the tags of every note copied at each addition in the notes, gone since decision 0077; a frame written a byte at a time, and a rounding written with branches (decision 0047). Decision 0047's framebuffer, its rounding one instruction, brings the particle scene to 1.50 (2.14 in November) and a full frame of pixels to 1.75 (1.80), shown in a canvas with no copy: they are where Peras is furthest behind. These are Node 24 on one machine, against TypeScript as it is usually written, not as an expert would tune it ([decision 0046](docs/en/decisions/0046-what-to-build-next-again.md), [decision 0047](docs/en/decisions/0047-framebuffer.md), [results](bench/next/RESULTS.md), [the frame's results](bench/frame/RESULTS.md)).

### Data at scale, where Peras fell short

On ingesting data, a sales dashboard computed from a CSV of up to 4 million rows, Peras written plainly was slower than TypeScript written plainly in the first run, 0.85 to 0.88 times its speed. Three changes to the compiler, found by profiling it, brought it to 1.23 to 1.26 times in the second, short of the 2 registered; it stays eight times slower than TypeScript optimized by hand, holds more memory and ships fifteen times more code. Five of seven hypotheses registered before the measure are refuted in both runs ([decision 0014](docs/en/decisions/0014-data-at-scale.md), [results](bench/data/RESULTS.md)); the study names what the compiler does next. After decisions [0016](docs/en/decisions/0016-faster-from-the-literature.md), [0017](docs/en/decisions/0017-aggregating-without-copies.md) and [0020](docs/en/decisions/0020-text-as-bytes.md), a fifth run found plain Peras 2.52 to 3.00 times as fast as plain TypeScript, past the 2 registered, and its peak memory 0.23 times plain TypeScript's, where half was registered. Measured again on 29 December 2026, three passes: 2.64 to 3.13 times as fast, 0.23 of the memory. Optimized TypeScript stays 3.1 to 3.5 times faster than it, most of that from what it knows of the data; four hypotheses of seven are still refuted. Every bug, friction and error of method found along the way is kept in [the findings](docs/en/findings.md).

### Memory: arenas, measured and not kept

![The fireflies, animated: ten thousand points of light drifting on a dark pond, in clusters and alone, over a faint grid of 64 by 64 cells; one at a time, seen through a lens four times larger, draws threads of light to its neighbours, then lets them go; beneath, two charts of bars. The time of a frame against a0: a1 0.938, a1b 0.929, a2 1.192, a3 1.078. The memory at the end against a0, the limit at 1.10: a1 0.923, a1b 2.231, a2 1.154, a3 1.077.](docs/assets/fireflies.webp)

_**The fireflies.** Ten thousand fireflies on a pond, moving as the workload moves them, each as bright as the neighbours it gathers that frame, from 2 to 43. Each frame the grid is built again, and each firefly gathers the indices of its neighbours, reads them, then forgets them; one at a time, seen through a lens four times larger, does it in threads of light: ten thousand short lists made and released each frame, the temporaries an arena is meant to release at once ([decision 0043](docs/en/decisions/0043-arenas.md)). Measured under a protocol registered before any measure, every option in one process, 21 rounds: an arena written by hand, a1, draws a frame in 0.938 times today's time, and one that grows to fit, a1b, in 0.929; but a1b holds 2.23 times the memory, above the 1.10 allowed, a1 costs a small program five times its memory, and the arena placed by the compiler, a2, is 1.19 times slower. No option met the criteria, and today's allocator stays ([results](bench/arena/RESULTS.md); `node scripts/fireflies-showcase.mjs` draws it again, after checking that its fireflies give what the workload gives, bit for bit; only their twinkle is an ornament)._

### Copies no read sees: a value taken from a map and put back

`let list = grid.get(key).unwrapOr([]); list.push(i); grid.set(key, list);` copied the list at the `get` and released the old one at the `set`, where TypeScript changes it in place (finding F125). Where nothing names the map or the key between and nothing leaves, the compiler now takes the value and puts it back, with nothing copied nor released, and what a user writes does not change. Measured under a protocol registered before any prototype, 21 rounds in one process: decision 0047's particle scene in **0.705** of its time before, its A/A control at 0.985, and its other versions in 0.72 to 0.78; the sales dashboard in 0.940, inside its noise. A method `m.take(k)`, the other option, was slower, 1.21 and 1.13 times, and was not kept ([decision 0050](docs/en/decisions/0050-taken-and-put-back.md), [results](bench/putback/RESULTS.md)).

## Status

- Version 0.7.0, its middle number the roadmap's phases done ([decision 0063](docs/en/decisions/0063-versions.md)), the seven of the [roadmap](docs/en/reference/roadmap.md): data, types, the standard library, managed modules, modules and packages, graphics and performance, tooling ([changelog](CHANGELOG.md), [what is compiled today](docs/en/reference/status.md)).
- `perasc` checks the syntax, names, types and ownership of a source, and compiles it to WebAssembly without a Rust toolchain: every integer and float type, written as JavaScript writes them, structures, enumerations and `match`, options narrowed by a test as in TypeScript, through `&&`, `||` and `!`, and results, generics, methods and interfaces, arrays and strings with their methods, a chain of them as one loop ([decision 0094](docs/en/decisions/0094-chains-walks-and-pairs.md)), functions as values and closures, template literals, `Map` and `Set`, module variables, imports between `.peras` files, a type's methods and generic structures and enumerations crossing with it, values shared by a count, `Rc<T>`, durations and instants, `Math` as JavaScript writes it, JSON read into a type and written ([decision 0067](docs/en/decisions/0067-json-in-owned-modules.md)), vectors written by hand, `f32x4`, `i32x4`, `f64x2` ([decision 0078](docs/en/decisions/0078-vectors-written-by-hand.md)), and `parallel for` loops on every core with `--threads on`.
- Every block of memory is released by the compiler, checked by a verifier, with a debug allocator in development and TLSF in production.
- `vite-plugin-peras` runs modules in the browser.
- `.apeiron` modules compile to JavaScript, with `async` and `await`, and call `.peras` modules ([managed modules](docs/en/guide/managed.md)), with a typed part of the browser: the DOM, events, `fetch`, timers and storage ([browser reference](docs/en/reference/browser.md)), and JSON read into a typed value or written from one.
- Tests are written in Peras, in `test` blocks run by Vitest; `perasc fmt` formats every file alike; `perasc serve` answers an editor's queries, for the language server and the VS Code extension, which are separate ([editors](docs/en/guide/editors.md)).
- Arenas and pools were measured and not kept: their safety costs more than the rules allow ([decisions 0043](docs/en/decisions/0043-arenas.md) and [0044](docs/en/decisions/0044-pools.md)).
- A value read from a map and set again at the same key is taken rather than copied ([decision 0050](docs/en/decisions/0050-taken-and-put-back.md)).
- An hour of a scene, 216,000 frames, leaves TLSF's memory and speed where they were after ten seconds ([the run](bench/arena/LONG.md), finding M045).
- Next: short strings held without a block ([0070](docs/en/decisions/0070-short-strings-without-a-block.md)). JavaScript sees a shared value as what it holds, and a structure is a value everywhere in both modes, held by two thousand programs drawn at random ([0095](docs/en/decisions/0095-shared-values-seen-as-they-are.md)). Phase 3, the standard library, is done: a chain of `map` and `filter` is one loop, a map's keys, values and pairs are walked, and `forEach` is the loop it says ([0094](docs/en/decisions/0094-chains-walks-and-pairs.md)); its numbers are done ([0085](docs/en/decisions/0085-constants-and-seeded-random.md)), so are text and its bytes ([0086](docs/en/decisions/0086-text-and-its-bytes.md)), read in managed modules with no copy since [0087](docs/en/decisions/0087-bytes-read-in-managed-modules.md), arrays are filled at once and an arrow may take the index ([0088](docs/en/decisions/0088-ranges-filled-arrays-and-the-index.md)), an array is a queue that stays fast ([0089](docs/en/decisions/0089-a-queue.md)), dates and time zones are a package ([0090](docs/en/decisions/0090-dates-and-time-zones.md)). A managed module imports a package by its name too ([0091](docs/en/decisions/0091-packages-in-managed-modules.md)). Phase 6 is done: vectors by hand ([guide](docs/en/guide/vectors.md)), the `@frame` rule ([guide](docs/en/guide/frame.md)), and data sent to WebGPU with nothing added ([0084](docs/en/decisions/0084-a-bridge-to-webgpu.md), [guide](docs/en/guide/webgpu.md)). What a scene of the two infinities costs beside JavaScript is measured, less memory and less of the processor ([0092](docs/en/decisions/0092-what-a-scene-costs.md)). Three errors a module passed over in silence no longer are: memory kept by a call that stops, a number its type cannot hold, a use of a released block ([0093](docs/en/decisions/0093-errors-no-longer-silent.md)). The calls in hot loops were measured and nothing kept ([0051](docs/en/decisions/0051-calls-in-hot-loops.md)); what a developer coming from TypeScript still misses is asked of the compiler by `node scripts/gaps.mjs`.

## Pillars

1. **Rasterization**: typed framebuffers shared with the Canvas without copying.
2. **Memory**: single ownership, deterministic release, no allocation inside a render loop.
3. **Approachable syntax**: TypeScript developers are productive within a day.

Every diagnostic blocks the build and explains the cause, the value's history and the fix, in English or French.

## Documentation

The site, in English and French: **<https://artkabis.github.io/Peras/>**, built on every push to `main`. Its [home page](website/home) presents Peras and leads to everything there is, the laboratory's pages and the documentation, built from `docs/`, with search. For a first decision: [Peras for decision-makers](docs/en/guide/overview.md).

- [Guide](docs/en/guide/introduction.md), from the first program to JavaScript interop
- [Coming from TypeScript](docs/en/guide/typescript.md): what is written otherwise, and the names that give another answer
- [Reference](docs/en/reference/status.md): status, types, operators, methods, keywords, CLI, [roadmap](docs/en/reference/roadmap.md)
- [Error codes](docs/en/errors/index.md), each with its cause and fix
- Decisions, each with its protocol, its measures and what was not kept:
  - Foundations: [0001 WebAssembly backend](docs/en/decisions/0001-webassembly-backend.md), [0002 TLSF allocator](docs/en/decisions/0002-tlsf-allocator.md), [0003 a runtime proved at compile time](docs/en/decisions/0003-runtime-proved-at-compile-time.md), [0004 strings without allocation](docs/en/decisions/0004-strings-without-allocation.md), [0005 maps and sets](docs/en/decisions/0005-maps-and-sets.md), [0006 licensing](docs/en/decisions/0006-licensing.md), [0060 a permissive licence, `MIT OR Apache-2.0` (amends 0006)](docs/en/decisions/0060-a-permissive-licence.md), [0061 an open VS Code extension, protocol](docs/en/decisions/0061-an-open-editor-extension.md), [0062 distributing `perasc` through npm, protocol](docs/en/decisions/0062-perasc-through-npm.md), [0063 versions that follow the roadmap](docs/en/decisions/0063-versions.md), [0096 what a version may change](docs/en/decisions/0096-what-a-version-may-change.md), [0073 packages, npm as the registry](docs/en/decisions/0073-packages.md), [0007 threads over shared memory](docs/en/decisions/0007-threads-over-shared-memory.md), [0008 managed mode](docs/en/decisions/0008-managed-mode.md), [0009 the browser and resources](docs/en/decisions/0009-browser-and-resources.md), [0010 calling JavaScript](docs/en/decisions/0010-calling-javascript.md)
  - Measured scenes and what to build next: [0011 what to build next, decided by measurement](docs/en/decisions/0011-what-to-build-next.md), [0012 the cost on the machine, measured with every step](docs/en/decisions/0012-cost-on-the-machine.md), [0013 the garden of Apeiron, a procedural scene measured](docs/en/decisions/0013-garden-of-apeiron.md), [0014 data at scale, aggregated in the browser (protocol)](docs/en/decisions/0014-data-at-scale.md), [0015 the stream app, measured](docs/en/decisions/0015-stream-measured.md), [0029 the pond of a thousand lanterns, a scene in 3D measured](docs/en/decisions/0029-pond-of-lanterns.md), [0046 what to build next, measured again](docs/en/decisions/0046-what-to-build-next-again.md)
  - A faster compiler: [0016 making the compiler faster, from what was measured and what is published](docs/en/decisions/0016-faster-from-the-literature.md), [0017 aggregating without copies](docs/en/decisions/0017-aggregating-without-copies.md), [0018 large maps](docs/en/decisions/0018-large-maps.md), [0019 reading the fields of a line](docs/en/decisions/0019-reading-fields.md), [0020 text given as bytes](docs/en/decisions/0020-text-as-bytes.md), [0036 small functions inlined, invariants moved out of branches](docs/en/decisions/0036-inlining-and-invariants.md), [0037 how a managed module checks its indices](docs/en/decisions/0037-index-checks-in-managed-modules.md), [0047 a framebuffer of pixels](docs/en/decisions/0047-framebuffer.md), [0048 choices without branches, and small functions that give a structure (nothing kept)](docs/en/decisions/0048-choices-and-small-structures.md), [0049 checks out of hot loops (nothing kept)](docs/en/decisions/0049-checks-out-of-hot-loops.md), [0050 a value taken from a map and put back (t1 chosen)](docs/en/decisions/0050-taken-and-put-back.md), [0051 calls in hot loops (nothing kept)](docs/en/decisions/0051-calls-in-hot-loops.md), [0064 small functions inlined, within bounds (n0 stays)](docs/en/decisions/0064-bounded-inlining.md), [0065 strings across the wall between JavaScript and WebAssembly (s3b chosen)](docs/en/decisions/0065-strings-across-the-wall.md), [0066 strings read where they are, by the engine's builtins (s3b stays)](docs/en/decisions/0066-strings-read-in-place.md), [0067 JSON in owned modules (protocol)](docs/en/decisions/0067-json-in-owned-modules.md), [0068 short strings given back without `TextDecoder` (s3b stays)](docs/en/decisions/0068-short-strings-given-back.md), [0069 a value read from a map, lent rather than copied (l2a lands)](docs/en/decisions/0069-values-lent-from-a-map.md), [0070 short strings held without a block of the heap (floors pass)](docs/en/decisions/0070-short-strings-without-a-block.md)
  - Beside JavaScript: [0052 latency, memory over time, threads (protocol)](docs/en/decisions/0052-beside-javascript.md), [0053 among the languages that compile to WebAssembly (protocol)](docs/en/decisions/0053-among-webassembly-languages.md), [0054 the method of the benchmarks (chosen, to build)](docs/en/decisions/0054-method-of-the-benchmarks.md), [0055 the method of the tests (protocol)](docs/en/decisions/0055-method-of-the-tests.md), [0056 the characters of a string (measured, none kept)](docs/en/decisions/0056-characters-of-a-string.md), [0058 a module in a worker (chosen: every loader holds its messages)](docs/en/decisions/0058-a-module-in-a-worker.md), [0075 the harmony of the spheres, real-time audio in an AudioWorklet (measured: as fast as JavaScript written for speed, no lead)](docs/en/decisions/0075-harmony-of-the-spheres.md), [0076 Plato's cave, image filters beside JavaScript (measured in Chromium and WebKit: a blur 2.6 and 3.5 times as wide at sixty frames a second as JavaScript written for speed)](docs/en/decisions/0076-platos-cave.md)
  - The language: [0021 phases 4 and 5, and the gaps of the language (plan)](docs/en/decisions/0021-phases-4-and-5.md), [0022 owned modules that import each other](docs/en/decisions/0022-owned-modules.md), [0059 generics and methods across files (steps (a), b1 and b2 landed: methods, generic structures, with a type of the importing file too)](docs/en/decisions/0059-generics-and-methods-across-files.md), [0023 module variables in owned modules](docs/en/decisions/0023-module-variables.md), [0024 every integer type compiled in owned modules](docs/en/decisions/0024-integer-types.md), [0025 moved fields and function values](docs/en/decisions/0025-moved-fields-and-function-values.md), [0026 closures](docs/en/decisions/0026-closures.md), [0027 closures over the heap](docs/en/decisions/0027-closures-over-the-heap.md), [0028 taking a value or leaving, and when a move happens](docs/en/decisions/0028-options-and-moves.md), [0030 numbers written as JavaScript writes them](docs/en/decisions/0030-numeric-literals.md), [0031 parallel loops that can draw a frame](docs/en/decisions/0031-useful-parallel-loops.md), [0032 shared values, `Rc<T>`](docs/en/decisions/0032-shared-values.md), [0033 shared values in a managed module](docs/en/decisions/0033-shared-values-in-managed-modules.md), [0034 integer division, as a user from JavaScript meets it](docs/en/decisions/0034-integer-division.md), [0035 `Math` as JavaScript writes it](docs/en/decisions/0035-math-as-javascript-writes-it.md), [0038 JSON](docs/en/decisions/0038-json.md), [0039 durations and instants](docs/en/decisions/0039-durations-and-instants.md), [0045 narrowing an option through `&&`, `||` and `!`](docs/en/decisions/0045-narrowing.md), [0074 `padStart` on strings (p3 landed, a pad written straight into a template, accepted by the owner)](docs/en/decisions/0074-padstart.md), [0077 structures shared or copied in a managed module: s2, a type never changed shared, A1 at 1.08 times TypeScript](docs/en/decisions/0077-structures-shared-or-copied.md), [0078 vectors written by hand: v1b landed, a dot product at 0.345 of the loop](docs/en/decisions/0078-vectors-written-by-hand.md), [0079 `>>>`, the unsigned shift: u1, a `u32` as TypeScript reads it](docs/en/decisions/0079-unsigned-shift.md), [0080 managed modules that import each other: m1, each file its own ES module, as fast as one file](docs/en/decisions/0080-managed-modules-that-import-each-other.md), [0081 the `@frame` rule: f2, proved on the IR, the game's kernels accepted](docs/en/decisions/0081-the-frame-rule.md), [0082 arrays a module keeps: c2, a module variable holds an array, 0.0015 of the copy's time](docs/en/decisions/0082-arrays-a-module-keeps.md), [0083 memory streamed by proximity: the game's rule stays, a proximity score failing on random walks](docs/en/decisions/0083-memory-streamed-by-proximity.md), [0084 a bridge to WebGPU (protocol)](docs/en/decisions/0084-a-bridge-to-webgpu.md), [0097 the conditional expression](docs/en/decisions/0097-conditional-expression.md)
  - Tools: [0040 tests written in Peras](docs/en/decisions/0040-tests.md), [0041 a formatter](docs/en/decisions/0041-formatter.md), [0042 queries for the tools](docs/en/decisions/0042-queries.md), [0057 the queries over MCP, for agents (measured, not kept)](docs/en/decisions/0057-mcp.md), [0071 `create-peras`, a project in one command (c1 lands)](docs/en/decisions/0071-create-peras.md), [0072 a playground, the compiler running in the page (w2 lands)](docs/en/decisions/0072-playground.md)
  - Memory, measured and not kept: [0043 arenas, measured and not kept](docs/en/decisions/0043-arenas.md), [0044 pools, measured and not kept](docs/en/decisions/0044-pools.md)
- [The research behind Peras](docs/en/research.md), each choice with the published work it rests on
- [Benchmarks](bench/README.md), what they measure and what they do not
- [Language spec](docs/en/spec.md), [architecture](docs/en/architecture.md), [compiler kickoff plan](docs/en/kickoff-plan.md)

## Repository layout

| Path                                                        | Contents                                                             |
| ----------------------------------------------------------- | -------------------------------------------------------------------- |
| `crates/perasc-syntax`                                      | Lexer, parser, AST                                                   |
| `crates/perasc-diag`                                        | Diagnostics, error codes, EN/FR messages                             |
| `crates/perasc-check`                                       | Names, types, ownership, resources, stack budget                     |
| `crates/perasc-ir`                                          | Typed IR shared by both backends                                     |
| `crates/perasc-codegen-rs`                                  | `.peras` → Rust → WASM                                               |
| `crates/perasc-codegen-wasm`                                | `.peras` → WASM, directly, without a Rust toolchain                  |
| `crates/perasc-codegen-js`                                  | `.apeiron` → JavaScript                                              |
| `crates/perasc-driver`                                      | Pipeline and build orchestration                                     |
| `crates/perasc-runtime`                                     | WebAssembly runtime: allocators, strings, arrays                     |
| `crates/perasc`                                             | Command-line interface                                               |
| `packages/vite-plugin-peras`                                | Vite plugin                                                          |
| `packages/vitest-peras`                                     | Vitest adapter                                                       |
| `packages/create-peras`                                     | Project scaffolding, `npm create peras`                              |
| `packages/dates-peras`, `random-peras`, `framebuffer-peras` | Packages written in Peras: dates, random numbers with a seed, pixels |
| `packages/vscode-peras`                                     | VS Code extension                                                    |
| `npm/`                                                      | The compiler as npm packages, one a system                           |
| `examples/`                                                 | `fib`, the smallest, and the live demonstrations                     |
| `github-profile/`                                           | The owner's GitHub profile page, to copy into `artkabis/artkabis`    |
| `bench/`, `scripts/`                                        | Benchmarks with their results; checks and measures                   |
| `tests/ui/`                                                 | Source files and their expected diagnostics                          |
| `docs/en`, `docs/fr`                                        | Documentation, English first                                         |

## Getting started

Requirements: [rustup](https://rustup.rs), Node 26 LTS (26.13.0+), pnpm 12+.

```sh
# Rust: rustup installs the toolchain pinned in rust-toolchain.toml
cargo test --workspace
cargo run -p perasc -- --version

# Check sources: every error with excerpt, cause and fix (--lang en|fr, --json)
cargo run -p perasc -- check crates/perasc/tests/fixtures/demo.peras
cargo run -p perasc -- explain E0007

# JS: once, installs the newest mature (>24 h old) stable dev dependencies, audits them and runs every check
pnpm run bootstrap
```

Before the first push, commit the `pnpm-lock.yaml` created by the bootstrap: CI installs it frozen.

## Run Peras in the browser

```sh
cargo build --release -p perasc
pnpm --filter peras-example-fib dev
```

`examples/fib/src/main.ts` imports `fib` from `fib.peras` like any module. `vite-plugin-peras` compiles it with `perasc`'s direct backend: in development the WebAssembly is inlined in the module, and `vite build` emits it as a hashed asset, compiled while it downloads. An error in the source shows in Vite's overlay with its excerpt, cause and fix, and fails `vite build`. The plugin also writes `fib.d.peras.ts` next to the source, so TypeScript knows the real signatures (with `allowArbitraryExtensions`).

```ts
// vite.config.ts
import peras from "vite-plugin-peras";

export default { plugins: [peras({ perasc: "path/to/perasc", lang: "en" })] };
```

`pnpm run e2e` builds the example, opens it in a headless Chromium on the dev server and on the production build, and checks the overlay shows errors. It needs `target/release/perasc` and a Chromium: `pnpm exec playwright install chromium`, or `PERAS_CHROMIUM` set to an installed one.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). In short: English first, then French in the same pull request; no warning, no `unsafe`, no known CVE.

## Licence

Peras is free software under the [MIT](LICENSE-MIT) or the [Apache 2.0](LICENSE-APACHE) licence, at your choice, as Rust is: use it, change it and ship it, in open or closed products, keeping the notice. The programs you compile with Peras are yours. The code examples of the documentation and of `examples/` are under 0BSD. The tools that study an application, its use of resources and its leaks, are separate and proprietary. Why: [decision 0060](docs/en/decisions/0060-a-permissive-licence.md), which amends [decision 0006](docs/en/decisions/0006-licensing.md).

Copyright © 2026 Artkabis and the Peras contributors.
