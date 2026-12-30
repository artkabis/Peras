# 0054: The method of the benchmarks

_French translation: [../../fr/decisions/0054-method-of-the-benchmarks.md](../../fr/decisions/0054-method-of-the-benchmarks.md)._

_Status: **open**: C1 to C3 are built, C4 to C8 are not, the grid of C8 being applied by hand. Chosen by the owner on 2026-11-30, its seven choices written with their evidence, and an eighth, C8, the owner's rule of 2026-11-30 that only a measure meeting the grid counts, so that they can be studied and judged later; to be built before the measures of decisions 0052 and 0053. A decision on how the project measures, not on the compiler: none of it changes a module._

## Why this decision exists

Decisions 0049 to 0053 showed that the project's methods are sound and that what surrounds them is not: a figure cannot always be found again, run again, or shown wrong. The owner, on 2026-11-30: a decision rests on the honesty of the measures that will quantify it later, and that was not the case. Every choice below answers a fact of the repository, counted on 2026-11-30 at `8fb8119`, so that whoever judges this decision can count again.

## What the repository showed, counted

| Fact                                                                                      | Count on 2026-11-30                                                                                                                                                           | How to count it again                           |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Benchmark scripts, `scripts/bench-*.mjs`                                                  | 36                                                                                                                                                                            | `ls scripts/bench-*.mjs`                        |
| Of them, run by the CI, even as `--check`                                                 | 26; not run: `bench-bugs`, `bench-canvas`, `bench-closures`, `bench-frame`, `bench-history`, `bench-long-run`, `bench-narrow`, `bench-next`, `bench-options`, `bench-putback` | each name searched in `.github/workflows/*.yml` |
| Pages of results, `bench/*/RESULTS.md`                                                    | 47                                                                                                                                                                            | `git ls-files 'bench/*/RESULTS.md'`             |
| Of them, naming no commit                                                                 | 15                                                                                                                                                                            | a page without a hash of 7 hexadecimal digits   |
| Of them, with an A/A control                                                              | 21                                                                                                                                                                            | a page naming `again` or `A/A`                  |
| Commits to `crates/` since 2026-11-10, while most pages are from 2026-11-10 to 2026-11-17 | 56                                                                                                                                                                            | `git log --since=2026-11-10 -- crates`          |
| Measures whose script was not kept                                                        | decisions 0049 and 0051, the floor of F229                                                                                                                                    | their records (finding M048)                    |
| Processors met by the sessions                                                            | two, Xeon at 2.10 and 2.30 GHz, 4 cores, shared virtual machines                                                                                                              | the `Machine:` lines                            |
| Engines                                                                                   | V8 in Node and Chromium; WebKit in one CI job; no Firefox                                                                                                                     | `.github/workflows/ci.yml`                      |
| Spread of one program's rounds                                                            | P2, decision 0051: ratios from 0.71 to 1.32 around a median of about 1                                                                                                        | decision 0051's tables                          |
| Dependencies against the rule "Rust only, not even in a benchmark"                        | `assemblyscript` 0.28.20 (with a nightly `binaryen`), `binaryen` 132.0.0: about 206 MB of 540 in `node_modules`                                                               | `package.json`; finding M049                    |
| A public claim wider than its measures                                                    | `README.md`: "Peras runs at the speed of Rust", from eight kernels of 2026-11-10, where the pond is 0.89 of Rust's speed, P2 0.79 and the garden 1.11                         | finding M050                                    |

## The choices

Each choice says what it is, the fact it answers, what was weighed against it, how it is enforced, and how it will be judged.

### C1. Every measure can be run again

- **What**: every script that produces a figure a decision or a page uses is committed in `scripts/`, never left in a scratchpad; every run writes, beside its page, a JSON file with the commit, the machine, the versions of Node, Chromium and Rust, the options, and every round's raw times, not only the medians.
- **Answers**: 15 pages with no commit; three measures whose script is lost (M048).
- **Weighed against**: keeping only the pages, as today, which costs nothing and lets a figure become unverifiable.
- **Enforced by**: `scripts/check-results.mjs`, in `pnpm run check`, failing on a page of results without its JSON, or a JSON without commit, machine and rounds. The 47 pages already there are listed in it as exceptions, each with its date; an exception is removed when its benchmark is run again.
- **Judged by**: the share of pages with their JSON, 100 % for every page written after this decision; the exceptions left, going down.

### C2. A verdict says what its method can detect

