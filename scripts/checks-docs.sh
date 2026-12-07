#!/bin/bash
# The lane for a commit of Markdown alone (CLAUDE.md, the owner, 2026-12-02):
# exits 3 when anything but Markdown changed, then runs the docs' own checks.
# Read its log as scripts/checks.sh's.
set -euo pipefail
cd "$(dirname "$0")/.."
PATH="$(ls -d /opt/node*/bin 2>/dev/null | tail -1):$PATH"
export PATH
changed=$( (git diff --name-only HEAD --diff-filter=d; git ls-files --others --exclude-standard) | sort -u)
if echo "$changed" | grep -v '\.md$' | grep -q .; then
  echo "not Markdown alone:"
  echo "$changed" | grep -v '\.md$'
  exit 3
fi
if [ -n "$changed" ]; then echo "$changed" | xargs pnpm exec prettier --check; fi
cargo test -q -p perasc-ir --test docs
node scripts/check-i18n.mjs
node scripts/check-links.mjs
node scripts/check-readme.mjs
node scripts/check-size.mjs
pnpm run docs
echo "all checks pass"
