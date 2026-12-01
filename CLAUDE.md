# Working on Peras

Read at the start of every session. It holds the rules of the project and the traps already fallen into, so that they are not fallen into again. When a new trap is found, add it here the same day, and add the finding to [docs/en/findings.md](docs/en/findings.md) and its French translation.

## The project's rules

- **Report to the owner in French.** Docs are written in English first, then in French; `node scripts/check-i18n.mjs` checks that every page exists in both.
- **No dependency on another language than Rust**, not even in a benchmark. A competitor that needs an npm package or a C library is cited from its published figures, never installed.
- **A build fails on any error.** Before a commit: `cargo fmt`, `cargo clippy -D warnings`, the same two for `fuzz/` (`--manifest-path fuzz/Cargo.toml`, a workspace of its own, M014), `cargo test --workspace`, `pnpm run check` (format, lint, types, tests, translations, Markdown links, `pnpm audit` with no vulnerability), `pnpm run docs`, and the `--check` of each benchmark touched. Every commit, a commit of documentation alone included: a page changes what the docs tests compile (M021).
- **pnpm installs nothing published less than 24 hours ago** (`minimumReleaseAge`); never add an exclusion.
- **Commits** follow Conventional Commits, signed off (`git commit -s`), with the attribution lines the session gives. No model name in the repository. **A pull request's title** follows them too: the CI checks it (`conventional-title`), the local checks do not (M021).
- **Commits are authored by the owner**, who decides and signs off: in this repository, `git config user.name "Artkabis"` and `git config user.email "8205827+artkabis@users.noreply.github.com"`, set before the first commit of a session. The `Co-Authored-By` line still names who wrote the code.
- **No force push.** After a pull request is merged, merge `main` into the branch.
- **Nothing published outside the repository** (forums, social networks) without the owner.
- **Performance is shown scientifically, with a touch of poetry** (the owner, 2026-11-24), as the garden of Apeiron (decision 0013): a measure that matters is also a scene, the same journey for each option, the figures beneath it; the poetry shows what the probes measure and never decides.
- **Every decision is an improvement, never a regression** (asked by the owner on 2026-11-17). Before a decision lands, `node scripts/check-regression.mjs <the commit before it>`: every module of the benchmarks and examples built by both compilers is identical or smaller, none larger; a program that chooses what the decision brings may grow by what the decision measures and records, one that does not stays identical (the owner, 2026-11-24, M038); the compiler is no slower (median ratio at most 1.05); its size is reported, and grows only by what the decision brings. An option measured and not chosen is removed from the compiler once the decision lands, its figures kept in the decision and its code in git (r2 of decision 0032 cost every build 90 KB). A module that changes is measured by the decision's own A/B.
- **Only a measure of benchmark quality, by a method at the level of peers and of the state of the art, counts for a decision** (the owner, 2026-11-30): a measure counts toward a verdict only if it meets lines G1 to G8 of decision 0054's grid (preregistered protocol, committed script and raw rounds, builds named, machine and versions, A/A with the smallest detectable effect from three runs, 95 % intervals, order alternated and warm-up said, results checked); a public claim also needs G9 (competitors shown in full, idiomatic and for speed) and G10 (run again on another processor or engine). A measure that misses a line gives "not shown".
- **A decision compares its options by measure, not by reasoning alone** (asked by the owner on 2026-11-16). Before choosing, each serious option, the ones under "Not chosen" included, is built as a prototype where it can be, and compared on four things, registered before any measure (M003): speed (time of the operation, A/B in one process, M017), CPU load (time a core is kept busy, as decision 0012 measures it), memory and bytes shipped, and ease of writing (the same program written for each option: lines, notions to learn, errors met). An option that cannot be built is said so, with why, never ranked by a guess (M001).

## The environment

- Node: `export PATH=$(ls -d /opt/node*/bin | tail -1):$PATH`.
- Chromium: never `playwright install`; set `PERAS_CHROMIUM=/opt/pw-browsers/chromium`, or `executablePath` in a script.
- A script that imports the repository's packages runs from the repository, not from the scratchpad.
- The CI installs browsers through `scripts/install-browser.mjs`, which needs the browser's download and only tries its system packages: a job red at `Failed to install browsers` is the runner's network, not the code; read the log before saying which (F107).
- A linker that dies on `signal 7 [Bus error]` means a full disk: `df -h .`, then remove `target/debug` (M023).
- A filter on the output of `cargo test` keeps `^error` lines: a test that does not compile prints no failed result (M023).
- `pnpm audit` ignores only what `auditConfig.ignoreGhsas` in `pnpm-workspace.yaml` lists, each entry decided by the owner with the condition to remove it: GHSA-fc5q-39xc-vjpf (picomatch, development tools only, no patched version on 2026-11-17) goes once a patched picomatch is 24 hours old.
- GitHub Pages is enabled: `docs.yml` deploys the site from `main` at each merge, `/playground/`, `/stream/` and `/observatory/` with it. This container cannot reach `github.io`: read the workflow's run before saying a page is online (M005).

