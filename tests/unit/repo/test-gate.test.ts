import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { failingTestNames } from "../../../.ai-harness/gates/test-failures";

const root = join(import.meta.dir, "..", "..", "..");
const modulePath = join(root, ".ai-harness/gates/test-failures.ts");
const tempDirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "test-gate-"));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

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
