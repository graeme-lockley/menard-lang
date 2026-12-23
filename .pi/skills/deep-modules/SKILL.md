---
name: deep-modules
description: >-
  Design deep modules: a lot of behaviour behind a small interface at a clean
  seam, tested through that interface. Use when planning or building a change
  that adds or moves a seam in Menard.
---

# Deep modules

Use these words exactly: **module**, **interface**, **implementation**, **depth**, **seam**,
**adapter**, **leverage**, **locality**.

A **deep** module hides a lot of behaviour behind a small interface. A **shallow** one makes
the caller learn almost as much as the body. In Menard one file is one module and `pub` is its
interface: everything not `pub` is implementation.

Seams that already exist, and should be used rather than bypassed:

- **The diagnostic model.** Errors carry `code`, `severity`, `message`, `help`, `path` and
  `span`; the text renderer, `--json` and the language server all read the same model. Add a
  field to the model, not a special case to one renderer.
- **The two front ends.** The host typer (`host/src/…`) and `src/type/check.mnd` implement the
  same rules. A rule lives in both, behind the same diagnostic, and a test checks both.
- **The runtime ABI.** Compiled programs reach C only through the `mn_*` functions in
  `docs/runtime-abi.md`. A new runtime capability is an ABI entry, documented there.
- **The unsafe boundary.** `extern` is allowed only in the modules the extern lint names
  (`stdlib/sys.mnd`, `io.mnd`, `fs.mnd`, `proc.mnd`, `time.mnd`, `sched.mnd`, `net.mnd`).
  Everything else reaches the system through those modules' `pub` interface.
- **The cache.** Compile artifacts go through `src/cache/` (`cache-root`, `MENARD_CACHE`), not
  ad-hoc paths.

Tests go through the interface: a library behaviour is an `@test` on the `pub let`, a language
rule is a corpus program and a negative fixture, not a test that reaches into a private helper.
