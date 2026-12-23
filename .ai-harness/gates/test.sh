#!/usr/bin/env bash
# Host unit, corpus, fuzz, semantic and negative tests.
set -euo pipefail
. "$(dirname "$0")/menard-env.sh"
make test
