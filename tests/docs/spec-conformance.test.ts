import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { diagnose } from "../../host/src/interp/index.ts";
import { diagnosticsToJson } from "../../host/src/diagnostic/index.ts";
import { createLiveHost } from "../../host/src/host/index.ts";
import { run } from "../../host/src/interp/pipeline.ts";

const root = join(import.meta.dir, "..", "..");
const spec = readFileSync(join(root, "docs/menard-spec.md"), "utf8");
const map = readFileSync(join(root, "docs/spec-conformance.md"), "utf8");
const decisions = readFileSync(join(root, "docs/decisions.md"), "utf8");

function between(md: string, start: string, end: string): string {
  const i = md.indexOf(start);
  const j = md.indexOf(end, i + start.length);
  expect(i).toBeGreaterThanOrEqual(0);
  expect(j).toBeGreaterThan(i);
  return md.slice(i, j);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function makeRecipe(makefile: string, target: string): string {
  const lines = makefile.split("\n");
  const start = lines.findIndex((line) =>
    new RegExp(`^${escapeRegExp(target)}:(?:\\s|$)`).test(line),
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

function hasTestTitle(text: string, title: string): boolean {
  const escaped = escapeRegExp(title);
  const quoted = new RegExp(`["'\`]${escaped}["'\`]`);
  const match = quoted.exec(text);
  if (!match) return false;
  const before = text.slice(Math.max(0, match.index - 400), match.index);
  const calls = [...before.matchAll(/\btest(?:\.[A-Za-z]+)?\s*\(/g)];
  if (calls.length === 0) return false;
  const last = calls[calls.length - 1]!;
  const tail = before.slice(last.index! + last[0].length);
  return !/[;{}]/.test(tail);
}

function checkProof(token: string): void {
  const split = token.indexOf("::");
  expect(split).toBeGreaterThan(0);
  const path = token.slice(0, split);
  const title = token.slice(split + 2);
  if (path === "Makefile") {
    expect(title).toMatch(/^[A-Za-z0-9_-]+$/);
    const makefile = readFileSync(join(root, "Makefile"), "utf8");
    expect(makeRecipe(makefile, title).length).toBeGreaterThan(0);
    return;
  }
  expect(path.startsWith("tests/")).toBe(true);
  const file = join(root, path);
  expect(existsSync(file)).toBe(true);
  expect(hasTestTitle(readFileSync(file, "utf8"), title)).toBe(true);
}

function numberedSections(markdown: string): string[] {
  const sections: string[] = [];
  for (const line of markdown.split("\n")) {
    const m = line.match(/^#{2,4}\s+(\d+(?:\.\d+)*)(?:\.([A-Z]))?(?:[.\s—-]|$)/);
    if (!m) continue;
    sections.push(m[2] ? `§${m[1]}.${m[2]}` : `§${m[1]}`);
  }
  return sections;
}

test("spec conformance map covers every normative spec section", () => {
  expect(map).toContain("| Spec section | Claim | Proof (file::test) | Command |");
  expect(spec).toContain("[spec-conformance.md](spec-conformance.md)");

  const rows = map
    .split("\n")
    .filter((line) => line.startsWith("| "))
    .slice(2);
  expect(rows.length).toBeGreaterThan(0);

  const covered = new Set<string>();
  for (const line of rows) {
    const cells = line.split("|");
    expect(cells.length).toBe(6);
    const section = cells[1]!.trim();
    const claim = cells[2]!.trim();
    const proof = cells[3]!.trim();
    const command = cells[4]!.trim();
    expect(section).toMatch(/^§\d+(?:\.\d+)*(?:\.[A-Z])?$/);
    expect(claim.length).toBeGreaterThan(0);
    expect(proof).toMatch(/^`(?:tests\/[^`]+|Makefile)::[^`]+`$/);
    const token = proof.slice(1, -1);
    checkProof(token);
    const path = token.slice(0, token.indexOf("::"));
    if (path === "Makefile") {
      const target = token.slice(token.indexOf("::") + 2);
      expect(command).toBe(`\`make ${target}\``);
    } else {
      expect(command).toBe(`\`cd host && bun test ../${path}\``);
      expect(existsSync(join(root, path))).toBe(true);
    }
    covered.add(section);
  }

  const required = numberedSections(spec);
  expect(required.length).toBeGreaterThan(40);
  for (const section of required) {
    expect(covered.has(section)).toBe(true);
  }
  for (const section of covered) {
    expect(required).toContain(section);
  }

  const specProofs = [
    ...spec.matchAll(/`((?:tests\/[^`]+|Makefile)::[^`]+)`/g),
  ].map((m) => m[1]!);
  expect(specProofs.length).toBeGreaterThanOrEqual(40);
  for (const token of specProofs) checkProof(token);
});

test("spec §1.2 and §8 claims are backed by existing tests", () => {
  const criteria = between(spec, "### 1.2 Success criteria", "### 1.3 Non-goals");
  const items = criteria
    .split("\n")
    .filter((line) => /^\d+\. /.test(line));
  expect(items.length).toBe(8);
  for (const item of items) {
    const tokens = [
      ...item.matchAll(/`((?:tests\/[^`]+|Makefile)::[^`]+)`/g),
    ].map((m) => m[1]!);
    expect(tokens.length).toBeGreaterThan(0);
    for (const token of tokens) checkProof(token);
  }

  const done = between(spec, "## 8. Definition of done", "## 9. The one-line version");
  const boxes: string[] = [];
  for (const line of done.split("\n")) {
    if (line.startsWith("- [x] ")) boxes.push(line);
    else if (boxes.length > 0 && line.startsWith("      ")) boxes[boxes.length - 1] += `\n${line}`;
  }
  expect(boxes.length).toBe(35);
  for (const box of boxes) {
    const tokens = [
      ...box.matchAll(/`((?:tests\/[^`]+|Makefile)::[^`]+)`/g),
    ].map((m) => m[1]!);
    if (box.includes("review rule, not automated")) {
      expect(tokens.length).toBe(0);
      continue;
    }
    expect(tokens.length).toBeGreaterThan(0);
    for (const token of tokens) checkProof(token);
  }
});

test("Makefile fixed-point gate compares bitcode, stages, and driver artifacts", () => {
  const makefile = readFileSync(join(root, "Makefile"), "utf8");
  expect(makefile).toMatch(/^bootstrap:\s*check-fixed-point\s*$/m);
  expect(makefile).toMatch(/^check-fixed-point:\s*VERSION\s*$/m);
  for (const line of [
    "cmp $(BUILD_DIR)/fp/bc0.bc $(BUILD_DIR)/fp/bc1.bc",
    "cmp $(BUILD_DIR)/fp/stage1 $(BUILD_DIR)/fp/stage2",
    "cp $(BUILD_DIR)/fp/stage1 mn",
    "./mn build examples/loop-sum.mnd -o $(BUILD_DIR)/fp/art",
    "$(BUILD_DIR)/fp/stage1 build examples/loop-sum.mnd -o $(BUILD_DIR)/fp/art",
    "cmp $(BUILD_DIR)/fp/art-mn $(BUILD_DIR)/fp/art",
  ]) {
    expect(makefile).toContain(line);
  }
});

test("bootstrap builds mn from source without a committed or downloaded compiler binary", () => {
  const makefile = readFileSync(join(root, "Makefile"), "utf8");
  expect(makefile).toMatch(/^bootstrap:\s*check-fixed-point\s*$/m);
  expect(makefile).toMatch(/^mn:\s*VERSION\s*$/m);
  expect(makefile).toContain(
    "bun run host/src/cli/menard.ts run src/mn.mnd -- emit src/mn.mnd",
  );
  expect(makefile).not.toMatch(/\b(?:curl|wget)\b/);
  expect(makefile).not.toMatch(/git\s+clone/);
  expect(makefile).toContain("cp $(BUILD_DIR)/fp/stage1 mn");
  expect(makefile).toContain("./mn build examples/loop-sum.mnd");

  const gitignore = readFileSync(join(root, ".gitignore"), "utf8");
  expect(gitignore).toMatch(/^build\/$/m);
  expect(gitignore).toMatch(/^\/mn$/m);

  const tracked = spawnSync("git", ["ls-files"], { cwd: root, encoding: "utf8" });
  expect(tracked.status).toBe(0);
  const trackedFiles = tracked.stdout.split("\n").filter(Boolean);
  expect(trackedFiles).not.toContain("mn");
  expect(trackedFiles.some((f) => f.startsWith("build/"))).toBe(false);
});

test("process seam executes argv only, with no shell, fork, signal control or chdir", () => {
  const proc = readFileSync(join(root, "stdlib/proc.mnd"), "utf8");
  const code = proc
    .split("\n")
    .map((line) => line.replace(/;.*$/, ""))
    .join("\n");
  const externs = [...code.matchAll(/^extern\s+(\w+)/gm)].map((m) => m[1]);
  expect(externs).toEqual([
    "mn_spawn",
    "mn_spawn_capture",
    "mn_spawn_capture_timeout",
  ]);
  expect(code).not.toMatch(/\b(shell|system|popen|fork|chdir|kill|signal)\b/);
  expect(code).toContain("| Exited(Int)");
  expect(code).toContain("| Signalled(Int)");
  expect(code).toContain("| TimedOut");

  const io = readFileSync(join(root, "runtime/src/io.c"), "utf8");
  expect(io).toContain("posix_spawn(&pid, argv[0]");
  expect(io).not.toMatch(/\bposix_spawnp\s*\(/);
  expect(io).not.toMatch(/\b(fork|chdir|alarm|setitimer)\s*\(/);
  expect(io).toContain("kill(pid, SIGKILL)");
  const signals = [...io.matchAll(/\bsignal\s*\([^)]*\)/g)].map((m) =>
    m[0].replace(/\s+/g, " "),
  );
  expect(signals).toEqual(["signal(SIGPIPE, SIG_IGN)"]);
});

test("every negative fixture diagnostic carries a source span", () => {
  const dir = join(root, "tests/negative");
  const files = readdirSync(dir)
    .filter((name) => name.endsWith(".mnd"))
    .sort();
  expect(files.length).toBeGreaterThan(0);
  for (const name of files) {
    const path = join(dir, name);
    const source = readFileSync(path, "utf8");
    const diags = diagnose(source, {
      path,
      host: createLiveHost({ realFs: true, argv: [] }),
    });
    expect(diags.length).toBeGreaterThan(0);
    const doc = diagnosticsToJson(diags, source, path);
    for (const d of doc.diagnostics) {
      expect(Number.isInteger(d.span.start)).toBe(true);
      expect(d.span.start).toBeGreaterThanOrEqual(0);
      expect(d.span.end).toBeGreaterThanOrEqual(d.span.start);
      expect(d.span.line).toBeGreaterThanOrEqual(1);
      expect(d.span.column).toBeGreaterThanOrEqual(1);
    }
  }
});

test("declared type parameters reject an untyped parameter and an unbound type name", () => {
  const untypedPath = join(root, "tests/negative/bad-untyped-param.mnd");
  const untyped = diagnose(readFileSync(untypedPath, "utf8"), { path: untypedPath });
  expect(untyped).toHaveLength(1);
  expect(untyped[0]!.code).toBe("E_PARSE");
  expect(untyped[0]!.message).toBe("expected a type");
  expect(untyped[0]!.span.end).toBeGreaterThan(untyped[0]!.span.start);

  const unboundPath = join(root, "tests/negative/bad-type-unbound.mnd");
  const unbound = diagnose(readFileSync(unboundPath, "utf8"), { path: unboundPath });
  expect(unbound.map((d) => d.code)).toContain("E_TYPE_UNBOUND");
  expect(unbound.every((d) => d.span.end >= d.span.start)).toBe(true);
});

test("StringBuffer backing stores are heap-checked and literal appends leave the literal unchanged", () => {
  const strC = readFileSync(join(root, "runtime/src/str.c"), "utf8");
  expect(strC).toContain("static void sb_expect_heap");
  expect(strC).toContain('mn_panic("mn_sb: backing store is not on the heap")');

  const fixture = "tests/corpus/buffer-literal.mnd";
  const path = join(root, fixture);
  const stdout: Uint8Array[] = [];
  const host = createLiveHost({
    realFs: true,
    argv: [],
    stdout: { write: (b: Uint8Array) => stdout.push(b) },
    stderr: { write: () => {} },
  });
  const r = run(readFileSync(path), { path, host });
  expect(r.ok).toBe(true);
  if (r.ok) expect(r.exitCode ?? 0).toBe(0);
  const out = stdout.map((b) => new TextDecoder().decode(b)).join("");
  expect(out).toBe("hello\nhello!\n");
});

test("spec has no temporal or history language and decisions remain in decisions.md", () => {
  const banned = [
    "currently",
    "recent addition",
    "was previously",
    "not in this version",
    "now or in future",
    "there will not be one",
    "All of them have passed",
    "was built in steps",
    "Blocks phase",
    "phases 2–3",
    "phase 2's inner loop",
    "from day one",
    "How it was built",
  ];
  for (const phrase of banned) {
    expect(spec).not.toContain(phrase);
  }
  expect(spec).not.toMatch(/^## \d{4}-\d{2}-\d{2}/m);

  expect(decisions).toContain("This file is the history");
  expect(decisions).toContain("## Current rules");
  expect(decisions).toContain("## Topic index");
  expect(decisions).toMatch(/^## \d{4}-\d{2}-\d{2} — /m);
});

test("spec §1.4 specified-not-implemented names stay absent from stdlib", () => {
  const dir = join(root, "stdlib");
  const source = readdirSync(dir)
    .filter((name) => name.endsWith(".mnd"))
    .map((name) => readFileSync(join(dir, name), "utf8"))
    .join("\n");
  for (const name of [
    "arr-new",
    "arr-length",
    "arr-nth",
    "map-entries",
    "find-on-path",
  ]) {
    expect(source).not.toContain(name);
  }
});
