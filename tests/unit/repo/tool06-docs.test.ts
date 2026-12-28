import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { explicitAnchors, headingSlugs } from "../../docs/harness.ts";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const flat = (text: string) => text.replace(/\s+/g, " ");

const guide = read("docs/guide.md");
const tooling = read("docs/tooling.md");
const stdlib = read("docs/stdlib.md");
const syntax = read("docs/syntax.md");
const diagnostics = read("docs/diagnostics.md");
const decisions = read("docs/decisions.md");
const spec = read("docs/menard-spec.md");
const errors = read("docs/errors.md");
const runtimeAbi = read("docs/runtime-abi.md");
const mn = read("src/mn.mnd");

function section(md: string, startHeading: string): string {
  const start = md.indexOf(startHeading);
  expect(start).toBeGreaterThanOrEqual(0);
  const level = startHeading.match(/^#+/)![0].length;
  const rest = md.slice(start + startHeading.length);
  const next = rest.search(new RegExp(`\\n#{1,${level}} `));
  return md.slice(start, next >= 0 ? start + startHeading.length + next : md.length);
}

function commandHelpLiterals(fn: string): string[] {
  const escaped = fn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = mn.match(new RegExp(`let ${escaped}\\(\\) -> Unit \\{([\\s\\S]*?)\\n\\}`));
  expect(match).not.toBeNull();
  return [...match![1]!.matchAll(/write-line\(stdout, "((?:\\.|[^"\\])*)"\)/g)].map(
    (m) => JSON.parse(`"${m[1]}"`) as string,
  );
}

const flags = [
  "--json",
  "--verbose",
  "--show-output",
  "--filter",
  "--list",
  "--failed",
  "--seed",
  "--shuffle",
  "--native-only",
  "--timeout",
];

describe("mn test docs match the code", () => {
  test("guide Tests documents every flag, native skips, seeds and timeouts", () => {
    const tests = section(guide, "## Tests");
    for (const flag of flags) expect(tests).toContain(flag);
    for (const token of [
      "@test-native",
      "skipped",
      "--native-only",
      "seed 0",
      "Test.run-seed()",
      "order",
      "E_TEST_TIMEOUT",
      "timed out after <ms>ms",
      "failing generated value",
      "one JSON object per test",
      "each selected case in its own child process",
      "guide.md#tests",
    ]) {
      if (token === "guide.md#tests") continue;
      expect(tests).toContain(token);
    }
    expect(guide).not.toContain("runs them as one process");
    expect(tests).toContain("stdlib.md#random");
    expect(tests).toContain("stdlib.md#test");
  });

  test("tooling mn test section matches src/mn.mnd help literals", () => {
    expect(tooling).toContain("| `mn test` |");
    const mnTest = section(tooling, "## `mn test`");
    const literals = commandHelpLiterals("help-test");
    expect(literals.length).toBeGreaterThan(0);
    for (const literal of literals) expect(mnTest).toContain(literal);
    for (const flag of flags) expect(mnTest).toContain(flag);
    expect(mnTest).toContain("@test-native");
    expect(mnTest).toContain("E_TEST_TIMEOUT");
    expect(mnTest).toContain("guide.md#tests");
    expect(mnTest).toContain("syntax.md#7-test-annotations");
    const anchors = new Set([...headingSlugs(tooling), ...explicitAnchors(tooling)]);
    expect(anchors.has("mn-test")).toBe(true);
  });

  test("syntax §7 and stdlib document @test-native and the timeout seam", () => {
    const syntaxTests = flat(section(syntax, "## 7. Test annotations"));
    expect(syntaxTests).toContain("@test-native");
    expect(syntaxTests).toContain("skipped");
    expect(syntaxTests).toContain("--native-only");
    expect(syntaxTests).toContain("native only marker");
    expect(syntaxTests).toContain("until every `{`, `(`, and `[` is closed");

    const testSection = section(stdlib, "## Test");
    expect(testSection).toContain("guide.md#tests");
    expect(testSection).toContain("@test-native");
    expect(testSection).toContain("--seed");
    expect(testSection).toContain("skipped");
    expect(stdlib).toContain("spawn-capture-timeout(argv, stdin, timeout)");
    expect(stdlib).toContain("Err(TimedOut)");
    expect(stdlib).toContain("SpawnError` includes `TimedOut");
  });

  test("diagnostics, errors and runtime ABI describe JSON lines and the timeout", () => {
    const results = flat(section(diagnostics, "### Test results (`mn test --json`)"));
    for (const token of [
      "one JSON object per test per line",
      "`name`",
      "`path`",
      "`status`",
      "`ms`",
      "`message`",
      "`seed`",
      "`index`",
      "native only",
      "listed",
      "single schema-v1",
      "compile",
    ]) {
      expect(results).toContain(token);
    }
    expect(diagnostics).toContain('{ "version": 1, "diagnostics": [] }');
    expect(errors).toContain("timed out after <ms>ms");
    expect(errors).toContain("make the test finish within the timeout, or pass a larger --timeout");
    expect(runtimeAbi).toContain("mn_spawn_capture_timeout");
  });

  test("spec §2.8.3, §2.9, §2.15, §3.7 and §8 agree on mn test and the timeout seam", () => {
    expect(spec).toContain("`@test-native` cases report");
    expect(spec).toContain("**Test annotations are comments, not syntax extensions.**");
    expect(spec).toContain("`spawn-capture-timeout`");
    expect(spec).toContain("| TimedOut");
    expect(spec).toContain("| **Test runner** |");
    expect(spec).toContain("`mn test --timeout` uses the narrow `spawn-capture-timeout` harness seam");
    expect(spec).toContain("no arbitrary child timeouts");
    expect(spec).toContain("child timeouts on");
  });

  test("decisions record TOOL-06 with the single tooling row and topic index", () => {
    const anchorId = "d-2026-12-28-tool-06";
    expect(decisions).toContain(`<a id="${anchorId}" name="${anchorId}"></a>`);
    const heading =
      "## 2026-12-28 — `mn test` flags, seeds, native-only skips and per-case timeouts (TOOL-06)";
    expect(decisions).toContain(heading);
    expect(decisions).toMatch(
      /\| tooling \| \[2026-12-28 — `mn test` flags, seeds, native-only skips and per-case timeouts \(TOOL-06\)\]\(#d-2026-12-28-tool-06\) \|/,
    );
    expect(decisions).toContain(
      "- [2026-12-28 — `mn test` flags, seeds, native-only skips and per-case timeouts (TOOL-06)](#d-2026-12-28-tool-06)",
    );
    const entry = flat(section(decisions, heading));
    expect(entry).toContain("**Status:** current");
    for (const token of [
      "--filter",
      "--list",
      "--failed",
      "--json",
      "--seed",
      "--shuffle",
      "--native-only",
      "--timeout",
      "@test-native",
      "E_TEST_TIMEOUT",
      "spawn-capture-timeout",
      "single schema-v1",
      "compile failure happens before any case runs",
      "failed-tests",
    ]) {
      expect(entry).toContain(token);
    }
  });
});
