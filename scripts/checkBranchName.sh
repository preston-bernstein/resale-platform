#!/usr/bin/env bash
set -euo pipefail

# Checks a branch name (git-workflow pack, gitwf-branch-name). The pre-push hook and CI both run it.
# CI needs it because a pull request checkout is detached, so the shared gate cannot see the name.

TYPES='feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert|batch|story|agent'
BRANCH_RE="^(${TYPES})/[a-z0-9][a-z0-9._/_-]*$"
# Bots choose their own names.
BOT_RE='^(dependabot/|renovate/|release-please--)'

usage() {
  cat <<'USAGE'
Usage: scripts/checkBranchName.sh [--help] BRANCH
  Exit 0 when BRANCH is type/slug in lower case, or a bot branch.
  Exit 1 when it is not. Exit 2 on a usage error.
USAGE
}

main() {
  case "${1:-}" in
    -h | --help)
      usage
      exit 0
      ;;
  esac
  if [[ $# -ne 1 || -z "$1" ]]; then
    usage >&2
    exit 2
  fi
  if [[ "$1" =~ $BRANCH_RE || "$1" =~ $BOT_RE ]]; then
    return 0
  fi
  echo "checkBranchName: '$1' is not named type/slug (types: ${TYPES//|/, })" >&2
  exit 1
}

main "$@"
