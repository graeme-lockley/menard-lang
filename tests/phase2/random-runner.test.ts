import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../..");

describe.skipIf(!Bun.which("clang"))("LIB-13 seeded test runner", () => {
  let dir: string;
  let cache: string;
  let fixture: string;

  beforeAll(() => {
    dir = realpathSync(mkdtempSync(join(tmpdir(), "menard-random-runner-")));
    cache = realpathSync(mkdtempSync(join(tmpdir(), "menard-random-runner-cache-")));
    fixture = join(dir, "random-fixture.mnd");
    writeFileSync(
      fixture,
      `; @module ${fixture}
import std/int as Int
import std/random as Random
import std/sys as Sys
import std/test as Test

; @test {
;   let a = Random.seed(42)
;   let b = Random.seed(42)
;   Random.int(a) == Random.int(b)
; } => true
; @test {
;   let r = Random.seed(42)
;   let v = Random.int-between(0, 9, r)
;   v >= 0 && v <= 9
; } => true
; @test Test.seed("alpha") == Test.derive-seed(Test.run-seed(), "alpha")
; @test Test.seed("alpha") != Test.seed("beta")
; @test Sys.arg-count() > 0 && Int.from-str(Sys.arg(0)) == Some(Test.default-seed())

pub let marker() -> Int = 1
`,
    );
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
    rmSync(cache, { recursive: true, force: true });
  });

  function runTest() {
    const out = spawnSync(
      process.execPath,
      ["run", "host/src/cli/menard.ts", "run", "src/mn.mnd", "--", "test", fixture],
      {
        cwd: ROOT,
        encoding: "utf8",
        timeout: 180_000,
        env: { ...process.env, MENARD_CACHE: cache },
      },
    );
    if (out.error) throw out.error;
    return out;
  }

  test(
    "runs @test lines with Random and the fixed default seed twice",
    () => {
      const gen = fixture.replace(/\.mnd$/, ".doctest.mnd");
      const first = runTest();
      expect(first.stderr).toBe("");
      expect(first.status).toBe(0);
      expect(first.stdout).toContain(`${gen} ... ok`);
      expect(first.stdout).toMatch(/5 passed/);

      const second = runTest();
      expect(second.stderr).toBe("");
      expect(second.status).toBe(0);
      expect(second.stdout).toContain(`${gen} ... ok`);
      expect(second.stdout).toMatch(/5 passed/);
    },
    240_000,
  );
});
