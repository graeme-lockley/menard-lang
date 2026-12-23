#!/usr/bin/env bash
# A card with an `issue` must close it: some commit on the branch says `Closes #<issue>`, so
# landing on main closes the GitHub issue. A card with no `issue` skips.
set -euo pipefail
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$(dirname "$0")" python3 - <<'PY'
import re, sys
from cardlib import card_text, commit_messages, field

issue = field(card_text(), "issue").lstrip("#")
if not issue:
    print("card has no issue; skip")
    sys.exit(0)
if not issue.isdigit():
    sys.exit(f"issue must be a GitHub issue number, not {issue!r}")
closes = re.compile(rf"(?mi)^(close[sd]?|fix(e[sd])?|resolve[sd]?) #{issue}\b")
if not any(closes.search(m) for m in commit_messages()):
    sys.exit(f"no commit says `Closes #{issue}`")
print(f"closes #{issue}")
PY
