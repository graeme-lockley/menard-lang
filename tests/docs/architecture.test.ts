import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import {
  checkLinks,
  fences,
  headingSlugs,
  section,
  stripFences,
} from "./harness.ts";

const root = join(import.meta.dir, "..", "..");
const archPath = join(root, "docs/architecture.md");
const arch = readFileSync(archPath, "utf8");
const srcReadme = readFileSync(join(root, "src/README.md"), "utf8");
const spec = readFileSync(join(root, "docs/menard-spec.md"), "utf8");
const agents = readFileSync(join(root, "AGENTS.md"), "utf8");
const runtimeAbiPath = join(root, "docs/runtime-abi.md");
const runtimeAbi = readFileSync(runtimeAbiPath, "utf8");
const makefile = readFileSync(join(root, "Makefile"), "utf8");

const plannedPrefixes: string[] = [];

function isPlanned(path: string): boolean {
  return plannedPrefixes.some(
    (prefix) => path === prefix.slice(0, -1) || path.startsWith(prefix),
  );
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function backticked(text: string): string[] {
  return [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
}

function pathTokens(text: string): string[] {
  return backticked(text).filter((token) =>
    /^(?:src|host|runtime|stdlib|docs|tests)\/[\w./-]*$/.test(token),
  );
}

function existsPath(token: string): boolean {
  return existsSync(join(root, token.replace(/\/$/, "")));
}

describe("architecture map", () => {
  test("architecture map covers every src module in src/README.md and the live tree", () => {
    checkLinks(archPath, arch);
    const sourceMap = section(arch, "## Source map");

    const modules = section(srcReadme, "## Modules");
    const readmePaths = [
      ...modules.matchAll(/`([A-Za-z0-9_./-]+\.mnd)`/g),
    ].map((m) => `src/${m[1]!}`);
    expect(readmePaths.length).toBeGreaterThan(0);

    for (const path of readmePaths) {
      expect(existsSync(join(root, path))).toBe(true);
      expect(sourceMap).toContain(path);
    }

    const liveSrc = walk(join(root, "src"))
      .filter((file) => file.endsWith(".mnd"))
      .map((file) => relative(root, file).split("\\").join("/"))
      .sort();
    expect(liveSrc.length).toBeGreaterThan(0);
    for (const path of liveSrc) {
      expect(sourceMap).toContain("`" + path + "`");
    }

    const rows = sourceMap
      .split("\n")
      .filter((line) => /^\|\s*`src\//.test(line));
    expect(rows.length).toBeGreaterThanOrEqual(liveSrc.length);
    for (const row of rows) {
      if (row.includes("planned")) continue;
      const match = row.match(/^\|\s*`([^`]+)`/);
      expect(match).not.toBeNull();
      const path = match![1]!;
      expect(existsSync(join(root, path))).toBe(true);
      expect(statSync(join(root, path)).isFile()).toBe(true);
    }

    for (const token of pathTokens(stripFences(arch))) {
      if (isPlanned(token)) continue;
      expect(existsPath(token)).toBe(true);
    }
  });

  test("bootstrap chain diagram names stage0, stage1, stage2 and bc0 == bc1", () => {
    const chain = section(arch, "## Bootstrap chain");
    const chainFlat = chain.replace(/\s+/g, " ");
    for (const token of [
      "stage0",
      "stage1",
      "stage2",
      "bc0 == bc1",
      "stage1 == stage2",
      "make",
      "make bootstrap",
      "make check-fixed-point",
    ]) {
      expect(chainFlat).toContain(token);
    }

    const diagrams = fences(arch)
      .filter((fence) => fence.lang === "mermaid")
      .map((fence) => fence.body);
    const bootstrap = diagrams.find(
      (body) =>
        body.includes("stage0") &&
        body.includes("stage1") &&
        body.includes("stage2") &&
        body.includes("bc0") &&
        body.includes("bc1"),
    );
    expect(bootstrap).toBeDefined();
    expect(bootstrap!).toContain("bc0 == bc1");
    expect(bootstrap!).toContain("stage1 == stage2");

    for (const target of ["mn", "bootstrap", "check-fixed-point"]) {
      expect(makefile).toMatch(new RegExp(`^${target}:`, "m"));
    }
    expect(chain).toContain("Makefile");
  });

  test("changing the language checklist names every required path", () => {
    const mapChecklist = section(arch, "## Changing the language");
    const agentsChecklist = section(agents, "## Changing the language");
    const required = [
      "host/src/reader",
      "host/src/type",
      "host/src/interp",
      "src/reader",
      "src/type",
      "src/desugar",
      "src/emit/lower.mnd",
      "runtime/src",
      "docs/runtime-abi.md",
      "docs/guide.md",
      "docs/syntax.md",
      "docs/menard-spec.md",
      "docs/stdlib.md",
      "tests/corpus",
      "tests/negative",
    ];
    for (const token of required) {
      expect(mapChecklist).toContain(token);
      expect(agentsChecklist).toContain(token);
    }

    const paths = pathTokens(mapChecklist);
    expect(paths.length).toBeGreaterThan(0);
    for (const token of paths) {
      expect(existsPath(token)).toBe(true);
    }
  });

  test("Build F rows are live and live paths exist", () => {
    const buildF = section(arch, "## Build F and planned rows");
    for (const token of [
      "defer",
      "src/reader/read.mnd",
      "infer-defer",
      "src/emit/lower.mnd",
      "mn_task_defer_enter",
      "mn_task_defer_push",
      "mn_task_defer_leave",
      "stdlib/sched.mnd",
      "runtime/src/task.c",
      "tests/defer/",
      "tests/semantic/return.mnd",
      "tests/negative/defer-top-level.mnd",
      "runtime/src/net.c",
      "runtime/src/tls.c",
      "stdlib/net.mnd",
      "stdlib/http.mnd",
      "stdlib/rest.mnd",
      "Err(Net.Unsupported)",
      "tests/net/",
      "tests/http/",
      "stdlib/supervisor.mnd",
      "stdlib/actor.mnd",
      "stdlib/task.mnd",
      "tests/supervisor/",
      "CONC-06",
      "src/doc/",
      "mn doc",
      "src/repl/",
      "mn eval",
    ]) {
      expect(buildF).toContain(token);
    }

    for (const live of ["src/doc/", "src/repl/"]) {
      const row = buildF
        .split("\n")
        .find((line) => line.includes(live));
      expect(row).toBeDefined();
      expect(row!).toContain("live");
    }
    expect(buildF).not.toContain("planned, not present yet");
    const docRow = buildF.split("\n").find((line) => line.includes("src/doc/"))!;
    expect(docRow).toContain("assets/doc/");
    expect(docRow).toContain("TOOL-05");

    const livePaths = pathTokens(buildF).filter((token) => !isPlanned(token));
    expect(livePaths.length).toBeGreaterThan(0);
    for (const token of livePaths) {
      expect(existsPath(token)).toBe(true);
    }
  });

  test("determinism obligations link spec sections and explain why deterministic bugs pass", () => {
    checkLinks(archPath, arch);
    const det = section(arch, "## Determinism obligations");
    for (const word of [
      "Order",
      "Identity",
      "Text",
      "Arithmetic",
      "Boundary",
      "Seeds",
    ]) {
      expect(det).toContain(word);
    }
    for (const letter of ["O", "I", "T", "A"]) {
      expect(det).toContain(`**${letter}**`);
    }

    const specSlugs = headingSlugs(spec);
    for (const anchor of [
      "211-determinism",
      "36-determinism-requirements",
      "214-what-the-bootstrap-gate-proves-and-what-it-does-not",
    ]) {
      expect(specSlugs).toContain(anchor);
      expect(det).toContain(`menard-spec.md#${anchor}`);
    }

    expect(det).toContain("deterministic");
    expect(det).toMatch(/stage0 and stage1/);
    expect(det).toMatch(/agree/);
    expect(det).toContain("corpus oracle");
    expect(det).toContain("tests/corpus");
  });

  test("runtime ABI is cross-linked and invariants are stated once", () => {
    checkLinks(archPath, arch);
    checkLinks(runtimeAbiPath, runtimeAbi);
    expect(stripFences(arch)).toMatch(/\]\([^)]*runtime-abi\.md[^)]*\)/);
    expect(stripFences(runtimeAbi)).toMatch(/\]\([^)]*architecture\.md[^)]*\)/);

    expect(arch.match(/^## Runtime invariants.*$/gm) ?? []).toHaveLength(1);
    const invariants = section(arch, "## Runtime invariants");
    for (const token of [
      "mn_root_push",
      "mn_root_pop",
      "dominate the branch",
      "root at entry and unroot at exit",
      "popped before `musttail` tail calls",
      "deduplicated by byte content",
      "emitted sorted by byte content",
      "need no root",
      "extern",
      "seam modules",
      "runtime-abi.md",
    ]) {
      expect(invariants).toContain(token);
    }

    const specSlugs = headingSlugs(spec);
    for (const anchor of [
      "221-objects-layout-kind-location-and-the-static-pool",
      "44-shadow-stack-abi-and-rooting-rules",
    ]) {
      expect(specSlugs).toContain(anchor);
      expect(invariants).toContain(`menard-spec.md#${anchor}`);
    }
  });
});
