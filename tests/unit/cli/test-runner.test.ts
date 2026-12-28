import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../../..");
const HOST = join(ROOT, "host/src/cli/menard.ts");
const MN = join(ROOT, "mn");
const hasMn = existsSync(MN);

type RunResult = {
  status: number | null;
  stdout: string;
  stderr: string;
};

type JsonLine = {
  index: number;
  message: string;
  ms: number;
  name: string;
  path: string;
  seed: number;
  status: string;
};

function spawnResult(
  cmd: string,
  args: string[],
  cacheDir: string,
): RunResult {
  const out = spawnSync(cmd, args, {
    cwd: ROOT,
    encoding: "utf8",
    timeout: 180_000,
    env: { ...process.env, MENARD_CACHE: cacheDir },
  });
  if (out.error) throw out.error;
  return {
    status: out.status,
    stdout: out.stdout ?? "",
    stderr: out.stderr ?? "",
  };
}

function runHost(args: string[], cacheDir: string): RunResult {
  return spawnResult(
    process.execPath,
    [
      "run",
      HOST,
      "run",
      join(ROOT, "src/mn.mnd"),
      "--",
      "test",
      ...args,
    ],
    cacheDir,
  );
}

function runNative(args: string[], cacheDir: string): RunResult {
  return spawnResult(MN, ["test", ...args], cacheDir);
}

function parseJsonLines(stdout: string): JsonLine[] {
  const text = stdout.trim();
  if (text.length === 0) return [];
  return text.split("\n").map((line) => JSON.parse(line) as JsonLine);
}

test("stdlib has no fake @test true placeholders and net/http markers are native-only", () => {
  const stdlibDir = join(ROOT, "stdlib");
  const files = readdirSync(stdlibDir).filter((name) => name.endsWith(".mnd"));
  for (const name of files) {
    const text = readFileSync(join(stdlibDir, name), "utf8");
    expect(text, name).not.toMatch(/^\s*;\s*@test\s+true\s*$/m);
  }
  for (const name of ["net.mnd", "http.mnd"]) {
    const text = readFileSync(join(stdlibDir, name), "utf8");
    expect(text, name).toContain("; @test-native");
  }
  const supervisor = readFileSync(join(stdlibDir, "supervisor.mnd"), "utf8");
  expect(supervisor).toContain("; @test {");
});

