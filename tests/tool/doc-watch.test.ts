/**
 * TOOL-05 T7: `mn doc --watch` rebuilds on a `.mnd` change within two seconds,
 * bumps `/version`, refreshes module pages and search, and leaves the client
 * polling `/version` and reloading (no WebSocket).
 */
import { afterAll, describe, expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  cleanupTempDirs,
  ensureMn,
  hasClang,
  ROOT,
  startDoc,
  writeFixture,
} from "./doc-cli-harness.ts";

const BASE = `; Base module.
; @module std/base
; @stable

; A base function.
; @test base(1) => 1
pub let base(x: Int) -> Int = x
`;

const UPDATED = `${BASE}
; An added function.
; @test extra(2) => 2
pub let extra(x: Int) -> Int = x
`;

const exe = ensureMn();
const canRun = exe !== null && hasClang();

afterAll(() => cleanupTempDirs());

describe("mn doc --watch live reload", () => {
  test.skipIf(!canRun)(
    "touch .mnd rebuilds within 2s, /version changes, client polls and reloads, no WebSocket",
    async () => {
      const base = writeFixture("menard-doc-watch-", {
        "stdlib/base.mnd": BASE,
        "assets/doc/style.css": readFileSync(join(ROOT, "assets/doc/style.css"), "utf-8"),
        "assets/doc/search.js": readFileSync(join(ROOT, "assets/doc/search.js"), "utf-8"),
        "assets/doc/app.js": readFileSync(join(ROOT, "assets/doc/app.js"), "utf-8"),
      });
      const app = readFileSync(join(ROOT, "assets/doc/app.js"), "utf-8");
      expect(app).not.toContain("WebSocket");
      expect(app).not.toContain("ws://");
      expect(app).not.toContain("wss://");
      expect(app).toContain("data-version-url");
      expect(app).toContain("setInterval");
      expect(app).toContain("location.reload");

      const server = await startDoc(exe!, base, ["--watch"]);
      try {
        const root = await fetch(server.url);
        expect(root.status).toBe(200);
        const html = await root.text();
        expect(html).toContain('data-version="1"');
        expect(html).toContain('data-version-url="/version"');
        expect(html).toContain('data-module="std/base"');

        const before = await fetch(`${server.url}version`);
        expect(await before.text()).toBe("1");
        expect((await fetch(`${server.url}module/std/base`)).status).toBe(200);
        const oldPage = await (await fetch(`${server.url}module/std/base`)).text();
        expect(oldPage).not.toContain('id="extra"');

        await Bun.sleep(30);
        const started = performance.now();
        writeFileSync(join(base, "stdlib/base.mnd"), UPDATED);

        let version = "1";
        while (performance.now() - started < 2000) {
          const res = await fetch(`${server.url}version`, { cache: "no-store" });
          version = (await res.text()).trim();
          if (version === "2") break;
          await Bun.sleep(50);
        }
        const elapsed = performance.now() - started;
        expect(version).toBe("2");
        expect(elapsed).toBeLessThan(2000);

        const page = await (await fetch(`${server.url}module/std/base`)).text();
        expect(page).toContain('id="extra"');
        expect(page).toContain('data-version="2"');
        const search = (await (await fetch(`${server.url}search.json`)).json()) as {
          name: string;
          module: string;
        }[];
        expect(search.some((entry) => entry.name === "extra" && entry.module === "std/base")).toBe(true);

        const appJs = await (await fetch(`${server.url}assets/app.js`)).text();
        expect(appJs).toContain("data-version");
        expect(appJs).not.toContain("WebSocket");
      } finally {
        await server.stop();
      }
    },
    { timeout: 180_000 },
  );
});
