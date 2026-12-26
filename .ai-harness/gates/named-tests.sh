#!/usr/bin/env bash
# The card's Approach names at least one test that will lock the behaviour. Menard's proof
# vocabulary is: a colocated `<name>.test.mnd`, a stdlib `; @test expr => value` line, a host
# `test("…")`/`it("…")` case, or a test file path ending in `.test.mnd` / `.test.ts`.
set -euo pipefail
card="${HARNESS_CARD:?}"
python3 - "$card" <<'PY'
import pathlib, re, sys

text = pathlib.Path(sys.argv[1]).read_text()
m = re.search(r"(?ms)^## Approach[ \t]*\n(.*?)(?=^## |\Z)", text)
if m is None:
    sys.exit("no ## Approach section")
approach = m.group(1)

signals = [
    (r"\.test\.(?:mnd|ts)\b", "a test file (…test.mnd / …test.ts)"),
    (r"@test\b", "a stdlib @test line"),
    (r"\btest\s*\(\s*['\"`]", "a test(\"…\") case"),
    (r"\bit\s*\(\s*['\"`]", "an it(\"…\") case"),
    (r"\btest\s+\"", "a test \"…\" block"),
]
for pattern, label in signals:
    m = re.search(pattern, approach)
    if m:
        print("named-tests ok: " + label + " — " + m.group(0))
        sys.exit(0)
sys.exit("Approach names no test lock: name a .test.mnd/.test.ts, @test line, or test(\"…\") case")
PY
