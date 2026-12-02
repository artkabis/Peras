# 0058: A module imported in a worker, and the messages it is sent while it loads

_French translation: [../../fr/decisions/0058-a-module-in-a-worker.md](../../fr/decisions/0058-a-module-in-a-worker.md)._

_Status: protocol registered on 2026-12-02, before any prototype and any measure, under decision 0054's grid; asked by the owner on 2026-12-02 to close finding F315. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

What exists, read before writing this (finding M020):

- **Finding F315**: a Peras module imported statically in a module worker makes the worker lose the messages posted to it while the module loads. Reproduced on 2026-12-02 in this container's Chromium with the smallest module, `add(a, b)`, 59 bytes of `.wasm`: a worker of two lines, `import { add } from "./add.js"` then `addEventListener("message", …)`, never answers the page's `postMessage(41)`; the same worker importing the module with `import()` awaited in its listener answers 42.
- **Its cause**: the loader `perasc build` writes ends its loading with a top-level `await` (`const { instance: $instance } = await $load();`, `crates/perasc-codegen-wasm/src/lib.rs`), which holds back every line after the import in the module that imports it, the worker's listener included; Chromium delivers the message before any listener exists and drops it, with no error on either side.
- **`vite-plugin-peras`** keeps a loader's imports, up to `// perasc:load`, and its exports, from `// perasc:exports`, and writes its own loading between them (`packages/vite-plugin-peras/src/index.ts`, `splitLoader`): a change of the loader that must reach a page built by Vite is made outside that part.
- **`check-regression`** compares every file a build writes, the `.js` loader included: a change of every loader makes every module larger.

## The options

- **f0, the guide alone.** The loader unchanged; the guide's section on workers says to import a module with `import()` awaited in the listener, as the example of decision 0052 does.
- **f1, a loader for workers, asked for.** `perasc build --worker` writes a loader that, in a worker, holds the messages that arrive while the module loads and gives them to the worker's listeners once they are added, in their order; a static import then works. Every other build unchanged.
- **f2, every loader holds them in a worker.** The same code in every loader, run only where the loader finds itself in a worker (`WorkerGlobalScope`); a static import works with no option.

In f1 and f2 the messages are held from before the module loads, at the end of the loader's imports, and given back after its exports, so that a page built by `vite-plugin-peras` holds them too.

## What is measured, registered now

1. **The messages received**: a page creates a module worker and posts it 100 numbers at once; the worker answers each with `add(n, 1)`. For each option, how many answers come back, and whether in order, in each round; f0 written with the import in the listener, f1 and f2 with a static import. The same with the module built by `vite-plugin-peras` for f2.
2. **The time**: from the worker created to its 100th answer, 21 rounds, each in a new page, the order of the options alternated, three runs; f0 timed against itself in the same rounds (A/A); each option over f0, round by round, the median and its 95 % interval.
3. **The bytes**: what each option adds to the loader of the module measured and of every module of the benchmarks and examples, by `check-regression`.
4. **Ease**: the worker's lines for each option, and what a user must know to write it.
5. **The main thread**: a module imported by a page, called at the top level of the importing module, still gives its answer at once (decision 0008's use, unchanged).

## The criteria, registered now

An option is kept when: every one of the 100 answers comes back, in order, in every round; its time to the 100th answer is at most 1.10 of f0's, or within f0's A/A noise, the interval on the right side; point 5 holds; and, for f1, `check-regression` finds every module built without `--worker` identical. f2 makes every loader larger: its growth in bytes is reported, and **f2 is chosen only if the owner accepts that growth** as the cost of the fix, a growth the project's rule does not allow by itself (no program chooses it). Of the options kept, f2 if accepted, otherwise f1 if kept, otherwise f0.

## What this cannot show, said now

One engine, this container's Chromium; Firefox and Safari are not installed here, and decision 0054's G10 is not met: whether they drop such messages too is not measured. One module, the smallest; a larger module takes longer to load and holds more messages, which point 1 counts as well.

## Record

- **2026-12-02, f1 and f2 built, before their measure.** One piece of code in the loader, `WORKER_HOLD` and `WORKER_REPLAY` (`crates/perasc-codegen-wasm/src/lib.rs`): where the loader finds itself in a worker (`WorkerGlobalScope`), a listener added before the module loads holds each message and stops it; once the module is loaded and the module that imports it has run and added its listeners (a `setTimeout` after the loading), the held messages are given back in their order, the listener removed first, those that arrived meanwhile held too, so that none passes another. The hold sits at the end of the imports and the replay just after `// perasc:exports`, which `vite-plugin-peras` keeps. f1: `perasc build --worker`, accepted only under `PERAS_PROTO_WORKER=f1`; f2: the same in every loader under `PERAS_PROTO_WORKER=f2`. The loader of the module measured grows from 931 to 1,402 bytes, 471; as Vite writes f2's, 1,101. The script, `node scripts/bench-worker.mjs`, its module `bench/worker/add.peras`; its `--check`, one round, in the CI's job that has Chromium. Broken on purpose, the held messages never given back: f1, f2 and Vite get no answer, and the check fails.
  - **f0 as first written reordered the messages**: an `import()` made in the listener at each message gives every answer, but in another order (60, 70, 27, 47, … on the first round tried), each call's promise settling in its own time; decision 0052's example starts the import once, at the top of the worker, and awaits that one promise at each message, which keeps the order. f0 is measured as the example writes it, as registered; a guide that says "import in the listener" without saying "once" leads to the first way, which counts against f0's ease (point 4).
  - **`check-regression` against `adaadd2`**: without the option, the 321 modules identical, the compiler's time 0.999, the compiler 1,712 bytes larger; with `PERAS_PROTO_WORKER=f2`, 289 modules larger by 471 bytes each, 136,119 in all, the 32 others, all managed, having no loader of a `.wasm`, the compiler's time 0.987.
- **2026-12-02, the measure.** At `581c43b`, [bench/worker/RESULTS.md](../../../bench/worker/RESULTS.md), 12:38 to 12:39 UTC, 21 rounds, three runs, each round a new page in Chromium. **Point 1**: every version gets the 100 answers, in order, in each of its 63 rounds: f0 as the example writes it, f1, f2 and f2 as Vite writes it. **Point 2**, the time to the 100th answer over f0's: f1 0.829 (0.770 to 0.880), f2 0.839 (0.786 to 0.882), Vite 0.843 (0.802 to 0.904), f0 against itself 1.012 (0.960 to 1.075), half-widths 0.058 to 0.129; in milliseconds 15.7, 16.1 and 16.1 where f0 takes 18.9: a static import answers sooner than f0, whose every message waits on its promise. **Point 3**: as above, f1 nothing for a build that does not ask, f2 471 bytes in each of 289 loaders. **Point 4**: the worker's lines, f0 5 with a promise started once (and the trap above), f1, f2 and Vite 2, a static import; f1 asks the user to know `--worker`, f2 nothing. **Point 5**: the main thread gets 42 with every loader.
- **What the registered criteria give: f1 and f2 are both kept**, every answer in order in every round, their time at most 0.904 of f0's, the main thread as before, and f1's default modules identical. By the rule registered, f2 if the owner accepts its growth, otherwise f1.

_To come: the owner's choice._
