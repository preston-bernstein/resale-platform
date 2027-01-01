#!/usr/bin/env bash
set -euo pipefail

# Runs one lefthook hook for a .githooks/ shim. A missing lefthook fails the hook.

usage() {
  cat <<'USAGE'
Usage: scripts/runHook.sh [--help] HOOK [ARG...]
  Run the HOOK section of lefthook.yml with git's ARGs. LEFTHOOK_BIN picks the binary.
  Exit 127 when lefthook is not installed, 2 on a usage error.
USAGE
}

find_lefthook() {
  local local_bin
  local_bin="$(git rev-parse --show-toplevel)/node_modules/.bin/lefthook"
  if [ -n "${LEFTHOOK_BIN:-}" ]; then
    printf '%s' "$LEFTHOOK_BIN"
  elif [ -x "$local_bin" ]; then
    printf '%s' "$local_bin"
  else
    command -v lefthook
  fi
}

main() {
  if [ "${1:-}" = --help ]; then
    usage
    return 0
  fi
  if [ "$#" -lt 1 ]; then
    usage >&2
    return 2
  fi

  local lefthook
  if ! lefthook="$(find_lefthook)"; then
    echo "[hooks] lefthook is required. Run: npm install" >&2
    return 127
  fi
  # Auto-install would write lefthook's own scripts over .githooks/.
  exec "$lefthook" run --no-auto-install "$@"
}

main "$@"
