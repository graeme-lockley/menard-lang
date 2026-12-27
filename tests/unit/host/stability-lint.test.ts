import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ALLOWED_INTERNAL_IMPORT_ROOTS,
  STABILITY_TIERS,
  lintStability,
} from "../../../tools/stability-lint.ts";

const ROOT = join(import.meta.dir, "..", "..", "..");

type Tier = "stable" | "experimental" | "internal";

const EXPECTED_TIERS: Record<string, Tier> = {
  "std/basics": "stable",
  "std/maybe": "stable",
  "std/result": "stable",
  "std/list": "stable",
  "std/map": "stable",
  "std/set": "stable",
  "std/tuple": "stable",
  "std/string": "stable",
  "std/string-buffer": "stable",
  "std/char": "stable",
  "std/int": "stable",
  "std/float": "stable",
  "std/random": "stable",
  "std/io": "stable",
  "std/fs": "stable",
  "std/time": "stable",
  "std/path": "stable",
  "std/json": "stable",
  "std/proc": "stable",
  "std/sys": "stable",
  "std/console": "stable",
  "std/cli": "stable",
  "std/test": "stable",
  "std/task": "experimental",
  "std/actor": "experimental",
  "std/supervisor": "experimental",
  "std/net": "experimental",
  "std/http": "experimental",
  "std/rest": "experimental",
  "std/sched": "internal",
};

const TIER_LABELS: Record<Tier, string> = {
  stable: "Stable",
  experimental: "Experimental",
  internal: "Internal",
};

const MODULE_HEADINGS: Record<string, string> = {
  "std/basics": "Basics",
  "std/maybe": "Maybe",
  "std/result": "Result",
  "std/list": "List",
  "std/map": "Map",
  "std/set": "Set",
  "std/tuple": "Tuple",
  "std/string": "String",
  "std/string-buffer": "StringBuffer",
  "std/char": "Char",
  "std/int": "Int",
  "std/float": "Float",
  "std/random": "Random",
  "std/io": "Io",
  "std/fs": "Fs",
  "std/time": "Time",
  "std/path": "Path",
  "std/json": "Json",
  "std/proc": "Proc",
  "std/sys": "Sys",
  "std/console": "Console",
  "std/cli": "Cli",
  "std/test": "Test",
  "std/task": "Task",
  "std/actor": "Actor",
  "std/supervisor": "Supervisor",
  "std/net": "Net",
  "std/http": "Http / Rest",
  "std/rest": "Http / Rest",
  "std/sched": "Sched",
};

const entries = Object.entries(EXPECTED_TIERS) as Array<[string, Tier]>;

