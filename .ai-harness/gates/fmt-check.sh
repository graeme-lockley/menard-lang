#!/usr/bin/env bash
# Every .mnd under src/, stdlib/, examples/ and tests/ is in canonical style (docs/formatting.md).
set -euo pipefail
. "$(dirname "$0")/menard-env.sh"
make fmt-check
