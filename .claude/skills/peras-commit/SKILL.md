---
name: peras-commit
description: Commit and push in the Peras repository - run the right checks, read their log, write the message, push, and read the CI. Load before every commit, every push and before saying that anything passes or is online.
---

# Committing in Peras

The rules are in `CLAUDE.md` (commits, the owner as author, no force push); this is how they are carried out, and the traps already fallen into on the way.

## The procedure

1. Format and lint what changed first (seconds): `cargo fmt`, `cargo clippy -D warnings` for Rust; `pnpm exec prettier --write` then `--check`, and `pnpm exec eslint` on the scripts touched.
2. Choose the lane:
   - Markdown alone (no code, script, `.peras` or configuration): `bash scripts/checks-docs.sh`, which exits 3 if anything else changed;
   - GitHub workflows alone (`.github/workflows/*.yml`, nothing else): `bash scripts/checks-ci.sh`, which exits 3 if anything else changed (the owner, 2026-12-07: a workflow is not Peras, half an hour of checks for it revisits code that did not change);
   - GitHub's language attributes alone (`linguist-*` in a `.gitattributes`, Markdown beside them or not): `bash scripts/checks-attrs.sh`, which exits 3 if anything else changed or a `.gitattributes` sets an attribute git acts on, such as `text`, `eol` or `filter` (the owner, 2026-12-08: git ignores `linguist-*`, and the full checks for a line GitHub's language bar alone reads revisit code that did not change);
   - Peras's tools that do not touch the language (`create-peras`, the playground, the editor extension, the packages around `perasc`): `bash scripts/checks-tools.sh`, which exits 3 if a crate, `fuzz/`, Cargo's files, a folder of `bench/`, a `.peras` (but create-peras's template's example), `.apeiron`, `.rs` or `.wat` changed (the owner, 2026-12-11: the standard tests only when the language is touched); it builds `perasc` for release, runs `pnpm run docs`, `pnpm run check`, the docs' test when Markdown changed, and the `--check` of each benchmark script touched, `bench-create.mjs` for `create-peras`;
   - anything else: `bash scripts/checks.sh`, plus the `--check` of each benchmark touched.
3. Run it into a log, never behind a pipe, and nothing written in the repository while it runs:
   `bash scripts/checks.sh > "$LOG" 2>&1; echo "exit $?" >> "$LOG"` (the log in the scratchpad; run it in the background and wait for its end).
4. Commit only on the log's last lines:
   `tail -n 2 "$LOG" | head -1 | grep -qx "all checks pass" && tail -n 1 "$LOG" | grep -qx "exit 0" && git commit -s -F - <<'EOF' … EOF`
   The message: Conventional Commits, a body saying why, then the attribution lines the session gives. No model name in the repository.
5. `git add` names each file; never `git add -A` a file not read (M052).
6. Push to the session's branch, `git push origin <branch>`. A pull request's title follows Conventional Commits too (`conventional-title` in CI). The branch may have one the session did not open: ask GitHub, `gh api 'repos/artkabis/Peras/pulls?state=open&head=artkabis:<branch>'`, and read its checks (M105).
7. "Passes" or "online" is said only after reading the CI of the last commit on GitHub (`gh api repos/artkabis/Peras/commits/<sha>/check-runs`).

## Traps already fallen into

