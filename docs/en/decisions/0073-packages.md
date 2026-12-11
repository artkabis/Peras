# 0073: Packages

_French translation: [../../fr/decisions/0073-packages.md](../../fr/decisions/0073-packages.md)._

_Status: protocol registered on 2026-12-11, before any prototype and any measure, as the rule of the project asks; prototypes p1, p2 and p3 built and measured on 2026-12-11; **p1 landed on 2026-12-11**, chosen by the rule and by the owner, p2 and p3 removed ([the verdict](#the-verdict-2026-12-11)). It is the last item of phase 5 of the [roadmap](../reference/roadmap.md), "Packages: a manifest, versions, a registry", chosen by the owner on 2026-12-11 as the next work. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## What is asked

The roadmap's phase 5 ends with "Packages: a manifest, versions, a registry". Once it lands, phase 5 is done and the version becomes 0.5.0 ([decision 0063](0063-versions.md)). What it is for: code written in Peras by one project, used by another, without copying its files.

## What Peras has today, read before writing this (findings M019, M020)

- **An owned module imports only from its own folder or below.** `import_path` in `crates/perasc-driver/src/lib.rs` accepts `./x.peras` and `./lib/x.peras`, never `../`, an absolute path or a bare name such as `"geometry"`. Every `.peras` file a build reaches is compiled into one WebAssembly module, with one memory and one allocator, cycles refused (`E0250`, [decision 0022](0022-owned-modules.md)).
- **What crosses files**: functions, structures and enumerations with their methods, generic structures and enumerations made again in the importing file ([decision 0059](0059-generics-and-methods-across-files.md), steps a and b); not yet a generic function (step c, to come), which a package of generic helpers would need.
- **A managed module** (`.apeiron`) compiles to JavaScript; its imports of JavaScript packages are Vite's, resolved by Node's rules. Its imports of `.peras` files follow the same `./` rule.
- **The tools follow the graph**: `perasc build --json` lists the files a module was built from, `vite-plugin-peras` watches them, and `perasc serve` answers the editor across them ([decision 0042](0042-queries.md), [decision 0061](0061-an-open-editor-extension.md)).
- **`perasc` itself is not on npm yet** ([decision 0062](0062-perasc-through-npm.md), protocol registered, nothing measured); a project from `create-peras` finds it on the `PATH` ([decision 0071](0071-create-peras.md)).
- **The repository's own rules on dependencies**: `minimumReleaseAge` of 24 hours, `pnpm audit` with no vulnerability, no script run at install (decision 0062's bound B-4). A package system for Peras is judged against them too.

## The baseline (M053)

What a user does without it, **p0**: copy the library's `.peras` files into a folder under the importing file (`./vendor/geometry/…`), update them by hand, and know their version only from a note. This is the only way today, since `../` is refused. Every criterion compares with p0, in the units the user meets: commands typed, files written, seconds before the build, bytes.

## What others do, from their documentation as this session knows it (to be checked against their pages before any public claim, M050)

- **npm (JavaScript)**: `package.json` names the package, its version and its dependencies by semver ranges; a lockfile pins what is installed; the registry is npmjs.com. A package says which files it exposes with `exports`. Install scripts run by default in npm and not in pnpm 10, which asks before running them.
- **Cargo (Rust)**: `Cargo.toml` and `Cargo.lock`; crates.io's index is a git repository, then a sparse index over HTTP; a crate is published as its source and compiled by each user. Two major versions of one crate can live in one build, and their types are different types.
- **Go modules**: the import path is the repository's URL, versions are git tags, `go.sum` records each module's hash, and a public checksum database checks them; no central registry is needed, a proxy caches.
- **JSR (Deno, TypeScript)**: a registry of TypeScript sources, each package scoped (`@scope/name`), its versions immutable, published with provenance from CI.
- **Zig**: `build.zig.zon` names each dependency by a URL and the hash of its content; there is no registry.

What they share, and what Peras takes from all of them whatever the option: **a package is published as its source** (Peras compiles every file of a build into one module, so a package cannot be shipped prebuilt), **its version is immutable once published**, and **what is installed is pinned by a hash** in a lockfile.

## What every option keeps, fixed now

1. **The syntax.** `import { Vec2, length } from "geometry";` for the package's entry file, `import { … } from "geometry/shapes.peras";` for another of its files, as a TypeScript user writes a bare import. The relative imports of decision 0022 do not change.
2. **One build, one module.** A package's files are compiled into the importing build's module, as the project's own files are, checked against the signatures they export; nothing new crosses a boundary.
3. **A package exposes what its entry exports.** A file of a package another package does not name is not reachable from outside it.
4. **No code runs at install**, nothing is fetched by the compiler during a build: resolving is a step of its own, `build` reads what is on disk.
5. **Managed packages**: a package may hold `.apeiron` files too; how a managed module imports them is the same bare import, resolved the same way. The prototypes build owned packages first; managed ones are measured on the same project once the owned case works.

## The options, each built as a prototype

- **p1, npm is the registry.** A Peras package is an npm package: its `package.json` gains a field `"peras": "./src/index.peras"` (its entry), its files are listed in `files`, its versions are npm's, its lockfile is the package manager's. `perasc` resolves a bare import by Node's rules, walking up `node_modules` from the importing file, following pnpm's links. Installing is `pnpm add geometry`; the repository's rules (`minimumReleaseAge`, audit, provenance) apply as they are.
- **p2, a manifest and an index of Peras's own.** A `peras.toml` names the package and its dependencies by semver ranges; `perasc add`, `perasc resolve` write `peras.lock` with each version and hash, and fetch the sources into a cache. The index is a git repository of one file per package (Cargo's first form), read and checked by `perasc`, written in Rust; the archives are signed and checked as decision 0062's option E describes.
- **p3, no registry: a repository and a tag.** As Go and Zig: a dependency is named by its repository and a version tag in `peras.toml`, its content hash recorded in `peras.lock`; `perasc resolve` fetches it with `git` into a cache. Nothing to host; trust rests on the hash.

