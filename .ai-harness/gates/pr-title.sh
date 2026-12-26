#!/usr/bin/env bash
# The card's frontmatter pr_title is a Conventional Commits title of at most 100 characters;
# a review-item card (with an `item`) must end with the item id in parentheses, e.g.
# `fix(lang): enforce the closure arity limit in the front end (LANG-08)`.
set -euo pipefail
card="${HARNESS_CARD:?}"
python3 - "$card" <<'PY'
import pathlib, re, sys

text = pathlib.Path(sys.argv[1]).read_text()
fm_match = re.match(r"\A---[ \t]*\r?\n(.*?)\r?\n---[ \t]*(?:\r?\n|\Z)", text, re.S)
frontmatter = fm_match.group(1) if fm_match else ""

def field(name):
    line = re.search(rf"(?m)^{re.escape(name)}:[ \t]*(.*)$", frontmatter)
    if not line:
        return ""
    v = line.group(1).strip()
    if len(v) >= 2 and v[0] == v[-1] and v[0] in ('"', "'"):
        v = v[1:-1]
    return v

value = field("pr_title")
if not value:
    sys.exit("pr_title is missing from frontmatter")
if len(value) > 100:
    sys.exit(f"pr_title is {len(value)} chars; max is 100")
types = r"(feat|fix|refactor|docs|perf|test|chore|style|ci|build)"
if not re.fullmatch(rf"{types}(\([a-z0-9.-]+\))?!?: .+", value):
    sys.exit("pr_title is not a Conventional Commits title (type(scope): description)")

item = field("item")
if item:
    suffix = f"({item})"
    if not value.endswith(suffix):
        sys.exit(f"pr_title must end with {suffix} for item {item}")
print("pr-title ok")
PY
