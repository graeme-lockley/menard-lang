/**
 * Build F / CONC-04 — HTTP round-trip and hygiene; CONC-10 inter Unsupported.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../..");

function runNative(fixture: string): { status: number | null; stdout: string; stderr: string } {
  const dir = mkdtempSync(join(tmpdir(), "menard-http-"));
  const binary = join(dir, "out");
  try {
    const built = spawnSync(
      process.execPath,
      [
        "run",
        "host/src/cli/menard.ts",
        "run",
        "src/mn.mnd",
        "--",
        "build",
        fixture,
        "-o",
        binary,
        "--clean",
      ],
      { cwd: ROOT, encoding: "utf8", timeout: 180_000 },
    );
    if (built.status !== 0) {
      return { status: built.status, stdout: built.stdout, stderr: built.stderr };
    }
    const native = spawnSync(binary, [], {
      cwd: ROOT,
      encoding: "utf8",
      timeout: 60_000,
    });
    return { status: native.status, stdout: native.stdout, stderr: native.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function runInter(fixture: string): { status: number | null; stdout: string; stderr: string } {
  const r = spawnSync(
    process.execPath,
    ["run", "host/src/cli/menard.ts", "run", fixture],
    { cwd: ROOT, encoding: "utf8", timeout: 30_000 },
  );
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

describe("Build F http", () => {
  test.skipIf(!Bun.which("clang"))(
    "native: HTTP server + client round-trip (ephemeral port)",
    () => {
      const r = runNative("tests/http/roundtrip.mnd");
      expect(r.stderr).not.toContain("panic");
      expect(r.status).toBe(0);
      expect(r.stdout).toBe("200\n/hi\n");
    },
    { timeout: 180_000 },
  );

  test.skipIf(!Bun.which("clang"))(
    "native: HTTP hygiene (headers, limits, ports, deadlines)",
    () => {
      const r = runNative("tests/http/hygiene.mnd");
      expect(r.stderr).not.toContain("panic");
      expect(r.status).toBe(0);
      // CONC-04: happy, 3 CL spellings, missing Host, conflicting CL,
      // 431, 413, distinct ports, client timeout (10).
      // CONC-18: conflicting-case, exact-boundary, oversized-header,
      // combined-vs-split, slow-peer read, client-response-limit (+6) → 16 ones
      expect(r.stdout).toBe("1\n1\n1\n1\n1\n1\n1\n1\n1\n1\n1\n1\n1\n1\n1\n1\n");
    },
    { timeout: 180_000 },
  );

  test.skipIf(!Bun.which("clang"))(
    "native: Http.serve closes accepted and listening fds on return and cancel",
    () => {
      const r = runNative("tests/http/serve-close.mnd");
      expect(r.stderr).not.toContain("panic");
      expect(r.stderr).not.toContain("error:");
      expect(r.status).toBe(0);
      expect(r.stdout).toBe("1\n2\n");
    },
    { timeout: 180_000 },
  );

  test.skipIf(!Bun.which("clang"))(
    "native HTTP admission",
    () => {
      const r = runNative("tests/http/admission.mnd");
      expect(r.stderr).not.toContain("panic");
      expect(r.stderr).not.toContain("error:");
      expect(r.status).toBe(0);
      // backpressure, clamp, release-success, release-malformed,
      // release-timeout, release-cancel, bounded-concurrency, stalled-burst
      expect(r.stdout).toBe("1\n1\n1\n1\n1\n1\n1\n1\n");
    },
    { timeout: 180_000 },
  );

  test("inter: Http.request returns NetErr(Unsupported) (CONC-10)", () => {
    const r = runInter("tests/http/unsupported.mnd");
    expect(r.stderr).not.toContain("panic");
    expect(r.stderr).not.toContain("unbound");
    expect(r.stdout).toContain("Unsupported");
    expect(r.status).not.toBe(0);
  });
});
