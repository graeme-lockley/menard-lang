#!/usr/bin/env bash
# Open (or update) the card's PR: head facts.branch, base main, Conventional title from the
# card's pr_title field, body in the shape of .github/PULL_REQUEST_TEMPLATE.md. Records facts.pr.
# Land later fast-forwards main to the PR's head and GitHub marks it merged.
set -euo pipefail
: "${HARNESS_CARD:?}"
out="${HARNESS_OUTPUT:?}"
branch="$(python3 -c 'import json,os; print(json.loads(os.environ.get("HARNESS_FACTS") or "{}").get("branch") or "")')"
if [ -z "$branch" ]; then
  echo "facts.branch is not set" >&2
  exit 1
fi
body="$(mktemp)"
trap 'rm -f "$body"' EXIT

title="$(PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$(dirname "$0")" python3 - "$body" <<'PY'
import pathlib, re, sys
from cardlib import TYPES, card_text, field, section

text = card_text()
title, cid, item = field(text, "pr_title"), field(text, "id"), field(text, "item")
issue = field(text, "issue").lstrip("#")
if not title:
    sys.exit("card field pr_title is empty")
if not re.match(rf"^{TYPES}(\([a-z0-9][a-z0-9/_-]*\))?!?: \S", title) or len(title) > 100:
    sys.exit(f"pr_title is not a Conventional Commits title (<=100 chars): {title!r}")
if item and not title.endswith(f"({item})"):
    sys.exit(f"pr_title must end with ({item}), as the repo's item PRs do: {title!r}")

parts = [
    "## Item\n\n"
    f"- Item: {item or '— (not a review item)'}\n"
    f"- Closes: {'#' + issue if issue else '—'}",
]
for heading, name in (("What changed", "Scope"), ("Solution", "Solution"), ("Acceptance criteria", "Acceptance criteria")):
    s = (section(text, name) or "").strip()
    if s:
        parts.append(f"## {heading}\n\n{s}")
parts.append(
    "## Checks\n\n"
    "Run by the harness build gates on this head, in a clean workspace with a cold compile cache:\n\n"
    "- [x] `make fmt-check`, `make typecheck`, `make decisions-nav-check`\n"
    "- [x] `make` and `make test`\n"
    "- [x] `make memory-checks`\n"
    "- [x] `./mn test`\n"
    "- [x] `make check-fixed-point` (skipped only for a docs- or harness-only diff)\n"
    + ("- [x] A commit closes the issue\n" if issue else "")
    + "- [x] Independent review: the card's Review and Quality checklist"
)
parts.append(f"Card: {cid}\n\nLanded by ai-harness `publish: land`; do not merge by hand.")
pathlib.Path(sys.argv[1]).write_text("\n\n".join(parts) + "\n")
print(title)
PY
)"

url="$(gh pr list --head "$branch" --base main --state open --json url --jq '.[0].url // ""')"
if [ -n "$url" ]; then
  gh pr edit "$url" --title "$title" --body-file "$body" >/dev/null
  echo "updated $url"
else
  url="$(gh pr create --base main --head "$branch" --title "$title" --body-file "$body")"
  echo "opened $url"
fi
python3 -c "import json,sys; json.dump({'summary':'PR '+sys.argv[1],'facts':{'pr':sys.argv[1]}}, open(sys.argv[2],'w'))" "$url" "$out"