## Studies: the traps already fallen into

Each line is a finding of [docs/en/findings.md](docs/en/findings.md).

- **Read the code before a design says what the compiler does**: a step planned on a cost not read (M019), a decision that claimed a pass that does not exist (M020).
- **Register the protocol before any measure**, and test its definitions against a first version before registering: two rules that disagree are found by code, not by reading (M003).
- **A value that could not be measured makes a verdict undetermined**, never a hypothesis that holds (M001).
- **Check every competitor against the rules of the project** before naming it in a protocol (M004).
- **Search the repository for a competitor before saying it cannot be measured** (M049): `package.json`, the lockfile, `scripts/` and `bench/`; decision 0053 called AssemblyScript citable only, while `scripts/bench-browser.mjs` had measured it since 2026-11-10.
- **A public claim names its measure, its date and its programs, and says no more than they show** (M050): the README said Peras runs at Rust's speed from eight kernels, where whole programs give 0.79 to 1.11; a claim found wrong is corrected the day it is found, and a rule is written with the check that enforces it (decision 0054).
- **Count alike**: what is left out of one version's count is left out of every version's (M006).
- **Name the build of every version a protocol measures**, and pass it explicitly: decision 0029 compared a debug managed module with TypeScript, 4.04 times its time where production gives 2.62 (M029).
- **Compare runs by their ratios, never by their milliseconds**: a new session may get another processor; read the machine in each `results.json` (M016).
- **Decide a change by an A/B in one process, not by two profiles**: the machine drifts within a session; `node scripts/ab-data.mjs <ref>` alternates both compilers and takes the ratio round by round (M017).
- **`pnpm run check` is the last command before a commit**, after every build and test: a build rewrites the files it generates (M012).
- **A failing check stops the commit, and only the log's last lines decide it** (M028, M030, M031, M033): run the checks as `bash checks.sh` under `set -euo pipefail`, never behind a pipe nor filtered by `grep` (a pipeline's status is its last command's), with `PERAS_CHROMIUM` exported; write the output to a file and its status after it, and commit only on `tail -n 2 log | head -1 | grep -qx "all checks pass" && tail -n 1 log | grep -qx "exit 0" && git commit …`.
- **Format and lint the files touched before the whole checks** (the owner, 2026-11-30): `cargo fmt`, `cargo clippy -D warnings`, `prettier --check` and `eslint` on what changed, and a new script named in both bench READMEs, cost seconds; a full run that fails on them costs half an hour and is run again.
- **`check-regression` takes an option as an argument**, `node scripts/check-regression.mjs <ref> PERAS_PROTO_X=v`: it unsets every `PERAS_PROTO_*` of its environment, and one given there measures nothing; read the first line of its report, which names the options (M039).
- **A decision lands in the READMEs too**: linked from `README.md` and `README.fr.md`, its benchmark named in both bench READMEs, and the status of `README.md` said again when it changes what Peras can do; `pnpm run check` fails otherwise (`scripts/check-readme.mjs`, M040).
- **Measure an option's floor before building it** (the owner, 2026-11-25, M041): a program written by hand with the layout and the work the option would have the compiler produce gives its least cost in minutes; when that floor already fails the criteria, the option is not built, and the decision records the floor as its measure. Arenas and pools failed on a memory their layout showed before any prototype.
- **Measure the noise in every protocol** (M042): an A/A control, a module timed against itself in the same rounds, and the compiler's time measured twice; a threshold inside that noise decides nothing, and the protocol says so. A module identical to the reference gave 1.025, and p1's compiler 1.025 then 1.056 for the same code.
- **A floor built by adding a cost to another language is checked against what the engine already does** (M046): F229 made Rust read each array's length at every access, which V8 keeps out of Peras's loops itself, as `bounds.rs` had written; the floor promised 0.89 and decision 0049 measured 0.985. Prefer a floor measured by removing from Peras.
- **A floor is measured again in the decision's own rounds, beside the options** (M048): F229's 0.927, measured in another session on another processor, was 0.969 in decision 0051's rounds, and the margin its criterion relied on was gone; keep a floor's source in the repository (`bench/frame/plasma-floor.peras`), never in a scratchpad.
- **A version measured is checked to do its work in the page measured** (M051): decision 0052 timed E for 21 rounds while its worker never received the conversation, an empty page of 58 nodes; the same HTML had been checked in Node only. Read what each version put in the page (its nodes, its text) before a verdict, and make the harness fail a journey that does not show its work rather than time it.
- **Two changes made together are measured apart** (M043): each alone and both, when an option combines them; p4's check made once and its walk without an array were not, so neither can be credited with its gain (M013).
- **A protocol bounds memory as a ratio and in bytes**, at most 1.10 times or one page of 64 KiB more, and counts a module identical to the reference's at 1.000: a ratio alone made a fixed cost five times a one-page program's memory, and noise failed an identical module (M037).
- **Format, lint and commit before a measure**, so that the run is at a known commit; a run started on code that changes afterwards is stopped and run again (M002).
- **Nothing that uses the processor during a measure**: no build, no test. Write, read, plan. And nothing written in the repository while the checks run: they would check a tree that is no commit; write in the scratchpad (M032).
- **A build that reuses a cache must prove it rebuilt what changed.** Old sources extracted with their commit dates look older than the cache and are not recompiled; extract them dated now, or give each its own target (M009).
- **A flawed run is kept with its flaw**, archived, and its correction listed as a departure from the protocol.
- **Never say a thing is online, deployed or passing before seeing it**: read the workflow's run, not the workflow's file (M005).
- **A cancelled job is a failure, and a test is timed in the debug build the CI runs**: the Rust job stops at 20 minutes, and one test of 2,000,000 pairs took all of it unnoticed (M022).
- **A step of a plan meets the plan's criteria too**: before saying it landed, read the criteria of the decision that orders it, not only its own; decision 0021's roadmap was missed three times (M025).
- **"All checks pass" means the CI of the last commit, read on GitHub**, and locally every `--check` script of `scripts/`, not only those of the files touched: a change of defaults breaks the scripts that relied on them (M007).

