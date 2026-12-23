#!/usr/bin/env bash
# The plan's Acceptance criteria is a table with one row per criterion, AC1 … ACn, each naming
# its evidence and the command that runs it. For a card with an `item`, n is the number of
# `- [ ]` criteria in that review item, so no criterion is silently dropped.
set -euo pipefail
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$(dirname "$0")" python3 - <<'PY'
import re, sys
from cardlib import card_text, field, review_criteria, section

text = card_text()
body = section(text, "Acceptance criteria")
if body is None:
    sys.exit("no ## Acceptance criteria section")
rows, dupes = {}, []
for line in body.splitlines():
    cells = [c.strip() for c in line.strip().strip("|").split("|")]
    if len(cells) >= 4 and re.fullmatch(r"AC\d+", cells[0]):
        if cells[0] in rows:
            dupes.append(cells[0])
        rows[cells[0]] = cells
if dupes:
    sys.exit("Acceptance criteria lists a row more than once: " + ", ".join(dupes))
if not rows:
    sys.exit("Acceptance criteria needs a table: | AC | Criterion | Evidence (file:test) | Command |")

want = None
item = field(text, "item")
if item:
    want = len(review_criteria(item))
    if want == 0:
        sys.exit(f"{item} lists no acceptance criteria in its review section")

bad = []
expected = [f"AC{i}" for i in range(1, (want or len(rows)) + 1)]
for ac in expected:
    cells = rows.get(ac)
    if cells is None:
        bad.append(f"{ac} has no row" + (f" ({item} has {want} criteria)" if want else ""))
        continue
    if any(not c or c in ("…", "-", "—") for c in cells[1:4]):
        bad.append(f"{ac} needs a criterion, evidence and a command")
extra = sorted(set(rows) - set(expected), key=lambda a: int(a[2:]))
if extra:
    bad.append("rows beyond the criteria: " + ", ".join(extra))
if bad:
    sys.exit("; ".join(bad))
print(f"acceptance ok: {len(expected)} criteria with evidence")
PY
