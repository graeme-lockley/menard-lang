import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..");
const spec = readFileSync(join(root, "docs/menard-spec.md"), "utf8");
const flat = (s: string) => s.replace(/\s+/g, " ");

function between(md: string, start: string, end: string): string {
  const i = md.indexOf(start);
  const j = md.indexOf(end, i + start.length);
  expect(i).toBeGreaterThanOrEqual(0);
  expect(j).toBeGreaterThan(i);
  return flat(md.slice(i, j));
}

const modules = between(spec, "### 2.7 Modules", "### 2.8 The surface");
const seam = between(spec, "### 2.15 The host seam", "### 2.16 Debug output");
const backend = between(spec, "### 3.4 Backend", "### 3.5 Bootstrap");
const determinism = between(spec, "### 3.6 Determinism requirements", "### 3.7 Testing strategy");
const layout = between(spec, "### 3.10 Repository layout", "## 4. The runtime");

test("spec §2.7 and §2.15 confine externs to the seven seam modules and /ffi/", () => {
  for (const rel of [
    "stdlib/sys.mnd",
    "stdlib/io.mnd",
    "stdlib/fs.mnd",
    "stdlib/proc.mnd",
    "stdlib/time.mnd",
    "stdlib/sched.mnd",
    "stdlib/net.mnd",
  ]) {
    expect(modules).toContain(rel);
    expect(layout).toContain(rel);
  }
  expect(modules).toContain("declaring **`mn_*` only** (Runtime ABI)");
  expect(modules).toContain("path contains `/ffi/` and is not under `stdlib/`, declaring **non-`mn_*` only** (foreign link symbols)");
  expect(modules).toContain("`stdlib/net.mnd` is the network seam module");
  expect(modules).toContain("declares only `mn_*` (`mn_tcp_*`, `mn_udp_*`, `mn_tls_*`)");
  expect(modules).toContain("**OpenSSL** (`-lssl -lcrypto`)");
  expect(modules).toContain("`std/net` and `std/http` are native-only, and the interpreter returns the typed `Err(Unsupported)`");
  expect(seam).toContain("Seam `extern` bindings are confined to `stdlib/sys.mnd`, `io.mnd`, `fs.mnd`, `proc.mnd`, `time.mnd`, `sched.mnd` and `net.mnd` and declare **`mn_*` only**");
  expect(seam).toContain("Foreign FFI may declare non-`mn_*` `extern` only in modules whose path contains `/ffi/` (not under `stdlib/`)");
  expect(seam).toContain("a module cannot reach `write(2)` without importing a seam module, and a CI lint can refuse a misplaced `extern`");
  expect(layout).toContain("The seam modules stdlib/sys.mnd, stdlib/io.mnd, stdlib/fs.mnd, stdlib/proc.mnd, stdlib/time.mnd, stdlib/sched.mnd and stdlib/net.mnd are the only modules permitted to declare an extern, and they declare mn_* only");
  expect(layout).toContain("FFI modules under /ffi/ (not under stdlib/) declare non-mn_* only");
});

test("spec §2.15, §3.4, §3.6 and §3.10 align the native-only network seam, OpenSSL, and TLS verification", () => {
  expect(seam).toContain("`std/net` (TCP, UDP, and TLS) and `std/http` are the native network surface.");
  expect(seam).toContain("They are **native-only**: the interpreter has no virtual network");
  expect(seam).toContain("returns `Err(Unsupported)` (`IoError` tag 36)");
  expect(seam).toContain("the `Unit`-returning close operations are documented no-ops");
  expect(seam).toContain("`Http.request` / `Http.serve` surface `Err(NetErr(Unsupported))` (CONC-10)");
  expect(seam).toContain("The hermetic oracle corpus excludes network and HTTP programs for that reason.");
  expect(seam).toContain("backed by the C runtime and **OpenSSL**, linked with `-lssl -lcrypto`");
  expect(seam).toContain("printed by `mn --print-toolchain` and `mn --version`");
  expect(seam).toContain("**TLS verifies by default (CONC-03).**");
  expect(seam).toContain("requires a peer certificate (`SSL_VERIFY_PEER`)");
  expect(seam).toContain("verifies the chain against the **system trust store** (`SSL_CTX_set_default_verify_paths`)");
  expect(seam).toContain("checks the hostname (`X509_VERIFY_PARAM_set1_host`)");
  expect(seam).toContain("sends **SNI** (`SSL_set_tlsext_host_name`)");
  expect(seam).toContain("chain, hostname, or missing peer certificate is `TlsVerifyFailed`");
  expect(seam).toContain("TLS protocol failure during the handshake (`SSL_ERROR_SSL`, non-verify, not unexpected EOF) is `TlsHandshakeFailed`");
  expect(seam).toContain("OpenSSL error queue text is drained and never printed to stdout or stderr");
  expect(seam).toContain("**Insecure opt-out is development-only.**");
  expect(seam).toContain("`Net.tls-client-insecure` skips peer verification and hostname checking");
  expect(seam).toContain("still sends SNI so local SNI-aware servers work");
  expect(seam).toContain("`MENARD_TLS_CA_FILE` adds extra PEM trust roots");
  expect(seam).toContain("**Parkable, with deadlines (CONC-02).**");
  expect(seam).toContain("Network waits and TLS handshakes park through the task seam (`mn_net_poll` / `mn_park_fd`) rather than blocking the mutator");
  expect(seam).toContain("surface `IoError.Timeout`");

  expect(backend).toContain("**Link the TLS seam against OpenSSL.**");
  expect(backend).toContain("adds `-lssl -lcrypto`");
  expect(backend).toContain("verify-by-default, hostname check, SNI, typed failures, and parkable waits");
  expect(backend).toContain("The interpreter returns typed `Err(Unsupported)` for the network surface");

  expect(determinism).toContain("**Network and TLS are native-only and native-typed**");
  expect(determinism).toContain("the interpreter returns `Err(Unsupported)`, OpenSSL error text never reaches stdout/stderr, and `std/net` / `std/http` are excluded from the hermetic oracle corpus");
  expect(determinism).toContain("bitcode emission never opens a socket");

  expect(layout).toContain("std/net and std/http (OpenSSL -lssl -lcrypto) are native-only.");
  expect(layout).toContain("posix_spawn, OpenSSL TLS seam");
});
