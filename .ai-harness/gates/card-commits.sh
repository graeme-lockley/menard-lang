#!/usr/bin/env bash
# Every commit on the card branch is Conventional Commits with Card: <this card's id>.
set -euo pipefail
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$(dirname "$0")" python3 - <<'PY'
import re, sys
from cardlib import TYPES, card_text, commit_messages, field

cid = field(card_text(), "id")
if not cid:
    sys.exit("card frontmatter needs id")
subj = re.compile(rf"^{TYPES}(\([^)]+\))?!?: .+")
bad = 0
for msg in commit_messages():
    subject = msg.split("\n", 1)[0]
    if not subj.match(subject):
        print(f"not conventional: {subject}", file=sys.stderr)
        bad = 1
    if not re.search(rf"(?m)^Card: {re.escape(cid)}$", msg):
        print(f"missing Card: {cid} in: {subject}", file=sys.stderr)
        bad = 1
if bad:
    sys.exit(1)
print(f"commits carry Card: {cid}")
PY
