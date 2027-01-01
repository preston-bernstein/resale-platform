#!/usr/bin/env bash
# One-command local bootstrap and Docker Compose launcher for Resale Platform.
# Generates local random passwords in .env and secrets/master_key.hex if missing,
# then builds and boots the stack locally.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
INIT_ONLY=0
WITH_NTFY=0

usage() {
  cat <<'USAGE'
Usage: upLocal.sh [--with-ntfy] [--init-only] [--root <dir>]

Options:
  --with-ntfy   Also start the bundled local ntfy container (:8090).
  --init-only   Generate missing .env and secrets/master_key.hex, then exit.
  --root <dir>  Target directory containing .env.example (default: repo root).
  -h, --help    Show this help message.
USAGE
}

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    printf 'error: required command not found: %s\n' "$1" >&2
    exit 127
  fi
}

rand_hex() {
  openssl rand -hex "$1"
}

init_secrets() {
  require_cmd openssl
  umask 077

  local env_example="${ROOT_DIR}/.env.example"
  local env_file="${ROOT_DIR}/.env"
  local secret_dir="${ROOT_DIR}/secrets"
  local key_file="${secret_dir}/master_key.hex"

  if [ ! -f "${env_example}" ]; then
    printf 'error: missing %s\n' "${env_example}" >&2
    exit 1
  fi

  if [ ! -f "${env_file}" ]; then
    local line key val
    : >"${env_file}"
    while IFS= read -r line || [ -n "${line}" ]; do
      case "${line}" in
        *=change-me-*)
          key="${line%%=*}"
          val="$(rand_hex 24)"
          printf '%s=%s\n' "${key}" "${val}" >>"${env_file}"
          ;;
        *)
          printf '%s\n' "${line}" >>"${env_file}"
          ;;
      esac
    done <"${env_example}"
    chmod 600 "${env_file}"
    printf 'Created %s with generated local passwords.\n' "${env_file}"
  else
    printf 'Keeping existing %s.\n' "${env_file}"
  fi

  mkdir -p "${secret_dir}"
  chmod 700 "${secret_dir}"
  if [ ! -f "${key_file}" ]; then
    rand_hex 32 >"${key_file}"
    chmod 600 "${key_file}"
    printf 'Created %s (32-byte hex KEK).\n' "${key_file}"
  else
    printf 'Keeping existing %s.\n' "${key_file}"
  fi
}

wait_healthy() {
  local label="$1"
  local url="$2"
  local attempt=0
  local max_attempts=45

  while [ "${attempt}" -lt "${max_attempts}" ]; do
    if curl -fsS --max-time 2 "${url}" >/dev/null 2>&1; then
      printf 'Ready: %s (%s)\n' "${label}" "${url}"
      return 0
    fi
    attempt=$((attempt + 1))
    sleep 2
  done

  printf 'error: timed out waiting for %s at %s\n' "${label}" "${url}" >&2
  return 1
}

main() {
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --with-ntfy)
        WITH_NTFY=1
        shift
        ;;
      --init-only)
        INIT_ONLY=1
        shift
        ;;
      --root)
        if [ "$#" -lt 2 ]; then
          printf 'error: --root requires a directory path\n' >&2
          exit 2
        fi
        ROOT_DIR="$2"
        shift 2
        ;;
      -h | --help)
        usage
        exit 0
        ;;
      *)
        printf 'error: unknown option: %s\n' "$1" >&2
        usage >&2
        exit 2
        ;;
    esac
  done

  init_secrets

  if [ "${INIT_ONLY}" -eq 1 ]; then
    exit 0
  fi

  require_cmd docker
  require_cmd curl

  compose_args=(compose up -d --build)
  if [ "${WITH_NTFY}" -eq 1 ]; then
    compose_args=(compose --profile local-ntfy up -d --build)
  fi

  # The backup service writes ./backups as you.
  mkdir -p "${ROOT_DIR}/backups"
  export BACKUP_UID="${BACKUP_UID:-$(id -u)}" BACKUP_GID="${BACKUP_GID:-$(id -g)}"

  (
    cd "${ROOT_DIR}"
    docker "${compose_args[@]}"
  )

  wait_healthy "Worker API" "http://127.0.0.1:8081/healthz"
  wait_healthy "Operator PWA" "http://127.0.0.1:8083/healthz"

  printf '\nResale Platform is running locally:\n'
  printf '  Operator PWA: http://127.0.0.1:8083\n'
  printf '  NocoDB UI:    http://127.0.0.1:8080\n'
  printf '  Worker API:   http://127.0.0.1:8081/healthz\n'
  if [ "${WITH_NTFY}" -eq 1 ]; then
    printf '  Local ntfy:   http://127.0.0.1:8090\n'
  fi
}

main "$@"