- **What**: every ratio a decision decides on is given with a 95 % interval of its median, by resampling its rounds (a bootstrap of 10,000 draws, written in the script, no package); every protocol states, from at least three A/A runs at its number of rounds, the smallest effect they can tell from noise, the largest of their half-widths, and takes enough rounds that it is at most half the distance from 1 to its threshold (measured below: one run is not enough). A verdict holds or is refuted only when the interval is on one side of the threshold; otherwise it is undetermined (finding M001).
- **Answers**: medians and extremes only; a threshold of 0.95 inside P2's spread; 26 pages of 47 with no A/A control.
- **Weighed against**: more rounds alone, which narrow the spread but say nothing of what remains; a test of significance, which says whether, not how much.
- **Enforced by**: a shared module, `scripts/stats.mjs`, used by every script that compares; a protocol without its smallest detectable effect is not registered.
- **Judged by**: decisions 0052 and 0053 decided with intervals; the share of new protocols stating their smallest detectable effect, 100 %.

### C3. A public figure stays true, or is corrected

- **What**: a register, `bench/CLAIMS.md` and its French twin, lists each figure the READMEs and the site state, with the results file and the commit it comes from. A job of the CI, weekly, runs again the benchmarks the register names, on the CI's machines, every version in one run, and opens an issue when a ratio moved more than 10 % from the figure stated or when a figure is older than 30 days. A claim found wrong is corrected the day it is found, as a bug is (the owner's rule of 2026-11-25).
- **Answers**: the README's claim about Rust and AssemblyScript (M050); figures of 2026-11-10 still stated after 56 commits.
- **Weighed against**: running every benchmark at each commit, which the CI's time cannot afford; trusting the authors to notice, which failed.
- **Enforced by**: `scripts/check-claims.mjs`, in `pnpm run check`, failing on a figure of the READMEs absent from the register.
- **Judged by**: every figure of the READMEs in the register; the issues the weekly job opens, and how long each stays open.

### C4. Every benchmark script runs in the CI

- **What**: the ten scripts missing from the CI gain a `--check`, small sizes, results compared, and run there; `bench-long-run` with a few chunks.
- **Answers**: 10 of 36 scripts, among them those of decisions 0047 to 0051, which can break unseen.
- **Weighed against**: running them only before a decision, as today.
- **Enforced by**: `scripts/check-readme.mjs` extended to fail on a `scripts/bench-*.mjs` that no workflow runs.
- **Judged by**: 36 of 36, and the CI's time, reported before and after.

### C5. A second processor and the other engines

- **What**: the comparisons that state a ratio are also run on a GitHub runner of macOS, ARM, with Chromium and WebKit, and in Firefox through the pinned Playwright, each run reporting ratios within its own rounds, never milliseconds across machines (finding M016).
- **Answers**: one family of processor, shared machines, V8 alone.
- **Weighed against**: a dedicated machine, which the project does not have; a single engine, which says nothing of Safari's and Firefox's users.
- **Enforced by**: the job's matrix in `ci.yml`.
- **Judged by**: whether a verdict on x86 and V8 holds on ARM and in the other engines; a verdict that does not is said so in its decision.

### C6. Programs that the project did not choose

- **What**: beside the project's scenes, problems defined elsewhere and written by many languages: n-body, spectral-norm, fannkuch-redux, binary-trees and mandelbrot, as the Computer Language Benchmarks Game states them, written in Peras, TypeScript and Rust, their sizes those of its definitions.
- **Answers**: programs all chosen by the project, which a reader cannot weigh against anything known.
- **Weighed against**: the project's scenes alone, which show what Peras is for, not how it compares.
- **Enforced by**: their benchmark script, under C1 to C4.
- **Judged by**: the five written and measured; their figures beside the scenes', whichever way they go.

### C7. Dependencies the build checks

- **What**: the rule is written as it is meant, and the build enforces it: the compiler and its runtime depend on Rust only; the JavaScript and TypeScript tools of the repository are allowed by a closed list; no competitor and no foreign toolchain, but by a written exception with the condition that ends it. The owner writes the rule's text.
- **Answers**: AssemblyScript and `binaryen` installed against the rule, unseen for 13 days (M049).
- **Weighed against**: the rule as it stands, which the repository's own tools break by its letter.
- **Enforced by**: `scripts/check-dependencies.mjs`, in `pnpm run check`, failing on a dependency of `package.json`, of the lockfile's importers, or a tool installed by a workflow, that the list does not name.
- **Judged by**: the check in place, and no dependency found later that it missed.

### C8. Only a measure that meets the grid counts

