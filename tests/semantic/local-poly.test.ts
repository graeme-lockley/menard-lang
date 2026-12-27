import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "../../host/src/interp/index.ts";
import { createLiveHost } from "../../host/src/host/index.ts";

const fixture = join(import.meta.dir, "local-poly.mnd");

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

describe("LANG-11 local polymorphism", () => {
  test("same-body local polymorphic function", () => {
    const { r, stdout, stderr } = runFixture();
    expect(stderr).toBe("");
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(0n);
    expect(stdout).toBe("ok\n");
  });
});
