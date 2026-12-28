import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLiveHost } from "../../host/src/host/index.ts";
import { run } from "../../host/src/interp/pipeline.ts";

const ROOT = join(import.meta.dir, "../..");

describe.skipIf(!Bun.which("clang"))("LIB-13 seeded test runner", () => {
  let dir: string;
  let cache: string;
  let fixture: string;
  let dualFixture: string;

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
    dualFixture = join(dir, "dual-import.mnd");
    writeFileSync(
      dualFixture,
      `; @module ${dualFixture}
import std/random as Rng
pub import std/random (Random)

pub let draw(r: Random) -> Int = Rng.int(r)

let main() -> Int = 0
`,
    );
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
    rmSync(cache, { recursive: true, force: true });
  });

  function runDriver(args: string[]) {
    return spawnSync(
      process.execPath,
      ["run", "host/src/cli/menard.ts", "run", "src/mn.mnd", "--", ...args],
      {
        cwd: ROOT,
        encoding: "utf8",
        timeout: 180_000,
        env: { ...process.env, MENARD_CACHE: cache },
      },
    );
  }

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

  test("run-seed falls back to default-seed for missing or invalid arg(0)", () => {
    const path = join(dir, "seed-fallback.mnd");
    const src = `import std/test as Test\n\nTest.run-seed()\n`;
    writeFileSync(path, src);
    for (const argv of [[], ["not-an-integer"]]) {
      const host = createLiveHost({ realFs: true, argv });
      const r = run(src, { path, host });
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.value).toEqual({ tag: "int", value: 0n });
    }
  });

  test(
    "--seed reaches Test.run-seed and failing for-all output names seed and failing value",
    () => {
      const path = join(dir, "seeded-failure.test.mnd");
      writeFileSync(
        path,
        `; @module ${path}
import std/test as Test

test "seed reaches run-seed" = Test.run-seed() == 42

test "for-all failure" = Test.for-all(Test.run-seed(), 5, fn (_) = 3, fn (v) = v >= 5).passed
`,
      );
      const seeded = spawnSync(
        process.execPath,
        [
          "run",
          "host/src/cli/menard.ts",
          "run",
          "src/mn.mnd",
          "--",
          "test",
          path,
          "--seed",
          "42",
          "--verbose",
        ],
        {
          cwd: ROOT,
          encoding: "utf8",
          timeout: 180_000,
          env: { ...process.env, MENARD_CACHE: cache },
        },
      );
      if (seeded.error) throw seeded.error;
      expect(seeded.status).toBe(1);
      expect(seeded.stdout).toContain("seed 42\n");
      expect(seeded.stdout).toContain("pass seed reaches run-seed");
      expect(seeded.stdout).toContain('failing Some("3");');
      expect(seeded.stdout).toContain(
        "for-all failed at iteration 1/5 (seed 42): 3",
      );
      expect(seeded.stderr).toContain("assertion failed: for-all failure");

      const defaultSeed = spawnSync(
        process.execPath,
        [
          "run",
          "host/src/cli/menard.ts",
          "run",
          "src/mn.mnd",
          "--",
          "test",
          path,
          "--filter",
          "seed reaches run-seed",
        ],
        {
          cwd: ROOT,
          encoding: "utf8",
          timeout: 180_000,
          env: { ...process.env, MENARD_CACHE: cache },
        },
      );
      if (defaultSeed.error) throw defaultSeed.error;
      expect(defaultSeed.status).toBe(1);
      expect(defaultSeed.stdout).toContain("seed 0\n");
    },
    240_000,
  );

  test("for-all panics on negative iterations", () => {
    const path = join(dir, "negative-iterations.mnd");
    const src = `import std/test\n\nlet main() -> Int {\n  let r = for-all(1, -1, fn (_) = 0, fn (_) = true)\n  0\n}\n`;
    writeFileSync(path, src);
    const r = run(src, {
      path,
      host: createLiveHost({ realFs: true, argv: [] }),
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.kind).toBe("panic");
      if (r.kind === "panic") expect(r.message).toBe("Test.for-all: negative iterations");
    }
  });

  test("driver emit flattens alias plus selective pub import", () => {
    const bc = join(dir, "dual-import.bc");
    const out = runDriver(["emit", dualFixture, bc, "--clean"]);
    expect(out.error).toBeUndefined();
    expect(out.stderr).toBe("");
    expect(out.status).toBe(0);
  }, 180_000);
});
