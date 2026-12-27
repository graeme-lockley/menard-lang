import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const fsSource = read("stdlib/fs.mnd");
const stdlib = read("docs/stdlib.md");
const guide = read("docs/guide.md");
const spec = read("docs/menard-spec.md");
const runtimeAbi = read("docs/runtime-abi.md");

function section(md: string, startHeading: string): string {
  const start = md.indexOf(startHeading);
  expect(start).toBeGreaterThanOrEqual(0);
  const level = startHeading.match(/^#+/)![0].length;
  const rest = md.slice(start + startHeading.length);
  const next = rest.search(new RegExp(`\\n#{1,${level}} `));
  return md.slice(start, next >= 0 ? start + startHeading.length + next : md.length);
}

const listDirRow =
  stdlib.split("\n").find((line) => line.startsWith("| `list-dir(path)` |")) ?? "";
const specRow =
  spec.split("\n").find((line) => line.startsWith("list-dir(path: Str)")) ?? "";
const abiRow =
  runtimeAbi.split("\n").find((line) => line.startsWith("| `mn_list_dir` |")) ?? "";

describe("LIB-09 documentation sync", () => {
  test("stdlib Fs row names Result and byte order", () => {
    expect(fsSource).toContain(
      "pub let list-dir(path: Str) -> Result (List Str) IoError =",
    );
    expect(fsSource).toContain("The names in path in byte order");
    expect(fsSource).toContain("excluding `.` and `..`");

    const fsSection = section(stdlib, "## Fs");
    expect(fsSection).toContain("`list-dir(path)`");
    expect(fsSection).not.toContain("one string of lines");
    expect(listDirRow).not.toBe("");
    expect(listDirRow).toContain("sorted");
    expect(listDirRow).toContain("byte order");
    expect(listDirRow).toContain("Result (List Str) IoError");
    expect(listDirRow).toContain("no trailing separator");

    expect(specRow).toContain("Result (List Str) IoError");
    expect(specRow).toContain("canonical order (§2.11.O)");
    expect(abiRow).toContain("Result Str IoError");
    expect(abiRow).toContain("newline-separated");
  });

  test("guide section uses list-dir with a Result match", () => {
    const world = section(guide, "## Programs that touch the world");
    expect(world).toContain('match (list-dir("examples/fixtures"))');
    expect(world).toContain("| Ok(names) ->");
    expect(world).toContain("| Err(_) ->");
    expect(world).toContain("Result (List Str) IoError");
    expect(world).toContain("sorted");
    expect(world).toContain("byte order");
    expect(world).toContain("excluding `.` and `..`");
    expect(listDirRow).toContain("sorted");
  });
});
