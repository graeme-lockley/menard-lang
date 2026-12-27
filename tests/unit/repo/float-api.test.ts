import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const floatFile = readFileSync(join(root, "stdlib/float.mnd"), "utf8");

const exports = [...floatFile.matchAll(/^pub\s+(?:let|runtime)\s+([^\s(]+)/gm)].map(
  (m) => m[1]!,
);

describe("std/float API and runtime boundary (LIB-01)", () => {
  test("stdlib/float.mnd exports the documented API and no Float.compare", () => {
    expect(exports).toEqual([
      "from-str",
      "to-str",
      "is-nan",
      "is-infinite",
      "is-finite",
      "nan",
      "infinity",
      "epsilon",
      "f<",
      "f<=",
      "f>",
      "f>=",
      "abs",
      "min",
      "max",
      "sqrt",
      "floor",
      "ceil",
      "round",
      "trunc",
      "to-int",
    ]);
    expect(floatFile).not.toMatch(/^pub\s+(?:let|runtime)\s+compare\b/m);
    expect(floatFile).not.toMatch(/\bFloat\.compare\b/);
  });

  test("stdlib/float.mnd does not import compiler pool", () => {
    expect(floatFile).toContain("import std/string as String");
    expect(floatFile).not.toMatch(/^import\s+std\/int\b/m);
    expect(floatFile).not.toMatch(/^import\s+(?:src\/|\.\.\/src|.*pool)/m);
    expect(floatFile).not.toMatch(/\bpool\b/i);
    expect(floatFile).not.toMatch(/^\s*extern\b/m);
    expect(floatFile).not.toMatch(/\bmn_[a-z_]+\b/);
  });
});
