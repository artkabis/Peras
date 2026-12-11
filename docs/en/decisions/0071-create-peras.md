# 0071: `create-peras`, a project in one command

_French translation: [../../fr/decisions/0071-create-peras.md](../../fr/decisions/0071-create-peras.md)._

_Status: protocol registered on 2026-12-11, before any prototype and any measure, as the rule of the project asks. It is the item `create-peras` of phase 7 of the [roadmap](../reference/roadmap.md), started by the owner on 2026-12-11 ("Finissons la phase 7"). Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## What is asked

The roadmap: "`create-peras`, to start a project in one command". The spec's criterion for its integration step: "`pnpm create peras` produces a project that builds, tests and passes the audits" ([spec](../spec.md)). Decision 0061 lists `create-peras` among the commands the editor extension will run.

## What Peras has today, read before writing this (findings M019, M020)

- **`packages/create-peras`** holds a `package.json` and nothing else: "Arrives with the integration milestone".
- **A project by hand** is [getting started](../guide/getting-started.md)'s path, or a copy of `examples/fib`: a `package.json` with `vite` and `vite-plugin-peras`, a `vite.config.ts` that names `perasc`, a `tsconfig.json` with `allowArbitraryExtensions`, an `index.html`, a `src/main.ts`, a `.peras` file; for tests, `vitest`, `vitest-peras` and a `vitest.config.ts` ([tests](../guide/tests.md)). Seven files before a line of Peras.
- **Nothing is published on npm** (the packages are `private`; decision 0062, `perasc` through npm, is registered and not measured). A user builds `perasc` from the repository and the packages come from it. `create-peras` cannot change that; it writes a project that works with `perasc` on the `PATH` or named by `PERASC`, and with the packages from the repository until they are published, which stays the owner's.

## What a user has without it (finding M053)

`examples/fib` copied by hand and changed: its paths into the repository (`../../target/release/perasc`, `workspace:*`) rewritten, its test setup added. The unit a user meets: the files written by hand and the commands typed before `vite build` and `vitest run` pass.

## The options

- **c1, a template folder**: the project's files kept as files in `packages/create-peras/template/`, copied by a script of Node's own modules alone, a few names replaced (the project's name, where `perasc` and the packages are found). The template is formatted, linted and type-checked by the repository's own checks like any other file.
- **c2, the files written by the script**: one `index.mjs` holding each file's text as a string; nothing to copy, the package one file.
- **Not built, said now**: a template fetched from GitHub at each run, as `degit` does (a network call at each project, and a dependency on GitHub the repository does not otherwise have); a prompt asking questions (a framework, TypeScript or not): one project, the one the guide describes, until a user asks for another.

Both options write the same project:

- `package.json` (`dev`, `build`, `test`, `check` scripts; `vite`, `vitest`, `typescript`, `vite-plugin-peras`, `vitest-peras`), `vite.config.ts`, `vitest.config.ts`, `tsconfig.json`, `index.html`, `src/main.ts`, `src/hello.peras` with an exported function and a `test` block, `pnpm-workspace.yaml` carrying the repository's rule, nothing installed that was published less than 24 hours ago (`minimumReleaseAge: 1440`), `.gitignore`, `README.md` saying how to run it. The versions of `vite`, `vitest` and `typescript` are the repository's, exact.
- The packages from the repository by `--from <path to the repository>`, written as `link:` dependencies, until they are published; `perasc` from `PERASC`, then the repository's `target/release/perasc` when `--from` is given, then the `PATH`.

## What is measured, registered now

A committed script, `scripts/bench-create.mjs`, at a named commit, writing `packages/create-peras/RESULTS.md` and its raw rounds:

1. **Correctness, the spec's criterion, before any time**: for each option, a project written into `target/`, then `pnpm install --prefer-offline` (the packages from the store the repository already filled, the registry read for their metadata alone: `--offline` was tried on 2026-12-11 and fails without it, `ERR_PNPM_NO_OFFLINE_META`), `pnpm run build` (`vite build`, the `.peras` compiled), `pnpm run test` (`vitest run`, the `test` block run and passing), `tsc --noEmit`, and `pnpm audit` with no vulnerability; the page built is opened in Chromium and shows the function's result.
2. **Speed**: the time from the command to the files written, both options alternating, 21 rounds, an A/A beside them (the same option twice); and the time of the whole path, from the command to `vite build` done, once per option, reported, deciding nothing (the install dominates it).
3. **CPU load**: CPU over wall time of the command.
4. **Bytes**: the package's files, raw and gzipped, what `pnpm pack` would ship; the project written, its files and bytes.
5. **Ease**: for the user, the commands typed and the files written by hand from nothing to a passing build and test, against the baseline; for the repository, the lines of each option and whether its template is checked by the repository's checks (formatted, linted, type-checked).

## The criteria, registered now

An option is kept when:

- the spec's criterion holds: its project builds, its test passes, it type-checks and its audit is clean, and its page shows the result in Chromium;
- the command takes at most 1 s on this machine (a user's wait; both options are expected far under it, and the bound only fails a mistake);
- the package is at most 64 KiB raw;
- a user types at most two commands before the build and the test pass, the install included, and writes no file by hand.

Of the options kept, the one whose template the repository's checks reach (c1, if it holds), since a template that is not checked breaks unseen when the packages change; then the smaller package. A difference of time inside the A/A's noise decides nothing.

## What this cannot show, said now

- **Nothing is published**: the project is tested with the packages linked from the repository and `pnpm install --prefer-offline`; what a user gets from npm is decision 0062's and the owner's.
- **One machine, Linux**: Windows paths and `pnpm create` from npm are not run.
- **The language is not touched**: no crate, no module of Peras changes; the regression check of the compiler has nothing to compare, and its line is said not to apply.

## Record

Nothing measured yet.
