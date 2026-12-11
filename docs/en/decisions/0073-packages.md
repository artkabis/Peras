# 0073: Packages

_French translation: [../../fr/decisions/0073-packages.md](../../fr/decisions/0073-packages.md)._

_Status: protocol registered on 2026-12-11, before any prototype and any measure, as the rule of the project asks. It is the last item of phase 5 of the [roadmap](../reference/roadmap.md), "Packages: a manifest, versions, a registry", chosen by the owner on 2026-12-11 as the next work. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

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

Nothing measured yet.
