# 0061: An open VS Code extension for Peras

_French translation: [../../fr/decisions/0061-an-open-editor-extension.md](../../fr/decisions/0061-an-open-editor-extension.md)._

_Status: protocol registered on 2026-12-02; prototypes A, B and C built on 2026-12-11 (`packages/vscode-peras`, `crates/perasc-lsp`, `scripts/bench-vscode.mjs`), not yet measured. Ordered by [decision 0060](0060-a-permissive-licence.md), point 4._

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