- **What**: the owner, on 2026-11-30: only the quality of the benchmarks and a scientific method at the level of peers and of the state of the art count for the project's decisions. A measure counts toward a verdict only if it meets every line G1 to G8 below; a public claim needs G9 and G10 too. A measure that misses a line is reported, with the line it misses, and its verdict is "not shown", never "holds" nor "refuted" (finding M001).

| Line | The measure…                                                                                                               | Rests on                                                                                                                                                               |
| ---- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1   | has a protocol registered before it, at a named commit, its criteria and thresholds written then                           | preregistration (Nosek, Ebersole, DeHaven and Mellor, _The Preregistration Revolution_, PNAS 115(11), 2018); finding M003                                              |
| G2   | was made by a committed script, whose inputs are committed, at a named commit, every round's raw time kept                 | C1; Collberg and Proebsting, 2016                                                                                                                                      |
| G3   | names the build of every version and passes it explicitly                                                                  | finding M029                                                                                                                                                           |
| G4   | records the machine, the engines and their versions, the compilers and their options                                       | Hoefler and Belli, 2015                                                                                                                                                |
| G5   | has an A/A control in its own rounds, and its smallest detectable effect from at least three A/A runs                      | C2; Georges, Buytaert and Eeckhout, 2007; Kalibera and Jones, 2013; finding M042                                                                                       |
| G6   | gives every ratio it decides on with its 95 % interval, and decides only when the interval is on one side of the threshold | C2; Hoefler and Belli, 2015; Efron, 1979                                                                                                                               |
| G7   | alternates the order of its versions, says how they are warmed up, and runs nothing else meanwhile                         | Mytkowicz, Diwan, Hauswirth and Sweeney, 2009; Barrett, Bolz-Tereick, Killick, Mount and Tratt, _Virtual Machine Warmup Blows Hot and Cold_, OOPSLA 2017; finding M032 |
| G8   | checks that every version gives the same result before any time is taken                                                   | the project's practice since decision 0013                                                                                                                             |
| G9   | shows every competitor's version in full, as usually written and, where one exists, as written for speed                   | Hoefler and Belli, 2015; finding M050                                                                                                                                  |
| G10  | has been run again, at least once on another processor or engine (C5), and its verdict holds there or is said not to       | the reproduction asked by artifact evaluation (ACM, _Artifact Review and Badging_); finding M048                                                                       |

- **Answers**: verdicts made on medians without intervals (decision 0051), on rounds not kept (0049, 0051), on a floor from another session (M048), and a public claim from eight kernels (M050).
- **Weighed against**: judging each measure by the authors' reading, as before, which let every flaw above through.
- **Enforced by**: `scripts/check-protocols.mjs`, in `pnpm run check`, failing on a decision whose record states a verdict without a line of the grid filled for its measure: each line a link, to the protocol's commit, the script, the JSON, the A/A runs, the interval; the grid is a table each decision's record fills.
- **Applied to the past**: every decision of the repository that states a measured verdict is graded against G1 to G8, in a table of this decision's record; a verdict whose measure misses a line is said to be "not shown" there, the decision's own record unchanged, and a claim of the READMEs resting on it is corrected (C3).
- **Judged by**: every verdict given after this decision with its grid filled; the grading of the past done, and how many verdicts it moved to "not shown".

## What each choice rests on

Three kinds of ground, said apart: what published work shows; what the repository already does; what was measured for this decision. The references below were not checked against their publishers' records in this session, whose network could not reach them: each is to be checked before it is quoted elsewhere, as [the research page](../research.md) asks, and moved there once checked.

### Published work

- **C1, measures that can be run again.** Collberg and Proebsting, _Repeatability in Computer Systems Research_, Communications of the ACM 59(3), 2016: of the papers they examined, a large share came with no code that could be built, and so with results no one could check. Vitek and Kalibera, _Repeatability, Reproducibility, and Rigor in Systems Research_, EMSOFT 2011: they argue that results of systems research are rarely repeated, and that a result which cannot be repeated should not be trusted.
- **C2, intervals.** Georges, Buytaert and Eeckhout, _Statistically Rigorous Java Performance Evaluation_, OOPSLA 2007: a mean or a best run without an interval led to conclusions that changed with the method; they give intervals instead. Kalibera and Jones, _Rigorous Benchmarking in Reasonable Time_, ISMM 2013 (already on the research page): how many repetitions an interval needs. Hoefler and Belli, _Scientific Benchmarking of Parallel Computing Systems_, SC 2015: rules for reporting, medians and non-parametric intervals among them. Efron, _Bootstrap Methods: Another Look at the Jackknife_, Annals of Statistics 7(1), 1979: the bootstrap itself.
- **C5, other processors and engines.** Mytkowicz, Diwan, Hauswirth and Sweeney, ASPLOS 2009 (already on the research page): a harmless-looking change of setup biases results, and the bias differs across machines. Jangda, Powers, Berger and Guha, _Not So Fast: Analyzing the Performance of WebAssembly vs. Native Code_, USENIX ATC 2019: WebAssembly's cost against native code differed between Chrome and Firefox.
- **C6, programs not chosen by the project.** The Computer Language Benchmarks Game publishes each problem's definition and size, and programs in many languages: a reader can set a figure against something known. Its programs are native, not WebAssembly, so only its definitions are taken, not its timings.
- **C3 and C7** rest on no paper: on findings M049 and M050 of this repository.

