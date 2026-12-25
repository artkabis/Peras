# 0092: What a scene costs in memory and in processor, in Peras and in JavaScript

_French translation: [../../fr/decisions/0092-what-a-scene-costs.md](../../fr/decisions/0092-what-a-scene-costs.md)._

_Status: protocol registered on 2026-12-24, before any measure; its definitions tried on a first version, `--check`, where every version of a work gives the same result (finding M003). Asked by the owner the same day (idea I089). A study, not a change of the compiler: nothing lands in it, and the verdicts say what is shown, what is not, and what is undetermined. Measured on a first machine the same day and on GitHub's on 2026-12-25: less memory and less of the processor shown for the three works, on both; the page's panel says so._

## Context

The two infinities ([the example](../../../examples/infinities/README.md)) are there to show what Peras is good at. Their panel, "Mesurer Peras", times one thing: a step of gravity, in Peras and in JavaScript written for speed, on the reader's device. The owner, on 2026-12-24: the aim is to show Peras's strengths, memory first, and what it asks of the processor, "by facts, not by guess".

What was looked at before this protocol, and shows nothing (finding M066): the tunnel built six times by the same source in both modes, some 0.33 s in WebAssembly and 0.8 s in JavaScript, no garbage on one side and 1.25 GB of it on the other for one tunnel. One machine, no control, no interval.

## What is compared

Three works of the scene, each a computation the page really makes. Before any time is taken every version gives the same result (line G8): to the byte for the land and the tunnel; to a thousandth, as the page's own panel asks, for gravity, whose sums Peras adds four at a time.

