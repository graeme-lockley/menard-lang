import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { run } from "../../host/src/interp/index.ts";
import { createLiveHost } from "../../host/src/host/index.ts";

function spec22(): string {
  const spec = readFileSync(join(import.meta.dir, "../../docs/menard-spec.md"), "utf8");
  const start = spec.indexOf("### 2.2 ");
  const end = spec.indexOf("### 2.3 ", start);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  return spec.slice(start, end);
}

describe("LANG-12 arithmetic", () => {
  test("spec 2.2 states every arithmetic rule the fixture pins", () => {
    const section = spec22();
    for (const example of [
      "7 / 2",
      "-7 / 2",
      "-3",
      "-7 % 3",
      "7 % -3",
      "max-int + 1",
      "min-int - 1",
      "min-int / -1",
      "abs(min-int)",
      "0 - 0 == 0",
      "f/(1.0, 0.0)",
      "f/(-1.0, 0.0)",
      "f/(0.0, 0.0)",
      "inf",
      "-inf",
      "nan",
      "division by zero",
      "2^63",
    ]) {
      expect(section).toContain(example);
    }
  });

  test("arithmetic fixture exits 0", () => {
    const path = join(import.meta.dir, "arithmetic.mnd");
    const source = new Uint8Array(readFileSync(path));
    const host = createLiveHost({ realFs: true, argv: [] });
    const r = run(source, { path, host });
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(0n);
  });

  test("division by zero panics with path:line", () => {
    const path = join(import.meta.dir, "arithmetic-div-zero.mnd");
    const r = spawnSync(
      process.execPath,
      ["run", "host/src/cli/menard.ts", "run", path],
      { cwd: join(import.meta.dir, "../.."), encoding: "utf8" },
    );
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/arithmetic-div-zero\.mnd:\d+: panic: division by zero/);
  });
});
