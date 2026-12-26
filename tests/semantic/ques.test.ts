import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "../../host/src/interp/index.ts";
import { createHost, createVirtualFs } from "../../host/src/host/index.ts";

const fixture = join(import.meta.dir, "ques.mnd");

function runFixture() {
  const source = new Uint8Array(readFileSync(fixture));
  const host = createHost({ fs: createVirtualFs({}), argv: [] });
  const r = run(source, { path: "/ques.mnd", host });
  const stdout = host.stdout.map((b) => new TextDecoder().decode(b)).join("");
  const stderr = host.stderr.map((b) => new TextDecoder().decode(b)).join("");
  return { r, stdout, stderr };
}

describe("LANG-06 ? propagation and ?? fallback", () => {
  test("ques fixture exits 0", () => {
    const { r, stderr } = runFixture();
    expect(stderr).toBe("");
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(0n);
  });

  test("propagation and fallback behave as specified", () => {
    const { r, stdout } = runFixture();
    expect(r.ok).toBe(true);
    expect(stdout).toBe("ok\n");
  });
});
