#!/bin/bash
# The golden images, checked with a time limit, one line per base. Never run beside the test suite (both load the
# machine and the timing tests, and Chrome, slow down).
#
#   tools/golden-check.sh DIR NAME[=FIXTURE] ...
#     DIR      where the recorded bases live (one folder per base)
#     NAME     a base folder in DIR; with =FIXTURE it is checked as that island (--eval @tools/fixtures/FIXTURE-eval.js),
#              without it as the default island
#   e.g. tools/golden-check.sh "$BASES" golden-base-gd4b golden-gd5-r8-bare-s=bare-s
#
# Each base gets GOLDEN_LIMIT seconds (default 600); a run past it is stopped by its own PIDs (golden.mjs, its server
# and its Chrome are its children) and reported as "timed out", so a hung page never stalls a session again.
set -u
cd "$(dirname "$0")/.." || exit 2
dir=${1:?usage: tools/golden-check.sh DIR NAME[=FIXTURE]...}
shift
limit=${GOLDEN_LIMIT:-600}
fail=0
for spec in "$@"; do
  name=${spec%%=*}
  fixture=
  [ "$spec" != "$name" ] && fixture=${spec#*=}
  args=(--check "$dir/$name")
  [ -n "$fixture" ] && args+=(--eval "@tools/fixtures/$fixture-eval.js")
  out=$(mktemp)
  node tools/golden.mjs "${args[@]}" >"$out" 2>&1 &
  pid=$!
  waited=0
  while kill -0 "$pid" 2>/dev/null && [ "$waited" -lt "$limit" ]; do
    sleep 2
    waited=$((waited + 2))
  done
  if kill -0 "$pid" 2>/dev/null; then
    kids=$(pgrep -P "$pid")
    kill "$pid" $kids 2>/dev/null
    sleep 2
    kill -9 "$pid" $kids 2>/dev/null
    echo "$name: timed out after ${limit}s"
    fail=1
  else
    wait "$pid" || fail=1
    echo "$name: $(grep -E 'scenes (equal|differ)|equal$' "$out" | tail -1)"
  fi
  rm -f "$out"
done
exit $fail
