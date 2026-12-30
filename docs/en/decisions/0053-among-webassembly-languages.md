# 0053: Peras among the languages that compile to WebAssembly

_French translation: [../../fr/decisions/0053-among-webassembly-languages.md](../../fr/decisions/0053-among-webassembly-languages.md)._

_Status: **open**: the protocol alone, nothing read nor measured yet. Protocol registered on 2026-11-30, before any measure and before any source is read; departures recorded the same day, before any measure: AssemblyScript found in the repository (finding M049), its dependency left to the owner, and the bridges calibrated by Rust. Asked by the owner on 2026-11-30: where Peras stands against Rust with wasm-bindgen, AssemblyScript, C++ with Emscripten and MoonBit, the choices a team weighs before writing a module for the web. The owner chose the rule as it is first, and the other ways if it does not decide: step 1 below, then step 2. A study, not a change of the compiler._

## Context

- **The rule of the project**: no dependency on another language than Rust, not even in a benchmark; a competitor that needs an npm package or a C library is cited from its published figures, never installed (`CLAUDE.md`). Checked against each rival before naming it (finding M004): **Rust with wasm-bindgen** is Rust, and is measured; **AssemblyScript** is an npm package, **C++ with Emscripten** a C and C++ toolchain, **MoonBit** a toolchain of its own: each is cited.
- **What the repository has**: Rust versions built with wasm-bindgen `=0.2.130` of the garden (`bench/garden/rust`), the pond (`bench/lanterns/rust`) and the kernels (`bench/browser/rust`), each its own crate outside the workspace; Rust against Peras on P2 in finding F228, its source not kept (finding M048). The `wasm-bindgen` command is not installed in this container: `cargo install wasm-bindgen-cli --version 0.2.130`, from crates.io, which the rule allows.
- **Published figures are not comparable as they stand**: another program, another machine, another version. A figure is used only through a **bridge**: a program a source publishes with the rival's figure and a reference's on the same program and size, a reference this study also measures (JavaScript in V8, or Rust). Peras writes the same program, is measured against the same reference here, and the two ratios to the reference are compared. A ratio across machines still carries their differences (finding M016): the criterion below asks a margin for it.
- **The sources named now**, searched on 2026-11-30, not yet read (the network of this session could not reach them; they are read before any measure, and the record says what each gives):
  - **S1**, Chrome's "Replacing a hot path in your app's JavaScript with WebAssembly" (developer.chrome.com, 2019): an image rotated by 90 degrees in Squoosh, written in C++ (Emscripten), Rust, AssemblyScript and JavaScript, timed in several browsers, and the bytes of each module.
  - **S2**, MoonBit's announcement (moonbitlang.com, "first-announce"): a recursive `fib`, MoonBit, Go and Rust, the bytes of each module and its time.
  - A source found later is added to the record before its figures are used, with why.

## The programs

- **B1, the rotation of S1**, written in Peras and in Rust from S1's description and source, at S1's size; its reference JavaScript, S1's own if published, else written from it.
- **B2, the `fib` of S2**, in Peras and in Rust at S2's argument; its reference Rust.
- **The project's own programs against Rust with wasm-bindgen**, measured, with no bridge: the garden, the pond, the kernels of `bench/browser`, and P2 with a Rust version written again and kept (`bench/frame/rust`, finding M048).

A bridge whose source does not give its program, its size and its figures is not used, and the record says so. Each Peras version is built for production (`--allocator tlsf`), each Rust one by its crate's release profile and `wasm-bindgen --target web` (finding M029).

## What is measured, registered now

1. **Speed**: each program in Node and in Chromium, every version in one process or one page, 21 rounds, the order alternating round by round, the ratio to the reference round by round; an A/A control of each reference (finding M042).
2. **Bytes shipped**: the WebAssembly and the JavaScript that loads it, raw and gzipped, as a page downloads them.
3. **Memory**: the module's memory at the end of its rounds, its peak.
4. **The toolchain**: the compile time of each version, and what a team installs to build it: the commands and their size on disk.
5. **Ease**: each version's lines, blank lines and comments apart; the notions it asks beyond TypeScript (ownership, lifetimes, `wasm-bindgen` attributes, pointers, `inout`, `parallel for`); the errors met while writing it, with their codes. For a cited rival, the lines of its published source, counted alike, if there is one.

