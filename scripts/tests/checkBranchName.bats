#!/usr/bin/env bats

setup() {
  SCRIPT="$BATS_TEST_DIRNAME/../checkBranchName.sh"
}

@test "accepts the branch names the team and the bots use" {
  for branch in feat/add-login fix/a batch/big-change story/s1 agent/x \
    dependabot/npm_and_yarn/apps/web/web-1a2b renovate/node-26.x \
    release-please--branches--main--components--resale-platform; do
    run bash "$SCRIPT" "$branch"
    [ "$status" -eq 0 ]
    [ -z "$output" ]
  done
}

@test "rejects main, long-lived and untyped branches with exit 1" {
  for branch in main develop release/1.0 Feat/x feat/ my-branch; do
    run bash "$SCRIPT" "$branch"
    [ "$status" -eq 1 ]
    [[ "$output" == *"$branch"* ]]
  done
}

@test "no argument or an empty one exits 2" {
  run bash "$SCRIPT"
  [ "$status" -eq 2 ]
  [[ "$output" == *"Usage:"* ]]
  run bash "$SCRIPT" ""
  [ "$status" -eq 2 ]
  [[ "$output" == *"Usage:"* ]]
}

@test "--help prints usage and exits 0" {
  run bash "$SCRIPT" --help
  [ "$status" -eq 0 ]
  [[ "$output" == *"Usage:"* ]]
}
