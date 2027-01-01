#!/usr/bin/env bats

setup() {
  SCRIPT="$BATS_TEST_DIRNAME/../../docker/postgres-backup/backup.sh"
  mkdir "$BATS_TEST_TMPDIR/bin"
  cat >"$BATS_TEST_TMPDIR/bin/pg_dump" <<'FAKE'
#!/usr/bin/env bash
db="${!#}"
[ "$db" != "${FAIL_DB:-}" ] || exit 1
printf -- '-- dump of %s\n' "$db"
FAKE
  printf '#!/bin/sh\nexit 0\n' >"$BATS_TEST_TMPDIR/bin/flock"
  chmod +x "$BATS_TEST_TMPDIR/bin/pg_dump" "$BATS_TEST_TMPDIR/bin/flock"
  export PATH="$BATS_TEST_TMPDIR/bin:$PATH"
  export BACKUP_DIR="$BATS_TEST_TMPDIR/backups" BACKUP_STATE_DIR="$BATS_TEST_TMPDIR/state"
  export POSTGRES_HOST=postgres POSTGRES_USER=postgres POSTGRES_PASSWORD=pw POSTGRES_DB=nocodb_meta,resale
  mkdir "$BACKUP_DIR" "$BACKUP_STATE_DIR"
}

count() { find "$BACKUP_DIR/$1" -type f -name '*.sql.gz' | wc -l | tr -d ' '; }

@test "writes one readable dump per database into each rotation folder" {
  run bash "$SCRIPT"
  [ "$status" -eq 0 ]
  [[ "$output" == *"backup of resale done"* ]]
  for folder in last daily weekly monthly; do
    [ "$(count "$folder")" -eq 2 ]
  done
  run gzip -dc "$BACKUP_DIR/last/resale-latest.sql.gz"
  [ "$status" -eq 0 ]
  [ "$output" = "-- dump of resale" ]
}

@test "a failed dump fails the run, leaves no partial file and turns the check red" {
  run env FAIL_DB=resale bash "$SCRIPT"
  [ "$status" -eq 1 ]
  [[ "$output" == *"backup of resale failed"* ]]
  [ "$(count daily)" -eq 1 ]
  [ -z "$(find "$BACKUP_DIR" -name '*.tmp')" ]
  run bash "$SCRIPT" --check
  [ "$status" -eq 1 ]
}

@test "the check is green only when every database has a fresh dump" {
  run bash "$SCRIPT" --check
  [ "$status" -eq 1 ]
  run bash "$SCRIPT"
  [ "$status" -eq 0 ]
  run bash "$SCRIPT" --check
  [ "$status" -eq 0 ]
  [ -z "$output" ]
}

@test "removes dumps older than the retention and keeps newer ones" {
  mkdir "$BACKUP_DIR/daily"
  touch -t 202001010000 "$BACKUP_DIR/daily/resale-20200101.sql.gz"
  run env BACKUP_KEEP_DAYS=7 bash "$SCRIPT"
  [ "$status" -eq 0 ]
  [ ! -e "$BACKUP_DIR/daily/resale-20200101.sql.gz" ]
  [ "$(count daily)" -eq 2 ]
}

@test "stops when the database list is not set" {
  unset POSTGRES_DB
  run bash "$SCRIPT"
  [ "$status" -ne 0 ]
  [[ "$output" == *"POSTGRES_DB"* ]]
}

@test "--help prints usage and an unknown option exits 2" {
  run bash "$SCRIPT" --help
  [ "$status" -eq 0 ]
  [[ "$output" == *"Usage:"* ]]
  run bash "$SCRIPT" --nope
  [ "$status" -eq 2 ]
  [[ "$output" == *"unknown option"* ]]
}
