/**
 * DOC-07: the README Quickstart is a clean-checkout contract. Parse the fenced
 * block, check `make -n` resolves the default build of `src/mn.mnd` into
 * `./mn`, then run the documented `./mn` commands from the repository root.
 */
import { afterAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  cleanupTempDirs,
  ensureMn,
  ROOT,
  tempDir,
} from "./doc-cli-harness.ts";

const readme = readFileSync(join(ROOT, "README.md"), "utf-8");
const hasClang = Bun.which("clang") !== null;
const exe = ensureMn();

afterAll(() => cleanupTempDirs());

function section(md: string, heading: string): string {
  const start = md.indexOf(heading);
  expect(start).toBeGreaterThanOrEqual(0);
  const level = heading.match(/^#+/)![0].length;
  const rest = md.slice(start + heading.length);
  const next = rest.search(new RegExp(`\\n#{1,${level}} `));
  return md.slice(start, next >= 0 ? start + heading.length + next : md.length);
}

function quickstartLines(): string[] {
  const body = section(readme, "## Quickstart");
  const blocks = [...body.matchAll(/^```bash\n([\s\S]*?)^```$/gm)];
  expect(blocks.length).toBe(1);
  return blocks[0]![1]!
    .trim()
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

test.skipIf(!hasClang)("README quickstart commands run on a clean checkout", () => {
  const lines = quickstartLines();
  for (const expected of [
    "(cd host && bun install --frozen-lockfile)",
    "make",
    "./mn run examples/loop-sum.mnd",
    "./mn test examples/sc.mnd",
    "./mn fmt --check examples/sc.mnd",
    "./mn doc --static out",
  ]) {
    expect(lines).toContain(expected);
  }

  const dry = spawnSync("make", ["-n"], {
    cwd: ROOT,
    encoding: "utf-8",
    timeout: 30_000,
  });
  expect(dry.status, dry.stderr).toBe(0);
  expect(dry.stdout).toContain("run src/mn.mnd -- emit src/mn.mnd");
  expect(dry.stdout).toMatch(/mv\s+build\/mn\.tmp\s+mn\b/);

  const mnLines = lines.filter((line) => line.startsWith("./mn "));
  expect(mnLines).toEqual([
    "./mn run examples/loop-sum.mnd",
    "./mn test examples/sc.mnd",
    "./mn fmt --check examples/sc.mnd",
    "./mn doc --static out",
  ]);

  expect(exe).not.toBeNull();
  const staticOut = tempDir("menard-readme-static-");
  for (const line of mnLines) {
    const args = line.split(/\s+/).slice(1);
    if (args[0] === "doc" && args[1] === "--static") {
      args[2] = staticOut;
    }
    const result = spawnSync(exe!, args, {
      cwd: ROOT,
      encoding: "utf-8",
      timeout: 180_000,
    });
    expect(result.status, `${line}: ${result.stderr}`).toBe(0);
    if (args[0] === "run") {
      expect(result.stdout).toContain("sum of 0 through 10 is 55");
    }
    if (args[0] === "doc") {
      expect(existsSync(join(staticOut, "index.html"))).toBe(true);
    }
  }
}, 240_000);