function expectedByTier(): Record<Tier, string[]> {
  const out: Record<Tier, string[]> = {
    stable: [],
    experimental: [],
    internal: [],
  };
  for (const [module, tier] of entries) out[tier].push(module);
  for (const tier of Object.keys(out) as Tier[]) out[tier].sort();
  return out;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function markdownSection(md: string, heading: string): string {
  const start = md.indexOf(heading);
  expect(start).toBeGreaterThanOrEqual(0);
  const rest = md.slice(start);
  const next = rest.indexOf("\n## ", 1);
  return next >= 0 ? rest.slice(0, next) : rest;
}

function docsGroups(md: string): Record<Tier, string[]> {
  const section = markdownSection(md, "## Stability tiers");
  const out: Record<Tier, string[]> = {
    stable: [],
    experimental: [],
    internal: [],
  };
  for (const tier of Object.keys(TIER_LABELS) as Tier[]) {
    const label = TIER_LABELS[tier];
    const line = section
      .split("\n")
      .find((candidate) => candidate.startsWith(`- **${label}:**`));
    expect(line).toBeDefined();
    out[tier] = [...line!.matchAll(/std\/[a-z0-9-]+/g)].map((m) => m[0]!);
  }
  return out;
}

function liveMarkers(): Map<string, Tier> {
  const stdlib = join(ROOT, "stdlib");
  const files = readdirSync(stdlib)
    .filter((name) => name.endsWith(".mnd") && !name.endsWith(".test.mnd"))
    .sort();
  const out = new Map<string, Tier>();
  for (const name of files) {
    const module = `std/${name.slice(0, -".mnd".length)}`;
    const header: string[] = [];
    for (const line of readFileSync(join(stdlib, name), "utf8").split(/\r?\n/)) {
      if (!line.startsWith(";")) break;
      header.push(line);
    }
    expect(header).toContain(`; @module ${module}`);
    const markers = header
      .map((line) =>
        line.match(/^;\s*@(stable|experimental|internal)\s*$/)?.[1],
      )
      .filter((tier): tier is Tier => tier !== undefined);
    expect(markers).toHaveLength(1);
    out.set(module, markers[0]!);
  }
  return out;
}

function temporaryRoot(): string {
  const temp = mkdtempSync(join(tmpdir(), "menard-stability-"));
  cpSync(join(ROOT, "stdlib"), join(temp, "stdlib"), { recursive: true });
  mkdirSync(join(temp, "docs"), { recursive: true });
  copyFileSync(join(ROOT, "docs/stdlib.md"), join(temp, "docs/stdlib.md"));
  copyFileSync(
    join(ROOT, "docs/menard-spec.md"),
    join(temp, "docs/menard-spec.md"),
  );
  mkdirSync(join(temp, "src"), { recursive: true });
  mkdirSync(join(temp, "tests"), { recursive: true });
  writeFileSync(
    join(temp, "src/use.mnd"),
    "import std/sched as Sched\n\nlet main() -> Int = 0\n",
  );
  writeFileSync(
    join(temp, "tests/use.mnd"),
    "import std/sched as Sched\n\nlet main() -> Int = 0\n",
  );
  return temp;
}

describe("stdlib stability tiers", () => {
  test("every stdlib module declares one tier matching the tier table", () => {
    expect(STABILITY_TIERS).toEqual(EXPECTED_TIERS);
    expect(entries.filter(([, tier]) => tier === "stable")).toHaveLength(23);
    expect(entries.filter(([, tier]) => tier === "experimental")).toHaveLength(
      6,
    );
    expect(entries.filter(([, tier]) => tier === "internal")).toHaveLength(1);

    const live = liveMarkers();
    expect([...live.keys()].sort()).toEqual(
      Object.keys(EXPECTED_TIERS).sort(),
    );
    const counts: Record<Tier, number> = {
      stable: 0,
      experimental: 0,
      internal: 0,
    };
    for (const [module, tier] of entries) {
      expect(live.get(module)).toBe(tier);
      counts[tier]++;
    }
    expect(counts).toEqual({ stable: 23, experimental: 6, internal: 1 });

    const stdlibMd = readFileSync(join(ROOT, "docs/stdlib.md"), "utf8");
    const groups = docsGroups(stdlibMd);
    const expected = expectedByTier();
    for (const tier of Object.keys(TIER_LABELS) as Tier[]) {
      expect(groups[tier].sort()).toEqual(expected[tier]);
      for (const module of expected[tier]) {
        expect(groups[tier]).toContain(module);
      }
    }
    for (const [module] of entries) {
      const heading = MODULE_HEADINGS[module];
      expect(heading).toBeDefined();
      expect(stdlibMd).toMatch(
        new RegExp(`^## ${escapeRegExp(heading!)}$`, "m"),
      );
    }
  });

  test("an @internal import from a user file is rejected", () => {
    expect(ALLOWED_INTERNAL_IMPORT_ROOTS).toEqual([
      "stdlib/",
      "src/",
      "tests/",
    ]);
    expect(lintStability(ROOT)).toEqual([]);

    const temp = temporaryRoot();
    try {
      const userFile = join(temp, "app.mnd");
      writeFileSync(
        userFile,
        "import std/sched as Sched\n\nlet main() -> Int = 0\n",
      );
      const expected =
        "app.mnd: imports @internal module std/sched (user code may not import internal modules)";
      expect(lintStability(temp)).toEqual([expected]);

      const rejected = spawnSync(
        process.execPath,
        ["run", join(ROOT, "tools/stability-lint.ts"), temp],
        { cwd: ROOT, encoding: "utf8", timeout: 30_000 },
      );
      expect(rejected.status).toBe(1);
      expect(rejected.stderr).toContain(expected);

      writeFileSync(userFile, "let main() -> Int = 0\n");
      expect(lintStability(temp)).toEqual([]);
      const clean = spawnSync(
        process.execPath,
        ["run", join(ROOT, "tools/stability-lint.ts"), temp],
        { cwd: ROOT, encoding: "utf8", timeout: 30_000 },
      );
      expect(clean.status).toBe(0);
      expect(clean.stdout).toContain("stability-lint ok");
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });

  test("spec §2.8.3 tiers match the stdlib markers and docs/stdlib.md", () => {
    const live = liveMarkers();
    const stdlibMd = readFileSync(join(ROOT, "docs/stdlib.md"), "utf8");
    const groups = docsGroups(stdlibMd);

    const spec = readFileSync(join(ROOT, "docs/menard-spec.md"), "utf8");
    const section = markdownSection(spec, "#### 2.8.3 The standard library");
    const specRows = section
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.startsWith("| `std/"));
    expect(specRows).toHaveLength(30);

    const rows = new Map<string, string>();
    for (const line of specRows) {
      const match = line.match(
        /^\|\s*`(std\/[a-z0-9-]+)`\s*\|\s*`@([a-z]+)`\s*\|\s*(.+?)\s*\|$/,
      );
      expect(match).not.toBeNull();
      rows.set(match![1]!, match![2]!);
    }
    expect([...rows.keys()].sort()).toEqual(
      Object.keys(EXPECTED_TIERS).sort(),
    );
    for (const [module, tier] of entries) {
      expect(live.get(module)).toBe(tier);
      expect(rows.get(module)).toBe(tier);
      expect(groups[tier]).toContain(module);
    }

    const specLower = section.toLowerCase();
    expect(specLower).toContain("native-only");
    expect(specLower).toContain("tls");
    for (const module of ["std/net", "std/http", "std/rest"]) {
      const row = specRows.find((line) => line.includes(`\`${module}\``));
      expect(row).toBeDefined();
      expect(row!.toLowerCase()).toContain("native-only");
    }
    const schedRow = specRows.find((line) =>
      line.includes("`std/sched`"),
    );
    expect(schedRow).toBeDefined();
    expect(schedRow!.toLowerCase()).toContain("no promise");
    expect(schedRow!.toLowerCase()).toContain("not for user code");

    const stdlibLower = markdownSection(
      stdlibMd,
      "## Stability tiers",
    ).toLowerCase();
    for (const phrase of [
      "signature and behaviour",
      "may change",
      "no promise",
      "native-only",
      "tls",
      "err(unsupported)",
    ]) {
      expect(stdlibLower).toContain(phrase);
    }

    const decisions = readFileSync(join(ROOT, "docs/decisions.md"), "utf8");
    expect(decisions).toContain('id="d-2026-12-31-lib-10"');
    expect(decisions).toContain("Standard-library stability tiers (LIB-10)");
  });

  test("make test includes stability-lint and CI runs it", () => {
    const makefile = readFileSync(join(ROOT, "Makefile"), "utf8");
    const lines = makefile.split("\n");
    const phony = lines.find((line) => line.startsWith(".PHONY:"));
    expect(phony).toBeDefined();
    expect(phony!.split(/\s+/)).toContain("stability-lint");

    const testLine = lines.find((line) => /^test:/.test(line));
    expect(testLine).toBeDefined();
    expect(testLine!.split(/\s+/).slice(1)).toContain("stability-lint");

    const target = lines.findIndex((line) => /^stability-lint:/.test(line));
    expect(target).toBeGreaterThanOrEqual(0);
    expect(lines[target + 1]).toBe("\tbun run tools/stability-lint.ts");

    const ci = readFileSync(
      join(ROOT, ".github/workflows/ci.yml"),
      "utf8",
    );
    const hostStart = ci.indexOf("  host:");
    const bootstrapStart = ci.indexOf("  bootstrap:");
    expect(hostStart).toBeGreaterThanOrEqual(0);
    expect(bootstrapStart).toBeGreaterThan(hostStart);
    const hostJob = ci.slice(hostStart, bootstrapStart);
    expect(hostJob).toContain("name: Stability lint");
    expect(hostJob).toContain("make stability-lint");

    for (const path of ["README.md", "AGENTS.md", "docs/tooling.md"]) {
      const text = readFileSync(join(ROOT, path), "utf8");
      expect(text).toContain("make stability-lint");
      for (const tier of ["@stable", "@experimental", "@internal"]) {
        expect(text).toContain(tier);
      }
    }
  });
});
