# 0062: Distributing `perasc` through npm

_French translation: [../../fr/decisions/0062-perasc-through-npm.md](../../fr/decisions/0062-perasc-through-npm.md)._

_Status: **open**: nothing is published, and the first version is the owner's to publish. Protocol registered on 2026-12-02; measured on 2026-12-14 ([`bench/npm`](../../../bench/npm), six runs of 21 rounds); A retained by the registered rule and chosen by the owner the same day, with its reach beyond Linux x64 to be measured by the CI that builds its binaries; the landing waits for the owner's choices (names, account, version); ready for the first version on 2026-12-29 ([Publishing on npm](../publishing.md)); nothing published. Asked by the owner on 2026-12-02: the step from npm to Peras is a friction for adopting the language._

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

## Record

Measured on 2026-12-14 by `scripts/bench-npm.mjs`: Intel Xeon at 2.30 GHz, 4 cores, Node 24.22.3, pnpm 12.16.1, Vite 8.3.5. Every package installed from the script's own registry on 127.0.0.1, nothing published (B-3). Three runs of 21 rounds by file at commit `de85c30` ([`run-1`](../../../bench/npm/run-1/RESULTS.md), [`run-2`](../../../bench/npm/run-2/RESULTS.md), [`run-3`](../../../bench/npm/run-3/RESULTS.md)), and three runs of 21 rounds through Vite at `09b68a2` ([`vite-1`](../../../bench/npm/vite-1/RESULTS.md), [`vite-2`](../../../bench/npm/vite-2/RESULTS.md), [`vite-3`](../../../bench/npm/vite-3/RESULTS.md)). Each option is called as a tool would call it:

- `a`, `c`: the command `perasc` that pnpm puts in `node_modules/.bin`, a script of Node that starts the binary;
- `a-direct`: the binary's path, resolved from the package of its system as a plugin would;
- `b1`: the WebAssembly compiled once and run in the caller's process;
- `b2`, `cw`: the command, which starts the WebAssembly at each call (`cw`, C installed without its optional dependencies, falls back to it);
- `d`: the command, a script of `sh` that pnpm writes in front of the binary the install script fetched;
- `e`: the binary E's installer wrote.

### The bounds

- **B-1** holds in each run. Built by file, 406 builds give native's bytes and 170 are refused by both for every option. The binaries of `a-direct`, `d` and `e` are native's. Through Vite, every option's `dist` is native's bytes (3 files, the module `hello-Da5OZCGy.wasm` among them).
- **B-2** holds: `perasc` builds for `wasm32-wasip1` with no change.
- **B-3** holds: nothing was published.
- **B-4** holds for A, B and C, which run no script at install. D runs a `postinstall`, which pnpm 12 does not run unless the project allows it; without that, `perasc --version` exits 1. An archive changed under its integrity is refused by pnpm (`ERR_PNPM_TARBALL_INTEGRITY`). E refuses a changed archive and a changed index ("its signature does not hold").

### A build of every file

219 builds a series, each option's series against native's in the same round, ratio round by round, median and 95 % interval. The ratios of runs 1, 2 and 3:

| Option             | Ratio to native     | CPU of a series | Peak of memory |
| ------------------ | ------------------- | --------------- | -------------- |
| A/A (native again) | 0.972, 0.976, 1.003 | 956 to 972 ms   | 67 MiB         |
| a-direct           | 0.963, 0.993, 0.994 | 924 to 961 ms   | 67 MiB         |
| e                  | 1.004, 1.005, 0.981 | 941 to 985 ms   | 67 MiB         |
| b1                 | 1.027, 1.025, 1.035 | 1.71 to 1.74 s  | 187 to 218 MiB |
| d                  | 2.09, 2.19, 2.14    | 2.04 to 2.14 s  | 68 MiB         |
| a                  | 8.42, 8.58, 8.36    | 8.5 to 8.7 s    | 77 MiB         |
| c                  | 8.36, 8.36, 8.44    | 8.4 to 8.5 s    | 77 MiB         |
| b2                 | 23.4, 22.7, 23.2    | 37.3 to 37.5 s  | 155 to 158 MiB |
| cw                 | 24.1, 23.3, 23.7    | 36.9 to 37.3 s  | 151 to 152 MiB |