## Code: the traps already fallen into

- **No bug is left aside** (the owner, 2026-11-25): every bug found, even beside other work, is recorded the same day as a finding with its reduced case, then fixed with a test that failed before; a bug that cannot be fixed at once stays an open finding, and the work under way names it (F119, F120).

- **A lowering never drops a statement in silence**: a path it cannot build reports E0900. A write through an `Rc` returned with nothing written and nothing said, `w()` gave 3 (F016); then a step and a field of an `Rc` an element holds (F018). When a new kind of place is added, read every `else { return; }` of the paths that write: assignment, step, element, method.
- **A script that writes text goes in a quoted heredoc** (`<<'EOF'`), never `<<EOF`: unquoted, the shell runs each `` `…` `` of the text as a command and writes what it prints; two lines of the roadmap lost their code that way, `.apeiron` and `parallel for` gone (M044).
- **Edit by exact, unique replacements.** Never replace a slice between two markers: one script deleted every function between `keep_before` and the end of a file. After a scripted edit, `git diff --stat` and a build.
- **The release verifier is right until proven otherwise.** When it refuses code, reduce the case to a few lines, add it as a test that fails, then fix the lowering (F001, F002).
- **A test that passes here and fails in CI is a race until proven otherwise.** Reproduce it by changing the timing (a smaller or larger workload), trace the messages, and make the code wait for an explicit signal rather than raising a timeout (F106).
- **Profile by removing, not by guessing.** A profile that adds steps one at a time can blame the step added when the cost is in what it forces (F201: `parseI32` blamed, the copies of a stored `split` guilty). Compare variants that differ by one thing, and check that an optimization is taken before crediting it with a gain. A variant that removes a step and its calls together blames the step for the calls' cost (M013).
- **The end-to-end tests use `target/release/perasc`**: `cargo build --release -p perasc` before `pnpm run e2e`, or they test the compiler as it was (M018).
- **A round trip can hide a difference**: a test that compares what a module gives back passes through the loader both ways; compare what the module computes from each input too (F217).
- **A mutation must reach what it tests** (M024): a change of the lowering alone does nothing where the checker decides, and a change of both is caught by the checker first. Put the mutation where the rule is, and see the test fail. A mutation that passes is first a gap in the tests: widen the program until it reaches the rule; doing so found a bug (M027, F013).
- **The differential test sees the passes after lowering, not lowering itself** (M026): its oracle is the lowered IR, interpreted. A mutation of the lowering passes it; one of the generator or of the interpreter fails it. What lowering computes is held by the end-to-end tests against the managed module.
- **An optimization passes the differential test before it lands** (`crates/perasc-driver/tests/differential.rs`): once with `PERAS_DIFFERENTIAL_SEEDS=2000`, and once with the optimization broken on purpose, to see the test fail (M015). Extend its generator with what the optimization touches.
- **A prototype of the runtime is tested with its own runtime, and twice**: the differential test linked TLSF as it is, and ran nothing of decision 0043's arena (M034); a prototype that keeps state between calls is called twice on one instance, with a program that reaches that state, and compared with the reference (M035).
- **"Not assigned" is not "unchanged"** (M047): a string, an array or a map changes in place through a loan, `k += "b"`; a pass that relies on a local staying the same checks that nothing names it, not only that nothing assigns it.
- **A new operation or element type is looked for wherever its neighbours are matched**: `grep` every `BinOp::Div`, every `Elem::`, every size the runtime tests. An unsigned division was taken for one that cannot stop the program (F008), bytes for lanes of four (F007), and `reverse()` knew no element of two bytes (F009).
- **Write Peras as a user would before claiming what it can do.** The frictions found that way go to the findings, with the diagnostic as evidence.

## Peras as it is today

What a program can rely on, and what it cannot yet, is in [agents/today.md](agents/today.md): read it before writing Peras or saying what it can do, and update it the day that changes.
