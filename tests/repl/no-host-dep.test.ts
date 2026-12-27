import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../..");

function mndFiles(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) mndFiles(p, out);
    else if (name.endsWith(".mnd")) out.push(p);
  }
}

/** Drop comments so prose mentions of the host do not look like dependencies. */
function codeOf(file: string): string {
  return readFileSync(file, "utf8")
    .split("\n")
    .map((line) => {
      const i = line.indexOf(";");
      return i < 0 ? line : line.slice(0, i);
    })
    .join("\n");
}

describe("Menard-only eval and repl path", () => {
  test("the REPL path is Menard with no host CLI dependency", () => {
    const files: string[] = [];
    mndFiles(join(ROOT, "src/repl"), files);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const rel = file.slice(ROOT.length + 1);
      const code = codeOf(file);
      expect({ rel, bad: /\bbun\b/.test(code) }).toEqual({ rel, bad: false });
      expect({ rel, bad: /host\/src/.test(code) }).toEqual({ rel, bad: false });
      expect({ rel, bad: /\bmn\s+inter\b/.test(code) }).toEqual({ rel, bad: false });
      expect({ rel, bad: /\binterpreter\b/.test(code) }).toEqual({ rel, bad: false });
      expect({ rel, bad: /^\s*extern\s+[A-Za-z_][A-Za-z0-9_]*\s*\(/m.test(code) }).toEqual({
        rel,
        bad: false,
      });
    }

    const load = codeOf(join(ROOT, "src/repl/load.mnd"));
    expect(load).toContain('import "../reader/read.mnd"');
    expect(load).toContain('import "../desugar/desugar.mnd"');
    expect(load).toContain('import "../type/check.mnd"');
    expect(load).toContain('import "../modules/graph.mnd"');

    const evalSource = codeOf(join(ROOT, "src/repl/eval.mnd"));
    expect(evalSource).toContain('import "../reader/ast.mnd"');
    expect(evalSource).toContain('import "../type/check.mnd"');
    expect(evalSource).toContain("pub let supported-forms()");
    expect(evalSource).toContain("pub let unsupported-primitives()");
    expect(evalSource).toContain("E_REPL_UNSUPPORTED");
    expect(evalSource).not.toContain("E_UNSUPPORTED");

    const driver = codeOf(join(ROOT, "src/mn.mnd"));
    expect(driver).toContain('import "./repl/commands.mnd"');
    expect(driver).toContain("exit(repl-command(path, has-json()))");
    expect(driver).toContain("eval-command(");
  });
});
