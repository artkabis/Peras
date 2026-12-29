# Working on Peras

Read at the start of every session. It holds the rules of the project and the traps already fallen into, so that they are not fallen into again. When a new trap is found, add it the same day to the skill it belongs to (`.claude/skills/`, below), and add the finding to [docs/en/findings.md](docs/en/findings.md) and its French translation.

## The project's rules

- **Report to the owner in French.** Docs are written in English first, then in French; `node scripts/check-i18n.mjs` checks that every page exists in both.
- **No dependency on another language than Rust**, not even in a benchmark. A competitor that needs an npm package or a C library is cited from its published figures, never installed.
- **A build fails on any error.** Before a commit: `cargo fmt`, `cargo clippy -D warnings`, the same two for `fuzz/` (`--manifest-path fuzz/Cargo.toml`, a workspace of its own, M014), `cargo test --workspace`, `pnpm run check` (format, lint, types, tests, translations, Markdown links, `pnpm audit` with no vulnerability), `pnpm run docs`, and the `--check` of each benchmark touched (`scripts/checks.sh` runs them, the benchmarks aside). Every commit, but one that changes Markdown alone (the owner, 2026-12-02, in place of M021's rule): such a commit, which touches no code, script, `.peras` or configuration, runs the docs' own checks, `prettier --check` on the files changed, `cargo test -p perasc-ir --test docs` (a page changes what the docs tests compile, M021), `node scripts/check-i18n.mjs`, `check-links.mjs`, `check-readme.mjs`, `check-size.mjs` and `pnpm run docs` (`scripts/checks-docs.sh`), under the same `set -euo pipefail` and the same reading of the log's last lines. A commit that changes GitHub workflows alone (`.github/workflows/*.yml`, the owner, 2026-12-07) runs `prettier --check` on them, which parses their YAML, a check that every action is pinned to a full commit SHA, and `check-size.mjs` (`scripts/checks-ci.sh`), the same way; the pull request's CI runs the workflows themselves. A commit that changes GitHub's language attributes alone (`linguist-*` in a `.gitattributes`, which git ignores, with Markdown or not; the owner, 2026-12-08) runs `check-size.mjs`, and the docs' own checks for its Markdown (`scripts/checks-attrs.sh`), the same way; an attribute git acts on (`text`, `eol`, `filter`, `diff`, `merge`) sends it to `scripts/checks.sh`. A commit of Peras's tools that does not touch the language (`create-peras`, the playground, the editor extension; the owner, 2026-12-11: the standard tests only when the language is touched) runs `perasc` built for release, the plugins' end-to-end tests, `pnpm run docs`, `pnpm run check`, and the docs' test when Markdown changed (`scripts/checks-tools.sh`), the same way; each benchmark script it touches runs its `--check` there, and `create-peras` its own (`bench-create.mjs`), whose template's `.peras` is an example, not the language; a change of what npm would give runs `scripts/npm-trial.mjs`, the packages installed and used as a stranger does (M113); a change of the crates, `fuzz/`, Cargo's files, a folder of `bench/`, another `.peras` or `.apeiron`, a `.rs` or a `.wat` sends it to `scripts/checks.sh`.
- **The version follows the roadmap** (the owner, 2026-12-02, decision 0063): `0.N.x`, N the phases of the roadmap that are done; the day a phase is marked done, N goes up, with a changelog entry; `scripts/check-version.mjs` fails otherwise. Only N may break a program; the last number only fixes. On npm, `latest` takes versions cut by hand, `next` the pre-releases from `main` (`0.N+1.0-next.<date>`); nothing is tagged or published without the owner.
- **pnpm installs nothing published less than 24 hours ago** (`minimumReleaseAge`); never add an exclusion.
- **Commits** follow Conventional Commits, signed off (`git commit -s`), with the attribution lines the session gives. No model name in the repository. **A pull request's title** follows them too: the CI checks it (`conventional-title`), the local checks do not (M021).
- **Commits are authored by the owner**, who decides and signs off: in this repository, `git config user.name "Artkabis"` and `git config user.email "8205827+artkabis@users.noreply.github.com"`, set before the first commit of a session. The `Co-Authored-By` line still names who wrote the code.
- **No force push.** After a pull request is merged, merge `main` into the branch.
- **Nothing published outside the repository** (forums, social networks) without the owner.
- **Performance is shown scientifically, with a touch of poetry** (the owner, 2026-11-24), as the garden of Apeiron (decision 0013): a measure that matters is also a scene, the same journey for each option, the figures beneath it; the poetry shows what the probes measure and never decides.
- **Every decision is an improvement, never a regression** (asked by the owner on 2026-11-17). Before a decision lands, `node scripts/check-regression.mjs <the commit before it>`: every module of the benchmarks and examples built by both compilers is identical or smaller, none larger; a program that chooses what the decision brings may grow by what the decision measures and records, one that does not stays identical (the owner, 2026-11-24, M038); the compiler is no slower (median ratio at most 1.05); its size is reported, and grows only by what the decision brings. An option measured and not chosen is removed from the compiler once the decision lands, its figures kept in the decision and its code in git (r2 of decision 0032 cost every build 90 KB). A module that changes is measured by the decision's own A/B.
- **The compiler's size is checked at every commit** (the owner, 2026-12-16, "On ne peut plus laisser ce genre d'oubli"; finding M078): `scripts/check-compiler-size.mjs`, in `scripts/checks.sh` and `scripts/checks-tools.sh`, fails on a growth over 4 KiB from `scripts/compiler-size.json` until it is measured, reduced where it can be, and recorded against an open finding (`--record F…`); a prototype's size is watched commit by commit, never only when its decision lands. Upstream (the owner, 2026-12-16, "gérer ceci en amont"): a protocol gives each option that touches the compiler a budget of bytes, estimated by building a skeleton (M069), before any prototype, and the hook `size.mjs` tells the size at each release build.
- **A cost accepted is an open finding, and the findings are asked before an optimization** (the owner, 2026-12-02): a growth the owner accepts as a feature's price (F231) is entered as an open finding with what to measure to come back to it, never as a note; before work on the compiler's size, speed or memory, `node scripts/findings.mjs <words>` lists the open findings that hold them.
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
- GitHub Pages is enabled: `docs.yml` deploys the site from `main` at each merge, `/playground/`, `/stream/`, `/observatory/`, `/game/` and `/infinities/` with it. Before saying a page is online, read that workflow's run, then open the page itself (M005, M088: GitHub deploys the bare repository first, a minute and a half before).

## Where to look first

Ask before reading; each answers in a few lines what a page would take thousands of tokens to give:

- `node scripts/decisions.mjs <words>`: each decision's title and status, its verdict; `--body` searches their text.
- `node scripts/findings.mjs <words>`: the open findings (`--all` for every one), the traps and bugs already met.
- `node scripts/ideas.mjs <words>`: the owner's ideas still alive, open, waiting for the owner or planned (`--all` for every one).
- `node scripts/gaps.mjs <words>`: what a developer coming from TypeScript still misses (syntax, globals, methods), each asked of the compiler itself, with the decision or idea that holds it.
- `node scripts/map.mjs`: each crate, package and script, its role and its largest files.
- `agents/today.md`: what a Peras program can rely on today.

## Skills: load the one that fits before the work

The traps already fallen into are kept in skills of this repository (`.claude/skills/`), loaded when their work begins, not read at every turn (the owner, 2026-12-07). Loading the one that fits is a rule:

- `peras-commit`: before every commit and push, and before saying anything passes or is online (the checks, `scripts/checks.sh`, `scripts/checks-docs.sh` and `scripts/checks-ci.sh`, the log, the message).
- `peras-decision`: before registering a protocol or landing a decision, and before saying a step of a plan is done.
- `peras-measure`: before any protocol, benchmark, A/B, prototype, floor, figure or verdict.
- `peras-compiler`: before changing a crate, adding an operation or a type, or claiming what Peras can do.
- `peras-ideas`: when the owner proposes or asks about something Peras does not do yet, when a conversation reaches such an idea, and before answering "what next". **An idea is written in `docs/en/ideas.md` and its translation the turn it is said** (the owner, 2026-12-07): a conversation's context is summarized and loses it otherwise.

Two hooks of Claude's sessions run in every session (`.claude/hooks/README.md`, not Peras's docs): before a commit, a push, a measure, the checks, a script, a test, a decision, a claim or a finding, one line cites the lessons of that moment, once until the next summary; after a shell command, an output over 2,000 characters is cut to its ends, the whole kept in the file it names. A session starts prepared by `.claude/hooks/session-start.sh`: the owner as git author, Node and Chromium on every command, the JavaScript dependencies installed when a manifest changed, and one line, at each start and after each summary of the context, that counts the ideas still alive.

## Bugs

- **No bug is left aside** (the owner, 2026-11-25): every bug found, even beside other work, is recorded the same day as a finding with its reduced case, then fixed with a test that failed before; a bug that cannot be fixed at once stays an open finding, and the work under way names it (F119, F120).

## Peras as it is today

What a program can rely on, and what it cannot yet, is in [agents/today.md](agents/today.md): read it before writing Peras or saying what it can do, and update it the day that changes.
