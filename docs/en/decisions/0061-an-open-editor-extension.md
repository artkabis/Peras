# 0061: An open VS Code extension for Peras

_French translation: [../../fr/decisions/0061-an-open-editor-extension.md](../../fr/decisions/0061-an-open-editor-extension.md)._

_Status: protocol registered on 2026-12-02; prototypes A, B and C built and measured on 2026-12-11; **A landed on 2026-12-11**, B removed ([the verdict](#the-verdict-2026-12-11)). Ordered by [decision 0060](0060-a-permissive-licence.md), point 4._

## What is asked

The owner, 2026-12-02: highlighting, errors and writing help (`perasc explain`), help to optimize (module size, E0900 not compiled, loops vectorized or parallel, `checkLeaks`), the project's commands (build, fmt, tests through `vitest-peras`, `create-peras`). In this repository, under its licence, nothing moved from `peras-tools`.

## The baseline (M053)

What a user has without it: VS Code with `.peras` as plain text, and a terminal running `perasc check`, `perasc build`, `perasc fmt`, `perasc explain`. Every criterion compares with that, in the unit the user meets (milliseconds to see an error, keystrokes, bytes installed).

## Options, each built where it can be

- **A. The extension asks [`perasc serve`](../reference/serve.md) itself** (the owner's choice): TypeScript on VS Code's API, a child process, one JSON line a request, no package at run time.
- **B. A language server in Rust, a binary of its own beside `perasc`** (P3b below): the extension a thin client. Any editor (Neovim, Helix, Zed) would get it too. Built as a prototype so that A is compared with it, not chosen by reasoning.
- **C. No extension, a grammar alone**: the floor of bytes and of CPU, to show what the rest costs.

## Criteria, registered before any measure

1. **Speed**: from a keystroke to the error drawn, A and B against the baseline's `perasc check`, A/B alternated in one process, 21 rounds, A/A beside them, on the three largest `.peras` files.
2. **CPU load**: core time of the extension host and of `perasc` while typing a scripted minute and at rest; at rest, at most the noise of the A/A.
3. **Memory and bytes**: the extension host's and `perasc`'s resident memory with six files open; the size of the `.vsix`. At most 1.10 times or 64 KiB more than the smaller option (M037).
4. **Ease**: the same tasks done with each option and with the baseline (see an error, read its fix, find why a loop is not vectorized, run the tests): keystrokes, notions, errors met.
5. **Highlighting is right**: on every `.peras` and `.apeiron` of the repository, the class the grammar gives each token equals the class `perasc`'s lexer gives it (keyword, type, number, string, comment, operator); every mismatch listed, zero required.
6. **The answers are right**: `bench/query`'s fifty answers through the extension, all fifty.

## Friction with the compiler: hard bounds, then the best parry measured

The owner, 2026-12-02: the least friction with the compiler, nothing made heavier in the language; the parry retained is the best one measured. Three bounds hold for every option, checked before any other criterion; an option that misses one is out, whatever it brings:

- **B1, modules identical**: every module of the benchmarks and examples, byte for byte, with the option and without (`check-regression`).
- **B2, the compiler no slower**: median ratio of `perasc build` inside the A/A's noise, measured in the same rounds (M042).
- **B3, nothing paid by who does not ask**: `perasc`'s binary grows by at most what the option's own measure records, and by nothing for options that need no change of it; `perasc serve`'s answers to today's queries no slower. Any growth accepted is an open finding (F231's rule).

Among the options that hold B1 to B3, the one that changes the compiler least is retained, unless it fails what the owner asked (the criteria above); ties go to the smaller.

### Parries, per point, each built or its floor measured (M041)

**Testing the highlighting**

- P1a: a script of this repository, no dependency, the grammar (the site's, `website/src/peras.tmLanguage.json`, as its start) written in the regular expressions common to Oniguruma and JavaScript, compared with `perasc`'s lexer. Changes nothing in the compiler.
- P1b: the grammar checked in a VS Code downloaded by the CI. No dependency in the repository; a heavier and network-bound job (F107).
- P1c: the same grammar read by `shiki`, already a development dependency of the site, with its engine written in JavaScript (`shiki/engine/javascript`), which needs no Oniguruma.
- Corrected on 2026-12-07 ([finding M057](../findings.md)): this point said that VS Code's TextMate engine would not be built, for needing Oniguruma, C compiled to WebAssembly. The site has highlighted every page since 2026-11-06 with `shiki`, which loads Oniguruma by default, and with a grammar of Peras, `website/src/peras.tmLanguage.json`, which P1a and P1c start from. Whether that default stands under the rule of no other language than Rust is the owner's.

**Saying why a loop is not vectorized** (read: `simd.rs`'s `plan` refuses by `return None` at about a dozen places, with no reason kept, and runs in code generation, which `perasc serve` does not run)

- P2a, the floor, no change of the compiler: the extension builds on save and reads in the module which exported functions use 128-bit instructions; says whether, never why.
- P2b: `plan` gives its reason (a small enumeration in place of `None`), read only on a request (`perasc build --explain` or a query on save, never at each keystroke); its texts in the messages' files, declared not stable, as an error's text is.
- The reasons are not a contract: the extension shows them as given; an optimizer that changes them breaks no test of the extension but its own.

**Speaking LSP**

- P3a: the extension speaks to `perasc serve` (option A): `perasc` unchanged.
- P3b: a separate binary of the workspace (`perasc-lsp`), `perasc` unchanged; removed from the repository if not retained, its figures kept here.

## Left to the owner

- Distribution (Marketplace, Open VSX): nothing is published without the owner.

## Measure noise and bounds (M042, M054, M055)

A/A in every series; each bound tried twice on the same code before registering; every call bounded in time, the run says where it is.

## The measure, 2026-12-11

Run once at commit `af9f5dd` by `node scripts/bench-vscode.mjs`, in VS Code 1.150.0 under `xvfb-run`, on an Intel Xeon at 2.10 GHz, 4 cores; 21 rounds, the options alternated in one VS Code, a round of warm-up not recorded. Figures and raw rounds: [bench/vscode/RESULTS.md](../../../bench/vscode/RESULTS.md).

| Criterion                                                    | A, `perasc serve`                       | B, `perasc-lsp`                                               | C, grammar alone        |
| ------------------------------------------------------------ | --------------------------------------- | ------------------------------------------------------------- | ----------------------- |
| 6. bench/query's fifty answers through VS Code's commands    | 50 of 50                                | 50 of 50                                                      | none                    |
| 5. grammar against lexer, 127,603 tokens and comments        | 0 mismatches                            | 0                                                             | 0                       |
| 1. a keystroke to the error drawn, median of the three files | 47.4 to 48.2 ms                         | 50.3 to 60.6 ms                                               | no error drawn          |
| 1. B/A, 95 % interval; A/A beside it                         |                                         | 1.118 (0.321–1.294), 1.123 (1.028–1.290), 1.045 (0.908–1.086) | A/A 0.995, 0.973, 1.013 |
| 2. a minute typed, core time host + backend                  | 2,040 + 2,400 ms; A again 1,340 + 2,250 | 1,510 + 2,590 ms                                              | 700 + 0 ms              |
| 2. ten seconds at rest                                       | 20 + 0 ms; A again 10 + 0               | 20 + 0 ms                                                     | 20 + 0 ms               |
| 3. memory, six files open, host + backend                    | 221.6 + 6.3 MiB                         | 223.3 + 8.8 MiB                                               | 224.5 + 0 MiB           |
| 3. bytes                                                     | `.vsix` 45,448 bytes                    | the same, and a binary of 615,304                             | `.vsix` 31,196 bytes    |

- **1.** B is slower than A on the second file (its interval above 1), no faster on the others; A/A within 0.97–1.01. Against the baseline, `perasc check` alone takes 13 to 15 ms, 3.1 to 3.8 times less than A's keystroke to the error drawn; the user of the baseline still switches to a terminal and types the command, 25 keys, where A asks nothing. The extension's delay after a keystroke, 100 ms as shipped, was set to 0 for the measure, so that the backends are timed and not the delay: a departure from the protocol, said here.
- **2.** At rest, every option is within the A/A's noise, the backend at 0 ms. While typing, A's host took 2,040 ms then 1,340 ms the second time: a difference between A and B smaller than that is not shown.
- **3.** B holds 2.5 MiB more in its backend and ships a binary of 601 KiB; A's `.vsix` is 14 KiB more than C's, within the bound of 64 KiB.
- **4. Ease**, counted by hand on the four tasks: see an error, A 0 keys, the baseline 25 (`perasc check <file>` and Enter in a terminal); read its fix, A one click on the light bulb, the baseline 20 (`perasc explain E0210`); whether a loop is vectorized, A one save, the baseline none (the module read by hand); run the tests, A the command palette, about 14 keys, the baseline 20. B the same as A; C the baseline's.
- **5.** The site's grammar had 1,233 mismatches with the lexer at first: `of`, `None` and `Some` taken as words where the lexer reads names, templates, single quotes, octal numbers, a string not closed on its line; corrected, 0, read the same by P1a, P1b and P1c.

### The parries

- **P1a is retained**: the script's own reading of the grammar, no dependency, 0.3 s on every file, the same mismatches as VS Code's engine before and after the correction. P1b, VS Code's engine, took 157 s and VS Code downloaded; P1c, shiki's JavaScript engine, 0.3 s but a dependency: both removed from the script, their figures kept here.
- **P2a is retained**: on save, the extension builds the file and reads in the module which exported functions use 128-bit instructions. **P2b was not built**: a change of `simd.rs` and of `perasc build`, which the owner's request of 2026-12-11 to close phase 7 quickly put aside; a departure from the protocol, kept as idea I033 for a decision of its own.
- **P3a is retained** with A; P3b, `crates/perasc-lsp`, is removed, in git at `af9f5dd`.

## The verdict, 2026-12-11

**A lands**: the extension asks `perasc serve` itself, `packages/vscode-peras`. It meets criteria 5 and 6 entirely, holds every bound with `perasc` unchanged, and B, measured beside it, is no faster, holds more memory and ships a binary more; the owner had chosen A on 2026-12-02, and the rule retains the option that changes the compiler least. B is removed. C stays what it measures: the floor, highlighting alone.

At landing, renaming within a file was added, from `perasc serve`'s `references`, which the roadmap's phase 7 lists; it is checked by the script (`sum` in `stats.peras`, each place its references give). Across files and for a field, not yet (F313).

`check-regression` against 3f0e012, the commit before the landing: 396 modules compared, none larger, none smaller, none changed; compile time 1.008 (0.946 to 1.047); compiler 5,215,848 → 5,215,520 bytes (−328).

The measure is one run on one machine: it meets lines G1 to G7 of decision 0054, not G8's check by a second run, and no public claim rests on it.