- **`pnpm run check` is the last command before a commit**, after every build and test: a build rewrites the files it generates (M012).
- **A failing check stops the commit, and only the log's last lines decide it** (M028, M030, M031, M033): run the checks as `bash checks.sh` under `set -euo pipefail`, never behind a pipe nor filtered by `grep` (a pipeline's status is its last command's), with `PERAS_CHROMIUM` exported; write the output to a file and its status after it, and commit only on `tail -n 2 log | head -1 | grep -qx "all checks pass" && tail -n 1 log | grep -qx "exit 0" && git commit …`.
- **A lane's refusal is a failure** (M079): `scripts/checks-docs.sh` exits 3 when a file it does not cover changed (`scripts/compiler-size.json`, a script), and a commit chained after it with `;` went out unchecked on 2026-12-22. Gate a commit on the log's last two lines, `all checks pass` then `exit 0`, never on the command's place in a line; a change of anything but Markdown runs `scripts/checks.sh`.
- **Format and lint the files touched before the whole checks** (the owner, 2026-11-30): `cargo fmt`, `cargo clippy -D warnings`, `prettier --check` and `eslint` on what changed, and a new script named in both bench READMEs, cost seconds; a full run that fails on them costs half an hour and is run again.
- **Read the size of every file a commit adds** (M052): 12 MB of raw rounds were pushed, and a push stays in history. The repository keeps figures, not every list of a run (those stay in `target/`); `scripts/check-size.mjs` fails over 1 MiB; never `git add -A` a file not read, and an ignore entry is not a check.
- **Never say a thing is online, deployed or passing before seeing it**: read the workflow's run, not the workflow's file (M005).
- **A cancelled job is a failure, and a test is timed in the debug build the CI runs**: the Rust job stops at 20 minutes, and one test of 2,000,000 pairs took all of it unnoticed (M022).
- **An end-to-end test that draws in three dimensions is run on one core before it is pushed** (M087): `taskset -c 0 pnpm exec vitest run --config vitest.e2e.config.ts <folder>`, each test within half its limit; GitHub's machines have no graphics card, and two tests of 12 and 16 seconds here ran out of 120 there. Draw fewer points where words are read, and stop the page's frames before its picture is taken.
- **"All checks pass" means the CI of the last commit, read on GitHub**, and locally every `--check` script of `scripts/`, not only those of the files touched: a change of defaults breaks the scripts that relied on them (M007).
- **A change of what a command of `perasc` reports runs the `--check` of every benchmark that calls it** (M065): `grep -l '"check"' scripts/*.mjs` for `check`, the same for `build` or `serve`; F120's fix made `check` report E0241 on a file `bench-query.mjs` required clean, and the CI failed on the next push.
- **A fix can leave a check of the benchmarks behind** (M105): decision 0093 ended F319's leak, which `bench-strings.mjs` had in the count it expected, and the CI said so twice, unread. Before a finding is closed, `grep -rn F… scripts bench`; a change of what `perasc` writes runs every `--check` of the CI's end-to-end job, 36 seconds three at a time.
- **A measure that follows a commit is chained to it by `&&`, never by `;`** (M062): a failed gate skipped the commit and still started decision 0065's runs on a tree that was no commit; and a probe's results go under `--out` beside its runs, never the script's default folder, which no check formats.
- **A results file changed changes the observatory's map** (M076): `docs/assets/observatory-map.*.svg` are built from the results; run `node scripts/observatory-map.mjs` and commit the maps with the results (`scripts/checks.sh` now checks them, as the CI does). It changes the pages that show it too: their end-to-end tests read the record, never a figure typed, and `scripts/checks.sh` runs them when a `results.json` changes (M112).
- **The compiler's size fails the checks when it grows over 4 KiB** (M078): `scripts/check-compiler-size.mjs` compares the compiler built with `scripts/compiler-size.json`; a prototype is weighed at each commit, and a growth kept is recorded against an open finding, `node scripts/check-compiler-size.mjs --record F…`, never left for the decision's end (decision 0078's vectors cost 135,000 bytes unseen over four commits).
- **A fix that changes the code a program carries is compared before its commit, as a decision is** (M121): twenty-five fixes passed every check, and `node scripts/check-regression.mjs <the last merge>`, three minutes, found only once the pull request was open that two of them made 13 modules larger that do not meet the bug (F467).
- Nothing is written in the repository while the checks run: they would check a tree that is no commit (M032; the whole line is in the skill `peras-measure`).
- **A file said to be new is looked for before it is written** (M083): a shell redirection replaces what is there without a word, and `scripts/bench-numbers.mjs` was lost so for one commit; `ls` it first, and read `git diff --cached --stat` for deletions in a new file before the push, never after.
- **A package is ready when its archive was tried, never when its sources pass** (M113): the packages of decision 0062 were held ready for two weeks, and the first runs of `node scripts/npm-trial.mjs` found five defects in the first commands a stranger types, `npm create peras` that wrote nothing among them. It installs the archives in an empty folder outside the repository, with npm and pnpm; `scripts/checks-tools.sh` runs it when a package changes, the CI always, the release on five systems.
- **The CI of `main` is read after a merge, and a test's time before it fails** (M115, M116): the tree of pull request 87 passed there and failed on `main` an hour later, one test at 103 of its 120 seconds. The end-to-end tests of the examples run in the CI alone; those of `packages`, 15 seconds, run in both lanes.
- **A message is written from the diff, never from memory** (M132): `git diff --cached` open beside it, a list above all; `acafbde` names three functions it does not add, and a message pushed stays, for no push is forced.