### What the repository already does

- **C2's 95 % and 10,000 resamples** are decision 0015's: `scripts/bench-stream.mjs` gives 95 % intervals by a hierarchical bootstrap of 10,000 resamples, seed 15. C2 extends to every comparison what one decision did.
- **C2's A/A control** is finding M042's, present in 21 of 47 pages.
- **C4's `--check`** is what 26 scripts already run in the CI.

### Measured for this decision

`scripts/aa-control.mjs`, committed before the run (finding M002), builds P2 (`plasma-f3`) and the garden twice each, the same compiler and source, and times them against themselves; raw rounds in [`bench/method/aa-21.json`](../../../bench/method/aa-21.json) and [`bench/method/aa-63.json`](../../../bench/method/aa-63.json).

| Run           | Commit    | Rounds | P2: median (range), 95 % interval, half-width     | The garden: median (range), 95 % interval, half-width |
| ------------- | --------- | -----: | ------------------------------------------------- | ----------------------------------------------------- |
| preliminary 1 | `e848b5e` |     21 | 1.004 (0.856 to 1.239), 0.967 to 1.033, **0.033** | 1.002 (0.929 to 1.062), 0.983 to 1.009, 0.013         |
| preliminary 2 | `e848b5e` |     63 | 0.997 (0.883 to 1.119), 0.987 to 1.002, 0.007     | 1.004 (0.933 to 1.064), 0.997 to 1.009, 0.006         |
| 1             | `c326c41` |     21 | 1.001 (0.864 to 1.149), 0.993 to 1.004, **0.006** | 0.995 (0.962 to 1.086), 0.982 to 1.013, 0.015         |
| 2             | `c326c41` |     63 | 1.000 (0.833 to 1.154), 0.991 to 1.010, 0.009     | 0.998 (0.953 to 1.064), 0.991 to 1.000, 0.004         |

The two preliminary runs were made by a first version of the script, kept as it was in [`bench/method/preliminary/`](../../../bench/method/preliminary/), before it was committed: the same builds, rounds and bootstrap; they are kept with that flaw, run before a commit (finding M002), and the two runs after it are the measure. Intel Xeon at 2.10 GHz, 4 cores, Node 24.22.3.

What it shows:

- **One A/A run does not measure the smallest detectable effect: its own width varies.** On P2 in 21 rounds, the half-width was 0.033 in one run and 0.006 in the next, a factor of five; in 63 rounds, 0.007 and 0.009. The garden, in 21 rounds, 0.013 and 0.015; in 63, 0.006 and 0.004. More rounds narrow the interval and, as much, steady its width.
- **So C2's rule, as measured**: a protocol's smallest detectable effect is the largest half-width of at least three A/A runs at its number of rounds, not of one; and it takes enough rounds that this is at most half the distance from 1 to its threshold. For P2 at 0.95 (a distance of 0.05), 21 rounds gave once 0.033, more than 0.025: not enough to promise a verdict; 63 rounds gave at most 0.009 twice: enough, a third run to confirm. The garden at 0.95 could stay at 21 rounds, at 0.015.
- **What it says of decision 0051**, said now and not changing its record: its rounds were not kept (C1), so their interval cannot be computed. With P2's half-width in 21 rounds between 0.006 and 0.033, c2's 0.966 had an interval that may or may not have reached 0.95: its verdict may have been undetermined rather than refuted. No option would have been kept either way, as keeping one needed its criterion to hold; but the record would have said "not shown" where it says "no".

### The parameters that are provisional

