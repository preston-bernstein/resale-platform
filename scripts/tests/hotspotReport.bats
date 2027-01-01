#!/usr/bin/env bats

setup() {
  SCRIPT="$BATS_TEST_DIRNAME/../hotspotReport.sh"
  mkdir "$BATS_TEST_TMPDIR/bin" "$BATS_TEST_TMPDIR/repo"
  cat >"$BATS_TEST_TMPDIR/bin/lizard" <<'FAKE'
#!/usr/bin/env bash
shift
for file in "$@"; do
  ccn=2
  [[ "$file" == busy.ts ]] && ccn=5
  printf '3,1,9,0,3,"a@1-3@%s","%s","a","a ( x , y )",1,3\n' "$file" "$file"
  printf '3,%s,9,0,3,"b@4-6@%s","%s","b","b ( )",4,6\n' "$ccn" "$file" "$file"
done
FAKE
  chmod +x "$BATS_TEST_TMPDIR/bin/lizard"
  export PATH="$BATS_TEST_TMPDIR/bin:$PATH"
  cd "$BATS_TEST_TMPDIR/repo"
  git init -q .
  commit() {
    git add -A
    git -c user.name=t -c user.email=t@example.invalid -c commit.gpgsign=false -c core.hooksPath=/dev/null commit -q -m x
  }
  echo 1 >busy.ts
  echo 1 >quiet.ts
  commit
  echo 2 >busy.ts
  commit
}

@test "ranks files by commits times the highest complexity" {
  run bash "$SCRIPT"
  [ "$status" -eq 0 ]
  [[ "$output" == *"busy.ts"*"quiet.ts"* ]]
  [[ "${lines[1]}" == *"10"*"2"*"5  busy.ts" ]]
  [[ "${lines[2]}" == *"2"*"1"*"2  quiet.ts" ]]
}

@test "--top limits the rows" {
  run bash "$SCRIPT" --top 1
  [ "$status" -eq 0 ]
  [ "${#lines[@]}" -eq 2 ]
  [[ "$output" == *"busy.ts"* ]]
  [[ "$output" != *"quiet.ts"* ]]
}

@test "--help exits 0 and a bad value exits 2" {
  run bash "$SCRIPT" --help
  [ "$status" -eq 0 ]
  [[ "$output" == *"Usage:"* ]]
  run bash "$SCRIPT" --days zero
  [ "$status" -eq 2 ]
  [[ "$output" == *"--days needs"* ]]
}
