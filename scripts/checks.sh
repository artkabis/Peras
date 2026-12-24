#!/bin/bash
# Every check a commit needs (CLAUDE.md, "A build fails on any error"). Run it
# as `bash scripts/checks.sh > log 2>&1; echo "exit $?" >> log`, never behind
# a pipe, and commit only when the log ends with "all checks pass" then
# "exit 0" (M028, M030, M031, M033). Nothing is written in the repository
# while it runs (M032). A benchmark touched also runs its own `--check`.
set -euo pipefail
cd "$(dirname "$0")/.."
PATH="$(ls -d /opt/node*/bin 2>/dev/null | tail -1):$PATH"
export PATH
export PERAS_CHROMIUM="${PERAS_CHROMIUM:-/opt/pw-browsers/chromium}"
cargo fmt --check
cargo clippy -q --workspace --all-targets -- -D warnings
cargo fmt --manifest-path fuzz/Cargo.toml --check
cargo clippy -q --manifest-path fuzz/Cargo.toml --all-targets -- -D warnings
cargo test -q --workspace
cargo build -q --release -p perasc
# The compiler's size, against the one recorded (finding M078): a growth
# over 4 KiB fails until an open finding holds it.
node scripts/check-compiler-size.mjs
# What a TypeScript developer misses, asked of the compiler just built (I038).
node scripts/gaps.mjs --check
# The observatory's map, which the CI alone checked (M076): a results file
# changed makes it say other figures.
node scripts/observatory-map.mjs --check
pnpm run docs
pnpm run check
echo "all checks pass"