- **The weekly job's 10 % (C3)** and **its 30 days** are set before any weekly run: the CI's machines' noise is not measured yet. Its first four runs carry an A/A control; the threshold becomes the larger of 10 % and twice their half-width, and the record says which. The 30 days are about two decisions at November's pace (56 commits to `crates/` in 20 days); they are judged with the rest on 2027-01-31.

## In what order

1. **At once, with this decision**: the README's claim corrected to what is measured (M050); findings M049 and M050 recorded.
2. **Before the measures of 0052 and 0053**: C1, C2, C7 and C8's check, and C8's grading of the past, since those decisions would otherwise produce figures of the kind this one corrects.
3. **Then**: C4, C3, C5 and C6, in that order, each in its own commit, each under the checks of the project.

## How this decision will be judged

On 2027-01-31, or once decisions 0052 and 0053 have their verdicts, whichever comes first, the counts of the table above are made again by the commands it gives, and set beside these:

- pages of results written since, each with its JSON: 100 %;
- benchmark scripts run by the CI: 36 of 36, or every one there is;
- figures of the READMEs in the register: 100 %, none older than 30 days without an open issue;
- verdicts of 0052 and 0053 given with their intervals;
- dependencies outside the list: none, or each under a written exception;
- the five external programs measured;
- every verdict given since with its grid G1 to G10 filled, and the past decisions graded.

A count that falls short is said so, with why, in this decision's record; a choice that costs more than it gives is reopened by a decision of its own.

## What this cannot do, said now

It makes figures traceable and their limits explicit; it does not make one machine many, nor the project's authors neutral. Intervals from 21 rounds on a shared machine stay wide: some verdicts will be undetermined that a better machine would decide. A weekly run on the CI's machines is noisy too: it detects drift of 10 % or more, not less.

## Record

- **2026-11-30, the evidence**: the section "What each choice rests on" added, its A/A runs made by `scripts/aa-control.mjs` at `c326c41`; C2's rule made precise by them.
- **2026-12-29, C3's first run, registered before it** (finding M110, idea I123, asked by the owner the same day).
  - **What is measured again**: the ten results the READMEs, the page "Why Peras" and the observatory's map quote for what Peras gives today, by their own scripts, programs and numbers of rounds: `candle`, `bench-browser --contenders`, `bench-stream`, `demo`, `bench-data`, `bench-frame-par`, `bench-frame`, `bench-next`, `bench-garden`, `bench-web-bugs`. One after the other, in a clean copy of the commit that holds this text, with its perasc, nothing else on the processor. What a decision measured to choose between options (`bench/arena`, `bench/putback`) is its record, not a claim on Peras today, and keeps its date.
  - **C1 for these ten**: each now writes beside its page a JSON with the commit, the machine, Node, the browser, the date and every round (`scripts/run-record.mjs`).
  - **Before and after, two questions kept apart.** What the pages say: the results replaced are kept in `2026-11/` beside the new, and a figure is shown with the one it replaces and both dates. Between the two runs the compiler changed, and so did Chromium, Node and perhaps the processor: their difference is never said to be the compiler's. What the compiler gained: `scripts/bench-history.mjs`, the same programs as written today, compiled by versions of perasc from the first to today's, in the same rounds of one page; its versions, programs and rounds are registered with the script, before its run.
  - **What will be said**: every figure, better or worse, in the place where the old one stood. A ratio that moved by less than 10 %, C3's threshold, is said not to have moved. A sentence of the READMEs that no longer holds is rewritten the same day.
  - **Known before**: `bench-next`, run on 16 December; for the others nothing was looked at, only their `--check`.
- **2026-12-29, after the first pass at `3625fd2` and before the second: two departures.**
  - **Three passes, not one.** C2 says one run is not enough, and the first pass shows it: in `bench-browser` the Rust rival, the same source, takes 2.4 times its time of November on `grayscale`. The ten measures are run three times, at three moments, each pass kept in `2026-12/run-1` to `run-3`; the page at the top is the last pass, and a figure of the READMEs is the median of the three, with their range where it passes 10 %.
  - **A slower figure is asked of the compiler before it is said.** The garden's frame takes 1,003 ms where it took 769 in November, TypeScript's and Rust's the same as then. In one page of today's Chromium the module of November's compiler and today's take the same time, 1,070 and 1,070 ms (0.997): the compiler did not make it slower ([finding F435](../findings.md)).
