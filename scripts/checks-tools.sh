#!/bin/bash
# The lane for a commit of Peras's tools that does not touch the language
# (CLAUDE.md, the owner, 2026-12-11): `create-peras`, the playground, the
# editor extension, the packages around `perasc`. Exits 3 when anything of
# the language changed (the crates, fuzz/, Cargo's files, a `.peras` or
# `.apeiron`, a `.rs` or `.wat`, a folder of bench/), which goes to
# scripts/checks.sh. Then runs the JavaScript checks, the docs' own and the
# site, with `perasc` built for release as the packages' tests call it, and the
# `--check` of each benchmark script touched; not the compiler's tests. Read
# its log as scripts/checks.sh's.
set -euo pipefail
cd "$(dirname "$0")/.."
PATH="$(ls -d /opt/node*/bin 2>/dev/null | tail -1):$PATH"
export PATH
export PERAS_CHROMIUM="${PERAS_CHROMIUM:-/opt/pw-browsers/chromium}"
changed=$( (git diff --name-only HEAD --diff-filter=d; git ls-files --others --exclude-standard) | sort -u)
language='^(crates/|fuzz/|bench/|Cargo\.|rust-toolchain|scripts/check-regression)|\.(peras|apeiron|rs|wat)$'
# create-peras's template holds an example of Peras, not the language: its
# project is built and tested by scripts/bench-create.mjs --check, run below.
# Markdown, a README of bench/ among it, is the docs' and checked below.
language_changed=$(echo "$changed" | grep -v -e '^packages/create-peras/template/' -e '\.md$' || true)
if echo "$language_changed" | grep -q -E "$language"; then
  echo "touches the language, run scripts/checks.sh:"
  echo "$language_changed" | grep -E "$language"
  exit 3
fi
if [ -z "$changed" ]; then
  echo "nothing changed"
  exit 3
fi
cargo build -q --release -p perasc
# The compiler's size, against the one recorded (finding M078): a growth
# over 4 KiB fails until an open finding holds it.
node scripts/check-compiler-size.mjs
if echo "$changed" | grep -q '\.md$'; then cargo test -q -p perasc-ir --test docs; fi
# The plugins and what they compile, end to end through Vite and Chromium, in
# seconds: no lane ran them, and a message changed failed the CI alone (M115).
# With them the site's home page, which shows the compiler's words, the figures
# of the results and a way to every page: any of the three can break it.
pnpm exec vitest run --config vitest.e2e.config.ts packages website
pnpm run docs
pnpm run check
benchmarks=$(echo "$changed" | grep -E '^scripts/bench-[^/]+\.mjs$' || true)
if echo "$changed" | grep -q '^packages/create-peras/'; then
  benchmarks=$(printf '%s\nscripts/bench-create.mjs' "$benchmarks" | grep . | sort -u)
fi
for script in $benchmarks; do node "$script" --check; done
# What npm would give, installed and used as a stranger does (decision 0062).
if echo "$changed" | grep -q -E '^(npm/|packages/|scripts/(npm-|third-party))'; then
  node scripts/npm-trial.mjs --binary target/release/perasc --browser
fi
echo "all checks pass"
