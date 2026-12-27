import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { checkLinks, fences, section, stripFences } from "./harness.ts";

const root = join(import.meta.dir, "..", "..");
const contributingPath = join(root, "CONTRIBUTING.md");
const contributing = readFileSync(contributingPath, "utf8");
const makefile = readFileSync(join(root, "Makefile"), "utf8");
const ci = readFileSync(join(root, ".github/workflows/ci.yml"), "utf8");
const packageJson = JSON.parse(
  readFileSync(join(root, "host/package.json"), "utf8"),
) as { engines?: { bun?: string } };
const mnSource = readFileSync(join(root, "src/mn.mnd"), "utf8");

function backticked(text: string): string[] {
  return [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
}

function makeTargets(): Set<string> {
  return new Set(
    [...makefile.matchAll(/^([A-Za-z0-9_-]+):(?:\s|$)/gm)].map((m) => m[1]!),
  );
}

function makeRecipe(target: string): string {
  const lines = makefile.split("\n");
  const start = lines.findIndex((line) =>
    new RegExp(`^${target}:(?:\\s|$)`).test(line),
  );
  expect(start).toBeGreaterThanOrEqual(0);
  const out: string[] = [lines[start]!];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^\t/.test(line)) out.push(line);
    else if (line.trim() === "") continue;
    else break;
  }
  return out.join("\n");
}

