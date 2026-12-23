#!/usr/bin/env bash
# The bootstrap fixed point (bc0 == bc1, stage1 == stage2, corpus agreement). The definition of
# done asks for it on every item; it is skipped only when the branch touches nothing the
# compiler, runtime, interpreter or library is built from (docs, harness definitions, CI).
set -euo pipefail
. "$(dirname "$0")/menard-env.sh"
rest="$(changed_outside '^docs/' '\.md$' '^\.ai-harness/' '^\.pi/' '^\.github/' '^LICENSE$')"
if [ -z "$rest" ]; then
  echo "only docs and harness definitions changed; skip"
  exit 0
fi
make check-fixed-point
