import { expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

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

function checkProof(token: string): void {
  const split = token.indexOf("::");
  expect(split).toBeGreaterThan(0);
  const path = token.slice(0, split);
  const title = token.slice(split + 2);
  const file = join(root, path);
  expect(existsSync(file)).toBe(true);
  expect(readFileSync(file, "utf8")).toContain(title);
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
    expect(proof).toMatch(/^`tests\/[^`]+::[^`]+`$/);
    const token = proof.slice(1, -1);
    checkProof(token);
    const path = token.slice(0, token.indexOf("::"));
    expect(command).toBe(`\`cd host && bun test ../${path}\``);
    expect(existsSync(join(root, path))).toBe(true);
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

  const specProofs = [...spec.matchAll(/`(tests\/[^`]+::[^`]+)`/g)].map((m) => m[1]!);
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
    const tokens = [...item.matchAll(/`(tests\/[^`]+::[^`]+)`/g)].map((m) => m[1]!);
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
    const tokens = [...box.matchAll(/`(tests\/[^`]+::[^`]+)`/g)].map((m) => m[1]!);
    if (box.includes("review rule, not automated")) {
      expect(tokens.length).toBe(0);
      continue;
    }
    expect(tokens.length).toBeGreaterThan(0);
    for (const token of tokens) checkProof(token);
  }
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
    "str-chars",
    "map-entries",
    "find-on-path",
  ]) {
    expect(source).not.toContain(name);
  }
});
