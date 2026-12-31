#!/usr/bin/env bash
set -euo pipefail

# Hotspot report (core-logic pack, cl-hotspots): files that change often and are complex.
# Score is the commits in the window times the highest cyclomatic number in the file. Report only.

DAYS=90
TOP=10
tmp=""

usage() {
  cat <<'USAGE'
Usage: scripts/hotspotReport.sh [--days N] [--top N] [--help]
  Run it inside the repository. It needs git and lizard.
  Exit 0 after the report, 2 on a usage error, 127 when a tool is missing.
USAGE
}

die() {
  echo "hotspotReport: $1" >&2
  exit "${2:-1}"
}

cleanup() {
  [[ -z "$tmp" ]] || rm -rf "$tmp"
}

parse_args() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      -h | --help)
        usage
        exit 0
        ;;
      --days | --top)
        [[ "${2:-}" =~ ^[1-9][0-9]*$ ]] || die "$1 needs a whole number above 0" 2
        if [[ "$1" == --days ]]; then DAYS="$2"; else TOP="$2"; fi
        shift 2
        ;;
      *)
        usage >&2
        die "unknown option: $1" 2
        ;;
    esac
  done
}

main() {
  parse_args "$@"
  local tool file
  for tool in git lizard; do
    command -v "$tool" >/dev/null 2>&1 || die "missing tool: $tool" 127
  done
  cd "$(git rev-parse --show-toplevel)"
  tmp="$(mktemp -d)"
  trap cleanup EXIT

  # "commits<TAB>file" for each code file that changed in the window and still exists.
  git log --since="${DAYS} days ago" --name-only --pretty=format: -- '*.ts' '*.tsx' '*.mjs' '*.js' \
    | sort | uniq -c \
    | while read -r commits file; do
      [[ -n "$file" && -f "$file" ]] || continue
      printf '%s\t%s\n' "$commits" "$file"
    done >"$tmp/churn"
  [[ -s "$tmp/churn" ]] || die "no code file changed in the last ${DAYS} days"

  cut -f2 "$tmp/churn" | tr '\n' '\0' | xargs -0 lizard --csv >"$tmp/lizard.csv" || die "lizard failed"

  printf '%6s %6s %4s  %s\n' score churn ccn file
  # A lizard row is numbers, then quoted location, file and function names.
  awk -F'"' '
    NR == FNR { split($0, pair, "\t"); churn[pair[2]] = pair[1]; next }
    { split($1, number, ","); if (number[2] + 0 > worst[$4]) worst[$4] = number[2] + 0 }
    END { for (file in worst) if (file in churn) printf "%d %d %d %s\n", churn[file] * worst[file], churn[file], worst[file], file }
  ' "$tmp/churn" "$tmp/lizard.csv" \
    | sort -k1,1nr -k2,2nr -k4 \
    | awk -v top="$TOP" 'NR <= top { printf "%6d %6d %4d  %s\n", $1, $2, $3, $4 }'
}

main "$@"
