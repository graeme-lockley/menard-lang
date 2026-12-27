import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const httpSource = read("stdlib/http.mnd");
const taskSource = read("runtime/src/task.c");
const security = read("docs/security.md");
const stdlib = read("docs/stdlib.md");
const runtimeAbi = read("docs/runtime-abi.md");
const decisions = read("docs/decisions.md");
const admission = read("tests/http/admission.mnd");
const timers = read("tests/task/timers.mnd");
const httpTest = read("tests/http/http.test.ts");
const taskTest = read("tests/task/task.test.ts");

function section(md: string, startHeading: string): string {
  const start = md.indexOf(startHeading);
  expect(start).toBeGreaterThanOrEqual(0);
  const level = startHeading.match(/^#+/)![0].length;
  const rest = md.slice(start + startHeading.length);
  const next = rest.search(new RegExp(`\\n#{1,${level}} `));
  return md.slice(start, next >= 0 ? start + startHeading.length + next : md.length);
}

const admissionExports = [
  "default-max-connections",
  "default-server-config",
  "serve-config",
  "serve-on-config",
];

describe("CONC-16 documentation sync", () => {
  test("runtime task timers grow dynamically and the docs state the limit", () => {
    expect(taskSource).not.toMatch(/MN_TIMER_CAP/);
    expect(taskSource).not.toMatch(/timers\s*\[\s*MN_TIMER_CAP\s*\]/);
    expect(taskSource).toMatch(/static void timer_reserve\(void\)/);
    expect(taskSource).toMatch(/realloc\(timers,\s*\(size_t\)next \* sizeof\(MnTimer\)\)/);
    expect(taskSource).toContain("timer_capacity * 2");
    expect(taskSource).toContain('mn_panic("mn_task: timer table full")');
    expect(taskSource).toMatch(/static void timer_arm\([\s\S]*?timer_reserve\(\);/);
    expect(taskSource).toMatch(
      /timer_disarm_task\(t\);\s*timer_reserve\(\);\s*int i = timer_count\+\+;/,
    );

    const abiStart = runtimeAbi.indexOf("**Timer heap capacity (CONC-16).**");
    expect(abiStart).toBeGreaterThanOrEqual(0);
    const abi = runtimeAbi
      .slice(abiStart, runtimeAbi.indexOf("### Float runtime", abiStart))
      .replace(/\s+/g, " ");
    expect(abi).toContain("heap-allocated `MnTimer` array");
    expect(abi).toContain("timer_reserve");
    expect(abi).toContain("doubles capacity");
    expect(abi).toContain("realloc");
    expect(abi).toContain("There is no fixed 256-entry cap");
    expect(abi).toContain('mn_panic("mn_task: timer table full")');
    expect(abi).toContain("host interpreter");
    expect(abi).toContain("MAX_NET_WAITERS 256");
    expect(abi).toContain("IoError.Other(ENOMEM)");

    const httpDos = section(security, "## HTTP DoS model").replace(/\s+/g, " ");
    expect(httpDos).toContain("CONC-16");
    expect(httpDos).toContain("**Scheduler timer heap — dynamic growth.**");
    expect(httpDos).toContain("timer_reserve");
    expect(httpDos).toContain("doubles");
    expect(httpDos).toContain("realloc");
    expect(httpDos).toContain('mn_panic("mn_task: timer table full")');
    expect(httpDos).toContain("host interpreter");
    expect(httpDos).toContain("256 concurrent timers");

    expect(timers).toContain("spawn-n(257");
    expect(taskTest).toContain("257 concurrent timers (interpreter + native)");
  });

  test("std/http admission exports and backpressure model match the docs", () => {
    expect(httpSource).toMatch(/pub record ServerConfig \{[\s\S]*?conn-ms: Int[\s\S]*?limits: Limits[\s\S]*?max-connections: Int[\s\S]*?\}/);
    expect(httpSource).toMatch(/pub let default-max-connections\(\) -> Int =\s*128/);
    expect(httpSource).toContain(
      "ServerConfig(default-conn-deadline-ms(), default-limits(), default-max-connections())",
    );
    expect(httpSource).toContain("if (max-connections < 1) -> 1 | max-connections");
    expect(httpSource).toContain("Sched.wait-new()");
    expect(httpSource).toContain("Sched.wait(gate)");
    expect(httpSource).toContain("Net.accept(listener)");
    expect(httpSource).toContain("defer release-admission(active, gate)");
    expect(httpSource).toMatch(
      /let release-admission\([\s\S]*?set!\(active, deref\(active\) - 1\)[\s\S]*?Sched.notify\(gate\)/,
    );
    expect(httpSource).toContain("serve-on-config(listener, config-with(conn-ms, limits), handler)");
    expect(httpSource).toContain(
      "serve-config(port, config-with(conn-ms, limits), handler)",
    );
    expect(httpSource).toContain(
      "serve-config(port, config-with(conn-ms, default-limits()), handler)",
    );
    expect(httpSource).toContain("serve-config(port, default-server-config(), handler)");

    const limitsBlock = httpSource.match(/pub record Limits \{[\s\S]*?\}/)![0];
    expect(limitsBlock).toContain("max-request-line");
    expect(limitsBlock).toContain("max-header-block");
    expect(limitsBlock).toContain("max-headers");
    expect(limitsBlock).toContain("max-body");
    expect(limitsBlock).not.toContain("max-connections");

    const httpSection = section(stdlib, "## Http / Rest").replace(/\s+/g, " ");
    for (const name of admissionExports) {
      expect(httpSource).toContain(`pub let ${name}`);
      expect(httpSection).toContain(`\`${name}`);
    }
    expect(httpSection).toContain("ServerConfig(conn-ms, limits, max-connections)");
    expect(httpSection).toContain("**Admission**");
    expect(httpSection).toContain("**128**");
    expect(httpSection).toContain("Values below one clamp to one");
    expect(httpSection).toContain("**applies backpressure**");
    expect(httpSection).toContain("scheduler wait-cell gate");
    expect(httpSection).toContain("kernel listen backlog");
    expect(httpSection).toContain("128 requested by `Net.listen`");
    expect(httpSection).toContain("defer");
    expect(httpSection).toContain("malformed input");
    expect(httpSection).toContain("timeout");
    expect(httpSection).toContain("cancellation");
    expect(httpSection).toContain("256 net-waiter slots");
    expect(httpSection).toContain("IoError.Other(ENOMEM)");
    expect(httpSection).toContain("NetErr(Other(ENOMEM))");
    expect(httpSection).toContain("Scheduler timers grow dynamically");
    expect(httpSection).toContain("| `default-max-connections()` | `128`");
    expect(httpSection).toContain("| `serve-config` / `serve-on-config` |");
    expect(httpSection).toContain("`ServerConfig`");

    const httpDos = section(security, "## HTTP DoS model").replace(/\s+/g, " ");
    expect(httpDos).toContain("Http.ServerConfig(conn-ms, limits, max-connections)");
    expect(httpDos).toContain("default-max-connections()");
    expect(httpDos).toContain("**128**");
    expect(httpDos).toContain("serve-config(port, config, handler)");
    expect(httpDos).toContain("serve-on-config(listener, config, handler)");
    expect(httpDos).toContain("Values below one clamp to one");
    expect(httpDos).toContain("applies backpressure");
    expect(httpDos).toContain("scheduler wait-cell gate");
    expect(httpDos).toContain("instead of accepting or writing a 503");
    expect(httpDos).toContain("backlog of **128**");
    expect(httpDos).toContain("defer");
    expect(httpDos).toContain("success, malformed request, read/write timeout, or cancellation");
    expect(httpDos).toContain("MAX_NET_WAITERS 256");
    expect(httpDos).toContain("IoError.Other(ENOMEM)");
    expect(httpDos).toContain("NetErr(Other(ENOMEM))");
  });

  test("decisions entry and proof cover admission release and timer growth", () => {
    const anchor = 'id="d-2026-12-27-conc-16"';
    const heading =
      "## 2026-12-27 — HTTP admission backpressure and dynamic task timers (CONC-16)";
    expect(decisions).toContain(anchor);
    expect(decisions).toContain(`<a id="d-2026-12-27-conc-16" name="d-2026-12-27-conc-16"></a>`);
    expect(decisions).toContain(heading);
    expect(decisions).toContain(
      `| concurrency | [2026-12-27 — HTTP admission backpressure and dynamic task timers (CONC-16)](#d-2026-12-27-conc-16) |`,
    );
    expect(decisions).toContain(
      "- [2026-12-27 — HTTP admission backpressure and dynamic task timers (CONC-16)](#d-2026-12-27-conc-16)",
    );

    const adr = section(decisions, heading);
    expect(adr).toContain("**Status:** current");
    expect(adr).toContain("timer_reserve");
    expect(adr).toContain("realloc");
    expect(adr).toContain("ServerConfig(conn-ms, limits, max-connections)");
    expect(adr).toContain("default-max-connections()");
    expect(adr).toContain("**128**");
    expect(adr).toContain("defer");
    expect(adr).toContain("malformed request");
    expect(adr).toContain("timeout");
    expect(adr).toContain("cancellation");
    expect(adr).toContain("MAX_NET_WAITERS 256");
    expect(adr).toContain("Raising the fixed timer cap");
    expect(adr).toContain("typed timer resource error");
    expect(adr).toContain("HTTP-only 503 rejection");
    expect(adr).toContain("Adding a field to `Limits`");

    for (const step of [
      "step-backpressure",
      "step-clamp",
      "step-release-success",
      "step-release-malformed",
      "step-release-timeout",
      "step-release-cancel",
      "step-bounded-concurrency",
      "step-stalled-burst",
    ]) {
      expect(admission).toContain(step);
    }
    expect(admission).toContain("Http.ServerConfig(120, Http.default-limits(), 2)");
    expect(httpTest).toContain("native HTTP admission");
    expect(httpTest).toContain('1\\n1\\n1\\n1\\n1\\n1\\n1\\n1\\n');
    expect(taskTest).toContain("257 concurrent timers (interpreter + native)");
  });
});
