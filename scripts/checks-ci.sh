#!/bin/bash
# The lane for a commit of GitHub workflows alone (CLAUDE.md, the owner,
# 2026-12-07): exits 3 when anything but .github/workflows/*.yml changed,
# then checks what a workflow can break here. Prettier parses each file, so
# broken YAML fails; every action is pinned to a full commit SHA; the jobs of
# every pull request are those `main` asks for. The CI of the pull request runs
# the workflows themselves. Read its log as scripts/checks.sh's.
set -euo pipefail
cd "$(dirname "$0")/.."
PATH="$(ls -d /opt/node*/bin 2>/dev/null | tail -1):$PATH"
export PATH
changed=$( (git diff --name-only HEAD --diff-filter=d; git ls-files --others --exclude-standard) | sort -u)
if echo "$changed" | grep -v -E '^\.github/workflows/[^/]+\.yml$' | grep -q .; then
  echo "not workflows alone:"
  echo "$changed" | grep -v -E '^\.github/workflows/[^/]+\.yml$'
  exit 3
fi
if [ -z "$changed" ]; then
  echo "nothing changed"
  exit 3
fi
echo "$changed" | xargs pnpm exec prettier --check
unpinned=$(echo "$changed" | xargs grep -n -E '^\s*-?\s*uses:' | grep -v -E 'uses:\s*[^@[:space:]]+@[0-9a-f]{40}(\s|$)' || true)
if [ -n "$unpinned" ]; then
  echo "actions not pinned to a full commit SHA:"
  echo "$unpinned"
  exit 1
fi
node scripts/check-rulesets.mjs
node scripts/check-size.mjs
echo "all checks pass"
