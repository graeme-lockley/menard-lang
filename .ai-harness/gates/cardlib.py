"""Helpers the gate scripts share: the card's frontmatter and sections, and the acceptance
criteria of the review item the card's `item` names."""
import json
import os
import pathlib
import re
import subprocess

ROOT = pathlib.Path(__file__).resolve().parents[2]
TYPES = r"(feat|fix|docs|refactor|test|perf|build|ci|chore|style|revert)"


def card_text():
    return pathlib.Path(os.environ["HARNESS_CARD"]).read_text()


def frontmatter(text):
    if not text.startswith("---"):
        raise SystemExit("card has no frontmatter")
    return text.split("---", 2)[1]


def field(text, name):
    m = re.search(rf"(?m)^{re.escape(name)}:\s*(.+)$", frontmatter(text))
    return m.group(1).strip().strip('"').strip("'") if m else ""


def section(text, name):
    m = re.search(rf"(?ms)^## {re.escape(name)}[ \t]*\n(.*?)(?=^## |\Z)", text)
    return m.group(1) if m else None


def facts():
    return json.loads(os.environ.get("HARNESS_FACTS") or "{}")


def review_criteria(item):
    """The `- [ ]` acceptance criteria of the `### ITEM —` section in docs/reviews/, in order."""
    for path in sorted((ROOT / "docs/reviews").glob("*.md")):
        m = re.search(rf"(?ms)^### {re.escape(item)} —.*?(?=^### |\Z)", path.read_text())
        if m:
            break
    else:
        raise SystemExit(f"{item} has no ### section in docs/reviews/")
    ac = re.search(r"(?ms)^\*\*Acceptance criteria\.\*\*\s*\n(.*?)(?=^\*\*|\Z)", m.group(0))
    if not ac:
        raise SystemExit(f"{item} has no **Acceptance criteria.** list in {path.relative_to(ROOT)}")
    return [b.strip() for b in re.findall(r"(?m)^- \[[ xX]\] (.+)$", ac.group(1))]


def commit_messages(rev="origin/main..HEAD"):
    raw = subprocess.check_output(["git", "log", "--no-merges", "--format=%B%x1e", rev], text=True)
    return [m.strip("\n") for m in raw.split("\x1e") if m.strip()]
