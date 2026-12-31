#!/usr/bin/env bash
# Mutation tests on the core files this branch changed. Pack: core-logic, rule cl-mutation-changed.
#
#   scripts/mutateChanged.sh [BASE]   BASE is the commit to compare with (default: origin/main)
#
# Only domains/*/src/core counts: Stryker runs the unit tests, and repos and services have integration tests only.
set -euo pipefail

main() {
  local base="${1:-origin/main}" changed files
  command -v git >/dev/null 2>&1 || {
    echo "mutate-changed: missing tool: git" >&2
    exit 127
  }
  # Two steps, so a failed diff (an unknown BASE) stops the script and does not look like "nothing changed".
  changed="$(git diff -M90% --name-only --diff-filter=AM "$base...HEAD" -- 'domains/*/src/core/*.ts' ':(exclude)*.test.ts')"
  if [ -z "$changed" ]; then
    echo "mutate-changed: no changed core files"
    return 0
  fi
  files="$(printf '%s' "$changed" | tr '\n' ',')"
  npx stryker run scripts/stryker.changed.config.mjs --mutate "$files"
}

main "$@"