Two questions are answered by the prototypes for each option, not decided now:

- **Two versions of one package in one build** (a project needs `geometry@2`, one of its packages `geometry@1`): either both are compiled, their types different, as Cargo does; or the build is refused with the path to each, as Go's minimal version selection avoids by choosing one. The prototype builds the case and the decision reports what each option gives.
- **A generic function exported by a package**: it needs decision 0059's step (c). The measured project uses generic structures (step b, landed) and no generic function; if a prototype shows a package cannot be useful without one, step (c) comes first and the decision says so.

## Not built, and why

- **JSR as the registry**: it publishes JavaScript and TypeScript and checks what it is given against them; `.peras` sources are neither. Said here so that its absence is a choice; looked at again if JSR opens to other languages.
- **Packages shipped prebuilt, a `.wasm` each**: each would have its own memory and allocator, and every structure or string passed to it would be copied across a boundary, what decision 0022 refused between files for the same reason.

## Hard bounds, checked first

An option that misses one is out, whatever it brings:

- **B-1, the same module.** A project built with its packages gives, byte for byte, the module the same project gives with the packages' files copied in (p0). A package changes where files come from, not what is compiled.
- **B-2, nothing changes for a program without packages.** `node scripts/check-regression.mjs` against the commit before: every module of the benchmarks and examples identical, the compiler no slower (median ratio at most 1.05), its size reported and grown only by what the option brings.
- **B-3, nothing published to measure.** The registry of each option is local: tarballs from `pnpm pack` installed from files for p1, an index and archives in a folder for p2, bare git repositories on disk for p3. Publishing anything is the owner's.
- **B-4, the security of what is installed.** No script run at install, nothing fetched during a build, every package pinned by a hash its lockfile records and checked when it is read; a package whose hash differs is refused with both hashes. Each check is written with Rust or Node alone.
- **B-5, the rules of the repository.** `pnpm audit` with no vulnerability; no dependency of another language than Rust added to `perasc`; `minimumReleaseAge` kept, never excluded.

## Criteria, registered before any measure

On one project, written once for every option and for p0: an application of three files that imports **three packages**, `geometry` (structures with methods and a generic structure), `palette` (enumerations and functions) and `scene`, which itself depends on `geometry`. A fourth package, `geometry@1`, is required by `scene` in a second variant of the project, for the question of two versions.

1. **Speed.**
   - The time of `perasc build` on the project, each option against p0, alternated in one process, 21 rounds, three runs, with an A/A of p0 against itself (finding M017); bound: at most 1.05 of p0, where only resolving a bare import differs.
   - The time to make the project ready from nothing (resolve, fetch from the local registry, first build), and after one package's version changes; reported in seconds beside p0's copy by hand, which is timed as the commands a user types.
