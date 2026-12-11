# 0072: A playground, the compiler running in the page

_French translation: [../../fr/decisions/0072-playground.md](../../fr/decisions/0072-playground.md)._

_Status: landed on 2026-12-11, w2 chosen by the owner: `perasc` for WASI runs in the page [Try Peras](../try.md). Protocol registered the same day, before any prototype and any measure, as the rule of the project asks. It is the item "a playground in this documentation" of phase 7 of the [roadmap](../reference/roadmap.md), started by the owner on 2026-12-11 ("Finissons la phase 7"). Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## What is asked

The roadmap: "a playground in this documentation: the compiler itself compiled to WebAssembly, running in the page". A reader writes Peras in a page of the site, sees its diagnostics as `perasc` gives them, and runs what it exports, with nothing installed.

## What Peras has today, read before writing this (findings M019, M020)

- **The compiler is Rust alone**: `perasc-driver` and every crate it uses build for `wasm32-unknown-unknown` unchanged (tried on 2026-12-11: `cargo build --target wasm32-unknown-unknown -p perasc-driver`, no error). The driver reads files (`std::fs`) and can call `cargo` (`std::process::Command`) for the Rust backend; the WebAssembly backend needs neither, its runtime written into the compiler at its build (`perasc-runtime/build.rs`).
- **The command line builds for WASI too**: `cargo build --target wasm32-wasip1 -p perasc` gives a module of 3,735,900 bytes (tried on 2026-12-11, raw, not gzipped, one build).
- **`/playground/` is the garden** (decision 0013), a demo built by the compiler, not a place to write Peras; it keeps its address. The new page is a page of the documentation, `docs/*/try.md`, "Try Peras".
- **The site already ships large chunks**: its largest script is 1,498,941 bytes raw (`elk`, a layout of mermaid's diagrams), loaded where a diagram is drawn.

## What a reader has without it (finding M053)

Clone the repository, install Rust, `cargo build --release -p perasc` (minutes), then `perasc build` in a terminal. The unit a reader meets: the time from opening the page to a first result, and the time from a keystroke to the diagnostics shown.

## The options

- **w1, a crate of its own with a small ABI**: `crates/perasc-web`, a `cdylib` for `wasm32-unknown-unknown` over `perasc-driver`'s functions on a text, its functions exported by hand (`alloc`, `compile`, the result read from the module's memory: the diagnostics as `perasc --json` gives them, the module's bytes, its loader); no `wasm-bindgen`, no dependency. The page's script, plain TypeScript of the site, calls it in a worker.
- **w2, the command line as it is, on WASI**: `perasc` built for `wasm32-wasip1`, run in a worker by a WASI layer written by hand in the site's script (its arguments, an in-memory file system for the source and `--out`, standard output and error). `perasc` is unchanged.
- **Not built, said now**: a server that compiles (the site is static, on GitHub Pages); `wasm-bindgen` or a WASI library from npm (a dependency and a tool; w1's ABI and w2's layer are small enough to write); the Rust backend in the page (it calls `cargo`).

Both give the same page: an editor (a `textarea`, the site's highlighting under it), the diagnostics under it as `perasc` renders them, a button that runs every exported function without parameters and shows what each returns, the module's size; a few examples to start from. Owned modules only; a managed module is said to be next.

## Hard bounds, before any other criterion

- **B1, modules identical**: every module of the benchmarks and examples built by `perasc` the same, byte for byte, with the option and without (`check-regression`); w1 adds a crate and must change none.
- **B2, the compiler no slower**: `check-regression`'s median ratio at most 1.05.
- **B3, the site no heavier where the playground is not**: every other page loads what it loaded; the compiler's module is fetched by the playground's page alone.

## What is measured, registered now

A committed script, `scripts/bench-playground.mjs`, at a named commit, in Chromium, writing `bench/playground/RESULTS.md` and its raw rounds:

1. **Correctness, before any time**: for every `peras build` example of the guide's pages (those `cargo test -p perasc-ir --test docs` compiles) and every `.peras` of `examples/`, the module the page's compiler gives equals the bytes `perasc build` gives natively, and its diagnostics equal `perasc check --json`'s; for every `peras error` example, the same code reported. A function run in the page returns what the native module returns.
2. **Speed**: in Chromium, in one page, w1 and w2 alternating round by round, 21 rounds, two compiles of warm-up each, an A/A beside them (w1 twice): the time from a source given to the diagnostics and the module returned, on three sources, the guide's first example, `examples/fib/src/fib.peras` and the largest `.peras` of `examples/`; and the time from the page opened to the first result, cold cache, once per round.
3. **CPU load**: the worker's busy time over the compile.
4. **Memory and bytes**: the compiler's module raw and gzipped; the page's memory after 100 compiles of the largest source against after 1 (no growth beyond one page of 64 KiB, nothing kept between compiles).
5. **Ease**: the lines of each option's glue (Rust and TypeScript), the notions it needs (an ABI, WASI's calls), and what each changes in `perasc`.

## The criteria, registered now

An option is kept when B1 to B3 hold and:

- every example gives the native bytes and diagnostics, every function run the native result;
- a compile of the guide's first example takes at most 100 ms in Chromium on this machine, the upper end of its 95 % interval included (an answer read as immediate); the bound is tried twice on the same code before the options are timed (finding M054), and written again here if the noise asks for it;
- the compiler's module is at most 2 MiB gzipped (about the size of the scripts the site already loads for a diagram);
- memory after 100 compiles at most one page of 64 KiB above memory after 1.

Of the options kept, the one that changes `perasc` least (w2, if it holds, changes nothing), unless the other is at most 0.80 of its time on every source or 0.80 of its bytes gzipped, the whole interval under it.

## What this cannot show, said now

- **One engine**: Chromium; Firefox and WebKit run WebAssembly and workers too, and are not timed here.
- **A static page**: nothing is saved or shared from it; a link that carries the source is a later step.
- **Owned modules only** in the page; the managed mode, which gives JavaScript, is next.

## Record

**2026-12-11, the prototypes built, not yet measured.** Both options run in the page `docs/*/try.md` through the same worker and the same functions (`website/src/try/`): w1 is `crates/perasc-web`, w2 `perasc` for `wasm32-wasip1` under `website/src/try/wasi.ts`, which implements exactly the eighteen WASI calls `perasc` imports. The site fetches the page's script only where the page holds the playground, and the compiler only from it.

Departures from the protocol, said before the measure:

- **w2 changes `perasc` too, and so does w1.** Both refused every module variable with a value, where native `perasc` compiles it (finding F332): the interpreter that computes an initial value while compiling starts a thread, which WebAssembly has not. On WebAssembly it now runs on the current thread; native builds are unchanged. The rule "the option that changes `perasc` least" is read with this change counted in both.
- **The correctness check found a bug of the guide** (finding F333): its example of parts, labelled `peras build`, was refused by `perasc build` under the default debug allocator. Fixed in the rule of parts; the documentation's test now lowers with overflow checks, as `perasc build` does by default, and failed before.
- **The sources of correctness**: the `peras build` and `peras error` blocks that import nothing, in both languages, identical blocks counted once, and the `.peras` of `examples/*/src`; the `peras file` and `peras main` blocks, which import, are not compiled in the page.
- **The CPU load** is the worker's time on the compile, which runs on its one thread from start to end.
- **`wasm32-wasip1`** joins the targets of `rust-toolchain.toml`, which w2 needs.

**2026-12-11, measured at `404ea6c`**, 21 rounds in Chromium 158 on an Intel Xeon of 4 cores ([results](../../../bench/playground/RESULTS.md), every round in [results.json](../../../bench/playground/results.json)):

- **Correctness**: 93 sources, 85 compiled and 8 refused with their code; w1 and w2 gave `perasc build`'s module byte for byte, its loader, its report and `perasc check --json`'s diagnostics for each; the 20 exported functions without parameters returned in the page what the native module returns.
- **The bound tried twice**: the guide's first example by w2, 3.4 ms (3.2 to 3.7) then 3.1 ms (3.0 to 3.3); a bound of 100 ms is thirty times above the noise and stays.
- **Speed**, from the source posted to the result back, w1 against w2: the first example 2.0 ms against 3.1, 0.607 (0.567 to 0.677); fib 2.1 against 3.2, 0.647 (0.600 to 0.690); the largest example, `markdown.peras`, 4.9 against 6.5, 0.768 (0.725 to **0.800**). The A/A, w1 against itself through w2, gives 0.647 (0.600 to 0.694), 0.645 (0.621 to 0.677) and 0.767 (0.712 to **0.814**). The page opened cold to its first result: w1 147 ms, w2 155 ms, 0.944 (0.921 to 0.955); the A/A 0.990 (0.945 to 1.010).
- **CPU**: the worker is busy 0.80 to 0.92 of the time from the source posted to the result back, the rest the messages.
- **Bytes**: w1 3,214,627 bytes, 951,577 gzipped; w2 3,723,234, 1,168,173 gzipped; w1 is 0.815 of w2 gzipped. Both under 2 MiB.
- **Memory**: w1 2,097,152 bytes after 1 compile, 2,162,688 after 100, one page of 64 KiB more, the bound exactly; w2, an instance a compile, 2,293,760 then 2,228,224.
- **B3**: only `en/try.html` and `fr/try.html` hold the playground; the home page fetched nothing of it.
- **Ease**: w1, 116 lines of Rust and a manifest of 36, three exports that need `unsafe` (`#[unsafe(no_mangle)]`, against the workspace's `unsafe_code = "forbid"`); w2, 292 lines of TypeScript, the eighteen calls of WASI.

**What the rule gives, and why it does not decide alone.** Both options are kept. The rule keeps w2 unless w1 is at most 0.80 of its time on every source, the whole interval under it: on the first example and on fib it is, by far; on the largest the interval's upper end is 0.79999999997, the bound itself, where the A/A of the same w1 reaches 0.814. The script's comparison, strict, chose w1; the same code timed again would fail it (finding M054). On the largest source the verdict is inside the noise, and the times are counted in tenths of a millisecond, the resolution of the page's clock. w1 also needs the owner's exception to `unsafe_code = "forbid"`. The choice is therefore the owner's: nothing lands before it.

**2026-12-11, the owner's choice: w2.** The owner chose w2 on the reading above: w1's lead, about a millisecond a compile and 8 ms at the page's opening, is not seen by a reader, while it costs an exception to `unsafe_code = "forbid"`, a second entry to the compiler to keep in step with the command line, and memory kept from compile to compile; w2 runs the command the guide documents, changes nothing in the compiler but F332's fix, and keeps nothing between compiles. w1 is removed (in git at `34296ed`); its figures stay above. The site's deployment, `docs.yml`, builds `perasc` for `wasm32-wasip1` and serves it at `/try/perasc.wasm`.

**`check-regression` against `1ae0cc0`**, the commit before the decision's code: 395 modules compared, none larger, none smaller, none changed; one builds now only, `bench/parallel/pond-bands.peras` under the debug allocator, which F333's fix lets through, as it does the guide's example; the compiler's time 1.027 (0.921 to 1.073), within 1.05; the compiler 2,672 bytes larger (5,213,176 to 5,215,848), the fixes of F332 and F333. Nothing of the page reaches a module or the compiler's command line.
