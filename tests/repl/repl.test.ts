import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { requireMn, runRepl, withTempDir } from "./helpers";

requireMn();

describe("mn repl", () => {
  test("mn repl evaluates in module context and persists history", () => {
    withTempDir((t) => {
      const module = t.write(
        "module.mnd",
        `import std/list as List\n\nlet x = 5\nlet add(a: Int, b: Int) -> Int = a + b\nlet xs = [1, 2, 3]\n`,
      );
      const history = t.path("history.txt");
      const first = runRepl(
        module,
        [
          "add(x, 3)",
          "let y = add(x, 2)",
          "y",
          "List.sum(xs)",
          ":history",
          ":quit",
        ].join("\n") + "\n",
        { env: { MENARD_HISTORY: history } },
      );
      expect(first.status).toBe(0);
      expect(first.stdout).toContain("mn> 8\n");
      expect(first.stdout).toContain("mn> 7\n");
      expect(first.stdout).toContain("mn> 6\n");
      expect(first.stdout).toContain("1: add(x, 3)\n");
      expect(first.stdout).toContain("2: let y = add(x, 2)\n");
      expect(first.stdout).toContain("3: y\n");
      expect(first.stdout).toContain("4: List.sum(xs)\n");
      expect(first.stderr).toBe("");

      expect(existsSync(history)).toBe(true);
      const lines = readFileSync(history, "utf8")
        .trimEnd()
        .split("\n");
      expect(lines).toEqual(["add(x, 3)", "let y = add(x, 2)", "y", "List.sum(xs)"]);

      const second = runRepl(module, ":history\n1 + 1\n:quit\n", {
        env: { MENARD_HISTORY: history },
      });
      expect(second.status).toBe(0);
      expect(second.stdout).toContain("1: add(x, 3)\n");
      expect(second.stdout).toContain("4: List.sum(xs)\n");
      expect(second.stdout).toContain("mn> 2\n");
      expect(second.stderr).toBe("");
      expect(readFileSync(history, "utf8").trimEnd().split("\n")).toContain("1 + 1");
    });
  });

  test("colon type prints compiler types and colon help lists commands", () => {
    withTempDir((t) => {
      const module = t.write(
        "module.mnd",
        `alias Score = Int\n\nlet x = 5\nlet add(a: Int, b: Int) -> Int = a + b\nlet xs = [1, 2, 3]\n`,
      );
      const r = runRepl(
        module,
        [
          ":type add",
          ":type add(1, 2)",
          ":type x",
          ":type xs",
          ":type Score",
          ":type 1 + 2 * 3",
          ":help",
          ":quit",
        ].join("\n") + "\n",
        { env: { MENARD_HISTORY: "" } },
      );
      expect(r.status).toBe(0);
      expect(r.stdout).toContain("mn> (Fn Int Int -> Int)\n");
      expect(r.stdout).toContain("mn> Int\n");
      expect(r.stdout).toContain("mn> (List Int)\n");
      expect(r.stdout).toContain("mn> REPL commands:\n");
      expect(r.stdout).toContain(":type <expr>");
      expect(r.stdout).toContain(":load <file>");
      expect(r.stdout).toContain(":history");
      expect(r.stdout).toContain(":help");
      expect(r.stdout).toContain(":quit");
      expect(r.stderr).toBe("");
    });
  });

  test("errors keep the REPL alive", () => {
    withTempDir((t) => {
      const module = t.write(
        "module.mnd",
        `import std/io as Io\n\nlet x = 5\n`,
      );
      const r = runRepl(
        module,
        [
          '1 + "x"',
          "1 +",
          'Io.read-file("nope")',
          "x + 1",
          ":quit",
        ].join("\n") + "\n",
        { env: { MENARD_HISTORY: "" } },
      );
      expect(r.status).toBe(0);
      expect(r.stderr).toContain("<repl>:1:5: error[E_TYPE_MISMATCH]");
      expect(r.stderr).toContain("<repl>:1:4: error[E_PARSE]");
      expect(r.stderr).toContain("error[E_REPL_UNSUPPORTED]");
      expect(r.stdout).toContain("mn> 6\n");
    });
  });

  test("colon load replaces context transactionally and failed load keeps the old context", () => {
    withTempDir((t) => {
      const module = t.write("a.mnd", `let x = 5\nlet main() -> Unit = ()\n`);
      const good = t.write("b.mnd", `let y = 7\nlet main() -> Unit = ()\n`);
      const bad = t.write("bad.mnd", `let z = 1 + "no"\nlet main() -> Unit = ()\n`);
      const r = runRepl(
        module,
        [
          `:load ${good}`,
          "y",
          `:load ${bad}`,
          "y + 1",
          ":quit",
        ].join("\n") + "\n",
        { env: { MENARD_HISTORY: "" } },
      );
      expect(r.status).toBe(0);
      expect(r.stdout).toContain("mn> 7\n");
      expect(r.stdout).toContain("mn> 8\n");
      expect(r.stderr).toContain("bad.mnd:1:13: error[E_TYPE_MISMATCH]");
      expect(r.stderr).not.toContain("cannot read");
    });
  });

  test("history stays in memory when HOME and XDG are unset", () => {
    const r = runRepl(null, "1 + 2\n:history\n:quit\n", {
      env: { HOME: undefined, XDG_STATE_HOME: undefined, MENARD_HISTORY: undefined },
    });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("mn> 3\n");
    expect(r.stdout).toContain("1: 1 + 2\n");
    expect(r.stderr).toBe("");
  });

  test("multiline input continues and EOF exits cleanly", () => {
    const r = runRepl(
      null,
      "let f(x: Int) -> Int {\n  x + 1\n}\nf(4)\n",
      { env: { MENARD_HISTORY: "" } },
    );
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("... ");
    expect(r.stdout).toContain("mn> 5\n");
    expect(r.stdout.endsWith("\n")).toBe(true);
    expect(r.stderr).toBe("");
  });
});
