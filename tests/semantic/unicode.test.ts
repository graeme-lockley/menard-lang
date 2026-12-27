import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "../../host/src/interp/index.ts";
import { createLiveHost } from "../../host/src/host/index.ts";

const fixture = join(import.meta.dir, "unicode.mnd");

const expectedStdout = `empty chars: Ok([])
empty count: Ok(0)
empty repl: []
ascii chars: Ok(['A', 'B', 'C'])
ascii count: Ok(3)
ascii repl: ['A', 'B', 'C']
utf8 chars: Ok(['A', '\\u{E9}', '\\u{20AC}', '\\u{1F600}'])
utf8 count: Ok(4)
utf8 bytes: 10
utf8 repl: ['A', '\\u{E9}', '\\u{20AC}', '\\u{1F600}']
combining chars: Ok(['e', '\\u{301}'])
combining count: Ok(2)
combining bytes: 3
combining repl: ['e', '\\u{301}']
bom chars: Ok(['\\u{FEFF}'])
bom count: Ok(1)
bom repl: ['\\u{FEFF}']
nul chars: Ok(['\\u{0}'])
nul count: Ok(1)
nul repl: ['\\u{0}']
lone continuation: invalid@0
lone continuation repl: [65533]
overlong c0: invalid@0
overlong c0 repl: [65533, 65533]
overlong e0: invalid@0
overlong e0 repl: [65533, 65533, 65533]
overlong f0: invalid@0
overlong f0 repl: [65533, 65533, 65533, 65533]
invalid second c2 41: invalid@0
invalid second c2 41 repl: [65533, 65]
invalid third e2 82 41: invalid@0
invalid third e2 82 41 repl: [65533, 65]
invalid fourth f0 90 80 41: invalid@0
invalid fourth f0 90 80 41 repl: [65533, 65]
truncated e0: truncated@0
truncated e0 repl: [65533]
truncated e2 82: truncated@0
truncated e2 82 repl: [65533]
truncated f0 90 80: truncated@0
truncated f0 90 80 repl: [65533]
present invalid beats truncation e0 80: invalid@0
present invalid beats truncation e0 80 repl: [65533, 65533]
surrogate ed a0 80: invalid@0
surrogate ed a0 80 repl: [65533, 65533, 65533]
out of range f4 90 80 80: invalid@0
out of range f4 90 80 80 repl: [65533, 65533, 65533, 65533]
offset after ascii invalid: invalid@1
offset after ascii invalid repl: [65, 65533, 65]
offset after ascii truncated: truncated@1
offset after ascii truncated repl: [65, 65533]
max count: Ok(1)
max chars: Ok(['\\u{10FFFF}'])
max repl: [1114111]
min count: Ok(1)
min chars: Ok(['\\u{80}'])
min repl: [128]
char -1: None
char 0: Some:0
char 65: Some:65
char d7ff: Some:55295
char d800: None
char dfff: None
char e000: Some:57344
char 10ffff: Some:1114111
char 110000: None
to-code e9: 233
to-code 1f600: 128512
encoder empty: []
encoder ascii: [65, 66, 67]
encoder nul: [0]
encoder boundaries: [127, 194, 128, 223, 191, 224, 160, 128, 239, 191, 191, 240, 144, 128, 128, 244, 143, 191, 191]
encoder emoji: [240, 159, 152, 128]
encoder bom: [239, 187, 191]
encoder combining: [101, 204, 129]
encoder mixed bytes: [101, 204, 129, 0, 240, 159, 152, 128]
encoder mixed chars: Ok(['e', '\\u{301}', '\\u{0}', '\\u{1F600}'])
encoder roundtrip: true
encoder singletons match: true
`;

function runFixture() {
  const source = new Uint8Array(readFileSync(fixture));
  const out: Uint8Array[] = [];
  const err: Uint8Array[] = [];
  const host = createLiveHost({
    realFs: true,
    argv: [],
    stdout: { write: (b: Uint8Array) => out.push(b) },
    stderr: { write: (b: Uint8Array) => err.push(b) },
  });
  const r = run(source, { path: fixture, host });
  const stdout = out.map((b) => new TextDecoder().decode(b)).join("");
  const stderr = err.map((b) => new TextDecoder().decode(b)).join("");
  return { r, stdout, stderr };
}

describe("LIB-03 std/string Unicode semantic fixture", () => {
  test("covers UTF-8 decode, replacement, scalar count, encoding, and Char code points", () => {
    const { r, stdout, stderr } = runFixture();
    expect(stderr).toBe("");
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(0n);
    expect(stdout).toBe(expectedStdout);
  });
});
