---
name: menard-spine
description: >-
  Which Menard document is authoritative for what, and which ones a change must
  move with the code. Use when planning or reviewing a change to the language,
  the library, diagnostics, tooling, or the runtime ABI.
---

# Menard's document spine

Authority, in order:

1. `docs/menard-spec.md` — the specification: normative rules, stated without history. When
   any other document disagrees with it, the other document is wrong.
2. `docs/decisions.md` — dated decisions and rejected alternatives, and the standing ADR index.
   A decision is recorded here when it is taken; the spec then states the rule.
3. The review (`docs/reviews/2026-10-24-build-f.md`) — the specification and acceptance
   criteria of each work item, plus the **Standing acceptance criteria** for every item. A
   point-in-time document: do not tick its checkboxes. A card names its item in `item`; the
   item's status is the card's column on the board, not a file.
4. The reference documents, which must say what the code does:
   - `docs/guide.md` (the language in reading order), `docs/syntax.md` (surface and lowering),
     `docs/stdlib.md` (the library);
   - `docs/errors.md` (every `E_*`/`W_*` code, with a sample) and `docs/diagnostics.md` (the
     JSON schema);
   - `docs/formatting.md`, `docs/tooling.md`, `docs/runtime-abi.md` (the `mn_*` ABI),
     `docs/security.md` and root `SECURITY.md`;
   - `README.md` and `AGENTS.md` for commands a user or agent types.
5. `docs/design/` and `docs/notes/` — frozen history. Do not reopen design there.

`docs/README.md` maps them; do not fork a second list.

## When you change behaviour

- A language rule changes: the spec first, a dated `docs/decisions.md` entry, then the guide and
  syntax, then the code, interpreter and compiler together.
- A diagnostic is added or changed: `docs/errors.md` lists it with a sample, the host typer and
  `src/type/check.mnd` agree on code and message, and a negative fixture proves it.
- A `pub let` is added to `stdlib/`: a doc comment, an `@test` line, and `docs/stdlib.md`.
- Emitted bitcode or the bootstrap chain changes on purpose: a dated decision, and the fixed
  point still holds.
- A command or flag changes: `README.md`, `docs/tooling.md` and `AGENTS.md` show the new form.
- "Update documentation" is never acceptance on its own: name the document and the claim.

## Do not

- Fix a doc by describing the old behaviour as a known bug when the item asks for the behaviour.
- State a rule only in the guide; the spec owns rules.
- Say `Closes #<issue>` for something that is not done.
