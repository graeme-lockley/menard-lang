#!/usr/bin/env bash
# Host unit, corpus, fuzz, semantic and negative tests.
set -euo pipefail
. "$(dirname "$0")/menard-env.sh"

log="$(mktemp)"
trap 'rm -f "$log"' EXIT

set +e
make test 2>&1 | tee "$log"
status=${PIPESTATUS[0]}
set -e

if [ "$status" -ne 0 ]; then
  echo "=== failing test names ==="
  if names="$(bun run "$(dirname "$0")/test-failures.ts" "$log" 2>/dev/null)" && [ -n "$names" ]; then
    printf '%s\n' "$names"
  else
    echo "(no failing bun test names found in the log)"
  fi
fi
exit "$status"
