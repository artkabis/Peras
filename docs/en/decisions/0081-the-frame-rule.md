# 0081: The `@frame` rule

_French translation: [../../fr/decisions/0081-the-frame-rule.md](../../fr/decisions/0081-the-frame-rule.md)._

_Status: **f2 landed on 2026-12-22**, by the owner's word ("Atterrir f2"), after meeting K1, K2, K3 and K5, and K4 for its frames; K4's memory not met as registered, its one growth made by the page's own arrays, in a0 as with the option; f4 built, over its budget, and removed. Protocol registered on 2026-12-22, before any prototype or measure, as the rule of the project asks; the compiler's budget estimated the same day by a skeleton of f2, built and set aside (+9,248 bytes). It answers idea I057 and phase 6's `@frame` rule, ordered by the owner on 2026-12-22 ("Enchaîne pour finaliser la phase 6 dans l'ordre", I062). Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

What Peras does today, read before writing this (findings M019, M064):

- **The spec promises it** ([spec](../spec.md)): "a function annotated `@frame` may neither allocate nor call a function that allocates. The compiler proves it or refuses the build", so that the memory a frame is drawn into never grows while it is drawn, and no view of it, the canvas's pixels among them, goes stale.
- **The parser accepts `@frame`, and any `@word`, and the compiler ignores them.** `@frame` on a function that allocates builds; so does `@fram`. The attribute is kept in the syntax tree (`FnDecl::attributes`) and read by nothing but its printer: a promise nothing keeps (finding F366).
- **What allocates, in the IR**: a block made (`ExprKind::Alloc`, `BufOp::New`, `Literal`, `Clone`, a runtime function that gives an `owned` string), an environment made (`EnvOp::New`, `Shared`), a buffer grown (`BufStmt::Push`, `Append`), a function value called (its target unknown), and a call of a function that does any of these.
- **The game** (`examples/game`) runs eight kernels of `game.peras` each frame, each taking `inout` arrays. It allocates nothing in them today; the growth it met on 2026-12-15 was in its glue, a plain array copied into the module's memory by the loader on each call (`$toBuf`), which a rule on Peras functions alone would not catch (idea I057).

## What a user has without it (finding M053)

**a0**: nothing marks a frame; a function that allocates in a frame is found when the memory grows, by a view gone stale or a page's memory climbing over a long run, as the game's was.

## The options

- **f2, the proof on the IR**: after lowering, before any optimization, the functions that allocate are found by what their bodies make and grow, then by their calls to a fixed point; a `@frame` function among them is refused (a new code, E0252) at its name. What the optimizer removes later does not change the verdict: a program's acceptance never depends on an optimization.
- **f4, the proof on the WebAssembly**: once the module is built, its call graph, the runtime's functions included, is walked from each `@frame` function; one that reaches the allocator's `alloc` or `realloc` is refused. The strongest proof (no path to the allocator at all), but after optimization, and naming a function rather than a line.
- **The glue, for either**: the loader of a `@frame` function takes a `PerasArray` as it is and refuses, with a `TypeError`, a plain array it would copy into the module's memory, the copy being an allocation of the frame.
- **Not built, said now**: f1, the proof on the syntax, which would list again by hand everything the lowering turns into an allocation, and drift from it; and a check at run time, the allocator trapping during a frame, which proves nothing before the program runs.
- **And with every option**: an attribute the compiler does not know is refused (F366), so that a misspelt `@frame` cannot pass for one.

## The estimate, before any prototype (findings M069, M078)

A skeleton of f2 was built on 2026-12-22 at `eea618c` and set aside: the pass over the IR, the call graph to a fixed point, E0252 with its messages in both languages and its pages (embedded for `perasc explain`). It refuses the error page's example and accepts its fix; the game's eight kernels, all marked `@frame`, are accepted. **It adds 9,248 bytes** to `perasc` (5,355,400 → 5,364,648).

**Budgets, registered now**: **f2, 14 KiB** over `eea618c` (the skeleton, the unknown attribute refused, the glue, a message naming the allocation or the call that reaches it); **f4, 14 KiB** (its walk of the module's functions in place of the IR's). Over its budget, a prototype stops and is measured piece by piece (finding M013).

## The programs

