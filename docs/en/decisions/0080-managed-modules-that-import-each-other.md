# 0080: Managed modules that import each other

_French translation: [../../fr/decisions/0080-managed-modules-that-import-each-other.md](../../fr/decisions/0080-managed-modules-that-import-each-other.md)._

_Status: **m1 landed on 2026-12-22**, by the owner's word ("Oui, atterris m1"), after meeting K1 to K5; m3 and m2 not built (their floor saves nothing). Protocol registered on 2026-12-21, before any floor, prototype or measure, as the rule of the project asks; the compiler's budget estimated the same day by a skeleton of m1, built and set aside (+11,264 bytes for functions alone). It answers idea I061, reached when the owner asked whether Apeiron had fallen behind ("Apeiron a til pris beaucoup de retard?"), and ordered by the owner on 2026-12-21 ("Oui"). Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

What Peras does today, read before writing this (findings M019, M064):

- **An owned module imports others** (decision 0022): `import { f, Point } from "./geometry.peras"`; the files are checked one by one against what the others export, then compiled together into one WebAssembly module; a type's methods come with it (decision 0059).
- **A managed module imports owned modules only.** `import { twice } from "./lib.apeiron"` in a `.apeiron` file is E0244, "not an owned module that compiles", then E0200 for each name. A managed application is therefore one file: every program of `bench/` and `examples/` written as `.apeiron` is.
- **What a managed module compiles to** (`crates/perasc-codegen-js`): one ES module; an exported function is `export function f`; a structure is a plain object and its methods functions named `Type$method`, not exported; an enumeration `{ kind, values }`; the runtime helpers it uses (`$bounds`, `$vmin`, the `Rc` box of decision 0033…) written at its top, only those it uses. An import of `./x.peras` is kept as an ES `import`, of `./x.js` (the loader `perasc build` writes) or of `./x.peras` for Vite.
- **Two analyses work on one module at a time**: decision 0077's, which decides whether a structure a function changes in place is shared or copied (`share.rs`), and decision 0033's holders of an `Rc`. Their record says they must cover importers the day managed modules import each other.
- **The Vite plugin** compiles each `.apeiron` file to one ES module with `perasc build --imports source`, and watches the `.peras` files it imports.

## What a user has without it (finding M053)

One `.apeiron` file for the whole application: the baseline, **a0**. A user who wants files splits the program into TypeScript around it, giving up Peras's checks at each seam; that is not measured here, only named.

## The options

- **m1, one ES module per file**: each `.apeiron` compiles to its own `.js`, an `import` of `./x.apeiron` becoming an ES `import` of `./x.js` (or `./x.apeiron` for Vite, which loads it through the plugin); exported functions, structures and enumerations cross, a structure's methods exported as `Type$method` with it; `perasc build` writes each imported file at its relative path. Each module keeps its own runtime helpers.
- **m3, m1 with the runtime shared**: as m1, the helpers written once in a module of their own (`peras-managed.js`) that each file imports.
- **m2, one module for the graph**: as owned modules, the files compiled together into one `.js`, names made unique; one copy of the helpers.
- **Not built, said now**: a managed module importing a managed one through an `extern` block, already possible for any JavaScript, without types crossing nor checks across the seam: it is a0's TypeScript seam by another name.

The programs written for each option are the same: what differs is what the compiler writes, never what a program says.

## The estimate, before any prototype (finding M069, M078)

A skeleton of m1 was built on 2026-12-21, at `20f1bc8`, and set aside: the driver resolving `./x.apeiron` from a managed module and reading its exports (a cycle stops), the checker taking a managed function's types as they are, the backend naming `./x.js`, `perasc build` writing each imported file. Two files, a function imported, run in Node. **It adds 11,264 bytes** to `perasc` (5,315,440 → 5,326,704), functions only.

**Budgets, registered now**, each checked at every commit of its prototype by `scripts/check-compiler-size.mjs` and the session hook `size.mjs`:

- **m1: 24 KiB** over `20f1bc8`: the skeleton, the structures and enumerations with their methods, and the summary across files of decisions 0077 and 0033's analyses.
- **m3: 4 KiB** over m1: the helpers written apart and imported.
- **m2: 40 KiB** over `20f1bc8`, if its floor lets it be built: the files lowered into one module, every name made unique.

A prototype over its budget stops and is measured piece by piece (finding M013) before it goes on; its excess is said here.

## The floors first (finding M041)

