#!/usr/bin/env bash
# Mechanical fixup before the build check gates: format every .mnd the branch changed into
# canonical style, commit only those edits and stamp facts.sha from the new HEAD. The build
# agent does not format by hand, so an unformatted commit cannot bounce the fmt-check gate.
set -euo pipefail
card="${HARNESS_CARD:?}"
out="${HARNESS_OUTPUT:?}"

cid="$(python3 - "$card" <<'PY'
import pathlib, re, sys

text = pathlib.Path(sys.argv[1]).read_text()
if not text.startswith("---"):
    sys.exit("card has no frontmatter")
fm = text.split("---", 2)[1]
m = re.search(r"(?m)^id:\s*(.+)$", fm)
if not m:
    sys.exit("card frontmatter needs id")
cid = m.group(1).strip().strip('"').strip("'")
if not cid:
    sys.exit("card frontmatter needs id")
print(cid)
PY
)"

# host/node_modules is gitignored, so a reused workspace may have none. The host CLI formats
# without a compiled ./mn, so this runs before the cold `make` in the mn gate.
if ! (cd host && bun install --frozen-lockfile >/dev/null); then
  echo "fixup: cd host && bun install --frozen-lockfile failed" >&2
  exit 1
fi

dirty() {
  [ -n "$(git status --porcelain)" ]
}

if dirty; then
  echo "fixup: workspace dirty; skipping format and commit"
else
  changed="$(git diff --name-only origin/main...HEAD | grep '\.mnd$' | grep -v '^tests/negative/' || true)"
  if [ -n "$changed" ]; then
    # shellcheck disable=SC2086  # words are file paths, split on purpose
    bun run host/src/cli/menard.ts fmt $changed
  fi
  if [ -n "$(git status --porcelain)" ]; then
    git add -u
    if ! git diff --cached --quiet; then
      if ! git commit -m "chore(fmt): apply mechanical formatting" \
          -m "The fixup gate formatted the .mnd files this branch changed." \
          -m "Card: $cid"; then
        echo "fixup: git commit failed" >&2
        exit 1
      fi
      echo "fixup: committed mechanical formatting"
    fi
  fi
fi

sha="$(git rev-parse HEAD)"
mkdir -p .harness
tmp=".harness/output.json.tmp.$$"
python3 - "$sha" "$tmp" <<'PY'
import json, sys
with open(sys.argv[2], "w") as f:
    json.dump({"summary": "fixup: stamped facts.sha", "facts": {"sha": sys.argv[1]}}, f, separators=(",", ":"))
PY
mv "$tmp" "$out"
echo "fixup: stamped facts.sha $sha"
