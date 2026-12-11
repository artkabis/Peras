#!/bin/bash
# The lane for a commit of Peras's tools that does not touch the language
# (CLAUDE.md, the owner, 2026-12-11): `create-peras`, the playground, the
# editor extension, the packages around `perasc`. Exits 3 when anything of
# the language changed (the crates, fuzz/, Cargo's files, a `.peras` or
# `.apeiron`, a benchmark), which goes to scripts/checks.sh. Then runs the
# JavaScript checks, the docs' own and the site, with `perasc` built for
# release as the packages' tests call it; not the compiler's tests. Read its
# log as scripts/checks.sh's.
set -euo pipefail
cd "$(dirname "$0")/.."
PATH="$(ls -d /opt/node*/bin 2>/dev/null | tail -1):$PATH"
export PATH
export PERAS_CHROMIUM="${PERAS_CHROMIUM:-/opt/pw-browsers/chromium}"
changed=$( (git diff --name-only HEAD --diff-filter=d; git ls-files --others --exclude-standard) | sort -u)
language='^(crates/|fuzz/|bench/|Cargo\.|rust-toolchain|scripts/bench-|scripts/check-regression)|\.(peras|apeiron|rs|wat)$'
if echo "$changed" | grep -q -E "$language"; then
  echo "touches the language, run scripts/checks.sh:"
  echo "$changed" | grep -E "$language"
  exit 3
fi
if [ -z "$changed" ]; then
  echo "nothing changed"
  exit 3
fi
cargo build -q --release -p perasc
if echo "$changed" | grep -q '\.md$'; then cargo test -q -p perasc-ir --test docs; fi
pnpm run docs
pnpm run check
echo "all checks pass"
