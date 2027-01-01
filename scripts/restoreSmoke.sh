#!/usr/bin/env bash
set -euo pipefail

# Restore smoke test: loads the newest Postgres dump from a backup directory into a throwaway
# Postgres container and prints row counts for the domain tables. Exits non-zero on any failure,
# including a dump that restores zero tables. Run it with --help for usage and exit codes.

PG_IMAGE="${PG_IMAGE:-postgres:17.12-alpine3.25@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325}"
SCHEMAS="'core','inventory','listings','negotiation','channels'"
ROLES=(nocodb_meta_user nocodb_tenant_default nocodb_tenant_group resale_app resale_migrator resale_worker_dispatcher webhook_ingestor)

die() {
  echo "restoreSmoke: $1" >&2
  exit "${2:-1}"
}

usage() {
  cat <<'USAGE'
Usage: scripts/restoreSmoke.sh [--help] <backup-dir>
  Restores the newest dump under <backup-dir> into a throwaway container, for example ./backups.
  PG_IMAGE overrides the Postgres image.
  Exit 0 when the restore works, 1 when it fails, 2 on a usage error, 127 when a tool is missing.
USAGE
}

main() {
  case "${1:-}" in
    -h | --help)
      usage
      exit 0
      ;;
    -*) die "unknown option: $1" 2 ;;
  esac
  [[ $# -eq 1 ]] || die "usage: scripts/restoreSmoke.sh [--help] <backup-dir>" 2
  BACKUP_DIR="$1"
  [[ -d "$BACKUP_DIR" ]] || die "$BACKUP_DIR is not a directory"

  # Newest real dump file (the backup image also keeps symlinks such as last/).
  DUMP="$(find "$BACKUP_DIR" -type f \( -name '*.sql.gz' -o -name '*.sql' \) -exec ls -t {} + 2>/dev/null | head -n 1 || true)"
  [[ -n "$DUMP" ]] || die "no dump found under $BACKUP_DIR (looked for *.sql.gz and *.sql)"
  echo "==> Using dump: $DUMP"

  local tool
  for tool in docker gzip; do
    command -v "$tool" >/dev/null 2>&1 || die "missing tool: $tool" 127
  done
  docker info >/dev/null 2>&1 || die "Docker daemon is not running"

  CONTAINER="resale-restore-smoke-$$"
  cleanup() {
    docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
  }
  trap cleanup EXIT

  docker run -d --name "$CONTAINER" -e POSTGRES_PASSWORD=restore-smoke "$PG_IMAGE" >/dev/null

  ready=0
  for _ in $(seq 1 60); do
    if docker exec "$CONTAINER" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then
      ready=1
      break
    fi
    sleep 1
  done
  [[ "$ready" -eq 1 ]] || die "scratch Postgres did not become ready"

  psql_in() { docker exec -i "$CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 -q "$@"; }

  # Dumps reference the app roles; create them empty so GRANT and OWNER statements restore.
  for role in "${ROLES[@]}"; do
    psql_in -d postgres -c "CREATE ROLE ${role} NOLOGIN" >/dev/null
  done

  echo "==> Restoring..."
  if [[ "$DUMP" == *.gz ]]; then
    gzip -dc "$DUMP" | psql_in -d postgres >/dev/null || die "restore failed for $DUMP"
  else
    psql_in -d postgres <"$DUMP" >/dev/null || die "restore failed for $DUMP"
  fi

  # The dump may carry its own CREATE DATABASE; check every non-template database.
  COUNT_SQL="SELECT table_schema || '.' || table_name || ' ' || (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text FROM information_schema.tables WHERE table_schema IN (${SCHEMAS}) AND table_type = 'BASE TABLE' ORDER BY 1"
  found=0
  while IFS= read -r db; do
    [[ -n "$db" ]] || continue
    rows="$(docker exec "$CONTAINER" psql -U postgres -d "$db" -v ON_ERROR_STOP=1 -tAc "$COUNT_SQL")" || die "row-count query failed in $db"
    if [[ -n "$rows" ]]; then
      found=1
      echo "==> Row counts in database $db:"
      echo "$rows"
    fi
  done < <(docker exec "$CONTAINER" psql -U postgres -tAc "SELECT datname FROM pg_database WHERE NOT datistemplate")
  [[ "$found" -eq 1 ]] || die "restore produced no domain tables"

  echo "==> Restore smoke PASSED"
}

main "$@"
