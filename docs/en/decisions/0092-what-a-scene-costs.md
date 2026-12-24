# 0092: What a scene costs in memory and in processor, in Peras and in JavaScript

_French translation: [../../fr/decisions/0092-what-a-scene-costs.md](../../fr/decisions/0092-what-a-scene-costs.md)._

_Status: protocol registered on 2026-12-24, before any measure; its definitions tried on a first version, `--check`, where every version of a work gives the same result (finding M003). Asked by the owner the same day (idea I089). A study, not a change of the compiler: nothing lands in it, and the verdicts say what is shown, what is not, and what is undetermined._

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
