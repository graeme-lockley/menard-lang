#!/usr/bin/env bash
# Fail a card branch that no longer rebases cleanly onto origin/main, naming the conflicted
# paths, so the review column can send it back to build before land meets the conflict.
set -euo pipefail
git fetch -q origin
set +e
out="$(git merge-tree --write-tree --name-only --no-messages refs/remotes/origin/main HEAD)"
status=$?
set -e
case $status in
  0) echo "rebases cleanly onto origin/main" ;;
  1)
    echo "conflicts with origin/main in:" >&2
    echo "$out" | tail -n +2 | sed '/^$/,$d' >&2
    exit 1
    ;;
  *)
    echo "git merge-tree could not check the branch (exit $status)" >&2
    exit 2
    ;;
esac
