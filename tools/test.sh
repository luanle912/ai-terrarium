#!/bin/bash
# The test suite, quietly: the full TAP log goes to a file, the terminal (and an agent's context) gets only what
# failed and the totals. Always under a fresh HOME (the suite must never touch ~/.claude-terrarium).
#
#   tools/test.sh                 the fast suite: every test but the timing ones (names with "N ms", "fast",
#                                 "timing", "budget", "median of", "lowest of", "cold"); what a change is checked with
#   tools/test.sh perf            only the timing tests, one file at a time (they flake when run beside others)
#   tools/test.sh all             everything, as before (the gate before a merge)
#   tools/test.sh [mode] FILE...  the same on those files only (a change's own tests)
#
# The full log: $TERRARIUM_TEST_LOG, by default ${TMPDIR:-/tmp}/terrarium-test.log. Exit code: the suite's.
set -u
cd "$(dirname "$0")/.." || exit 2
mode=fast
case "${1:-}" in fast | perf | all) mode=$1; shift ;; esac
files=("$@")
[ ${#files[@]} -eq 0 ] && files=(tests/*.test.mjs)
TIMING='([0-9.]+ ?ms\b|\bfast\b|timing|budget|median of|lowest of|\bcold\b)'
args=(--test --test-reporter=tap)
case $mode in
  fast) args+=("--test-skip-pattern=$TIMING") ;;
  perf) args+=("--test-name-pattern=$TIMING" --test-concurrency=1) ;;
esac
log=${TERRARIUM_TEST_LOG:-${TMPDIR:-/tmp}/terrarium-test.log}
home=$(mktemp -d)
HOME=$home node "${args[@]}" "${files[@]}" >"$log" 2>&1
code=$?
rm -rf "$home"
# what failed (each with the first lines of its diagnostics), then the totals
awk '
  /^not ok / { print; keep = 12; next }
  keep > 0 && /^[[:space:]]+(error|expected|actual|\+|-|location|failureType)/ { print; keep--; next }
  /^ok / { keep = 0 }
  /^# (tests|pass|fail|skipped|todo|duration_ms) / { tail = tail $0 "\n" }
  END { printf "%s", tail }
' "$log"
echo "[tools/test.sh $mode] full log: $log"
exit $code
