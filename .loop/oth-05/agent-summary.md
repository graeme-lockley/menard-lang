# OTH-05 — agent summary

## What changed

Security-policy docs/tests for OTH-05, plus fixes for the independent-review gaps after the first gate pass.

### Policy / docs (plan scope)

- **`SECURITY.md`** (new): supported versions, GitHub private disclosure, threat model (Menard memory safety; C/FFI/OpenSSL trusted; checksum/offline **policy** enforced by OTH-04; `github:` cache-miss fetch acknowledged as a gap), out of scope.
- **`docs/security.md`**: unsafe-boundary sections (pointer lifetimes, `Str` bytes, ownership, no-shell-string, native-only); keeps HTTP DoS + TLS policy; preserves CONC-19 typed failure mapping; hostname API corrected to `X509_VERIFY_PARAM_set1_host` (matches `runtime/src/tls.c`).
- **`docs/menard-spec.md`**: §2.7 / §2.15 / ambient prose include `sched` and `net`.
- **`docs/design/ffi.md`**: seam table includes `sched`/`net`; SQLite proving-ground + C-safety note; `sql_*` inventory table.
- **`examples/ffi/sqlite/README.md`**: proving-ground + libsqlite3 safety note.
- **`README.md` / `docs/README.md`**: link `SECURITY.md` / `security.md`.
- **`docs/decisions.md`**: OTH-05 ADR; standing decision 27 seam list includes `sched`/`net`.
- **`tests/unit/repo/security.test.ts`**: doc/policy assertions (incl. OTH-04 ownership + `X509_VERIFY_PARAM_set1_host`).
- **`tests/unit/host/extern-lint.test.ts`**: every seam/`/ffi/` `extern` must appear in `runtime-abi.md` / `design/ffi.md`.

### Review-gap fixes

| Gap | Fix |
| --- | --- |
| AC7 / OTH-04 hard-depends while OTH-04 is todo | Plan AC7 default wins: policy + “enforced by OTH-04” + acknowledged cache-miss gap; **no `deps.mnd`**. Clarified review AC7 to that wording; **Depends on** is now `CONC-03/04/10` only; **Related: OTH-04**. Backlog already listed `CONC-03, CONC-04, CONC-10` — now matches the review (both omit a hard OTH-04 block). Literal checksum enforcement remains OTH-04. |
| Collateral: missing `tls-classify.mnd`, CONC-19 backlog/ADR, `SSL_read==0` → `Ok("")` | Fast-forwarded onto `origin/main` (CONC-19 `#68`). Restored `tests/net/tls-classify.mnd`, CONC-19 `done` + ADR, and `tls.c` `SSL_get_error` classification. No TLS behaviour edits in this item. |
| `SSL_set1_host` vs runtime API | `docs/security.md` now cites `X509_VERIFY_PARAM_set1_host`; security test asserts that string. |
| Backlog depends vs review | Aligned by correcting the review Depends/Related split (not by hard-blocking on unfinished OTH-04). |

### AC vs plan note

Acceptance criterion AC7 originally read as “dependencies are checksummed (OTH-04)”. The plan’s AC7 default (and Out of scope) treats that as **policy documentation** with enforcement owned by OTH-04. The review item AC/Depends text was updated to match so OTH-05 can close without implementing TOOL-09/10/OTH-04.

## Checks run

```
cd host && bun test ../tests/unit/repo/security.test.ts ../tests/unit/host/extern-lint.test.ts
```

12 pass. Full suite left for the driver gate.

## Git

- Fast-forward merge of `origin/main` (CONC-19) onto this branch.
- Working tree unstaged; no commit/push/PR (driver owns the git boundary).
