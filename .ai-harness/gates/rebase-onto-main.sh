#!/usr/bin/env bash
# Rebase the card branch onto origin/main and push it with a lease, before the build agent
# walks its Tasks. A conflict is left in place to resolve (git add, then run this again: it
# continues the rebase and pushes); the lease is pinned to the remote tip known before the
# fetch, so a commit a human pushed meanwhile makes the push fail instead of being overwritten.
set -euo pipefail

in_progress=""
for name in rebase-merge rebase-apply; do
  path="$(git rev-parse --git-path "$name")"
  if [ -e "$path" ]; then
    in_progress="$path"
    break
  fi
done

if [ -n "$in_progress" ]; then
  # A rebase detaches HEAD; git records the branch it is rebasing in head-name.
  branch="$(sed 's|^refs/heads/||' "$in_progress/head-name")"
  if [ -n "$(git diff --name-only --diff-filter=U)" ] || ! GIT_EDITOR=true git rebase --continue >/dev/null; then
    echo "rebase of $branch is still in progress: resolve these, git add them, run this again:" >&2
    git diff --name-only --diff-filter=U >&2
    exit 1
  fi
else
  branch="$(git rev-parse --abbrev-ref HEAD)"
fi
if [ "$branch" = "main" ] || [ "$branch" = "HEAD" ]; then
  echo "HEAD is $branch; rebase a card branch" >&2
  exit 1
fi

old="$(git rev-parse -q --verify "refs/remotes/origin/$branch" || true)"
git fetch -q origin
if ! git rebase -q refs/remotes/origin/main; then
  echo "rebase of $branch onto origin/main conflicts in:" >&2
  git diff --name-only --diff-filter=U >&2
  exit 1
fi
git push -q --force-with-lease="refs/heads/$branch:$old" origin "refs/heads/$branch:refs/heads/$branch"
echo "rebased $branch onto origin/main at $(git rev-parse --short HEAD) and pushed it"
