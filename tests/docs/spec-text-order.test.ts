import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { section } from "./harness.ts";

const root = join(import.meta.dir, "..", "..");
const spec = readFileSync(join(root, "docs/menard-spec.md"), "utf8");
const flat = (s: string) => s.replace(/\s+/g, " ");

const predicates = flat(section(spec, "### 2.12 Three predicates: showable, orderable, equatable"));
const textForms = flat(section(spec, "### 2.13 Canonical text forms (normative)"));

test("spec §2.13 canonical text forms match LANG-01 and LANG-02", () => {
  for (const phrase of [
    "bare name: `None`, `Red`, `Empty`, `JsonNull` — no parentheses",
    "call syntax: `Some(1)`, `Ok(3)`, `Rgb(1, 2, 3)` — comma-space between fields",
    "record | `Point(1, 2)`",
    "`[1, 2, 3]` — comma-space between elements",
    '`{"a" => 1, "b" => 2}` in sorted key order',
    'product / n-tuple | `(1, "a", true)`',
    "`None`, `Some(1)`, `Err(\"x\")`, `Ok(3)`",
    "`Ref`, `StringBuffer`, `Fn` | **no spelling — a compile error to show**",
    "Constructor-call text (LANG-01)",
    "shortest round-trip decimal",
    "Ryu",
    "`mn_format_float`",
    "always a float lexeme",
    "non-finites are `nan`, `inf`, `-inf`",
    "`0.0` / `-0.0` distinct in text and under `=`",
    "`0x7FF8000000000000`",
    "`nan = nan`",
    "reads back through the reader as a value equal to the original under `=`",
    "`Float` text obeys LANG-02: `nan`, `inf`, and `-inf` are the only non-finite lexemes",
  ]) {
    expect(textForms).toContain(phrase);
  }
  expect(textForms).not.toContain("`[e1 e2 …]`");
});

test("spec §2.12 and §2.13 Float monotonic order and exclusions", () => {
  for (const phrase of [
    "`Float` | **yes** | monotonic bit order (below)",
    "`if (sign) ~bits else bits | 0x8000000000000000`, compared as `uint64`",
    "-inf < finite negative < -0.0 < 0.0 < finite positive < +inf < nan",
    "-0.0 < 0.0",
    "`0x7FF8000000000000`",
    "`nan = nan` and `compare(nan, nan) = 0`",
    "-0.0 = 0.0` is false",
    "| `Ref`, `StringBuffer`, `Fn` | **no** |",
    "`Ref`, `StringBuffer` and `Fn` are **neither orderable nor showable**",
  ]) {
    expect(predicates).toContain(phrase);
  }
  expect(textForms).toContain("`0.0` / `-0.0` distinct in text and under `=`");
  expect(textForms).toContain("`0x7FF8000000000000`");
  expect(textForms).toContain("`nan = nan`");
});
