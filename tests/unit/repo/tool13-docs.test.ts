import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { explicitAnchors, headingSlugs } from "../../docs/harness.ts";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const guide = read("docs/guide.md");
const tooling = read("docs/tooling.md");
const readme = read("README.md");
const decisions = read("docs/decisions.md");
const spec = read("docs/menard-spec.md");
const errors = read("docs/errors.md");
const stdlib = read("docs/stdlib.md");
const runtimeAbi = read("docs/runtime-abi.md");
const agents = read("AGENTS.md");
const evaluator = read("src/repl/eval.mnd");
const mn = read("src/mn.mnd");
const helpsMn = read("src/diag/helps.mnd");
const helpsHost = read("host/src/diagnostic/helps.ts");

function section(md: string, startHeading: string): string {
  const start = md.indexOf(startHeading);
  expect(start).toBeGreaterThanOrEqual(0);
  const level = startHeading.match(/^#+/)![0].length;
  const rest = md.slice(start + startHeading.length);
  const next = rest.search(new RegExp(`\\n#{1,${level}} `));
  return md.slice(start, next >= 0 ? start + startHeading.length + next : md.length);
}

function stringArray(source: string, fn: string): string[] {
  const escaped = fn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = source.match(new RegExp(`${escaped}\\(\\) -> List Str =\\s*\\[([^\\]]+)\\]`));
  expect(match).not.toBeNull();
  return [...match![1]!.matchAll(/"((?:\\.|[^"\\])*)"/g)].map((m) =>
    JSON.parse(`"${m[1]}"`) as string,
  );
}

function commandHelpLiterals(fn: string): string[] {
  const escaped = fn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = mn.match(new RegExp(`let ${escaped}\\(\\) -> Unit \\{([\\s\\S]*?)\\n\\}`));
  expect(match).not.toBeNull();
  return [...match![1]!.matchAll(/write-line\(stdout, "((?:\\.|[^"\\])*)"\)/g)].map(
    (m) => JSON.parse(`"${m[1]}"`) as string,
  );
}