m3 and m2 differ from m1 only by the helpers written once, after a bundler. Their floor is m1's application, built by `vite build`, with each runtime helper written more than once removed by hand from the bundle, the rest untouched: the bytes m3 or m2 could save at best. **If that floor saves less than 1 % of the gzipped bundle and less than 300 bytes on every program, neither m3 nor m2 is built**, and the floor is their measure. m2 is built only if its floor passes and m3's prototype fails a criterion m2 could meet.

## The programs

Each is written twice: as one file (a0), as today, and split into files as a developer would, the same code moved, nothing rewritten:

- **P1, notes** (`bench/share/notes2.apeiron`, decision 0077's A1): split into `note.apeiron` (the structure, `load`, `save`), `notes.apeiron` (`search`, `tagCounts`, `add`, which changes the array in place) and `app.apeiron` (`run`, `mount`). **W1**: `run(n)` at decision 0077's size.
- **P2, orders** (`bench/case-study/orders.apeiron`): split into `orders.apeiron` (the structures, `summarize`, `visible`) and `view.apeiron` (`mount`). **W2**: `summarize` and `visible` over decision 0011's orders, in a loop.
- **P3, the seams**: decision 0077's probe (`bench/share/probe.apeiron`) split so that each case crosses a file: a structure changed in place by an imported function, the same value passed twice, an `Rc` held across a call, an imported function's result stored and changed. Correctness only.

## What is measured, registered now

- **Correctness**: each split program gives a0's result, built by `perasc build` and run in Node, and built by `vite build` and run in Chromium; P3 case by case, its results compared with a0's.
- **Speed**: the split program against a0, both built for production, in one process, alternated, 21 rounds after 2 of warm-up (finding M017), three runs, in Node 24 (`perasc build`'s files, ES modules unbundled) and in Chromium (`vite build`'s bundle); the A/A of a0 against itself in the same rounds (finding M042), each instance placed alike (finding M061).
- **CPU load**: as decision 0012 measures it, in the same rounds.
- **Memory**: V8's heap used after each workload in Node (`process.memoryUsage().heapUsed` after a collection), split against a0, in the same rounds.
- **Bytes shipped**: `vite build`'s bundle, raw and gzipped, split against a0; `perasc build`'s files summed.
- **The compiler**: its size at each prototype commit against its budget; `node scripts/check-regression.mjs 20f1bc8`, its compile time.
- **Ease**: lines and notions to learn for the split program, the errors met while splitting each program, said with their message.

## The criteria, registered now

- **K1, the same results**: every split program gives a0's result in both ways it is built; every P3 case too. A difference fails the option.
- **K2, no slower**: the split program at most 1.02 of a0's time, widened by the A/A's margin, on W1 and W2, in Node and Chromium.
- **K3, no heavier**: the bundle at most 1 % or 300 bytes larger than a0's, gzipped, whichever is larger, on P1 and P2; the heap after W1 and W2 at most 1.10 of a0's or 64 KiB more (finding M037).
- **K4, the compiler**: within the option's budget; its compile time at most 1.05 of `20f1bc8`'s (median ratio); every existing module identical (`check-regression`), a program that imports nothing unchanged.
- **K5, ease**: splitting a program asks no rewrite of its code, only `export` and `import` lines; an error met names the file and what to write.
- **Choice**: among the options that meet K1 to K5, the fewest bytes shipped; then the smallest compiler.

## What this cannot show, said now

- The programs are small (100 to 135 lines): a large application's bundle, where the helpers' copies weigh relatively less, is not measured.
- A cycle of imports is refused by every option, as in owned modules; whether an application needs one is not asked.
- Vite's development server, unbundled modules loaded one by one, is checked for correctness only, not timed.

## Record

### The prototype (2026-12-21 and 22)

- **m1, built** at `98b87ad`, `ac860bb` and `c4e01a1`: the driver resolves `./x.apeiron` from a managed module and checks it for its exports, a cycle refused; the checker lets what only managed modules hold cross (`Promise`, `Rc`, callbacks, the browser's types) and takes in the methods of the types the other module declares `export`, which that module exports as `Type$method`; `perasc build` writes each file at its path; the Vite plugin watches the `.apeiron` files a module imports. E0244 says "not a managed module that checks" for a `.apeiron` file with errors, where it said "not an owned module".
- **The seam** (finding F365): decision 0077's analysis covers one module. The module that imports copies, at each call of the other's functions, the arguments and the result of a type it changes. P3's test, three files against the same program in one (`crates/perasc-driver/tests/fixtures/seams`), gives `4 4 4 4` without these copies and a0's `1 2 3 4 1 11 1 9 1 2` with them, an exported structure (`S`) and one that crosses without being exported (`T`) alike; broken on purpose, it fails.
- **A rule tried and taken back**, the same day: every structure crossing between managed modules counted as changed in each module it crosses. It put the compiler at +27,904 bytes, over m1's budget, and copied where a0 copies nothing (P2's `Order`, never changed, copied after `filter`, 1.08 to 1.21 of a0 in one round of `--check`). Its code is in git, not in the compiler.
- **Over budget once, measured piece by piece** (finding M013, `scripts/compiler-symbols.mjs`): a stable sort of `String`s cost 5,608 bytes, the imported methods now ordered by their ids; a `HashSet<FnId>` 1,400, now a `Vec`.

### The measures (2026-12-22, at `c4e01a1`)

`node scripts/bench-imports.mjs`: three runs of 21 rounds, the order alternated, two of warm-up; Intel Xeon at 2.30 GHz, 4 cores, Node 24 and Chromium; built by `perasc build --allocator tlsf` (Node, ES modules as they are) and `vite build` (Chromium). Results in [bench/imports/RESULTS.md](../../../bench/imports/RESULTS.md), the raw rounds beside them. The fix of the next paragraph changes only the methods a module exports; P1 and P2 declare none, their modules are the same.

- **Floor of m3 and m2**: no runtime helper is written in more than one file of P1's or P2's m1, each file carrying only those it uses: 0 bytes to save. **Neither is built**, as registered.
- **K1**: every split program gives a0's result in Node and in Chromium; P3 too.
- **K2**, m1 against a0, median [95 %] of each run:

| Workload           | Node                                                             | bound | Chromium                                                         | bound | Verdict |
| ------------------ | ---------------------------------------------------------------- | ----- | ---------------------------------------------------------------- | ----- | ------- |
| W1, P1, the notes  | 1.026 [1.015, 1.045]; 1.006 [0.997, 1.033]; 1.017 [1.012, 1.037] | 1.092 | 1.029 [1.002, 1.083]; 1.012 [0.980, 1.052]; 1.009 [0.992, 1.057] | 1.232 | passes  |
| W2, P2, the orders | 1.006 [0.994, 1.012]; 1.004 [1.000, 1.007]; 1.007 [1.002, 1.010] | 1.036 | 1.002 [0.994, 1.010]; 1.000 [0.990, 1.008]; 1.004 [0.992, 1.012] | 1.039 | passes  |

- **K3**: the bundle, gzipped, P1 4,613 against 4,523 bytes (+90, the bound 300), P2 1,779 against 1,788 (−9): passes. The heap retained by a result moves by tens of kilobytes either way between two copies of a0 (W1's A/A: −32,584 and +1,928 bytes), its results being strings: within the 64 KiB arm, it shows no difference, and could not show a small one.
- **CPU load**: 1.02 against 1.03 on W1, 1.002 alike on W2.
- **K4**: `node scripts/check-regression.mjs 20f1bc8`: 464 modules compared, every one identical, the three that build now only being P1's and P2's split files; the compile time 0.973 (0.875 to 1.138); the compiler 21,760 bytes larger (5,315,440 → 5,337,200), within m1's budget of 24 KiB. A first run found `bench/share/probe.apeiron` 14 bytes larger: the methods of a type not declared `export` were exported; only those of exported types are now.
- **K5**: splitting asked no rewrite, only `import` lines and `export` on the structures that cross: P1 from 119 lines to 122 in three files (three `import`, one `export struct`), P2 from 90 to 91 in two (one `import`, two `export struct`); no error met in P1 and P2; in P3, the one met (a function without its return type in the file imported) now names the file that does not check.

### Verdict

**m1 meets K1 to K5**; m3 and m2 are not built, their floor saving nothing. m1 is the option, its landing the owner's to say.

### Landed (2026-12-22)

The owner's word: "Oui, atterris m1". Nothing to remove from the compiler: m3 and m2 were never built, the rule tried on the edges never committed. Pages updated: the guide's managed modules (a section, its two blocks compiled by the docs test, which now gives a managed `./notes.apeiron` to import), E0244, the status, the CLI reference, the roadmap's phase 5, `agents/today.md`, the changelog. The compiler's 21,760 bytes are the feature's price, accepted with it: finding F365 keeps what to measure to come back to them.
