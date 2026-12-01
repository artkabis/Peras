# The observatory of Peras

_French translation: [../fr/observatory.md](../fr/observatory.md)._

A page that shows what Peras does well and what it does not yet, in one place: scenes drawn live by TypeScript and by Peras side by side, a measure the visitor runs on their own machine, and every figure the repository has recorded, read from its results files when the page is built ([source](../../examples/observatory)). It follows the garden of Apeiron ([decision 0013](decisions/0013-garden-of-apeiron.md)): a measure that matters is also a scene, the same journey for each version, the figures beneath it; the poetry shows what the probes measure and never decides.

This protocol was written before the page was, and before any measure it makes.

## What the page shows

1. **A scene drawn live, twice.** Decision 0047's full frame, a plasma of 640 by 400: on the left, `bench/frame/plasma.ts`, the TypeScript it was specified in; on the right, `bench/frame/canvas-f3.peras`, the Peras module decision 0047 chose, drawing into an array kept in the module's memory and shown through a view, no pixel copied. The page imports those very files: what it draws is what the benchmarks measure. Each frame, both draw the same time `t`, the one that starts alternating frame by frame; every 30 frames, the two frames' bytes are compared, and the page says whether they are the same.
2. **A candle under each**, whose wax burns as the time its version spent drawing, summed since the scene started, against the larger of the two: a picture of the processor's time, not a measure of its own.
3. **The visitor's measure.** On a button, the scene stops and the page measures, with no canvas: three versions, the TypeScript, the Peras module, and the TypeScript again as a second instance (the A/A control, finding M042); 21 rounds of 20 frames, the order alternating round by round; for each round, the ratio of each version's time to the TypeScript's. The page gives the median and the range of each ratio, the browser, and the number of logical processors the browser reports, and lets the visitor save the rounds as JSON. A median of the A/A control outside 0.95 to 1.05 is shown as such: the machine was too noisy for the other ratio to decide anything.
4. **The recorded figures**, read from the repository's results when the page is built, each with its file: decision 0046's four applications against TypeScript (`bench/next/RESULTS.md`), decision 0047's programs against TypeScript (`bench/frame/RESULTS.md`), and decision 0011's seventeen bugs of web applications (`bench/web-bugs/RESULTS.md`). They are drawn on one axis, Peras's time over TypeScript's, on a scale of logarithms with 1 in the middle: where Peras is faster to its left, where it is slower to its right, with the A/A control's band where the file gives it. Nothing is typed into the page by hand: when a decision changes a result, the page shows the new one.

## A departure, said when it was made (2026-11-25)

The first page drew on its map only decisions 0046 and 0047, where Peras is slower in five rows of six, and left out every figure where it is faster; the owner saw it at once. The map now also reads the stream (`bench/stream/RESULTS.md`, decision 0015's H1 and H2 at 100,000 rows), the candle (`bench/candle/RESULTS.md`), the demo of 1,500,000 particles (`bench/demo/RESULTS.md`, a frame's median time) and the kernels in Chromium (`bench/browser/RESULTS.md`, Peras against the fastest JavaScript), in two groups: against TypeScript as it is usually written, and against TypeScript tuned by hand. A ratio within 0.95 to 1.05 is drawn as equal, the noise an A/A control measures. Decision 0046's A3 is left out, as decision 0047's row carries it as its figure before.

## Where Peras wins, at the top (added on 2026-11-30)

Asked by the owner on 2026-11-30, so that a developer or a company sees at once why Peras is worth a look. Above the scenes, a card for each win, from `examples/observatory/src/wins.ts`, which reads the results files when the page is built: the figure, the rival it is measured against, and its limit, the same table as the READMEs' and the page [Why Peras](why.md), which a test keeps equal to the results. It shows no figure of its own and measures nothing; where Peras does not win yet stays on the map below.

## A second scene, on several cores (registered on 2026-11-26, before it was built)

Asked by the owner on 2026-11-25, after finding F228 measured P2's floor on four cores. Registered before the scene is built and before any figure it shows.

1. **The scene.** The same frame drawn live twice more, each on every core the page may use: on the left, the TypeScript split between Web Workers by hand, `bench/frame/plasma-rows.ts` drawing a band of rows in each worker over a `SharedArrayBuffer`, as a developer would write it, the competitor F228 found faster; on the right, `bench/frame/plasma-rows.peras`, the same frame with `parallel for` over its rows, built with `--threads on`. Each frame, both draw the same time `t`, one after the other, never at once, the one that starts alternating; every 30 frames their bytes are compared with each other's and with the one-thread scene's. Under each canvas, its milliseconds a frame and the number of threads it drew on. No candle: the page cannot read the time a worker keeps a core busy.
2. **Isolation.** Threads need a page isolated from other origins (`crossOriginIsolated`), which a server gives by two headers; GitHub Pages sends neither. The page registers a service worker of its own, `public/isolate.js`, a few lines with no dependency, that adds `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` to the page's own responses, then reloads once. Where the page is still not isolated, the scene draws nothing and says why: a figure on one thread is not shown as one on several.
3. **The visitor's measure on several cores.** On its own button, both scenes stop and the page measures, with no canvas: four versions, TypeScript on one thread, TypeScript again (the A/A control), TypeScript split between workers, and Peras with `parallel for`; 21 rounds of 20 frames, the order alternating round by round; each version's ratio to TypeScript on one thread, median and range, and to TypeScript with workers; the threads used, the browser, its logical processors; saved as JSON. The A/A control outside 0.95 to 1.05 is shown as such.
4. **The recorded figure.** `node scripts/bench-frame-par.mjs` measures the same four versions and Peras on one thread in Chromium, isolated, 21 rounds of 120 frames, every version's bytes compared, CPU of every process over wall time, each version alone, and writes `bench/frame/PARALLEL.md`; its `--check` runs in the CI. The map reads it, Peras with `parallel for` drawn in both groups: against TypeScript as usually written, on one thread, and against TypeScript tuned by hand, split between workers.

What this scene cannot show, said now: the number of cores is the visitor's, and a phone gives the page fewer than it has; two versions on threads drawn one after the other share the cores with the page's own drawing; the TypeScript with workers is one way to write it, not the fastest that can be written.

## A third scene, the spring of Mnemosyne (added on 2026-12-01)

Decision 0052's L3, replayed from its recorded rounds, as the owner chose on 2026-11-30: five ways a page opens a long conversation with an AI, the median round of each, in the gold and black of the Orphic tablets. Its data, `bench/mnemosyne/scene.json`, is written by `scripts/bench-mnemosyne.mjs` at the end of each run (`scripts/mnemosyne-scene.mjs`); its sentences are computed from the rounds and their 95 % intervals (`src/mnemosyne.ts`, `verdicts`, tested in `test/mnemosyne.test.ts`), so that a new run changes what the page says. Image and sound follow the AudioContext's clock; the opening is slowed and says by how much, its scale in measured milliseconds; the climb is replayed in real time. The journey itself, which a visitor runs on their own machine, is `examples/mnemosyne`.

## What it cannot show, said now

- The visitor's machine is not the repository's: their ratio is theirs, and the page says where the recorded one was measured. A browser that is not Chromium may compile WebAssembly and JavaScript differently.
- The A/A control's second TypeScript is a second instance of the same class, not a second module: it measures the noise of the machine and of the order, not that of loading a module.
- The live scene's frame times include the page drawing two canvases; only the visitor's measure, with no canvas, is a measure.
- One scene is not every program: the recorded figures are there for that, the applications where Peras is slower among them.
