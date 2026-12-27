import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHost, createLiveHost, createVirtualFs, type Host } from "../../host/src/host/index.ts";
import { run } from "../../host/src/interp/pipeline.ts";
import type { Value } from "../../host/src/interp/value.ts";
import {
  opensslCflags,
  opensslLibs,
  runtimeInclude,
  runtimeLibSrcs,
  runtimeThirdPartyInclude,
} from "../helpers/runtime-link.ts";

const ROOT = join(import.meta.dir, "..", "..");
const decoder = new TextDecoder();
const clang = Bun.which("clang");
const RUNTIME_LIB_SRCS = runtimeLibSrcs(ROOT);
const RUNTIME_INCLUDE = runtimeInclude(ROOT);
const RUNTIME_THIRD_PARTY = runtimeThirdPartyInclude(ROOT);

type ListDirResult =
  | { ok: true; names: string[] }
  | { ok: false; error: string };

function decodeList(v: Value | undefined): string[] {
  if (!v) throw new Error("list-dir: missing List payload");
  if (v.tag === "list") {
    return v.elems.map((e) => {
      if (e.tag !== "str") throw new Error("list-dir: List element is not Str");
      return decoder.decode(e.bytes);
    });
  }
  const out: string[] = [];
  let cur: Value = v;
  while (cur.tag === "variant" && cur.ctor === "Cons") {
    const head: Value | undefined = cur.payloads[0];
    const tail: Value | undefined = cur.payloads[1];
    if (!head || head.tag !== "str" || !tail) {
      throw new Error("list-dir: malformed Cons");
    }
    out.push(decoder.decode(head.bytes));
    cur = tail;
  }
  if (!(cur.tag === "variant" && cur.ctor === "Nil")) {
    throw new Error("list-dir: payload is not a List");
  }
  return out;
}

function runListDir(host: Host, path: string): ListDirResult {
  const source = `import std/fs\nlist-dir(${JSON.stringify(path)})`;
  const r = run(source, { path: "/main.mnd", host });
  if (!r.ok) {
    throw new Error(`list-dir program failed: ${JSON.stringify(r)}`);
  }
  if (r.value.tag !== "variant") {
    throw new Error("list-dir did not return a Result");
  }
  if (r.value.ctor === "Ok") {
    return { ok: true, names: decodeList(r.value.payloads[0]) };
  }
  if (r.value.ctor === "Err") {
    const err = r.value.payloads[0];
    if (!err || err.tag !== "variant") {
      throw new Error("list-dir: Err payload is not IoError");
    }
    return { ok: false, error: err.ctor };
  }
  throw new Error(`list-dir returned unexpected constructor ${r.value.ctor}`);
}

function liveHost(): Host {
  return createLiveHost({
    realFs: true,
    stdout: { write: () => {} },
    stderr: { write: () => {} },
  });
}

const NATIVE_PROBE = `import std/fs
import std/sys

let print-names(names: List Str) -> Unit =
  match (names)
    | [] -> ()
    | name :: rest ->
      {
        println(name)
        print-names(rest)
      }

let main() -> Int =
  match (list-dir(arg(0)))
    | Ok(names) ->
      {
        print-names(names)
        0
      }
    | Err(e) ->
      {
        println("Err(", show(e), ")")
        0
      }
`;

type NativeFixture = { bin: string; dir: string };
let nativeFixture: NativeFixture | null = null;

function emitEntry(entryAbs: string, outPath: string): { exitCode: number; stderr: string } {
  const entryPath = join(ROOT, "src/mn.mnd");
  const source = readFileSync(entryPath);
  const stderrChunks: Uint8Array[] = [];
  const host = createLiveHost({
    realFs: true,
    argv: ["emit", entryAbs, outPath],
    stdout: { write: () => {} },
    stderr: { write: (b: Uint8Array) => stderrChunks.push(b) },
  });
  const r = run(source, { path: entryPath, host });
  const stderr = stderrChunks.map((b) => decoder.decode(b)).join("");
  if (r.ok) return { exitCode: r.exitCode ?? 0, stderr };
  if (r.kind === "diagnostics") {
    return { exitCode: 2, stderr: stderr + JSON.stringify(r.diagnostics) };
  }
  return { exitCode: 2, stderr: stderr + "[panic] " + r.message };
}

