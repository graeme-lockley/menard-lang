import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { section } from "./harness.ts";

const root = join(import.meta.dir, "..", "..");

const flat = (s: string) => s.replace(/\s+/g, " ");

test("spec non-goals reflect accepted capabilities and permanent refusals", () => {
  const spec = readFileSync(join(root, "docs/menard-spec.md"), "utf8");
  const nonGoals = flat(section(spec, "### 1.3 Non-goals"));

  for (const accepted of [
    "Cooperative concurrency",
    "std/actor",
    "std/supervisor",
    "Network and TLS",
    "OpenSSL",
    "-lssl -lcrypto",
    "`defer`",
    "explicit-parameter functions",
    "project.mnd",
    "deps.mnd",
    "not a package registry",
    "mn eval",
    "/ffi/",
    "SQLite",
  ]) {
    expect(nonGoals).toContain(accepted);
  }

  for (const refused of [
    "Macros",
    "OS threads and multicore",
    "package manager or package registry",
    "Hindley–Milner inference",
    "implicit let-generalization",
    "Higher-kinded type parameters",
    "type classes",
    "effect systems",
    "Exceptions",
    "`null`",
    "general mutable arrays",
    "second compiler",
    "Shell-string command execution",
    "`fork`",
    "child timeouts",
    "general FFI",
  ]) {
    expect(nonGoals).toContain(refused);
  }

  expect(nonGoals).toContain(
    "seam modules `sys`, `io`, `fs`, `proc`, `time`, `sched`, and `net`",
  );
  expect(nonGoals).toContain(
    "There is no general-purpose FFI outside those two boundaries.",
  );

  for (const stale of [
    "FFI beyond libc",
    "concurrency/threads",
    "a package manager",
    "inferred** generics",
  ]) {
    expect(nonGoals).not.toContain(stale);
  }
});
