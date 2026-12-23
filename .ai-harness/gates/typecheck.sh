#!/usr/bin/env bash
# tsc --noEmit over the host interpreter and its tools.
set -euo pipefail
. "$(dirname "$0")/menard-env.sh"
make typecheck
