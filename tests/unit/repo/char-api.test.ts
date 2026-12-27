import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const charFile = readFileSync(join(root, "stdlib/char.mnd"), "utf8");

describe("stdlib/char.mnd exports the documented API", () => {
  test("predicates, ASCII case mapping, and scalar code-point conversion", () => {
    const exports = [
      ...charFile.matchAll(/^pub\s+(?:let|runtime)\s+([A-Za-z0-9_-]+)/gm),
    ].map((m) => m[1]!);
    expect(exports).toEqual([
      "to-code",
      "from-code",
      "is-digit",
      "is-upper",
      "is-lower",
      "is-alpha",
      "is-whitespace",
      "to-upper",
      "to-lower",
    ]);
    expect(charFile).toMatch(/^pub runtime to-code\(c: Char\) -> Int$/m);
    expect(charFile).toMatch(
      /^pub runtime from-code\(n: Int\) -> Maybe Char$/m,
    );
    expect(charFile).not.toMatch(/^\s*(?:pub\s+)?extern\b/m);
    expect(charFile).not.toMatch(/mn_/);
    expect(charFile).not.toMatch(/^import\s+.*\b(?:emit|derive|type)\b/m);
  });

  test("case mapping stays ASCII-only", () => {
    expect(charFile).toMatch(/@test to-upper\('\\u\{E9\}'\) => '\\u\{E9\}'/);
  });
});
