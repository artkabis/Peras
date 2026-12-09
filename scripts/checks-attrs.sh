#!/bin/bash
# The lane for a commit of GitHub's language attributes alone (CLAUDE.md, the
# owner, 2026-12-08): exits 3 when anything but .gitattributes files and
# Markdown changed, or when a .gitattributes sets an attribute git acts on
# (text, eol, filter, diff, merge...): only linguist-* attributes, which
# GitHub's language bar reads and git ignores, stay in this lane. Markdown
# changed beside them runs the docs' own checks, as scripts/checks-docs.sh.
# Read its log as scripts/checks.sh's.
set -euo pipefail
cd "$(dirname "$0")/.."
PATH="$(ls -d /opt/node*/bin 2>/dev/null | tail -1):$PATH"
export PATH
changed=$( (git diff --name-only HEAD --diff-filter=d; git ls-files --others --exclude-standard) | sort -u)
attrs=$(echo "$changed" | grep -E '(^|/)\.gitattributes$' || true)
if echo "$changed" | grep -v -E '(^|/)\.gitattributes$' | grep -v '\.md$' | grep -q .; then
  echo "not language attributes and Markdown alone:"
  echo "$changed" | grep -v -E '(^|/)\.gitattributes$' | grep -v '\.md$'
  exit 3
fi
if [ -z "$attrs" ]; then
  echo "no .gitattributes changed"
  exit 3
fi
active=$(echo "$attrs" | xargs awk '
  /^[[:space:]]*(#|$)/ { next }
  { for (i = 2; i <= NF; i++)
      if ($i !~ /^[-!]?linguist-[a-z]+(=[^[:space:]]+)?$/) { print FILENAME ":" FNR ": " $0; break } }')
if [ -n "$active" ]; then
  echo "attributes git acts on (scripts/checks.sh's lane):"
  echo "$active"
  exit 3
fi
docs=$(echo "$changed" | grep '\.md$' || true)
if [ -n "$docs" ]; then
  echo "$docs" | xargs pnpm exec prettier --check
  cargo test -q -p perasc-ir --test docs
  node scripts/check-i18n.mjs
  node scripts/check-links.mjs
  node scripts/check-readme.mjs
  pnpm run docs
fi
node scripts/check-size.mjs
echo "all checks pass"
