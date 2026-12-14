# 0062: Distributing `perasc` through npm

_French translation: [../../fr/decisions/0062-perasc-through-npm.md](../../fr/decisions/0062-perasc-through-npm.md)._

_Status: protocol registered on 2026-12-02; on 2026-12-14, the five options built as local packages and a preview of one round measured ([`bench/npm`](../../../bench/npm)), the runs not yet; nothing published. Asked by the owner on 2026-12-02: the step from npm to Peras is a friction for adopting the language._

## Context

`vite-plugin-peras`, `vitest-peras` and `create-peras` depend on no package; they ask Vite and Vitest, which a project has. But they look for `perasc` on the `PATH`, and the only way to get it is to install Rust, clone this repository and run `cargo build --release -p perasc` ([getting started](../guide/getting-started.md)). A JavaScript developer who types `pnpm add -D vite-plugin-peras` gets nothing that compiles.

Read before this protocol: `perasc`'s default backend, `direct`, writes WebAssembly itself; only the `rust` backend runs `cargo` and `wasm-bindgen` (`crates/perasc-driver/src/lib.rs`). `perasc` can be shipped alone.

## The baseline (M053)

What a user has without it: install Rust with `rustup`, clone, build `perasc`, put it on the `PATH` or in `PERASC`. Every criterion compares with that, in the units the user meets: minutes before the first page runs, bytes downloaded, commands typed.

## Options, each built

- **A. Native binaries, one package per platform**: a package `perasc` whose optional dependencies each hold the binary of one system and processor (Linux x64 and arm64, macOS x64 and arm64, Windows x64), as esbuild, Biome and SWC ship; the package manager installs only the one that fits. Each binary built by the CI on its own runner.
- **B. `perasc` compiled to WebAssembly, run by Node's own `node:wasi`**: one package for every system, no binary. Two ways of calling it, measured apart (M043):
  - B1: the plugin compiles the module once and calls it in its own process at each build;
  - B2: a command `perasc` that starts the module at each call, as the native one.
- **C. A, and B where no binary fits**: a system without its package falls back to B.
- **D. A script run at install that downloads the binary of the release**: built to be measured, the way esbuild once shipped.
- **E. Signed archives and an index, without npm, as Zig ships, and better** (asked by the owner on 2026-12-02: "if we can do better, it must be done"): an archive per system on the repository's releases, an index of every archive with its checksum, as Zig's `index.json`. Zig signs each archive with minisign, lets mirrors serve them untrusted, and gives no way for a tool to get its key (an issue of its site, read through a search, not on its pages, which this session cannot reach). E does three things more: the index is signed too, not only the archives; the public key (Ed25519) is kept in this repository and pinned in every tool, so that a tool checks it without asking anyone; each archive carries the CI's attestation, which ties it to the commit and the run that built it (`gh attestation verify`). Checking needs only what a user has: Node's `node:crypto` verifies Ed25519 with no package. No script piped from the network to a shell. A, B and C can take their binaries from E's archives, as Zig's `zig-pypi` takes Zig's for PyPI.

What each option publishes stays the same compiler: no option changes `perasc`'s code.

## Hard bounds, checked first

An option that misses one is out, whatever it brings:

- **B-1, the same modules**: every `.peras` of the benchmarks and examples built through the option gives, byte for byte, the module the native `perasc` of the same commit gives.
- **B-2, the compiler unchanged**: the option needs no change of `perasc`'s code; B relies on `perasc` building for `wasm32-wasip1` as it is, which a check of the CI holds once B is retained.
- **B-3, nothing published to measure**: the packages are installed from local tarballs (`pnpm pack`), never from a registry; publishing is the owner's.
- **B-4, the security of what is installed**: no script run at install for A, B and C; nothing fetched outside the registry; `pnpm audit` with no vulnerability; the package's provenance verifiable (`npm audit signatures`) once published from the CI. D is measured to show what it costs, and fails B-4 by its nature unless the measure shows otherwise. For E: every archive and the index signed, the key pinned, each check written with Node or `gh` alone.

## Criteria, registered before any measure

1. **Speed**: the time of a build, file by file, over every `.peras` of the benchmarks and examples, each option against the native binary, alternated in one process, 21 rounds, with an A/A; then a project's first build from `create-peras` and a rebuild after one change, through Vite.
2. **CPU load**: core time of the first build and of a rebuild.
3. **Memory and bytes**: bytes downloaded and unpacked by `pnpm add` of each option; resident memory during a build.
4. **Ease**: from an empty folder to a page running Peras, on each system of the CI: commands, notions, errors met, against the baseline.
5. **Reach**: the systems where the option installs and builds; a system it does not reach is listed, never estimated.

The retained option holds B-1 to B-4, reaches every system the CI runs, and is the fastest among those whose ease is the best; when two are inside the noise, the smaller install wins.

## What is known before any measure

Observed while registering, at commit `8057450`, and not a measure (one run, nothing controlled; "not shown" under [decision 0054](0054-method-of-the-benchmarks.md)):

- `cargo build --release -p perasc --target wasm32-wasip1` succeeds with no change of the code: a module of 3,615,580 bytes, beside a native binary of about 5 MB.
- Run by Node 24 through `node:wasi`, it builds four files of the repository (`examples/mnemosyne/src/markdown.peras`, `bench/arena/keep.peras`, `bench/closures/ease/fixed/p4-lend.peras`, `bench/frame/plasma-f3.peras`) into the modules the native binary writes, byte for byte.
- `perasc` printed 51 ms for the first under WebAssembly and 3 ms natively: the order of what criterion 1 will measure, not a figure for it.
- Node 24 prints that WASI "is an experimental feature and might change at any time": B and C depend on an interface Node does not yet hold stable. Its state in the Node versions of `engines` is read before the verdict.
- The first test gave WASI two directories that overlap (`/` and the current one); an absolute path was written under the current directory. B passes the directories it is given and nothing more.

## Left to the owner

- The names of the packages and their scope on npm, the account, its two-factor authentication and publishing from the CI with provenance.
- The versions: a pre-release (`0.x`, under the tag `next`) and the rule for a change that breaks a program, before anything is published.

## Noise and bounds (M042, M054, M055)

An A/A in every series; each bound tried twice on the same code before it is registered; every call bounded in time, and the run says where it is.