- **2026-12-29, `bench-history`, registered before its run**: twelve versions of perasc, from the first that emitted WebAssembly (4 November) to today's, about one a week; the ten modules behind the pages above, 17 programs, as written today; 3 runs of 21 rounds after 2, in Chromium, a new page for each program and run, the order drawn at each round, today's module loaded twice for the A/A. The reference is `7bfd693`, 12 November, whose compiler gave the README's figures. A gain or a loss is said the compiler's when its 95 % interval leaves 1 out and its distance from 1 passes the A/A's; it is said not shown otherwise. A program that an older version refuses, or whose result is not TypeScript's, counts from the first version that runs it.
- **2026-12-29, the results: three passes** at `3625fd2` and `a62559f`, the same perasc and the same measures; November's pages in `2026-11/`, the first two passes in `2026-12/`, beside each page. The speed of Peras over its rival's, medians of the passes:

| Speed over the rival's                                  | November | 29 December |   The passes |
| ------------------------------------------------------- | -------: | ----------: | -----------: |
| the garden's zoom, usual TypeScript's time over Peras's |     8.51 |        6.70 | 5.99 to 6.90 |
| the garden's zoom, tuned TypeScript's                   |     1.06 |        0.84 | 0.83 to 0.88 |
| hashing, the fastest JavaScript's                       |     5.41 |        5.45 | 5.41 to 5.52 |
| an image in grey, the fastest JavaScript's              |     3.88 |        1.47 | 1.43 to 2.04 |
| short calls, JavaScript's                               |     0.67 |        0.72 | 0.72 to 0.73 |
| a stream of CSV, usual TypeScript's                     |     4.04 |        4.03 | 4.00 to 4.18 |
| a stream of CSV, tuned TypeScript's                     |     2.27 |        2.27 | 2.21 to 2.36 |
| 1,500,000 particles, usual TypeScript's                 |     5.99 |        5.60 | 5.41 to 7.11 |
| a dashboard, plain TypeScript's                         |     2.52 |        2.64 | 2.62 to 2.76 |
| a full frame on four cores, usual TypeScript's          |     1.53 |        1.35 | 1.29 to 1.83 |
| a full frame on four cores, Web Workers'                |     0.86 |        1.03 | 0.94 to 1.11 |
| a route finder, usual TypeScript's                      |     1.53 |        1.56 | 1.49 to 1.57 |
| a list of notes, usual TypeScript's                     |     0.17 |        0.95 | 0.94 to 0.99 |
| a ledger, usual TypeScript's                            |     0.63 |        0.65 | 0.63 to 0.69 |
| a scene of particles, usual TypeScript's                |     0.47 |        0.67 | 0.66 to 0.69 |
| a full frame, usual TypeScript's                        |     0.56 |        0.57 | 0.57 to 0.65 |
| the garden's frame, TypeScript's                        |     1.19 |        0.93 | 0.89 to 1.06 |
| the garden's frame, Rust's                              |     1.11 |        0.84 | 0.83 to 0.85 |

Of these 18 figures 3 are better by more than 10 %, 6 worse, 9 have not moved. The passes show what one run hides: the frame on four cores takes 0.55 to 0.78 of TypeScript's time, as the shared machine lends its cores.

- **2026-12-29, what the compiler gained**, `bench-history` at `35bd44d`, 12 versions, 17 programs, 3 runs of 21 rounds, its A/A within 2 %, but for the notes, a managed module whose garbage the engine collects when it likes (41 %): since 12 November, or the first version that runs them, a list of notes 0.30 (0.27 to 0.31), a scene of particles 0.78 (0.78 to 0.79), a dashboard 0.95 (0.94 to 0.97); the others stand within 3 % of where they were (the Mandelbrot set's 0.99 passes the rule in this run, and did not in the first, at `a62559f`, which gives the same three otherwise). So most of what the table above says better or worse is the browser's and the machine's. Of the ten modules, 6 did not compile on 12 November. An owned module weighs 5 to 18 % more ([finding F436](../findings.md)). [Every version](../../../bench/history/RESULTS.md).
- **2026-12-29, C1 and C3 as built, and C4 left.** `scripts/check-claims.mjs`, in `pnpm run check`, reads the pages of results that the READMEs, "Why Peras" and the garden's page link: each has the record of its run beside it, or is a decision's record, listed with its day. The pages are the register, so `bench/CLAIMS.md` is not written. A weekly job (`claims.yml`) fails when one is over 30 days old, and GitHub tells the owner, in place of an issue; it does not run the measures itself, since a runner's noise would tell a move where there is none. C4 is still open: `bench-history` is in the CI, 38 scripts of 73 are in no job of it.

_To come: each choice as it lands, with its commit._
