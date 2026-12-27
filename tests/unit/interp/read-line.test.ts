import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "../../../host/src/interp/pipeline.ts";
import { createHost, createVirtualFs } from "../../../host/src/host/index.ts";

const ROOT = join(import.meta.dir, "../../..");
const IO = `pub type IoError =
  | NotFound
  | TooLarge
  | Other(Int)

extern mn_read_line(fd: Int) -> Result Str IoError

pub let read-line(fd: Int) -> Result Str IoError =
  mn_read_line(fd)
`;

function evalSource(src: string, stdin?: Uint8Array | string) {
  const host = createHost({
    fs: createVirtualFs({
      "/stdlib/io.mnd": IO,
      "/main.mnd": `import "./stdlib/io.mnd"\n${src}\n`,
    }),
    stdin,
  });
  const file = host.readFile("/main.mnd");
  if (!file.ok) throw new Error("missing main");
  return run(file.bytes, { path: "/main.mnd", host });
}

function show(result: ReturnType<typeof evalSource>): string {
  if (!result.ok) throw new Error(`run failed: ${JSON.stringify(result)}`);
  return JSON.stringify(result.value, (_k, v) => (typeof v === "bigint" ? String(v) : v));
}

describe("mn_read_line", () => {
  test("virtual host returns lines with newlines and empty at EOF", () => {
    const r = evalSource(
      `let a = read-line(0)
let b = read-line(0)
let c = read-line(0)
(a, b, c)`,
      "hello\nworld",
    );
    const text = show(r);
    const bytes = [...text.matchAll(/"bytes":\{([^}]*)\}/g)].map((m) => {
      const entries = [...m[1]!.matchAll(/"(\d+)":(\d+)/g)].map((e) => [Number(e[1]), Number(e[2])] as const);
      entries.sort((a, b) => a[0] - b[0]);
      return new TextDecoder().decode(new Uint8Array(entries.map((e) => e[1])));
    });
    expect(bytes).toEqual(["hello\n", "world", ""]);
  });

  test("caps an over-long line with TooLarge", () => {
    const r = evalSource(`read-line(0)`, "x".repeat(1024 * 1024 + 1));
    expect(show(r)).toContain('"TooLarge"');
  });

  test("error mapping for a bad descriptor", () => {
    const r = evalSource(`read-line(-1)`, "");
    expect(show(r)).toContain('"ctor":"Err"');
    expect(show(r)).toContain('"ctor":"Unsupported"');
  });

  test("emit name table and docs pin the seam", () => {
    const lower = readFileSync(join(ROOT, "src/emit/lower.mnd"), "utf8");
    expect(lower).toContain('"mn_read_line"');
    expect(lower).toContain('"read-line"');
    const abi = readFileSync(join(ROOT, "docs/runtime-abi.md"), "utf8");
    expect(abi).toContain("mn_read_line");
    expect(abi).toContain("TooLarge");
    const stdlib = readFileSync(join(ROOT, "docs/stdlib.md"), "utf8");
    expect(stdlib).toContain("read-line");
  });
});
