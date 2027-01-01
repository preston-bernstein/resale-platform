#!/usr/bin/env bash
set -euo pipefail

# Turns on the version-controlled hooks in .githooks/ for this worktree only. npm's `prepare` script runs it.
# core.hooksPath is shared by every worktree unless it is set per worktree, and a branch without .githooks/ would
# then run no hooks at all.

usage() {
  cat <<'USAGE'
Usage: scripts/installHooks.sh [--help]
  Set core.hooksPath=.githooks for this worktree. It changes nothing when a hooks path is already set, or when this
  is a main checkout that already has hooks in .git/hooks (there it refreshes them with lefthook).
  Exit 2 on a usage error.
USAGE
}

is_main_checkout_with_hooks() {
  local git_dir common_dir
  git_dir="$(git rev-parse --absolute-git-dir)"
  common_dir="$(cd "$(git rev-parse --git-common-dir)" && pwd -P)"
  [ "$git_dir" = "$common_dir" ] && [ -e "$common_dir/hooks/pre-commit" ]
}

main() {
  if [ "${1:-}" = --help ]; then
    usage
    return 0
  fi
  if [ "$#" -ne 0 ]; then
    usage >&2
    return 2
  fi
  cd "$(git rev-parse --show-toplevel)"

  local current
  current="$(git config --get core.hooksPath || true)"
  if [ -n "$current" ]; then
    echo "[hooks] core.hooksPath is already '$current'; not changing it"
  elif is_main_checkout_with_hooks; then
    echo "[hooks] keeping the hooks in .git/hooks, so branches without .githooks/ stay checked"
    if command -v lefthook >/dev/null 2>&1; then lefthook install; fi
  else
    git config extensions.worktreeConfig true
    git config --worktree core.hooksPath .githooks
    echo "[hooks] this worktree now runs the hooks in .githooks/"
  fi
}

main "$@"
