# 0054: The method of the benchmarks

_French translation: [../../fr/decisions/0054-method-of-the-benchmarks.md](../../fr/decisions/0054-method-of-the-benchmarks.md)._

_Status: chosen by the owner on 2026-11-30, its seven choices written with their evidence so that they can be studied and judged later; to be built before the measures of decisions 0052 and 0053. A decision on how the project measures, not on the compiler: none of it changes a module._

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

- **What**: every ratio a decision decides on is given with a 95 % interval of its median, by resampling its rounds (a bootstrap of 10,000 draws, written in the script, no package); every protocol states, from its A/A control, the smallest effect its rounds can tell from noise. A verdict holds or is refuted only when the interval is on one side of the threshold; otherwise it is undetermined (finding M001).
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

## In what order

1. **At once, with this decision**: the README's claim corrected to what is measured (M050); findings M049 and M050 recorded.
2. **Before the measures of 0052 and 0053**: C1, C2 and C7, since those decisions would otherwise produce figures of the kind this one corrects.
3. **Then**: C4, C3, C5 and C6, in that order, each in its own commit, each under the checks of the project.

## How this decision will be judged

On 2027-01-31, or once decisions 0052 and 0053 have their verdicts, whichever comes first, the counts of the table above are made again by the commands it gives, and set beside these:

- pages of results written since, each with its JSON: 100 %;
- benchmark scripts run by the CI: 36 of 36, or every one there is;
- figures of the READMEs in the register: 100 %, none older than 30 days without an open issue;
- verdicts of 0052 and 0053 given with their intervals;
- dependencies outside the list: none, or each under a written exception;
- the five external programs measured.

A count that falls short is said so, with why, in this decision's record; a choice that costs more than it gives is reopened by a decision of its own.

## What this cannot do, said now

It makes figures traceable and their limits explicit; it does not make one machine many, nor the project's authors neutral. Intervals from 21 rounds on a shared machine stay wide: some verdicts will be undetermined that a better machine would decide. A weekly run on the CI's machines is noisy too: it detects drift of 10 % or more, not less.

## Record

_To come: each choice as it lands, with its commit._