Native takes 4.34 to 4.36 ms a file. What costs is how the compiler is started, not which package holds it:

- Node started in front of the binary costs about 33 ms a file;
- pnpm's `sh` in front of it, about 5 ms;
- WebAssembly compiled at each call, about 97 ms.

### A project through Vite

The project of `create-peras`'s template has one `.peras` file. `vite-plugin-peras` is packed as it would be published and unpacked into the project's `node_modules`; each option is given to it as its `perasc`. The first build is one `vite build` in a process of its own, timed from its start to its exit, after one of warm-up. The rebuild is Vite's watch, then five changes of `src/hello.peras`, each timed from the write to the end of its build. The ratios of runs 1, 2 and 3:

| Option   | First build         | Rebuild             | Peak of memory, rebuild |
| -------- | ------------------- | ------------------- | ----------------------- |
| A/A      | 1.002, 1.003, 1.006 | 0.987, 0.989, 0.983 | 78 MiB                  |
| a-direct | 1.022, 0.980, 1.007 | 0.932, 0.993, 0.975 | 75 to 79 MiB            |
| e        | 1.012, 0.996, 0.976 | 0.975, 0.998, 0.973 | 76 to 78 MiB            |
| d        | 1.018, 1.039, 1.056 | 1.329, 1.310, 1.309 | 78 to 79 MiB            |
| a        | 1.119, 1.120, 1.191 | 3.010, 3.021, 2.894 | 86 to 87 MiB            |
| c        | 1.106, 1.137, 1.142 | 3.075, 2.914, 2.917 | 85 to 87 MiB            |
| b1       | 1.178, 1.136, 1.181 | 0.959, 0.949, 0.942 | 115 to 116 MiB          |
| b2       | 1.377, 1.391, 1.435 | 6.472, 6.377, 6.560 | 126 to 129 MiB          |
| cw       | 1.384, 1.404, 1.429 | 6.851, 6.653, 6.741 | 129 to 130 MiB          |

Native's first build takes 212 to 219 ms and its rebuild 16.0 to 16.7 ms. In the units a user meets:

- **First build:** Vite takes most of it, and the slowest option adds about 85 ms.
- **Rebuild:** 16 ms with the binary called directly or B1, 21 ms through pnpm's `sh`, 48 ms through Node's command, 105 to 113 ms through WebAssembly started at each call.
- **B1:** it costs about 35 ms once, to compile the module, and about 35 MiB more memory in Vite's process.

### Installed from an empty folder

From run 1; the others agree within 30 ms.

| Option |   Time | Downloaded |   On disk | Commands                                                                  |
| ------ | -----: | ---------: | --------: | ------------------------------------------------------------------------- |
| a      | 400 ms |  2,136 KiB | 5,126 KiB | `pnpm add -D perasc`                                                      |
| b      | 406 ms |  1,167 KiB | 3,661 KiB | `pnpm add -D perasc-wasm`                                                 |
| c      | 429 ms |  3,303 KiB | 8,786 KiB | `pnpm add -D perasc`                                                      |
| d      | 657 ms |  5,121 KiB | 5,125 KiB | allow its build in `pnpm-workspace.yaml`, `pnpm add -D perasc`            |
| e      | 125 ms |  2,111 KiB | 5,120 KiB | fetch `install.mjs`, `node install.mjs`, put `~/.peras/bin` on the `PATH` |

### Ease

From an empty folder to a page running Peras, counted on what was run above. The project's own steps are the same for every option, three commands: `pnpm create peras app`, `pnpm install` and `pnpm dev`. What each option adds before them:

| Way      |                                                           Commands more | Notions more                                        | Errors met                                                                                                              |
| -------- | ----------------------------------------------------------------------: | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Baseline | 4: install Rust, clone, `cargo build --release -p perasc`, set `PERASC` | Rust's toolchain, a build of the compiler, `PERASC` | none here; the build took 111 s with its dependencies already fetched (one run, not shown), Rust's install not measured |
| A, B, C  |                              0 once the template depends on the package | none                                                | none                                                                                                                    |
| D        |                                                      1: allow its build | pnpm's allowed builds                               | without it, `perasc` exits 1                                                                                            |
| E        |                              3: fetch the installer, run it, the `PATH` | the `PATH`                                          | none                                                                                                                    |

Only Node's warning that WASI "is an experimental feature" is said by B and C's fallback, and their command hides it. Node 26.15.0's documentation still marks WASI as experimental (stability 1, read on 2026-12-14): B, and C where it falls back, rely on an interface Node does not hold stable.

### Reach

| System                                        | A           | B           | C           | D           | E           |
| --------------------------------------------- | ----------- | ----------- | ----------- | ----------- | ----------- |
| Linux x64                                     | measured    | measured    | measured    | measured    | measured    |
| macOS x64 and arm64, Windows x64, Linux arm64 | not reached | not reached | not reached | not reached | not reached |

The CI runs Linux x64 alone (`ubuntu-latest` in every workflow). Every other system is not reached from this container, and none is estimated. A, C, D and E reach a system once the CI builds its binary on a runner of that system. B reaches any system where Node runs WASI.

### Departures from the protocol

- **The measure through Vite** was written after the runs by file and committed before its own runs (`09b68a2`). Its first build is one `vite build`. Its rebuild is Vite's watch, five changes, their median.
- **Three findings were met building that measure:**
  - F337: the plugins could not be published as they were;
  - F339: Vite's watch did not rebuild a changed `.peras`;
  - F340: B's runner wrote a module asked outside its current folder under that folder, and exited 0.

  All three are fixed, each with a test that failed before. F340's fix changed B's runner after the runs by file, whose outputs all stood under the current folder: B-1 held there, and the runs through Vite use the fixed runner.

- **B1 needs a plugin that accepts a function:** `vite-plugin-peras`'s `perasc` may now be one.
- **Through Vite, `dist` is compared in the first round alone.**
- **Node:** the machine runs Node 24.22.3, below the workspace's `engines` (26.13.0 or later).

## The verdict (2026-12-14)

**A, by the registered rule**: the native binary in a package of its system, called by its path.

- **The bounds:** A, B and C hold B-1 to B-4 and reach the system the CI runs. D fails B-4 by its install script, as foreseen. E holds the bounds but asks three commands and the `PATH` more, outside npm.
- **The ease:** A, B and C are equal and the best.
- **The speed:** A called by its path stands in native's noise by file and through Vite. C equals it, for it is A wherever a binary fits. B1 is 1.14 to 1.18 at the first build, and B2 is slowest.
- **The tie between A and C:** both are inside the noise, so the smaller install wins: A, 5,126 KiB on disk against C's 8,786 KiB.

**The owner's choice, 2026-12-14:** A, as the rule says ("On garde A comme le dit la règle"). The function `vite-plugin-peras` took as its `perasc` to measure B1 is removed the same day, its figures kept above and its code at commit `09b68a2`; `scripts/bench-npm.mjs --vite` measures every option but B1 since.

