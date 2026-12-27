import { describe, expect, test } from "bun:test";
import { run } from "../../../host/src/interp/pipeline.ts";
import { createHost } from "../../../host/src/host/index.ts";

describe("host clock seam", () => {
  test("injected clock drives Time.now-ms and Time.now", () => {
    const fixed = 1234567890123n;
    const host = createHost({ nowMs: () => fixed });
    const src = `import std/time
{
  let ms = now-ms()
  let instant = to-posix-ms(now())
  if (ms == instant && ms == 1234567890123) -> ms | 0 - 1
}`;
    host.writeFile("/main.mnd", new TextEncoder().encode(src));
    const r = run(src, { path: "/main.mnd", host });
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(fixed);
  });
});
