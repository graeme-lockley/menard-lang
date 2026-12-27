import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const randomSource = read("stdlib/random.mnd");
const testSource = read("stdlib/test.mnd");
const docsStdlib = read("docs/stdlib.md");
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

function docCommentBefore(source: string, declaration: string): string {
  const at = source.indexOf(declaration);
  expect(at).toBeGreaterThanOrEqual(0);
  const lines = source.slice(0, at).split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  const comment: string[] = [];
  while (lines.length > 0 && lines[lines.length - 1]!.startsWith(";")) {
    comment.unshift(lines.pop()!);
  }
  return comment.join("\n");
}

const pubLets = (source: string) => [
  ...source.matchAll(/^pub\s+let\s+([^\s(\[]+)/gm),
].map((m) => m[1]!);

const expectedRandomExports = [
  "seed",
  "int",
  "int-between",
  "float",
  "bool",
  "choice",
  "shuffle",
];

const expectedTestExports = [
  "default-seed",
  "run-seed",
  "derive-seed",
  "seed",
  "discover",
  "count-lines",
  "summary-text",
  "summary",
  "for-all",
];

const randomExports = pubLets(randomSource);
const testExports = pubLets(testSource);

describe("LIB-13 documentation sync", () => {
  test("stdlib/random.mnd is a pure-Menard @stable SplitMix64 module", () => {
    expect(randomSource).toContain("; @module std/random");
    expect(randomSource).toContain("; @stable");
    expect(randomSource).toMatch(/^pub record Random\s*\{/m);
    const code = randomSource
      .split("\n")
      .filter((line) => !line.trimStart().startsWith(";"))
      .join("\n");
    expect(code).not.toMatch(/\bextern\b/);
    expect(code).not.toMatch(/\bruntime\b/);
    expect(randomSource).not.toMatch(/^import std\/(time|sys|io|fs|proc)\b/m);
    expect(code).not.toMatch(/\bmn_[a-z]/);
    expect(randomSource).toMatch(/not for cryptography/i);
  });

  test("every random export is documented with a @test and matches docs/stdlib.md", () => {
    expect(randomExports).toEqual(expectedRandomExports);
    for (const name of randomExports) {
      const declaration = `pub let ${name}`;
      const doc = docCommentBefore(randomSource, declaration);
      expect(doc).toContain("; @test");
      const randomSection = section(docsStdlib, "## Random");
      expect(randomSection).toContain(`\`${name}`);
    }

    const randomSection = section(docsStdlib, "## Random");
    expect(randomSection).toContain("SplitMix64");
    expect(randomSection).toContain("explicit `Random` handle");
    expect(randomSection).toContain("Ref");
    expect(randomSection).toContain("neither showable nor orderable");
    expect(randomSection).toContain("rejection sampling");
    expect(randomSection).toMatch(/not for cryptography/i);
  });

  test("every new std/test export has a @test and matches the Generative tests section", () => {
    expect(testExports).toEqual(expectedTestExports);
    for (const name of [
      "default-seed",
      "run-seed",
      "derive-seed",
      "seed",
      "for-all",
    ]) {
      const doc = docCommentBefore(testSource, `pub let ${name}`);
      expect(doc).toContain("; @test");
    }
    expect(testSource).toMatch(/^pub record TestResult\s*\{/m);

    const testSection = section(docsStdlib, "## Test");
    const generative = section(testSection, "### Generative tests");
    for (const name of [
      ...testExports,
      "TestResult",
    ]) {
      expect(testSection).toContain(`\`${name}`);
    }
    expect(generative).toContain("TestResult");
    expect(generative).toContain("`for-all(seed, iterations, gen, prop)`");
    expect(generative).toContain("`default-seed()`");
    expect(generative).toContain("`run-seed()`");
    expect(generative).toContain("`derive-seed(run, name)`");
    expect(generative).toContain("`seed(name)`");
    expect(generative).toContain("default seed of `0`");
    expect(generative).toContain("derived seed");
    expect(generative).toContain("showable");
    expect(generative).toContain("negative iterations");
    expect(generative).toMatch(/not for\ncryptography/i);
  });

  test("spec §2.8.3 lists the new rows and the pure-Menard boundary", () => {
    const stdlibSpec = section(spec, "### 2.8.3 The standard library");
    const randomRow = stdlibSpec
      .split("\n")
      .find((line) => line.startsWith("| `std/random`"));
    expect(randomRow).toBeDefined();
    for (const name of randomExports) {
      expect(randomRow).toContain(`\`${name}\``);
    }
    expect(randomRow).toMatch(/pure Menard/);
    expect(randomRow).toMatch(/not for cryptography/);

    const testRow = stdlibSpec
      .split("\n")
      .find((line) => line.startsWith("| `std/test`"));
    expect(testRow).toBeDefined();
    for (const name of [
      "TestResult",
      "default-seed",
      "run-seed",
      "derive-seed",
      "seed",
      "for-all",
    ]) {
      expect(testRow).toContain(`\`${name}\``);
    }
    expect(stdlibSpec).toContain("`std/random` is pure Menard");
    expect(stdlibSpec).toContain("no runtime operation, no `extern`");
    expect(stdlibSpec).toContain("`Ref` limbs");
    expect(stdlibSpec).toContain("neither\nshowable nor orderable");
    expect(stdlibSpec).toContain("not for cryptography");
  });

  test("docs/guide.md Tests shows seeding, for-all, TestResult, and the non-crypto note", () => {
    const tests = section(guide, "## Tests");
    expect(tests).toContain("import std/random as Random");
    expect(tests).toContain("Test.seed");
    expect(tests).toContain("Test.for-all");
    expect(tests).toContain("TestResult");
    expect(tests).toContain("seed(\"bounded\")");
    expect(tests).toContain("for-all(");
    expect(tests).toContain("check.passed");
    expect(tests).toMatch(/not\nfor cryptography/);
    expect(tests).toContain("stdlib.md#random");
  });

  test("docs/runtime-abi.md has no mn_random symbol", () => {
    expect(runtimeAbi).not.toContain("mn_random");
    expect(runtimeAbi).not.toMatch(/\brandom\b/i);
  });

  test("docs/decisions.md has a dated (LIB-13) entry indexed under types", () => {
    const match = decisions.match(
      /<a id="(d-(\d{4}-\d{2}-\d{2})-lib-13)" name="\1"><\/a>\s*\n## \2 — Seeded SplitMix64 randomness and generative tests \(LIB-13\)\n\n\*\*Status:\*\* current/,
    );
    expect(match).not.toBeNull();
    const anchor = match![1]!;

    const types = section(decisions, "### types");
    expect(types).toContain(
      `[2026-12-31 — Seeded SplitMix64 randomness and generative tests (LIB-13)](#${anchor})`,
    );

    const entry = decisions.slice(decisions.indexOf(`<a id="${anchor}"`));
    const end = entry.indexOf("\n---\n", 1);
    const body = end >= 0 ? entry.slice(0, end) : entry;
    expect(body).toContain("SplitMix64");
    expect(body).toContain("four little-endian 16-bit limbs");
    expect(body).toContain("not for\ncryptography");
    expect(body).toContain("default-seed() = 0");
    expect(body).toContain("Shrinking");
    expect(body).toContain("deferred");
    expect(body).toContain("TOOL-06");
  });
});
