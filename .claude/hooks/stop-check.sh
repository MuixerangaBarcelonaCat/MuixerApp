#!/usr/bin/env bash
# Stop: lint + unit-test the Nx projects affected by uncommitted changes.
# Exit 2 hands the failure back to Claude. Skips when nothing relevant changed,
# when the same changes were already checked, and on the retry Stop (no loops).
set -u
input=$(cat)
[ "$(jq -r '.stop_hook_active // false' <<<"$input")" = "true" ] && exit 0
cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel)}" || exit 0

files=$(git status --porcelain --untracked-files=all \
  | awk '{print $NF}' \
  | grep -E '\.(ts|mts|html|scss|css|json)$' \
  | grep -vE '(^|/)(docs|tmp|dist)/' || true)
[ -n "$files" ] || exit 0

sid=$(jq -r '.session_id // "x"' <<<"$input")
stamp="${TMPDIR:-/tmp}/muixer-stop-check-$sid"
hash=$( { git diff HEAD -- $files; for f in $files; do [ -f "$f" ] && cat "$f"; done; } | shasum | cut -c1-16)
[ -f "$stamp" ] && [ "$(cat "$stamp")" = "$hash" ] && exit 0
echo "$hash" >"$stamp"

list=$(paste -sd, - <<<"$files")
out=$(NO_COLOR=1 FORCE_COLOR=0 pnpm exec nx affected -t lint,test --files="$list" \
  --exclude=dashboard-e2e,pwa-e2e --parallel=3 --outputStyle=static 2>&1)
status=$?
out=$(perl -pe 's/\e\[[0-9;]*[A-Za-z]//g' <<<"$out")
[ $status -eq 0 ] && exit 0

{
  echo "Stop check failed: nx affected -t lint,test on uncommitted changes. Fix it, or tell the user why not."
  # Errors first (lint/test lines), then the Nx summary.
  grep -E '^/|(^|[[:space:]])(error|✖|×|FAIL)([[:space:]:]|$)' <<<"$out" \
    | grep -v '(0 errors' | grep -B1 -E 'error|✖|×|FAIL' | grep -v '^--$' | awk '!seen[$0]++' | head -n 60
  awk '/^Failed tasks/{f=1;print;next} f&&/^- /{print;next} f&&NF{exit}' <<<"$out"
} >&2
exit 2
