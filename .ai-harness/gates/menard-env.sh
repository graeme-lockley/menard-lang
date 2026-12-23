# Sourced by gates that build or test Menard. Scrubs the harness's own variables (see
# harness-env.sh), gives this workspace its own compile cache under the gitignored build/
# instead of the host's shared ~/.menard, and installs host dependencies: host/node_modules is
# gitignored, so a fresh workspace has none and `make typecheck` / `make test` would fail.
. "$(dirname "${BASH_SOURCE[0]}")/harness-env.sh"
export MENARD_CACHE="$PWD/build/menard-cache"
if ! (cd host && bun install --frozen-lockfile >/dev/null); then
  echo "cd host && bun install --frozen-lockfile failed" >&2
  exit 1
fi

# changed_outside lists files this branch changed whose path does not match any of the given
# extended regexes; empty output means the branch only touched those paths.
changed_outside() {
  local pattern
  pattern="$(IFS='|'; echo "$*")"
  git diff --name-only origin/main...HEAD | grep -Ev "$pattern" || true
}