- **P1, the game**: its eight kernels marked `@frame`, built as the page builds them.
- **P2, the probe**: a file of small `@frame` functions, each allocating one way, directly and through a call (an array literal, `push`, a template string, `copy()`, `slice`, `map`, a `Map`'s `set`, a function value made and one called, `Rc.new`, a structure holding an array, `toJson`), and as many that allocate nothing and must pass (`inout` writes, scalars, vectors, loops, `sum`, a call of a function that allocates nothing).
- **W1, a long flight**: the game's page in Chromium for 18,000 frames (five minutes at sixty a second), its WebAssembly memory read every 600 frames, with a0's build and the option's.

## What is measured, registered now

- **Correctness**: on P2, each case refused or accepted as listed, the refusal at the `@frame` function's name; on P1, nothing refused; a misspelt attribute refused.
- **No cost**: every module of the benchmarks and examples, and P1's, built by `check-regression` against `eea618c`, identical but the loader of a `@frame` function; the compiler's time, median ratio.
- **Memory and frames**: W1's memory, its pages at each reading, and its frames' times, a0's build against the option's, the order alternated; the A/A of a0 against itself.
- **The compiler**: its size at each prototype commit against the option's budget.
- **Ease**: what the message says on each P2 case: whether it names the line that allocates, or only the function.

## The criteria, registered now

- **K1, sound (blocking)**: every allocating case of P2 refused, directly and through a call; a misspelt attribute refused.
- **K2, no false refusal**: every non-allocating case of P2 accepted, and P1's eight kernels.
- **K3, no cost**: every module identical but the loader of a `@frame` function; the compiler no slower (median at most 1.05); within the option's budget.
- **K4, a flat memory**: W1's memory the same number of pages at every reading after the first, with the option; its frames' median at most 1.02 of a0's, widened by the A/A.
- **K5, ease**: the refusal names the `@frame` function and says what to do; an option that names the line that allocates ranks first.
- **Choice**: among the options that meet K1 to K4, the one better on K5; then the smaller compiler.

## What this cannot show, said now

- Allocations the runtime makes inside a function it gives (`includes` on strings, a map's lookup) are counted by f4 and not by f2, which reads only what the IR makes; P2 says which, case by case.
- W1 is one page on one machine; a frame drawn into a canvas by `present` (the framebuffer of decision 0047) is not in the game, and is not measured here.

## Record

### The prototypes (2026-12-22)

- **f2, built** at `927c766`: the IR before optimization is walked to a fixed point from each `@frame` function, and one that makes a block of the heap, grows one, calls a function value or calls a function that does is refused with E0252 at its name, the callee named when the allocation is reached through a call. An attribute other than `@frame`, or one before what is not a function, is refused (E0104, finding F366). The loader of an exported `@frame` function takes a `PerasArray` only, and copies nothing back. **12,048 bytes**, within its budget of 14,336: about 3.9 KB of code, 2.5 KB the two E0252 pages and 2.9 KB the messages, embedded (F366).
- **f4, built** at `b4ab82a` (`PERAS_PROTO_FRAME=f4`): the built module's call graph, and that of the runtime it imports, walked from each exported `@frame` function; one that reaches `memory.grow` or an indirect call is refused, at its name. It reuses the pruner's reading of a module (11,240 bytes over f2 before, 6,472 after). **15,008 bytes built alone**, over its budget of 14,336; it names the function only, not the call that allocates, and sees only the exported `@frame` functions of the file built, a gap P2 does not probe (its cases are all exported).
- **P2** (`crates/perasc-driver/tests/frame.rs`, each case built whole so that both options are judged alike): the thirteen ways to allocate are refused and the seven that allocate nothing accepted, by f2 and by f4; a misspelt attribute and one before a structure are refused. Making f4's walk accept everything fails the test.

### The measures (2026-12-22)

- **P1**: the game's eight kernels marked `@frame` build under both options; nothing is refused. The module is identical to a0's; its loader is 3,594 bytes smaller (`game.js`, 47,680 → 44,086 under TLSF), the copy paths of a plain array gone.
- **No cost** (`check-regression eea618c`, and with `PERAS_PROTO_FRAME=f4`): 467 modules compared, none larger, the game's loader the only one changed (smaller, by both allocators); the compiler's time 1.013 (0.963 to 1.098) for f2, 1.033 (0.969 to 1.062) for f4, medians of 11 rounds.
- **W1** (`scripts/bench-frame-rule.mjs`, `bench/frame-rule/w1.json`; Chromium 158 headless, 400 × 225, three runs of each version, the order alternated, an Intel Xeon at 2.30 GHz, 4 cores; the game flown forward, Peras its engine): the frames' work, median, option against a0 run by run, **1.035, 0.984, 1.033**, median 1.033; the A/A of a0 between its runs, its largest gap **0.088**. The memory: **1,812 pages, then 1,851 from one reading of the twelfth or thirteenth onward, to the last, in every run of both versions alike**.
- **Where the memory grew** (a run added after the protocol, a departure, the build of the option, 9,000 frames, every `__perasHeap.array` of the page logged with its frame): the page makes its arrays at frames 7 to 299, then four `f64` arrays of 80,000 at frame 6,843, which take the memory from 1,812 to 1,851 pages; nothing else. These are the page's own arrays, made in JavaScript for a simulation it starts, outside any `@frame` function; the kernels, proved not to allocate, never grew the memory.

### Verdict (2026-12-22)

- **K1, correctness**: met by f2; met by f4 on P2, which does not reach its gap (a `@frame` function not exported).
- **K2, no false refusal**: met by both, P2's seven cases and P1's eight kernels accepted.
- **K3, no cost**: met by f2 (within its budget, 1.013); f4 over its budget (15,008 of 14,336), so it fails K3.
- **K4, a flat memory**: the frames' median 1.033 of a0's, within 1.02 widened by the A/A's 0.088: met. The memory **is not flat as K4 was written**, in the option's runs as in a0's: one growth of 39 pages, which the page makes, not the kernels. K4 as registered asked of the page what `@frame` cannot promise, a JavaScript that allocates nothing; what the rule promises, kernels that never grow the memory while a frame is drawn, holds. Said as it is: K4 not met as registered, its cause shown outside the option.
- **K5, ease**: f2 names the function and, through a call, the callee that allocates; f4 names the function alone. f2 ranks first.
- **Choice**: f2, the only option within its budget, and first on K5. It does not meet K4 as registered; whether it lands is the owner's word.

### Landing (2026-12-22)

- **f2 lands** by the owner's word ("Atterrir f2"), asked with K4 said as it is. **f4 is removed** from the compiler the same day, its walk of the pruner's reading and its switch in the driver with it; its code is kept at `b4ab82a`, its figures above.
- **Found while landing** (finding F367): a managed module accepted `@frame` and proved nothing, the proof running in the owned lowering only. `@frame` there is now refused with E0243, the fix to write the function in a `.peras` module; the test failed before.
- **Updated**: a guide page, [Frames that do not allocate](../guide/frame.md), its blocks compiled by the docs test; the status, phase 6's `@frame` struck through in the roadmap, the architecture page, `agents/today.md`, the READMEs, the changelog; idea I057 done; F366 fixed. The compiler, 5,368,184 bytes, about 12,800 over `eea618c`: the feature's price, accepted with it, kept as the open finding F368.
