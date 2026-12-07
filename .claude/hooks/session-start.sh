#!/bin/bash
# Prepares a cloud session of Peras before its first turn (the owner,
# 2026-12-07), so that no turn spends tokens on it and no step is forgotten:
# the owner as author of the commits (CLAUDE.md), Node and Chromium for every
# later command, and the JavaScript dependencies, installed only when a file
# that decides them has changed. It installs nothing else: pnpm keeps its
# minimumReleaseAge, and the compiler is built by the checks that need it.
# What it prints on standard output joins the session's context, so it prints
# one line only: the ideas still alive, after a summary as at a start.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}"

git config user.name "Artkabis"
git config user.email "8205827+artkabis@users.noreply.github.com"

node_bin="$(ls -d /opt/node*/bin 2>/dev/null | tail -1)"
if [ -n "$node_bin" ]; then
  export PATH="$node_bin:$PATH"
fi
if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
  {
    if [ -n "$node_bin" ]; then echo "export PATH=\"$node_bin:\$PATH\""; fi
    echo 'export PERAS_CHROMIUM=/opt/pw-browsers/chromium'
  } >> "$CLAUDE_ENV_FILE"
fi

# The install runs again only when this script, the lockfile, the workspace
# or a manifest of it changed since it last succeeded.
hashes=node_modules/.session-start.sha256
if ! sha256sum --check --status "$hashes" 2>/dev/null; then
  rm -f "$hashes"
  pnpm install --frozen-lockfile >&2
  sha256sum .claude/hooks/session-start.sh pnpm-lock.yaml pnpm-workspace.yaml package.json \
    packages/*/package.json examples/*/package.json website/package.json > "$hashes"
fi

alive=$(node scripts/ideas.mjs 2>/dev/null | tail -n 1 || true)
echo "Peras: ${alive:-the ideas could not be read} Ask them with node scripts/ideas.mjs <words>; write a new idea in docs/en/ideas.md and docs/fr/ideas.md the turn it is said (skill peras-ideas)."
