#!/usr/bin/env bash
# The colocated *.test.mnd suite on the ./mn the mn gate built.
set -euo pipefail
. "$(dirname "$0")/menard-env.sh"
if [ ! -x ./mn ]; then
  echo "./mn is missing; the mn gate builds it" >&2
  exit 1
fi
make native-test
