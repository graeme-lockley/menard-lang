/**
 * TOOL-05 T7: host interpreter and native `mn` agree on the pure `mn doc`
 * paths: the exact `--static` tree and the `--check` exit status/output.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, relative } from "node:path";
import {
  cleanupTempDirs,
  ensureMn,
  HOST,
  ROOT,
  tempDir,
  writeFixture,
} from "./doc-cli-harness.ts";

const SOURCE = `; Widget module.
; @module std/widget
; @stable

; A widget.
pub record Widget {
  value: Int
}

; Add one.
; @test add(1) => 2
pub let add(x: Int) -> Int = x + 1
`;

const APP = `; App module.
; @module app
; @stable

; Start the app.
; @test main() => 0
pub let main() -> Int = 0
`;

const CATALOGUE = `# Standard library

## Widget

| Name | Signature | Summary |
| --- | --- | --- |
| \`Widget\` | \`record Widget { value: Int }\` | A widget. |
| \`add(x)\` | \`add(x: Int) -> Int\` | Add one. |
`;

const exe = ensureMn();

afterAll(() => cleanupTempDirs());

function fixture(source = SOURCE): string {
  return writeFixture("menard-doc-agree-", {
    "stdlib/widget.mnd": source,
    "app.mnd": APP,
    "docs/stdlib.md": CATALOGUE,
    "assets/doc/style.css": readFileSync(join(ROOT, "assets/doc/style.css"), "utf-8"),
    "assets/doc/search.js": readFileSync(join(ROOT, "assets/doc/search.js"), "utf-8"),
    "assets/doc/app.js": readFileSync(join(ROOT, "assets/doc/app.js"), "utf-8"),
  });
}

function hostDoc(base: string, args: string[]) {
  return spawnSync(
    process.execPath,
    ["run", HOST, "run", join(ROOT, "src/mn.mnd"), "--", "doc", ...args],
    { cwd: base, encoding: "utf-8", timeout: 120_000 },
  );
}

function nativeDoc(base: string, args: string[]) {
  return spawnSync(exe!, ["doc", ...args], {
    cwd: base,
    encoding: "utf-8",
    timeout: 120_000,
  });
}

function walkTree(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  function walk(current: string): void {
    for (const name of readdirSync(current).sort()) {
      const full = join(current, name);
      if (statSync(full).isDirectory()) walk(full);
      else out[relative(dir, full).split("\\").join("/")] = readFileSync(full, "utf-8");
    }
  }
  walk(dir);
  return out;
}

describe("host and native mn doc agreement", () => {
  test.skipIf(exe === null)(
    "host interpreter and native --static write byte-identical trees",
    () => {
      const base = fixture();
      const hostOut = tempDir("menard-doc-agree-host-");
      const nativeOut = tempDir("menard-doc-agree-native-");
      const host = hostDoc(base, ["--static", hostOut]);
      expect(host.status, host.stderr).toBe(0);
      expect(host.stdout).toContain("wrote ");
      const native = nativeDoc(base, ["--static", nativeOut]);
      expect(native.status, native.stderr).toBe(0);
      expect(native.stdout).toContain("wrote ");
      expect(native.stdout).toBe(host.stdout);
      const hostTree = walkTree(hostOut);
      const nativeTree = walkTree(nativeOut);
      expect(Object.keys(nativeTree)).toEqual(Object.keys(hostTree));
      expect(Object.keys(hostTree).length).toBeGreaterThanOrEqual(10);
      for (const key of Object.keys(hostTree)) {
        expect(nativeTree[key], key).toBe(hostTree[key]);
      }
      expect(host.stderr).toBe("");
      expect(native.stderr).toBe("");
    },
    { timeout: 180_000 },
  );

  test.skipIf(exe === null)(
    "host interpreter and native --check agree on pass and failure output",
    () => {
      const clean = fixture();
      const hostPass = hostDoc(clean, ["--check"]);
      const nativePass = nativeDoc(clean, ["--check"]);
      expect(hostPass.status).toBe(0);
      expect(nativePass.status).toBe(0);
      expect(nativePass.stdout).toBe(hostPass.stdout);
      expect(hostPass.stdout).toContain("checked 3 public declarations");
      expect(hostPass.stderr).toBe("");
      expect(nativePass.stderr).toBe("");

      const dirty = fixture(SOURCE.replace("; Add one.\n", ""));
      const hostFail = hostDoc(dirty, ["--check"]);
      const nativeFail = nativeDoc(dirty, ["--check"]);
      expect(hostFail.status).toBe(1);
      expect(nativeFail.status).toBe(1);
      expect(nativeFail.stderr).toBe(hostFail.stderr);
      expect(hostFail.stderr).toContain("missing doc comment for pub let add");
      expect(hostFail.stdout).toBe("");
      expect(nativeFail.stdout).toBe("");
      // --check never writes files or starts a server.
      expect(walkTree(dirty)).toEqual(walkTree(fixture(SOURCE.replace("; Add one.\n", ""))));
    },
    { timeout: 180_000 },
  );
});
