import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const makefile = readFileSync(join(root, "Makefile"), "utf8");
const ci = readFileSync(join(root, ".github/workflows/ci.yml"), "utf8");
const helpers = readFileSync(join(root, "tests/repl/helpers.ts"), "utf8");

function recipe(target: string): string {
  const lines = makefile.split("\n");
  const start = lines.findIndex((line) =>
    new RegExp(`^${target}:(?:\\s|$)`).test(line),
  );
  expect(start).toBeGreaterThanOrEqual(0);
  const out: string[] = [lines[start]!];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^\t/.test(line)) out.push(line);
    else if (line.trim() === "") break;
    else break;
  }
  return out.join("\n");
}

const hostJob = ci.slice(ci.indexOf("host:"), ci.indexOf("bootstrap:"));
const bootstrapJob = ci.slice(ci.indexOf("bootstrap:"));

describe("TOOL-13 CI wiring", () => {
  test("Makefile has repl-test with the mn prerequisite and exact suite command", () => {
    const phony = makefile.match(/^\.PHONY: (.*)$/m)?.[1]?.split(/\s+/) ?? [];
    expect(phony).toContain("repl-test");
    const body = recipe("repl-test");
    expect(body.split("\n")[0]).toBe("repl-test: mn");
    expect(body).toContain("\tcd host && bun test ../tests/repl");
  });

  test("host CI builds ./mn before make test so tests/repl run unskipped", () => {
    const build = hostJob.indexOf("name: Build native driver");
    const testStep = hostJob.indexOf("run: make test");
    expect(build).toBeGreaterThanOrEqual(0);
    expect(testStep).toBeGreaterThan(build);
    expect(hostJob.slice(build, testStep)).toContain("run: make\n");
    expect(hostJob).toContain("run: make test");
  });

  test("bootstrap CI runs make repl-test after ./mn exists", () => {
    const bootstrap = bootstrapJob.indexOf("run: make bootstrap");
    const repl = bootstrapJob.indexOf("run: make repl-test");
    expect(bootstrap).toBeGreaterThanOrEqual(0);
    expect(repl).toBeGreaterThan(bootstrap);
    expect(bootstrapJob.indexOf("run: make repl-test")).toBeGreaterThanOrEqual(0);
  });

  test("repl tests fail loudly when ./mn is absent rather than skipping", () => {
    expect(helpers).toContain("tests/repl requires ./mn: run `make` first");
    expect(helpers).toContain("throw new Error");
    expect(helpers).not.toContain("test.skip");
    expect(helpers).not.toContain("describe.skip");
  });
});
