#!/usr/bin/env bash
# Collector bound and StringBuffer reclaim, as CI's host job runs them.
set -euo pipefail
. "$(dirname "$0")/menard-env.sh"
make memory-checks
