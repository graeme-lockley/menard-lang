/**
 * TOOL-05 T3: documentation index performance and mtime-cache reuse.
 *
 * The cold index of the whole `stdlib/` + `src/` tree is built by a native
 * `mn` binary and must stay under two seconds. A one-module change must
 * reparse only that module and relink only it plus import dependents.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../..");
const HOST = join(ROOT, "host/src/cli/menard.ts");
const PROBE = join(ROOT, "tests/tool/doc-model-probe.mnd");
const hasClang = Bun.which("clang") !== null;

const tempDirs: string[] = [];
let binary: string | null = null;

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

function ensureBinary(): string {
  if (binary) return binary;
  const dir = tempDir("menard-doc-perf-bin-");
  const out = join(dir, "doc-model-probe");
  const built = spawnSync(
    process.execPath,
    ["run", HOST, "run", "src/mn.mnd", "--", "build", PROBE, "-o", out, "--clean"],
    { cwd: ROOT, encoding: "utf-8", timeout: 180_000 },
  );
  expect(built.status, `${built.stdout}\n${built.stderr}`).toBe(0);
  binary = out;
  return out;
}

function copyRepoTree(): string {
  const base = tempDir("menard-doc-perf-");
  cpSync(join(ROOT, "stdlib"), join(base, "stdlib"), { recursive: true });
  cpSync(join(ROOT, "src"), join(base, "src"), { recursive: true });
  return base;
}

type Summary = {
  version: number;
  "module-count": number;
  "module-ids": string[];
  rebuilt: string[];
  reparsed: string[];
};

describe("documentation index performance", () => {
  test.skipIf(!hasClang)(
    "full stdlib+src index builds under 2s",
    () => {
      const exe = ensureBinary();
      const base = copyRepoTree();
      const started = performance.now();
      const r = spawnSync(exe, ["summary", base], {
        cwd: ROOT,
        encoding: "utf-8",
        timeout: 60_000,
      });
      const elapsed = performance.now() - started;
      expect(r.status, r.stderr).toBe(0);
      const summary = JSON.parse(r.stdout) as Summary;
      expect(summary.version).toBe(1);
      expect(summary["module-count"]).toBeGreaterThanOrEqual(70);
      expect(summary["module-ids"]).toContain("std/list");
      expect(summary["module-ids"]).toContain("std/path");
      expect(summary["module-ids"]).toContain("src/doc/model");
      expect(summary["module-ids"]).toContain("src/doc/scan");
      expect(summary.rebuilt).toEqual(summary["module-ids"]);
      expect(summary.reparsed).toEqual(summary["module-ids"]);
      expect(elapsed).toBeLessThan(2000);
    },
    { timeout: 180_000 },
  );

  test.skipIf(!hasClang)(
    "one-module change reuses unchanged models and rebuilds only dependents",
    () => {
      const exe = ensureBinary();
      const base = copyRepoTree();
      const changedFile = join(tempDir("menard-doc-perf-change-"), "path.mnd");
      const source = readFileSync(join(ROOT, "stdlib/path.mnd"), "utf-8");
      writeFileSync(changedFile, `${source}\n; touched by the perf test\n`);

      const started = performance.now();
      const r = spawnSync(exe, ["change", base, "stdlib/path.mnd", changedFile], {
        cwd: ROOT,
        encoding: "utf-8",
        timeout: 60_000,
      });
      const elapsed = performance.now() - started;
      expect(r.status, r.stderr).toBe(0);
      const change = JSON.parse(r.stdout) as {
        "before-version": number;
        "after-version": number;
        rebuilt: string[];
        reparsed: string[];
        "rebuilt-docs": { module: string }[];
      };
      expect(change["before-version"]).toBe(1);
      expect(change["after-version"]).toBe(2);
      expect(change.reparsed).toEqual(["std/path"]);
      expect(change.rebuilt).toContain("std/path");
      expect(change.rebuilt).toContain("src/doc/model");
      expect(change.rebuilt).not.toContain("std/list");
      expect(change.rebuilt.length).toBeLessThan(70);
      expect(new Set(change.rebuilt).size).toBe(change.rebuilt.length);
      expect(change["rebuilt-docs"].map((m) => m.module)).toEqual(change.rebuilt);
      expect(elapsed).toBeLessThan(2000);
    },
    { timeout: 180_000 },
  );
});
