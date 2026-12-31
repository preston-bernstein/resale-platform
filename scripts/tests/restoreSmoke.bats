#!/usr/bin/env bats

bats_require_minimum_version 1.5.0

setup() {
  SCRIPT="$BATS_TEST_DIRNAME/../restoreSmoke.sh"
  BASH_BIN="$(command -v bash)"
}

@test "--help prints usage and exits 0" {
  run bash "$SCRIPT" --help
  [ "$status" -eq 0 ]
  [[ "$output" == *"Usage:"* ]]
  [[ "$output" == *"127"* ]]
}

@test "no argument exits 2" {
  run bash "$SCRIPT"
  [ "$status" -eq 2 ]
  [[ "$output" == *"usage:"* ]]
}

@test "an unknown option exits 2" {
  run bash "$SCRIPT" --nope
  [ "$status" -eq 2 ]
  [[ "$output" == *"unknown option"* ]]
}

@test "a missing directory exits 1" {
  run bash "$SCRIPT" "$BATS_TEST_TMPDIR/none"
  [ "$status" -eq 1 ]
  [[ "$output" == *"not a directory"* ]]
}

@test "a missing docker exits 127" {
  mkdir "$BATS_TEST_TMPDIR/bin" "$BATS_TEST_TMPDIR/dumps"
  : >"$BATS_TEST_TMPDIR/dumps/resale.sql"
  for tool in find ls head gzip; do
    ln -s "$(command -v "$tool")" "$BATS_TEST_TMPDIR/bin/$tool"
  done
  run -127 env PATH="$BATS_TEST_TMPDIR/bin" "$BASH_BIN" "$SCRIPT" "$BATS_TEST_TMPDIR/dumps"
  [ "$status" -eq 127 ]
  [[ "$output" == *"missing tool: docker"* ]]
}