| Work      | What it is                                                                                              | Versions                             |
| --------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `land`    | `ground.peras`: the land over the collider, 1,310,720 heights, two million triangles brought to 126,000 | `owned`, `managed`, `speed`, `usual` |
| `gravity` | one step of `universe.peras`: 262,144 masses, a mesh of 64³, two Fourier transforms                     | `owned`, `speed` (the page's own)    |
| `tunnel`  | `tunnel.peras` and `mesh.peras`: 169,000 faces, their paint and their place in the light                | `owned`, `managed`                   |

- `owned`: the `.peras` module as the page ships it, `perasc build --allocator tlsf`.
- `managed`: the same source, its extension alone changed to `.apeiron`, compiled to JavaScript.
- `speed`: TypeScript written for speed, flat typed arrays made once, no object nor closure in a loop, numbers rounded to 32 bits where Peras's are.
- `usual`: TypeScript as it is first written, a point an object, a triangle three points, lists that grow, a map.

Every version of JavaScript is in the repository in full (line G9). `tunnel` has none written by hand: 2,000 lines of it, written by who wants Peras to win, would compare two authors; it compares the two modes alone, and says so.

## What is measured

Each round is a process of its own, that loads one version and its input, does the work once (`first`, what a page lives), then nine times more (`warm`, the median of the last five), and ends. So each round starts from the same memory, and one version leaves nothing to another (finding M061). The work of the land and of the tunnel goes from what the page is given to the lists of numbers it sends to the graphics card, whatever a version holds them in.

- **Memory**: the most the process held during the ten works, less what it held just before them, both told by the system (`VmHWM`, set back by `/proc/self/clear_refs` once all is loaded and the collector has run, and `VmRSS`). It counts what no counter of the engine does, WebAssembly's memory and the collector's own.
- **Garbage**: how many times the collector ran, and its longest pause, as `node:perf_hooks` gives them, over the ten works.
- **Processor**: the time a core is kept busy, every thread of the process, by the system and by the program (`process.cpuUsage`), as decision 0012 counts it: a collector that works on another core is counted.
- **Time**: the clock's, for `first` and `warm`.

Twenty-one rounds a series, three series. In a round every version runs once, their order turned by one each round; `owned` runs twice, under two names, and is the control: the ratio of the two is one, or the measure is not to be believed. Nothing else runs meanwhile. For each quantity, the ratio of each version to `owned` in the same round; the median of the ratios and its interval at 95 % by ten thousand resamplings. The smallest effect that can be told is the widest distance from 1 of the control's interval in the three series.

Then everything again on GitHub's machines, by hand, another processor (line G10).

## What will be said

Whatever is found is written, here and in the page.

- **C1, memory**: "Peras holds less memory" for a work and a version only if the interval of the ratio, version over `owned`, is over 1 by more than the smallest effect, in the three series and on both machines; "more" if it is under it; else "not shown".
- **C2, garbage**: "no collection" only if no round of `owned` has one during its ten works.
- **C3, processor**: as C1, on the processor's time of `first` and of `warm`, each said.
- **C4, the page**: only what C1 to C3 show on both machines is written in "Mesurer Peras", with the date, the machine and a link here; the time stays the one measured on the reader's device. A work Peras loses is shown there beside those it wins.

## Not chosen

- **Measuring memory in the page**, on the reader's device: `performance.measureUserAgentSpecificMemory()` asks for a page isolated from every other origin, which GitHub Pages does not serve, and exists in Chromium alone; WebAssembly's own memory can be read, JavaScript's garbage cannot.
- **The bytes a version allocates in all**: only the engine's traces tell them, in their own words, and they count nothing of what an owned module does. The number of collections says what a reader feels.
- **The graphics card**: Peras draws nothing by itself, and gains nothing there; nothing is measured, and the page says nothing of it.

## Record

### The first machine, on 2026-12-24

Run at commit `ff51bf7`, sixty-three rounds a version: the table is in [`bench/scene/RESULTS.md`](../../../bench/scene/RESULTS.md), every round in [`bench/scene/results.json`](../../../bench/scene/results.json). The control is 1.00 for the memory of the three works and between 0.99 and 1.01 for the processor. The smallest effect that can be told is 0.001 for the memory of the land, 0.062 of gravity, 0.002 of the tunnel, and between 0.031 and 0.119 for the processor.

What each version takes, `owned` being 1:

| Work, version     | Memory              | Processor, `first`  | Processor, `warm`      |
| ----------------- | ------------------- | ------------------- | ---------------------- |
| land, `speed`     | 1.63 (1.62 to 1.64) | 1.92 (1.85 to 2.00) | 1.59 (1.54 to 1.67)    |
| land, `usual`     | 5.53 (5.53 to 5.55) | 6.04 (5.81 to 6.16) | 10.22 (10.04 to 10.57) |
| land, `managed`   | 8.21 (8.15 to 8.43) | 4.36 (4.28 to 4.54) | 5.77 (5.68 to 5.98)    |
| gravity, `speed`  | 2.95 (2.90 to 2.99) | 2.02 (1.91 to 2.08) | 1.49 (1.47 to 1.51)    |
| tunnel, `managed` | 4.25 (4.25 to 4.26) | 4.61 (4.51 to 4.70) | 6.48 (6.30 to 6.77)    |

- **C1, memory: shown on this machine**, for every work and every version, in the three series. The land takes 59 MB in Peras, 96 in JavaScript written for speed, 327 as usually written; a step of gravity 6 and 18.
- **C2, garbage: no collection for gravity**, in any round of `owned`. For the land there is one and for the tunnel thirteen or fourteen in ten works: the page's own copies, the lists it takes out of the module's memory to send them, for the module gives nothing to JavaScript's collector. JavaScript written for speed has 181 on the land, and 25 on gravity.
- **C3, processor: shown on this machine**, first time and warm, for every work and every version, in the three series.
- **C4, the page:** nothing was written there after this first machine; see the second.
- Beside the question: the managed mode is the heaviest of all, for its lists of numbers are JavaScript's (finding F397).

**After the first machine, 24 December 2026.** `universe()` of `cosmos.ts`, whose last state is the gravity work's start, now takes 42 steps of gravity, not 40 (finding M093): the masses start from places a little different. The number of masses, the code timed and the protocol do not change, and the figures above stay those of commit `ff51bf7`. `bench-scene.mjs --check` passes on the change; a second machine starts from the new state.

### The second machine, on 2026-12-25

GitHub's, started by the owner: run 51767338793 of `Measure` at `537c77a`, `main`; AMD EPYC 9V74, 4 cores, Node 26.13.0 (V8 14.6): another processor, and a newer engine. Sixty-three rounds a version again, every one kept: [`bench/scene/second/RESULTS.md`](../../../bench/scene/second/RESULTS.md) and [`results.json`](../../../bench/scene/second/results.json). The smallest effect that can be told is 0.000 for the memory of the land, 0.041 of gravity, 0.002 of the tunnel, and between 0.006 and 0.048 for the processor.

| Work, version     | Memory              | Processor, `first`  | Processor, `warm`   |
| ----------------- | ------------------- | ------------------- | ------------------- |
| land, `speed`     | 1.54 (1.54 to 1.54) | 1.58 (1.57 to 1.60) | 1.43 (1.42 to 1.44) |
| land, `usual`     | 4.04 (4.02 to 4.07) | 5.59 (5.49 to 5.63) | 9.46 (9.40 to 9.58) |
| land, `managed`   | 6.53 (6.51 to 6.55) | 4.09 (4.06 to 4.20) | 5.45 (5.38 to 5.47) |
| gravity, `speed`  | 2.41 (2.39 to 2.45) | 1.91 (1.86 to 1.95) | 1.70 (1.69 to 1.71) |
| tunnel, `managed` | 3.12 (3.11 to 3.12) | 4.26 (4.20 to 4.29) | 6.54 (6.48 to 6.59) |

On both machines, then:

- **C1, memory: shown**, for every work and every version, in the three series of each. Here the land takes 63 MB in Peras, 96 in JavaScript written for speed, 253 as usually written; a step of gravity 8 and 18.
- **C2, garbage: no collection for gravity**, in any round of `owned` on either. The land has none here but one on the first machine, and the tunnel has twelve to fourteen in ten works: the page's own copies, so nothing is claimed for them.
- **C3, processor: shown**, first time and warm, for every work and every version.
- **C4, the page:** "Mesurer Peras" now gives the memory and the processor's time of the three versions of JavaScript over Peras's, the range over both machines, with their dates, what they cover, and a link here; the time stays the one measured on the reader's device. No work is lost. Not measured: a browser on a phone, a graphics card.

| Line | Met by                                                                                                                                                                                                                          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1   | this protocol, registered at commit `6dc5b15`, before any measure                                                                                                                                                               |
| G2   | [`scripts/bench-scene.mjs`](../../../scripts/bench-scene.mjs) and [`scripts/scene-runner.mjs`](../../../scripts/scene-runner.mjs), at commit `ff51bf7`; every round kept in [`results.json`](../../../bench/scene/results.json) |
| G3   | the builds named above, each made by the script                                                                                                                                                                                 |
| G4   | Intel Xeon at 2.10 GHz, 4 cores, 16.9 GB; Node 24.22.3, V8 13.6.233.17; perasc 0.6.0                                                                                                                                            |
| G5   | `owned again`, in every round of three series                                                                                                                                                                                   |
| G6   | the intervals above, and those of each series in the JSON                                                                                                                                                                       |
| G7   | the order turned by one each round; `first` and `warm` told apart; nothing else ran                                                                                                                                             |
| G8   | the same bytes for the land and the tunnel, a thousandth for gravity, checked at the start of the run                                                                                                                           |
| G9   | [`bench/scene/`](../../../bench/scene/), and [`plain.ts`](../../../examples/infinities/src/plain.ts) for gravity                                                                                                                |
| G10  | the second machine, below: AMD EPYC 9V74, 4 cores; Node 26.13.0, V8 14.6.202.34                                                                                                                                                 |
