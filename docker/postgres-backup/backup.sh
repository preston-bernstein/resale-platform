#!/usr/bin/env bash
set -euo pipefail

# Dumps each database in POSTGRES_DB to gzip SQL and rotates the copies. Run it with --help.

BACKUP_DIR="${BACKUP_DIR:-/backups}"
BACKUP_STATE_DIR="${BACKUP_STATE_DIR:-/tmp}"
# One day plus one hour: a dump older than this means a day was missed.
FRESH_MINUTES=1500

usage() {
  cat <<'USAGE'
Usage: backup.sh [--loop | --check | --help]
  (no option)  Take one backup now.
  --loop       Take the backup of the day, then check again every BACKUP_CHECK_SECONDS (3600).
  --check      Exit 0 when the last backup worked and every database has a fresh dump.
  Environment: POSTGRES_HOST, POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB (comma list),
  BACKUP_DIR (/backups), BACKUP_KEEP_DAYS (7), BACKUP_KEEP_WEEKS (4), BACKUP_KEEP_MONTHS (6).
  Exit 0 on success, 1 when a backup or a check fails, 2 on a usage error.
USAGE
}

databases() { tr ',' ' ' <<<"${POSTGRES_DB:?set POSTGRES_DB to a comma list of databases}"; }

dump_database() { # DB
  local db="$1" stamp file
  stamp="$(date -u +%Y%m%d)"
  file="$BACKUP_DIR/last/$db-$(date -u +%Y%m%d-%H%M%S).sql.gz"
  if ! PGPASSWORD="${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD}" pg_dump -h "${POSTGRES_HOST:?set POSTGRES_HOST}" \
    -U "${POSTGRES_USER:?set POSTGRES_USER}" "$db" | gzip >"$file.tmp"; then
    rm -f "$file.tmp"
    return 1
  fi
  mv "$file.tmp" "$file"
  ln -sfn "${file##*/}" "$BACKUP_DIR/last/$db-latest.sql.gz"
  ln -f "$file" "$BACKUP_DIR/daily/$db-$stamp.sql.gz"
  ln -f "$file" "$BACKUP_DIR/weekly/$db-$(date -u +%G%V).sql.gz"
  ln -f "$file" "$BACKUP_DIR/monthly/$db-$(date -u +%Y%m).sql.gz"
}

prune() {
  find "$BACKUP_DIR/last" -type f -name '*.sql.gz' -mmin +1440 -exec rm -f {} +
  find "$BACKUP_DIR/daily" -type f -name '*.sql.gz' -mtime "+${BACKUP_KEEP_DAYS:-7}" -exec rm -f {} +
  find "$BACKUP_DIR/weekly" -type f -name '*.sql.gz' -mtime "+$((${BACKUP_KEEP_WEEKS:-4} * 7 + 1))" -exec rm -f {} +
  find "$BACKUP_DIR/monthly" -type f -name '*.sql.gz' -mtime "+$((${BACKUP_KEEP_MONTHS:-6} * 31 + 1))" -exec rm -f {} +
}

run_backup() {
  local db list status=0
  list="$(databases)"
  mkdir -p "$BACKUP_DIR/last" "$BACKUP_DIR/daily" "$BACKUP_DIR/weekly" "$BACKUP_DIR/monthly"
  # The loop and a manual run must not write at the same time.
  exec 9>"$BACKUP_STATE_DIR/backup.lock"
  flock 9
  for db in $list; do
    if dump_database "$db"; then
      echo "backup of $db done"
    else
      echo "backup of $db failed" >&2
      status=1
    fi
  done
  if [[ "$status" -eq 0 ]]; then
    rm -f "$BACKUP_STATE_DIR/backup.failed"
    prune
  else
    : >"$BACKUP_STATE_DIR/backup.failed"
  fi
  exec 9>&-
  return "$status"
}

# True when every database has a dump no older than one day.
has_fresh_dumps() {
  local db list
  list="$(databases)"
  for db in $list; do
    [[ -n "$(find "$BACKUP_DIR/daily" -type f -name "$db-*.sql.gz" -mmin "-$FRESH_MINUTES" 2>/dev/null)" ]] || return 1
  done
}

check() { [[ ! -e "$BACKUP_STATE_DIR/backup.failed" ]] && has_fresh_dumps; }

# True when every database has a dump dated today (UTC).
done_today() {
  local db list stamp
  list="$(databases)"
  stamp="$(date -u +%Y%m%d)"
  for db in $list; do
    [[ -f "$BACKUP_DIR/daily/$db-$stamp.sql.gz" ]] || return 1
  done
}

loop() {
  # PID 1 ignores TERM unless a trap is set.
  trap 'exit 0' TERM INT
  while true; do
    done_today || run_backup || true
    sleep "${BACKUP_CHECK_SECONDS:-3600}" &
    wait "$!"
  done
}

main() {
  case "${1:-}" in
    "") run_backup ;;
    --loop) loop ;;
    --check) check ;;
    -h | --help) usage ;;
    *)
      echo "backup.sh: unknown option: $1" >&2
      exit 2
      ;;
  esac
}

main "$@"
