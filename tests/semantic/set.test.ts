import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "../../host/src/interp/index.ts";
import { createLiveHost } from "../../host/src/host/index.ts";

const fixture = join(import.meta.dir, "set.mnd");

const expectedStdout = `empty: []
one: [1]
duplicate insert: [1, 2]
remove missing: [1]
remove present: []
union overlap: [1, 2, 3, 4]
union disjoint: [1, 2, 3, 5, 6]
union empty: [1, 2, 3]
intersection overlap: [3]
intersection disjoint: []
intersection empty: []
difference overlap: [1, 2]
difference disjoint: [1, 2, 3]
difference empty: [1, 2, 3]
subset true: true
subset false: false
subset empty: true
int order: [1, 2, 3]
str order: ["a", "b", "c"]
show int: Set({1 => (), 2 => ()})
show str: Set({"a" => (), "b" => ()})
filter: [2, 3]
fold: 123
map: [0, 1]
int cases: 364
str cases: 31
property failures: 0
`;

function runFixture() {
  const source = new Uint8Array(readFileSync(fixture));
  const out: Uint8Array[] = [];
  const err: Uint8Array[] = [];
  const host = createLiveHost({
    realFs: true,
    argv: [],
    stdout: { write: (b: Uint8Array) => out.push(b) },
    stderr: { write: (b: Uint8Array) => err.push(b) },
  });
  const r = run(source, { path: fixture, host });
  const stdout = out.map((b) => new TextDecoder().decode(b)).join("");
  const stderr = err.map((b) => new TextDecoder().decode(b)).join("");
  return { r, stdout, stderr };
}

describe("LIB-02 std/set semantic fixture", () => {
  test("covers all operations, key order, show spelling, and the sort property", () => {
    const { r, stdout, stderr } = runFixture();
    expect(stderr).toBe("");
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(0n);
    expect(stdout).toBe(expectedStdout);
  });
});