describe("eval and repl docs match the code", () => {
  test("guide has the Evaluating and the REPL section and examples", () => {
    const evalSection = section(guide, "## Evaluating and the REPL");
    for (const token of [
      "mn eval",
      "mn repl",
      ":type",
      ":help",
      ":load",
      ":history",
      ":quit",
      "MENARD_HISTORY",
      "$XDG_STATE_HOME/menard/repl-history",
      "$HOME/.menard/repl-history",
      "E_REPL_UNSUPPORTED",
      "keep their spans",
      "`let`",
      "`fn`",
      "variants",
      "`match`",
      "`if`/`cond`",
      "`loop`/`recur`",
      "`defer`",
      "`Ref`",
      "strings",
      "maps",
      "lists",
      "arithmetic",
    ]) {
      expect(evalSection).toContain(token);
    }
    expect(evalSection).toContain('mn eval examples/sc.mnd \'add("1,2")\'');
    expect(evalSection).toContain("mn repl examples/sc.mnd");
    expect(evalSection).toContain("errors keep their spans");
  });

  test("tooling command table, help, history path and supported/unsupported table", () => {
    expect(tooling).toContain("| `mn eval` |");
    expect(tooling).toContain("| `mn repl` |");
    expect(tooling).toContain("native `./mn` only");
    expect(tooling).toContain("does not implement");
    expect(tooling).toContain("test oracle");
    expect(tooling).toContain("$MENARD_HISTORY");
    expect(tooling).toContain("$XDG_STATE_HOME/menard/repl-history");
    expect(tooling).toContain("$HOME/.menard/repl-history");
    expect(tooling).toContain("E_REPL_UNSUPPORTED");
    expect(tooling).not.toContain("`E_UNSUPPORTED` is emitted");

    const supported = stringArray(evaluator, "supported-forms");
    expect(supported.length).toBeGreaterThan(0);
    for (const form of supported) expect(tooling).toContain(`\`${form}\``);

    const categories = stringArray(evaluator, "unsupported-categories");
    expect(categories).toEqual([
      "filesystem/io",
      "process",
      "network/tls",
      "concurrency",
      "ffi/extern",
      "system/env/exit",
    ]);
    for (const category of categories) {
      expect(tooling).toContain(`\`${category}\``);
      expect(tooling).toContain(`Unsupported — \`${category}\``);
    }
  });

  test("docs commands help matches src/mn.mnd literals", () => {
    expect(mn).toContain('"eval"');
    expect(mn).toContain('"repl"');

    const commandLines = [...mn.matchAll(/write-line\(stdout, "  (eval|repl)( +[^"]*)"\)/g)].map(
      (m) => `  ${m[1]}${m[2]}`,
    );
    expect(commandLines).toEqual([
      "  eval    Evaluate one expression in a module context",
      "  repl    Start the Menard-native REPL",
    ]);
    for (const line of commandLines) expect(tooling).toContain(line);

    for (const fn of ["help-eval", "help-repl"]) {
      const literals = commandHelpLiterals(fn);
      expect(literals.length).toBeGreaterThan(0);
      for (const literal of literals) expect(tooling).toContain(literal);
    }
  });

  test("README lists eval and repl and links guide and tooling", () => {
    expect(readme).toContain("mn eval");
    expect(readme).toContain("mn repl");
    expect(readme).toContain("docs/guide.md#evaluating-and-the-repl");
    expect(readme).toContain("docs/tooling.md#mn-eval-and-mn-repl");

    const guideAnchors = new Set([
      ...headingSlugs(guide),
      ...explicitAnchors(guide),
    ]);
    const toolingAnchors = new Set([
      ...headingSlugs(tooling),
      ...explicitAnchors(tooling),
    ]);
    expect(guideAnchors.has("evaluating-and-the-repl")).toBe(true);
    expect(toolingAnchors.has("mn-eval-and-mn-repl")).toBe(true);
  });

  test("decisions record the Menard evaluator and reverse the no-REPL non-goal", () => {
    const anchorId = "d-2026-12-27-tool-13";
    expect(decisions).toContain(`<a id="${anchorId}" name="${anchorId}"></a>`);
    const heading =
      "## 2026-12-27 — `mn eval` and the Menard-native REPL (TOOL-13)";
    expect(decisions).toContain(heading);
    expect(decisions).toMatch(
      /\| tooling \| \[2026-12-28 — `mn test` flags, seeds, native-only skips and per-case timeouts \(TOOL-06\)\]\(#d-2026-12-28-tool-06\) \|/,
    );
    const toolingIndex = section(decisions, "### tooling");
    expect(toolingIndex).toContain(
      "- [2026-12-27 — `mn eval` and the Menard-native REPL (TOOL-13)](#d-2026-12-27-tool-13)",
    );

    const entry = section(decisions, heading);
    expect(entry).toContain("**Status:** current");
    expect(entry).toContain("src/repl/");
    expect(entry).toContain("src/reader");
    expect(entry).toContain("src/desugar");
    expect(entry).toContain("src/type");
    expect(entry).toContain("src/modules");
    expect(entry).toContain("non-goal");
    expect(entry).toMatch(/revers/i);
    expect(entry).toContain("E_REPL_UNSUPPORTED");
    expect(entry).toContain("MENARD_HISTORY");
    expect(entry).toContain("mn_read_line");
  });

  test("spec §1.3 admits mn eval and mn repl as Menard-driven modes", () => {
    const nonGoals = section(spec, "### 1.3 Non-goals");
    expect(nonGoals).toContain("`mn eval`");
    expect(nonGoals).toContain("`mn repl`");
    expect(nonGoals).toContain("Menard-driven");
    expect(nonGoals).toContain("compiler front end");
  });

  test("errors catalogue sections and help match the evaluator and catalogues", () => {
    for (const [code, sampleMessage, sampleSpan] of [
      ["E_REPL_UNSUPPORTED", "unsupported in evaluator: mn_read_file", { start: 2, end: 11, line: 1, column: 3 }],
      ["E_REPL_RUNTIME", "recur outside loop", { start: 0, end: 5, line: 1, column: 1 }],
    ] as const) {
      const entry = section(errors, `### \`${code}\``);
      for (const field of [
        "**Severity:**",
        "**Meaning:**",
        "**Example:**",
        "**Fix:**",
        "**Help:**",
        "**Spec:**",
      ]) {
        expect(entry).toContain(field);
      }
      expect(entry).toContain(`"code": "${code}"`);
      expect(entry).toContain('"severity": "error"');
      expect(entry).toContain(`"message": "${sampleMessage}"`);

      const helpLine = entry.match(/^- \*\*Help:\*\* ("(?:\\.|[^"\\])*")$/m);
      expect(helpLine).not.toBeNull();
      const help = JSON.parse(helpLine![1]!) as string;
      expect(help.length).toBeGreaterThan(0);
      expect(entry).toContain(`"help": ${JSON.stringify(help)}`);
      expect(entry).toContain(`"path": "a.mnd"`);
      expect(entry).toContain(`"start": ${sampleSpan.start}`);
      expect(entry).toContain(`"end": ${sampleSpan.end}`);
      expect(entry).toContain(`"line": ${sampleSpan.line}`);
      expect(entry).toContain(`"column": ${sampleSpan.column}`);
      expect({ start: sampleSpan.start, end: sampleSpan.end, line: sampleSpan.line, column: sampleSpan.column }).not.toEqual({
        start: 0,
        end: 1,
        line: 1,
        column: 1,
      });
      expect(evaluator).toContain(help);
      expect(helpsMn).toContain(help);
      expect(helpsHost).toContain(help);
    }

    expect(evaluator).toContain('"E_REPL_UNSUPPORTED"');
    expect(evaluator).toContain('"E_REPL_RUNTIME"');
    expect(evaluator).not.toContain('"E_UNSUPPORTED"');
    expect(errors).not.toMatch(/^### `E_UNSUPPORTED`$/m);
  });

  test("stdlib and runtime ABI document Io.read-line", () => {
    const io = section(stdlib, "## Io");
    expect(io).toContain("`read-line(fd)`");
    expect(io).toContain("Result Str IoError");
    expect(io).toContain("trailing newline");
    const abiRow =
      runtimeAbi.split("\n").find((line) => line.startsWith("| `mn_read_line` |")) ?? "";
    expect(abiRow).toContain("Io.read-line");
    expect(abiRow).toContain("Result Str IoError");
  });

  test("AGENTS.md still says there is no TypeScript REPL", () => {
    expect(agents).toMatch(/no TypeScript REPL/i);
    expect(agents).toContain("`mn eval`");
  });
});