2. **CPU load.** The time a core is kept busy by resolving and building, measured as decision 0012 measures it, each option against p0.
3. **Memory and bytes.**
   - `perasc`'s peak resident memory on the build, against p0; bound: at most 1.10 times or 1 MiB more.
   - The module's bytes: identical to p0 (B-1).
   - What is installed on disk for the project, and what `perasc` grows by for the option (its binary's bytes).
4. **Ease of writing and of use**, the same project for each option: the commands typed from an empty folder to a built project; the files written by hand; the notions a TypeScript developer must learn that npm did not teach them; the errors met, each with its message, for five mistakes: a package not installed, a name the package does not export, a file of a package it does not expose, a hash that differs, and two versions of one package.
5. **The tools.** `perasc build --json` lists a package's files, `vite-plugin-peras` rebuilds when one changes, and the editor's definition of an imported name opens the package's file; each checked by a script for each option.

The noise: an A/A for every timed ratio; a bound inside the A/A's interval decides nothing, and the decision says so (M042, M054). The measures meet lines G1 to G8 of [decision 0054](0054-method-of-the-benchmarks.md), the script and its raw rounds committed beside the results (`scripts/bench-packages.mjs`, `bench/packages/`).

## How the option is chosen, registered now

Among the options that hold every bound: the one a TypeScript developer uses with the fewest new notions and commands (criterion 4), then, if two are equal there, the one whose speed and bytes are best, then the one that adds the least to `perasc`. If no option holds the bounds, nothing lands and the decision says why. The owner decides between options the rule leaves equal.

## Record

### What was built (commit `fdbf7ae`)

- **One place in the compiler.** `import_path` of `perasc-driver` gave `None` for every name that did not start with `./`; a bare name now goes to `packages.rs`, which splits it into the package and the file asked of it (`"geometry"`, `"geometry/shapes.peras"`), finds the package and returns the file it exposes. `build`, `check`, `build --json` and `perasc serve` all go through `import_path`, so each follows a package without a line of its own.
- **p1**: the package is found as Node finds one, in the `node_modules` of the importing file's folder or of a folder above it, from the file's real path, so that pnpm's links lead a package to the versions it asked for; its `package.json` lists what it exposes under `"peras"`, one entry or a map from `"."` and `"./shapes.peras"` to its files. Installing is pnpm's.
- **p2 and p3**: `perasc add`, `perasc resolve` and, for p2, `perasc publish`; `peras.toml` (written by `perasc add`), `peras.lock`, each package under `.peras/packages/name@version/`; p2 read an index of a JSON line per version and uncompressed archives from a folder, p3 cloned a tag with `git`. SHA-256, an archive reader and writer and the part of TOML a manifest uses were written in Rust, with no crate added: 1,033 lines for p2 and p3 together (tests included), where p1 is 144.
- **Errors.** A package not found and a file a package does not expose are `E0244`, with what installs it.
- **The project** of `bench/packages/`: an application of three files importing `geometry` 2.0.0 (structures with methods, a generic structure, a second file `shapes.peras`), `palette` 1.0.0 (an enumeration and functions) and `scene` 2.0.0, which imports `geometry`; its variant asks `scene` 1.0.0, which imports `geometry` 1.0.0, beside the project's `geometry` 2.0.0. Every registry is local (B-3): a server of the script for npm, a folder for p2, bare repositories for p3.

### The bounds

- **B-1, the same module**: every option builds the project, and its variant, into the bytes p0 gives with the files copied by hand, 1,407 and 1,514 bytes.
- **B-2**: `check-regression` against `eff0cad`: every one of the 406 modules identical (0 larger, 0 smaller, 0 changed; 170 refused by both, as written), the compiler's time 1.002 of its time before (median of 11 rounds, 0.952 to 1.108), the compiler 5,215,520 → 5,241,392 bytes (+25,872, +0.5 %), the cost of p1's resolution and its messages, kept open as F336.
- **B-3**: nothing published; npm's registry served by the script on 127.0.0.1, the others folders.
- **B-4**: no script runs at install (no package of the project has one, and pnpm runs none it has not been allowed to); nothing is fetched by a build. A package whose files changed under the same version is refused: pnpm by the integrity its lockfile holds (`ERR_PNPM_TARBALL_INTEGRITY`), p2 and p3 by the hash `peras.lock` holds, p3 also when the tag is moved.
- **B-5**: `pnpm audit` clean; no dependency added to `perasc` (`serde_json` was already in it); `minimumReleaseAge` kept, the script's registry dating its versions 2026-12-01.

### The measure (three runs of 21 rounds, `bench/packages/run-1` to `run-3`)

Intel Xeon at 2.10 GHz, 4 cores, Node 24.22.3, pnpm 12.16.1. A build of the project takes about 8 ms, most of it the process starting.

| Ratio to p0 (95 %) | Run 1                  | Run 2                  | Run 3                  |
| ------------------ | ---------------------- | ---------------------- | ---------------------- |
| p0 again (A/A)     | 1.026 (0.924 to 1.075) | 0.994 (0.912 to 1.106) | 0.945 (0.889 to 1.001) |
| p1                 | 1.067 (0.997 to 1.118) | 1.014 (0.913 to 1.111) | 1.023 (0.944 to 1.095) |
| p2                 | 1.038 (0.998 to 1.116) | 1.087 (1.013 to 1.219) | 1.015 (0.924 to 1.139) |
| p3                 | 1.030 (0.938 to 1.119) | 0.994 (0.944 to 1.041) | 0.974 (0.868 to 1.069) |

- **Speed.** The A/A's interval is about ±10 %: the bound of 1.05 lies inside it and decides nothing (M042, M054). No option is above it in all three runs; each is above it once at most.
- **CPU**, from a cgroup each build runs in: the same picture, every ratio between 0.99 and 1.10, inside the A/A's interval.
- **Memory**, the cgroup's peak: 1.76 to 1.96 MiB for every version, p0 included, far inside 1.10 times or 1 MiB more.
- **Ready**, the median of the three runs: from an empty folder p1 takes about 0.5 s (pnpm), p2 12 ms, p3 150 ms; after `palette` goes from 1.0.0 to 1.1.0, 0.5 s, 10 ms and 60 ms. p2 reads its registry from a folder on the same disk, with no network.
- **On the disk**: 11.7 KB for p1 (`node_modules` and pnpm's store), 2.2 KB for p2 and p3, 1.9 KB for p0's copies.
- **Ease**, the same project. p0: copy five files, edit five imports, and `scene`'s file moved to `vendor/` itself, since a file cannot import `../`. p1: `pnpm add geometry palette scene`, the one notion new to a TypeScript developer the `"peras"` field of a package's `package.json`. p2: `perasc add geometry palette scene`, and `peras.toml`, `peras.lock`, `perasc add`, `perasc resolve` and a registry of Peras's own to learn. p3: `perasc add` with each repository and tag, the same files, and tags as versions. The errors read the same in all three, but the command they give.
- **Tools.** `build --json` lists the packages' files, which `vite-plugin-peras` watches; `perasc serve` answers the definition of `Vec2` with the package's file. Both alike in the three options.
- **Two versions.** In every option, `geometry` 1.0.0 and 2.0.0 are compiled side by side, as two types, as Cargo does; the module is p0's with both copied.

### Departures from the protocol

1. p2's archives are not signed: the index holds each archive's SHA-256, and the lock each package's; signing (decision 0062, E) and an HTTPS client were not built, their costs not measured. p2's registry is a folder, which favours its time to be ready.
2. p3 needs `git` on the user's machine.
3. The peak of memory is the cgroup v1's `memory.max_usage_in_bytes`, which counts the page cache the build reads, not the resident memory alone.
4. Vite's rebuild is checked through `build --json`'s `inputs`, which the plugin watches, not by running Vite.
5. The prototypes' hints were in English in both languages; p1's are now in the catalogues of both.
6. The project starts from `palette` 1.0.0 in every option, typed `palette@1.0.0`, so that its module is p0's; 1.1.0 serves the change of version.

## The verdict (2026-12-11)

Every option holds every bound, and speed, CPU and memory do not tell them apart: each is inside the noise of p0 against itself. The rule's first criterion decides: **p1** asks a TypeScript developer one new notion, the `"peras"` field, and a command already known, `pnpm add`; p2 and p3 each ask a manifest, a lock, two commands and a registry or tags of their own. p1 also keeps what the repository asks of every dependency (`minimumReleaseAge`, `pnpm audit`, the integrity pnpm checks) without Peras writing it again. The owner chose p1 on 2026-12-11.

p2 and p3 are removed from the compiler: their code is in git at `fdbf7ae`, their figures above and in `bench/packages/run-1` to `run-3`. `scripts/bench-packages.mjs` keeps p0 and p1, its `--check` the bounds. Phase 5 of the roadmap is done: the version becomes 0.5.0 ([decision 0063](0063-versions.md)).

What comes next, not in this decision: a package that exports a generic function waits for step (c) of [decision 0059](0059-generics-and-methods-across-files.md); a managed module (`.apeiron`) importing a package of Peras is not resolved yet, Vite resolving its bare imports as JavaScript; publishing `perasc` itself on npm is [decision 0062](0062-perasc-through-npm.md).
