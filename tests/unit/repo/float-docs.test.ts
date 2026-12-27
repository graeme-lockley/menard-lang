import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const floatSource = read("stdlib/float.mnd");
const stdlib = read("docs/stdlib.md");
const guide = read("docs/guide.md");
const spec = read("docs/menard-spec.md");
const decisions = read("docs/decisions.md");
const runtimeAbi = read("docs/runtime-abi.md");

function section(md: string, startHeading: string): string {
  const start = md.indexOf(startHeading);
  expect(start).toBeGreaterThanOrEqual(0);
  const level = startHeading.match(/^#+/)![0].length;
  const rest = md.slice(start + startHeading.length);
  const next = rest.search(new RegExp(`\\n#{1,${level}} `));
  return md.slice(start, next >= 0 ? start + startHeading.length + next : md.length);
}

const liveExports = [
  ...floatSource.matchAll(/^pub\s+(?:let|runtime)\s+([^\s(]+)/gm),
].map((m) => m[1]!);

describe("LIB-01 documentation sync", () => {
  test("docs/stdlib.md Float section mentions every live export and total order", () => {
    const floatSection = section(stdlib, "## Float");
    expect(liveExports.length).toBe(21);
    for (const name of liveExports) expect(floatSection).toContain(`\`${name}`);
    expect(floatSection).toContain("§2.13");
    expect(floatSection).toContain("mn_format_float");
    expect(floatSection).toContain("formatFloat");
    expect(floatSection).toContain("total order");
    expect(floatSection).toContain("-inf < finite < +inf < nan");
    expect(floatSection).toContain("-0.0 < 0.0");
    expect(floatSection).toContain("no `Float.compare`");
    expect(floatSection).toContain("DBL_MIN");
    expect(floatSection).toContain("DBL_MAX");
    expect(floatSection).toContain("ties to even");
    expect(floatSection).toContain("2^53");

    const intSection = section(stdlib, "## Int");
    expect(intSection).toContain("to-float");
    expect(intSection).toContain("ties to even");
    expect(intSection).toContain("std/float");
  });

  test("docs/guide.md Values and functions links to stdlib.md#float", () => {
    const values = section(guide, "## Values and functions");
    expect(values).toContain("stdlib.md#float");
    expect(values).toContain("Float.compare");
  });

  test("docs/menard-spec.md §2.8.3 and §2.12 agree", () => {
    const stdlibSpec = section(spec, "#### 2.8.3 The standard library");
    expect(stdlibSpec).toContain("std/float");
    for (const name of liveExports) expect(stdlibSpec).toContain(name);
    expect(stdlibSpec).toMatch(/`std\/int`.*`from-str`.*`to-float`/);
    expect(stdlibSpec).toContain("not a seam module");
    expect(stdlibSpec).toContain("no `extern`");

    const orderSpec = section(
      spec,
      "### 2.12 Three predicates: showable, orderable, equatable",
    ).replace(/\s+/g, " ");
    expect(orderSpec).toContain("Float is orderable");
    expect(orderSpec).toContain("-inf < finite < +inf < nan");
    expect(orderSpec).toContain("-0.0 < 0.0");
    expect(orderSpec).toContain("no `Float.compare`");
    expect(orderSpec).toContain("only comparator");
    expect(orderSpec).toContain("named helpers");
    expect(orderSpec).toContain("DBL_MIN");
    expect(orderSpec).toContain("DBL_MAX");

    expect(runtimeAbi).toContain("Float runtime (LIB-01");
    expect(runtimeAbi).toContain("not a seam module");
    for (const symbol of [
      "mn_float_parse",
      "mn_float_is_nan",
      "mn_float_is_infinite",
      "mn_float_to_int_trunc",
      "mn_float_sqrt",
      "mn_float_floor",
      "mn_float_ceil",
      "mn_float_round",
      "mn_float_trunc",
    ]) {
      expect(runtimeAbi).toContain(symbol);
    }

    expect(decisions).toContain('id="d-2026-12-30-lib-01"');
    expect(decisions).toContain(
      "## 2026-12-30 — `std/float`: strict decimal parse, canonical text, total order and IEEE operations (LIB-01)",
    );
    expect(decisions).toMatch(
      /\[2026-12-30 —[^\]]*\(LIB-01\)\]\(#d-2026-12-30-lib-01\)/,
    );
    const adr = section(
      decisions,
      "## 2026-12-30 — `std/float`: strict decimal parse, canonical text, total order and IEEE operations (LIB-01)",
    );
    expect(adr).toContain("**Status:** current");
    expect(adr).toContain("DBL_MIN");
    expect(adr).toContain("DBL_MAX");
    expect(adr).toContain("total order");
    expect(adr).toContain("no `Float.compare`");
    expect(adr).toContain("ties-to-even");
  });

  test("examples/float-ops.mnd uses std/float", () => {
    const example = read("examples/float-ops.mnd");
    expect(example).toContain("import std/float as Float");
    expect(example).toContain("Float.to-str");
    expect(example).toContain("Float.from-str");
    expect(example).toContain("Float.f<");
    expect(example).toContain("Float.f<=");
    expect(example).toContain("Float.nan()");
    expect(example).toContain("Float.infinity()");
    expect(example).toContain("Float.epsilon()");
    expect(example).toContain("Float.sqrt");
    expect(example).toContain("Float.min");
    expect(example).toContain("Float.max");
    expect(example).toContain("Int.to-float");
    expect(example).toContain("Float.to-int");
    expect(example).not.toMatch(/\bmi_|\bmn_/);
    expect(read("examples/README.md")).toContain("`float-ops.mnd` | `std/float`");

    const ids = section(guide, "## Values and functions");
    expect(ids).toContain("stdlib.md#float");
  });
});
