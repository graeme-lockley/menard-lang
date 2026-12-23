#!/usr/bin/env bash
# docs/decisions.md keeps its navigation layer: Current rules, Topic index, status and
# supersession agree with the dated entries.
set -euo pipefail
. "$(dirname "$0")/menard-env.sh"
make decisions-nav-check