## The verdicts, registered now

For each rival and each question (speed, bytes, memory, ease), Peras is **ahead**, **level** or **behind**, or the verdict is **undetermined**:

- **Measured** (Rust): Peras's median ratio over the programs at most 0.90 of the rival's is ahead, at least 1.10 behind, between level; undetermined when an A/A control leaves 0.95 to 1.05.
- **Through a bridge** (AssemblyScript, Emscripten, MoonBit): Peras's ratio to the reference, measured here, against the rival's published ratio to the same reference; at most 0.80 is ahead, at least 1.25 behind, between undetermined: the wider margin is what one machine against another costs, and a published figure has no control of its noise. Undetermined too when no bridge gives the figure.
- **Ease** is reported, not ranked: lines and notions side by side.

**Step 1 decides** a rival on a question when its verdict is not undetermined.

## Step 2, if step 1 does not decide

By the owner's word of 2026-11-30, a rival left undetermined on speed or bytes is installed and measured as Rust is, under an exception to the rule limited to this study:

- in `bench/rivals/`, each rival its own directory outside the workspace and the pnpm workspace, never a dependency of the compiler, of a package or of a check;
- its version pinned; an npm package past `minimumReleaseAge`, no exclusion added;
- the exception written in `CLAUDE.md` the day it is used, with its condition: it ends when this decision's record closes, the rivals' directories removed, their figures kept;
- an amendment registered before its measure: the versions, the flags, the programs written for it, and the hosts the network must allow to download it.

The programs of step 2 are those of step 1 measured with Rust: the rival then has the same programs, measured the same way, and the verdicts are those of a measured rival.

## What this cannot show, said now

The programs are few and chosen by the project, as are the Rust versions; a rival's experts may write better ones, and every version is shown in full so that it can be bettered. Through a bridge, a verdict rests on a figure measured elsewhere, years ago for S1, by a rival's own team for S2. Speed is that of V8 in Node and Chromium; Firefox and Safari are not run. Ease is counted on programs written by people who know Peras best. And no figure here says whether a team would choose Peras: only what it would find if it compared.

## Record

### Departures from the protocol, before any measure (2026-11-30)

- **AssemblyScript is in the repository, and was measured before this protocol was written.** `package.json` has had `assemblyscript` 0.28.20 as a development dependency since 2026-11-10 (commit `9873c79`), and `scripts/bench-browser.mjs` builds `bench/browser/assemblyscript/kernels.ts` beside Peras and Rust: on the eight kernels, in Chromium, AssemblyScript takes 1.00 to 7.39 times Peras's time, Rust 0.98 to 1.70; AssemblyScript ships 6.1 KiB gzipped, Peras 8.8, Rust 16.1 (`bench/browser/RESULTS.md`, an older compiler). The context above says it can only be cited: a misreading of the repository (finding M049). The rule of 2026-11-17 forbids the dependency, which is older than it: **the owner decides**. Kept as a written exception, AssemblyScript is measured in step 1 as Rust is, in two versions, as usually written (`bench/browser`'s) and written for speed (`unchecked` accesses, `StaticArray`), so that a gap of 3 to 7 is not credited to a version its users would not ship. Removed, it is cited through a bridge, as registered. Until the owner decides, nothing of AssemblyScript is measured.
- **A bridge is calibrated by Rust.** A source is used as a bridge only if it also publishes Rust against the same reference. Rust's ratio to the reference is measured here on the same program; the bridge's error is the factor between that ratio and the published one. A bridge whose Rust ratio is not found here within a factor 1.25 is not used. Through a bridge, Peras is ahead or behind a rival only when the factor between their ratios exceeds both 1.25 and the bridge's error; else undetermined. This replaces the bridge's thresholds above.
- **The progress is measured, not extended.** Peras against Rust, and against AssemblyScript if it stays, at successive commits of the compiler, by `scripts/bench-history.mjs`: a trend is reported with its figures, never extended into a claim of what Peras will beat.
- **Running a rival's published `.wasm`**, a module a rival compiled and published, in the same V8 as Peras, with no toolchain installed: proposed to the owner, not decided; not done until decided.

_To come: the sources read, the programs, the runs, the verdicts._