**The names, chosen by the owner on 2026-12-14:** the packages a user types stay short and unscoped, `perasc`, `create-peras` (which `pnpm create peras` needs), `vite-plugin-peras` (the prefix Vite's documentation asks of a plugin) and `vitest-peras`; the native binaries go under the scope `@peras`, as esbuild, Biome and SWC ship theirs: `@peras/perasc-linux-x64`, `@peras/perasc-linux-arm64`, `@peras/perasc-darwin-x64`, `@peras/perasc-darwin-arm64`, `@peras/perasc-win32-x64`, so that no one but the scope's owner publishes a package `perasc` installs by itself. `peras` is to be reserved. On 2026-12-14 the registry had none of these names; whether the organization `peras` is free could not be read from this container (npmjs.com is not reached), and `@peras-lang` takes its place if it is not. **It is not** (2026-12-29, found by the owner): the binaries are `@peras-lang/perasc-<system>`, a name written in `npm/perasc/package.json` alone.

**The version, chosen by the owner on 2026-12-14:** the first publication is `0.5.0`, under the tag `latest`, the version of the workspace (decision 0063). The organization `peras` on npm is the owner's to create, with two-factor authentication; nothing is published before it exists and the CI is its trusted publisher.

What the verdict does not settle, for the owner:

- **Reach:** A's reach beyond Linux x64 is shown by the CI that builds its binaries, before anything is published. Until then, A on another system is not shown.
- **C instead of A:** C would reach systems the CI does not run, through WebAssembly, for 3.6 MiB more on every install and an interface Node marks experimental. The owner kept A.
- **The plugins call the binary by its path, never the command:** through Node's command, every rebuild takes three times as long.

At the landing:

- the plugins resolve the binary from the package `perasc`, and the function measured for B1 goes, its figures kept here;
- the template depends on `perasc`;
- a workflow builds the binary of each system on its runner and publishes with provenance;
- B's and C's prototypes stay in `bench/npm` as the measure's sources.

**Landed on 2026-12-14, nothing published:**

- the package `perasc` is in `npm/perasc`, outside the workspace, whose optional dependencies the registry does not have yet; its `binary()` gives the path of `@peras-lang/perasc-<system>`;
- `scripts/npm-stage.mjs` stages the package of one system's binary;
- `vite-plugin-peras` and `vitest-peras` take, when no option names one, `PERASC`, then the binary of the project's package `perasc` by its path, then `perasc` on the `PATH` (`packages/vite-plugin-peras/e2e/perasc-package.test.ts`);
- the template of `create-peras` depends on `perasc` and names no compiler;
- `.github/workflows/release.yml`, started by hand, builds the five binaries on runners of their systems, runs each on the template, and publishes only when asked and when the repository variable `NPM_PUBLISH` is `true`, which the owner sets once the organization `peras` trusts the workflow.

The binary of Linux is built against glibc 2.35 rather than musl, which was slower (finding F341). The plugins and `create-peras` stay `private` until the owner's go.

Not shown under decision 0054's G9 and G10: no public claim rests on these figures.

## Ready for the first version (2026-12-29)

December's way had a hole: npm trusts a workflow only for a package that exists already, so the first version of each could not come from it. npm has since opened another: a CI puts a version aside, a new package's included, and the owner's approval publishes it, with the second factor. [Publishing on npm](../publishing.md) gives the steps.

- **The workflow never publishes.** `.github/workflows/release.yml` builds the five binaries, packs the thirteen packages once, installs and uses these very archives on the five systems, then puts them aside. The first time it signs in with a token that can only put aside; after, npm trusts the workflow and there is none. A pull request that changes a package runs it too, on the five systems, all but the last step, which only `main` reaches.
- **Each package is whole**: `scripts/npm-stage.mjs` writes its public manifest, its README and the licences, those of the crates and of the standard library inside the binary included (`scripts/third-party.mjs`). The manifests of the repository stay `private`, so nothing is published from them by mistake.
- **The archives are tried as a stranger meets them**, `scripts/npm-trial.mjs`: an empty folder outside the repository, npm then pnpm, from `create peras` to the dev server and the libraries, and the code of the packages' own READMEs. Its first runs found five defects the repository's tests did not meet (F437 to F441), all fixed.
- **What the packages take is measured**: Vite 6.4 to 8, Vitest 3.2.7 to 5, Node 22 and later. The binary of Windows holds its C runtime; the packages of Linux tell npm they need glibc.
- **The name `peras` is kept by a package of use**, for npm refuses an empty one: the page of the language, which installs `perasc` and gives its command.
- **The three libraries**, `dates-peras`, `framebuffer-peras` and `random-peras`, are packed and tried with the rest; the owner approves each package or leaves it.

The first version is the workspace's, 0.7.0. Nothing is on npm yet: the account, the organization and the approval are the owner's.
