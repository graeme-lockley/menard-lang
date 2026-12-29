import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { failingTestNames } from "../../../.ai-harness/gates/test-failures";

const root = join(import.meta.dir, "..", "..", "..");
const modulePath = join(root, ".ai-harness/gates/test-failures.ts");
const gatePath = join(root, ".ai-harness/gates/test.sh");
const tempDirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "test-gate-"));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

function gateFixture(makeScript: string): { dir: string; run: () => ReturnType<typeof spawnSync> } {
  const dir = tempDir();
  copyFileSync(gatePath, join(dir, "test.sh"));
  copyFileSync(modulePath, join(dir, "test-failures.ts"));
  writeFileSync(join(dir, "menard-env.sh"), ":\n");
  const bin = join(dir, "bin");
  const makePath = join(bin, "make");
  spawnSync("mkdir", ["-p", bin]);
  writeFileSync(makePath, makeScript);
  chmodSync(makePath, 0o755);
  return {
    dir,
    run: () =>
      spawnSync("bash", [join(dir, "test.sh")], {
        cwd: dir,
        encoding: "utf8",
        env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ""}` },
      }),
  };
}

describe("failing bun test name extraction", () => {
  const fixture = [
    "test/foo.test.ts:",
    "(pass) suite A > simple pass [0.10ms]",
    "(fail) suite A > nested case fails [0.10ms]",
    "error: Expected: 1 Received: 2",
    "  at something (/repo/test/foo.test.ts:12:3)",
    "\u001b[31m✗\u001b[0m colour mode failure [12.34ms]",
    "(fail) handles [brackets] and spaces [1.00s]",
    "(fail) suite A > nested case fails [0.20ms]",
    " 2 pass",
    " 3 fail",
    "Ran 5 tests across 1 file.",
    "make: *** [test] Error 1",
  ].join("\n");

  test("extracts non-colour and colour bun failure names without durations", () => {
    expect(failingTestNames(fixture)).toEqual([
      "suite A > nested case fails",
      "colour mode failure",
      "handles [brackets] and spaces",
    ]);
  });

  test("returns no names for a pass-only or load-error log", () => {
    const log = [
      "(pass) suite A > simple pass [0.10ms]",
      " 1 pass",
      "Ran 1 test across 1 file.",
      "error: Failed to load file ../tests/broken.test.ts",
      "make: *** [test] Error 1",
    ].join("\n");
    expect(failingTestNames(log)).toEqual([]);
  });

  test("CLI prints one failing test name per line", () => {
    const dir = tempDir();
    const logPath = join(dir, "gate.log");
    writeFileSync(logPath, fixture);
    const result = spawnSync("bun", ["run", modulePath, logPath], {
      encoding: "utf8",
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(
      [
        "suite A > nested case fails",
        "colour mode failure",
        "handles [brackets] and spaces",
        "",
      ].join("\n"),
    );
  });
});

describe("test gate", () => {
  test("failing test gate ends with each failing test name", () => {
    const fixture = gateFixture(
      [
        "#!/usr/bin/env bash",
        "cat <<'EOF'",
        "test/foo.test.ts:",
        "(pass) suite A > simple pass [0.10ms]",
        "(fail) suite A > nested case fails [0.10ms]",
        "\u2717 colour failure [2.50ms]",
        "error: Expected: 1 Received: 2",
        "make: *** [test] Error 1",
        "EOF",
        "exit 7",
      ].join("\n") + "\n",
    );
    const result = fixture.run();
    expect(result.status).toBe(7);
    const stdout = String(result.stdout);
    expect(stdout).toContain("test/foo.test.ts:");
    expect(stdout).toContain("error: Expected: 1 Received: 2");
    const lines = stdout.trimEnd().split("\n");
    expect(lines.slice(-3)).toEqual([
      "=== failing test names ===",
      "suite A > nested case fails",
      "colour failure",
    ]);
  });

  test("passing test gate exits 0 and prints no failure summary", () => {
    const fixture = gateFixture(
      [
        "#!/usr/bin/env bash",
        "cat <<'EOF'",
        "test/foo.test.ts:",
        "(pass) suite A > simple pass [0.10ms]",
        " 1 pass",
        "Ran 1 test across 1 file.",
        "EOF",
        "exit 0",
      ].join("\n") + "\n",
    );
    const result = fixture.run();
    expect(result.status).toBe(0);
    expect(String(result.stdout)).toBe(
      [
        "test/foo.test.ts:",
        "(pass) suite A > simple pass [0.10ms]",
        " 1 pass",
        "Ran 1 test across 1 file.",
        "",
      ].join("\n"),
    );
  });

  test("non-bun failure exits non-zero with an explanatory line", () => {
    const fixture = gateFixture(
      [
        "#!/usr/bin/env bash",
        "echo 'stability-lint: internal tier violation'",
        "exit 3",
      ].join("\n") + "\n",
    );
    const result = fixture.run();
    expect(result.status).toBe(3);
    const stdout = String(result.stdout);
    expect(stdout).toContain("stability-lint: internal tier violation");
    const lines = stdout.trimEnd().split("\n");
    expect(lines.slice(-2)).toEqual([
      "=== failing test names ===",
      "(no failing bun test names found in the log)",
    ]);
  });
});