describe("CONTRIBUTING", () => {
  test("CONTRIBUTING covers prerequisites, bootstrap, the test matrix, commit style, fixed-point, fixtures, doctests and where to ask", () => {
    checkLinks(contributingPath, contributing);

    for (const heading of [
      "## Prerequisites",
      "## Setup and bootstrap",
      "## Test matrix",
      "## Formatting and commits",
      "## Fixed-point requirement",
      "## Adding a negative fixture",
      "## Adding a stdlib function with a doctest",
      "## Where to ask",
    ]) {
      expect(contributing).toContain(heading);
    }

    for (const token of [
      "Bun 1.4.2",
      "clang 23",
      "GNU Make",
      "OpenSSL 3",
      "macOS arm64",
      "Linux x86_64",
      "cd host && bun install --frozen-lockfile",
      "make bootstrap",
      "Conventional Commits",
      "Card:",
      "Closes #",
      "bc0 == bc1",
      "stage1 == stage2",
      "fixed point",
      "tests/negative/",
      "diagnose",
      "E_*",
      "W_*",
      "help:",
      "@test",
      "src/tools/docs.mnd",
      "docs/stdlib.md",
      "https://github.com/graemelockley/menard-lang/issues",
      ".ai-harness/README.md",
      "SECURITY.md",
      "docs/architecture.md",
      "AGENTS.md",
      "docs/reference.md",
      "docs/tooling.md",
      "docs/menard-spec.md",
      "docs/decisions.md",
      "docs/runtime-abi.md",
    ]) {
      expect(contributing).toContain(token);
    }

    for (const link of [
      "docs/architecture.md",
      "AGENTS.md#changing-the-language",
      "docs/reference.md",
      "docs/tooling.md",
      "docs/menard-spec.md",
      "docs/decisions.md",
      "docs/runtime-abi.md",
      "SECURITY.md",
      "docs/formatting.md",
      "docs/stdlib.md",
      ".ai-harness/README.md",
    ]) {
      expect(contributing).toContain(`](${link})`);
    }

    expect(packageJson.engines?.bun).toBe("1.4.2");
    const hostJob = ci.slice(ci.indexOf("host:"), ci.indexOf("bootstrap:"));
    const matrix = hostJob.match(/bun:\s*\[([^\]]*)\]/);
    expect(matrix).not.toBeNull();
    const versions = [...matrix![1]!.matchAll(/"([^"]+)"/g)].map(
      (m) => m[1]!,
    );
    expect(versions).toEqual(["1.4.2"]);
    expect(ci).toContain('bun-version: "1.4.2"');
    expect(contributing).toContain("1.4.2");
  });

  test("CONTRIBUTING keeps the checklist pointer and does not duplicate the checklist", () => {
    expect(contributing).toContain("Changing the language checklist");
    expect(contributing).toContain(
      "[the changing-the-language checklist](AGENTS.md#changing-the-language)",
    );
    expect(contributing).toContain(
      "[AGENTS.md#changing-the-language](AGENTS.md#changing-the-language)",
    );
    checkLinks(contributingPath, contributing);

    for (const token of [
      "host/src/reader",
      "src/desugar",
      "src/emit/lower.mnd",
      "tests/corpus",
    ]) {
      expect(contributing).not.toContain(token);
    }
  });

  test("every command in CONTRIBUTING resolves to a live Makefile target, CLI mode or CI step", () => {
    const commands: { command: string; cwd: string }[] = [];

    for (const fence of fences(contributing)) {
      if (fence.lang !== "bash") continue;
      let cwd = root;
      for (const raw of fence.body.split("\n")) {
        const line = raw.trim();
        if (line === "" || line.startsWith("#")) continue;
        for (const segment of line.split("&&")) {
          const part = segment.trim();
          if (part === "") continue;
          if (part.startsWith("cd ")) {
            const target = part.slice(3).trim().replace(/^["']|["']$/g, "");
            cwd = resolve(cwd, target);
            expect(existsSync(cwd)).toBe(true);
            expect(statSync(cwd).isDirectory()).toBe(true);
            continue;
          }
          commands.push({ command: part, cwd });
        }
      }
    }

    const matrixSection = section(contributing, "## Test matrix");
    for (const line of matrixSection.split("\n")) {
      const match = line.match(/^\|\s*`([^`]+)`\s*\|/);
      if (match) commands.push({ command: match[1]!, cwd: root });
    }

    for (const token of backticked(stripFences(contributing))) {
      if (
        /^(?:make(?:\s|$)|(?:\.\/)?mn\s|bun run host\/src\/cli\/menard\.ts\s)/.test(
          token,
        )
      ) {
        commands.push({ command: token, cwd: root });
      }
    }
    expect(commands.length).toBeGreaterThan(0);

    const targets = makeTargets();
    const defaultGoal = makefile.match(/^\.DEFAULT_GOAL\s*:?=\s*(\S+)/m);
    expect(defaultGoal).not.toBeNull();

    const known = mnSource.match(
      /let known-mode\(s: Str\) -> Bool =([\s\S]*?)\n\n/,
    );
    expect(known).not.toBeNull();
    const knownModes = new Set(
      [...known![1]!.matchAll(/"([a-z-]+)"/g)].map((m) => m[1]!),
    );
    expect(knownModes.has("test")).toBe(true);
    expect(knownModes.has("check")).toBe(true);

    const help = spawnSync(
      process.execPath,
      ["run", "host/src/cli/menard.ts", "--help"],
      { cwd: root, encoding: "utf8", timeout: 30_000 },
    );
    expect(help.status).toBe(0);
    const hostModes = new Set(
      [...(help.stdout ?? "").matchAll(/^\s{2}([a-z][a-z-]*)\s+/gm)].map(
        (m) => m[1]!,
      ),
    );
    expect(hostModes.has("check")).toBe(true);
    expect(hostModes.has("run")).toBe(true);
    expect(hostModes.has("fmt")).toBe(true);

    const docsUsage = readFileSync(join(root, "src/tools/docs.mnd"), "utf8")
      .split("\n")
      .find((line) => line.includes("; Usage:"));
    expect(docsUsage).toBeDefined();
    expect(docsUsage!).toContain(
      "bun run host/src/cli/menard.ts run src/tools/docs.mnd -- stdlib",
    );

    const unresolved: string[] = [];
    const classify = (command: string, cwd: string): boolean => {
      if (command === "bun install --frozen-lockfile") {
        return cwd === join(root, "host");
      }

      const words = command.split(/\s+/);
      if (words[0] === "make") {
        if (!existsSync(join(cwd, "Makefile"))) return false;
        const target = words[1] ?? defaultGoal![1]!;
        return targets.has(target);
      }
      if (words[0] === "./mn" || words[0] === "mn") {
        if (words[0] === "./mn" && cwd !== root) return false;
        const mode = words[1] ?? "";
        return knownModes.has(mode);
      }
      if (
        words[0] === "bun" &&
        words[1] === "run" &&
        words[2] === "host/src/cli/menard.ts"
      ) {
        if (!existsSync(resolve(cwd, "host/src/cli/menard.ts"))) return false;
        const mode = words[3] ?? "";
        if (!hostModes.has(mode)) return false;
        if (mode === "run" && words[4] === "src/tools/docs.mnd") {
          return (
            existsSync(resolve(cwd, "src/tools/docs.mnd")) &&
            docsUsage!.includes(command)
          );
        }
        return true;
      }
      return false;
    };

    for (const { command, cwd } of commands) {
      if (!classify(command, cwd)) unresolved.push(command);
    }
    expect(unresolved).toEqual([]);

    const expectCi = section(contributing, "## Test matrix");
    for (const line of expectCi.split("\n")) {
      if (!/^\|\s*`[^`]+`\s*\|/.test(line)) continue;
      const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
      const command = cells[0]!.match(/^`([^`]+)`$/)![1]!;
      const jobCell = cells[2] ?? "";
      if (
        jobCell.includes("CI `host` job") ||
        jobCell.includes("CI `bootstrap` job")
      ) {
        if (command === "make typecheck") {
          expect(makeRecipe("typecheck")).toContain(
            "bunx tsc --noEmit -p tsconfig.json",
          );
          expect(ci).toContain("bunx tsc --noEmit -p tsconfig.json");
        } else if (command === "make check-fixed-point") {
          expect(makefile).toMatch(/^bootstrap:\s*check-fixed-point/m);
        } else {
          expect(ci).toContain(command);
        }
      }
    }
    expect(ci).toContain("bun install --frozen-lockfile");
  });

  test("Makefile docs-check runs every tests/docs file", () => {
    const recipe = makeRecipe("docs-check");
    expect(recipe).toContain("bun test");
    expect(recipe).toContain("../tests/docs");
    expect(recipe).not.toContain("--path-ignore-patterns");
    const docsTests = readdirSync(join(root, "tests/docs")).filter((name) =>
      name.endsWith(".test.ts"),
    );
    expect(docsTests.length).toBeGreaterThan(0);
    expect(existsSync(join(root, "tests/docs"))).toBe(true);
    expect(
      docsTests.some((name) => name === "architecture.test.ts"),
    ).toBe(true);
    expect(
      docsTests.some((name) => name === "contributing.test.ts"),
    ).toBe(true);
    for (const name of [
      "spec-nongoals.test.ts",
      "spec-text-order.test.ts",
      "spec-language.test.ts",
      "spec-seams.test.ts",
      "spec-hazards.test.ts",
      "spec-conformance.test.ts",
      "spec-sizing.test.ts",
    ]) {
      expect(docsTests).toContain(name);
    }
    expect(ci).toContain("make docs-check");
  });
});