function getNativeFixture(): NativeFixture {
  if (nativeFixture !== null) return nativeFixture;
  const dir = mkdtempSync(join(tmpdir(), "menard-list-dir-native-"));
  const entry = join(dir, "probe.mnd");
  const bc = join(dir, "probe.bc");
  const bin = join(dir, "probe");
  writeFileSync(entry, NATIVE_PROBE);
  const emitted = emitEntry(entry, bc);
  expect(emitted.stderr).toBe("");
  expect(emitted.exitCode).toBe(0);
  const link = spawnSync(
    clang!,
    [
      bc,
      ...RUNTIME_LIB_SRCS,
      "-I",
      RUNTIME_INCLUDE,
      "-I",
      RUNTIME_THIRD_PARTY,
      ...opensslCflags(),
      "-lm",
      ...opensslLibs(),
      "-o",
      bin,
    ],
    { encoding: "utf-8" },
  );
  expect(link.status).toBe(0);
  nativeFixture = { bin, dir };
  return nativeFixture;
}

afterAll(() => {
  if (nativeFixture !== null) {
    rmSync(nativeFixture.dir, { recursive: true, force: true });
  }
});

describe("list-dir", () => {
  test("list-dir returns names only in byte order", () => {
    const dir = mkdtempSync(join(tmpdir(), "menard-list-dir-real-"));
    try {
      writeFileSync(join(dir, "b"), "");
      writeFileSync(join(dir, "a"), "");
      writeFileSync(join(dir, "C"), "");
      writeFileSync(join(dir, "é"), "");
      expect(runListDir(liveHost(), dir)).toEqual({
        ok: true,
        names: ["C", "a", "b", "é"],
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("virtual fs asserts C, a, b, é in byte order", () => {
    const fs = createVirtualFs({
      "/dir/b": "",
      "/dir/a": "",
      "/dir/C": "",
      "/dir/é": "",
    });
    const got = runListDir(createHost({ fs }), "/dir");
    expect(got).toEqual({ ok: true, names: ["C", "a", "b", "é"] });
    if (got.ok) {
      expect(got.names).not.toContain(".");
      expect(got.names).not.toContain("..");
      expect(got.names).toHaveLength(4);
    }
  });

  test("distinguishes missing, file, empty, and unreadable directories", () => {
    const fs = createVirtualFs({
      "/dir/b": "",
      "/dir/a": "",
      "/dir/C": "",
      "/dir/é": "",
      "/file": "x",
    });
    const virtualHost = createHost({ fs });
    virtualHost.ensureDir("/empty");
    expect(runListDir(virtualHost, "/missing")).toEqual({
      ok: false,
      error: "NotFound",
    });
    expect(runListDir(virtualHost, "/file")).toEqual({
      ok: false,
      error: "NotADirectory",
    });
    expect(runListDir(virtualHost, "/empty")).toEqual({
      ok: true,
      names: [],
    });

    const dir = mkdtempSync(join(tmpdir(), "menard-list-dir-shapes-"));
    try {
      const empty = join(dir, "empty");
      mkdirSync(empty);
      const file = join(dir, "file");
      writeFileSync(file, "x");
      expect(runListDir(liveHost(), join(dir, "missing"))).toEqual({
        ok: false,
        error: "NotFound",
      });
      expect(runListDir(liveHost(), file)).toEqual({
        ok: false,
        error: "NotADirectory",
      });
      expect(runListDir(liveHost(), empty)).toEqual({ ok: true, names: [] });

      const injected = liveHost();
      injected.listDir = () => ({ ok: false, error: { tag: "Permission" } });
      expect(runListDir(injected, dir)).toEqual({
        ok: false,
        error: "Permission",
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }

    if (clang !== null) {
      const fixture = mkdtempSync(join(tmpdir(), "menard-list-dir-chmod-"));
      const closed = join(fixture, "closed");
      try {
        writeFileSync(join(fixture, "b"), "");
        writeFileSync(join(fixture, "a"), "");
        writeFileSync(join(fixture, "C"), "");
        writeFileSync(join(fixture, "é"), "");
        const native = getNativeFixture();
        const listed = spawnSync(native.bin, [fixture], { encoding: "utf-8" });
        expect(listed.status).toBe(0);
        expect(listed.stdout).toBe("C\na\nb\né\n");

        mkdirSync(closed);
        chmodSync(closed, 0o000);
        const denied = spawnSync(native.bin, [closed], { encoding: "utf-8" });
        expect(denied.status).toBe(0);
        expect(denied.stdout).toBe("Err(Permission)\n");
      } finally {
        try {
          chmodSync(closed, 0o755);
        } catch {
          /* not created */
        }
        rmSync(fixture, { recursive: true, force: true });
      }
    }
  }, 30000);
});
