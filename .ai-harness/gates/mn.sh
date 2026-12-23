#!/usr/bin/env bash
# Cold build of ./mn: the interpreter compiles src/mn.mnd and clang links it. The workspace's
# compile cache is cleared first so the gate proves the tree from nothing; later gates in this
# run reuse what this one builds.
set -euo pipefail
. "$(dirname "$0")/menard-env.sh"
rm -rf "$MENARD_CACHE"
make
