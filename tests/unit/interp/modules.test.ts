import { describe, expect, test } from "bun:test";
import { diagnose, run } from "../../../host/src/interp/pipeline.ts";
import { createHost, createVirtualFs } from "../../../host/src/host/index.ts";

function hostWith(files: Record<string, string>) {
  return createHost({ fs: createVirtualFs(files) });
}

describe("modules", () => {
  test("import brings in pub defn", () => {
    const host = hostWith({
      "/math.mnd": `pub let add(x: Int, y: Int) -> Int =\n  x + y\nlet hidden(x: Int) -> Int =\n  x\n`,
      "/main.mnd": `import "./math.mnd"\nadd(2, 3)\n`,
    });
    const src = host.readFile("/main.mnd");
    expect(src.ok).toBe(true);
    if (!src.ok) return;
    const r = run(src.bytes, { path: "/main.mnd", host });
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(5n);
  });

  test("private defn is not visible to importer", () => {
    const host = hostWith({
      "/math.mnd": `let hidden(x: Int) -> Int =\n  x\n`,
      "/main.mnd": `import "./math.mnd"\nhidden(1)\n`,
    });
    const src = host.readFile("/main.mnd");
    if (!src.ok) return;
    const diags = diagnose(src.bytes, { path: "/main.mnd", host });
    expect(diags.some((d) => d.code === "E_TYPE_UNBOUND")).toBe(true);
  });

  test("import cycle is diagnosed", () => {
    const host = hostWith({
      "/a.mnd": `import "./b.mnd"\n`,
      "/b.mnd": `import "./a.mnd"\n`,
    });
    const src = host.readFile("/a.mnd");
    if (!src.ok) return;
    const diags = diagnose(src.bytes, { path: "/a.mnd", host });
    expect(diags.some((d) => d.code === "E_IMPORT_CYCLE")).toBe(true);
    expect(diags.find((d) => d.code === "E_IMPORT_CYCLE")!.message).toMatch(
      /a\.mnd.*b\.mnd|b\.mnd.*a\.mnd/,
    );
  });

  test("missing import is diagnosed", () => {
    const host = hostWith({
      "/main.mnd": `import "./nope.mnd"\n`,
    });
    const src = host.readFile("/main.mnd");
    if (!src.ok) return;
    const diags = diagnose(src.bytes, { path: "/main.mnd", host });
    expect(diags.some((d) => d.code === "E_IMPORT_MISSING")).toBe(true);
  });

  test("extern outside seam and /ffi/ modules is an error", () => {
    const host = hostWith({
      "/user.mnd": `extern mn_foo(x: Int) -> Int\n`,
    });
    const src = host.readFile("/user.mnd");
    if (!src.ok) return;
    const diags = diagnose(src.bytes, { path: "/user.mnd", host });
    expect(diags.some((d) => d.code === "E_EXTERN_SEAM")).toBe(true);
  });

  test("extern is allowed in /ffi/ module with non-mn_* symbol", () => {
    const host = hostWith({
      "/examples/ffi/bridge.mnd": `extern rem_ping() -> Int\n\npub let ping() -> Int =\n  rem_ping()\n`,
      "/main.mnd": `import "./examples/ffi/bridge.mnd"\n0\n`,
    });
    const src = host.readFile("/main.mnd");
    if (!src.ok) return;
    const diags = diagnose(src.bytes, { path: "/main.mnd", host });
    expect(diags.some((d) => d.code === "E_EXTERN_SEAM")).toBe(false);
    expect(diags.some((d) => d.code === "E_EXTERN_FFI_PREFIX")).toBe(false);
  });

  test("FFI module must not declare mn_*", () => {
    const host = hostWith({
      "/examples/ffi/bad.mnd": `extern mn_exists(path: Str) -> Bool\n`,
    });
    const src = host.readFile("/examples/ffi/bad.mnd");
    if (!src.ok) return;
    const diags = diagnose(src.bytes, { path: "/examples/ffi/bad.mnd", host });
    expect(diags.some((d) => d.code === "E_EXTERN_FFI_PREFIX")).toBe(true);
  });

  test("extern is allowed in seam module path", () => {
    const host = hostWith({
      "/stdlib/io.mnd": `pub type IoError =\n  | NotFound\n\nextern mn_write(fd: Int, s: Str) -> Result Unit IoError\n\npub let write(fd: Int, s: Str) -> Result Unit IoError =\n  mn_write(fd, s)\n`,
      "/main.mnd": `import "./stdlib/io.mnd"\nwrite(1, "ok")\n`,
    });
    const src = host.readFile("/main.mnd");
    if (!src.ok) return;
    const diags = diagnose(src.bytes, { path: "/main.mnd", host });
    expect(diags).toEqual([]);
    const r = run(src.bytes, { path: "/main.mnd", host });
    expect(r.ok).toBe(true);
    const out = host.stdout.map((b) => new TextDecoder().decode(b)).join("");
    expect(out).toBe("ok");
  });

  test("pub signature must not mention a private nominal type", () => {
    const host = hostWith({
      "/t.mnd": `type Hidden =
  | H(Int)

pub let make(n: Int) -> Hidden =
  H(n)
`,
    });
    const src = host.readFile("/t.mnd");
    if (!src.ok) return;
    const diags = diagnose(src.bytes, { path: "/t.mnd", host });
    expect(diags.some((d) => d.code === "E_PUB_PRIVATE_TYPE")).toBe(true);
  });

  test("std/basics is in scope without an import", () => {
    const host = hostWith({
      "/main.mnd": "not(true)\n",
    });
    const src = host.readFile("/main.mnd");
    if (!src.ok) return;
    const r = run(src.bytes, { path: "/main.mnd", host });
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "bool") expect(r.value.value).toBe(false);
  });

  test("only the entry module's main runs", () => {
    const host = hostWith({
      "/fred.mnd": `println("Hello from Fred!")\nlet main() -> Int = {\n  println("Main: Fred")\n  0\n}\n`,
      "/hello.mnd": `import "./fred.mnd"\nprintln("Hello, world!")\nlet main() -> Int = {\n  println("Main: Hello")\n  0\n}\n`,
    });
    const hello = host.readFile("/hello.mnd");
    if (!hello.ok) return;
    const ran = run(hello.bytes, { path: "/hello.mnd", host });
    expect(ran.ok).toBe(true);
    const out = host.stdout.map((b) => new TextDecoder().decode(b)).join("");
    expect(out).toBe("Hello from Fred!\nHello, world!\nMain: Hello\n");

    const fredHost = hostWith({
      "/fred.mnd": `println("Hello from Fred!")\nlet main() -> Int = {\n  println("Main: Fred")\n  0\n}\n`,
    });
    const fred = fredHost.readFile("/fred.mnd");
    if (!fred.ok) return;
    const fredRan = run(fred.bytes, { path: "/fred.mnd", host: fredHost });
    expect(fredRan.ok).toBe(true);
    const fredOut = fredHost.stdout.map((b) => new TextDecoder().decode(b)).join("");
    expect(fredOut).toBe("Hello from Fred!\nMain: Fred\n");
  });

  test("a pub signature may name an imported public type", () => {
    const host = hostWith({
      "/color.mnd": `pub type Color =\n  | Red\n`,
      "/main.mnd": `import "./color.mnd"\npub let paint(c: Color) -> Int =\n  match (c)\n    | Red -> 1\npaint(Red)\n`,
    });
    const src = host.readFile("/main.mnd");
    if (!src.ok) return;
    const diags = diagnose(src.bytes, { path: "/main.mnd", host });
    expect(diags).toEqual([]);
  });

  test("pub import re-exports one type and its constructors", () => {
    const host = hostWith({
      "/color.mnd": `pub type Color =\n  | Red\n  | Blue\npub let hidden() -> Int =\n  1\n`,
      "/wrap.mnd": `pub import "./color.mnd" (Color)\n`,
      "/main.mnd": `import "./wrap.mnd"\nlet f(c: Color) -> Int =\n  match (c)\n    | Red -> 1\n    | Blue -> 2\nf(Red)\n`,
    });
    const src = host.readFile("/main.mnd");
    if (!src.ok) return;
    const r = run(src.bytes, { path: "/main.mnd", host });
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(1n);
  });

  test("pub import of a whole module re-exports its names", () => {
    const host = hostWith({
      "/math.mnd": `pub let add(x: Int, y: Int) -> Int =\n  x + y\n`,
      "/wrap.mnd": `pub import "./math.mnd"\n`,
      "/main.mnd": `import "./wrap.mnd"\nadd(2, 3)\n`,
    });
    const src = host.readFile("/main.mnd");
    if (!src.ok) return;
    const r = run(src.bytes, { path: "/main.mnd", host });
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(5n);
  });

  test("pub import of a missing name is an error", () => {
    const host = hostWith({
      "/color.mnd": `pub type Color =\n  | Red\n`,
      "/wrap.mnd": `pub import "./color.mnd" (Missing)\n`,
      "/main.mnd": `import "./wrap.mnd"\n1\n`,
    });
    const src = host.readFile("/main.mnd");
    if (!src.ok) return;
    const diags = diagnose(src.bytes, { path: "/main.mnd", host });
    expect(diags.some((d) => d.code === "E_IMPORT")).toBe(true);
  });

  test("runtime is allowed in stdlib/float and mirrors native float ops", () => {
    const host = hostWith({
      "/stdlib/float.mnd": `pub runtime parse-decimal(s: Str) -> Float
pub runtime is-nan(f: Float) -> Bool
pub runtime sqrt(f: Float) -> Float
pub runtime round(f: Float) -> Float
pub runtime to-int-trunc(f: Float) -> Int
`,
      "/main.mnd": `import "./stdlib/float.mnd" as Float
Float.sqrt(9.0) == 3.0 && Float.round(-2.5) == -3.0 && Float.is-nan(Float.parse-decimal("nan")) && Float.to-int-trunc(Float.parse-decimal("-3.9")) == -3
`,
    });
    const src = host.readFile("/main.mnd");
    expect(src.ok).toBe(true);
    if (!src.ok) return;
    const diags = diagnose(src.bytes, { path: "/main.mnd", host });
    expect(diags).toEqual([]);
    const r = run(src.bytes, { path: "/main.mnd", host });
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "bool") expect(r.value.value).toBe(true);
  });

  test("runtime is allowed in stdlib/char and mirrors native code point ops", () => {
    const host = hostWith({
      "/stdlib/char.mnd": `pub runtime to-code(c: Char) -> Int
pub runtime from-code(n: Int) -> Maybe Char
`,
      "/main.mnd": `import "./stdlib/char.mnd" as Char
Char.to-code('\\u{E9}') == 233 && Char.to-code('\\u{1F600}') == 128512 && Char.from-code(65) == Some('A') && Char.from-code(-1) == None && Char.from-code(55296) == None && Char.from-code(1114112) == None
`,
    });
    const src = host.readFile("/main.mnd");
    expect(src.ok).toBe(true);
    if (!src.ok) return;
    const diags = diagnose(src.bytes, { path: "/main.mnd", host });
    expect(diags).toEqual([]);
    const r = run(src.bytes, { path: "/main.mnd", host });
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "bool") expect(r.value.value).toBe(true);
  });

  test("runtime outside an allowed module names float in the diagnostic", () => {
    const host = hostWith({
      "/user.mnd": `runtime foo() -> Int
`,
    });
    const src = host.readFile("/user.mnd");
    if (!src.ok) return;
    const diags = diagnose(src.bytes, { path: "/user.mnd", host });
    const d = diags.find((x) => x.code === "E_RUNTIME_MODULE");
    expect(d).toBeDefined();
    expect(d!.message).toBe(
      "runtime is confined to stdlib string, char, map, string-buffer, and float",
    );
  });
 });