test("native-test and CI flags are recognized", () => {
  const makefile = readFileSync(join(ROOT, "Makefile"), "utf8");
  const ci = readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8");
  const mn = readFileSync(join(ROOT, "src/mn.mnd"), "utf8");
  const command = "./mn test --verbose --timeout 60000 --seed 0";

  expect(makefile).toMatch(
    new RegExp(`^native-test:\n\t${command.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"),
  );
  const bootstrap = ci.slice(ci.indexOf("bootstrap:"));
  expect(bootstrap).toContain("name: Native Menard tests");
  expect(bootstrap).toContain(`run: ${command}`);
  expect(bootstrap.indexOf("run: make bootstrap")).toBeGreaterThanOrEqual(0);
  expect(bootstrap.indexOf(`run: ${command}`)).toBeGreaterThan(
    bootstrap.indexOf("run: make bootstrap"),
  );

  expect(mn).toContain('Flag("--seed", true)');
  expect(mn).toContain('Flag("--timeout", true)');
  expect(mn).toContain("Kill a case after MS milliseconds and report E_TEST_TIMEOUT");
  expect(mn).toContain("Pass N to Test.run-seed() and derive shuffle order");
});

describe.skipIf(!Bun.which("clang"))("mn test runner", () => {
  let dir: string;
  let cache: string;
  let nativeCache: string;
  let casesFile: string;
  let nativeFile: string;
  let slowFile: string;
  let badFile: string;

  beforeAll(() => {
    dir = realpathSync(mkdtempSync(join(tmpdir(), "menard-test-runner-")));
    cache = realpathSync(
      mkdtempSync(join(tmpdir(), "menard-test-runner-cache-")),
    );
    nativeCache = realpathSync(
      mkdtempSync(join(tmpdir(), "menard-test-runner-native-cache-")),
    );
    casesFile = join(dir, "cases.test.mnd");
    writeFileSync(
      casesFile,
      `; @module ${casesFile}
test "alpha passes" = true

test "beta fails" = false

test "gamma passes" = true

test "delta passes" = true
`,
    );
    nativeFile = join(dir, "native.mnd");
    writeFileSync(
      nativeFile,
      `; @module ${nativeFile}
; @test 1 + 1 => 2
; @test-native 2 + 2 => 4
; @test-native
pub let marker() -> Int = 1
`,
    );
    slowFile = join(dir, "slow.test.mnd");
    writeFileSync(
      slowFile,
      `; @module ${slowFile}
import std/task as Task

test "slow case" = {
  let _ = Task.sleep-ms(2000)
  true
}
`,
    );
    badFile = join(dir, "bad.test.mnd");
    writeFileSync(
      badFile,
      `; @module ${badFile}
test "broken" = unbound-name
`,
    );
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
    rmSync(cache, { recursive: true, force: true });
    rmSync(nativeCache, { recursive: true, force: true });
  });

  test(
    "each flag selects cases and JSON objects carry name, path, status, ms, message, and seed",
    () => {
      const filtered = runHost(
        [casesFile, "--filter", "alpha", "--verbose"],
        cache,
      );
      expect(filtered.status).toBe(0);
      expect(filtered.stdout).toContain("seed 0");
      expect(filtered.stdout).toContain("pass alpha passes");
      expect(filtered.stdout).not.toContain("beta fails");
      expect(filtered.stdout).not.toContain("gamma passes");
      expect(filtered.stdout).not.toContain("delta passes");

      const byPath = runHost(
        [casesFile, "--filter", "cases.test", "--list"],
        cache,
      );
      expect(byPath.status).toBe(0);
      expect(byPath.stdout.trim().split("\n")).toHaveLength(4);

      const listed = runHost([casesFile, "--list"], cache);
      expect(listed.status).toBe(0);
      expect(listed.stderr).toBe("");
      expect(listed.stdout.trim().split("\n")).toEqual([
        `${casesFile}: alpha passes`,
        `${casesFile}: beta fails`,
        `${casesFile}: gamma passes`,
        `${casesFile}: delta passes`,
      ]);

      const listedJson = runHost([casesFile, "--list", "--json"], cache);
      expect(listedJson.status).toBe(0);
      const listObjects = parseJsonLines(listedJson.stdout);
      expect(listObjects).toHaveLength(4);
      for (const item of listObjects) {
        expect(Object.keys(item).sort()).toEqual([
          "index",
          "message",
          "ms",
          "name",
          "path",
          "seed",
          "status",
        ]);
        expect(item.status).toBe("skipped");
        expect(item.message).toBe("listed");
      }

      // --list does not compile test bodies: an unbound name is still listed.
      const listedBad = runHost([badFile, "--list"], cache);
      expect(listedBad.status).toBe(0);
      expect(listedBad.stdout).toBe(`${badFile}: broken\n`);

      const bad = runHost([badFile], cache);
      expect(bad.status).toBe(1);
      expect(bad.stderr).toContain("E_TYPE_UNBOUND");

      const failedCache = realpathSync(
        mkdtempSync(join(tmpdir(), "menard-test-runner-failed-")),
      );
      try {
        const full = runHost([casesFile, "--json"], failedCache);
        expect(full.status).toBe(1);
        expect(full.stderr).toBe("");
        const objects = parseJsonLines(full.stdout);
        expect(objects).toHaveLength(4);
        for (const item of objects) {
          expect(Object.keys(item).sort()).toEqual([
            "index",
            "message",
            "ms",
            "name",
            "path",
            "seed",
            "status",
          ]);
          expect(item.path).toBe(casesFile);
          expect(item.seed).toBe(0);
          expect(typeof item.ms).toBe("number");
          expect(item.ms).toBeGreaterThanOrEqual(0);
          expect(typeof item.message).toBe("string");
        }
        expect(objects.map((o) => o.status).sort()).toEqual([
          "failed",
          "passed",
          "passed",
          "passed",
        ]);
        expect(objects.find((o) => o.name === "beta fails")).toMatchObject({
          status: "failed",
          message: "assertion failed: beta fails",
        });
        expect(existsSync(join(failedCache, "failed-tests"))).toBe(true);
        expect(existsSync(join(ROOT, "failed-tests"))).toBe(false);

        const onlyFailed = runHost(
          [casesFile, "--failed", "--verbose"],
          failedCache,
        );
        expect(onlyFailed.status).toBe(1);
        expect(onlyFailed.stdout).toContain("fail beta fails");
        expect(onlyFailed.stdout).not.toContain("alpha passes");
        expect(onlyFailed.stdout).toMatch(/1 failed, 0 passed/);

        const cleared = runHost(
          [casesFile, "--filter", "alpha"],
          failedCache,
        );
        expect(cleared.status).toBe(0);
        const none = runHost(
          [casesFile, "--failed", "--verbose"],
          failedCache,
        );
        expect(none.status).toBe(0);
        expect(none.stdout).not.toContain("beta fails");
        expect(none.stdout).toMatch(/0 passed/);
      } finally {
        rmSync(failedCache, { recursive: true, force: true });
      }
    },
    240_000,
  );

  test(
    "missing test paths fail while filters selecting none of existing files pass",
    () => {
      const drivers: Array<[string, (args: string[]) => RunResult]> = [
        ["host-interpreted", (args) => runHost(args, cache)],
      ];
      if (hasMn) {
        drivers.push(["native", (args) => runNative(args, nativeCache)]);
      }
      const emptyDir = join(dir, "empty");
      mkdirSync(emptyDir, { recursive: true });
      const missing = join(dir, "missing.mnd");
      for (const [driver, run] of drivers) {
        const missingText = run([missing]);
        expect(missingText.status, driver).toBe(1);
        expect(missingText.stderr, driver).toContain(
          `no tests found in ${missing}`,
        );
        expect(missingText.stdout, driver).toBe("");

        const emptyText = run([emptyDir]);
        expect(emptyText.status, driver).toBe(1);
        expect(emptyText.stderr, driver).toContain(
          `no tests found in ${emptyDir}`,
        );

        const missingJson = run([missing, "--json"]);
        expect(missingJson.status, driver).toBe(1);
        expect(missingJson.stderr, driver).toContain(
          `no tests found in ${missing}`,
        );
        expect(missingJson.stdout, driver).toBe("");

        const filteredNone = run([
          casesFile,
          "--filter",
          "no such case",
        ]);
        expect(filteredNone.status, driver).toBe(0);
        expect(filteredNone.stdout, driver).toMatch(/0 passed/);
        expect(filteredNone.stderr, driver).toBe("");

        const nativeNone = run([casesFile, "--native-only"]);
        expect(nativeNone.status, driver).toBe(0);
        expect(nativeNone.stdout, driver).toMatch(/0 passed/);

        const listedNone = run([
          casesFile,
          "--filter",
          "no such case",
          "--list",
        ]);
        expect(listedNone.status, driver).toBe(0);
        expect(listedNone.stdout, driver).toBe("");
      }
    },
    240_000,
  );

  test(
    "@test-native is skipped in text and JSON and --native-only runs only native cases",
    () => {
      const text = runHost([nativeFile, "--verbose"], cache);
      expect(text.status).toBe(0);
      expect(text.stdout).toContain("seed 0");
      expect(text.stdout).toContain("pass 1 + 1 => 2");
      expect(text.stdout).toContain("skipped 2 + 2 => 4 (native only)");
      expect(text.stdout).toContain("skipped marker (native only marker)");
      expect(text.stdout).toMatch(/1 passed/);
      expect(text.stdout).not.toMatch(/2 passed/);

      const json = runHost([nativeFile, "--json"], cache);
      expect(json.status).toBe(0);
      const objects = parseJsonLines(json.stdout);
      expect(objects.filter((o) => o.status === "passed")).toHaveLength(1);
      expect(objects.find((o) => o.name === "1 + 1 => 2")).toMatchObject({
        status: "passed",
        message: "",
      });
      expect(objects.find((o) => o.name === "2 + 2 => 4")).toMatchObject({
        status: "skipped",
        message: "native only",
      });
      expect(objects.find((o) => o.name === "marker")).toMatchObject({
        status: "skipped",
        message: "native only marker",
        path: nativeFile,
      });

      const nativeOnly = runHost(
        [nativeFile, "--native-only", "--json"],
        cache,
      );
      expect(nativeOnly.status).toBe(0);
      const only = parseJsonLines(nativeOnly.stdout);
      expect(only).toHaveLength(1);
      expect(only[0]).toMatchObject({
        name: "2 + 2 => 4",
        status: "passed",
      });
    },
    240_000,
  );

  test(
    "--timeout reports E_TEST_TIMEOUT and exits non-zero in native and host-interpreted drivers",
    () => {
      const drivers: Array<[string, (args: string[]) => RunResult]> = [
        ["host-interpreted", (args) => runHost(args, cache)],
      ];
      if (hasMn) {
        drivers.push(["native", (args) => runNative(args, nativeCache)]);
      }
      for (const [driver, run] of drivers) {
        const text = run(["--timeout", "100", "--verbose", slowFile]);
        expect(text.status, driver).toBe(1);
        expect(text.stderr, driver).toContain("E_TEST_TIMEOUT");
        expect(text.stderr, driver).toContain("timed out after 100ms");
        expect(text.stderr, driver).toContain(
          "help: make the test finish within the timeout, or pass a larger --timeout",
        );
        expect(text.stdout, driver).toContain("fail slow case");
        expect(text.stdout, driver).toMatch(/1 failed, 0 passed/);

        const json = run(["--timeout", "100", "--json", slowFile]);
        expect(json.status, driver).toBe(1);
        expect(json.stderr, driver).toBe("");
        const objects = parseJsonLines(json.stdout);
        expect(objects.length, driver).toBe(1);
        expect(objects[0], driver).toMatchObject({
          name: "slow case",
          path: slowFile,
          status: "failed",
          message: "timed out after 100ms",
          seed: 0,
        });
        expect(objects[0]!.ms, driver).toBeGreaterThanOrEqual(0);
      }
    },
    240_000,
  );

  test(
    "default seed 0 is printed and failures print the seed",
    () => {
      const defaultRun = runHost([casesFile, "--verbose"], cache);
      expect(defaultRun.status).toBe(1);
      expect(defaultRun.stdout).toContain("seed 0\n");
      expect(defaultRun.stderr).toContain("assertion failed: beta fails");

      const shifted = runHost(
        [casesFile, "--seed", "42", "--filter", "beta", "--verbose"],
        cache,
      );
      expect(shifted.status).toBe(1);
      expect(shifted.stdout).toContain("seed 42\n");
      expect(shifted.stdout).toContain("fail beta fails");
      expect(shifted.stderr).toContain("assertion failed: beta fails");

      const shiftedJson = runHost(
        [casesFile, "--seed", "42", "--filter", "beta", "--json"],
        cache,
      );
      expect(shiftedJson.status).toBe(1);
      const [failed] = parseJsonLines(shiftedJson.stdout);
      expect(failed).toMatchObject({
        name: "beta fails",
        status: "failed",
        seed: 42,
        message: "assertion failed: beta fails",
      });
    },
    240_000,
  );

  test(
    "test output without a trailing newline does not corrupt the result marker",
    () => {
      const path = join(dir, "stdout-no-newline.test.mnd");
      writeFileSync(
        path,
        `; @module ${path}
import std/io

test "writes without newline" = write(stdout, "hi") == Ok(())
`,
      );
      const result = runHost([path, "--show-output"], cache);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain("    hi\n  pass writes without newline\n");
      expect(result.stdout).toMatch(/1 passed/);
    },
    240_000,
  );

  test(
    "--shuffle --seed N produces the same order and reports it",
    () => {
      function orderLine(result: RunResult): string {
        const line = result.stdout
          .split("\n")
          .find((l) => l.startsWith("order "));
        expect(line).toBeDefined();
        return line!;
      }

      const first = runHost(
        [casesFile, "--shuffle", "--seed", "7", "--verbose"],
        cache,
      );
      const second = runHost(
        [casesFile, "--shuffle", "--seed", "7", "--verbose"],
        cache,
      );
      expect(first.status).toBe(1);
      expect(second.status).toBe(1);
      const order = orderLine(first);
      expect(orderLine(second)).toBe(order);
      expect(first.stdout).toContain("seed 7\n");

      const names = order
        .slice("order ".length)
        .split(", ")
        .map((key) => key.slice(casesFile.length + 1));
      expect(names.slice().sort()).toEqual([
        "alpha passes",
        "beta fails",
        "delta passes",
        "gamma passes",
      ]);
      for (const name of names) {
        expect(order).toContain(`${casesFile}:${name}`);
      }

      const jsonFirst = runHost(
        [casesFile, "--shuffle", "--seed", "7", "--json"],
        cache,
      );
      const jsonSecond = runHost(
        [casesFile, "--shuffle", "--seed", "7", "--json"],
        cache,
      );
      expect(jsonFirst.status).toBe(1);
      expect(jsonSecond.status).toBe(1);
      const objectsFirst = parseJsonLines(jsonFirst.stdout);
      const objectsSecond = parseJsonLines(jsonSecond.stdout);
      expect(objectsFirst.map((o) => o.index)).toEqual([0, 1, 2, 3]);
      expect(objectsFirst.map((o) => o.name)).toEqual(names);
      expect(objectsSecond.map((o) => o.name)).toEqual(names);
      for (const item of objectsFirst) expect(item.seed).toBe(7);
    },
    240_000,
  );
});
