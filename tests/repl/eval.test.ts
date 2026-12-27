import { describe, expect, test } from "bun:test";
import { requireMn, runEval, runMn, withTempDir } from "./helpers";

requireMn();

describe("mn eval", () => {
  test("prints show results and spans type errors", () => {
    const ok = runEval("examples/sc.mnd", 'add("1,2")');
    expect(ok.status).toBe(0);
    expect(ok.stdout).toBe("Ok(3)\n");
    expect(ok.stderr).toBe("");

    withTempDir((t) => {
      const file = t.write(
        "list.mnd",
        `import std/list as List\n\nlet main() -> Unit = println("ok")\n`,
      );
      const sum = runEval(file, "List.sum([1, 2, 3])");
      expect(sum.status).toBe(0);
      expect(sum.stdout).toBe("6\n");
      expect(sum.stderr).toBe("");

      const bad = runEval(file, '1 + "x"');
      expect(bad.status).toBe(1);
      expect(bad.stdout).toBe("");
      expect(bad.stderr).toContain("<eval>:1:5: error[E_TYPE_MISMATCH]");
      expect(bad.stderr).toContain("expected Str, found Int");

      const parse = runEval(file, "1 +");
      expect(parse.status).toBe(1);
      expect(parse.stderr).toContain("<eval>:1:4: error[E_PARSE]");

      const desugar = runEval(file, "1 |> 2");
      expect(desugar.status).toBe(1);
      expect(desugar.stderr).toContain("<eval>:1:1: error[E_DESUGAR_PIPE]");
    });
  });

  test("--json emits one diagnostics object with no interleaved text", () => {
    const r = runEval("examples/sc.mnd", '1 + "x"', { json: true });
    expect(r.status).toBe(1);
    expect(r.stderr).toBe("");
    const doc = JSON.parse(r.stdout);
    expect(doc.version).toBe(1);
    expect(Array.isArray(doc.diagnostics)).toBe(true);
    expect(doc.diagnostics).toHaveLength(1);
    const d = doc.diagnostics[0];
    expect(d.code).toBe("E_TYPE_MISMATCH");
    expect(d.severity).toBe("error");
    expect(typeof d.message).toBe("string");
    expect(d.path).toBe("<eval>");
    expect(d.span).toMatchObject({ line: 1, column: 5 });
    expect(typeof d.span.start).toBe("number");
    expect(typeof d.span.end).toBe("number");
  });

  test("usage errors exit 2", () => {
    const missing = runMn(["eval", "examples/sc.mnd"]);
    expect(missing.status).toBe(2);
    expect(missing.stderr).toContain("usage: mn eval");

    const extra = runMn(["eval", "examples/sc.mnd", "1", "2"]);
    expect(extra.status).toBe(2);
    expect(extra.stderr).toContain("usage: mn eval");

    const help = runMn(["eval", "--help"]);
    expect(help.status).toBe(0);
    expect(help.stdout).toContain("usage: mn eval");
  });

  test("an unsupported primitive exits 1 with E_REPL_UNSUPPORTED and a span", () => {
    withTempDir((t) => {
      const file = t.write("io.mnd", `import std/io as Io\n\nlet main() -> Unit = ()\n`);
      const r = runEval(file, 'Io.read-file("nope")');
      expect(r.status).toBe(1);
      expect(r.stdout).toBe("");
      expect(r.stderr).toContain("error[E_REPL_UNSUPPORTED]");
      expect(r.stderr).toMatch(/:\d+:\d+: error\[E_REPL_UNSUPPORTED\]/);
    });
  });
});
